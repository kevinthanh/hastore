export type AppConfig = {
  nodeEnv: string;
  host: string;
  port: number;
  corsOrigin: string;
  databaseUrl: string;
  woocommerceUrl: string;
  woocommerceConsumerKey: string;
  woocommerceConsumerSecret: string;
  woocommerceWebhookSecret: string | null;
  jwtSecret: string;
  jwtExpiresIn: string;
  allowResetTokenResponse: boolean;
  adminEmail: string;
  adminUsername: string;
  adminPhone: string;
  adminPassword: string;
  adminName: string;
  shopeePartnerId: string | null;
  shopeePartnerKey: string | null;
  shopeeRedirectUrl: string | null;
  shopeeFrontendUrl: string;
  shopeeIsSandbox: boolean;
};

export function loadConfig(): AppConfig {
  return {
    nodeEnv: readEnv('NODE_ENV', 'development'),
    host: readEnv('HOST', '0.0.0.0'),
    port: readPort(readEnv('PORT', '4000')),
    corsOrigin: readEnv('CORS_ORIGIN', 'http://localhost:5173'),
    databaseUrl: readRequiredEnv('DATABASE_URL'),
    woocommerceUrl: readRequiredEnv('WOOCOMMERCE_URL'),
    woocommerceConsumerKey: readRequiredEnv('WOOCOMMERCE_CONSUMER_KEY'),
    woocommerceConsumerSecret: readRequiredEnv('WOOCOMMERCE_CONSUMER_SECRET'),
    woocommerceWebhookSecret: readOptionalEnv('WOOCOMMERCE_WEBHOOK_SECRET'),
    jwtSecret: readRequiredEnv('JWT_SECRET'),
    jwtExpiresIn: readEnv('JWT_EXPIRES_IN', '8h'),
    allowResetTokenResponse: readBooleanEnv('ALLOW_RESET_TOKEN_RESPONSE', false),
    adminEmail: readEnv('ADMIN_EMAIL', 'admin@hastore.local'),
    adminUsername: readEnv('ADMIN_USERNAME', 'admin'),
    adminPhone: readEnv('ADMIN_PHONE', ''),
    adminPassword: readEnv('ADMIN_PASSWORD', ''),
    adminName: readEnv('ADMIN_NAME', 'Hastore Admin'),
    shopeePartnerId: readOptionalEnv('SHOPEE_PARTNER_ID'),
    shopeePartnerKey: readOptionalEnv('SHOPEE_PARTNER_KEY'),
    shopeeRedirectUrl: readOptionalEnv('SHOPEE_REDIRECT_URL'),
    shopeeFrontendUrl: readEnv('SHOPEE_FRONTEND_URL', 'http://localhost:5173'),
    shopeeIsSandbox: readBooleanEnv('SHOPEE_IS_SANDBOX', false),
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

function readPort(value: string): number {
  const port = Number(value);

  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`Invalid PORT value: ${value}`);
  }

  return port;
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
