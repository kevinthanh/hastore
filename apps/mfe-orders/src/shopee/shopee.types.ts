export type ShopeeConnectedShop = {
  shopId: number;
  shopName: string | null;
  expiresAt: string;
};

export type ShopeeStatus = {
  configured: boolean;
  shops: ShopeeConnectedShop[];
};

export type ShopeeTimeSlot = {
  timeslot_id: number;
  start_time: number;
  end_time: number;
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

export type ShopeeShopItem = {
  item_id: number;
  item_name: string;
  item_status: string;
};

export type AddFlashSalePayload = {
  item_id: number;
  purchase_limit: number;
  price: number;
  stock: number;
};
