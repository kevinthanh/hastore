import type { FastifyInstance } from 'fastify';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { InventoryService, type InventorySortField, type ListInventoryInput } from './inventory.service.js';

const SORT_FIELDS = new Set<InventorySortField>(['createdAt', 'sellable', 'stock', 'name']);

export async function registerInventoryRoutes(app: FastifyInstance): Promise<void> {
  const service = new InventoryService(app.prisma);

  app.get('/api/inventory', { preHandler: (request, reply) => authenticateRequest(app, request, reply) }, async (request) => {
    const query = (request.query && typeof request.query === 'object' ? request.query : {}) as Record<string, unknown>;
    const sort = readString(query.sort);

    const input: ListInventoryInput = {
      page: readPositiveInt(query.page, 1),
      limit: Math.min(readPositiveInt(query.limit, 20), 100),
      search: readString(query.search),
      category: readString(query.category),
      brand: readString(query.brand),
      status: readString(query.status),
      type: readString(query.type),
      stockStatus: readString(query.stockStatus),
      sort: sort && SORT_FIELDS.has(sort as InventorySortField) ? (sort as InventorySortField) : 'createdAt',
      order: query.order === 'asc' ? 'asc' : 'desc',
    };

    return service.listInventory(input);
  });
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function readPositiveInt(value: unknown, fallback: number): number {
  const numberValue = Number(value);
  return Number.isInteger(numberValue) && numberValue > 0 ? numberValue : fallback;
}
