import { useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Flex,
  List,
  App,
  Modal,
  Row,
  Space,
  Statistic,
  Table,
  Tag,
  Tooltip,
  Typography,
  type TableColumnsType,
} from 'antd';
import CalendarOutlined from '@ant-design/icons/es/icons/CalendarOutlined';
import CheckCircleOutlined from '@ant-design/icons/es/icons/CheckCircleOutlined';
import ExportOutlined from '@ant-design/icons/es/icons/ExportOutlined';
import InboxOutlined from '@ant-design/icons/es/icons/InboxOutlined';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import WarningOutlined from '@ant-design/icons/es/icons/WarningOutlined';
import { apiRequest, readRequestError, SESSION_INVALID_MESSAGE } from './api/client';
import { useApiQuery } from './api/useApiQuery';
import { formatDate } from './orderFormatters';
import type { ConfirmReviewResult, LabelCount, ReturnChange, ReturnItem, ReturnsDashboard } from './returnTypes';

const { Text, Title } = Typography;

type ReturnsViewProps = {
  accessToken?: string;
  onAuthExpired?: () => void;
  refreshTick?: number;
};

const changeTypeMeta: Record<ReturnChange['type'], { color: string; label: string }> = {
  added: { color: 'green', label: 'Thêm' },
  updated: { color: 'blue', label: 'Sửa' },
  removed: { color: 'red', label: 'Xóa' },
  initial: { color: 'default', label: 'Khởi tạo' },
};

function severityColor(severity: string | null): string {
  const value = (severity ?? '').toLowerCase();

  if (value.includes('nặng') || value.includes('nghiêm trọng')) return 'red';
  if (value.includes('trung bình') || value.includes('vừa')) return 'orange';
  if (value.includes('nhẹ')) return 'green';

  return 'default';
}

const severityHex: Record<string, string> = {
  red: '#ff4d4f',
  orange: '#fa8c16',
  green: '#52c41a',
  default: '#bfbfbf',
};

// Màu nhận diện sàn quen thuộc; kênh khác lấy theo bảng màu xoay vòng.
const channelPalette = ['#1677ff', '#13c2c2', '#722ed1', '#eb2f96', '#faad14', '#52c41a', '#2f54eb'];

function channelHex(label: string, index: number): string {
  const value = label.toLowerCase();

  if (value.includes('shopee')) return '#ee4d2d';
  if (value.includes('tiktok')) return '#161823';
  if (value.includes('lazada')) return '#0f146d';
  if (value.includes('web') || value.includes('woo')) return '#1677ff';

  return channelPalette[index % channelPalette.length];
}

function severityHexFor(label: string): string {
  return severityHex[severityColor(label)];
}

type DailySeries = {
  days: Array<{ label: string; total: number; counts: Record<string, number> }>;
  severities: Array<{ label: string; color: string }>;
};

const severityRank: Record<string, number> = { red: 0, orange: 1, green: 2, default: 3 };

// Gom số dòng theo 14 ngày gần nhất, tách theo mức độ để vẽ cột chồng.
// Ngày trên sheet được parse thành UTC midnight nên so khóa bằng phần UTC.
function buildDailySeries(items: ReturnItem[]): DailySeries {
  const dayCount = 14;
  const now = new Date();
  const days: DailySeries['days'] = [];
  const keyToIndex = new Map<string, number>();

  for (let offset = dayCount - 1; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const key = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
    keyToIndex.set(key, days.length);
    days.push({ label: `${date.getDate()}/${date.getMonth() + 1}`, total: 0, counts: {} });
  }

  const severityLabels = new Map<string, string>();

  for (const item of items) {
    if (!item.reportDateParsed) {
      continue;
    }

    const parsed = new Date(item.reportDateParsed);
    const key = `${parsed.getUTCFullYear()}-${parsed.getUTCMonth() + 1}-${parsed.getUTCDate()}`;
    const index = keyToIndex.get(key);

    if (index === undefined) {
      continue;
    }

    const label = item.severity?.trim() || 'Chưa phân loại';
    severityLabels.set(label, severityHexFor(label));

    const day = days[index];
    day.total += 1;
    day.counts[label] = (day.counts[label] ?? 0) + 1;
  }

  const severities = [...severityLabels.entries()]
    .map(([label, color]) => ({ label, color }))
    .sort((a, b) => severityRank[severityColor(a.label)] - severityRank[severityColor(b.label)]);

  return { days, severities };
}

