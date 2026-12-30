import { useMemo, useState, useSyncExternalStore } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Flex,
  Input,
  App,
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
import PlusOutlined from '@ant-design/icons/es/icons/PlusOutlined';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import RightOutlined from '@ant-design/icons/es/icons/RightOutlined';
import SearchOutlined from '@ant-design/icons/es/icons/SearchOutlined';
import ShoppingCartOutlined from '@ant-design/icons/es/icons/ShoppingCartOutlined';
import {
  buildOrderCreatePath,
  buildOrderDetailPath,
  buildOrderEditPath,
  buildOrderListPath,
  buildProductDetailPath,
  buildProductListPath,
  navigateTo,
  readAppRouteFromShell,
  type AppRouteKey,
} from './appRoutes';
import { apiRequest, readRequestError, SESSION_INVALID_MESSAGE } from './api/client';
import { useApiQuery } from './api/useApiQuery';
import { useOrderStream, type OrderStreamStatus } from './realtime/useOrderStream';
import { OrderDetailPanel } from './OrderDetailPanel';
import { OrderFormPage } from './OrderFormPage';
import { OverviewView } from './OverviewView';
import { ProfitCalculatorView } from './ProfitCalculatorView';
import { ProductFormRoute } from './ProductFormPage';
import { ProductsView } from './ProductsView';
import { BannersView } from './BannersView';
import { CustomersView } from './CustomersView';
import { VouchersView } from './VouchersView';
import { SettingsView } from './SettingsView';
import { FlashSalesView } from './FlashSalesView';
import { InventoryView } from './InventoryView';
import { ReportsView } from './ReportsView';
import { ReturnsView } from './ReturnsView';
import { ShopeeProfitCalculatorView } from './shopee/ShopeeProfitCalculatorView';
import { TikTokProfitCalculatorView } from './tiktok/TikTokProfitCalculatorView';
import { TryOnDemoView } from './TryOnDemoView';
import { formatDate, formatMoney } from './orderFormatters';
import { paymentMethodLabels, statusColors, statusLabels } from './orderMeta';
import type { Order, OrderRealtimeNotification } from './orderTypes';
import type { ReturnChangeNotification } from './returnTypes';
import './orders.css';

const { Text } = Typography;

type OrdersAppProps = {
  accessToken?: string;
  currentPath?: string;
  onAuthExpired?: () => void;
  onNewOrder?: (order: OrderRealtimeNotification) => void;
  onReturnChange?: (change: ReturnChangeNotification) => void;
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
  ...Object.entries(statusLabels).map(([value, label]) => ({ label, value })),
];

function subscribeToPopstate(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  return () => window.removeEventListener('popstate', onChange);
}

function readPathname() {
  return window.location.pathname;
}

const streamTagMeta: Record<OrderStreamStatus, { color: string; label: string }> = {
  connected: { color: 'green', label: 'Realtime: đang bật' },
  connecting: { color: 'orange', label: 'Realtime: đang kết nối' },
  disabled: { color: 'default', label: 'Realtime: tắt' },
};

