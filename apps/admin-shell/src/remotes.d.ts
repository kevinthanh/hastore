declare module 'mfe_orders/OrdersApp' {
  type OrderRealtimeNotification = {
    id: string;
    number: string;
    status: string;
    customerName: string;
    total: string;
  };

  type ReturnChangeNotification = {
    added: number;
    updated: number;
    removed: number;
    summary: string;
  };

  const OrdersApp: import('react').ComponentType<{
    accessToken?: string;
    currentPath?: string;
    onAuthExpired?: () => void;
    onNewOrder?: (order: OrderRealtimeNotification) => void;
    onReturnChange?: (change: ReturnChangeNotification) => void;
    routeKey?:
      | 'overview'
      | 'orders'
      | 'order-create'
      | 'products'
      | 'inventory'
      | 'flash-sales'
      | 'banners'
      | 'customers'
      | 'vouchers'
      | 'settings'
      | 'returns'
      | 'reports'
      | 'profit-calculator'
      | 'shopee-calculator'
      | 'tiktok-calculator'
      | 'try-on';
  }>;
  export default OrdersApp;
}
