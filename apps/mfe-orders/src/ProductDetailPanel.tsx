import { useCallback, useMemo, useState } from 'react';
import {
  Button,
  Card,
  Descriptions,
  Empty,
  Flex,
  Form,
  Image,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  type FormInstance,
  type TableColumnsType,
} from 'antd';
import EditOutlined from '@ant-design/icons/es/icons/EditOutlined';
import LinkOutlined from '@ant-design/icons/es/icons/LinkOutlined';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import { formatDate, formatMoney } from './orderFormatters';
import { productStatusColors, productStatusLabels, productTypeLabels, stockStatusColors, stockStatusLabels } from './productMeta';
import type { Product, ProductAttribute, ProductVariation } from './productTypes';

const { Text, Title } = Typography;

export type ProductEditPayload = {
  sku?: string | null;
  status?: string;
  regularPrice?: string | null;
  salePrice?: string | null;
  manageStock?: boolean;
  stockQuantity?: number | null;
  stockStatus?: string;
};

type ProductEditValues = {
  sku?: string | null;
  status?: string;
  regularPrice?: number | null;
  salePrice?: number | null;
  manageStock?: boolean;
  stockQuantity?: number | null;
  stockStatus?: string;
};

type ProductDetailPanelProps = {
  loading: boolean;
  product: Product | null;
  onSyncVariations?: (product: Product) => Promise<void>;
  onUpdateProduct?: (product: Product, payload: ProductEditPayload) => Promise<void>;
  onUpdateVariation?: (product: Product, variation: ProductVariation, payload: ProductEditPayload) => Promise<void>;
  syncingVariations?: boolean;
  updatingProduct?: boolean;
  updatingVariationId?: number | null;
};

const productStatusOptions = [
  { label: 'Đang bán', value: 'publish' },
  { label: 'Bản nháp', value: 'draft' },
  { label: 'Chờ duyệt', value: 'pending' },
  { label: 'Riêng tư', value: 'private' },
];

const variationStatusOptions = [
  { label: 'Đang bán', value: 'publish' },
  { label: 'Bản nháp', value: 'draft' },
  { label: 'Riêng tư', value: 'private' },
];

const stockStatusOptions = [
  { label: 'Còn hàng', value: 'instock' },
  { label: 'Hết hàng', value: 'outofstock' },
  { label: 'Chờ hàng', value: 'onbackorder' },
];

