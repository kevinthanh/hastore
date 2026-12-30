import { useState, type ReactNode } from 'react';
import {
  Button,
  Card,
  Descriptions,
  Empty,
  Flex,
  Input,
  Popconfirm,
  Space,
  Table,
  Tag,
  Timeline,
  Tooltip,
  Typography,
  type TableColumnsType,
} from 'antd';
import CopyOutlined from '@ant-design/icons/es/icons/CopyOutlined';
import EditOutlined from '@ant-design/icons/es/icons/EditOutlined';
import MessageOutlined from '@ant-design/icons/es/icons/MessageOutlined';
import StopOutlined from '@ant-design/icons/es/icons/StopOutlined';
import { formatDate, formatMoney } from './orderFormatters';
import {
  channelLabels,
  deliveryMethodLabels,
  lockedOrderStatuses,
  paymentMethodLabels,
  statusColors,
  statusLabels,
  statusTransitions,
} from './orderMeta';
import type { Order, OrderHistory, OrderItem, OrderNote } from './orderTypes';

const { Text, Title } = Typography;

type OrderDetailPanelProps = {
  canceling?: boolean;
  loading: boolean;
  mode?: 'panel' | 'page';
  noteSaving?: boolean;
  onAddNote?: (order: Order, content: string) => Promise<void> | void;
  onCancelOrder?: (order: Order) => Promise<void> | void;
  onEditOrder?: (order: Order) => void;
  onUpdateStatus?: (order: Order, status: string) => Promise<void> | void;
  order: Order | null;
  statusUpdating?: boolean;
};

export function OrderDetailPanel({
  canceling = false,
  loading,
  mode = 'panel',
  noteSaving = false,
  onAddNote,
  onCancelOrder,
  onEditOrder,
  onUpdateStatus,
  order,
  statusUpdating = false,
}: OrderDetailPanelProps) {
  const className = mode === 'page' ? 'detail-card detail-card-page' : 'detail-card';

  if (!order) {
    return (
      <Card className={className} loading={loading} title="Chi tiết đơn">
        <Empty description="Chọn một đơn hàng để xem chi tiết" />
      </Card>
    );
  }

  const cancelDisabledReason = getCancelDisabledReason(order.status);

  return (
    <Card
      className={className}
      extra={
        <Space wrap>
          {onEditOrder && !lockedOrderStatuses.has(order.status) ? (
            <Button icon={<EditOutlined />} onClick={() => onEditOrder(order)} size="small">
              Sửa đơn
            </Button>
          ) : null}
          {onCancelOrder ? (
            <CancelOrderButton
              disabledReason={cancelDisabledReason}
              loading={canceling}
              onConfirm={() => onCancelOrder(order)}
            />
          ) : null}
        </Space>
      }
      loading={loading}
      title={`Đơn #${order.number}`}
    >
      <Flex className="detail-stack" vertical gap="middle">
        <div className="detail-summary">
          <div>
            <Text type="secondary">Trạng thái</Text>
            <div>
              <Tag color={statusColors[order.status] ?? 'default'}>{statusLabels[order.status] ?? order.status}</Tag>
            </div>
          </div>
          <div>
            <Text type="secondary">Tổng tiền</Text>
            <Title className="detail-total" level={4}>
              {formatMoney(order.total)}
            </Title>
          </div>
          <div>
            <Text type="secondary">Ngày tạo</Text>
            <Text strong>{formatDate(order.createdAt)}</Text>
          </div>
        </div>

        {onUpdateStatus ? (
          <OrderStatusActions loading={statusUpdating} onUpdateStatus={(status) => onUpdateStatus(order, status)} order={order} />
        ) : null}

        <DetailSection title="Khách hàng">
          <Descriptions column={1} size="small">
            <Descriptions.Item label="Tên">{order.customerName}</Descriptions.Item>
            <Descriptions.Item label="Số điện thoại">
              <CopyableText value={order.customerPhone} />
            </Descriptions.Item>
            <Descriptions.Item label="Email">
              <CopyableText value={order.customerEmail} />
            </Descriptions.Item>
            <Descriptions.Item label="Địa chỉ giao hàng">{order.shippingAddress || 'N/A'}</Descriptions.Item>
            <Descriptions.Item label="Thanh toán">
              {order.paymentMethod ? (paymentMethodLabels[order.paymentMethod] ?? order.paymentMethod) : 'N/A'}
            </Descriptions.Item>
          </Descriptions>
        </DetailSection>

        <DetailSection title="Sản phẩm">
          <OrderItemsTable items={order.items ?? []} />
        </DetailSection>

        <DetailSection title="Tổng tiền">
          <OrderTotals order={order} />
        </DetailSection>

        <DetailSection title="Ghi chú">
          <Descriptions column={1} size="small">
            <Descriptions.Item label="Ghi chú khách hàng">{order.customerNote || 'Không có'}</Descriptions.Item>
          </Descriptions>
          <OrderNotes key={order.id} notes={order.notes ?? []} onAddNote={onAddNote ? (content) => onAddNote(order, content) : undefined} saving={noteSaving} />
        </DetailSection>

        <DetailSection title="Lịch sử thao tác">
          <OrderHistoryTimeline histories={order.histories ?? []} />
        </DetailSection>

        <DetailSection title="Thông tin hệ thống">
          <Descriptions column={1} size="small">
            <Descriptions.Item label="Nguồn">{channelLabels[order.channel] ?? order.channel ?? 'N/A'}</Descriptions.Item>
            <Descriptions.Item label="Giao hàng">{deliveryMethodLabels[order.deliveryMethod] ?? order.deliveryMethod ?? 'N/A'}</Descriptions.Item>
            <Descriptions.Item label="Hẹn giao">{order.expectedDeliveryAt ? formatDate(order.expectedDeliveryAt) : 'N/A'}</Descriptions.Item>
            <Descriptions.Item label="Tags">
              {order.tags?.length ? order.tags.map((tag) => <Tag key={tag}>{tag}</Tag>) : 'N/A'}
            </Descriptions.Item>
            <Descriptions.Item label="Người tạo">{order.createdByName || 'N/A'}</Descriptions.Item>
            <Descriptions.Item label="Cập nhật">{formatDate(order.updatedAt)}</Descriptions.Item>
          </Descriptions>
        </DetailSection>
      </Flex>
    </Card>
  );
}

