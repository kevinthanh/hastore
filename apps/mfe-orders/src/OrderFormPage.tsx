import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AutoComplete,
  Button,
  Card,
  Col,
  DatePicker,
  Divider,
  Dropdown,
  Flex,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Table,
  Typography,
  type TableColumnsType,
} from 'antd';
import type { RefSelectProps } from 'antd/es/select';
import dayjs, { type Dayjs } from 'dayjs';
import ClockCircleOutlined from '@ant-design/icons/es/icons/ClockCircleOutlined';
import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import DownOutlined from '@ant-design/icons/es/icons/DownOutlined';
import PlusCircleOutlined from '@ant-design/icons/es/icons/PlusCircleOutlined';
import SearchOutlined from '@ant-design/icons/es/icons/SearchOutlined';
import SendOutlined from '@ant-design/icons/es/icons/SendOutlined';
import ShopOutlined from '@ant-design/icons/es/icons/ShopOutlined';
import TruckOutlined from '@ant-design/icons/es/icons/TruckOutlined';
import { apiRequest, readRequestError } from './api/client';
import { useApiQuery } from './api/useApiQuery';
import { formatMoney } from './orderFormatters';
import {
  channelOptions,
  deliveryMethodOptions,
  itemEditableStatuses,
  lockedOrderStatuses,
  paymentMethodOptions,
  statusLabels,
} from './orderMeta';
import type { CustomerSuggestion, Order, OrderItemPayload, OrderPayload } from './orderTypes';
import type { Product, ProductsResponse, ProductVariation } from './productTypes';

const { Text, Title } = Typography;

type OrderFormPageProps = {
  accessToken?: string;
  onAuthExpired?: () => void;
  onExit: () => void;
  onSaved: (order: Order) => void;
  /** Có giá trị khi sửa đơn, null khi tạo đơn mới. */
  order: Order | null;
};

type Line = {
  key: string;
  productId: string | null;
  variationId: string | null;
  name: string;
  variationName: string | null;
  sku: string | null;
  quantity: number;
  unitPrice: number | null;
  /** Tồn kho hiện tại, null khi không theo dõi số lượng hoặc chưa biết. */
  stock: number | null;
};

type SelectableTarget = {
  value: string;
  label: string;
  disabled: boolean;
  product: Product;
  variation: ProductVariation | null;
};

const deliveryIcons: Record<string, React.ReactNode> = {
  carrier: <TruckOutlined />,
  external: <SendOutlined />,
  store_pickup: <ShopOutlined />,
  deliver_later: <ClockCircleOutlined />,
};

