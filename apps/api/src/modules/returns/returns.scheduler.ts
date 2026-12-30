import type { FastifyInstance } from 'fastify';
import { createGoogleSheetsClient } from './returns.google.js';
import { ReturnsService } from './returns.service.js';

export function startReturnSheetScheduler(app: FastifyInstance): NodeJS.Timeout | null {
  const sheetId = app.config.returnSheetId;

  if (!sheetId) {
    app.log.info('RETURN_SHEET_ID chưa cấu hình — bỏ qua theo dõi Google Sheet trả hàng.');
    return null;
  }

  const googleSheets = createGoogleSheetsClient({
    saEmail: app.config.googleSaEmail,
    saPrivateKey: app.config.googleSaPrivateKey,
    spreadsheetId: sheetId,
    sheetGid: app.config.returnSheetGid,
  });

  const service = new ReturnsService(app.prisma, sheetId, app.config.returnSheetGid, googleSheets);

  const run = async () => {
    try {
      const result = await service.syncFromSheet();

      if (result.added > 0 || result.updated > 0 || result.removed > 0) {
        app.log.info(result, 'Return sheet changed');
      }
    } catch (error) {
      app.log.error({ err: error }, 'Return sheet scheduler failed');
    }
  };

  void run();
  return setInterval(() => void run(), app.config.returnSheetPollSeconds * 1_000);
}
