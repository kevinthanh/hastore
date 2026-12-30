import { useState } from 'react';
import {
  Alert,
  AutoComplete,
  Button,
  Card,
  Col,
  DatePicker,
  Form,
  Input,
  InputNumber,
  App,
  Radio,
  Row,
  Select,
  Space,
  Switch,
  Tooltip,
  Typography,
} from 'antd';
import ArrowLeftOutlined from '@ant-design/icons/es/icons/ArrowLeftOutlined';
import PlusCircleOutlined from '@ant-design/icons/es/icons/PlusCircleOutlined';
import { apiRequest, readRequestError } from './api/client';
import { useApiQuery } from './api/useApiQuery';
import { buildProductDetailPath, buildProductListPath, navigateTo } from './appRoutes';
import {
  ImageGalleryCard,
  moneyInputProps,
  SalePriceField,
  toStockPricePayload,
  toStockPriceValues,
  toVariationPayload,
  defaultStockPriceValues,
  type AuthProps,
  type StockPriceValues,
} from './ProductForms';
import {
  AttributeDefsEditor,
  buildCombos,
  comboKey,
  defsFromVariations,
  editsFromVariations,
  MAX_VARIANTS,
  newAttributeDef,
  VariantsTable,
  type AttributeDef,
  type VariantEdit,
} from './ProductVariantsEditor';
import type { Product, ProductFacets, ProductPayload } from './productTypes';

const { Text, Title } = Typography;

type ProductFormValues = StockPriceValues & {
  name: string;
  description?: string;
  category?: string;
  brand?: string;
  unit?: string;
  weight?: number | null;
  weightUnit?: string;
  tags?: string[];
  /** Danh sách ảnh, ảnh đầu tiên là ảnh chính. */
  images?: string[];
  /** Cho phép bán: bật là đang bán (publish), tắt là bản nháp. */
  sellable?: boolean;
  /** Bật khi sản phẩm có biến thể (màu, size...). */
  hasAttributes?: boolean;
};

type ProductFormPageProps = AuthProps & {
  initialType: 'simple' | 'variable';
  onExit: () => void;
  onSaved: (product: Product) => void;
  /** Có giá trị khi sửa sản phẩm, null khi thêm mới. */
  product: Product | null;
};

const weightUnitOptions = [
  { label: 'g', value: 'g' },
  { label: 'kg', value: 'kg' },
];

