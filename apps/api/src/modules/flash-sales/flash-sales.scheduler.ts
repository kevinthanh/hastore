import type { FastifyInstance } from 'fastify';
import { FlashSalesService } from './flash-sales.service.js';

const FLASH_SALE_SYNC_INTERVAL_MS = 60_000;

export function startFlashSaleScheduler(app: FastifyInstance): NodeJS.Timeout {
  const service = new FlashSalesService(app.prisma);

  const run = async () => {
    try {
      await service.syncDueCampaigns();
    } catch (error) {
      app.log.error({ err: error }, 'Flash Sale scheduler failed');
    }
  };

  void run();
  return setInterval(() => void run(), FLASH_SALE_SYNC_INTERVAL_MS);
}