function DailyStackedBarChart({ series }: { series: DailySeries }) {
  const hasData = series.days.some((day) => day.total > 0);

  if (!hasData) {
    return <Empty description="Chưa có dữ liệu trong 14 ngày qua" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
  }

  const width = 760;
  const height = 240;
  const padding = { top: 16, right: 16, bottom: 36, left: 36 };
  const chartWidth = width - padding.left - padding.right;
  const chartHeight = height - padding.top - padding.bottom;
  const maxTotal = Math.max(...series.days.map((day) => day.total), 1);
  const tickStep = Math.max(1, Math.ceil(maxTotal / 4));
  const tickMax = tickStep * Math.ceil(maxTotal / tickStep);
  const slotWidth = chartWidth / series.days.length;
  const barWidth = slotWidth * 0.55;

  const ticks: number[] = [];
  for (let value = 0; value <= tickMax; value += tickStep) {
    ticks.push(value);
  }

  return (
    <div className="returns-chart-wrap">
      <svg className="returns-chart" preserveAspectRatio="none" viewBox={`0 0 ${width} ${height}`}>
        {ticks.map((value) => {
          const y = padding.top + chartHeight - (chartHeight * value) / tickMax;
          return (
            <g key={value}>
              <line className="chart-grid-line" x1={padding.left} x2={width - padding.right} y1={y} y2={y} />
              <text className="chart-axis-label" textAnchor="end" x={padding.left - 8} y={y + 4}>
                {value}
              </text>
            </g>
          );
        })}
        {series.days.map((day, dayIndex) => {
          const xCenter = padding.left + slotWidth * dayIndex + slotWidth / 2;
          let stackY = padding.top + chartHeight;
          const segments = series.severities
            .map((severity) => ({ severity, count: day.counts[severity.label] ?? 0 }))
            .filter((segment) => segment.count > 0);

          return (
            <g key={day.label}>
              {segments.map(({ severity, count }) => {
                const segmentHeight = (chartHeight * count) / tickMax;
                stackY -= segmentHeight;
                return (
                  <rect
                    fill={severity.color}
                    height={Math.max(segmentHeight - 1, 1)}
                    key={severity.label}
                    rx={2}
                    width={barWidth}
                    x={xCenter - barWidth / 2}
                    y={stackY}
                  >
                    <title>{`${day.label} - ${severity.label}: ${count} dòng`}</title>
                  </rect>
                );
              })}
              {day.total > 0 ? (
                <text className="chart-axis-label" textAnchor="middle" x={xCenter} y={stackY - 5}>
                  {day.total}
                </text>
              ) : null}
              {dayIndex % 2 === 0 || dayIndex === series.days.length - 1 ? (
                <text className="chart-axis-label" textAnchor="middle" x={xCenter} y={height - 12}>
                  {day.label}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      <ChartLegend entries={series.severities.map(({ label, color }) => ({ label, color }))} />
    </div>
  );
}

function DonutChart({
  data,
  colorFor,
  centerCaption,
}: {
  data: LabelCount[];
  colorFor: (label: string, index: number) => string;
  centerCaption: string;
}) {
  const total = data.reduce((sum, entry) => sum + entry.count, 0);

  if (total === 0) {
    return <Empty description="Chưa có dữ liệu" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
  }

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const segments = data.map((entry, index) => {
    const countBefore = data.slice(0, index).reduce((sum, prev) => sum + prev.count, 0);
    return {
      ...entry,
      color: colorFor(entry.label, index),
      length: (entry.count / total) * circumference,
      offset: (countBefore / total) * circumference,
    };
  });

  return (
    <Flex align="center" gap={20} wrap>
      <svg className="donut-chart" viewBox="0 0 160 160">
        {segments.map((segment) => (
          <circle
            cx={80}
            cy={80}
            fill="none"
            key={segment.label}
            r={radius}
            stroke={segment.color}
            strokeDasharray={`${segment.length} ${circumference - segment.length}`}
            strokeDashoffset={-segment.offset}
            strokeWidth={22}
            transform="rotate(-90 80 80)"
          >
            <title>{`${segment.label}: ${segment.count} dòng (${Math.round((segment.count / total) * 100)}%)`}</title>
          </circle>
        ))}
        <text className="donut-total" textAnchor="middle" x={80} y={78}>
          {total}
        </text>
        <text className="chart-axis-label" textAnchor="middle" x={80} y={96}>
          {centerCaption}
        </text>
      </svg>
      <ChartLegend
        entries={segments.map((segment) => ({
          label: `${segment.label}: ${segment.count} (${Math.round((segment.count / total) * 100)}%)`,
          color: segment.color,
        }))}
        vertical
      />
    </Flex>
  );
}

function HBarChart({ data, colorFor }: { data: LabelCount[]; colorFor: (label: string, index: number) => string }) {
  if (data.length === 0) {
    return <Empty description="Chưa có dữ liệu" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
  }

  const max = Math.max(...data.map((entry) => entry.count), 1);

  return (
    <div className="hbar-chart">
      {data.map((entry, index) => (
        <div className="hbar-row" key={entry.label}>
          <Text className="hbar-label" ellipsis={{ tooltip: entry.label }} type="secondary">
            {entry.label}
          </Text>
          <div className="hbar-track">
            <div
              className="hbar-fill"
              style={{ width: `${Math.max((entry.count / max) * 100, 4)}%`, background: colorFor(entry.label, index) }}
            />
          </div>
          <Text className="hbar-value" strong>
            {entry.count}
          </Text>
        </div>
      ))}
    </div>
  );
}

function ChartLegend({ entries, vertical = false }: { entries: Array<{ label: string; color: string }>; vertical?: boolean }) {
  return (
    <div className={vertical ? 'chart-legend chart-legend-vertical' : 'chart-legend'}>
      {entries.map((entry) => (
        <span className="chart-legend-item" key={entry.label}>
          <span className="chart-legend-dot" style={{ background: entry.color }} />
          <Text type="secondary">{entry.label}</Text>
        </span>
      ))}
    </div>
  );
}

export function ReturnsView({ accessToken, onAuthExpired, refreshTick = 0 }: ReturnsViewProps) {
  const { message } = App.useApp();
  const [syncing, setSyncing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const dashboardQuery = useApiQuery<ReturnsDashboard>({
    path: '/api/returns',
    accessToken,
    onAuthExpired,
    fallbackError: 'Không đọc được dữ liệu hàng trả về',
    refreshTick,
  });

  const dashboard = dashboardQuery.data;
  const error = actionError ?? dashboardQuery.error ?? dashboard?.sync.lastError ?? null;

  const dailySeries = useMemo(() => buildDailySeries(dashboard?.items ?? []), [dashboard]);
  const unreviewedItems = useMemo(
    () => (dashboard?.items ?? []).filter((item) => !item.reviewedAt),
    [dashboard],
  );

  // "Kiểm tra ngay": đồng bộ sheet để chắc chắn dữ liệu mới nhất rồi mở modal xác nhận.
  async function syncNow() {
    setSyncing(true);
    setActionError(null);

    if (!accessToken) {
      setActionError(SESSION_INVALID_MESSAGE);
      setSyncing(false);
      return;
    }

    try {
      await apiRequest('/api/returns/sync', {
        accessToken,
        onAuthExpired,
        method: 'POST',
        fallbackError: 'Đồng bộ Google Sheet thất bại',
      });
      dashboardQuery.reload();
      setConfirmOpen(true);
    } catch (requestError) {
      setActionError(readRequestError(requestError, 'Đồng bộ Google Sheet thất bại'));
    } finally {
      setSyncing(false);
    }
  }

  async function confirmReview() {
    if (!accessToken) {
      setActionError(SESSION_INVALID_MESSAGE);
      setConfirmOpen(false);
      return;
    }

    setConfirming(true);
    setActionError(null);

    try {
      const result = await apiRequest<ConfirmReviewResult>('/api/returns/confirm', {
        accessToken,
        onAuthExpired,
        method: 'POST',
        body: { itemIds: unreviewedItems.map((item) => item.id) },
        fallbackError: 'Không xác nhận được kiểm tra',
      });

      if (result.sheetColored) {
        void message.success(`Đã xác nhận kiểm tra ${result.confirmed} dòng và tô màu trên Google Sheet`);
      } else {
        void message.warning(
          `Đã xác nhận kiểm tra ${result.confirmed} dòng. ${result.sheetError ?? 'Chưa tô màu được trên Google Sheet.'}`,
        );
      }

      setConfirmOpen(false);
      dashboardQuery.reload();
    } catch (requestError) {
      setActionError(readRequestError(requestError, 'Không xác nhận được kiểm tra'));
      setConfirmOpen(false);
    } finally {
      setConfirming(false);
    }
  }

  const columns = useMemo<TableColumnsType<ReturnItem>>(
    () => [
      {
        title: 'Ngày',
        dataIndex: 'reportDate',
        width: 100,
        render: (value: string | null) => value ?? 'N/A',
      },
      {
        title: 'Mã đơn',
        dataIndex: 'orderCode',
        width: 190,
        render: (value: string | null) => <Text copyable={Boolean(value)} strong>{value ?? 'N/A'}</Text>,
      },
      {
        title: 'Kênh',
        dataIndex: 'channel',
        width: 100,
        render: (value: string | null) => (value ? <Tag>{value}</Tag> : 'N/A'),
      },
      {
        title: 'Sản phẩm',
        dataIndex: 'productName',
        width: 220,
        render: (value: string | null) => <Text ellipsis={{ tooltip: value ?? 'N/A' }}>{value ?? 'N/A'}</Text>,
      },
      {
        title: 'Khách đặt',
        key: 'ordered',
        width: 170,
        render: (_, item) => (
          <Flex className="table-text-stack" vertical gap={0}>
            <Text ellipsis={{ tooltip: item.orderedVariant ?? 'N/A' }}>{item.orderedVariant ?? 'N/A'}</Text>
            <Text type="secondary">SL: {item.orderedQty ?? 'N/A'}</Text>
          </Flex>
        ),
      },
      {
        title: 'Thực đóng',
        key: 'packed',
        width: 170,
        render: (_, item) => (
          <Flex className="table-text-stack" vertical gap={0}>
            <Text ellipsis={{ tooltip: item.packedVariant ?? 'N/A' }}>{item.packedVariant ?? 'N/A'}</Text>
            <Text type="secondary">SL: {item.packedQty ?? 'N/A'}</Text>
          </Flex>
        ),
      },
      {
        title: 'Tình trạng',
        dataIndex: 'itemCondition',
        width: 140,
        render: (value: string | null) => <Text ellipsis={{ tooltip: value ?? 'N/A' }}>{value ?? 'N/A'}</Text>,
      },
      {
        title: 'Mức độ',
        dataIndex: 'severity',
        width: 110,
        render: (value: string | null) => (value ? <Tag color={severityColor(value)}>{value}</Tag> : 'N/A'),
      },
      {
        title: 'Ghi chú lỗi / lý do',
        dataIndex: 'note',
        render: (value: string | null) => <Text ellipsis={{ tooltip: value ?? '' }}>{value ?? ''}</Text>,
      },
      {
        title: 'Kiểm tra',
        dataIndex: 'reviewedAt',
        width: 120,
        render: (_, item) =>
          item.reviewedAt ? (
            <Tooltip title={`${item.reviewedBy ?? 'Không rõ người kiểm tra'} - ${formatDate(item.reviewedAt)}`}>
              <Tag color="green" icon={<CheckCircleOutlined />}>
                Đã kiểm tra
              </Tag>
            </Tooltip>
          ) : (
            <Tag color="orange">Chưa kiểm tra</Tag>
          ),
      },
    ],
    [],
  );

  if (dashboard && !dashboard.config.sheetConfigured) {
    return (
      <section className="orders-mfe">
        <Alert
          description="Chưa cấu hình RETURN_SHEET_ID trong apps/api/.env nên chưa theo dõi được Google Sheet hàng trả về."
          showIcon
          type="warning"
        />
      </section>
    );
  }

  const summary = dashboard?.summary;
  const heavyCount = summary?.bySeverity
    .filter((entry) => severityColor(entry.label) === 'red')
    .reduce((sum, entry) => sum + entry.count, 0) ?? 0;

  return (
    <section className="orders-mfe">
      <div className="detail-route-header">
        <Title level={3} style={{ margin: 0 }}>
          Hàng trả về
        </Title>
        <Space className="orders-actions" wrap>
          {dashboard?.sync.lastSuccessAt ? (
            <Text type="secondary">Kiểm tra lần cuối: {formatDate(dashboard.sync.lastSuccessAt)}</Text>
          ) : null}
          {dashboard?.config.sheetUrl ? (
            <Button href={dashboard.config.sheetUrl} icon={<ExportOutlined />} target="_blank">
              Mở Google Sheet
            </Button>
          ) : null}
          <Button icon={<ReloadOutlined spin={syncing} />} loading={syncing} onClick={syncNow} type="primary">
            Kiểm tra ngay
          </Button>
        </Space>
      </div>

      <Modal
        cancelText="Đóng"
        confirmLoading={confirming}
        okButtonProps={{ disabled: unreviewedItems.length === 0 }}
        okText={`Xác nhận đã kiểm tra${unreviewedItems.length > 0 ? ` (${unreviewedItems.length} dòng)` : ''}`}
        onCancel={() => setConfirmOpen(false)}
        onOk={confirmReview}
        open={confirmOpen}
        title="Xác nhận kiểm tra hàng trả về"
        width={720}
      >
        {unreviewedItems.length === 0 ? (
          <Empty description="Tất cả các dòng đã được kiểm tra" image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          <Flex gap={12} vertical>
            <Text>
              Các dòng dưới đây chưa được kiểm tra. Sau khi xác nhận, chúng được đánh dấu đã kiểm tra và tô nền xanh trên
              Google Sheet để dễ phân biệt.
            </Text>
            {dashboard && !dashboard.config.colorConfigured ? (
              <Alert
                description="Chưa cấu hình Google service account (GOOGLE_SA_EMAIL/GOOGLE_SA_PRIVATE_KEY) nên chỉ đánh dấu trong hệ thống, chưa tô màu được trên sheet."
                showIcon
                type="warning"
              />
            ) : null}
            <Table<ReturnItem>
              columns={[
                { title: 'Ngày', dataIndex: 'reportDate', width: 90 },
                {
                  title: 'Mã đơn',
                  dataIndex: 'orderCode',
                  width: 170,
                  render: (value: string | null) => <Text strong>{value ?? 'N/A'}</Text>,
                },
                {
                  title: 'Sản phẩm',
                  dataIndex: 'productName',
                  render: (value: string | null) => <Text ellipsis={{ tooltip: value ?? 'N/A' }}>{value ?? 'N/A'}</Text>,
                },
                {
                  title: 'Mức độ',
                  dataIndex: 'severity',
                  width: 100,
                  render: (value: string | null) => (value ? <Tag color={severityColor(value)}>{value}</Tag> : 'N/A'),
                },
                {
                  title: 'Lý do',
                  dataIndex: 'note',
                  render: (value: string | null) => <Text ellipsis={{ tooltip: value ?? '' }}>{value ?? ''}</Text>,
                },
              ]}
              dataSource={unreviewedItems}
              loading={dashboardQuery.loading}
              pagination={unreviewedItems.length > 5 ? { pageSize: 5, size: 'small' } : false}
              rowKey="id"
              size="small"
            />
          </Flex>
        )}
      </Modal>

      {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}

      <Row gutter={[12, 12]}>
        <Col lg={6} md={8} sm={12} xs={24}>
          <Card className="stat-card">
            <Statistic prefix={<InboxOutlined />} title="Tổng dòng ghi nhận" value={summary?.total ?? 0} />
          </Card>
        </Col>
        <Col lg={6} md={8} sm={12} xs={24}>
          <Card className="stat-card">
            <Statistic prefix={<CalendarOutlined />} title="Hôm nay" value={summary?.today ?? 0} />
          </Card>
        </Col>
        <Col lg={6} md={8} sm={12} xs={24}>
          <Card className="stat-card">
            <Statistic
              prefix={<CheckCircleOutlined />}
              title="Chưa kiểm tra"
              value={summary?.unreviewed ?? 0}
              valueStyle={(summary?.unreviewed ?? 0) > 0 ? { color: '#fa8c16' } : undefined}
            />
          </Card>
        </Col>
        <Col lg={6} md={8} sm={12} xs={24}>
          <Card className="stat-card">
            <Statistic
              prefix={<WarningOutlined />}
              title="Mức độ nặng"
              value={heavyCount}
              valueStyle={heavyCount > 0 ? { color: '#cf1322' } : undefined}
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[12, 12]}>
        <Col lg={16} xs={24}>
          <Card className="orders-card" title="Danh sách hàng trả về / lỗi / gửi thiếu">
            <Table<ReturnItem>
              columns={columns}
              dataSource={dashboard?.items ?? []}
              loading={dashboardQuery.loading}
              locale={{ emptyText: <Empty description="Chưa có dòng nào trên sheet" /> }}
              pagination={{ pageSize: 10, showSizeChanger: true, showTotal: (count) => `Tổng ${count} dòng` }}
              rowKey="id"
              scroll={{ x: 1540 }}
              size="middle"
              tableLayout="fixed"
            />
          </Card>
        </Col>
        <Col lg={8} xs={24}>
          <Card className="orders-card" title="Thay đổi gần đây trên sheet">
            <List<ReturnChange>
              dataSource={dashboard?.changes ?? []}
              loading={dashboardQuery.loading}
              locale={{ emptyText: <Empty description="Chưa ghi nhận thay đổi nào" /> }}
              pagination={{ pageSize: 8, size: 'small' }}
              renderItem={(change) => (
                <List.Item key={change.id}>
                  <Flex className="table-text-stack" vertical gap={2} style={{ width: '100%' }}>
                    <Space size={8}>
                      <Tag color={changeTypeMeta[change.type]?.color ?? 'default'}>
                        {changeTypeMeta[change.type]?.label ?? change.type}
                      </Tag>
                      <Text type="secondary">{formatDate(change.createdAt)}</Text>
                    </Space>
                    <Text>{change.summary}</Text>
                  </Flex>
                </List.Item>
              )}
              size="small"
            />
          </Card>
        </Col>
      </Row>

      <Row gutter={[12, 12]}>
        <Col lg={14} xs={24}>
          <Card className="orders-card" loading={dashboardQuery.loading} title="Ghi nhận theo ngày (14 ngày gần nhất)">
            <DailyStackedBarChart series={dailySeries} />
          </Card>
        </Col>
        <Col lg={10} xs={24}>
          <Card className="orders-card" loading={dashboardQuery.loading} title="Phân bố theo mức độ">
            <DonutChart centerCaption="dòng" colorFor={severityHexFor} data={summary?.bySeverity ?? []} />
          </Card>
        </Col>
      </Row>

      <Row gutter={[12, 12]}>
        <Col lg={10} xs={24}>
          <Card className="orders-card" loading={dashboardQuery.loading} title="Phân bố theo kênh/sàn">
            <DonutChart centerCaption="dòng" colorFor={channelHex} data={summary?.byChannel ?? []} />
          </Card>
        </Col>
        <Col lg={14} xs={24}>
          <Card className="orders-card" loading={dashboardQuery.loading} title="Theo tình trạng hàng">
            <HBarChart colorFor={(_, index) => channelPalette[index % channelPalette.length]} data={summary?.byCondition ?? []} />
          </Card>
        </Col>
      </Row>
    </section>
  );
}
