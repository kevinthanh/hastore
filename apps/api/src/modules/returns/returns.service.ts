import type { Prisma, ReturnItem } from '@prisma/client';
import type { PrismaDb } from '../../database/prisma.js';
import { broadcaster } from '../../realtime/broadcaster.js';
import type { GoogleSheetsClient } from './returns.google.js';
import { fetchReturnSheetRows, ReturnSheetError, type ReturnSheetRow } from './returns.sheet.js';

export type ReturnSyncResult = {
  added: number;
  updated: number;
  removed: number;
  totalRows: number;
  initialImport: boolean;
};

export type ReturnSyncState = {
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastChangeAt: string | null;
  lastError: string | null;
};

// Trạng thái đồng bộ chia sẻ giữa scheduler và route dashboard (in-memory).
export const returnSyncState: ReturnSyncState = {
  lastRunAt: null,
  lastSuccessAt: null,
  lastChangeAt: null,
  lastError: null,
};

const CHANGE_FEED_LIMIT = 50;
// Chặn sync xóa hàng loạt (sheet bị xóa trắng, đổi tab, đổi tên cột...) để không mất trạng thái đã kiểm tra.
const MASS_REMOVAL_MIN_ROWS = 10;
const MASS_REMOVAL_RATIO = 0.5;
const ITEMS_LIMIT = 500;

type PendingChange = {
  type: 'added' | 'updated' | 'removed' | 'initial';
  orderCode: string | null;
  productName: string | null;
  summary: string;
};

export type ConfirmReviewResult = {
  confirmed: number;
  sheetColored: boolean;
  sheetError: string | null;
};

export class ReturnsService {
  constructor(
    private readonly prisma: PrismaDb,
    private readonly sheetId: string,
    private readonly sheetGid: string,
    private readonly googleSheets: GoogleSheetsClient | null = null,
  ) {}

  /**
   * Đánh dấu các dòng đã kiểm tra (toàn bộ dòng chưa kiểm tra nếu không truyền itemIds)
   * rồi tô nền xanh các dòng tương ứng trên Google Sheet nếu đã cấu hình service account.
   */
  async confirmReview(itemIds: string[] | undefined, reviewerName: string | null): Promise<ConfirmReviewResult> {
    const items = await this.prisma.returnItem.findMany({
      where: itemIds ? { id: { in: itemIds }, reviewedAt: null } : { reviewedAt: null },
    });

    if (items.length === 0) {
      return { confirmed: 0, sheetColored: false, sheetError: null };
    }

    await this.prisma.returnItem.updateMany({
      where: { id: { in: items.map((item) => item.id) } },
      data: { reviewedAt: new Date(), reviewedBy: reviewerName },
    });

    let sheetColored = false;
    let sheetError: string | null = null;

    if (this.googleSheets) {
      try {
        await this.googleSheets.colorRows(items.map((item) => item.rowIndex), 'reviewed');
        sheetColored = true;
      } catch (error) {
        sheetError = error instanceof Error ? error.message : 'Không tô màu được trên Google Sheet.';
      }
    } else {
      sheetError = 'Chưa cấu hình GOOGLE_SA_EMAIL/GOOGLE_SA_PRIVATE_KEY nên chỉ đánh dấu trong hệ thống, chưa tô màu trên sheet.';
    }

    return { confirmed: items.length, sheetColored, sheetError };
  }

  async syncFromSheet(): Promise<ReturnSyncResult> {
    returnSyncState.lastRunAt = new Date().toISOString();

    try {
      const sheetRows = await fetchReturnSheetRows(this.sheetId, this.sheetGid);
      const result = await this.applySheetRows(sheetRows);

      returnSyncState.lastSuccessAt = new Date().toISOString();
      returnSyncState.lastError = null;

      return result;
    } catch (error) {
      returnSyncState.lastError = error instanceof Error ? error.message : 'Đồng bộ Google Sheet thất bại.';
      throw error;
    }
  }