export function ProductFormPage({ accessToken, onAuthExpired, initialType, onExit, onSaved, product }: ProductFormPageProps) {
  const [form] = Form.useForm<ProductFormValues>();
  const isEdit = Boolean(product);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSalePolicy, setShowSalePolicy] = useState(Boolean(product?.salePrice));
  const [showDescription, setShowDescription] = useState(Boolean(product?.description));
  // Thuộc tính và bảng phiên bản. Khi sửa sản phẩm có biến thể thì nạp sẵn các biến thể hiện có.
  const [attributeDefs, setAttributeDefs] = useState<AttributeDef[]>(() =>
    product && product.variations.length > 0 ? defsFromVariations(product.variations) : [newAttributeDef('Kích thước')],
  );
  const [variantEdits, setVariantEdits] = useState<Record<string, VariantEdit>>(() => editsFromVariations(product?.variations ?? []));
  // Tổ hợp bị bỏ khỏi bảng. Khi sửa, các tổ hợp chưa từng có biến thể được bỏ sẵn để không tự tạo thêm.
  const [excludedKeys, setExcludedKeys] = useState<string[]>(() => {
    if (!product || product.variations.length === 0) return [];
    const existingKeys = new Set(product.variations.map((variation) => comboKey(variation.attributes)));
    return buildCombos(defsFromVariations(product.variations))
      .map((combo) => combo.key)
      .filter((key) => !existingKeys.has(key));
  });

  const facetsQuery = useApiQuery<ProductFacets>({
    path: '/api/products/facets',
    accessToken,
    onAuthExpired,
    fallbackError: 'Không đọc được danh sách loại và nhãn hiệu',
  });

  const watchedHasAttributes = Form.useWatch('hasAttributes', form) as boolean | undefined;
  const manageStock = Form.useWatch('manageStock', form) as boolean | undefined;
  const watchedName = (Form.useWatch('name', form) as string | undefined) ?? '';
  const baseRegularPrice = Form.useWatch('regularPrice', form) as number | null | undefined;
  const baseWholesalePrice = Form.useWatch('wholesalePrice', form) as number | null | undefined;
  const baseCostPrice = Form.useWatch('costPrice', form) as number | null | undefined;
  const baseWeight = Form.useWatch('weight', form) as number | null | undefined;
  const baseWeightUnit = Form.useWatch('weightUnit', form) as string | undefined;
  const isVariable = Boolean(watchedHasAttributes ?? (product ? product.type === 'variable' : initialType === 'variable'));
  const wasVariable = product?.type === 'variable';

  const initialValues: Partial<ProductFormValues> = product
    ? {
        ...toStockPriceValues(product),
        name: product.name,
        description: product.description ?? undefined,
        category: product.category ?? undefined,
        brand: product.brand ?? undefined,
        unit: product.unit ?? undefined,
        weight: product.weight === null ? null : Number(product.weight),
        weightUnit: product.weightUnit,
        tags: product.tags ?? [],
        images: product.images?.length ? product.images : product.imageUrl ? [product.imageUrl] : [],
        sellable: product.status === 'publish',
        hasAttributes: product.type === 'variable',
      }
    : {
        ...defaultStockPriceValues,
        weightUnit: 'g',
        tags: [],
        images: [],
        sellable: true,
        hasAttributes: initialType === 'variable',
      };

  const combos = isVariable ? buildCombos(attributeDefs).filter((combo) => !excludedKeys.includes(combo.key)) : [];

  function editVariant(key: string, patch: VariantEdit) {
    setVariantEdits((current) => ({ ...current, [key]: { ...current[key], ...patch } }));
  }

  function removeVariant(key: string) {
    setExcludedKeys((current) => [...current, key]);
  }

  /** Kiểm tra thuộc tính và các phiên bản trước khi gửi. Trả về thông báo lỗi hoặc null nếu hợp lệ. */
  function validateVariants(): string | null {
    const names = attributeDefs.map((def) => def.name.trim().toLowerCase()).filter(Boolean);

    if (new Set(names).size !== names.length) return 'Tên thuộc tính không được trùng nhau.';
    if (attributeDefs.some((def) => !def.name.trim() && def.values.length > 0)) return 'Hãy nhập tên cho các thuộc tính đã có giá trị.';
    if (combos.length === 0) return 'Nhập ít nhất một thuộc tính và giá trị để tạo phiên bản.';
    if (combos.length > MAX_VARIANTS) return `Mỗi sản phẩm chỉ được tối đa ${MAX_VARIANTS} phiên bản, hãy bớt giá trị thuộc tính.`;

    const skus = combos.map((combo) => variantEdits[combo.key]?.sku?.trim()).filter((sku): sku is string => Boolean(sku));
    if (new Set(skus).size !== skus.length) return 'Có mã SKU bị trùng giữa các phiên bản.';

    const noPrice = combos.find((combo) => (variantEdits[combo.key]?.regularPrice === undefined ? baseRegularPrice : variantEdits[combo.key]?.regularPrice) == null);
    if (noPrice) return `Phiên bản "${noPrice.attributes.map((attribute) => attribute.option).join(' / ')}" chưa có giá bán lẻ.`;

    return null;
  }

  async function submit() {
    if (saving) return;

    let values: ProductFormValues;

    try {
      values = await form.validateFields();
    } catch {
      setError('Vui lòng kiểm tra lại các trường được đánh dấu đỏ.');
      return;
    }

    if (!accessToken) return;

    if (isVariable) {
      const variantError = validateVariants();

      if (variantError) {
        setError(variantError);
        return;
      }
    }

    const status = values.sellable ? 'publish' : product?.status === 'private' ? 'private' : 'draft';
    const stockPrice = toStockPricePayload({ ...values, status });
    // Sản phẩm có biến thể quản lý giá và tồn kho ở từng biến thể, nên không gửi các trường này ở cấp sản phẩm.
    const productLevel = isVariable
      ? { sku: stockPrice.sku, barcode: stockPrice.barcode, status, imageUrl: stockPrice.imageUrl, manageStock: false }
      : stockPrice;

    const payload: ProductPayload = {
      ...productLevel,
      name: values.name.trim(),
      category: values.category?.trim() || null,
      brand: values.brand?.trim() || null,
      unit: values.unit?.trim() || null,
      weight: values.weight ?? null,
      weightUnit: values.weightUnit,
      tags: values.tags ?? [],
      images: values.images ?? [],
      description: values.description?.trim() || null,
      // Khi sửa chỉ gửi type nếu có đổi giữa sản phẩm đơn giản và có biến thể.
      type: isEdit ? (isVariable === wasVariable ? undefined : isVariable ? 'variable' : 'simple') : isVariable ? 'variable' : 'simple',
      variations: isVariable
        ? combos.map((combo) => {
              const edit = variantEdits[combo.key] ?? {};

              return toVariationPayload({
                ...defaultStockPriceValues,
                id: edit.id,
                status: edit.status ?? 'publish',
                attributes: combo.attributes,
                sku: edit.sku,
                barcode: edit.barcode,
                imageUrl: edit.imageUrl ?? null,
                regularPrice: edit.regularPrice === undefined ? values.regularPrice : edit.regularPrice,
                wholesalePrice: edit.wholesalePrice === undefined ? values.wholesalePrice : edit.wholesalePrice,
                costPrice: edit.costPrice === undefined ? values.costPrice : edit.costPrice,
                weight: edit.weight === undefined ? values.weight : edit.weight,
                weightUnit: edit.weightUnit ?? values.weightUnit ?? 'g',
                stockQuantity: edit.stockQuantity ?? 0,
              });
            })
        : isEdit && wasVariable
          ? []
          : undefined,
    };

    setSaving(true);
    setError(null);

    try {
      const saved = await apiRequest<Product>(isEdit ? `/api/products/${product?.id}` : '/api/products', {
        accessToken,
        onAuthExpired,
        method: isEdit ? 'PATCH' : 'POST',
        body: payload,
        fallbackError: 'Không lưu được sản phẩm',
      });
      onSaved(saved);
    } catch (requestError) {
      setError(readRequestError(requestError, 'Không lưu được sản phẩm'));
    } finally {
      setSaving(false);
    }
  }

  const actionButtons = (
    <Space>
      <Button onClick={onExit}>Thoát</Button>
      <Button loading={saving} onClick={() => void submit()} type="primary">
        Lưu
      </Button>
    </Space>
  );

  return (
    <section className="orders-mfe order-page product-page">
      <div className="order-page-header">
        <Button icon={<ArrowLeftOutlined />} onClick={onExit} type="link">
          {isEdit ? 'Quay lại chi tiết sản phẩm' : 'Quay lại danh sách sản phẩm'}
        </Button>
        {actionButtons}
      </div>

      {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}

      <Form<ProductFormValues> form={form} initialValues={initialValues} layout="vertical" requiredMark="optional">
        <Row gutter={[16, 0]}>
          <Col lg={16} xs={24}>
            <Card className="order-page-card" title="Hình thức quản lý">
              <Radio.Group value="normal">
                <Radio value="normal">Sản phẩm thường</Radio>
                <Tooltip title="Sắp có">
                  <Radio disabled value="batch">
                    Sản phẩm lô - HSD
                  </Radio>
                </Tooltip>
              </Radio.Group>
            </Card>

            <Card className="order-page-card" title="Thông tin chung">
              <Row gutter={12}>
                <Col xs={24}>
                  <Form.Item label="Tên sản phẩm" name="name" rules={[{ required: true, whitespace: true, message: 'Nhập tên sản phẩm' }]}>
                    <Input maxLength={300} placeholder="Nhập tên sản phẩm" />
                  </Form.Item>
                </Col>
                <Col md={12} xs={24}>
                  <Form.Item label="Mã sản phẩm/SKU" name="sku">
                    <Input allowClear maxLength={100} />
                  </Form.Item>
                </Col>
                <Col md={12} xs={24}>
                  <Form.Item label="Khối lượng">
                    <Space.Compact style={{ width: '100%' }}>
                      <Form.Item name="weight" noStyle>
                        <InputNumber min={0} precision={2} style={{ width: '100%' }} />
                      </Form.Item>
                      <Form.Item name="weightUnit" noStyle>
                        <Select options={weightUnitOptions} style={{ width: 80 }} />
                      </Form.Item>
                    </Space.Compact>
                  </Form.Item>
                </Col>
                <Col md={12} xs={24}>
                  <Form.Item label="Mã vạch/Barcode" name="barcode">
                    <Input allowClear maxLength={100} placeholder="Nhập tay hoặc dùng máy quét mã vạch" />
                  </Form.Item>
                </Col>
                <Col md={12} xs={24}>
                  <Form.Item label="Đơn vị tính" name="unit">
                    <Input allowClear maxLength={50} placeholder="Ví dụ: cái, hộp, chai" />
                  </Form.Item>
                </Col>
                <Col xs={24}>
                  {showDescription ? (
                    <Form.Item label="Mô tả sản phẩm" name="description">
                      <Input.TextArea maxLength={5000} rows={4} />
                    </Form.Item>
                  ) : (
                    <Button onClick={() => setShowDescription(true)} style={{ padding: 0 }} type="link">
                      Mô tả sản phẩm
                    </Button>
                  )}
                </Col>
              </Row>
            </Card>

            <Card
                className="order-page-card"
                extra={
                  showSalePolicy ? null : (
                    <Button icon={<PlusCircleOutlined />} onClick={() => setShowSalePolicy(true)} type="link">
                      Thêm chính sách giá
                    </Button>
                  )
                }
                title="Giá sản phẩm"
              >
                {isVariable && !isEdit ? (
                  <div className="product-page-hint">
                    <Text type="secondary">Giá mặc định cho các phiên bản, có thể sửa riêng từng phiên bản trong bảng Phiên bản bên dưới.</Text>
                  </div>
                ) : null}
                <Row gutter={12}>
                  <Col md={12} xs={24}>
                    <Form.Item label="Giá bán lẻ" name="regularPrice" rules={isVariable ? [] : [{ required: true, message: 'Nhập giá bán lẻ' }]}>
                      <InputNumber {...moneyInputProps} />
                    </Form.Item>
                  </Col>
                  <Col md={12} xs={24}>
                    <Form.Item label="Giá bán buôn" name="wholesalePrice">
                      <InputNumber {...moneyInputProps} />
                    </Form.Item>
                  </Col>
                  <Col md={12} xs={24}>
                    <Form.Item label="Giá nhập" name="costPrice">
                      <InputNumber {...moneyInputProps} />
                    </Form.Item>
                  </Col>
                  {showSalePolicy ? (
                    <>
                      <Col md={12} xs={24}>
                        <SalePriceField />
                      </Col>
                      <Col xs={24}>
                        <Form.Item label="Thời gian khuyến mãi" name="saleRange" tooltip="Để trống để áp dụng giá khuyến mãi không giới hạn">
                          <DatePicker.RangePicker allowEmpty={[true, true]} className="full-width-input" format="DD/MM/YYYY HH:mm" showTime />
                        </Form.Item>
                      </Col>
                    </>
                  ) : null}
                </Row>
              </Card>

            <Form.Item name="images" noStyle>
              <ImageGalleryCard accessToken={accessToken} onAuthExpired={onAuthExpired} />
            </Form.Item>

            {isVariable ? null : (
              <Card className="order-page-card">
                <Space align="center">
                  <Title level={5} style={{ margin: 0 }}>
                    {isEdit ? 'Quản lý tồn kho' : 'Khởi tạo kho hàng'}
                  </Title>
                  <Form.Item name="manageStock" noStyle valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Space>
                <div className="product-page-hint">
                  <Text type="secondary">Ghi nhận số lượng tồn kho, hệ thống tự trừ khi bán và cộng lại khi hủy đơn.</Text>
                </div>
                {manageStock ? (
                  <Form.Item label="Số lượng tồn" name="stockQuantity" rules={[{ required: true, message: 'Nhập số lượng tồn' }]} style={{ marginTop: 12, maxWidth: 240 }}>
                    <InputNumber {...moneyInputProps} />
                  </Form.Item>
                ) : null}
              </Card>
            )}

            <Card className="order-page-card">
              <Space align="center">
                <Title level={5} style={{ margin: 0 }}>
                  Thuộc tính
                </Title>
                <Form.Item name="hasAttributes" noStyle valuePropName="checked">
                  <Switch />
                </Form.Item>
              </Space>
              <div className="product-page-hint">
                <Text type="secondary">Thêm mới thuộc tính giúp sản phẩm có nhiều lựa chọn, như kích cỡ hay màu sắc.</Text>
              </div>
              {isVariable ? <AttributeDefsEditor onChange={setAttributeDefs} value={attributeDefs} /> : null}
              {isEdit && wasVariable && !isVariable ? (
                <Alert className="orders-alert" showIcon title="Tắt thuộc tính sẽ xóa toàn bộ biến thể và chuyển sản phẩm về dạng đơn giản, dùng giá và tồn kho nhập ở trên." type="warning" />
              ) : null}
            </Card>

            <Card className="order-page-card">
              <Space align="center">
                <Title level={5} style={{ margin: 0 }}>
                  Thêm đơn vị quy đổi
                </Title>
                <Tooltip title="Sắp có">
                  <Switch disabled />
                </Tooltip>
              </Space>
              <div className="product-page-hint">
                <Text type="secondary">Tạo và quy đổi các đơn vị tính khác nhau.</Text>
              </div>
            </Card>

            {isVariable && combos.length > 0 ? (
              <VariantsTable
                accessToken={accessToken}
                combos={combos}
                defaults={{
                  regularPrice: baseRegularPrice,
                  wholesalePrice: baseWholesalePrice,
                  costPrice: baseCostPrice,
                  weight: baseWeight,
                  weightUnit: baseWeightUnit,
                }}
                edits={variantEdits}
                onAuthExpired={onAuthExpired}
                onEdit={editVariant}
                onRemove={removeVariant}
                productName={watchedName}
              />
            ) : null}
          </Col>

          <Col lg={8} xs={24}>
            <Card className="order-page-card" title="Thông tin bổ sung">
              <Form.Item label="Loại sản phẩm" name="category">
                <AutoComplete
                  allowClear
                  options={(facetsQuery.data?.categories ?? []).map((value) => ({ value }))}
                  placeholder="Chọn hoặc nhập loại mới"
                />
              </Form.Item>
              <Form.Item label="Nhãn hiệu" name="brand">
                <AutoComplete
                  allowClear
                  options={(facetsQuery.data?.brands ?? []).map((value) => ({ value }))}
                  placeholder="Chọn hoặc nhập nhãn hiệu mới"
                />
              </Form.Item>
              <Form.Item label="Tags" name="tags">
                <Select mode="tags" open={false} placeholder="Nhập tag rồi nhấn Enter" tokenSeparators={[',']} />
              </Form.Item>
            </Card>

            <Card className="order-page-card">
              <Text strong>Trạng thái</Text>
              <SwitchRow>
                <Text>Cho phép bán</Text>
                <Form.Item name="sellable" noStyle valuePropName="checked">
                  <Switch />
                </Form.Item>
              </SwitchRow>
            </Card>
          </Col>
        </Row>
      </Form>

      <div className="order-page-footer">{actionButtons}</div>
    </section>
  );
}

