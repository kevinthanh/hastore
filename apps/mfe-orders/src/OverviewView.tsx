import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Button, Card, Col, Empty, Flex, Row, Select, Space, Typography } from 'antd';
import CheckSquareOutlined from '@ant-design/icons/es/icons/CheckSquareOutlined';
import DollarOutlined from '@ant-design/icons/es/icons/DollarOutlined';
import ExclamationCircleOutlined from '@ant-design/icons/es/icons/ExclamationCircleOutlined';
import InboxOutlined from '@ant-design/icons/es/icons/InboxOutlined';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import RollbackOutlined from '@ant-design/icons/es/icons/RollbackOutlined';
import ShoppingCartOutlined from '@ant-design/icons/es/icons/ShoppingCartOutlined';
import StopOutlined from '@ant-design/icons/es/icons/StopOutlined';
import TruckOutlined from '@ant-design/icons/es/icons/TruckOutlined';
import { formatMoney } from './orderFormatters';
import type { OverviewSummary } from './overviewTypes';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';
const { Text, Title } = Typography;

type OverviewViewProps = {
  accessToken?: string;
  onAuthExpired?: () => void;
};

const waitingIcons: Record<string, React.ReactNode> = {
  pending: <DollarOutlined />,
  'on-hold': <CheckSquareOutlined />,
  processing: <InboxOutlined />,
  failed: <ExclamationCircleOutlined />,
  cancelled: <StopOutlined />,
};