  private async applySheetRows(sheetRows: ReturnSheetRow[]): Promise<ReturnSyncResult> {
    const existing = await this.prisma.returnItem.findMany();

    // Lần đầu (DB trống): nhập toàn bộ, không bắn thông báo từng dòng.
    if (existing.length === 0 && sheetRows.length > 0) {
      await this.prisma.$transaction(async (tx) => {
        await tx.returnItem.createMany({ data: sheetRows.map(toCreateData) });
        await tx.returnChangeEvent.create({
          data: {
            type: 'initial',
            summary: `Nhập lần đầu ${sheetRows.length} dòng từ Google Sheet`,
          },
        });
      });

      returnSyncState.lastChangeAt = new Date().toISOString();

      return { added: sheetRows.length, updated: 0, removed: 0, totalRows: sheetRows.length, initialImport: true };
    }

    // Bước 1: khớp theo hash nội dung — dòng không đổi (kể cả khi bị dịch vị trí).
    const existingByHash = new Map<string, ReturnItem[]>();

    for (const item of existing) {
      const bucket = existingByHash.get(item.contentHash);
      if (bucket) {
        bucket.push(item);
      } else {
        existingByHash.set(item.contentHash, [item]);
      }
    }

    const unmatchedSheetRows: ReturnSheetRow[] = [];
    const rowIndexUpdates: Array<{ id: string; rowIndex: number }> = [];

    for (const row of sheetRows) {
      const bucket = existingByHash.get(row.contentHash);
      const matched = bucket?.shift();

      if (!matched) {
        unmatchedSheetRows.push(row);
        continue;
      }

      if (matched.rowIndex !== row.rowIndex) {
        rowIndexUpdates.push({ id: matched.id, rowIndex: row.rowIndex });
      }
    }

    const leftoverExisting = [...existingByHash.values()].flat();

    // Bước 2: ghép dòng đã sửa theo (mã đơn + tên sản phẩm) để phân biệt sửa với thêm/xóa.
    const leftoverByKey = new Map<string, ReturnItem[]>();

    for (const item of leftoverExisting) {
      const key = pairKey(item.orderCode, item.productName);
      const bucket = leftoverByKey.get(key);
      if (bucket) {
        bucket.push(item);
      } else {
        leftoverByKey.set(key, [item]);
      }
    }

    const updates: Array<{ id: string; row: ReturnSheetRow }> = [];
    const additions: ReturnSheetRow[] = [];

    for (const row of unmatchedSheetRows) {
      const bucket = leftoverByKey.get(pairKey(row.orderCode, row.productName));
      const matched = bucket?.shift();

      if (matched) {
        updates.push({ id: matched.id, row });
      } else {
        additions.push(row);
      }
    }

    const removals = [...leftoverByKey.values()].flat();

    if (sheetRows.length === 0) {
      throw new ReturnSheetError(
        `Google Sheet không có dòng dữ liệu nào nhưng hệ thống đang có ${existing.length} dòng. Bỏ qua đồng bộ để tránh xóa toàn bộ.`,
      );
    }

    if (removals.length >= MASS_REMOVAL_MIN_ROWS && removals.length > existing.length * MASS_REMOVAL_RATIO) {
      throw new ReturnSheetError(
        `Đồng bộ sẽ xóa ${removals.length}/${existing.length} dòng. Bỏ qua để tránh mất dữ liệu; kiểm tra lại sheet (tab, tên cột).`,
      );
    }

    if (additions.length === 0 && updates.length === 0 && removals.length === 0) {
      if (rowIndexUpdates.length > 0) {
        await this.prisma.$transaction(
          rowIndexUpdates.map(({ id, rowIndex }) => this.prisma.returnItem.update({ where: { id }, data: { rowIndex } })),
        );
      }

      return { added: 0, updated: 0, removed: 0, totalRows: sheetRows.length, initialImport: false };
    }

    const changes: PendingChange[] = [
      ...additions.map((row) => ({
        type: 'added' as const,
        orderCode: row.orderCode,
        productName: row.productName,
        summary: `Thêm dòng mới: ${describeRow(row.orderCode, row.productName)}`,
      })),
      ...updates.map(({ row }) => ({
        type: 'updated' as const,
        orderCode: row.orderCode,
        productName: row.productName,
        summary: `Cập nhật dòng: ${describeRow(row.orderCode, row.productName)}`,
      })),
      ...removals.map((item) => ({
        type: 'removed' as const,
        orderCode: item.orderCode,
        productName: item.productName,
        summary: `Xóa dòng: ${describeRow(item.orderCode, item.productName)}`,
      })),
    ];

    await this.prisma.$transaction(async (tx) => {
      if (additions.length > 0) {
        await tx.returnItem.createMany({ data: additions.map(toCreateData) });
      }

      // Dòng bị sửa trên sheet cần kiểm tra lại nên reset trạng thái đã kiểm tra.
      for (const { id, row } of updates) {
        await tx.returnItem.update({ where: { id }, data: { ...toCreateData(row), reviewedAt: null, reviewedBy: null } });
      }

      if (removals.length > 0) {
        await tx.returnItem.deleteMany({ where: { id: { in: removals.map((item) => item.id) } } });
      }

      for (const { id, rowIndex } of rowIndexUpdates) {
        await tx.returnItem.update({ where: { id }, data: { rowIndex } });
      }

      await tx.returnChangeEvent.createMany({ data: changes });
    });

    returnSyncState.lastChangeAt = new Date().toISOString();

    // Trả nền trắng cho dòng mới/dòng sửa để nhìn sheet biết ngay là chưa kiểm tra lại.
    if (this.googleSheets) {
      const rowsToClear = [...additions.map((row) => row.rowIndex), ...updates.map(({ row }) => row.rowIndex)];

      try {
        await this.googleSheets.colorRows(rowsToClear, 'clear');
      } catch {
        // Tô màu thất bại không được làm hỏng chu trình sync; lần xác nhận sau sẽ tô lại.
      }
    }

    broadcaster.broadcastReturnChange({
      added: additions.length,
      updated: updates.length,
      removed: removals.length,
      summary: buildChangeSummary(additions.length, updates.length, removals.length),
    });

    return {
      added: additions.length,
      updated: updates.length,
      removed: removals.length,
      totalRows: sheetRows.length,
      initialImport: false,
    };
  }

