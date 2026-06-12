export type FlashSaleStatus = 'draft' | 'scheduled' | 'active' | 'ended' | 'canceled';

export type FlashSaleApplyStatus = 'pending' | 'applied' | 'failed' | 'reverted' | 'rollback_failed';

export type FlashSaleItem = {
  id: string;
  campaignId: string;
  targetType: 'product' | 'variation';
  targetKey: string;
  wooProductId: number;
  wooVariationId: number | null;
  productName: string;
  variationName: string | null;
  sku: string | null;
  imageUrl: string | null;
  regularPrice: string | null;
  originalSalePrice: string | null;
  originalDateOnSaleFrom: string | null;
  originalDateOnSaleTo: string | null;
  flashSalePrice: string;
  campaignStockQuantity: number | null;
  purchaseLimit: number | null;
  applyStatus: FlashSaleApplyStatus;
  applyMessage: string | null;
  appliedAt: string | null;
  revertedAt: string | null;
  lastSyncedAt: string | null;
};

export type FlashSaleCampaign = {
  id: string;
  name: string;
  status: FlashSaleStatus;
  startsAt: string;
  endsAt: string;
  publishedAt: string | null;
  canceledAt: string | null;
  lastAppliedAt: string | null;
  lastExpiredAt: string | null;
  createdById: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
  items: FlashSaleItem[];
};

export type FlashSalesResponse = {
  items: FlashSaleCampaign[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};
