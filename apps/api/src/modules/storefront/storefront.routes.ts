import type { FastifyInstance } from 'fastify';
import { PRODUCT_SORTS, StorefrontService } from './storefront.service.js';

const DEFAULT_LIMIT = 24;
const MAX_LIMIT = 60;

export async function registerStorefrontRoutes(app: FastifyInstance): Promise<void> {
  const service = new StorefrontService(app.prisma);

  app.get('/api/public/categories', async () => service.getCategoryTree());

  app.get('/api/public/products', async (request, reply) => {
    const query = request.query as Record<string, unknown>;
    const result = await service.listProducts({
      page: readPositiveInt(query.page) ?? 1,
      limit: Math.min(readPositiveInt(query.limit) ?? DEFAULT_LIMIT, MAX_LIMIT),
      sort: PRODUCT_SORTS.find((sort) => sort === query.sort) ?? 'newest',
      category: readString(query.category),
      // Chọn nhiều thương hiệu bằng cách lặp lại tham số: ?brand=A&brand=B
      brands: [query.brand]
        .flat()
        .map(readString)
        .filter((brand) => brand !== undefined),
      minPrice: readPrice(query.minPrice),
      maxPrice: readPrice(query.maxPrice),
      onSale: query.onSale === 'true',
      sold: query.sold === 'true',
      search: readString(query.search)?.slice(0, 100),
    });

    return result ?? reply.code(404).send({ message: 'Không tìm thấy danh mục.' });
  });

  app.get('/api/public/products/:slug', async (request, reply) => {
    const { slug } = request.params as { slug: string };
    const product = await service.getProduct(slug);

    return product ?? reply.code(404).send({ message: 'Không tìm thấy sản phẩm.' });
  });
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function readPositiveInt(value: unknown): number | undefined {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function readPrice(value: unknown): number | undefined {
  const parsed = readString(value) === undefined ? Number.NaN : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}
