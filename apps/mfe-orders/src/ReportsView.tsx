import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Row,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  type TableColumnsType,
} from 'antd';
import ArrowLeftOutlined from '@ant-design/icons/es/icons/ArrowLeftOutlined';
import BarChartOutlined from '@ant-design/icons/es/icons/BarChartOutlined';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import ShoppingCartOutlined from '@ant-design/icons/es/icons/ShoppingCartOutlined';
import StopOutlined from '@ant-design/icons/es/icons/StopOutlined';
import TrophyOutlined from '@ant-design/icons/es/icons/TrophyOutlined';
import { formatDate, formatMoney } from './orderFormatters';
import { statusColors, statusLabels } from './orderMeta';
import type { OrderReportSummary } from './orderTypes';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';
const { Text, Title } = Typography;

type ReportsViewProps = {
  accessToken?: string;
  onAuthExpired?: () => void;
  onBackToOrders: () => void;
};

export function ReportsView({ accessToken, onAuthExpired, onBackToOrders }: ReportsViewProps) {
  const [report, setReport] = useState<OrderReportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const statusColumns = useMemo<TableColumnsType<OrderReportSummary['byStatus'][number]>>(
    () => [
      {
        title: 'Trạng thái',
        dataIndex: 'status',
        render: (status: string) => <Tag color={statusColors[status] ?? 'default'}>{statusLabels[status] ?? status}</Tag>,
      },
      {
        title: 'Số đơn',
        dataIndex: 'count',
        align: 'right',
        width: 100,
      },
      {
        title: 'Tổng tiền',
        dataIndex: 'total',
        align: 'right',
        width: 140,
        render: (value: number) => formatMoney(value),
      },
    ],
    [],
  );

  const productColumns = useMemo<TableColumnsType<OrderReportSummary['topProducts'][number]>>(
    () => [
      {
        title: 'Sản phẩm',
        dataIndex: 'name',
        render: (name: string, product) => (
          <Space direction="vertical" size={0}>
            <Text strong>{name}</Text>
            <Text type="secondary">{product.productId ? `ID ${product.productId}` : 'Chưa có ID sản phẩm'}</Text>
          </Space>
        ),
      },
      {
        title: 'SL',
        dataIndex: 'quantity',
        align: 'right',
        width: 90,
      },
      {
        title: 'Doanh thu',
        dataIndex: 'total',
        align: 'right',
        width: 140,
        render: (value: number) => formatMoney(value),
      },
    ],
    [],
  );

  const dailyColumns = useMemo<TableColumnsType<OrderReportSummary['daily'][number]>>(
    () => [
      {
        title: 'Ngày',
        dataIndex: 'date',
      },
      {
        title: 'Số đơn',
        dataIndex: 'orderCount',
        align: 'right',
        width: 100,
      },
      {
        title: 'Doanh thu',
        dataIndex: 'revenue',
        align: 'right',
        width: 140,
        render: (value: number) => formatMoney(value),
      },
    ],
    [],
  );

  async function loadReport() {
    setLoading(true);
    setError(null);

    if (!accessToken) {
      setReport(null);
      setError('Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.');
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/orders/reports/summary`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (response.status === 401) {
        onAuthExpired?.();
        throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
      }

      if (!response.ok) {
        throw new Error(`Không đọc được báo cáo (${response.status})`);
      }

      setReport((await response.json()) as OrderReportSummary);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không đọc được báo cáo');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadReport();
  }, [accessToken]);

  return (
    <section className="orders-mfe reports-mfe">
      <div className="detail-route-header">
        <Button icon={<ArrowLeftOutlined />} onClick={onBackToOrders}>
          Danh sách đơn
        </Button>
        <Space className="orders-actions" wrap>
          <Button icon={<ReloadOutlined spin={loading} />} loading={loading} onClick={() => void loadReport()} type="primary">
            Tải lại báo cáo
          </Button>
        </Space>
      </div>

      <div>
        <Title className="page-title" level={3}>
          Báo cáo đơn hàng
        </Title>
        <Text type="secondary">
          Dữ liệu trong {report ? `${formatDate(report.range.from)} - ${formatDate(report.range.to)}` : '30 ngày gần nhất'}.
        </Text>
      </div>

      {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}

      <Row gutter={[12, 12]}>
        <Col lg={6} md={12} xs={24}>
          <Card className="stat-card" loading={loading}>
            <Statistic prefix={<ShoppingCartOutlined />} title="Tổng đơn" value={report?.summary.orderCount ?? 0} />
          </Card>
        </Col>
        <Col lg={6} md={12} xs={24}>
          <Card className="stat-card" loading={loading}>
            <Statistic prefix={<BarChartOutlined />} title="Doanh thu" value={formatMoney(report?.summary.revenue ?? 0)} />
          </Card>
        </Col>
        <Col lg={6} md={12} xs={24}>
          <Card className="stat-card" loading={loading}>
            <Statistic title="Giá trị TB" value={formatMoney(report?.summary.averageOrderValue ?? 0)} />
          </Card>
        </Col>
        <Col lg={6} md={12} xs={24}>
          <Card className="stat-card" loading={loading}>
            <Statistic prefix={<StopOutlined />} suffix="%" title="Tỷ lệ hủy" value={report?.summary.cancellationRate ?? 0} />
          </Card>
        </Col>
      </Row>

      <Row gutter={[12, 12]}>
        <Col lg={10} xs={24}>
          <Card className="orders-card" loading={loading} title="Đơn theo trạng thái">
            <Table
              columns={statusColumns}
              dataSource={report?.byStatus ?? []}
              locale={{ emptyText: <Empty description="Chưa có dữ liệu" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
              pagination={false}
              rowKey="status"
              size="small"
            />
          </Card>
        </Col>
        <Col lg={14} xs={24}>
          <Card className="orders-card" loading={loading} title={<Space><TrophyOutlined />Sản phẩm bán chạy</Space>}>
            <Table
              columns={productColumns}
              dataSource={report?.topProducts ?? []}
              locale={{ emptyText: <Empty description="Chưa có dữ liệu" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
              pagination={false}
              rowKey={(item) => `${item.productId ?? item.name}`}
              size="small"
            />
          </Card>
        </Col>
      </Row>

      <Card className="orders-card" loading={loading} title="Doanh thu theo ngày">
        <Table
          columns={dailyColumns}
          dataSource={report?.daily ?? []}
          locale={{ emptyText: <Empty description="Chưa có dữ liệu" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
          pagination={{ pageSize: 10, showSizeChanger: false }}
          rowKey="date"
          size="small"
        />
      </Card>
    </section>
  );
}
