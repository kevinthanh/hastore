import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { UPLOAD_URL_PREFIX } from '../uploads/uploads.routes.js';

/** Các vị trí web bán hàng biết cách hiển thị. */
const BANNER_POSITIONS = ['home_top', 'home_sidebar', 'home_middle', 'floating', 'auth_side'] as const;
type BannerPosition = (typeof BANNER_POSITIONS)[number];

export async function registerBannerRoutes(app: FastifyInstance): Promise<void> {
  const preHandler = (request: FastifyRequest, reply: FastifyReply) => authenticateRequest(app, request, reply);
  const orderBy = [{ position: 'asc' as const }, { sortOrder: 'asc' as const }, { createdAt: 'desc' as const }];

  app.get('/api/public/banners', async () => {
    const now = new Date();
    const banners = await app.prisma.banner.findMany({
      where: {
        isActive: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
      },
      orderBy,
      select: { id: true, position: true, title: true, imageUrl: true, linkUrl: true },
    });

    return { items: banners };
  });

  app.get('/api/banners', { preHandler }, async () => ({ items: await app.prisma.banner.findMany({ orderBy }) }));

  app.post('/api/banners', { preHandler }, async (request, reply) => {
    const data = readBanner(request.body);

    if (typeof data === 'string') {
      return reply.code(400).send({ message: data });
    }

    return reply.code(201).send(await app.prisma.banner.create({ data }));
  });

  app.put<{ Params: { id: string } }>('/api/banners/:id', { preHandler }, async (request, reply) => {
    const data = readBanner(request.body);

    if (typeof data === 'string') {
      return reply.code(400).send({ message: data });
    }

    const { count } = await app.prisma.banner.updateMany({ where: { id: request.params.id }, data });
    return count ? { id: request.params.id } : reply.code(404).send({ message: 'Không tìm thấy banner.' });
  });

  app.delete<{ Params: { id: string } }>('/api/banners/:id', { preHandler }, async (request, reply) => {
    const { count } = await app.prisma.banner.deleteMany({ where: { id: request.params.id } });
    return count ? reply.code(204).send() : reply.code(404).send({ message: 'Không tìm thấy banner.' });
  });
}

/** Trả về dữ liệu đã kiểm tra, hoặc chuỗi lỗi. */
function readBanner(body: unknown) {
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
  const position = text(record.position) as BannerPosition;
  const title = text(record.title);
  const imageUrl = text(record.imageUrl);
  const linkUrl = text(record.linkUrl);
  const sortOrder = record.sortOrder ?? 0;
  const startsAt = readDate(record.startsAt);
  const endsAt = readDate(record.endsAt);

  if (!BANNER_POSITIONS.includes(position)) return 'Vị trí hiển thị không hợp lệ.';
  if (!title || title.length > 150) return 'Nhập tên banner (tối đa 150 ký tự).';
  if (!imageUrl.startsWith(UPLOAD_URL_PREFIX)) return 'Bạn hãy tải ảnh banner lên.';
  // Chỉ nhận đường dẫn trong web hoặc http(s), chặn các dạng như javascript:.
  if (linkUrl && !/^(\/(?![/\\])|https?:\/\/)\S*$/i.test(linkUrl)) {
    return 'Liên kết phải bắt đầu bằng "/" hoặc "https://".';
  }
  if (!Number.isInteger(sortOrder) || Math.abs(sortOrder as number) > 10_000) return 'Thứ tự phải là số nguyên.';
  if (startsAt === undefined || endsAt === undefined) return 'Thời gian hiển thị không hợp lệ.';
  if (startsAt && endsAt && endsAt <= startsAt) return 'Thời gian kết thúc phải sau thời gian bắt đầu.';

  return {
    position,
    title,
    imageUrl,
    linkUrl: linkUrl || null,
    sortOrder: sortOrder as number,
    isActive: record.isActive !== false,
    startsAt,
    endsAt,
  };
}

/** null: không giới hạn. undefined: giá trị sai. */
function readDate(value: unknown) {
  if (value === null || value === undefined || value === '') return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? undefined : date;
}
