export type AppConfig = {
  nodeEnv: string;
  host: string;
  port: number;
  corsOrigin: string;
  databaseUrl: string;
  uploadDir: string;
  maxUploadBytes: number;
  jwtSecret: string;
  jwtExpiresIn: string;
  allowResetTokenResponse: boolean;
  adminEmail: string;
  adminUsername: string;
  adminPhone: string;
  adminPassword: string;
  adminName: string;
  returnSheetId: string | null;
  returnSheetGid: string;
  returnSheetPollSeconds: number;
  googleSaEmail: string | null;
  googleSaPrivateKey: string | null;
  shippingFee: number | null;
};

export function loadConfig(): AppConfig {
  return {
    nodeEnv: readEnv('NODE_ENV', 'development'),
    host: readEnv('HOST', '0.0.0.0'),
    port: readPort(readEnv('PORT', '4000')),
    corsOrigin: readEnv('CORS_ORIGIN', 'http://localhost:5173'),
    databaseUrl: readRequiredEnv('DATABASE_URL'),
    uploadDir: readEnv('UPLOAD_DIR', 'uploads'),
    maxUploadBytes: readPositiveIntEnv('MAX_UPLOAD_BYTES', 5 * 1024 * 1024),
    jwtSecret: readRequiredEnv('JWT_SECRET'),
    jwtExpiresIn: readEnv('JWT_EXPIRES_IN', '8h'),
    allowResetTokenResponse: readBooleanEnv('ALLOW_RESET_TOKEN_RESPONSE', false),
    adminEmail: readEnv('ADMIN_EMAIL', 'admin@hastore.local'),
    adminUsername: readEnv('ADMIN_USERNAME', 'admin'),
    adminPhone: readEnv('ADMIN_PHONE', ''),
    adminPassword: readEnv('ADMIN_PASSWORD', ''),
    adminName: readEnv('ADMIN_NAME', 'Hastore Admin'),
    returnSheetId: readOptionalEnv('RETURN_SHEET_ID'),
    returnSheetGid: readEnv('RETURN_SHEET_GID', '0'),
    returnSheetPollSeconds: readPositiveIntEnv('RETURN_SHEET_POLL_SECONDS', 60),
    googleSaEmail: readOptionalEnv('GOOGLE_SA_EMAIL'),
    // Private key trong .env dùng \n thay cho xuống dòng thật.
    googleSaPrivateKey: readOptionalEnv('GOOGLE_SA_PRIVATE_KEY')?.replace(/\\n/g, '\n') ?? null,
    // Phí giao hàng cố định cho đơn đặt trên web. Bỏ trống thì web báo "cửa hàng sẽ báo phí".
    shippingFee: readOptionalAmountEnv('SHIPPING_FEE'),
  };
}

function readEnv(name: string, fallback: string): string {
  return process.env[name]?.trim() || fallback;
}

function readOptionalEnv(name: string): string | null {
  const value = process.env[name]?.trim();
  return value || null;
}

function readRequiredEnv(name: string): string {
  const value = process.env[name]?.trim();

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

function readOptionalAmountEnv(name: string): number | null {
  const value = readOptionalEnv(name);

  if (value === null) {
    return null;
  }

  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`Invalid amount environment variable ${name}: ${value}`);
  }

  return parsed;
}

function readPort(value: string): number {
  const port = Number(value);

  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT value: ${value}`);
  }

  return port;
}

function readPositiveIntEnv(name: string, fallback: number): number {
  const value = process.env[name]?.trim();

  if (!value) {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid positive integer environment variable ${name}: ${value}`);
  }

  return parsed;
}

function readBooleanEnv(name: string, fallback: boolean): boolean {
  const value = process.env[name]?.trim().toLowerCase();

  if (!value) {
    return fallback;
  }

  if (['1', 'true', 'yes', 'y', 'on'].includes(value)) {
    return true;
  }

  if (['0', 'false', 'no', 'n', 'off'].includes(value)) {
    return false;
  }

  throw new Error(`Invalid boolean environment variable ${name}: ${value}`);
}
