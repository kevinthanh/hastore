import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Empty,
  Flex,
  Form,
  Image,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Statistic,
  Switch,
  Table,
  Tag,
  Tooltip,
  Typography,
  type TableColumnsType,
} from 'antd';
import CheckCircleOutlined from '@ant-design/icons/es/icons/CheckCircleOutlined';
import CloseCircleOutlined from '@ant-design/icons/es/icons/CloseCircleOutlined';
import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import PlusOutlined from '@ant-design/icons/es/icons/PlusOutlined';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import ThunderboltOutlined from '@ant-design/icons/es/icons/ThunderboltOutlined';
import { formatDate, formatMoney } from './orderFormatters';
import type { FlashSaleApplyStatus, FlashSaleCampaign, FlashSaleItem, FlashSaleStatus, FlashSalesResponse } from './flashSaleTypes';
import type { Product, ProductsResponse, ProductVariation } from './productTypes';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';
const { Text, Title } = Typography;

type FlashSalesViewProps = {
  accessToken?: string;
  onAuthExpired?: () => void;
};

type CampaignFormValues = {
  name: string;
  startsAt: string;
  endsAt: string;
};

type DraftFlashSaleItem = {
  targetKey: string;
  wooProductId: number;
  wooVariationId: number | null;
  productName: string;
  productImageUrl: string | null;
  variationName: string | null;
  sku: string | null;
  imageUrl: string | null;
  regularPrice: string | null;
  currentPrice: string | null;
  saleableQuantity: number | null;
  flashSalePrice: number | null;
  campaignStockQuantity: number | null;
  purchaseLimit: number | null;
  enabled: boolean;
};

type TargetOption = {
  disabled?: boolean;
  label: string;
  product: Product;
  targetKey: string;
  value: string;
  variation: ProductVariation | null;
};

type DraftFlashSaleItemRow = DraftFlashSaleItem & {
  key: string;
  rowType: 'item';
};

type DraftFlashSaleProductRow = {
  children: DraftFlashSaleItemRow[];
  imageUrl: string | null;
  itemCount: number;
  key: string;
  productName: string;
  rowType: 'product';
  wooProductId: number;
};

type DraftFlashSaleTableRow = DraftFlashSaleProductRow | DraftFlashSaleItemRow;

const statusMeta: Record<FlashSaleStatus, { label: string; color: string }> = {
  draft: { label: 'Nháp', color: 'default' },
  scheduled: { label: 'Đã lên lịch', color: 'blue' },
  active: { label: 'Đang chạy', color: 'green' },
  ended: { label: 'Đã kết thúc', color: 'default' },
  canceled: { label: 'Đã hủy', color: 'red' },
};

const applyStatusMeta: Record<FlashSaleApplyStatus, { label: string; color: string }> = {
  pending: { label: 'Chưa sync', color: 'default' },
  applied: { label: 'Đã sync', color: 'green' },
  failed: { label: 'Lỗi sync', color: 'red' },
  reverted: { label: 'Đã rollback', color: 'blue' },
  rollback_failed: { label: 'Lỗi rollback', color: 'red' },
};

const campaignStatusOptions = [
  { label: 'Tất cả trạng thái', value: '' },
  { label: 'Nháp', value: 'draft' },
  { label: 'Đã lên lịch', value: 'scheduled' },
  { label: 'Đang chạy', value: 'active' },
  { label: 'Đã kết thúc', value: 'ended' },
  { label: 'Đã hủy', value: 'canceled' },
];

type BulkEditValues = {
  discountPercent: number | null;
  campaignStockQuantity: number | null;
  purchaseLimit: number | null;
};

