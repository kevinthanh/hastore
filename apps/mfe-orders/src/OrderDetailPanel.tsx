import { useEffect, useState, type ReactNode } from 'react';
import {
  Button,
  Card,
  Descriptions,
  Empty,
  Flex,
  Image,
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
import CheckCircleOutlined from '@ant-design/icons/es/icons/CheckCircleOutlined';
import CopyOutlined from '@ant-design/icons/es/icons/CopyOutlined';
import LinkOutlined from '@ant-design/icons/es/icons/LinkOutlined';
import MessageOutlined from '@ant-design/icons/es/icons/MessageOutlined';
import StopOutlined from '@ant-design/icons/es/icons/StopOutlined';
import SyncOutlined from '@ant-design/icons/es/icons/SyncOutlined';
import { formatDate, formatMoney, joinText } from './orderFormatters';
import { statusColors, statusLabels } from './orderMeta';
import type { Order, OrderHistory, OrderItem, OrderNote, WooAddress, WooLineItemRaw } from './orderTypes';

const { Text, Title } = Typography;

type OrderDetailPanelProps = {
  canceling?: boolean;
  loading: boolean;
  mode?: 'panel' | 'page';
  noteSaving?: boolean;
  onAddNote?: (order: Order, content: string) => Promise<void> | void;
  onCancelOrder?: (order: Order) => Promise<void> | void;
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

  const billing = order.raw?.billing;
  const shipping = order.raw?.shipping;
  const adminUrl = buildWooAdminOrderUrl(order);
  const cancelDisabledReason = getCancelDisabledReason(order.status);

  return (
    <Card
      className={className}
      extra={
        <Space wrap>
          {onCancelOrder ? (
            <CancelOrderButton
              disabledReason={cancelDisabledReason}
              loading={canceling}
              onConfirm={() => onCancelOrder(order)}
            />
          ) : null}
          {adminUrl ? (
            <Button href={adminUrl} icon={<LinkOutlined />} size="small" target="_blank" type="link">
              Mở WooCommerce
            </Button>
          ) : null}
        </Space>
      }
      loading={loading}
      title={`Đơn #${order.number ?? order.wooOrderId}`}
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
            <Text strong>{formatDate(order.dateCreated)}</Text>
          </div>
        </div>

        {onUpdateStatus ? (
          <OrderStatusActions loading={statusUpdating} onUpdateStatus={(status) => onUpdateStatus(order, status)} order={order} />
        ) : null}

        <DetailSection title="Khách hàng">
          <Descriptions column={1} size="small">
            <Descriptions.Item label="Tên">{order.customerName || buildAddressName(billing) || 'Không có tên'}</Descriptions.Item>
            <Descriptions.Item label="Số điện thoại">
              <CopyableText value={order.billingPhone || billing?.phone} />
            </Descriptions.Item>
            <Descriptions.Item label="Email">
              <CopyableText value={order.billingEmail || billing?.email} />
            </Descriptions.Item>
            <Descriptions.Item label="Thanh toán">{order.paymentMethodTitle || 'N/A'}</Descriptions.Item>
          </Descriptions>
        </DetailSection>

        <DetailSection title="Địa chỉ">
          <div className="detail-address-grid">
            <AddressBlock address={billing} title="Thanh toán" />
            <AddressBlock address={shipping} title="Giao hàng" />
          </div>
        </DetailSection>

        <DetailSection title="Sản phẩm">
          <OrderItemsTable items={order.items ?? []} rawItems={order.raw?.line_items ?? []} />
        </DetailSection>

        <DetailSection title="Tổng tiền">
          <OrderTotals order={order} />
        </DetailSection>

        <DetailSection title="Ghi chú">
          <Descriptions column={1} size="small">
            <Descriptions.Item label="Ghi chú khách hàng">{order.raw?.customer_note || 'Không có'}</Descriptions.Item>
          </Descriptions>
          <OrderNotes notes={order.notes ?? []} onAddNote={onAddNote ? (content) => onAddNote(order, content) : undefined} orderId={order.id} saving={noteSaving} />
        </DetailSection>

        <DetailSection title="Lịch sử thao tác">
          <OrderHistoryTimeline histories={order.histories ?? []} />
        </DetailSection>

        <DetailSection title="Thông tin hệ thống">
          <Descriptions column={1} size="small">
            <Descriptions.Item label="Nguồn đơn">{order.raw?.created_via || 'N/A'}</Descriptions.Item>
            <Descriptions.Item label="Cập nhật">{formatDate(order.dateModified ?? order.raw?.date_modified)}</Descriptions.Item>
            <Descriptions.Item label="IP khách">{order.raw?.customer_ip_address || 'N/A'}</Descriptions.Item>
            <Descriptions.Item label="Mã giao dịch">{order.raw?.transaction_id || 'N/A'}</Descriptions.Item>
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
  if (isStatusLocked(order.status)) {
    return <Text type="secondary">Đơn hàng đã khóa trạng thái, không thể cập nhật thêm.</Text>;
  }

  const actions = [
    { icon: <SyncOutlined />, label: 'Chuyển xử lý', status: 'processing' },
    { icon: <CheckCircleOutlined />, label: 'Hoàn thành', status: 'completed' },
  ].filter((action) => action.status !== order.status);

  return (
    <Space className="detail-status-actions" wrap>
      <Text type="secondary">Cập nhật trạng thái</Text>
      {actions.map((action) => (
        <Popconfirm
          cancelText="Đóng"
          description={`Thao tác này sẽ đổi trạng thái đơn trong WooCommerce sang ${statusLabels[action.status]}.`}
          key={action.status}
          okText="Cập nhật"
          onConfirm={() => onUpdateStatus(action.status)}
          title={`Chuyển đơn sang ${statusLabels[action.status]}?`}
        >
          <Button disabled={loading} icon={action.icon} loading={loading} size="small">
            {action.label}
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
      description="Thao tác này sẽ đổi trạng thái đơn trong WooCommerce sang Đã hủy."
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

function OrderNotes({
  notes,
  onAddNote,
  orderId,
  saving,
}: {
  notes: OrderNote[];
  onAddNote?: (content: string) => Promise<void> | void;
  orderId: string;
  saving: boolean;
}) {
  const [draft, setDraft] = useState('');

  useEffect(() => {
    setDraft('');
  }, [orderId]);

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
        children: (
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

function AddressBlock({ address, title }: { address?: WooAddress; title: string }) {
  return (
    <div className="detail-address-block">
      <Text strong>{title}</Text>
      <Descriptions column={1} size="small">
        <Descriptions.Item label="Người nhận">{buildAddressName(address) || 'N/A'}</Descriptions.Item>
        <Descriptions.Item label="SĐT">
          <CopyableText value={address?.phone} />
        </Descriptions.Item>
        <Descriptions.Item label="Địa chỉ">
          {joinText([address?.address_1, address?.address_2, address?.city, address?.state, address?.country])}
        </Descriptions.Item>
      </Descriptions>
    </div>
  );
}

function OrderItemsTable({ items, rawItems }: { items: OrderItem[]; rawItems: WooLineItemRaw[] }) {
  const columns: TableColumnsType<OrderItem> = [
    {
      title: 'Sản phẩm',
      dataIndex: 'name',
      render: (_, item) => {
        const raw = findRawLineItem(rawItems, item);
        const imageUrl = raw?.image?.src;
        const metaText = (raw?.meta_data ?? [])
          .filter((meta) => meta.display_key && meta.display_value)
          .map((meta) => `${meta.display_key}: ${meta.display_value}`)
          .join(' · ');

        return (
          <Flex align="center" gap={10}>
            {imageUrl ? <Image className="detail-product-image" height={44} preview={false} src={imageUrl} width={44} /> : null}
            <Flex vertical gap={2}>
              <Text strong>{item.name}</Text>
              <Text type="secondary">{metaText || (item.sku ? `SKU ${item.sku}` : 'Không có phân loại')}</Text>
            </Flex>
          </Flex>
        );
      },
    },
    {
      title: 'SL',
      dataIndex: 'quantity',
      align: 'center',
      width: 64,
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
  const subtotal = (order.items ?? []).reduce((sum, item) => sum + Number(item.subtotal ?? item.total ?? 0), 0);
  const shippingTotal = order.raw?.shipping_total ?? '0';
  const discountTotal = order.raw?.discount_total ?? '0';
  const taxTotal = order.raw?.total_tax ?? order.raw?.cart_tax ?? '0';

  const rows = [
    { label: 'Tạm tính', value: subtotal },
    { label: 'Phí giao hàng', value: shippingTotal },
    { label: 'Giảm giá', value: Number(discountTotal) > 0 ? `-${discountTotal}` : discountTotal },
    { label: 'Thuế', value: taxTotal },
    { label: 'Tổng thanh toán', value: order.total, strong: true },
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

function buildAddressName(address?: WooAddress) {
  return [address?.first_name, address?.last_name].filter(Boolean).join(' ').trim() || address?.company || '';
}

function findRawLineItem(rawItems: WooLineItemRaw[], item: OrderItem) {
  return rawItems.find((raw) => raw.id === item.wooLineItemId) ?? rawItems.find((raw) => raw.name === item.name);
}

function buildWooAdminOrderUrl(order: Order) {
  const selfUrl = order.raw?._links?.self?.[0]?.href;

  if (!selfUrl) {
    return null;
  }

  try {
    const url = new URL(selfUrl);
    return `${url.origin}/wp-admin/post.php?post=${order.wooOrderId}&action=edit`;
  } catch {
    return null;
  }
}

function getCancelDisabledReason(status: string) {
  if (status === 'cancelled') {
    return 'Đơn hàng đã được hủy.';
  }

  if (status === 'completed') {
    return 'Đơn hàng đã hoàn thành nên không thể hủy.';
  }

  if (status === 'refunded') {
    return 'Đơn hàng đã hoàn tiền nên không thể hủy.';
  }

  return undefined;
}

function isStatusLocked(status: string) {
  return ['cancelled', 'completed', 'refunded'].includes(status);
}

function getHistoryTitle(history: OrderHistory) {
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