function OrderStatusActions({
  loading,
  onUpdateStatus,
  order,
}: {
  loading: boolean;
  onUpdateStatus: (status: string) => Promise<void> | void;
  order: Order;
}) {
  // Hủy đơn có nút riêng nên không lặp lại ở đây.
  const nextStatuses = (statusTransitions[order.status] ?? []).filter((status) => status !== 'cancelled');

  if (nextStatuses.length === 0) {
    return <Text type="secondary">Đơn hàng đã khóa trạng thái, không thể cập nhật thêm.</Text>;
  }

  return (
    <Space className="detail-status-actions" wrap>
      <Text type="secondary">Cập nhật trạng thái</Text>
      {nextStatuses.map((status) => (
        <Popconfirm
          cancelText="Đóng"
          description={status === 'returned' ? 'Hàng trong đơn sẽ được cộng lại vào tồn kho.' : undefined}
          key={status}
          okText="Cập nhật"
          onConfirm={() => onUpdateStatus(status)}
          title={`Chuyển đơn sang ${statusLabels[status]}?`}
        >
          <Button disabled={loading} loading={loading} size="small">
            {statusLabels[status]}
          </Button>
        </Popconfirm>
      ))}
    </Space>
  );
}

function CancelOrderButton({
  disabledReason,
  loading,
  onConfirm,
}: {
  disabledReason?: string;
  loading: boolean;
  onConfirm: () => Promise<void> | void;
}) {
  const button = (
    <Button danger disabled={Boolean(disabledReason) || loading} icon={<StopOutlined />} loading={loading} size="small">
      Hủy đơn
    </Button>
  );

  if (disabledReason) {
    return (
      <Tooltip title={disabledReason}>
        <span>{button}</span>
      </Tooltip>
    );
  }

  return (
    <Popconfirm
      cancelText="Giữ lại"
      description="Đơn chuyển sang Đã hủy và hàng được cộng lại vào tồn kho."
      okButtonProps={{ danger: true, loading }}
      okText="Hủy đơn"
      onConfirm={onConfirm}
      title="Xác nhận hủy đơn?"
    >
      {button}
    </Popconfirm>
  );
}

function DetailSection({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="detail-section">
      <Title className="detail-title" level={5}>
        {title}
      </Title>
      {children}
    </section>
  );
}

// Component được render với key={order.id} nên tự remount (reset draft) khi đổi đơn.
function OrderNotes({
  notes,
  onAddNote,
  saving,
}: {
  notes: OrderNote[];
  onAddNote?: (content: string) => Promise<void> | void;
  saving: boolean;
}) {
  const [draft, setDraft] = useState('');

  async function submitNote() {
    const content = draft.trim();

    if (!content || !onAddNote) {
      return;
    }

    await onAddNote(content);
    setDraft('');
  }

  return (
    <div className="detail-notes">
      {onAddNote ? (
        <div className="detail-note-form">
          <Input.TextArea
            maxLength={1000}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Thêm ghi chú nội bộ cho đơn hàng"
            rows={3}
            showCount
            value={draft}
          />
          <Button disabled={!draft.trim()} icon={<MessageOutlined />} loading={saving} onClick={() => void submitNote()} type="primary">
            Lưu ghi chú
          </Button>
        </div>
      ) : null}

      {notes.length > 0 ? (
        <div className="detail-note-list">
          {notes.map((note) => (
            <div className="detail-note-item" key={note.id}>
              <Text>{note.content}</Text>
              <Text type="secondary">
                {note.createdByName || 'Admin'} · {formatDate(note.createdAt)}
              </Text>
            </div>
          ))}
        </div>
      ) : (
        <Empty description="Chưa có ghi chú nội bộ" image={Empty.PRESENTED_IMAGE_SIMPLE} />
      )}
    </div>
  );
}