const moneyInputProps = {
  min: 0,
  precision: 0,
  style: { width: '100%' },
  formatter: (value: number | string | undefined) => `${value ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
  parser: (value: string | undefined) => Number((value ?? '').replace(/\./g, '')) || 0,
};

let lineSeed = 0;
const nextLineKey = () => `line-${(lineSeed += 1)}`;

function useDebounced<T>(value: T, delayMs = 300) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}

export function OrderFormPage({ accessToken, onAuthExpired, onExit, onSaved, order }: OrderFormPageProps) {
  const isEdit = Boolean(order);
  const itemsEditable = !order || itemEditableStatuses.has(order.status);
  const locked = Boolean(order && lockedOrderStatuses.has(order.status));

  const [customerName, setCustomerName] = useState(order?.customerName ?? '');
  const [customerPhone, setCustomerPhone] = useState(order?.customerPhone ?? '');
  const [customerEmail, setCustomerEmail] = useState(order?.customerEmail ?? '');
  const [shippingAddress, setShippingAddress] = useState(order?.shippingAddress ?? '');
  const [channel, setChannel] = useState(order?.channel ?? 'manual');
  const [expectedDeliveryAt, setExpectedDeliveryAt] = useState<Dayjs | null>(order?.expectedDeliveryAt ? dayjs(order.expectedDeliveryAt) : null);
  const [tags, setTags] = useState<string[]>(order?.tags ?? []);
  const [note, setNote] = useState(order?.customerNote ?? '');
  const [lines, setLines] = useState<Line[]>(() => (order?.items ?? []).map(toLine));
  const [discountMode, setDiscountMode] = useState<'amount' | 'percent'>('amount');
  const [discountValue, setDiscountValue] = useState(order ? Number(order.discount) : 0);
  const [shippingFee, setShippingFee] = useState(order ? Number(order.shippingFee) : 0);
  const [paidAmount, setPaidAmount] = useState(order ? Number(order.paidAmount ?? 0) : 0);
  const [paymentMethod, setPaymentMethod] = useState<string | undefined>(order?.paymentMethod ?? (order ? undefined : 'cod'));
  const [deliveryMethod, setDeliveryMethod] = useState(order?.deliveryMethod ?? 'store_pickup');
  const [productSearch, setProductSearch] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const productSearchRef = useRef<RefSelectProps>(null);
  const customerSearchRef = useRef<RefSelectProps>(null);

  const debouncedProductSearch = useDebounced(productSearch);
  const debouncedCustomerSearch = useDebounced(customerSearch.trim());

  const productParams = new URLSearchParams({ limit: '50', status: 'publish' });
  if (debouncedProductSearch.trim()) productParams.set('search', debouncedProductSearch.trim());

  const productsQuery = useApiQuery<ProductsResponse>({
    path: itemsEditable ? `/api/products?${productParams.toString()}` : null,
    accessToken,
    onAuthExpired,
    fallbackError: 'Không đọc được danh sách sản phẩm',
  });

  const customersQuery = useApiQuery<CustomerSuggestion[]>({
    path: debouncedCustomerSearch.length >= 2 ? `/api/orders/customers?search=${encodeURIComponent(debouncedCustomerSearch)}` : null,
    accessToken,
    onAuthExpired,
    fallbackError: 'Không đọc được gợi ý khách hàng',
  });

  const targets = useMemo(() => buildTargets(productsQuery.data?.items ?? []), [productsQuery.data]);
  const customerOptions = (customersQuery.data ?? []).map((customer, index) => ({
    value: String(index),
    label: [customer.customerName, customer.customerPhone].filter(Boolean).join(' - '),
  }));

  const subtotal = lines.reduce((sum, line) => sum + line.quantity * (line.unitPrice ?? 0), 0);
  const discount = discountMode === 'percent' ? Math.round((subtotal * Math.min(discountValue, 100)) / 100) : discountValue;
  const total = Math.max(subtotal + shippingFee - discount, 0);
  const remaining = Math.max(total - paidAmount, 0);

  // Phím tắt: F1 tạo đơn, F3 tìm sản phẩm, F4 tìm khách hàng. Dùng ref để luôn gọi bản submit mới nhất.
  const submitRef = useRef<(status?: string) => void>(() => undefined);
  useEffect(() => {
    submitRef.current = (status) => void submit(status);
  });
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'F1') {
        event.preventDefault();
        submitRef.current();
      } else if (event.key === 'F3') {
        event.preventDefault();
        productSearchRef.current?.focus();
      } else if (event.key === 'F4') {
        event.preventDefault();
        customerSearchRef.current?.focus();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  function addTarget(value: string | null) {
    const target = targets.find((candidate) => candidate.value === value);
    if (!target) return;

    const { product, variation } = target;
    const source = variation ?? product;

    setLines((current) => {
      const existing = current.find((line) => line.productId === product.id && line.variationId === (variation?.id ?? null));

      if (existing) {
        return current.map((line) => (line === existing ? { ...line, quantity: line.quantity + 1 } : line));
      }

      return [
        ...current,
        {
          key: nextLineKey(),
          productId: product.id,
          variationId: variation?.id ?? null,
          name: product.name,
          variationName: variation ? variation.attributes.map((attribute) => `${attribute.name}: ${attribute.option}`).join(' / ') : null,
          sku: source.sku,
          quantity: 1,
          unitPrice: source.price === null ? null : Number(source.price),
          stock: source.manageStock ? (source.stockQuantity ?? 0) : null,
        },
      ];
    });
    setProductSearch('');
  }

  function addCustomLine() {
    setLines((current) => [
      ...current,
      { key: nextLineKey(), productId: null, variationId: null, name: '', variationName: null, sku: null, quantity: 1, unitPrice: 0, stock: null },
    ]);
  }

  function updateLine(key: string, patch: Partial<Line>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  }

  function selectCustomer(index: string) {
    const customer = (customersQuery.data ?? [])[Number(index)];
    if (!customer) return;

    setCustomerName(customer.customerName);
    setCustomerPhone(customer.customerPhone ?? '');
    setCustomerEmail(customer.customerEmail ?? '');
    setShippingAddress(customer.shippingAddress ?? '');
    setCustomerSearch('');
  }

  async function submit(status?: string) {
    if (saving || locked) return;

    if (!customerName.trim()) {
      setError('Nhập tên khách hàng.');
      return;
    }

    if (itemsEditable && lines.length === 0) {
      setError('Đơn hàng cần ít nhất một sản phẩm.');
      return;
    }

    if (itemsEditable && lines.some((line) => !line.productId && !line.name.trim())) {
      setError('Nhập tên cho các dòng hàng tự nhập.');
      return;
    }

    if (itemsEditable && lines.some((line) => line.unitPrice === null)) {
      setError('Có sản phẩm chưa có giá bán, hãy nhập đơn giá.');
      return;
    }

    if (paidAmount > total) {
      setError('Số tiền khách đã trả không được lớn hơn tổng tiền.');
      return;
    }

    if (!accessToken) return;

    const payload: OrderPayload = {
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim() || null,
      customerEmail: customerEmail.trim() || null,
      shippingAddress: shippingAddress.trim() || null,
      customerNote: note.trim() || null,
      paymentMethod: paymentMethod ?? null,
      shippingFee,
      discount,
      paidAmount,
      channel,
      deliveryMethod,
      expectedDeliveryAt: expectedDeliveryAt?.toISOString() ?? null,
      tags,
      status: isEdit ? undefined : status,
      items: itemsEditable ? lines.map(toItemPayload) : undefined,
    };

    setSaving(true);
    setError(null);

    try {
      const saved = await apiRequest<Order>(isEdit ? `/api/orders/${order?.id}` : '/api/orders', {
        accessToken,
        onAuthExpired,
        method: isEdit ? 'PATCH' : 'POST',
        body: payload,
        fallbackError: isEdit ? 'Không lưu được đơn hàng' : 'Không tạo được đơn hàng',
      });
      onSaved(saved);
    } catch (requestError) {
      setError(readRequestError(requestError, 'Không lưu được đơn hàng'));
    } finally {
      setSaving(false);
    }
  }

  const lineColumns: TableColumnsType<Line> = [
    {
      title: '#',
      key: 'index',
      width: 48,
      render: (_, __, index) => index + 1,
    },
    {
      title: 'Sản phẩm',
      key: 'name',
      render: (_, line) =>
        itemsEditable && !line.productId ? (
          <Input onChange={(event) => updateLine(line.key, { name: event.target.value })} placeholder="Tên dịch vụ hoặc dòng hàng" value={line.name} />
        ) : (
          <Flex vertical gap={0}>
            <Text strong>{line.name}</Text>
            <Text type="secondary">{[line.variationName, line.sku ? `SKU ${line.sku}` : null].filter(Boolean).join(' · ') || 'Không có phân loại'}</Text>
            {line.stock !== null ? (
              <Text type={line.quantity > line.stock ? 'danger' : 'secondary'}>
                {line.quantity > line.stock ? `Vượt tồn kho (còn ${line.stock})` : `Tồn kho: ${line.stock}`}
              </Text>
            ) : null}
          </Flex>
        ),
    },
    {
      title: 'Số lượng',
      key: 'quantity',
      width: 120,
      render: (_, line) =>
        itemsEditable ? (
          <InputNumber min={1} onChange={(value) => updateLine(line.key, { quantity: value ?? 1 })} precision={0} style={{ width: '100%' }} value={line.quantity} />
        ) : (
          line.quantity
        ),
    },
    {
      title: 'Đơn giá',
      key: 'unitPrice',
      align: 'right',
      width: 160,
      render: (_, line) =>
        itemsEditable ? (
          <InputNumber {...moneyInputProps} onChange={(value) => updateLine(line.key, { unitPrice: value })} value={line.unitPrice} />
        ) : (
          formatMoney(line.unitPrice)
        ),
    },
    {
      title: 'Thành tiền',
      key: 'total',
      align: 'right',
      width: 140,
      render: (_, line) => <Text strong>{formatMoney(line.quantity * (line.unitPrice ?? 0))}</Text>,
    },
    ...(itemsEditable
      ? [
          {
            title: '',
            key: 'remove',
            width: 48,
            render: (_: unknown, line: Line) => (
              <Button aria-label="Xóa dòng" danger icon={<DeleteOutlined />} onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))} type="text" />
            ),
          },
        ]
      : []),
  ];

  const actionButtons = (
    <Space>
      <Button onClick={onExit}>Thoát</Button>
      {isEdit ? (
        <Button disabled={locked} loading={saving} onClick={() => void submit()} type="primary">
          Lưu thay đổi (F1)
        </Button>
      ) : (
        <Space.Compact>
          <Button loading={saving} onClick={() => void submit()} type="primary">
            Tạo đơn hàng (F1)
          </Button>
          <Dropdown
            menu={{
              items: [
                { key: 'confirmed', label: 'Tạo và xác nhận đơn' },
                { key: 'shipping', label: 'Tạo và chuyển sang đang giao' },
                { key: 'completed', label: 'Tạo và hoàn thành đơn' },
              ],
              onClick: ({ key }) => void submit(key),
            }}
            placement="topRight"
            trigger={['click']}
          >
            <Button aria-label="Tùy chọn tạo đơn" disabled={saving} icon={<DownOutlined />} type="primary" />
          </Dropdown>
        </Space.Compact>
      )}
    </Space>
  );

  return (
    <section className="orders-mfe order-page">
      <div className="order-page-header">
        <Title level={5} style={{ margin: 0 }}>
          {isEdit ? `Sửa đơn hàng #${order?.number}` : 'Tạo đơn hàng'}
        </Title>
        {actionButtons}
      </div>

      {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}
      {locked ? <Alert className="orders-alert" showIcon title="Đơn hàng đã khóa nên không thể chỉnh sửa." type="warning" /> : null}

      <Row gutter={[16, 16]}>
        <Col lg={16} xs={24}>
          <Card className="order-page-card" title="Thông tin khách hàng">
            <AutoComplete
              onChange={setCustomerSearch}
              onSelect={selectCustomer}
              options={customerOptions}
              ref={customerSearchRef}
              style={{ width: '100%' }}
              value={customerSearch}
            >
              <Input allowClear placeholder="Tìm khách cũ theo tên, SĐT, email... (F4)" prefix={<SearchOutlined />} />
            </AutoComplete>
            <Row className="order-page-fields" gutter={12}>
              <Col md={8} xs={24}>
                <label className="order-field-label">
                  <span className="required-mark">*</span> Tên khách hàng
                </label>
                <Input maxLength={200} onChange={(event) => setCustomerName(event.target.value)} value={customerName} />
              </Col>
              <Col md={8} xs={12}>
                <label className="order-field-label">Số điện thoại</label>
                <Input maxLength={20} onChange={(event) => setCustomerPhone(event.target.value)} value={customerPhone} />
              </Col>
              <Col md={8} xs={12}>
                <label className="order-field-label">Email</label>
                <Input maxLength={200} onChange={(event) => setCustomerEmail(event.target.value)} type="email" value={customerEmail} />
              </Col>
              <Col xs={24}>
                <label className="order-field-label">Địa chỉ giao hàng</label>
                <Input maxLength={500} onChange={(event) => setShippingAddress(event.target.value)} value={shippingAddress} />
              </Col>
            </Row>
          </Card>
        </Col>

        <Col lg={8} xs={24}>
          <Card className="order-page-card" title="Thông tin bổ sung">
            <Flex gap={12} vertical>
              <div>
                <label className="order-field-label">Nguồn</label>
                <Select onChange={setChannel} options={channelOptions} style={{ width: '100%' }} value={channel} />
              </div>
              <div>
                <label className="order-field-label">Hẹn giao</label>
                <DatePicker format="DD/MM/YYYY HH:mm" onChange={setExpectedDeliveryAt} showTime style={{ width: '100%' }} value={expectedDeliveryAt} />
              </div>
              <div>
                <label className="order-field-label">Mã đơn</label>
                <Input disabled value={order?.number ?? 'Tự sinh khi tạo đơn'} />
              </div>
              {order ? (
                <div>
                  <label className="order-field-label">Trạng thái</label>
                  <Input disabled value={statusLabels[order.status] ?? order.status} />
                </div>
              ) : null}
            </Flex>
          </Card>
        </Col>
      </Row>

      <Card className="order-page-card" title="Thông tin sản phẩm">
        {itemsEditable ? (
          <>
            <Select<string | null>
              filterOption={false}
              loading={productsQuery.loading}
              notFoundContent="Không tìm thấy sản phẩm"
              onSearch={setProductSearch}
              onSelect={addTarget}
              options={targets.map((target) => ({ value: target.value, label: target.label, disabled: target.disabled }))}
              placeholder="Tìm theo tên, mã SKU hoặc phân loại... (F3)"
              ref={productSearchRef}
              showSearch
              style={{ width: '100%' }}
              suffixIcon={<SearchOutlined />}
              value={null}
            />
          </>
        ) : (
          <Alert className="orders-alert" showIcon title="Đơn đã chuyển sang giao hàng nên không sửa được sản phẩm." type="info" />
        )}

        <Table<Line>
          className="order-page-lines"
          columns={lineColumns}
          dataSource={lines}
          locale={{ emptyText: <Text type="secondary">Chưa có thông tin sản phẩm</Text> }}
          pagination={false}
          rowKey="key"
          scroll={{ x: 760 }}
          size="middle"
        />

        {itemsEditable ? (
          <Button icon={<PlusCircleOutlined />} onClick={addCustomLine} type="link">
            Thêm dịch vụ khác
          </Button>
        ) : null}

        <Divider />

        <Row gutter={[24, 16]}>
          <Col lg={12} xs={24}>
            <div className="order-page-notes">
              <div>
                <label className="order-field-label">Tags</label>
                <Select mode="tags" onChange={setTags} open={false} placeholder="Nhập tag rồi nhấn Enter" style={{ width: '100%' }} tokenSeparators={[',']} value={tags} />
              </div>
              <div>
                <label className="order-field-label">Ghi chú đơn hàng</label>
                <Input.TextArea maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder="VD: Hàng tặng gói riêng" rows={3} value={note} />
              </div>
            </div>
          </Col>

          <Col lg={12} xs={24}>
            <div className="order-page-totals">
              <TotalRow label={`Tổng tiền (${lines.length} sản phẩm)`} value={formatMoney(subtotal)} />
              <TotalRow
                label="Chiết khấu"
                value={
                  <Space.Compact>
                    <InputNumber {...moneyInputProps} max={discountMode === 'percent' ? 100 : undefined} onChange={(value) => setDiscountValue(value ?? 0)} style={{ width: 130 }} value={discountValue} />
                    <Select
                      onChange={setDiscountMode}
                      options={[
                        { label: '₫', value: 'amount' },
                        { label: '%', value: 'percent' },
                      ]}
                      value={discountMode}
                    />
                  </Space.Compact>
                }
              />
              {discountMode === 'percent' ? <TotalRow label="Giảm" value={`-${formatMoney(discount)}`} /> : null}
              <TotalRow label="Phí giao hàng" value={<InputNumber {...moneyInputProps} onChange={(value) => setShippingFee(value ?? 0)} style={{ width: 170 }} value={shippingFee} />} />
              <TotalRow label="Khách phải trả" strong value={formatMoney(total)} />
              <Divider dashed style={{ margin: '8px 0' }} />
              <TotalRow
                label="Khách đã trả"
                value={
                  <Space.Compact>
                    <Select allowClear onChange={setPaymentMethod} options={paymentMethodOptions} placeholder="Phương thức" style={{ width: 150 }} value={paymentMethod} />
                    <InputNumber {...moneyInputProps} max={total} onChange={(value) => setPaidAmount(value ?? 0)} style={{ width: 130 }} value={paidAmount} />
                  </Space.Compact>
                }
              />
              <TotalRow label="Còn phải trả" strong value={formatMoney(remaining)} />
            </div>
          </Col>
        </Row>
      </Card>

      <Card className="order-page-card" title="Đóng gói và giao hàng">
        <Space wrap>
          {deliveryMethodOptions.map((option) => {
            const selected = deliveryMethod === option.value;

            return (
              <Button aria-pressed={selected} ghost={selected} icon={deliveryIcons[option.value]} key={option.value} onClick={() => setDeliveryMethod(option.value)} type={selected ? 'primary' : 'default'}>
                {option.label}
              </Button>
            );
          })}
        </Space>
      </Card>

      <div className="order-page-footer">{actionButtons}</div>
    </section>
  );
}

