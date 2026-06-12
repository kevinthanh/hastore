import crypto from 'node:crypto';
import type {
  ShopeeAddFlashSaleItemPayload,
  ShopeeApiResponse,
  ShopeeFlashSaleItemsResponse,
  ShopeeSlotsResponse,
  ShopeeShopItemsResponse,
  ShopeeTimeSlot,
  ShopeeTokenResponse,
} from './shopee.types.js';

type ShopeeClientOptions = {
  partnerId: number;
  partnerKey: string;
  isSandbox?: boolean;
};

export class ShopeeRequestError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

export class ShopeeClient {
  private readonly partnerId: number;
  private readonly partnerKey: string;
  private readonly baseUrl: string;

  constructor(options: ShopeeClientOptions) {
    this.partnerId = options.partnerId;
    this.partnerKey = options.partnerKey;
    this.baseUrl = options.isSandbox
      ? 'https://partner.test-stable.shopeemobile.com'
      : 'https://partner.shopeemobile.com';
  }

  private sign(apiPath: string, timestamp: number, accessToken?: string, shopId?: number): string {
    const parts: (string | number)[] = [this.partnerId, apiPath, timestamp];
    if (accessToken !== undefined && shopId !== undefined) {
      parts.push(accessToken, shopId);
    }
    return crypto.createHmac('sha256', this.partnerKey).update(parts.join('')).digest('hex');
  }

  private buildShopUrl(path: string, accessToken: string, shopId: number): URL {
    const timestamp = Math.floor(Date.now() / 1000);
    const sign = this.sign(path, timestamp, accessToken, shopId);
    const url = new URL(this.baseUrl + path);
    url.searchParams.set('partner_id', String(this.partnerId));
    url.searchParams.set('timestamp', String(timestamp));
    url.searchParams.set('access_token', accessToken);
    url.searchParams.set('shop_id', String(shopId));
    url.searchParams.set('sign', sign);
    return url;
  }

  private buildPartnerUrl(path: string): URL {
    const timestamp = Math.floor(Date.now() / 1000);
    const sign = this.sign(path, timestamp);
    const url = new URL(this.baseUrl + path);
    url.searchParams.set('partner_id', String(this.partnerId));
    url.searchParams.set('timestamp', String(timestamp));
    url.searchParams.set('sign', sign);
    return url;
  }

  private async assertOk<T>(response: ShopeeApiResponse<T>): Promise<T> {
    if (response.error && response.error !== '') {
      throw new ShopeeRequestError(response.message || response.error, response.error);
    }
    return response.response;
  }

  buildAuthUrl(redirectUrl: string): string {
    const path = '/web/v2/oauth/shopee_auth';
    const timestamp = Math.floor(Date.now() / 1000);
    const sign = this.sign(path, timestamp);
    const url = new URL(this.baseUrl + path);
    url.searchParams.set('partner_id', String(this.partnerId));
    url.searchParams.set('timestamp', String(timestamp));
    url.searchParams.set('redirect', redirectUrl);
    url.searchParams.set('sign', sign);
    return url.toString();
  }

  async exchangeToken(code: string, shopId: number): Promise<ShopeeTokenResponse> {
    const path = '/api/v2/auth/token/get';
    const url = this.buildPartnerUrl(path);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, shop_id: shopId, partner_id: this.partnerId }),
    });
    const data = (await res.json()) as ShopeeApiResponse<ShopeeTokenResponse>;
    return this.assertOk(data);
  }

  async refreshToken(refreshToken: string, shopId: number): Promise<ShopeeTokenResponse> {
    const path = '/api/v2/auth/access_token/get';
    const url = this.buildPartnerUrl(path);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken, shop_id: shopId, partner_id: this.partnerId }),
    });
    const data = (await res.json()) as ShopeeApiResponse<ShopeeTokenResponse>;
    return this.assertOk(data);
  }

  async getFlashSaleTimeSlots(accessToken: string, shopId: number): Promise<ShopeeTimeSlot[]> {
    const url = this.buildShopUrl('/api/v2/flashsale/get_time_slot_id', accessToken, shopId);
    const res = await fetch(url);
    const data = (await res.json()) as ShopeeApiResponse<ShopeeSlotsResponse>;
    const response = await this.assertOk(data);
    return response.timeslot ?? [];
  }

  async getFlashSaleItems(
    accessToken: string,
    shopId: number,
    timeslotId: number,
    pageNo = 0,
    pageSize = 20,
  ): Promise<ShopeeFlashSaleItemsResponse> {
    const url = this.buildShopUrl('/api/v2/flashsale/get_flashsale_item_list', accessToken, shopId);
    url.searchParams.set('timeslot_id', String(timeslotId));
    url.searchParams.set('page_no', String(pageNo));
    url.searchParams.set('page_size', String(pageSize));
    const res = await fetch(url);
    const data = (await res.json()) as ShopeeApiResponse<ShopeeFlashSaleItemsResponse>;
    return this.assertOk(data);
  }

  async addFlashSaleItems(
    accessToken: string,
    shopId: number,
    timeslotId: number,
    items: ShopeeAddFlashSaleItemPayload[],
  ): Promise<unknown> {
    const url = this.buildShopUrl('/api/v2/flashsale/add_flashsale_items', accessToken, shopId);
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ timeslot_id: timeslotId, items }),
    });
    const data = (await res.json()) as ShopeeApiResponse<unknown>;
    return this.assertOk(data);
  }

  async deleteFlashSaleItems(
    accessToken: string,
    shopId: number,
    timeslotId: number,
    itemIds: number[],
  ): Promise<unknown> {
    const url = this.buildShopUrl('/api/v2/flashsale/delete_flashsale_items', accessToken, shopId);
    const res = await fetch(url, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ timeslot_id: timeslotId, item_list: itemIds.map((id) => ({ item_id: id })) }),
    });
    const data = (await res.json()) as ShopeeApiResponse<unknown>;
    return this.assertOk(data);
  }

  async getShopItems(accessToken: string, shopId: number, offset = 0, pageSize = 50): Promise<ShopeeShopItemsResponse> {
    const url = this.buildShopUrl('/api/v2/product/get_item_list', accessToken, shopId);
    url.searchParams.set('offset', String(offset));
    url.searchParams.set('page_size', String(pageSize));
    url.searchParams.set('item_status', 'NORMAL');
    const res = await fetch(url);
    const data = (await res.json()) as ShopeeApiResponse<ShopeeShopItemsResponse>;
    return this.assertOk(data);
  }
}