function OrderHistoryTimeline({ histories }: { histories: OrderHistory[] }) {
  if (histories.length === 0) {
    return <Empty description="Chưa có lịch sử thao tác" image={Empty.PRESENTED_IMAGE_SIMPLE} />;
  }

  return (
    <Timeline
      items={histories.map((history) => ({
        content: (
          <Flex vertical gap={2}>
            <Text strong>{getHistoryTitle(history)}</Text>
            {history.message ? <Text>{history.message}</Text> : null}
            <Text type="secondary">
              {history.createdByName || 'Admin'} · {formatDate(history.createdAt)}
            </Text>
          </Flex>
        ),
      }))}
    />
  );
}

function OrderItemsTable({ items }: { items: OrderItem[] }) {
  const columns: TableColumnsType<OrderItem> = [
    {
      title: 'Sản phẩm',
      dataIndex: 'name',
      render: (_, item) => (
        <Flex vertical gap={2}>
          <Text strong>{item.name}</Text>
          <Text type="secondary">
            {[item.variationName, item.sku ? `SKU ${item.sku}` : null].filter(Boolean).join(' · ') || 'Không có phân loại'}
          </Text>
        </Flex>
      ),
    },
    {
      title: 'SL',
      dataIndex: 'quantity',
      align: 'center',
      width: 64,
    },
    {
      title: 'Đơn giá',
      dataIndex: 'unitPrice',
      align: 'right',
      width: 110,
      render: (value: string) => formatMoney(value),
    },
    {
      title: 'Tổng',
      dataIndex: 'total',
      align: 'right',
      width: 110,
      render: (value: string) => <Text strong>{formatMoney(value)}</Text>,
    },
  ];

  return (
    <Table<OrderItem>
      columns={columns}
      dataSource={items}
      locale={{ emptyText: <Empty description="Không có sản phẩm" /> }}
      pagination={false}
      rowKey="id"
      size="small"
    />
  );
}

function OrderTotals({ order }: { order: Order }) {
  const rows = [
    { label: 'Tạm tính', value: order.subtotal },
    { label: 'Phí giao hàng', value: order.shippingFee },
    { label: 'Giảm giá', value: Number(order.discount) > 0 ? -Number(order.discount) : 0 },
    { label: 'Tổng thanh toán', value: order.total, strong: true },
    { label: 'Khách đã trả', value: order.paidAmount ?? 0 },
    { label: 'Còn phải trả', value: Math.max(Number(order.total) - Number(order.paidAmount ?? 0), 0), strong: true },
  ];

  return (
    <div className="detail-totals">
      {rows.map((row) => (
        <div className="detail-total-row" key={row.label}>
          <Text type={row.strong ? undefined : 'secondary'}>{row.label}</Text>
          <Text strong={row.strong}>{formatMoney(row.value)}</Text>
        </div>
      ))}
    </div>
  );
}

function CopyableText({ value }: { value?: string | null }) {
  if (!value) {
    return <Text type="secondary">N/A</Text>;
  }

  return (
    <Space size={4}>
      <Text>{value}</Text>
      <Tooltip title="Sao chép">
        <Button
          aria-label="Sao chép"
          icon={<CopyOutlined />}
          onClick={() => void navigator.clipboard?.writeText(value)}
          size="small"
          type="text"
        />
      </Tooltip>
    </Space>
  );
}

function getCancelDisabledReason(status: string) {
  if (status === 'cancelled') {
    return 'Đơn hàng đã được hủy.';
  }

  if (!(statusTransitions[status] ?? []).includes('cancelled')) {
    return `Đơn ở trạng thái ${statusLabels[status] ?? status} nên không thể hủy.`;
  }

  return undefined;
}

function getHistoryTitle(history: OrderHistory) {
  if (history.action === 'create_order') {
    return 'Tạo đơn hàng';
  }

  if (history.action === 'update_order') {
    return 'Sửa đơn hàng';
  }

  if (history.action === 'add_note') {
    return 'Thêm ghi chú nội bộ';
  }

  if (history.action === 'cancel_order') {
    return 'Hủy đơn hàng';
  }

  if (history.action === 'update_status') {
    const fromStatus = history.fromStatus ? (statusLabels[history.fromStatus] ?? history.fromStatus) : 'N/A';
    const toStatus = history.toStatus ? (statusLabels[history.toStatus] ?? history.toStatus) : 'N/A';
    return `Đổi trạng thái: ${fromStatus} -> ${toStatus}`;
  }

  return history.action;
}
