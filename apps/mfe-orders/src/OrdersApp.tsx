import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Flex,
  Input,
  Row,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  type TableColumnsType,
} from 'antd';
import ArrowLeftOutlined from '@ant-design/icons/es/icons/ArrowLeftOutlined';
import FilterOutlined from '@ant-design/icons/es/icons/FilterOutlined';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import RightOutlined from '@ant-design/icons/es/icons/RightOutlined';
import SearchOutlined from '@ant-design/icons/es/icons/SearchOutlined';
import ShoppingCartOutlined from '@ant-design/icons/es/icons/ShoppingCartOutlined';
import {
  buildOrderDetailPath,
  buildOrderListPath,
  buildProductDetailPath,
  buildProductListPath,
  navigateTo,
  readAppRouteFromShell,
  type AppRouteKey,
} from './appRoutes';
import { apiRequest, readRequestError, SESSION_INVALID_MESSAGE } from './api/client';
import { useApiQuery } from './api/useApiQuery';
import { OrderDetailPanel } from './OrderDetailPanel';
import { OverviewView } from './OverviewView';
import { ProfitCalculatorView } from './ProfitCalculatorView';
import { ProductsView } from './ProductsView';
import { FlashSalesView } from './FlashSalesView';
import { ReportsView } from './ReportsView';
import { ShopeeConnectView } from './shopee/ShopeeConnectView';
import { ShopeeFlashSaleView } from './shopee/ShopeeFlashSaleView';
import { ShopeeProfitCalculatorView } from './shopee/ShopeeProfitCalculatorView';
import { TikTokProfitCalculatorView } from './tiktok/TikTokProfitCalculatorView';
import { formatDate, formatMoney } from './orderFormatters';
import { statusColors, statusLabels } from './orderMeta';
import type { Order, OrderRealtimeNotification } from './orderTypes';
import './orders.css';

const { Text } = Typography;

type OrdersAppProps = {
  accessToken?: string;
  currentPath?: string;
  onAuthExpired?: () => void;
  onNewOrder?: (order: OrderRealtimeNotification) => void;
  routeKey?: AppRouteKey;
};

