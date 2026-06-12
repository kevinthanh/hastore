import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Form,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Spin,
  Statistic,
  Table,
  Tag,
  Tooltip,
  Typography,
  type TableColumnsType,
} from 'antd';
import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import PlusOutlined from '@ant-design/icons/es/icons/PlusOutlined';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import ShopOutlined from '@ant-design/icons/es/icons/ShopOutlined';
import ThunderboltOutlined from '@ant-design/icons/es/icons/ThunderboltOutlined';
import WarningOutlined from '@ant-design/icons/es/icons/WarningOutlined';
import { useApiQuery } from '../api/useApiQuery';
import { buildShopeeConnectPath, navigateTo } from '../appRoutes';
import { addFlashSaleItems, deleteFlashSaleItems, fetchShopItems } from './shopee.api';
import type { AddFlashSalePayload, ShopeeFlashSaleItem, ShopeeShopItem, ShopeeStatus, ShopeeTimeSlot } from './shopee.types';

const { Text, Title } = Typography;

type FlashSaleViewProps = {
  accessToken?: string;
  onAuthExpired?: () => void;
};

type EnrollFormValues = {
  price: number;
  stock: number;
  purchase_limit: number;
};

const stageLabels: Record<string, { label: string; color: string }> = {
  ongoing: { label: 'Đang diễn ra', color: 'green' },
  upcoming: { label: 'Sắp diễn ra', color: 'blue' },
  expired: { label: 'Đã kết thúc', color: 'default' },
};

