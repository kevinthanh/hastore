import type { PrismaDb } from '../../database/prisma.js';
import type { ShopeeClient } from './shopee.client.js';

export type ShopeeConnectedShop = {
  shopId: number;
  shopName: string | null;
  expiresAt: string;
};

export type ShopeeStatus = {
  configured: boolean;
  shops: ShopeeConnectedShop[];
};

export class ShopeeAuthService {
  constructor(
    private readonly prisma: PrismaDb,
    private readonly client: ShopeeClient | null = null,
  ) {}

  getAuthUrl(redirectUrl: string): string {
    return this.client!.buildAuthUrl(redirectUrl);
  }

  async handleCallback(code: string, shopId: number): Promise<void> {
    const tokenData = await this.client!.exchangeToken(code, shopId);
    const expiresAt = new Date(Date.now() + tokenData.expire_in * 1000);

    await this.prisma.shopeeCredential.upsert({
      where: { shopId: BigInt(shopId) },
      create: { shopId: BigInt(shopId), accessToken: tokenData.access_token, refreshToken: tokenData.refresh_token, expiresAt },
      update: { accessToken: tokenData.access_token, refreshToken: tokenData.refresh_token, expiresAt },
    });
  }

  async getStatus(): Promise<ShopeeStatus> {
    const credentials = await this.prisma.shopeeCredential.findMany({ orderBy: { updatedAt: 'desc' } });
    return {
      configured: this.client !== null,
      shops: credentials.map((c) => ({
        shopId: Number(c.shopId),
        shopName: c.shopName,
        expiresAt: c.expiresAt.toISOString(),
      })),
    };
  }

  async getValidToken(shopId?: number): Promise<{ accessToken: string; shopId: number } | null> {
    const credential = shopId
      ? await this.prisma.shopeeCredential.findUnique({ where: { shopId: BigInt(shopId) } })
      : await this.prisma.shopeeCredential.findFirst({ orderBy: { updatedAt: 'desc' } });

    if (!credential) return null;

    const sid = Number(credential.shopId);
    const fiveMinutes = 5 * 60 * 1000;

    if (credential.expiresAt.getTime() - Date.now() < fiveMinutes) {
      try {
        const tokenData = await this.client!.refreshToken(credential.refreshToken, sid);
        const expiresAt = new Date(Date.now() + tokenData.expire_in * 1000);
        await this.prisma.shopeeCredential.update({
          where: { shopId: credential.shopId },
          data: { accessToken: tokenData.access_token, refreshToken: tokenData.refresh_token, expiresAt },
        });
        return { accessToken: tokenData.access_token, shopId: sid };
      } catch {
        return null;
      }
    }

    return { accessToken: credential.accessToken, shopId: sid };
  }

  async disconnectShop(shopId: number): Promise<void> {
    await this.prisma.shopeeCredential.deleteMany({ where: { shopId: BigInt(shopId) } });
  }

  async getPartnerConfig(): Promise<{ partnerId: string; partnerKey: string; isSandbox: boolean } | null> {
    const config = await this.prisma.shopeeConfig.findUnique({ where: { id: 'default' } });
    if (!config) return null;
    return { partnerId: config.partnerId, partnerKey: config.partnerKey, isSandbox: config.isSandbox };
  }

  async savePartnerConfig(partnerId: string, partnerKey: string, isSandbox: boolean): Promise<void> {
    await this.prisma.shopeeConfig.upsert({
      where: { id: 'default' },
      create: { id: 'default', partnerId, partnerKey, isSandbox },
      update: { partnerId, partnerKey, isSandbox },
    });
  }
}
