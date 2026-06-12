import type { FastifyInstance } from 'fastify';
import { WooCommerceClient } from '../woocommerce/woocommerce.client.js';
import { FlashSalesService } from './flash-sales.service.js';

const FLASH_SALE_SYNC_INTERVAL_MS = 60_000;

export function startFlashSaleScheduler(app: FastifyInstance): NodeJS.Timeout {
  const service = new FlashSalesService(
    app.prisma,
    new WooCommerceClient({
      baseUrl: app.config.woocommerceUrl,
      consumerKey: app.config.woocommerceConsumerKey,
      consumerSecret: app.config.woocommerceConsumerSecret,
    }),
  );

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
