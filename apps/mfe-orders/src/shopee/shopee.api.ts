import type { AddFlashSalePayload, ShopeeFlashSaleItem, ShopeeShopItem, ShopeeStatus, ShopeeTimeSlot } from './shopee.types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';

function authHeaders(accessToken: string): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}` };
}

async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { message?: unknown };
    return typeof body.message === 'string' && body.message.trim() ? body.message.trim() : fallback;
  } catch {
    return fallback;
  }
}

export async function fetchShopeeStatus(accessToken: string): Promise<ShopeeStatus> {
  const res = await fetch(`${API_BASE_URL}/api/shopee/auth/status`, { headers: authHeaders(accessToken) });
  if (!res.ok) throw new Error(await readError(res, 'Không kiểm tra được trạng thái kết nối Shopee'));
  return (await res.json()) as ShopeeStatus;
}

export async function fetchShopeeAuthUrl(accessToken: string): Promise<string> {
  const res = await fetch(`${API_BASE_URL}/api/shopee/auth/url`, { headers: authHeaders(accessToken) });
  if (!res.ok) throw new Error(await readError(res, 'Không lấy được URL đăng nhập Shopee'));
  return ((await res.json()) as { url: string }).url;
}

export async function saveShopeePartnerConfig(accessToken: string, partnerId: string, partnerKey: string, isSandbox: boolean): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/shopee/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(accessToken) },
    body: JSON.stringify({ partnerId, partnerKey, isSandbox }),
  });
  if (!res.ok) throw new Error(await readError(res, 'Lưu cấu hình thất bại'));
}

export async function disconnectShop(accessToken: string, shopId: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/shopee/shops/${shopId}`, {
    method: 'DELETE',
    headers: authHeaders(accessToken),
  });
  if (!res.ok) throw new Error(await readError(res, 'Ngắt kết nối shop thất bại'));
}

export async function fetchFlashSaleSlots(accessToken: string, shopId: number): Promise<ShopeeTimeSlot[]> {
  const res = await fetch(`${API_BASE_URL}/api/shopee/flash-sale/slots?shopId=${shopId}`, {
    headers: authHeaders(accessToken),
  });
  if (!res.ok) throw new Error(await readError(res, 'Không tải được danh sách slot Flash Sale'));
  return ((await res.json()) as { slots: ShopeeTimeSlot[] }).slots;
}

export async function fetchSlotItems(
  accessToken: string,
  shopId: number,
  timeslotId: number,
  pageNo = 0,
  pageSize = 20,
): Promise<{ items: ShopeeFlashSaleItem[]; total: number }> {
  const params = new URLSearchParams({ shopId: String(shopId), pageNo: String(pageNo), pageSize: String(pageSize) });
  const res = await fetch(`${API_BASE_URL}/api/shopee/flash-sale/slots/${timeslotId}/items?${params}`, {
    headers: authHeaders(accessToken),
  });
  if (!res.ok) throw new Error(await readError(res, 'Không tải được sản phẩm trong slot'));
  return (await res.json()) as { items: ShopeeFlashSaleItem[]; total: number };
}

export async function addFlashSaleItems(
  accessToken: string,
  shopId: number,
  timeslotId: number,
  items: AddFlashSalePayload[],
): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/shopee/flash-sale/slots/${timeslotId}/items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(accessToken) },
    body: JSON.stringify({ items, shopId }),
  });
  if (!res.ok) throw new Error(await readError(res, 'Đăng ký Flash Sale thất bại'));
}

export async function deleteFlashSaleItems(
  accessToken: string,
  shopId: number,
  timeslotId: number,
  itemIds: number[],
): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/shopee/flash-sale/slots/${timeslotId}/items`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json', ...authHeaders(accessToken) },
    body: JSON.stringify({ item_ids: itemIds, shopId }),
  });
  if (!res.ok) throw new Error(await readError(res, 'Xóa sản phẩm Flash Sale thất bại'));
}

export async function fetchShopItems(
  accessToken: string,
  shopId: number,
  offset = 0,
  pageSize = 50,
): Promise<{ items: ShopeeShopItem[]; hasNext: boolean; nextOffset: number }> {
  const params = new URLSearchParams({ shopId: String(shopId), offset: String(offset), pageSize: String(pageSize) });
  const res = await fetch(`${API_BASE_URL}/api/shopee/products?${params}`, { headers: authHeaders(accessToken) });
  if (!res.ok) throw new Error(await readError(res, 'Không tải được sản phẩm Shopee'));
  return (await res.json()) as { items: ShopeeShopItem[]; hasNext: boolean; nextOffset: number };
}
