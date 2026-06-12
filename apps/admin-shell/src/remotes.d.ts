declare module 'mfe_orders/OrdersApp' {
  type OrderRealtimeNotification = {
    wooOrderId: number;
    number: string | null;
    status: string;
    customerName: string | null;
    total: string;
  };

  const OrdersApp: import('react').ComponentType<{
    accessToken?: string;
    currentPath?: string;
    onAuthExpired?: () => void;
    onNewOrder?: (order: OrderRealtimeNotification) => void;
    routeKey?:
      | 'overview'
      | 'orders'
      | 'products'
      | 'flash-sales'
      | 'reports'
      | 'profit-calculator'
      | 'shopee-connect'
      | 'shopee-calculator'
      | 'shopee-flash-sale'
      | 'tiktok-calculator';
  }>;
  export default OrdersApp;
}