  async getDashboard() {
    const [items, changes] = await Promise.all([
      this.prisma.returnItem.findMany({
        orderBy: [{ reportDateParsed: { sort: 'desc', nulls: 'last' } }, { rowIndex: 'desc' }],
        take: ITEMS_LIMIT,
      }),
      this.prisma.returnChangeEvent.findMany({
        orderBy: { createdAt: 'desc' },
        take: CHANGE_FEED_LIMIT,
      }),
    ]);

    // Ngày trên sheet được parse thành UTC midnight, còn "hôm nay" tính theo giờ local của server.
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    let today = 0;
    let last7Days = 0;
    let unreviewed = 0;
    const bySeverity = new Map<string, number>();
    const byChannel = new Map<string, number>();
    const byCondition = new Map<string, number>();

    for (const item of items) {
      if (item.reportDateParsed) {
        if (utcDateKey(item.reportDateParsed) === todayKey) {
          today += 1;
        }

        if (item.reportDateParsed >= sevenDaysAgo) {
          last7Days += 1;
        }
      }

      if (!item.reviewedAt) {
        unreviewed += 1;
      }

      countLabel(bySeverity, item.severity);
      countLabel(byChannel, item.channel);
      countLabel(byCondition, item.itemCondition);
    }

    return {
      items: items.map(toItemDto),
      summary: {
        total: items.length,
        today,
        last7Days,
        unreviewed,
        bySeverity: toLabelCounts(bySeverity),
        byChannel: toLabelCounts(byChannel),
        byCondition: toLabelCounts(byCondition),
      },
      changes: changes.map((change) => ({
        id: change.id,
        type: change.type,
        orderCode: change.orderCode,
        productName: change.productName,
        summary: change.summary,
        createdAt: change.createdAt.toISOString(),
      })),
      sync: { ...returnSyncState },
    };
  }
}

function toCreateData(row: ReturnSheetRow): Prisma.ReturnItemCreateManyInput {
  return {
    rowIndex: row.rowIndex,
    contentHash: row.contentHash,
    reportDate: row.reportDate,
    reportDateParsed: row.reportDateParsed,
    orderCode: row.orderCode,
    channel: row.channel,
    productName: row.productName,
    orderedVariant: row.orderedVariant,
    orderedQty: row.orderedQty,
    packedVariant: row.packedVariant,
    packedQty: row.packedQty,
    itemCondition: row.itemCondition,
    severity: row.severity,
    note: row.note,
  };
}

function toItemDto(item: ReturnItem) {
  return {
    id: item.id,
    rowIndex: item.rowIndex,
    reportDate: item.reportDate,
    reportDateParsed: item.reportDateParsed?.toISOString() ?? null,
    orderCode: item.orderCode,
    channel: item.channel,
    productName: item.productName,
    orderedVariant: item.orderedVariant,
    orderedQty: item.orderedQty,
    packedVariant: item.packedVariant,
    packedQty: item.packedQty,
    itemCondition: item.itemCondition,
    severity: item.severity,
    note: item.note,
    reviewedAt: item.reviewedAt?.toISOString() ?? null,
    reviewedBy: item.reviewedBy,
    updatedAt: item.updatedAt.toISOString(),
  };
}

function pairKey(orderCode: string | null, productName: string | null): string {
  return `${orderCode ?? ''}|${productName ?? ''}`;
}

function describeRow(orderCode: string | null, productName: string | null): string {
  const parts = [orderCode, productName].filter(Boolean);
  return parts.length > 0 ? parts.join(' - ') : 'không rõ mã đơn';
}

function buildChangeSummary(added: number, updated: number, removed: number): string {
  const parts: string[] = [];

  if (added > 0) parts.push(`${added} dòng mới`);
  if (updated > 0) parts.push(`${updated} dòng sửa`);
  if (removed > 0) parts.push(`${removed} dòng xóa`);

  return parts.join(', ');
}

function countLabel(map: Map<string, number>, label: string | null): void {
  const key = label?.trim() || 'Chưa phân loại';
  map.set(key, (map.get(key) ?? 0) + 1);
}

function toLabelCounts(map: Map<string, number>): Array<{ label: string; count: number }> {
  return [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

function utcDateKey(date: Date): string {
  return `${date.getUTCFullYear()}-${date.getUTCMonth() + 1}-${date.getUTCDate()}`;
}
