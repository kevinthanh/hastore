export type OverviewSummary = {
  generatedAt: string;
  businessToday: {
    revenue: number;
    newOrders: number;
    returnOrders: number;
    cancelledOrders: number;
  };
  waitingOrders: Array<{
    key: string;
    label: string;
    count: number;
  }>;
  revenueSeries: Array<{
    date: string;
    orderCount: number;
    revenue: number;
  }>;
  topProducts: Array<{
    name: string;
    sku: string | null;
    quantity: number;
    total: number;
  }>;
  inventory: {
    lowStockCount: number;
    totalStockQuantity: number;
    inventoryValue: number;
  };
};