function OrdersAppContent({
  accessToken,
  currentPath,
  onAuthExpired,
  onNewOrder,
  onReturnChange,
  routeKey,
}: OrdersAppProps = {}) {
  const { message } = App.useApp();
  const [canceling, setCanceling] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [returnsRefreshTick, setReturnsRefreshTick] = useState(0);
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

  const isOrderCreateRoute = appRoute.name === 'order-create';
  const isOrdersRoute = appRoute.name === 'orders' || appRoute.name === 'order-detail';
  const activeOrderId = appRoute.name === 'order-detail' || appRoute.name === 'order-edit' ? appRoute.id : null;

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

  // Stream chạy ở mọi màn (OrdersApp luôn mount) để badge chuông trên shell
  // cập nhật kể cả khi đang xem màn khác; danh sách đơn reload qua refreshTick.
  const streamStatus = useOrderStream({
    accessToken,
    onAuthExpired,
    onNewOrder: (order) => {
      onNewOrder?.(order);
      void message.success(
        `Đơn mới #${order.number}: ${order.customerName} - ${formatMoney(order.total)}`,
      );
      setRefreshTick((tick) => tick + 1);
    },
    onReturnChange: (change) => {
      onReturnChange?.(change);
      void message.warning(`Sheet hàng trả về có thay đổi: ${change.summary}`);
      setReturnsRefreshTick((tick) => tick + 1);
    },
  });

  const columns = useMemo<TableColumnsType<Order>>(
    () => [
      {
        title: 'Mã đơn',
        dataIndex: 'number',
        width: 110,
        render: (_, order) => <Text strong>#{order.number}</Text>,
      },
      {
        title: 'Khách hàng',
        dataIndex: 'customerName',
        width: 330,
        render: (_, order) => (
          <Flex className="table-text-stack" vertical gap={0}>
            <Text ellipsis={{ tooltip: order.customerName }} strong>
              {order.customerName}
            </Text>
            <Text ellipsis={{ tooltip: order.customerPhone || order.customerEmail || 'Chưa có liên hệ' }} type="secondary">
              {order.customerPhone || order.customerEmail || 'Chưa có liên hệ'}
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
        dataIndex: 'paymentMethod',
        width: 220,
        render: (value: string | null) => {
          const label = value ? (paymentMethodLabels[value] ?? value) : 'N/A';
          return <Text ellipsis={{ tooltip: label }}>{label}</Text>;
        },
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
        dataIndex: 'createdAt',
        width: 150,
        render: (value: string) => formatDate(value),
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

  function handleOrderSaved(savedOrder: Order, isNew: boolean) {
    void message.success(isNew ? `Đã tạo đơn #${savedOrder.number}` : `Đã lưu đơn #${savedOrder.number}`);
    // Tăng refreshTick để danh sách và trang chi tiết tải lại dữ liệu mới (chúng dùng chung khóa query khi quay lại).
    setRefreshTick((tick) => tick + 1);
    navigateTo(buildOrderDetailPath(savedOrder.id));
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
      const updatedOrder = await apiRequest<Order>(`/api/orders/${order.id}/cancel`, {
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
      const updatedOrder = await apiRequest<Order>(`/api/orders/${order.id}/status`, {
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
      const updatedOrder = await apiRequest<Order>(`/api/orders/${order.id}/notes`, {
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
              currentOrder.id === updatedOrder.id ? { ...currentOrder, ...updatedOrder } : currentOrder,
            ),
          }
        : current,
    );

    if (refreshList) {
      setRefreshTick((tick) => tick + 1);
    }
  }

  const displayOrder = detailQuery.data ?? orders.find((o) => o.id === activeOrderId) ?? null;

  function openOrderDetail(order: Order) {
    navigateTo(buildOrderDetailPath(order.id));
  }

  function backToList() {
    navigateTo(buildOrderListPath());
  }

  if (appRoute.name === 'try-on') {
    return <TryOnDemoView />;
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

  if (appRoute.name === 'product-create' || appRoute.name === 'product-edit') {
    return (
      <ProductFormRoute
        accessToken={accessToken}
        onAuthExpired={onAuthExpired}
        productId={appRoute.name === 'product-edit' ? appRoute.id : undefined}
      />
    );
  }

  if (appRoute.name === 'products' || appRoute.name === 'product-detail') {
    return (
      <ProductsView
        accessToken={accessToken}
        onAuthExpired={onAuthExpired}
        onBackToProducts={() => navigateTo(buildProductListPath())}
        onOpenProductDetail={(product) => navigateTo(buildProductDetailPath(product.id))}
        productId={appRoute.name === 'product-detail' ? appRoute.id : undefined}
      />
    );
  }

  if (appRoute.name === 'inventory') {
    return <InventoryView accessToken={accessToken} onAuthExpired={onAuthExpired} />;
  }

  if (appRoute.name === 'flash-sales') {
    return <FlashSalesView accessToken={accessToken} onAuthExpired={onAuthExpired} />;
  }

  if (appRoute.name === 'settings') {
    return <SettingsView accessToken={accessToken} onAuthExpired={onAuthExpired} />;
  }

  if (appRoute.name === 'vouchers') {
    return <VouchersView accessToken={accessToken} onAuthExpired={onAuthExpired} />;
  }

  if (appRoute.name === 'customers') {
    return <CustomersView accessToken={accessToken} onAuthExpired={onAuthExpired} />;
  }

  if (appRoute.name === 'banners') {
    return <BannersView accessToken={accessToken} onAuthExpired={onAuthExpired} />;
  }

  if (appRoute.name === 'returns') {
    return <ReturnsView accessToken={accessToken} onAuthExpired={onAuthExpired} refreshTick={returnsRefreshTick} />;
  }

  if (appRoute.name === 'overview') {
    return <OverviewView accessToken={accessToken} onAuthExpired={onAuthExpired} />;
  }

  if (appRoute.name === 'reports') {
    return <ReportsView accessToken={accessToken} onAuthExpired={onAuthExpired} onBackToOrders={backToList} />;
  }

  if (isOrderCreateRoute) {
    return (
      <OrderFormPage
        accessToken={accessToken}
        onAuthExpired={onAuthExpired}
        onExit={backToList}
        onSaved={(savedOrder) => handleOrderSaved(savedOrder, true)}
        order={null}
      />
    );
  }

  if (appRoute.name === 'order-edit') {
    const editOrder = detailQuery.data;

    // Chờ tải đủ dữ liệu đơn (gồm dòng hàng) rồi mới dựng form để state khởi tạo đúng.
    if (!editOrder || editOrder.id !== appRoute.id || !editOrder.items) {
      return (
        <section className="orders-mfe">
          <Card className="detail-card detail-card-page" loading={detailQuery.loading} title="Sửa đơn hàng">
            {detailQuery.error ? <Alert description={detailQuery.error} showIcon type="error" /> : null}
          </Card>
        </section>
      );
    }

    return (
      <OrderFormPage
        accessToken={accessToken}
        key={editOrder.id}
        onAuthExpired={onAuthExpired}
        onExit={() => navigateTo(buildOrderDetailPath(editOrder.id))}
        onSaved={(savedOrder) => handleOrderSaved(savedOrder, false)}
        order={editOrder}
      />
    );
  }

  if (activeOrderId) {
    return (
      <section className="orders-mfe">
        <div className="detail-route-header">
          <Button icon={<ArrowLeftOutlined />} onClick={backToList}>
            Danh sách đơn
          </Button>
          <Space className="orders-actions" wrap>
            <Button icon={<ReloadOutlined />} onClick={detailQuery.reload}>
              Tải lại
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
          onEditOrder={(order) => navigateTo(buildOrderEditPath(order.id))}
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
            <Statistic prefix={<ShoppingCartOutlined />} title="Tổng đơn" value={total} />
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
            <Tag color={streamTagMeta[streamStatus].color}>{streamTagMeta[streamStatus].label}</Tag>
            <Button icon={<ReloadOutlined />} onClick={ordersQuery.reload}>
              Tải lại
            </Button>
            <Button icon={<PlusOutlined />} onClick={() => navigateTo(buildOrderCreatePath())} type="primary">
              Tạo đơn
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

// Bọc trong <App> của antd để message dùng được theme và ngữ cảnh động của shell (thay cho message tĩnh).
export default function OrdersApp(props: OrdersAppProps = {}) {
  return (
    <App>
      <OrdersAppContent {...props} />
    </App>
  );
}
