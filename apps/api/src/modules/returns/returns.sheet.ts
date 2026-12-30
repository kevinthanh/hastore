import { createHash } from 'node:crypto';

export type ReturnSheetRow = {
  rowIndex: number;
  contentHash: string;
  reportDate: string | null;
  reportDateParsed: Date | null;
  orderCode: string | null;
  channel: string | null;
  productName: string | null;
  orderedVariant: string | null;
  orderedQty: number | null;
  packedVariant: string | null;
  packedQty: number | null;
  itemCondition: string | null;
  severity: string | null;
  note: string | null;
};

export class ReturnSheetError extends Error {}

type ColumnMap = {
  reportDate: number;
  orderCode: number;
  channel: number;
  productName: number;
  orderedVariant: number;
  orderedQty: number;
  packedVariant: number;
  packedQty: number;
  itemCondition: number;
  severity: number;
  note: number;
};

// Thứ tự cột mặc định khi header không khớp tên mong đợi.
const FALLBACK_COLUMNS: ColumnMap = {
  reportDate: 0,
  orderCode: 1,
  channel: 2,
  productName: 3,
  orderedVariant: 4,
  orderedQty: 5,
  packedVariant: 6,
  packedQty: 7,
  itemCondition: 8,
  severity: 9,
  note: 10,
};

const HEADER_MATCHERS: Array<{ field: keyof ColumnMap; match: (header: string) => boolean }> = [
  { field: 'reportDate', match: (h) => h.startsWith('ngày') },
  { field: 'orderCode', match: (h) => h.startsWith('mã đơn') },
  { field: 'channel', match: (h) => h.startsWith('kênh') },
  { field: 'productName', match: (h) => h.startsWith('tên sản phẩm') },
  { field: 'orderedVariant', match: (h) => h.includes('khách đặt') },
  { field: 'orderedQty', match: (h) => h.startsWith('sl đặt') },
  { field: 'packedVariant', match: (h) => h.includes('thực đóng') && !h.startsWith('sl') },
  { field: 'packedQty', match: (h) => h.startsWith('sl thực đóng') },
  { field: 'itemCondition', match: (h) => h.startsWith('tình trạng') },
  { field: 'severity', match: (h) => h.startsWith('mức độ') },
  { field: 'note', match: (h) => h.startsWith('ghi chú') },
];

export function buildReturnSheetCsvUrl(sheetId: string, gid: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/export?format=csv&gid=${encodeURIComponent(gid)}`;
}

export function buildReturnSheetEditUrl(sheetId: string, gid: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/edit#gid=${encodeURIComponent(gid)}`;
}

export async function fetchReturnSheetRows(sheetId: string, gid: string): Promise<ReturnSheetRow[]> {
  const response = await fetch(buildReturnSheetCsvUrl(sheetId, gid), { redirect: 'follow' });

  if (!response.ok) {
    throw new ReturnSheetError(`Google Sheet trả về HTTP ${response.status}. Kiểm tra quyền chia sẻ "Anyone with the link".`);
  }

  const contentType = response.headers.get('content-type') ?? '';

  if (contentType.includes('text/html')) {
    throw new ReturnSheetError('Google Sheet không truy cập được (nhận trang HTML thay vì CSV). Kiểm tra quyền chia sẻ.');
  }

  return parseReturnSheetCsv(await response.text());
}

export function parseReturnSheetCsv(csv: string): ReturnSheetRow[] {
  const records = parseCsv(csv);

  if (records.length === 0) {
    return [];
  }

  const columns = resolveColumns(records[0]);

  const rows: ReturnSheetRow[] = [];

  for (let index = 1; index < records.length; index += 1) {
    const cells = records[index];

    if (cells.every((cell) => !cell.trim())) {
      continue;
    }

    const reportDate = readCell(cells, columns.reportDate);
    const row: ReturnSheetRow = {
      rowIndex: index + 1,
      contentHash: '',
      reportDate,
      reportDateParsed: parseVietnameseDate(reportDate),
      orderCode: readCell(cells, columns.orderCode),
      channel: readCell(cells, columns.channel),
      productName: readCell(cells, columns.productName),
      orderedVariant: readCell(cells, columns.orderedVariant),
      orderedQty: readQuantity(cells, columns.orderedQty),
      packedVariant: readCell(cells, columns.packedVariant),
      packedQty: readQuantity(cells, columns.packedQty),
      itemCondition: readCell(cells, columns.itemCondition),
      severity: readCell(cells, columns.severity),
      note: readCell(cells, columns.note),
    };

    row.contentHash = hashRow(row);
    rows.push(row);
  }

  return rows;
}

function resolveColumns(headerCells: string[]): ColumnMap {
  const columns = { ...FALLBACK_COLUMNS };
  const normalized = headerCells.map((cell) => cell.trim().toLowerCase());

  for (const { field, match } of HEADER_MATCHERS) {
    const index = normalized.findIndex(match);

    if (index >= 0) {
      columns[field] = index;
    }
  }

  return columns;
}

function readCell(cells: string[], index: number): string | null {
  const value = cells[index]?.trim();
  return value || null;
}

function readQuantity(cells: string[], index: number): number | null {
  const value = readCell(cells, index);

  if (!value) {
    return null;
  }

  const parsed = Number(value.replace(/[^\d.-]/g, ''));
  return Number.isFinite(parsed) ? Math.trunc(parsed) : null;
}

function parseVietnameseDate(value: string | null): Date | null {
  if (!value) {
    return null;
  }

  const match = value.trim().match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);

  if (!match) {
    return null;
  }

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (date.getUTCDate() !== day || date.getUTCMonth() !== month - 1) {
    return null;
  }

  return date;
}

function hashRow(row: ReturnSheetRow): string {
  const payload = [
    row.reportDate,
    row.orderCode,
    row.channel,
    row.productName,
    row.orderedVariant,
    row.orderedQty,
    row.packedVariant,
    row.packedQty,
    row.itemCondition,
    row.severity,
    row.note,
  ].map((value) => (value === null ? '' : String(value)));

  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

// CSV parser theo RFC 4180: hỗ trợ ô có dấu phẩy, xuống dòng và dấu nháy kép escape "".
function parseCsv(input: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let field = '';
  let inQuotes = false;
  let index = 0;

  const pushField = () => {
    record.push(field);
    field = '';
  };

  const pushRecord = () => {
    pushField();
    records.push(record);
    record = [];
  };

  while (index < input.length) {
    const char = input[index];

    if (inQuotes) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          field += '"';
          index += 2;
          continue;
        }

        inQuotes = false;
        index += 1;
        continue;
      }

      field += char;
      index += 1;
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      index += 1;
      continue;
    }

    if (char === ',') {
      pushField();
      index += 1;
      continue;
    }

    if (char === '\r') {
      index += 1;
      continue;
    }

    if (char === '\n') {
      pushRecord();
      index += 1;
      continue;
    }

    field += char;
    index += 1;
  }

  if (field.length > 0 || record.length > 0) {
    pushRecord();
  }

  return records;
}
