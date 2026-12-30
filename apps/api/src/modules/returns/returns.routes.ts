import type { FastifyInstance } from 'fastify';
import { authenticateRequest } from '../auth/auth.middleware.js';
import { createGoogleSheetsClient } from './returns.google.js';
import { buildReturnSheetEditUrl, ReturnSheetError } from './returns.sheet.js';
import { ReturnsService } from './returns.service.js';

export async function registerReturnRoutes(app: FastifyInstance): Promise<void> {
  const sheetId = app.config.returnSheetId;
  const sheetGid = app.config.returnSheetGid;
  const googleSheets = sheetId
    ? createGoogleSheetsClient({
        saEmail: app.config.googleSaEmail,
        saPrivateKey: app.config.googleSaPrivateKey,
        spreadsheetId: sheetId,
        sheetGid,
      })
    : null;

  const buildService = () => new ReturnsService(app.prisma, sheetId ?? '', sheetGid, googleSheets);

  app.get('/api/returns', { preHandler: (request, reply) => authenticateRequest(app, request, reply) }, async () => {
    if (!sheetId) {
      return {
        items: [],
        summary: { total: 0, today: 0, last7Days: 0, unreviewed: 0, bySeverity: [], byChannel: [], byCondition: [] },
        changes: [],
        sync: { lastRunAt: null, lastSuccessAt: null, lastChangeAt: null, lastError: null },
        config: {
          sheetConfigured: false,
          sheetUrl: null,
          pollSeconds: app.config.returnSheetPollSeconds,
          colorConfigured: false,
        },
      };
    }

    const dashboard = await buildService().getDashboard();

    return {
      ...dashboard,
      config: {
        sheetConfigured: true,
        sheetUrl: buildReturnSheetEditUrl(sheetId, sheetGid),
        pollSeconds: app.config.returnSheetPollSeconds,
        colorConfigured: googleSheets !== null,
      },
    };
  });

  app.post(
    '/api/returns/sync',
    { preHandler: (request, reply) => authenticateRequest(app, request, reply) },
    async (request, reply) => {
      if (!sheetId) {
        return reply.code(409).send({ message: 'Chưa cấu hình RETURN_SHEET_ID nên không thể đồng bộ.' });
      }

      try {
        return await buildService().syncFromSheet();
      } catch (error) {
        if (error instanceof ReturnSheetError) {
          return reply.code(502).send({ message: error.message });
        }

        app.log.error({ err: error }, 'Return sheet manual sync failed');
        return reply.code(502).send({ message: 'Đồng bộ Google Sheet thất bại.' });
      }
    },
  );

  app.post(
    '/api/returns/confirm',
    { preHandler: (request, reply) => authenticateRequest(app, request, reply) },
    async (request, reply) => {
      if (!sheetId) {
        return reply.code(409).send({ message: 'Chưa cấu hình RETURN_SHEET_ID nên không thể xác nhận.' });
      }

      const body = (request.body ?? {}) as { itemIds?: unknown };
      const itemIds = Array.isArray(body.itemIds)
        ? body.itemIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
        : undefined;

      const reviewerName = request.authUser?.name || request.authUser?.email || null;
      const result = await buildService().confirmReview(itemIds, reviewerName);

      return result;
    },
  );
}
