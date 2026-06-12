import { useEffect, useMemo, useState } from 'react';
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
  readAppRoute,
  readAppRouteFromShell,
  type AppRouteKey,
} from './appRoutes';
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

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';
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

export default function OrdersApp({ accessToken, currentPath, onAuthExpired, routeKey }: OrdersAppProps = {}) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [appRoute, setAppRoute] = useState(() => readAppRouteFromShell(routeKey, currentPath));
  const [selectedOrderDetail, setSelectedOrderDetail] = useState<Order | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [noteSaving, setNoteSaving] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    function handleRouteChange() {
      setAppRoute(readAppRoute());
    }

    window.addEventListener('popstate', handleRouteChange);
    return () => window.removeEventListener('popstate', handleRouteChange);
  }, []);

  useEffect(() => {
    setAppRoute(readAppRouteFromShell(routeKey, currentPath));
  }, [currentPath, routeKey]);

  useEffect(() => {
    setPage(1);
  }, [search, status]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(pageSize) });
    if (search.trim()) params.set('search', search.trim());
    if (status) params.set('status', status);
    return params.toString();
  }, [search, status, page, pageSize]);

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

  async function loadOrders() {
    setLoading(true);
    setError(null);

    if (!accessToken) {
      setOrders([]);
      setTotal(0);
      setError('Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.');
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/orders?${queryString}`, {
        headers: getAuthHeaders(accessToken),
      });

      if (response.status === 401) {
        onAuthExpired?.();
        throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
      }

      if (!response.ok) {
        throw new Error(`Không đọc được danh sách đơn hàng (${response.status})`);
      }

      const data = (await response.json()) as OrdersResponse;
      setOrders(data.items);
      setTotal(data.pagination.total);

    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không đọc được dữ liệu đơn hàng');
    } finally {
      setLoading(false);
    }
  }

  async function syncOrders() {
    setSyncing(true);
    setError(null);

    if (!accessToken) {
      setError('Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.');
      setSyncing(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/orders/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(accessToken),
        },
        body: JSON.stringify({ perPage: 50 }),
      });

      if (response.status === 401) {
        onAuthExpired?.();
        throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
      }

      if (!response.ok) {
        throw new Error(`Đồng bộ thất bại (${response.status})`);
      }

      setRefreshTick((tick) => tick + 1);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không đồng bộ được WooCommerce');
    } finally {
      setSyncing(false);
    }
  }

  async function cancelOrder(order: Order) {
    setCanceling(true);
    setError(null);

    if (!accessToken) {
      setError('Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.');
      setCanceling(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/orders/${order.wooOrderId}/cancel`, {
        method: 'POST',
        headers: getAuthHeaders(accessToken),
      });

      if (response.status === 401) {
        onAuthExpired?.();
        throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
      }

      if (!response.ok) {
        throw new Error(await readResponseError(response, `Không hủy được đơn hàng (${response.status})`));
      }

      const updatedOrder = (await response.json()) as Order;
      applyUpdatedOrder(updatedOrder, true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không hủy được đơn hàng');
    } finally {
      setCanceling(false);
    }
  }

  async function updateOrderStatus(order: Order, nextStatus: string) {
    setStatusUpdating(true);
    setError(null);

    if (!accessToken) {
      setError('Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.');
      setStatusUpdating(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/orders/${order.wooOrderId}/status`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(accessToken),
        },
        body: JSON.stringify({ status: nextStatus }),
      });

      if (response.status === 401) {
        onAuthExpired?.();
        throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
      }

      if (!response.ok) {
        throw new Error(await readResponseError(response, `Không cập nhật được trạng thái đơn hàng (${response.status})`));
      }

      const updatedOrder = (await response.json()) as Order;
      applyUpdatedOrder(updatedOrder, true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không cập nhật được trạng thái đơn hàng');
    } finally {
      setStatusUpdating(false);
    }
  }

  async function addInternalNote(order: Order, content: string) {
    setNoteSaving(true);
    setError(null);

    if (!accessToken) {
      setError('Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.');
      setNoteSaving(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/orders/${order.wooOrderId}/notes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(accessToken),
        },
        body: JSON.stringify({ content }),
      });

      if (response.status === 401) {
        onAuthExpired?.();
        throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
      }

      if (!response.ok) {
        throw new Error(await readResponseError(response, `Không lưu được ghi chú (${response.status})`));
      }

      const updatedOrder = (await response.json()) as Order;
      applyUpdatedOrder(updatedOrder);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không lưu được ghi chú');
    } finally {
      setNoteSaving(false);
    }
  }

  function applyUpdatedOrder(updatedOrder: Order, refreshList = false) {
    setSelectedOrderDetail(updatedOrder);
    setOrders((currentOrders) =>
      currentOrders.map((currentOrder) =>
        currentOrder.wooOrderId === updatedOrder.wooOrderId ? { ...currentOrder, ...updatedOrder } : currentOrder,
      ),
    );

    if (refreshList) {
      setRefreshTick((tick) => tick + 1);
    }
  }

  useEffect(() => {
    if (appRoute.name === 'orders' || appRoute.name === 'order-detail') {
      void loadOrders();
    }
  }, [queryString, accessToken, refreshTick, appRoute.name]);

  const activeOrderId = appRoute.name === 'order-detail' ? appRoute.id : null;

  useEffect(() => {
    if (!activeOrderId || !accessToken) {
      setSelectedOrderDetail(null);
      return;
    }

    let cancelled = false;
    setLoadingDetail(true);

    fetch(`${API_BASE_URL}/api/orders/${activeOrderId}`, {
      headers: getAuthHeaders(accessToken),
    })
      .then((res) => {
        if (res.status === 401) {
          onAuthExpired?.();
          return null;
        }
        return res.ok ? (res.json() as Promise<Order>) : null;
      })
      .then((detail) => {
        if (!cancelled) {
          setSelectedOrderDetail(detail);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSelectedOrderDetail(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeOrderId, accessToken, refreshTick]);

  const displayOrder = selectedOrderDetail ?? orders.find((o) => o.wooOrderId === activeOrderId) ?? null;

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
    return <ProfitCalculatorView initialTab={appRoute.tab} />;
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
          loading={loadingDetail}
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
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Mã đơn, khách hàng, SĐT..."
              prefix={<SearchOutlined />}
              value={search}
            />
            <Select
              className="orders-status"
              onChange={setStatus}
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

function getAuthHeaders(accessToken: string): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}` };
}

async function readResponseError(response: Response, fallback: string) {
  try {
    const data = (await response.json()) as { message?: unknown };
    return typeof data.message === 'string' && data.message.trim() ? data.message.trim() : fallback;
  } catch {
    return fallback;
  }
}