type OrdersResponse = {
  items: Order[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

const statusOptions = [
  { label: 'Tất cả trạng thái', value: '' },
  { label: 'Tạm giữ', value: 'on-hold' },
  { label: 'Đang xử lý', value: 'processing' },
  { label: 'Hoàn thành', value: 'completed' },
  { label: 'Đã hủy', value: 'cancelled' },
];

function subscribeToPopstate(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  return () => window.removeEventListener('popstate', onChange);
}

function readPathname() {
  return window.location.pathname;
}

export default function OrdersApp({ accessToken, currentPath, onAuthExpired, routeKey }: OrdersAppProps = {}) {
  const [canceling, setCanceling] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Khi chạy trong shell, shell tự cập nhật routeKey/currentPath theo popstate;
  // pathname trực tiếp từ URL chỉ cần cho chế độ standalone (không có props).
  const livePathname = useSyncExternalStore(subscribeToPopstate, readPathname);
  const appRoute = useMemo(
    () => readAppRouteFromShell(routeKey, currentPath ?? livePathname),
    [routeKey, currentPath, livePathname],
  );

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(pageSize) });
    if (search.trim()) params.set('search', search.trim());
    if (status) params.set('status', status);
    return params.toString();
  }, [search, status, page, pageSize]);

  const isOrdersRoute = appRoute.name === 'orders' || appRoute.name === 'order-detail';
  const activeOrderId = appRoute.name === 'order-detail' ? appRoute.id : null;

  const ordersQuery = useApiQuery<OrdersResponse>({
    path: isOrdersRoute ? `/api/orders?${queryString}` : null,
    accessToken,
    onAuthExpired,
    fallbackError: 'Không đọc được danh sách đơn hàng',
    refreshTick,
  });

  const detailQuery = useApiQuery<Order>({
    path: activeOrderId ? `/api/orders/${activeOrderId}` : null,
    accessToken,
    onAuthExpired,
    fallbackError: 'Không đọc được chi tiết đơn hàng',
    refreshTick,
  });

  const orders = ordersQuery.data?.items ?? [];
  const total = ordersQuery.data?.pagination.total ?? 0;
  const loading = ordersQuery.loading;
  const error = actionError ?? ordersQuery.error;

  const columns = useMemo<TableColumnsType<Order>>(
    () => [
      {
        title: 'Mã đơn',
        dataIndex: 'number',
        width: 110,
        render: (_, order) => <Text strong>#{order.number ?? order.wooOrderId}</Text>,
      },
      {
        title: 'Khách hàng',
        dataIndex: 'customerName',
        width: 330,
        render: (_, order) => (
          <Flex className="table-text-stack" vertical gap={0}>
            <Text ellipsis={{ tooltip: order.customerName || 'Không có tên' }} strong>
              {order.customerName || 'Không có tên'}
            </Text>
            <Text ellipsis={{ tooltip: order.billingPhone || order.billingEmail || 'Chưa có liên hệ' }} type="secondary">
              {order.billingPhone || order.billingEmail || 'Chưa có liên hệ'}
            </Text>
          </Flex>
        ),
      },
      {
        title: 'Trạng thái',
        dataIndex: 'status',
        width: 140,
        render: (value: string) => (
          <Tag color={statusColors[value] ?? 'default'}>{statusLabels[value] ?? value}</Tag>
        ),
      },
      {
        title: 'Thanh toán',
        dataIndex: 'paymentMethodTitle',
        width: 220,
        render: (value: string | null) => <Text ellipsis={{ tooltip: value || 'N/A' }}>{value || 'N/A'}</Text>,
      },
      {
        title: 'Tổng',
        dataIndex: 'total',
        align: 'right',
        width: 130,
        render: (value: string) => <Text strong>{formatMoney(value)}</Text>,
      },
      {
        title: 'Ngày tạo',
        dataIndex: 'dateCreated',
        width: 150,
        render: (value: string | null) => formatDate(value),
      },
      {
        title: '',
        key: 'action',
        align: 'right',
        width: 48,
        render: () => <RightOutlined />,
      },
    ],
    [],
  );

  async function syncOrders() {
    setSyncing(true);
    setActionError(null);

    if (!accessToken) {
      setActionError(SESSION_INVALID_MESSAGE);
      setSyncing(false);
      return;
    }

    try {
      await apiRequest('/api/orders/sync', {
        accessToken,
        onAuthExpired,
        method: 'POST',
        body: { perPage: 50 },
        fallbackError: 'Đồng bộ thất bại',
      });
      setRefreshTick((tick) => tick + 1);
    } catch (requestError) {
      setActionError(readRequestError(requestError, 'Không đồng bộ được WooCommerce'));
    } finally {
      setSyncing(false);
    }
  }

  async function cancelOrder(order: Order) {
    setCanceling(true);
    setActionError(null);

    if (!accessToken) {
      setActionError(SESSION_INVALID_MESSAGE);
      setCanceling(false);
      return;
    }

    try {
      const updatedOrder = await apiRequest<Order>(`/api/orders/${order.wooOrderId}/cancel`, {
        accessToken,
        onAuthExpired,
        method: 'POST',
        fallbackError: 'Không hủy được đơn hàng',
      });
      applyUpdatedOrder(updatedOrder, true);
    } catch (requestError) {
      setActionError(readRequestError(requestError, 'Không hủy được đơn hàng'));
    } finally {
      setCanceling(false);
    }
  }

  async function updateOrderStatus(order: Order, nextStatus: string) {
    setStatusUpdating(true);
    setActionError(null);

    if (!accessToken) {
      setActionError(SESSION_INVALID_MESSAGE);
      setStatusUpdating(false);
      return;
    }

    try {
      const updatedOrder = await apiRequest<Order>(`/api/orders/${order.wooOrderId}/status`, {
        accessToken,
        onAuthExpired,
        method: 'POST',
        body: { status: nextStatus },
        fallbackError: 'Không cập nhật được trạng thái đơn hàng',
      });
      applyUpdatedOrder(updatedOrder, true);
    } catch (requestError) {
      setActionError(readRequestError(requestError, 'Không cập nhật được trạng thái đơn hàng'));
    } finally {
      setStatusUpdating(false);
    }
  }

  async function addInternalNote(order: Order, content: string) {
    setNoteSaving(true);
    setActionError(null);

    if (!accessToken) {
      setActionError(SESSION_INVALID_MESSAGE);
      setNoteSaving(false);
      return;
    }

    try {
      const updatedOrder = await apiRequest<Order>(`/api/orders/${order.wooOrderId}/notes`, {
        accessToken,
        onAuthExpired,
        method: 'POST',
        body: { content },
        fallbackError: 'Không lưu được ghi chú',
      });
      applyUpdatedOrder(updatedOrder);
    } catch (requestError) {
      setActionError(readRequestError(requestError, 'Không lưu được ghi chú'));
    } finally {
      setNoteSaving(false);
    }
  }

  function applyUpdatedOrder(updatedOrder: Order, refreshList = false) {
    detailQuery.setData(() => updatedOrder);
    ordersQuery.setData((current) =>
      current
        ? {
            ...current,
            items: current.items.map((currentOrder) =>
              currentOrder.wooOrderId === updatedOrder.wooOrderId ? { ...currentOrder, ...updatedOrder } : currentOrder,
            ),
          }
        : current,
    );

    if (refreshList) {
      setRefreshTick((tick) => tick + 1);
    }
  }

  const displayOrder = detailQuery.data ?? orders.find((o) => o.wooOrderId === activeOrderId) ?? null;

  function openOrderDetail(order: Order) {
    navigateTo(buildOrderDetailPath(order.wooOrderId));
  }

  function backToList() {
    navigateTo(buildOrderListPath());
  }

  if (appRoute.name === 'shopee-connect') {
    return <ShopeeConnectView accessToken={accessToken} onAuthExpired={onAuthExpired} />;
  }

  if (appRoute.name === 'shopee-flash-sale') {
    return <ShopeeFlashSaleView accessToken={accessToken} onAuthExpired={onAuthExpired} />;
  }

  if (appRoute.name === 'shopee-calculator') {
    return <ShopeeProfitCalculatorView />;
  }

  if (appRoute.name === 'tiktok-calculator') {
    return <TikTokProfitCalculatorView />;
  }

  if (appRoute.name === 'profit-calculator') {
    return <ProfitCalculatorView initialTab={appRoute.tab} key={appRoute.tab ?? 'shopee'} />;
  }

  if (appRoute.name === 'products' || appRoute.name === 'product-detail') {
    return (
      <ProductsView
        accessToken={accessToken}
        onAuthExpired={onAuthExpired}
        onBackToProducts={() => navigateTo(buildProductListPath())}
        onOpenProductDetail={(product) => navigateTo(buildProductDetailPath(product.wooProductId))}
        productId={appRoute.name === 'product-detail' ? appRoute.id : undefined}
      />
    );
  }

  if (appRoute.name === 'flash-sales') {
    return <FlashSalesView accessToken={accessToken} onAuthExpired={onAuthExpired} />;
  }

  if (appRoute.name === 'overview') {
    return <OverviewView accessToken={accessToken} onAuthExpired={onAuthExpired} />;
  }

  if (appRoute.name === 'reports') {
    return <ReportsView accessToken={accessToken} onAuthExpired={onAuthExpired} onBackToOrders={backToList} />;
  }

  if (activeOrderId) {
    return (
      <section className="orders-mfe">
        <div className="detail-route-header">
          <Button icon={<ArrowLeftOutlined />} onClick={backToList}>
            Danh sách đơn
          </Button>
          <Space className="orders-actions" wrap>
            <Button icon={<ReloadOutlined spin={syncing} />} loading={syncing} onClick={syncOrders} type="primary">
              Đồng bộ
            </Button>
          </Space>
        </div>

        {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}

        <OrderDetailPanel
          canceling={canceling}
          loading={detailQuery.loading}
          mode="page"
          noteSaving={noteSaving}
          onAddNote={addInternalNote}
          onCancelOrder={cancelOrder}
          onUpdateStatus={updateOrderStatus}
          order={displayOrder}
          statusUpdating={statusUpdating}
        />
      </section>
    );
  }

  return (
    <section className="orders-mfe">
      <Row gutter={[12, 12]}>
        <Col lg={6} md={8} sm={12} xs={24}>
          <Card className="stat-card">
            <Statistic prefix={<ShoppingCartOutlined />} title="Tổng đơn trong DB" value={total} />
          </Card>
        </Col>
        <Col lg={6} md={8} sm={12} xs={24}>
          <Card className="stat-card">
            <Statistic title="Đang hiển thị" value={orders.length} />
          </Card>
        </Col>
      </Row>

      <Card className="orders-card">
        <div className="orders-toolbar">
          <Space wrap>
            <Input
              allowClear
              className="orders-search"
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Mã đơn, khách hàng, SĐT..."
              prefix={<SearchOutlined />}
              value={search}
            />
            <Select
              className="orders-status"
              onChange={(value) => {
                setStatus(value);
                setPage(1);
              }}
              options={statusOptions}
              prefix={<FilterOutlined />}
              value={status}
            />
          </Space>

          <Space className="orders-actions" wrap>
            <Tag color="default">Realtime: tạm tắt</Tag>
            <Button icon={<ReloadOutlined spin={syncing} />} loading={syncing} onClick={syncOrders} type="primary">
              Đồng bộ
            </Button>
          </Space>
        </div>

        {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}

        <div className="orders-list">
          <Table<Order>
            columns={columns}
            dataSource={orders}
            loading={loading}
            locale={{ emptyText: <Empty description="Chưa có đơn phù hợp" /> }}
            onRow={(order) => ({
              onClick: () => openOrderDetail(order),
            })}
            pagination={{
              current: page,
              onChange: (newPage, newPageSize) => {
                setPage(newPage);
                setPageSize(newPageSize);
              },
              pageSize,
              pageSizeOptions: [5, 10, 20, 50, 100],
              showSizeChanger: true,
              showTotal: (count) => `Tổng ${count} đơn`,
              total,
            }}
            rowKey="id"
            scroll={{ x: 1130 }}
            size="middle"
            tableLayout="fixed"
          />

        </div>
      </Card>
    </section>
  );
}