export function OverviewView({ accessToken, onAuthExpired }: OverviewViewProps) {
  const [overview, setOverview] = useState<OverviewSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const chartData = useMemo(() => overview?.revenueSeries ?? [], [overview]);

  async function loadOverview() {
    setLoading(true);
    setError(null);

    if (!accessToken) {
      setOverview(null);
      setError('Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.');
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/overview`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (response.status === 401) {
        onAuthExpired?.();
        throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
      }

      if (!response.ok) {
        throw new Error(`Không đọc được dữ liệu tổng quan (${response.status})`);
      }

      setOverview((await response.json()) as OverviewSummary);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không đọc được dữ liệu tổng quan');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview();
  }, [accessToken]);

  return (
    <section className="orders-mfe overview-mfe">
      <div className="overview-header">
        <div>
          <Title className="page-title" level={3}>
            Tổng quan
          </Title>
          <Text type="secondary">Theo dõi nhanh doanh thu, đơn hàng, sản phẩm và tồn kho.</Text>
        </div>
        <Button icon={<ReloadOutlined spin={loading} />} loading={loading} onClick={() => void loadOverview()} type="primary">
          Tải lại
        </Button>
      </div>

      {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}

      <Card
        className="orders-card overview-card"
        extra={<Select className="overview-filter" disabled options={[{ label: 'Tất cả chi nhánh', value: 'all' }]} value="all" />}
        loading={loading}
        title="Kết quả kinh doanh trong ngày"
      >
        <Row className="overview-kpi-row" gutter={[0, 12]}>
          <Col md={6} sm={12} xs={24}>
            <KpiItem color="blue" icon={<DollarOutlined />} label="Doanh thu" value={formatMoney(overview?.businessToday.revenue ?? 0)} />
          </Col>
          <Col md={6} sm={12} xs={24}>
            <KpiItem color="green" icon={<ShoppingCartOutlined />} label="Đơn hàng mới" value={overview?.businessToday.newOrders ?? 0} />
          </Col>
          <Col md={6} sm={12} xs={24}>
            <KpiItem color="orange" icon={<RollbackOutlined />} label="Đơn trả hàng" value={overview?.businessToday.returnOrders ?? 0} />
          </Col>
          <Col md={6} sm={12} xs={24}>
            <KpiItem color="red" icon={<StopOutlined />} label="Đơn hủy" value={overview?.businessToday.cancelledOrders ?? 0} />
          </Col>
        </Row>
      </Card>

      <Card className="orders-card overview-card" loading={loading} title="Doanh thu 14 ngày gần nhất">
        <RevenueLineChart data={chartData} />
      </Card>

      <Card
        className="orders-card overview-card"
        extra={<Select className="overview-filter" disabled options={[{ label: '7 ngày qua', value: '7d' }]} value="7d" />}
        loading={loading}
        title="Đơn hàng chờ xử lý"
      >
        <div className="waiting-grid">
          {(overview?.waitingOrders ?? []).map((item) => (
            <div className="waiting-item" key={item.key}>
              <div className="waiting-icon">{waitingIcons[item.key] ?? <TruckOutlined />}</div>
              <Text>{item.label}</Text>
              <Text strong>{item.count}</Text>
            </div>
          ))}
        </div>
      </Card>

      <Row gutter={[12, 12]}>
        <Col lg={12} xs={24}>
          <Card
            className="orders-card overview-card"
            extra={<Select className="overview-filter" disabled options={[{ label: '7 ngày qua', value: '7d' }]} value="7d" />}
            loading={loading}
            title="Top sản phẩm"
          >
            <TopProducts products={overview?.topProducts ?? []} />
          </Card>
        </Col>
        <Col lg={12} xs={24}>
          <Card
            className="orders-card overview-card"
            extra={<Select className="overview-filter" disabled options={[{ label: 'Tất cả chi nhánh', value: 'all' }]} value="all" />}
            loading={loading}
            title="Thông tin kho"
          >
            <InventorySummary overview={overview} />
          </Card>
        </Col>
      </Row>
    </section>
  );
}

function KpiItem({ color, icon, label, value }: { color: string; icon: ReactNode; label: string; value: ReactNode }) {
  return (
    <Flex align="center" className="overview-kpi" gap={10}>
      <div className={`overview-kpi-icon overview-kpi-${color}`}>{icon}</div>
      <Flex vertical gap={0}>
        <Text strong>{label}</Text>
        <Text className={`overview-kpi-value overview-kpi-text-${color}`} strong>
          {value}
        </Text>
      </Flex>
    </Flex>
  );
}

function RevenueLineChart({ data }: { data: OverviewSummary['revenueSeries'] }) {
  if (data.length === 0) {
    return <Empty description="Chưa có dữ liệu doanh thu" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
  }

  const width = 760;
  const height = 260;
  const padding = { top: 20, right: 24, bottom: 42, left: 58 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const maxRevenue = Math.max(...data.map((item) => item.revenue), 1);
  const points = data.map((item, index) => {
    const x = padding.left + (chartWidth * index) / Math.max(data.length - 1, 1);
    const y = padding.top + chartHeight - (chartHeight * item.revenue) / maxRevenue;
    return { ...item, x, y };
  });
  const linePath = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1]?.x ?? padding.left} ${padding.top + chartHeight} L ${padding.left} ${padding.top + chartHeight} Z`;

  return (
    <div className="revenue-chart-wrap">
      <svg className="revenue-chart" preserveAspectRatio="none" viewBox={`0 0 ${width} ${height}`}>
        <defs>
          <linearGradient id="revenueArea" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#1677ff" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#1677ff" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const y = padding.top + chartHeight * ratio;
          const label = formatCompactMoney(maxRevenue * (1 - ratio));
          return (
            <g key={ratio}>
              <line className="chart-grid-line" x1={padding.left} x2={width - padding.right} y1={y} y2={y} />
              <text className="chart-axis-label" x={padding.left - 10} y={y + 4} textAnchor="end">
                {label}
              </text>
            </g>
          );
        })}
        <path d={areaPath} fill="url(#revenueArea)" />
        <path className="chart-line" d={linePath} />
        {points.map((point) => (
          <g key={point.date}>
            <circle className="chart-point" cx={point.x} cy={point.y} r="4" />
            <title>{`${formatShortDate(point.date)}: ${formatMoney(point.revenue)} - ${point.orderCount} đơn`}</title>
          </g>
        ))}
        {points.map((point, index) =>
          index % 2 === 0 || index === points.length - 1 ? (
            <text className="chart-axis-label" key={point.date} textAnchor="middle" x={point.x} y={height - 14}>
              {formatShortDate(point.date)}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}

function TopProducts({ products }: { products: OverviewSummary['topProducts'] }) {
  if (products.length === 0) {
    return <Empty description="Chưa có dữ liệu sản phẩm" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
  }

  return (
    <div className="top-products">
      {products.map((product, index) => (
        <div className="top-product-row" key={`${product.name}-${index}`}>
          <div className={`top-rank top-rank-${Math.min(index + 1, 5)}`}>{String(index + 1).padStart(2, '0')}</div>
          <Flex className="top-product-info" vertical gap={2}>
            <Text strong>{product.name}</Text>
            <Text type="secondary">{product.sku || 'Chưa có SKU'}</Text>
          </Flex>
          <Text strong>{product.quantity}</Text>
        </div>
      ))}
    </div>
  );
}

function InventorySummary({ overview }: { overview: OverviewSummary | null }) {
  const inventory = overview?.inventory;

  return (
    <div className="inventory-list">
      <InventoryRow label="Sản phẩm dưới định mức" value={inventory?.lowStockCount ?? 0} warning />
      <InventoryRow label="Số tồn kho" value={(inventory?.totalStockQuantity ?? 0).toLocaleString('vi-VN')} />
      <InventoryRow label="Giá trị tồn kho" value={formatMoney(inventory?.inventoryValue ?? 0)} />
    </div>
  );
}

function InventoryRow({ label, value, warning = false }: { label: string; value: ReactNode; warning?: boolean }) {
  return (
    <div className="inventory-row">
      <Space>
        <Text type="secondary">{label}</Text>
        {warning ? <ExclamationCircleOutlined className="inventory-warning" /> : null}
      </Space>
      <Text strong>{value}</Text>
    </div>
  );
}

function formatCompactMoney(value: number) {
  if (value >= 1_000_000) {
    return `${Math.round(value / 1_000_000)}tr`;
  }

  if (value >= 1_000) {
    return `${Math.round(value / 1_000)}k`;
  }

  return String(Math.round(value));
}

function formatShortDate(value: string) {
  const date = new Date(value);
  return `${date.getDate()}/${date.getMonth() + 1}`;
}