function TotalRow({ label, strong = false, value }: { label: string; strong?: boolean; value: React.ReactNode }) {
  return (
    <div className="order-total-row">
      <Text strong={strong}>{label}</Text>
      {typeof value === 'string' ? <Text strong={strong}>{value}</Text> : value}
    </div>
  );
}

function toLine(item: NonNullable<Order['items']>[number]): Line {
  return {
    key: nextLineKey(),
    productId: item.productId,
    variationId: item.variationId,
    name: item.name,
    variationName: item.variationName,
    sku: item.sku,
    quantity: item.quantity,
    unitPrice: Number(item.unitPrice),
    stock: null,
  };
}

function toItemPayload(line: Line): OrderItemPayload {
  return {
    productId: line.productId ?? undefined,
    variationId: line.productId ? (line.variationId ?? undefined) : undefined,
    name: line.productId ? undefined : line.name.trim(),
    quantity: line.quantity,
    unitPrice: line.unitPrice ?? undefined,
  };
}

/** Mỗi sản phẩm đơn giản là một lựa chọn, sản phẩm có biến thể được tách thành từng biến thể. */
function buildTargets(products: Product[]): SelectableTarget[] {
  const targets: SelectableTarget[] = [];

  for (const product of products) {
    if (product.type === 'variable') {
      for (const variation of product.variations) {
        targets.push(toTarget(product, variation));
      }
    } else {
      targets.push(toTarget(product, null));
    }
  }

  return targets;
}

function toTarget(product: Product, variation: ProductVariation | null): SelectableTarget {
  const source = variation ?? product;
  const variationName = variation ? variation.attributes.map((attribute) => attribute.option).join(' / ') : null;
  const outOfStock = source.manageStock && (source.stockQuantity ?? 0) <= 0;
  const stockText = source.manageStock ? ` · tồn ${source.stockQuantity ?? 0}` : '';
  const priceText = source.price === null ? 'chưa có giá' : formatMoney(source.price);

  return {
    value: `${product.id}|${variation?.id ?? ''}`,
    label: `${product.name}${variationName ? ` - ${variationName}` : ''}${source.sku ? ` (${source.sku})` : ''} · ${priceText}${stockText}${outOfStock ? ' · hết hàng' : ''}`,
    disabled: outOfStock || source.price === null,
    product,
    variation,
  };
}
