import { importPKCS8, SignJWT } from 'jose';

const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const SHEET_COLUMN_COUNT = 11;

export class GoogleSheetsError extends Error {}

export type SheetRowColor = 'reviewed' | 'clear';

// Light green 3 của Google Sheets cho dòng đã kiểm tra; clear trả về nền trắng.
const rowColors: Record<SheetRowColor, { red: number; green: number; blue: number }> = {
  reviewed: { red: 0.851, green: 0.918, blue: 0.827 },
  clear: { red: 1, green: 1, blue: 1 },
};

export type GoogleSheetsConfig = {
  saEmail: string;
  saPrivateKey: string;
  spreadsheetId: string;
  sheetGid: string;
};

export class GoogleSheetsClient {
  private accessToken: string | null = null;
  private accessTokenExpiresAt = 0;

  constructor(private readonly config: GoogleSheetsConfig) {}

  /**
   * Tô nền các dòng trên sheet theo số dòng thật (1-based, dòng 1 là header).
   * Google formatting bám theo ô nên khi thêm/xóa dòng trên sheet, màu dịch theo dữ liệu.
   */
  async colorRows(rowNumbers: number[], color: SheetRowColor): Promise<void> {
    if (rowNumbers.length === 0) {
      return;
    }

    const sheetId = Number(this.config.sheetGid);

    if (!Number.isInteger(sheetId)) {
      throw new GoogleSheetsError(`RETURN_SHEET_GID không hợp lệ: ${this.config.sheetGid}`);
    }

    const requests = mergeContiguousRows(rowNumbers).map(([start, end]) => ({
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: start - 1,
          endRowIndex: end,
          startColumnIndex: 0,
          endColumnIndex: SHEET_COLUMN_COUNT,
        },
        cell: { userEnteredFormat: { backgroundColor: rowColors[color] } },
        fields: 'userEnteredFormat.backgroundColor',
      },
    }));

    const token = await this.getAccessToken();
    const response = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(this.config.spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests }),
      },
    );

    if (!response.ok) {
      const body = await response.text();
      throw new GoogleSheetsError(`Google Sheets API trả về HTTP ${response.status}: ${readGoogleErrorMessage(body)}`);
    }
  }

  private async getAccessToken(): Promise<string> {
    if (this.accessToken && Date.now() < this.accessTokenExpiresAt - 60_000) {
      return this.accessToken;
    }

    let privateKey;

    try {
      privateKey = await importPKCS8(this.config.saPrivateKey, 'RS256');
    } catch {
      throw new GoogleSheetsError('GOOGLE_SA_PRIVATE_KEY không đúng định dạng PKCS8 PEM.');
    }

    const assertion = await new SignJWT({ scope: SHEETS_SCOPE })
      .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
      .setIssuer(this.config.saEmail)
      .setAudience(TOKEN_ENDPOINT)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(privateKey);

    const response = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new GoogleSheetsError(`Không lấy được access token Google: ${readGoogleErrorMessage(body)}`);
    }

    const payload = (await response.json()) as { access_token?: string; expires_in?: number };

    if (!payload.access_token) {
      throw new GoogleSheetsError('Google không trả về access token.');
    }

    this.accessToken = payload.access_token;
    this.accessTokenExpiresAt = Date.now() + (payload.expires_in ?? 3600) * 1000;

    return this.accessToken;
  }
}

export function createGoogleSheetsClient(options: {
  saEmail: string | null;
  saPrivateKey: string | null;
  spreadsheetId: string;
  sheetGid: string;
}): GoogleSheetsClient | null {
  if (!options.saEmail || !options.saPrivateKey) {
    return null;
  }

  return new GoogleSheetsClient({
    saEmail: options.saEmail,
    saPrivateKey: options.saPrivateKey,
    spreadsheetId: options.spreadsheetId,
    sheetGid: options.sheetGid,
  });
}

function mergeContiguousRows(rowNumbers: number[]): Array<[number, number]> {
  const sorted = [...new Set(rowNumbers)].sort((a, b) => a - b);
  const ranges: Array<[number, number]> = [];

  for (const row of sorted) {
    const last = ranges[ranges.length - 1];

    if (last && row === last[1] + 1) {
      last[1] = row;
    } else {
      ranges.push([row, row]);
    }
  }

  return ranges;
}

function readGoogleErrorMessage(body: string): string {
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string } | string; error_description?: string };

    if (typeof parsed.error === 'object' && parsed.error?.message) {
      return parsed.error.message;
    }

    if (typeof parsed.error === 'string') {
      return parsed.error_description ? `${parsed.error}: ${parsed.error_description}` : parsed.error;
    }
  } catch {
    // body không phải JSON thì trả nguyên văn rút gọn.
  }

  return body.slice(0, 300);
}
