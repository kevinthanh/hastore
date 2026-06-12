import type { ShopeeAuthService } from './shopee-auth.service.js';
import type { ShopeeClient } from './shopee.client.js';
import type { ShopeeAddFlashSaleItemPayload, ShopeeFlashSaleItem, ShopeeShopItem, ShopeeTimeSlot } from './shopee.types.js';

export class ShopeeFlashSaleService {
  constructor(
    private readonly client: ShopeeClient,
    private readonly authService: ShopeeAuthService,
  ) {}

  private async auth(shopId?: number): Promise<{ accessToken: string; shopId: number }> {
    const token = await this.authService.getValidToken(shopId);
    if (!token) throw new Error('Shop chưa được kết nối hoặc phiên đã hết hạn. Vui lòng đăng nhập lại.');
    return token;
  }

  async getTimeSlots(shopId?: number): Promise<ShopeeTimeSlot[]> {
    const { accessToken, shopId: sid } = await this.auth(shopId);
    return this.client.getFlashSaleTimeSlots(accessToken, sid);
  }

  async getSlotItems(timeslotId: number, shopId?: number, pageNo = 0, pageSize = 20): Promise<{ items: ShopeeFlashSaleItem[]; total: number }> {
    const { accessToken, shopId: sid } = await this.auth(shopId);
    const result = await this.client.getFlashSaleItems(accessToken, sid, timeslotId, pageNo, pageSize);
    return { items: result.items ?? [], total: result.total_count ?? 0 };
  }

  async addItems(timeslotId: number, items: ShopeeAddFlashSaleItemPayload[], shopId?: number): Promise<unknown> {
    const { accessToken, shopId: sid } = await this.auth(shopId);
    return this.client.addFlashSaleItems(accessToken, sid, timeslotId, items);
  }

  async deleteItems(timeslotId: number, itemIds: number[], shopId?: number): Promise<unknown> {
    const { accessToken, shopId: sid } = await this.auth(shopId);
    return this.client.deleteFlashSaleItems(accessToken, sid, timeslotId, itemIds);
  }

  async getShopItems(offset = 0, pageSize = 50, shopId?: number): Promise<{ items: ShopeeShopItem[]; hasNext: boolean; nextOffset: number }> {
    const { accessToken, shopId: sid } = await this.auth(shopId);
    const result = await this.client.getShopItems(accessToken, sid, offset, pageSize);
    return { items: result.item ?? [], hasNext: result.has_next_page ?? false, nextOffset: result.next_offset ?? 0 };
  }
}