export function ProductDetailPanel({
  loading,
  onSyncVariations,
  onUpdateProduct,
  onUpdateVariation,
  product,
  syncingVariations = false,
  updatingProduct = false,
  updatingVariationId = null,
}: ProductDetailPanelProps) {
  const [productForm] = Form.useForm<ProductEditValues>();
  const [variationForm] = Form.useForm<ProductEditValues>();
  const [editingProduct, setEditingProduct] = useState(false);
  const [editingVariation, setEditingVariation] = useState<ProductVariation | null>(null);

  const openVariationEditor = useCallback(
    (variation: ProductVariation) => {
      variationForm.setFieldsValue(buildFormValues(variation));
      setEditingVariation(variation);
    },
    [variationForm],
  );

  const variationColumns = useMemo<TableColumnsType<ProductVariation>>(
    () => [
      {
        title: 'Phân loại',
        dataIndex: 'attributes',
        width: 320,
        render: (attributes: ProductAttribute[]) => <Text>{formatVariationAttributes(attributes)}</Text>,
      },
      {
        title: 'SKU',
        dataIndex: 'sku',
        width: 160,
        render: (value: string | null) => value || 'N/A',
      },
      {
        title: 'Trạng thái',
        dataIndex: 'status',
        width: 130,
        render: (value: string | null) => (
          <Tag color={productStatusColors[value ?? ''] ?? 'default'}>{productStatusLabels[value ?? ''] ?? value ?? 'N/A'}</Tag>
        ),
      },
      {
        title: 'Tồn kho',
        dataIndex: 'stockStatus',
        width: 170,
        render: (value: string | null, variation) => (
          <Flex vertical gap={0}>
            <Tag color={stockStatusColors[value ?? ''] ?? 'default'}>{stockStatusLabels[value ?? ''] ?? value ?? 'N/A'}</Tag>
            <Text type="secondary">{variation.manageStock ? `SL ${variation.stockQuantity ?? 0}` : 'Không theo dõi SL'}</Text>
          </Flex>
        ),
      },
      {
        title: 'Giá',
        dataIndex: 'price',
        align: 'right',
        width: 130,
        render: (value: string | null) => <Text strong>{formatProductMoney(value)}</Text>,
      },
      {
        title: 'Cập nhật',
        dataIndex: 'dateModified',
        width: 150,
        render: (value: string | null) => formatDate(value),
      },
      {
        title: '',
        key: 'action',
        align: 'right',
        width: 90,
        render: (_, variation) =>
          onUpdateVariation ? (
            <Button
              icon={<EditOutlined />}
              loading={updatingVariationId === variation.wooVariationId}
              onClick={() => openVariationEditor(variation)}
              size="small"
            >
              Sửa
            </Button>
          ) : null,
      },
    ],
    [onUpdateVariation, openVariationEditor, updatingVariationId],
  );

  if (!product) {
    return (
      <Card className="detail-card detail-card-page" loading={loading} title="Chi tiết sản phẩm">
        <Empty description="Không tìm thấy sản phẩm" />
      </Card>
    );
  }

  const adminUrl = buildWooAdminProductUrl(product);
  const hasVariations = product.type === 'variable' || product.variationCount > 0 || (product.variations?.length ?? 0) > 0;

  function openProductEditor() {
    if (!product) {
      return;
    }

    productForm.setFieldsValue(buildFormValues(product));
    setEditingProduct(true);
  }

  async function submitProduct(values: ProductEditValues) {
    if (!product || !onUpdateProduct) {
      return;
    }

    await onUpdateProduct(product, toProductEditPayload(values));
    setEditingProduct(false);
  }

  async function submitVariation(values: ProductEditValues) {
    if (!product || !editingVariation || !onUpdateVariation) {
      return;
    }

    await onUpdateVariation(product, editingVariation, toProductEditPayload(values));
    setEditingVariation(null);
  }

  return (
    <>
      <Card
        className="detail-card detail-card-page"
        extra={
          <Space wrap>
            {onUpdateProduct ? (
              <Button icon={<EditOutlined />} onClick={openProductEditor} size="small">
                Sửa sản phẩm
              </Button>
            ) : null}
            {hasVariations && onSyncVariations ? (
              <Button icon={<ReloadOutlined spin={syncingVariations} />} loading={syncingVariations} onClick={() => onSyncVariations(product)} size="small">
                Đồng bộ biến thể
              </Button>
            ) : null}
            {product.permalink ? (
              <Button href={product.permalink} size="small" target="_blank" type="link">
                Xem ngoài website
              </Button>
            ) : null}
            {adminUrl ? (
              <Button href={adminUrl} icon={<LinkOutlined />} size="small" target="_blank" type="link">
                Mở WooCommerce
              </Button>
            ) : null}
          </Space>
        }
        loading={loading}
        title={product.name}
      >
        <Flex className="product-detail-layout" gap="large">
          <div className="product-detail-media">
            {product.imageUrl ? (
              <Image className="product-detail-image" preview={false} src={product.imageUrl} />
            ) : (
              <div className="product-image-placeholder">Không có ảnh</div>
            )}
          </div>

          <Flex className="product-detail-content" vertical gap="middle">
            <div className="detail-summary">
              <div>
                <Text type="secondary">Trạng thái</Text>
                <div>
                  <Tag color={productStatusColors[product.status] ?? 'default'}>
                    {productStatusLabels[product.status] ?? product.status}
                  </Tag>
                </div>
              </div>
              <div>
                <Text type="secondary">Giá bán</Text>
                <Title className="detail-total" level={4}>
                  {formatProductMoney(product.price)}
                </Title>
              </div>
              <div>
                <Text type="secondary">Tồn kho</Text>
                <div>
                  <Tag color={stockStatusColors[product.stockStatus ?? ''] ?? 'default'}>
                    {stockStatusLabels[product.stockStatus ?? ''] ?? product.stockStatus ?? 'N/A'}
                  </Tag>
                </div>
              </div>
            </div>

            <Descriptions column={1} size="small">
              <Descriptions.Item label="SKU">{product.sku || 'N/A'}</Descriptions.Item>
              <Descriptions.Item label="Loại sản phẩm">{productTypeLabels[product.type ?? ''] ?? product.type ?? 'N/A'}</Descriptions.Item>
              <Descriptions.Item label="Danh mục">{formatProductCategories(product)}</Descriptions.Item>
              <Descriptions.Item label="Thuộc tính">{formatProductAttributes(product.raw?.attributes)}</Descriptions.Item>
              <Descriptions.Item label="Giá niêm yết">{formatProductMoney(product.regularPrice)}</Descriptions.Item>
              <Descriptions.Item label="Giá khuyến mãi">{formatProductMoney(product.salePrice)}</Descriptions.Item>
              <Descriptions.Item label="Quản lý kho">{product.manageStock ? 'Có' : 'Không'}</Descriptions.Item>
              <Descriptions.Item label="Số lượng tồn">{product.stockQuantity ?? 'Không theo dõi số lượng'}</Descriptions.Item>
              <Descriptions.Item label="Số biến thể">{product.variationCount}</Descriptions.Item>
              <Descriptions.Item label="Slug">{product.slug || 'N/A'}</Descriptions.Item>
              <Descriptions.Item label="Cập nhật">{formatDate(product.dateModified)}</Descriptions.Item>
            </Descriptions>
          </Flex>
        </Flex>

        {hasVariations ? (
          <div className="product-detail-section">
            <Flex align="center" justify="space-between">
              <Title className="detail-title" level={5}>
                Biến thể sản phẩm
              </Title>
              <Text type="secondary">{product.variations?.length ?? 0} biến thể đã đồng bộ</Text>
            </Flex>
            {product.variations?.length ? (
              <Table<ProductVariation>
                columns={variationColumns}
                dataSource={product.variations}
                pagination={false}
                rowKey="id"
                scroll={{ x: 1050 }}
                size="small"
              />
            ) : (
              <Empty description="Chưa có dữ liệu biến thể. Bấm Đồng bộ biến thể để lấy từ WooCommerce." image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </div>
        ) : null}
      </Card>

      <Modal
        confirmLoading={updatingProduct}
        destroyOnHidden
        okText="Lưu"
        onCancel={() => setEditingProduct(false)}
        onOk={() => productForm.submit()}
        open={editingProduct}
        title="Sửa sản phẩm"
      >
        <ProductEditForm form={productForm} onFinish={submitProduct} statusOptions={productStatusOptions} />
      </Modal>

      <Modal
        confirmLoading={Boolean(editingVariation && updatingVariationId === editingVariation.wooVariationId)}
        destroyOnHidden
        okText="Lưu"
        onCancel={() => setEditingVariation(null)}
        onOk={() => variationForm.submit()}
        open={Boolean(editingVariation)}
        title={editingVariation ? `Sửa biến thể ${formatVariationAttributes(editingVariation.attributes)}` : 'Sửa biến thể'}
      >
        <ProductEditForm form={variationForm} onFinish={submitVariation} statusOptions={variationStatusOptions} />
      </Modal>
    </>
  );
}

function ProductEditForm({
  form,
  onFinish,
  statusOptions,
}: {
  form: FormInstance<ProductEditValues>;
  onFinish: (values: ProductEditValues) => void;
  statusOptions: Array<{ label: string; value: string }>;
}) {
  return (
    <Form form={form} layout="vertical" onFinish={onFinish}>
      <Form.Item label="SKU" name="sku">
        <Input allowClear placeholder="Nhập SKU" />
      </Form.Item>
      <Form.Item label="Trạng thái" name="status">
        <Select options={statusOptions} />
      </Form.Item>
      <Form.Item label="Giá niêm yết" name="regularPrice">
        <InputNumber className="full-width-input" min={0} precision={0} />
      </Form.Item>
      <Form.Item label="Giá khuyến mãi" name="salePrice">
        <InputNumber className="full-width-input" min={0} precision={0} />
      </Form.Item>
      <Form.Item label="Quản lý tồn kho theo số lượng" name="manageStock" valuePropName="checked">
        <Switch />
      </Form.Item>
      <Form.Item label="Số lượng tồn" name="stockQuantity">
        <InputNumber className="full-width-input" min={0} precision={0} />
      </Form.Item>
      <Form.Item label="Trạng thái tồn kho" name="stockStatus">
        <Select options={stockStatusOptions} />
      </Form.Item>
    </Form>
  );
}

function buildFormValues(item: Product | ProductVariation): ProductEditValues {
  return {
    sku: item.sku,
    status: item.status ?? undefined,
    regularPrice: toNumberOrNull(item.regularPrice),
    salePrice: toNumberOrNull(item.salePrice),
    manageStock: item.manageStock,
    stockQuantity: item.stockQuantity,
    stockStatus: item.stockStatus ?? undefined,
  };
}

function toProductEditPayload(values: ProductEditValues): ProductEditPayload {
  return {
    sku: normalizeNullableText(values.sku),
    status: values.status,
    regularPrice: toMoneyPayload(values.regularPrice),
    salePrice: toMoneyPayload(values.salePrice),
    manageStock: values.manageStock,
    stockQuantity: values.stockQuantity ?? null,
    stockStatus: values.stockStatus,
  };
}

function toMoneyPayload(value: number | null | undefined) {
  return value === undefined || value === null ? null : String(value);
}

function normalizeNullableText(value: string | null | undefined) {
  if (value === undefined || value === null) {
    return null;
  }

  return value.trim() || null;
}

function toNumberOrNull(value: string | number | null | undefined) {
  if (value === undefined || value === null || value === '') {
    return null;
  }

  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
}

function formatProductMoney(value: string | null | undefined) {
  return value ? formatMoney(value) : 'N/A';
}

function formatProductCategories(product: Product) {
  const categories = product.raw?.categories?.map((category) => category.name).filter(Boolean) ?? [];
  return categories.length > 0 ? categories.join(', ') : 'N/A';
}

function formatProductAttributes(attributes: ProductAttribute[] | undefined) {
  if (!attributes?.length) {
    return 'N/A';
  }

  return attributes
    .map((attribute) => {
      const label = attribute.name || attribute.slug || 'Thuộc tính';
      const options = attribute.options?.length ? attribute.options.join(', ') : attribute.option;
      return options ? `${label}: ${options}` : label;
    })
    .join(' / ');
}

function formatVariationAttributes(attributes: ProductAttribute[] | undefined) {
  if (!attributes?.length) {
    return 'Chưa có phân loại';
  }

  return attributes
    .map((attribute) => {
      const label = attribute.name || attribute.slug || 'Phân loại';
      const option = attribute.option || attribute.options?.join(', ');
      return option ? `${label}: ${option}` : label;
    })
    .join(' / ');
}

function buildWooAdminProductUrl(product: Product) {
  const selfUrl = product.raw?._links?.self?.[0]?.href;

  if (!selfUrl) {
    return null;
  }

  try {
    const url = new URL(selfUrl);
    return `${url.origin}/wp-admin/post.php?post=${product.wooProductId}&action=edit`;
  } catch {
    return null;
  }
}
