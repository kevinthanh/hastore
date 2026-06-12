import { createHmac, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { upsertWooOrder } from '../orders/orders.repository.js';
import type { WooOrder } from '../woocommerce/woocommerce.types.js';
import { broadcaster, type OrderBroadcastPayload } from '../../realtime/broadcaster.js';

export async function registerWebhookRoutes(app: FastifyInstance): Promise<void> {
  app.register(async (scope) => {
    scope.addContentTypeParser('application/json', { parseAs: 'buffer' }, (req, body, done) => {
      try {
        const raw = body as Buffer;
        (req as unknown as Record<string, unknown>).rawBody = raw;
        done(null, JSON.parse(raw.toString('utf8')));
      } catch (err) {
        done(err as Error);
      }
    });

    scope.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'buffer' }, (req, body, done) => {
      const raw = body as Buffer;
      (req as unknown as Record<string, unknown>).rawBody = raw;
      done(null, Object.fromEntries(new URLSearchParams(raw.toString('utf8'))));
    });

    scope.post('/api/webhooks/order', async (request, reply) => {
      const topic = request.headers['x-wc-webhook-topic'] as string | undefined;
      const signature = request.headers['x-wc-webhook-signature'] as string | undefined;
      const rawBody = (request as unknown as Record<string, unknown>).rawBody as Buffer | undefined;
      const body = request.body as Record<string, unknown> | undefined;

      if (!rawBody) {
        return reply.code(400).send({ message: 'Empty body.' });
      }

      if (isWooCommercePing(body)) {
        return {
          received: true,
          ping: true,
        };
      }

      const secret = app.config.woocommerceWebhookSecret;
      if (secret) {
        if (!signature || !verifyWebhookSignature(rawBody, signature, secret)) {
          return reply.code(401).send({ message: 'Invalid webhook signature.' });
        }
      }

      const payload = request.body as WooOrder;

      if (typeof payload?.id !== 'number') {
        return reply.code(400).send({ message: 'Invalid order payload.' });
      }

      await app.prisma.webhookEvent.create({
        data: {
          source: 'woocommerce',
          eventId: `wc-order-${payload.id}-${Date.now()}`,
          topic: topic ?? 'order.unknown',
          status: 'received',
          payload: payload as unknown as object,
        },
      });

      try {
        await upsertWooOrder(app.prisma, payload);

        const broadcastPayload: OrderBroadcastPayload = {
          wooOrderId: payload.id,
          number: payload.number ?? null,
          status: payload.status,
          customerName: buildCustomerName(payload),
          total: payload.total ?? '0',
        };

        broadcaster.broadcast(broadcastPayload);
      } catch (error) {
        app.log.error(error, 'Failed to process webhook order');
        return reply.code(500).send({ message: 'Failed to process order.' });
      }

      return { received: true };
    });
  });
}

function verifyWebhookSignature(rawBody: Buffer, signature: string, secret: string): boolean {
  const expected = createHmac('sha256', secret).update(rawBody).digest('base64');
  try {
    return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  } catch {
    return false;
  }
}

function isWooCommercePing(body: Record<string, unknown> | undefined): boolean {
  return typeof body?.webhook_id === 'string' && typeof body.id !== 'number';
}

function buildCustomerName(order: WooOrder): string | null {
  const first = order.billing?.first_name ?? '';
  const last = order.billing?.last_name ?? '';
  const name = `${first} ${last}`.trim();
  return name || null;
}
