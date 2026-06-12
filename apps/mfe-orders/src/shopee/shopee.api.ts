import { apiRequest } from '../api/client';
import type { AddFlashSalePayload, ShopeeFlashSaleItem, ShopeeShopItem, ShopeeStatus, ShopeeTimeSlot } from './shopee.types';

export async function fetchShopeeStatus(accessToken: string): Promise<ShopeeStatus> {
  return apiRequest<ShopeeStatus>('/api/shopee/auth/status', {
    accessToken,
    fallbackError: 'Không kiểm tra được trạng thái kết nối Shopee',
  });
}

export async function fetchShopeeAuthUrl(accessToken: string): Promise<string> {
  const data = await apiRequest<{ url: string }>('/api/shopee/auth/url', {
    accessToken,
    fallbackError: 'Không lấy được URL đăng nhập Shopee',
  });
  return data.url;
}

export async function saveShopeePartnerConfig(accessToken: string, partnerId: string, partnerKey: string, isSandbox: boolean): Promise<void> {
  await apiRequest('/api/shopee/config', {
    accessToken,
    method: 'POST',
    body: { partnerId, partnerKey, isSandbox },
    fallbackError: 'Lưu cấu hình thất bại',
  });
}

export async function disconnectShop(accessToken: string, shopId: number): Promise<void> {
  await apiRequest(`/api/shopee/shops/${shopId}`, {
    accessToken,
    method: 'DELETE',
    fallbackError: 'Ngắt kết nối shop thất bại',
  });
}

export async function fetchFlashSaleSlots(accessToken: string, shopId: number): Promise<ShopeeTimeSlot[]> {
  const data = await apiRequest<{ slots: ShopeeTimeSlot[] }>(`/api/shopee/flash-sale/slots?shopId=${shopId}`, {
    accessToken,
    fallbackError: 'Không tải được danh sách slot Flash Sale',
  });
  return data.slots;
}

export async function fetchSlotItems(
  accessToken: string,
  shopId: number,
  timeslotId: number,
  pageNo = 0,
  pageSize = 20,
): Promise<{ items: ShopeeFlashSaleItem[]; total: number }> {
  const params = new URLSearchParams({ shopId: String(shopId), pageNo: String(pageNo), pageSize: String(pageSize) });
  return apiRequest<{ items: ShopeeFlashSaleItem[]; total: number }>(`/api/shopee/flash-sale/slots/${timeslotId}/items?${params}`, {
    accessToken,
    fallbackError: 'Không tải được sản phẩm trong slot',
  });
}

export async function addFlashSaleItems(
  accessToken: string,
  shopId: number,
  timeslotId: number,
  items: AddFlashSalePayload[],
): Promise<void> {
  await apiRequest(`/api/shopee/flash-sale/slots/${timeslotId}/items`, {
    accessToken,
    method: 'POST',
    body: { items, shopId },
    fallbackError: 'Đăng ký Flash Sale thất bại',
  });
}

export async function deleteFlashSaleItems(
  accessToken: string,
  shopId: number,
  timeslotId: number,
  itemIds: number[],
): Promise<void> {
  await apiRequest(`/api/shopee/flash-sale/slots/${timeslotId}/items`, {
    accessToken,
    method: 'DELETE',
    body: { item_ids: itemIds, shopId },
    fallbackError: 'Xóa sản phẩm Flash Sale thất bại',
  });
}

export async function fetchShopItems(
  accessToken: string,
  shopId: number,
  offset = 0,
  pageSize = 50,
): Promise<{ items: ShopeeShopItem[]; hasNext: boolean; nextOffset: number }> {
  const params = new URLSearchParams({ shopId: String(shopId), offset: String(offset), pageSize: String(pageSize) });
  return apiRequest<{ items: ShopeeShopItem[]; hasNext: boolean; nextOffset: number }>(`/api/shopee/products?${params}`, {
    accessToken,
    fallbackError: 'Không tải được sản phẩm Shopee',
  });
}