function formatSlotLabel(slot: ShopeeTimeSlot): string {
  const start = new Date(slot.start_time * 1000);
  const end = new Date(slot.end_time * 1000);
  return `${start.toLocaleDateString('vi-VN')} ${start.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} – ${end.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
}

export function ShopeeFlashSaleView({ accessToken, onAuthExpired }: FlashSaleViewProps) {
  const searchParams = new URLSearchParams(window.location.search);
  const preselectedShopId = Number(searchParams.get('shopId')) || undefined;

  const [selectedShopId, setSelectedShopId] = useState<number | undefined>(preselectedShopId);
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [shopItems, setShopItems] = useState<ShopeeShopItem[]>([]);
  const [loadingShopItems, setLoadingShopItems] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm<EnrollFormValues>();

  const statusQuery = useApiQuery<ShopeeStatus>({
    path: '/api/shopee/auth/status',
    accessToken,
    onAuthExpired,
    fallbackError: 'Không kiểm tra được trạng thái kết nối Shopee',
  });
  const shops = statusQuery.data?.shops ?? [];
  const configured = statusQuery.error ? false : (statusQuery.data?.configured ?? null);
  const loadingStatus = statusQuery.loading;
  // Shop/slot đang chọn được suy ra: ưu tiên lựa chọn của người dùng, fallback phần tử đầu.
  const effectiveShopId = selectedShopId ?? shops[0]?.shopId;

  const slotsQuery = useApiQuery<{ slots: ShopeeTimeSlot[] }>({
    path: effectiveShopId ? `/api/shopee/flash-sale/slots?shopId=${effectiveShopId}` : null,
    accessToken,
    onAuthExpired,
    fallbackError: 'Không tải được danh sách slot Flash Sale',
    keepPreviousData: false,
  });
  const slots = slotsQuery.data?.slots ?? [];
  const loadingSlots = slotsQuery.loading;
  const effectiveSlotId = selectedSlotId ?? slots[0]?.timeslot_id ?? null;

  const itemsQuery = useApiQuery<{ items: ShopeeFlashSaleItem[]; total: number }>({
    path:
      effectiveShopId && effectiveSlotId
        ? `/api/shopee/flash-sale/slots/${effectiveSlotId}/items?${new URLSearchParams({
            shopId: String(effectiveShopId),
            pageNo: '0',
            pageSize: '20',
          })}`
        : null,
    accessToken,
    onAuthExpired,
    fallbackError: 'Không tải được sản phẩm trong slot',
    keepPreviousData: false,
  });
  const enrolledItems = itemsQuery.data?.items ?? [];
  const enrolledTotal = itemsQuery.data?.total ?? 0;
  const loadingItems = itemsQuery.loading;
  const error = actionError ?? slotsQuery.error ?? itemsQuery.error;

  function handleShopChange(shopId: number) {
    setSelectedShopId(shopId);
    setSelectedSlotId(null);
  }

  const setItemsData = itemsQuery.setData;
  const handleDelete = useCallback(
    async (itemId: number) => {
      if (!effectiveSlotId || !effectiveShopId) return;
      setDeletingId(itemId);
      try {
        await deleteFlashSaleItems(accessToken!, effectiveShopId, effectiveSlotId, [itemId]);
        setItemsData((current) =>
          current
            ? { items: current.items.filter((i) => i.item_id !== itemId), total: Math.max(0, current.total - 1) }
            : current,
        );
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Xóa sản phẩm thất bại');
      } finally {
        setDeletingId(null);
      }
    },
    [accessToken, effectiveShopId, effectiveSlotId, setItemsData],
  );

  async function openAddModal() {
    setAddModalOpen(true);
    setSelectedItemId(null);
    form.resetFields();
    if (shopItems.length > 0 || !effectiveShopId) return;
    setLoadingShopItems(true);
    try {
      const data = await fetchShopItems(accessToken!, effectiveShopId);
      setShopItems(data.items);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không tải được sản phẩm shop');
    } finally {
      setLoadingShopItems(false);
    }
  }

  async function handleAddSubmit(values: EnrollFormValues) {
    if (!effectiveSlotId || !selectedItemId || !effectiveShopId) return;
    setSubmitting(true);
    setActionError(null);
    try {
      const payload: AddFlashSalePayload = { item_id: selectedItemId, price: values.price, stock: values.stock, purchase_limit: values.purchase_limit };
      await addFlashSaleItems(accessToken!, effectiveShopId, effectiveSlotId, [payload]);
      setAddModalOpen(false);
      itemsQuery.reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Đăng ký Flash Sale thất bại');
    } finally {
      setSubmitting(false);
    }
  }

  const enrolledColumns = useMemo<TableColumnsType<ShopeeFlashSaleItem>>(
    () => [
      {
        title: 'Sản phẩm',
        dataIndex: 'item_name',
        ellipsis: true,
        render: (name: string, item) => (
          <Space direction="vertical" size={0}>
            <Text strong>{name}</Text>
            <Text type="secondary">ID {item.item_id}</Text>
          </Space>
        ),
      },
      {
        title: 'Giá gốc',
        dataIndex: 'price_before_discount',
        align: 'right',
        width: 130,
        render: (v: number) => `${(v ?? 0).toLocaleString('vi-VN')} ₫`,
      },
      {
        title: 'Giá Flash Sale',
        dataIndex: 'inflated_price_of_flashsale_item',
        align: 'right',
        width: 140,
        render: (v: number) => <Text strong style={{ color: '#f5222d' }}>{(v ?? 0).toLocaleString('vi-VN')} ₫</Text>,
      },
      {
        title: 'Tồn kho FS',
        dataIndex: 'flashsale_stock',
        align: 'right',
        width: 110,
        render: (v: number) => v ?? 0,
      },
      {
        title: 'Đã bán',
        dataIndex: 'sold_count',
        align: 'right',
        width: 90,
        render: (v: number) => v ?? 0,
      },
      {
        title: 'Trạng thái',
        dataIndex: 'stage',
        width: 140,
        render: (v: string) => {
          const meta = stageLabels[v] ?? { label: v, color: 'default' };
          return <Tag color={meta.color}>{meta.label}</Tag>;
        },
      },
      {
        title: '',
        key: 'action',
        align: 'right',
        width: 56,
        render: (_: unknown, item: ShopeeFlashSaleItem) => (
          <Tooltip title="Xóa khỏi Flash Sale">
            <Button danger icon={<DeleteOutlined />} loading={deletingId === item.item_id} onClick={() => handleDelete(item.item_id)} size="small" type="text" />
          </Tooltip>
        ),
      },
    ],
    [deletingId, handleDelete],
  );

  if (loadingStatus) {
    return <section className="orders-mfe"><Spin /></section>;
  }

  if (!configured || shops.length === 0) {
    return (
      <section className="orders-mfe">
        <Card>
          <div style={{ textAlign: 'center', padding: '32px 0' }}>
            <WarningOutlined style={{ fontSize: 40, color: '#faad14', marginBottom: 16 }} />
            <Title level={4}>{!configured ? 'Shopee chưa được cấu hình' : 'Chưa có shop nào được kết nối'}</Title>
            <Text type="secondary">{!configured ? 'Thêm SHOPEE_PARTNER_ID và SHOPEE_PARTNER_KEY vào .env rồi restart server.' : 'Đăng nhập ít nhất một tài khoản Shopee để sử dụng Flash Sale.'}</Text>
            <br />
            <Button onClick={() => navigateTo(buildShopeeConnectPath())} style={{ marginTop: 16 }} type="primary">
              {!configured ? 'Xem hướng dẫn' : 'Đến trang kết nối'}
            </Button>
          </div>
        </Card>
      </section>
    );
  }

  const shopOptions = shops.map((s) => ({ label: s.shopName ?? `Shop ${s.shopId}`, value: s.shopId }));
  const slotOptions = slots.map((s) => ({ label: formatSlotLabel(s), value: s.timeslot_id }));

  return (
    <section className="orders-mfe">
      <div style={{ marginBottom: 4 }}>
        <Title level={4} style={{ margin: 0 }}>
          <ThunderboltOutlined style={{ marginRight: 8 }} />
          Flash Sale Shopee
        </Title>
        <Text type="secondary">Đăng ký sản phẩm vào chương trình Flash Sale.</Text>
      </div>

      <Row gutter={[12, 12]}>
        <Col lg={6} md={8} sm={12} xs={24}>
          <Card className="stat-card"><Statistic title="Sản phẩm trong slot" value={enrolledTotal} /></Card>
        </Col>
        <Col lg={6} md={8} sm={12} xs={24}>
          <Card className="stat-card"><Statistic title="Shop đã kết nối" value={shops.length} /></Card>
        </Col>
      </Row>

      <Card className="orders-card">
        <div className="orders-toolbar">
          <Space wrap>
            {shops.length > 1 ? (
              <>
                <ShopOutlined />
                <Select onChange={handleShopChange} options={shopOptions} style={{ minWidth: 180 }} value={effectiveShopId} />
              </>
            ) : null}
            <Text strong>Slot:</Text>
            <Select
              loading={loadingSlots}
              onChange={(v) => setSelectedSlotId(v)}
              options={slotOptions}
              placeholder="Chọn slot Flash Sale"
              style={{ minWidth: 300 }}
              value={effectiveSlotId}
            />
          </Space>

          <Space className="orders-actions" wrap>
            <Button icon={<ReloadOutlined spin={loadingItems} />} loading={loadingItems} onClick={itemsQuery.reload}>
              Làm mới
            </Button>
            <Button disabled={!effectiveSlotId} icon={<PlusOutlined />} onClick={openAddModal} type="primary">
              Thêm sản phẩm
            </Button>
          </Space>
        </div>

        {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}

        {!effectiveSlotId && !loadingSlots ? (
          <Empty description="Shopee chưa mở slot Flash Sale nào cho shop này." />
        ) : (
          <div className="orders-list">
            <Table<ShopeeFlashSaleItem>
              columns={enrolledColumns}
              dataSource={enrolledItems}
              loading={loadingItems}
              locale={{ emptyText: <Empty description="Slot này chưa có sản phẩm nào được đăng ký" /> }}
              pagination={false}
              rowKey="item_id"
              scroll={{ x: 840 }}
              size="middle"
              tableLayout="fixed"
            />
          </div>
        )}
      </Card>

      <Modal
        confirmLoading={submitting}
        okText="Đăng ký Flash Sale"
        onCancel={() => setAddModalOpen(false)}
        onOk={() => form.submit()}
        open={addModalOpen}
        title="Thêm sản phẩm vào Flash Sale"
        width={480}
      >
        {loadingShopItems ? (
          <div style={{ textAlign: 'center', padding: 24 }}>
            <Spin />
            <div style={{ marginTop: 8 }}><Text type="secondary">Đang tải sản phẩm từ Shopee...</Text></div>
          </div>
        ) : (
          <Form form={form} layout="vertical" onFinish={handleAddSubmit} style={{ marginTop: 16 }}>
            <Form.Item label="Sản phẩm Shopee" required>
              <Select
                filterOption={(input, option) => String(option?.label ?? '').toLowerCase().includes(input.toLowerCase())}
                onChange={(v) => setSelectedItemId(v)}
                options={shopItems.map((p) => ({ label: p.item_name, value: p.item_id }))}
                placeholder="Chọn sản phẩm"
                showSearch
                style={{ width: '100%' }}
                value={selectedItemId}
              />
            </Form.Item>

            <Form.Item label="Giá Flash Sale (VND)" name="price" rules={[{ required: true, message: 'Nhập giá Flash Sale' }]}>
              <InputNumber<number>
                formatter={(v) => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                min={1000}
                parser={(v) => Number(v?.replace(/,/g, '') ?? 0)}
                style={{ width: '100%' }}
              />
            </Form.Item>

            <Form.Item label="Tồn kho Flash Sale" name="stock" rules={[{ required: true, message: 'Nhập số lượng' }]}>
              <InputNumber<number> min={1} style={{ width: '100%' }} />
            </Form.Item>

            <Form.Item label="Giới hạn mua / khách" name="purchase_limit" initialValue={0}>
              <InputNumber<number> min={0} style={{ width: '100%' }} />
            </Form.Item>
          </Form>
        )}
      </Modal>
    </section>
  );
}