export function FlashSalesView({ accessToken, onAuthExpired }: FlashSalesViewProps) {
  const [campaigns, setCampaigns] = useState<FlashSaleCampaign[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [syncingCampaignId, setSyncingCampaignId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [form] = Form.useForm<CampaignFormValues>();

  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [selectedTargetKey, setSelectedTargetKey] = useState<string | null>(null);
  const [draftItems, setDraftItems] = useState<DraftFlashSaleItem[]>([]);
  const [selectedDraftTargetKeys, setSelectedDraftTargetKeys] = useState<string[]>([]);
  const [bulkEditValues, setBulkEditValues] = useState<BulkEditValues>({
    campaignStockQuantity: null,
    discountPercent: null,
    purchaseLimit: null,
  });
  const productSearchRequestRef = useRef(0);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ page: '1', limit: '50' });
    if (status) params.set('status', status);
    return params.toString();
  }, [status]);

  const targetOptions = useMemo(() => buildTargetOptions(products), [products]);
  const visibleTargetOptions = useMemo(() => filterTargetOptions(targetOptions, productSearch), [targetOptions, productSearch]);
  const draftTableRows = useMemo(() => buildDraftTableRows(draftItems), [draftItems]);
  const draftExpandedRowKeys = useMemo(() => draftTableRows.map((row) => row.key), [draftTableRows]);
  const selectedDraftCount = selectedDraftTargetKeys.length;
  const selectedDraftRowKeys = useMemo(() => buildSelectedDraftRowKeys(draftTableRows, selectedDraftTargetKeys), [draftTableRows, selectedDraftTargetKeys]);

  const campaignColumns = useMemo<TableColumnsType<FlashSaleCampaign>>(
    () => [
      {
        title: 'Chiến dịch',
        dataIndex: 'name',
        width: 320,
        render: (_, campaign) => (
          <Flex className="table-text-stack" vertical gap={0}>
            <Text ellipsis={{ tooltip: campaign.name }} strong>
              {campaign.name}
            </Text>
            <Text type="secondary">{campaign.items.length} sản phẩm</Text>
          </Flex>
        ),
      },
      {
        title: 'Trạng thái',
        dataIndex: 'status',
        width: 140,
        render: (value: FlashSaleStatus) => {
          const meta = statusMeta[value] ?? { label: value, color: 'default' };
          return <Tag color={meta.color}>{meta.label}</Tag>;
        },
      },
      {
        title: 'Thời gian',
        dataIndex: 'startsAt',
        width: 260,
        render: (_, campaign) => (
          <Flex vertical gap={0}>
            <Text>{formatDate(campaign.startsAt)}</Text>
            <Text type="secondary">đến {formatDate(campaign.endsAt)}</Text>
          </Flex>
        ),
      },
      {
        title: 'Đồng bộ',
        key: 'syncSummary',
        width: 180,
        render: (_, campaign) => <SyncSummary campaign={campaign} />,
      },
      {
        title: '',
        key: 'action',
        align: 'right',
        width: 240,
        render: (_, campaign) => (
          <Space onClick={(event) => event.stopPropagation()} wrap>
            {campaign.status === 'draft' ? (
              <Button
                icon={<CheckCircleOutlined />}
                loading={syncingCampaignId === campaign.id}
                onClick={() => publishCampaign(campaign)}
                size="small"
                type="primary"
              >
                Publish
              </Button>
            ) : null}
            {campaign.status === 'scheduled' || campaign.status === 'active' ? (
              <Button
                icon={<ReloadOutlined spin={syncingCampaignId === campaign.id} />}
                loading={syncingCampaignId === campaign.id}
                onClick={() => syncCampaign(campaign)}
                size="small"
              >
                Sync
              </Button>
            ) : null}
            {['draft', 'scheduled', 'active'].includes(campaign.status) ? (
              <Button danger icon={<CloseCircleOutlined />} loading={syncingCampaignId === campaign.id} onClick={() => cancelCampaign(campaign)} size="small">
                Hủy
              </Button>
            ) : null}
          </Space>
        ),
      },
    ],
    [syncingCampaignId],
  );

  const itemColumns = useMemo<TableColumnsType<FlashSaleItem>>(
    () => [
      {
        title: 'Sản phẩm',
        dataIndex: 'productName',
        width: 360,
        render: (_, item) => (
          <Flex align="center" className="table-product-cell" gap={10}>
            {item.imageUrl ? <Image className="detail-product-image" height={44} preview={false} src={item.imageUrl} width={44} /> : <div className="product-thumb-placeholder">SP</div>}
            <Flex className="table-text-stack" vertical gap={0}>
              <Text ellipsis={{ tooltip: item.productName }} strong>{item.productName}</Text>
              <Text ellipsis={{ tooltip: item.variationName || item.sku || 'Sản phẩm chính' }} type="secondary">
                {item.variationName || item.sku || 'Sản phẩm chính'}
              </Text>
            </Flex>
          </Flex>
        ),
      },
      {
        title: 'Giá hiện tại',
        dataIndex: 'regularPrice',
        align: 'right',
        width: 130,
        render: (value: string | null) => (value ? formatMoney(value) : 'N/A'),
      },
      {
        title: 'Giá Flash Sale',
        dataIndex: 'flashSalePrice',
        align: 'right',
        width: 150,
        render: (value: string) => <Text strong type="danger">{formatMoney(value)}</Text>,
      },
      {
        title: 'Tồn kho FS',
        dataIndex: 'campaignStockQuantity',
        align: 'right',
        width: 120,
        render: (value: number | null) => formatOptionalQuantity(value),
      },
      {
        title: 'Giới hạn mua',
        dataIndex: 'purchaseLimit',
        align: 'right',
        width: 120,
        render: (value: number | null) => formatOptionalQuantity(value),
      },
      {
        title: 'Sync',
        dataIndex: 'applyStatus',
        width: 160,
        render: (value: FlashSaleApplyStatus, item) => {
          const meta = applyStatusMeta[value] ?? { label: value, color: 'default' };
          return item.applyMessage ? (
            <Tooltip title={item.applyMessage}>
              <Tag color={meta.color}>{meta.label}</Tag>
            </Tooltip>
          ) : (
            <Tag color={meta.color}>{meta.label}</Tag>
          );
        },
      },
    ],
    [],
  );

  async function loadCampaigns() {
    setLoading(true);
    setError(null);

    if (!accessToken) {
      setCampaigns([]);
      setTotal(0);
      setError('Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.');
      setLoading(false);
      return;
    }

    try {
      const data = await requestJson<FlashSalesResponse>(`${API_BASE_URL}/api/flash-sales?${queryString}`, accessToken, onAuthExpired);
      setCampaigns(data.items);
      setTotal(data.pagination.total);
    } catch (requestError) {
      setError(readRequestError(requestError, 'Không đọc được danh sách Flash Sale'));
    } finally {
      setLoading(false);
    }
  }

  async function loadProducts(search = '') {
    if (!accessToken) return;
    const normalizedSearch = search.trim();
    const requestId = productSearchRequestRef.current + 1;
    productSearchRequestRef.current = requestId;
    setProductSearch(normalizedSearch);
    setLoadingProducts(true);

    try {
      const params = new URLSearchParams({ page: '1', limit: '50' });
      if (normalizedSearch) params.set('search', normalizedSearch);
      const data = await requestJson<ProductsResponse>(`${API_BASE_URL}/api/products?${params}`, accessToken, onAuthExpired);
      if (requestId !== productSearchRequestRef.current) {
        return;
      }
      setProducts(data.items);
    } catch (requestError) {
      if (requestId === productSearchRequestRef.current) {
        setError(readRequestError(requestError, 'Không tải được sản phẩm'));
      }
    } finally {
      if (requestId === productSearchRequestRef.current) {
        setLoadingProducts(false);
      }
    }
  }

  function openCreateModal() {
    form.resetFields();
    setDraftItems([]);
    setSelectedDraftTargetKeys([]);
    setBulkEditValues({
      campaignStockQuantity: null,
      discountPercent: null,
      purchaseLimit: null,
    });
    setProductSearch('');
    setSelectedTargetKey(null);
    setCreateOpen(true);
    void loadProducts();
  }

  function handleSelectTarget(value: string) {
    const targetOption = targetOptions.find((option) => option.value === value);
    setSelectedTargetKey(null);

    if (!targetOption || targetOption.disabled) {
      return;
    }

    addDraftItem(targetOption);
  }

  function addDraftItem(selectedTarget: TargetOption) {
    const product = selectedTarget.product;
    const selectableItems = buildDraftItemsForProduct(product);
    const newItems = selectableItems.filter((item) => !draftItems.some((draftItem) => draftItem.targetKey === item.targetKey));

    if (!newItems.length) {
      setError('Sản phẩm/biến thể đã có trong chiến dịch.');
      return;
    }

    setDraftItems((items) => [...items, ...newItems]);
    setError(null);
  }

  function updateDraftItemPrice(targetKey: string, flashSalePrice: number | null) {
    setDraftItems((items) => items.map((item) => (item.targetKey === targetKey ? { ...item, flashSalePrice } : item)));
  }

  function updateDraftItemDiscountPercent(targetKey: string, discountPercent: number | null) {
    setDraftItems((items) =>
      items.map((item) => {
        if (item.targetKey !== targetKey) {
          return item;
        }

        return {
          ...item,
          flashSalePrice: calculatePriceByDiscount(item.currentPrice, discountPercent),
        };
      }),
    );
  }

  function updateDraftItemCampaignStock(targetKey: string, campaignStockQuantity: number | null) {
    setDraftItems((items) => items.map((item) => (item.targetKey === targetKey ? { ...item, campaignStockQuantity } : item)));
  }

  function updateDraftProductPurchaseLimit(wooProductId: number, purchaseLimit: number | null) {
    setDraftItems((items) => items.map((item) => (item.wooProductId === wooProductId ? { ...item, purchaseLimit } : item)));
  }

  function updateDraftItemEnabled(targetKey: string, enabled: boolean) {
    setDraftItems((items) => items.map((item) => (item.targetKey === targetKey ? { ...item, enabled } : item)));
  }

  function removeDraftProduct(wooProductId: number) {
    setDraftItems((items) => {
      const removedKeys = new Set(items.filter((item) => item.wooProductId === wooProductId).map((item) => item.targetKey));
      setSelectedDraftTargetKeys((keys) => keys.filter((key) => !removedKeys.has(key)));
      return items.filter((item) => item.wooProductId !== wooProductId);
    });
  }

  function removeDraftItem(targetKey: string) {
    setDraftItems((items) => items.filter((item) => item.targetKey !== targetKey));
    setSelectedDraftTargetKeys((keys) => keys.filter((key) => key !== targetKey));
  }

  function updateBulkEditValue<Key extends keyof BulkEditValues>(key: Key, value: BulkEditValues[Key]) {
    setBulkEditValues((values) => ({ ...values, [key]: value }));
  }

  function applyBulkEdit() {
    if (!selectedDraftTargetKeys.length) {
      return;
    }

    const selectedKeys = new Set(selectedDraftTargetKeys);
    setDraftItems((items) =>
      items.map((item) => {
        if (!selectedKeys.has(item.targetKey)) {
          return item;
        }

        const nextItem = { ...item };
        if (bulkEditValues.discountPercent !== null) {
          nextItem.flashSalePrice = calculatePriceByDiscount(item.currentPrice, bulkEditValues.discountPercent);
        }
        if (bulkEditValues.campaignStockQuantity !== null) {
          nextItem.campaignStockQuantity = bulkEditValues.campaignStockQuantity;
        }
        if (bulkEditValues.purchaseLimit !== null) {
          nextItem.purchaseLimit = bulkEditValues.purchaseLimit;
        }

        return nextItem;
      }),
    );
  }

  function bulkSetEnabled(enabled: boolean) {
    if (!selectedDraftTargetKeys.length) {
      return;
    }

    const selectedKeys = new Set(selectedDraftTargetKeys);
    setDraftItems((items) => items.map((item) => (selectedKeys.has(item.targetKey) ? { ...item, enabled } : item)));
  }

  function bulkRemoveSelected() {
    if (!selectedDraftTargetKeys.length) {
      return;
    }

    const selectedKeys = new Set(selectedDraftTargetKeys);
    setDraftItems((items) => items.filter((item) => !selectedKeys.has(item.targetKey)));
    setSelectedDraftTargetKeys([]);
  }

  async function createCampaign(values: CampaignFormValues) {
    if (!draftItems.length) {
      setError('Chiến dịch cần ít nhất một sản phẩm.');
      return;
    }

    const enabledDraftItems = draftItems.filter((item) => item.enabled);
    if (!enabledDraftItems.length) {
      setError('Chiến dịch cần ít nhất một phân loại hàng đang bật.');
      return;
    }

    const missingPriceItem = enabledDraftItems.find((item) => !item.flashSalePrice || item.flashSalePrice <= 0);
    if (missingPriceItem) {
      setError(`Nhập giá Flash Sale cho ${missingPriceItem.productName}.`);
      return;
    }

    const invalidPriceItem = enabledDraftItems.find((item) => {
      const currentPrice = toMoneyNumber(item.currentPrice);
      return currentPrice !== null && item.flashSalePrice !== null && item.flashSalePrice >= currentPrice;
    });
    if (invalidPriceItem) {
      setError(`Giá Flash Sale của ${invalidPriceItem.productName} phải nhỏ hơn giá hiện tại đang bán.`);
      return;
    }

    const missingCampaignStockItem = enabledDraftItems.find((item) => !item.campaignStockQuantity || item.campaignStockQuantity <= 0);
    if (missingCampaignStockItem) {
      setError(`Nhập số lượng tồn kho chạy Flash Sale cho ${missingCampaignStockItem.productName}.`);
      return;
    }

    const overStockItem = enabledDraftItems.find((item) => item.saleableQuantity !== null && item.campaignStockQuantity !== null && item.campaignStockQuantity > item.saleableQuantity);
    if (overStockItem) {
      setError(`Tồn kho Flash Sale của ${overStockItem.productName} không được lớn hơn tồn kho hiện tại.`);
      return;
    }

    const overPurchaseLimitItem = enabledDraftItems.find((item) => item.campaignStockQuantity !== null && item.purchaseLimit !== null && item.purchaseLimit > item.campaignStockQuantity);
    if (overPurchaseLimitItem) {
      setError(`Giới hạn mua của ${overPurchaseLimitItem.productName} không được lớn hơn tồn kho Flash Sale.`);
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await requestJson<FlashSaleCampaign>(`${API_BASE_URL}/api/flash-sales`, accessToken!, onAuthExpired, {
        method: 'POST',
        body: JSON.stringify({
          name: values.name,
          startsAt: new Date(values.startsAt).toISOString(),
          endsAt: new Date(values.endsAt).toISOString(),
          items: enabledDraftItems.map((item) => ({
            wooProductId: item.wooProductId,
            wooVariationId: item.wooVariationId,
            flashSalePrice: String(item.flashSalePrice),
            campaignStockQuantity: item.campaignStockQuantity,
            purchaseLimit: item.purchaseLimit,
          })),
        }),
      });
      setCreateOpen(false);
      setRefreshTick((tick) => tick + 1);
    } catch (requestError) {
      setError(readRequestError(requestError, 'Không tạo được chiến dịch Flash Sale'));
    } finally {
      setSubmitting(false);
    }
  }

  async function publishCampaign(campaign: FlashSaleCampaign) {
    await runCampaignAction(campaign, 'publish');
  }

  async function syncCampaign(campaign: FlashSaleCampaign) {
    await runCampaignAction(campaign, 'sync');
  }

  async function cancelCampaign(campaign: FlashSaleCampaign) {
    await runCampaignAction(campaign, 'cancel');
  }

  async function runCampaignAction(campaign: FlashSaleCampaign, action: 'publish' | 'sync' | 'cancel') {
    setSyncingCampaignId(campaign.id);
    setError(null);

    try {
      await requestJson<FlashSaleCampaign>(`${API_BASE_URL}/api/flash-sales/${campaign.id}/${action}`, accessToken!, onAuthExpired, {
        method: 'POST',
      });
      setRefreshTick((tick) => tick + 1);
    } catch (requestError) {
      setError(readRequestError(requestError, 'Không cập nhật được chiến dịch Flash Sale'));
    } finally {
      setSyncingCampaignId(null);
    }
  }

  useEffect(() => {
    void loadCampaigns();
  }, [queryString, refreshTick, accessToken]);

  return (
    <section className="orders-mfe flash-sales-mfe">
      <div className="flash-sales-header">
        <div>
          <Title className="page-title" level={4}>
            <ThunderboltOutlined className="title-icon" />
            Flash Sale Hastore
          </Title>
          <Text type="secondary">Tạo lịch sale WooCommerce cho sản phẩm trên hastore.vn.</Text>
        </div>
        <Button icon={<PlusOutlined />} onClick={openCreateModal} type="primary">
          Tạo Flash Sale
        </Button>
      </div>

      <Card className="stat-card">
        <Statistic prefix={<ThunderboltOutlined />} title="Tổng chiến dịch" value={total} />
      </Card>

      <Card className="orders-card">
        <div className="orders-toolbar">
          <Space wrap>
            <Select className="orders-status" onChange={setStatus} options={campaignStatusOptions} value={status} />
          </Space>
          <Space className="orders-actions" wrap>
            <Button icon={<ReloadOutlined spin={loading} />} loading={loading} onClick={loadCampaigns}>
              Làm mới
            </Button>
          </Space>
        </div>

        {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}

        <div className="orders-list">
          <Table<FlashSaleCampaign>
            columns={campaignColumns}
            dataSource={campaigns}
            expandable={{
              expandedRowRender: (campaign) => (
                <Table<FlashSaleItem>
                  columns={itemColumns}
                  dataSource={campaign.items}
                  pagination={false}
                  rowKey="id"
                  scroll={{ x: 1060 }}
                  size="small"
                  tableLayout="fixed"
                />
              ),
            }}
            loading={loading}
            locale={{ emptyText: <Empty description="Chưa có chiến dịch Flash Sale" /> }}
            pagination={false}
            rowKey="id"
            scroll={{ x: 1140 }}
            tableLayout="fixed"
          />
        </div>
      </Card>

      <Modal
        confirmLoading={submitting}
        okText="Tạo chiến dịch"
        onCancel={() => setCreateOpen(false)}
        onOk={() => form.submit()}
        open={createOpen}
        title="Tạo Flash Sale"
        width={1080}
      >
        <Form form={form} layout="vertical" onFinish={createCampaign}>
          <Form.Item label="Tên chiến dịch" name="name" rules={[{ required: true, message: 'Nhập tên chiến dịch' }]}>
            <Input placeholder="Ví dụ: Flash Sale cuối tuần" />
          </Form.Item>

          <div className="flash-sale-time-grid">
            <Form.Item label="Bắt đầu" name="startsAt" rules={[{ required: true, message: 'Chọn thời gian bắt đầu' }]}>
              <Input type="datetime-local" />
            </Form.Item>
            <Form.Item label="Kết thúc" name="endsAt" rules={[{ required: true, message: 'Chọn thời gian kết thúc' }]}>
              <Input type="datetime-local" />
            </Form.Item>
          </div>
        </Form>

        <div className="flash-sale-item-picker">
          <Select
            filterOption={false}
            loading={loadingProducts}
            onSearch={loadProducts}
            onChange={handleSelectTarget}
            optionRender={(option) => {
              const targetOption = visibleTargetOptions.find((target) => target.value === String(option.value));
              return targetOption ? <TargetOptionRow option={targetOption} /> : option.label;
            }}
            options={visibleTargetOptions.map((option) => ({
              disabled: option.disabled,
              label: option.label,
              value: option.value,
            }))}
            placeholder="Tìm và chọn sản phẩm/biến thể"
            showSearch
            value={selectedTargetKey}
          />
        </div>

        <div className="flash-sale-bulk-editor">
          <div className="flash-sale-bulk-summary">
            <Text strong>Chỉnh sửa hàng loạt</Text>
            <Text type="secondary">đã chọn {selectedDraftCount} phân loại hàng</Text>
          </div>
          <label className="flash-sale-bulk-field">
            <Text>Khuyến mãi</Text>
            <InputNumber<number>
              className="flash-sale-bulk-percent-input"
              max={99}
              min={0}
              onChange={(nextValue) => updateBulkEditValue('discountPercent', nextValue ?? null)}
              placeholder="0"
              precision={0}
              suffix="%GIẢM"
              value={bulkEditValues.discountPercent}
            />
          </label>
          <label className="flash-sale-bulk-field">
            <Text>SL sản phẩm khuyến mãi</Text>
            <InputNumber<number>
              className="flash-sale-bulk-number-input"
              min={1}
              onChange={(nextValue) => updateBulkEditValue('campaignStockQuantity', nextValue ?? null)}
              placeholder="SL"
              precision={0}
              value={bulkEditValues.campaignStockQuantity}
            />
          </label>
          <label className="flash-sale-bulk-field">
            <Text>Giới hạn đặt hàng</Text>
            <InputNumber<number>
              className="flash-sale-bulk-number-input"
              min={1}
              onChange={(nextValue) => updateBulkEditValue('purchaseLimit', nextValue ?? null)}
              placeholder="Không hạn mức"
              precision={0}
              value={bulkEditValues.purchaseLimit}
            />
          </label>
          <Space className="flash-sale-bulk-actions" wrap>
            <Button disabled={!selectedDraftCount} onClick={applyBulkEdit}>Cập nhật hàng loạt</Button>
            <Button disabled={!selectedDraftCount} onClick={() => bulkSetEnabled(true)}>Bật</Button>
            <Button disabled={!selectedDraftCount} onClick={() => bulkSetEnabled(false)}>Tắt</Button>
            <Button danger disabled={!selectedDraftCount} onClick={bulkRemoveSelected}>Xóa</Button>
          </Space>
        </div>

        <Table<DraftFlashSaleTableRow>
          className="flash-sale-draft-table"
          columns={[
            {
              title: 'Phân loại hàng',
              dataIndex: 'productName',
              width: 280,
              render: (_, row) => {
                if (isDraftProductRow(row)) {
                  return (
                    <Flex align="center" className="flash-sale-product-cell" gap={10}>
                      {row.imageUrl ? <Image className="detail-product-image" height={44} preview={false} src={row.imageUrl} width={44} /> : <div className="product-thumb-placeholder">SP</div>}
                      <Flex className="table-text-stack" vertical gap={0}>
                        <Text ellipsis={{ tooltip: row.productName }} strong>{row.productName}</Text>
                        <Text type="secondary">{row.itemCount} phân loại</Text>
                      </Flex>
                    </Flex>
                  );
                }

                return (
                  <Flex className="flash-sale-variant-cell" vertical gap={0}>
                    <Text ellipsis={{ tooltip: row.variationName || row.sku || 'Sản phẩm chính' }}>
                      {row.variationName || 'Sản phẩm chính'}
                    </Text>
                    {row.sku ? <Text ellipsis type="secondary">SKU {row.sku}</Text> : null}
                  </Flex>
                );
              },
            },
            {
              title: 'Giá gốc',
              dataIndex: 'regularPrice',
              align: 'right',
              width: 110,
              render: (_, row) => (isDraftProductRow(row) ? null : formatOptionalMoney(row.currentPrice)),
            },
            {
              title: 'Giá đã giảm',
              dataIndex: 'flashSalePrice',
              align: 'right',
              width: 150,
              render: (value: number | null, row) => (
                isDraftProductRow(row) ? null : (
                  <InputNumber<number>
                    className="flash-sale-price-input"
                    formatter={(inputValue) => `${inputValue ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                    min={1000}
                    onChange={(nextValue) => updateDraftItemPrice(row.targetKey, nextValue ?? null)}
                    parser={(inputValue) => Number(inputValue?.replace(/,/g, '') ?? 0)}
                    placeholder="Giá giảm"
                    precision={0}
                    prefix="đ"
                    value={value}
                  />
                )
              ),
            },
            {
              title: 'Khuyến mãi',
              key: 'discountPercent',
              align: 'right',
              width: 145,
              render: (_, row) => {
                if (isDraftProductRow(row)) return null;
                const discount = calculateDiscount(row.currentPrice, row.flashSalePrice);

                return (
                  <Flex align="center" className="flash-sale-percent-cell" gap={6}>
                    <Text type="secondary">Hoặc</Text>
                    <InputNumber<number>
                      className="flash-sale-percent-input"
                      max={99}
                      min={0}
                      onChange={(nextValue) => updateDraftItemDiscountPercent(row.targetKey, nextValue ?? null)}
                      placeholder="0"
                      precision={0}
                      suffix="%"
                      value={discount ? Math.round(discount.percent) : 0}
                    />
                  </Flex>
                );
              },
            },
            {
              title: 'SL sản phẩm khuyến mãi',
              dataIndex: 'campaignStockQuantity',
              align: 'right',
              width: 150,
              render: (value: number | null, row) => (
                isDraftProductRow(row) ? null : (
                  <InputNumber<number>
                    className="flash-sale-stock-input"
                    formatter={(inputValue) => `${inputValue ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                    max={row.saleableQuantity ?? undefined}
                    min={1}
                    onChange={(nextValue) => updateDraftItemCampaignStock(row.targetKey, nextValue ?? null)}
                    parser={(inputValue) => Number(inputValue?.replace(/,/g, '') ?? 0)}
                    placeholder="SL"
                    precision={0}
                    value={value}
                  />
                )
              ),
            },
            {
              title: 'Kho hàng',
              dataIndex: 'saleableQuantity',
              align: 'right',
              width: 92,
              render: (_, row) => (isDraftProductRow(row) ? null : formatQuantity(row.saleableQuantity)),
            },
            {
              title: 'Giới hạn đặt hàng',
              dataIndex: 'purchaseLimit',
              align: 'right',
              width: 145,
              render: (_, row) => {
                if (!isDraftProductRow(row)) {
                  return null;
                }

                const purchaseLimit = getCommonPurchaseLimit(row.children);
                return (
                  <InputNumber<number>
                    className="flash-sale-limit-input"
                    min={1}
                    onChange={(nextValue) => updateDraftProductPurchaseLimit(row.wooProductId, nextValue ?? null)}
                    placeholder="Không hạn mức"
                    precision={0}
                    value={purchaseLimit}
                  />
                );
              },
            },
            {
              title: 'Bật / Tắt',
              dataIndex: 'enabled',
              align: 'center',
              width: 95,
              render: (_, row) => (isDraftProductRow(row) ? null : <Switch checked={row.enabled} onChange={(checked) => updateDraftItemEnabled(row.targetKey, checked)} />),
            },
            {
              title: 'Hành động',
              key: 'remove',
              align: 'center',
              width: 90,
              render: (_, row) => (
                <Button
                  icon={<DeleteOutlined />}
                  onClick={() => (isDraftProductRow(row) ? removeDraftProduct(row.wooProductId) : removeDraftItem(row.targetKey))}
                  type="text"
                />
              ),
            },
          ]}
          dataSource={draftTableRows}
          expandable={{
            expandedRowKeys: draftExpandedRowKeys,
            expandIcon: () => null,
            indentSize: 0,
          }}
          locale={{ emptyText: <Empty description="Chưa chọn sản phẩm" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
          pagination={false}
          rowSelection={{
            checkStrictly: false,
            onChange: (_selectedRowKeys, selectedRows) => setSelectedDraftTargetKeys(normalizeSelectedDraftTargetKeys(selectedRows)),
            selectedRowKeys: selectedDraftRowKeys,
          }}
          rowClassName={(row) => (isDraftProductRow(row) ? 'flash-sale-product-row' : 'flash-sale-variant-row')}
          rowKey="key"
          scroll={{ x: 1260 }}
          size="small"
          tableLayout="fixed"
        />
      </Modal>
    </section>
  );
}

function TargetOptionRow({ option }: { option: TargetOption }) {
  const source = getTargetSource(option);
  const imageUrl = getTargetImageUrl(option);

  return (
    <div className="flash-sale-target-option">
      {imageUrl ? <img alt="" className="flash-sale-target-thumb" src={imageUrl} /> : <div className="flash-sale-target-thumb-placeholder">SP</div>}
      <div className="flash-sale-target-info">
        <Text ellipsis strong>{option.product.name}</Text>
        <Text ellipsis type="secondary">{formatTargetSubtitle(option)}</Text>
        <Text type="secondary">Tồn kho {formatQuantity(getSaleableQuantity(source))}</Text>
      </div>
      <div className="flash-sale-target-price">
        <Text strong>{formatOptionalMoney(source.price)}</Text>
      </div>
    </div>
  );
}

function SyncSummary({ campaign }: { campaign: FlashSaleCampaign }) {
  const applied = campaign.items.filter((item) => item.applyStatus === 'applied').length;
  const failed = campaign.items.filter((item) => item.applyStatus === 'failed' || item.applyStatus === 'rollback_failed').length;

  return (
    <Flex vertical gap={0}>
      <Text>{applied}/{campaign.items.length} đã sync</Text>
      {failed > 0 ? <Text type="danger">{failed} lỗi</Text> : <Text type="secondary">Không có lỗi</Text>}
    </Flex>
  );
}

function buildDraftItemsForProduct(product: Product): DraftFlashSaleItem[] {
  const variations = product.variations ?? [];
  const sources = variations.length > 0
    ? variations.map((variation) => ({ source: variation, variation }))
    : [{ source: product, variation: null }];

  return sources.map(({ source, variation }) => {
    const saleableQuantity = getSaleableQuantity(source);

    return {
      targetKey: variation ? `variation:${product.wooProductId}:${variation.wooVariationId}` : `product:${product.wooProductId}`,
      wooProductId: product.wooProductId,
      wooVariationId: variation?.wooVariationId ?? null,
      productName: product.name,
      productImageUrl: product.imageUrl,
      variationName: variation ? formatVariationAttributes(variation) : null,
      sku: source.sku,
      imageUrl: variation?.imageUrl ?? product.imageUrl,
      regularPrice: source.price,
      currentPrice: source.price,
      saleableQuantity,
      flashSalePrice: null,
      campaignStockQuantity: saleableQuantity,
      purchaseLimit: null,
      enabled: true,
    };
  });
}

function buildDraftTableRows(items: DraftFlashSaleItem[]): DraftFlashSaleProductRow[] {
  const productRows = new Map<number, DraftFlashSaleProductRow>();

  for (const item of items) {
    const productKey = `draft-product:${item.wooProductId}`;
    const itemRow: DraftFlashSaleItemRow = {
      ...item,
      key: item.targetKey,
      rowType: 'item',
    };

    const existingProductRow = productRows.get(item.wooProductId);
    if (existingProductRow) {
      existingProductRow.children.push(itemRow);
      existingProductRow.itemCount = existingProductRow.children.length;
      continue;
    }

    productRows.set(item.wooProductId, {
      children: [itemRow],
      imageUrl: item.productImageUrl,
      itemCount: 1,
      key: productKey,
      productName: item.productName,
      rowType: 'product',
      wooProductId: item.wooProductId,
    });
  }

  return Array.from(productRows.values());
}

function isDraftProductRow(row: DraftFlashSaleTableRow): row is DraftFlashSaleProductRow {
  return row.rowType === 'product';
}

function buildSelectedDraftRowKeys(rows: DraftFlashSaleProductRow[], selectedTargetKeys: string[]) {
  const selectedTargets = new Set(selectedTargetKeys);
  const rowKeys: string[] = [];

  for (const row of rows) {
    const childKeys = row.children.map((child) => child.targetKey);
    if (childKeys.length > 0 && childKeys.every((key) => selectedTargets.has(key))) {
      rowKeys.push(row.key);
    }

    for (const child of row.children) {
      if (selectedTargets.has(child.targetKey)) {
        rowKeys.push(child.key);
      }
    }
  }

  return rowKeys;
}

function normalizeSelectedDraftTargetKeys(rows: DraftFlashSaleTableRow[]) {
  const targetKeys = new Set<string>();

  for (const row of rows) {
    if (isDraftProductRow(row)) {
      row.children.forEach((child) => targetKeys.add(child.targetKey));
      continue;
    }

    targetKeys.add(row.targetKey);
  }

  return Array.from(targetKeys);
}

function getCommonPurchaseLimit(rows: DraftFlashSaleItemRow[]) {
  if (!rows.length) {
    return null;
  }

  const firstValue = rows[0].purchaseLimit;
  return rows.every((row) => row.purchaseLimit === firstValue) ? firstValue : null;
}

function buildTargetOptions(products: Product[]): TargetOption[] {
  return products.map<TargetOption>((product) => {
    const variationCount = product.variations?.length ?? 0;
    const disabled = product.type === 'variable' && variationCount === 0;
    const suffix = variationCount > 0 ? ` / ${variationCount} phân loại` : product.sku ? ` / SKU ${product.sku}` : '';

    return {
      disabled,
      label: `${product.name}${disabled ? ' / cần đồng bộ biến thể trước' : suffix}`,
      product,
      targetKey: `product:${product.wooProductId}`,
      value: `product:${product.wooProductId}`,
      variation: null,
    };
  });
}

function filterTargetOptions(options: TargetOption[], search: string) {
  const tokens = normalizeClientSearchText(search).split(' ').filter(Boolean);

  if (!tokens.length) {
    return options;
  }

  return options.filter((option) => {
    const searchText = buildTargetSearchText(option);
    return tokens.every((token) => searchText.includes(token));
  });
}

function buildTargetSearchText(option: TargetOption) {
  const chunks = [
    option.product.name,
    option.product.sku,
    option.product.slug,
    option.product.variations?.map((variation) => [
      variation.sku,
      formatVariationAttributes(variation),
    ].filter(Boolean).join(' ')).join(' '),
  ].filter((value): value is string => Boolean(value));

  return normalizeClientSearchText(chunks.join(' '));
}

function getTargetSource(option: TargetOption) {
  return option.variation ?? option.product;
}

function getTargetImageUrl(option: TargetOption) {
  return option.variation?.imageUrl ?? option.product.imageUrl;
}

function getSaleableQuantity(source: Product | ProductVariation) {
  if (source.availableToSellQuantity !== undefined) {
    return source.availableToSellQuantity;
  }

  return source.stockQuantity;
}

function formatQuantity(value: number | null | undefined) {
  return value === null || value === undefined ? 'Không giới hạn' : value.toLocaleString('vi-VN');
}

function formatOptionalQuantity(value: number | null | undefined) {
  return value === null || value === undefined ? 'N/A' : value.toLocaleString('vi-VN');
}

function formatTargetSubtitle(option: TargetOption) {
  const variationCount = option.product.variations?.length ?? 0;
  if (variationCount > 0) {
    return `${variationCount} phân loại hàng`;
  }

  if (option.product.type === 'variable') {
    return 'Cần đồng bộ biến thể trước';
  }

  const source = getTargetSource(option);
  const chunks = [
    'Sản phẩm chính',
    source.sku ? `SKU ${source.sku}` : null,
  ].filter((value): value is string => Boolean(value));

  return chunks.join(' / ');
}

function formatOptionalMoney(value: string | number | null | undefined) {
  return value === null || value === undefined || value === '' ? 'N/A' : formatMoney(String(value));
}

function calculateDiscount(comparePrice: string | number | null | undefined, flashSalePrice: string | number | null | undefined) {
  const compare = toMoneyNumber(comparePrice);
  const flashSale = toMoneyNumber(flashSalePrice);

  if (!compare || !flashSale || flashSale >= compare) {
    return null;
  }

  const amount = compare - flashSale;
  return {
    amount,
    percent: (amount / compare) * 100,
  };
}

function calculatePriceByDiscount(comparePrice: string | number | null | undefined, discountPercent: number | null | undefined) {
  const compare = toMoneyNumber(comparePrice);

  if (!compare || !discountPercent || discountPercent <= 0) {
    return null;
  }

  const normalizedPercent = Math.min(discountPercent, 99);
  return Math.max(Math.round(compare * (100 - normalizedPercent) / 100), 1);
}

function toMoneyNumber(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const numericValue = Number(String(value).replace(/,/g, ''));
  return Number.isFinite(numericValue) && numericValue > 0 ? numericValue : null;
}

function normalizeClientSearchText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function formatVariationAttributes(variation: ProductVariation) {
  if (!variation.attributes?.length) {
    return 'Biến thể';
  }

  return variation.attributes
    .map((attribute) => {
      const label = attribute.name || attribute.slug || 'Phân loại';
      const option = attribute.option || attribute.options?.join(', ');
      return option ? `${label}: ${option}` : label;
    })
    .join(' / ');
}

async function requestJson<T>(
  url: string,
  accessToken: string,
  onAuthExpired?: () => void,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...init.headers,
    },
  });

  if (response.status === 401) {
    onAuthExpired?.();
    throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
  }

  if (!response.ok) {
    throw new Error(await readResponseError(response, `Request failed (${response.status})`));
  }

  return response.json() as Promise<T>;
}

async function readResponseError(response: Response, fallback: string) {
  try {
    const data = (await response.json()) as { message?: unknown };
    return typeof data.message === 'string' && data.message.trim() ? data.message.trim() : fallback;
  } catch {
    return fallback;
  }
}

function readRequestError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}