/** Trang thêm hoặc sửa sản phẩm theo route. Với sửa, tải sản phẩm (kèm biến thể) trước khi dựng form. */
export function ProductFormRoute({ accessToken, onAuthExpired, productId }: AuthProps & { productId?: string }) {
  const { message } = App.useApp();
  const initialType = new URLSearchParams(window.location.search).get('type') === 'variable' ? 'variable' : 'simple';

  const productQuery = useApiQuery<Product>({
    path: productId ? `/api/products/${productId}` : null,
    accessToken,
    onAuthExpired,
    fallbackError: 'Không đọc được chi tiết sản phẩm',
  });

  if (productId && (!productQuery.data || productQuery.data.id !== productId)) {
    return (
      <section className="orders-mfe">
        <Card className="detail-card detail-card-page" loading={productQuery.loading} title="Sửa sản phẩm">
          {productQuery.error ? <Alert description={productQuery.error} showIcon type="error" /> : null}
        </Card>
      </section>
    );
  }

  return (
    <ProductFormPage
      accessToken={accessToken}
      initialType={initialType}
      key={productId ?? 'new'}
      onAuthExpired={onAuthExpired}
      onExit={() => navigateTo(productId ? buildProductDetailPath(productId) : buildProductListPath())}
      onSaved={(saved) => {
        void message.success(productId ? 'Đã lưu sản phẩm' : `Đã tạo sản phẩm ${saved.name}`);
        navigateTo(buildProductDetailPath(saved.id));
      }}
      product={productQuery.data}
    />
  );
}

/** Hàng có nhãn bên trái và công tắc bên phải. */
function SwitchRow({ children }: { children: React.ReactNode }) {
  return <div className="product-page-switch-row">{children}</div>;
}
