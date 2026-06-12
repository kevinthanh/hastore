export type ShopeeApiResponse<T = unknown> = {
  error: string;
  message: string;
  response: T;
  request_id: string;
};

export type ShopeeTimeSlot = {
  timeslot_id: number;
  start_time: number;
  end_time: number;
};

export type ShopeeSlotsResponse = {
  timeslot: ShopeeTimeSlot[];
};

export type ShopeeFlashSaleItem = {
  item_id: number;
  item_name: string;
  inflated_price_of_item: number;
  inflated_price_of_flashsale_item: number;
  price_before_discount: number;
  flashsale_stock: number;
  reserved_stock: number;
  sold_count: number;
  status: string;
  stage: string;
};

export type ShopeeFlashSaleItemsResponse = {
  items: ShopeeFlashSaleItem[];
  total_count: number;
};

export type ShopeeShopItem = {
  item_id: number;
  item_name: string;
  item_status: string;
};

export type ShopeeShopItemsResponse = {
  item: ShopeeShopItem[];
  total_count: number;
  has_next_page: boolean;
  next_offset: number;
};

export type ShopeeTokenResponse = {
  access_token: string;
  refresh_token: string;
  expire_in: number;
  shop_id: number;
  partner_id: number;
};

export type ShopeeAddFlashSaleItemPayload = {
  item_id: number;
  purchase_limit: number;
  price: number;
  stock: number;
};
