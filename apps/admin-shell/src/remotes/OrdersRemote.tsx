import { lazy, Suspense, type ComponentType } from 'react';
import { Spin, Typography } from 'antd';
import type { AdminRouteKey } from '../router';

const { Text } = Typography;

type OrdersAppProps = {
  accessToken?: string;
  currentPath?: string;
  onAuthExpired?: () => void;
  onNewOrder?: (order: OrderRealtimeNotification) => void;
  onReturnChange?: (change: ReturnChangeNotification) => void;
  routeKey?: AdminRouteKey;
};

type OrdersRemoteProps = {
  accessToken: string;
  currentPath: string;
  onAuthExpired: () => void;
  onNewOrder: (order: OrderRealtimeNotification) => void;
  onReturnChange: (change: ReturnChangeNotification) => void;
  routeKey: AdminRouteKey;
};

export type OrderRealtimeNotification = {
  id: string;
  number: string;
  status: string;
  customerName: string;
  total: string;
};

export type ReturnChangeNotification = {
  added: number;
  updated: number;
  removed: number;
  summary: string;
};

const OrdersApp = lazy(() =>
  import('mfe_orders/OrdersApp').catch(async () => {
    const fallback = await import('../components/RemoteOrdersFallback');
    return {
      default: fallback.default as ComponentType<OrdersAppProps>,
    };
  }),
);

export function OrdersRemote({ accessToken, currentPath, onAuthExpired, onNewOrder, onReturnChange, routeKey }: OrdersRemoteProps) {
  return (
    <Suspense
      fallback={
        <div className="module-loading">
          <Spin />
          <Text type="secondary">Đang tải module đơn hàng...</Text>
        </div>
      }
    >
      <OrdersApp
        accessToken={accessToken}
        currentPath={currentPath}
        onAuthExpired={onAuthExpired}
        onNewOrder={onNewOrder}
        onReturnChange={onReturnChange}
        routeKey={routeKey}
      />
    </Suspense>
  );
}
