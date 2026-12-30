import { useState, type ReactNode } from 'react';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Empty,
  Flex,
  Image,
  Modal,
  Popconfirm,
  Row,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
  type TableColumnsType,
} from 'antd';
import ArrowLeftOutlined from '@ant-design/icons/es/icons/ArrowLeftOutlined';
import CopyOutlined from '@ant-design/icons/es/icons/CopyOutlined';
import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import EditOutlined from '@ant-design/icons/es/icons/EditOutlined';
import PlusOutlined from '@ant-design/icons/es/icons/PlusOutlined';
import { resolveAssetUrl } from './api/client';
import { buildProductEditPath, navigateTo } from './appRoutes';
import { formatDate, formatMoney } from './orderFormatters';
import { productStatusColors, productStatusLabels, stockStatusColors, stockStatusLabels } from './productMeta';
import { VariationFormModal } from './ProductForms';
import type { Product, ProductAttribute, ProductVariation } from './productTypes';
import { TryOnButton } from './try-on';
import type { TryOnConfig } from './try-on';

const { Text, Title } = Typography;

type ProductDetailPanelProps = {
  accessToken?: string;
  deleting?: boolean;
  deletingVariationId?: string | null;
  duplicating?: boolean;
  error?: string | null;
  loading: boolean;
  onAuthExpired?: () => void;
  onBack: () => void;
  onDeleteProduct?: (product: Product) => Promise<void>;
  onDeleteVariation?: (product: Product, variation: ProductVariation) => Promise<void>;
  onDuplicate?: (product: Product) => Promise<void>;
  onProductSaved: (product: Product) => void;
  product: Product | null;
  tryOnConfig?: TryOnConfig;
};

type StockRow = {
  key: string;
  label: string;
  stock: number | null;
  cost: string | null;
  committed: number;
  shipping: number;
};

const NOT_AVAILABLE = '---';

const detailStatusLabels: Record<string, string> = {
  ...productStatusLabels,
  publish: 'Đang giao dịch',
};

export function ProductDetailPanel({
  accessToken,
  deleting = false,
  deletingVariationId = null,
  duplicating = false,
  error = null,
  loading,
  onAuthExpired,
  onBack,
  onDeleteProduct,
  onDeleteVariation,
  onDuplicate,
  onProductSaved,
  product,
  tryOnConfig,
}: ProductDetailPanelProps) {
  // undefined = đóng, null = thêm biến thể mới, ProductVariation = sửa biến thể đó.
  const [editingVariation, setEditingVariation] = useState<ProductVariation | null | undefined>(undefined);
  const [descriptionOpen, setDescriptionOpen] = useState(false);

  const header = (
    <div className="order-page-header">
      <Button icon={<ArrowLeftOutlined />} onClick={onBack} type="link">
        Quay lại danh sách sản phẩm
      </Button>
      <Space>
        <Button onClick={onBack}>Thoát</Button>
        {product && onDeleteProduct ? (
          <Popconfirm
            cancelText="Đóng"
            description="Đơn hàng cũ vẫn giữ tên sản phẩm nhưng không còn liên kết tới sản phẩm này."
            okButtonProps={{ danger: true, loading: deleting }}
            okText="Xóa"
            onConfirm={() => onDeleteProduct(product)}
            title="Xóa sản phẩm?"
          >
            <Button danger icon={<DeleteOutlined />} loading={deleting}>
              Xóa
            </Button>
          </Popconfirm>
        ) : null}
        {product ? (
          <Button icon={<EditOutlined />} onClick={() => navigateTo(buildProductEditPath(product.id))} type="primary">
            Sửa sản phẩm
          </Button>
        ) : null}
      </Space>
    </div>
  );

  if (!product) {
    return (
      <section className="orders-mfe order-page product-page">
        {header}
        {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}
        <Card className="order-page-card" loading={loading}>
          <Empty description="Không tìm thấy sản phẩm" />
        </Card>
      </section>
    );
  }

  const currentProduct = product;
  const productImages = product.images?.length ? product.images : product.imageUrl ? [product.imageUrl] : [];
  const isVariable = product.type === 'variable';

  const stockRows: StockRow[] = isVariable
    ? product.variations.map((variation) => ({
        key: variation.id,
        label: `Chi nhánh mặc định · ${formatVariationAttributes(variation.attributes)}`,
        stock: variation.manageStock ? (variation.stockQuantity ?? 0) : null,
        cost: variation.costPrice,
        committed: product.stockActivity?.[variation.id]?.committed ?? 0,
        shipping: product.stockActivity?.[variation.id]?.shipping ?? 0,
      }))
    : [
        {
          key: product.id,
          label: 'Chi nhánh mặc định',
          stock: product.manageStock ? (product.stockQuantity ?? 0) : null,
          cost: product.costPrice,
          committed: product.stockActivity?.[product.id]?.committed ?? 0,
          shipping: product.stockActivity?.[product.id]?.shipping ?? 0,
        },
      ];

  const stockColumns: TableColumnsType<StockRow> = [
    { title: 'Chi nhánh', dataIndex: 'label', width: 280 },
    { title: 'Tồn kho', key: 'stock', align: 'center', render: (_, row) => row.stock ?? NOT_AVAILABLE },
    { title: 'Giá vốn', key: 'cost', align: 'center', render: (_, row) => formatNumber(row.cost) },
    // Tồn kho đã trừ khi tạo đơn nên số có thể bán bằng tồn kho.
    { title: 'Có thể bán', key: 'sellable', align: 'center', render: (_, row) => row.stock ?? NOT_AVAILABLE },
    { title: 'Đang giao dịch', key: 'committed', align: 'center', render: (_, row) => row.committed },
    { title: 'Hàng đang về', key: 'incoming', align: 'center', render: () => NOT_AVAILABLE },
    { title: 'Hàng đang giao', key: 'shipping', align: 'center', render: (_, row) => row.shipping },
    { title: 'Tồn tối thiểu', key: 'min', align: 'center', render: () => NOT_AVAILABLE },
    { title: 'Tồn tối đa', key: 'max', align: 'center', render: () => NOT_AVAILABLE },
    { title: 'Điểm lưu kho', key: 'location', align: 'center', render: () => NOT_AVAILABLE },
  ];

  const variationColumns: TableColumnsType<ProductVariation> = [
    {
      title: 'Phân loại',
      dataIndex: 'attributes',
      width: 280,
      render: (attributes: ProductAttribute[], variation) => (
        <Flex align="center" gap={8}>
          {variation.imageUrl ? <Image height={36} src={resolveAssetUrl(variation.imageUrl)} width={36} /> : null}
          <Text>{formatVariationAttributes(attributes)}</Text>
        </Flex>
      ),
    },
    { title: 'SKU', dataIndex: 'sku', width: 130, render: (value: string | null) => value || NOT_AVAILABLE },
    { title: 'Mã vạch', dataIndex: 'barcode', width: 130, render: (value: string | null) => value || NOT_AVAILABLE },
    {
      title: 'Khối lượng',
      dataIndex: 'weight',
      width: 110,
      render: (value: string | null, variation) => (value ? `${Number(value)}${variation.weightUnit}` : NOT_AVAILABLE),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 120,
      render: (value: string) => <Tag color={productStatusColors[value] ?? 'default'}>{productStatusLabels[value] ?? value}</Tag>,
    },
    {
      title: 'Tồn kho',
      dataIndex: 'stockStatus',
      width: 160,
      render: (value: string, variation) => (
        <Flex vertical gap={0}>
          <Tag color={stockStatusColors[value] ?? 'default'}>{stockStatusLabels[value] ?? value}</Tag>
          <Text type="secondary">{variation.manageStock ? `SL ${variation.stockQuantity ?? 0}` : 'Không theo dõi SL'}</Text>
        </Flex>
      ),
    },
    {
      title: 'Giá bán',
      dataIndex: 'price',
      align: 'right',
      width: 130,
      render: (value: string | null, variation) => <PriceText price={value} regularPrice={variation.regularPrice} />,
    },
    {
      title: '',
      key: 'action',
      align: 'right',
      width: 150,
      render: (_, variation) => (
        <Space>
          <Button icon={<EditOutlined />} onClick={() => setEditingVariation(variation)} size="small">
            Sửa
          </Button>
          {onDeleteVariation ? (
            <Popconfirm
              cancelText="Đóng"
              okButtonProps={{ danger: true }}
              okText="Xóa"
              onConfirm={() => onDeleteVariation(currentProduct, variation)}
              title="Xóa biến thể này?"
            >
              <Button aria-label="Xóa biến thể" danger icon={<DeleteOutlined />} loading={deletingVariationId === variation.id} size="small" type="text" />
            </Popconfirm>
          ) : null}
        </Space>
      ),
    },
  ];

  return (
    <section className="orders-mfe order-page product-page">
      {header}
      {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}

      <Title className="product-detail-title" level={3}>
        {product.name}
      </Title>
      <Space className="product-detail-actions" wrap>
        {onDuplicate ? (
          <Popconfirm
            cancelText="Đóng"
            description="Tạo bản nháp mới với cùng thông tin. SKU, mã vạch được bỏ trống và tồn kho về 0."
            okText="Sao chép"
            onConfirm={() => onDuplicate(currentProduct)}
            title="Sao chép sản phẩm này?"
          >
            <Button icon={<CopyOutlined />} loading={duplicating}>
              Sao chép
            </Button>
          </Popconfirm>
        ) : null}
        {tryOnConfig ? <TryOnButton config={tryOnConfig} productName={product.name} /> : null}
      </Space>

      <Card
        className="order-page-card"
        loading={loading}
        title={
          <Space>
            <span>Thông tin sản phẩm</span>
            <Tag color={product.status === 'publish' ? 'orange' : (productStatusColors[product.status] ?? 'default')}>
              {detailStatusLabels[product.status] ?? product.status}
            </Tag>
          </Space>
        }
      >
        <Row gutter={24}>
          <Col lg={9} xs={24}>
            <InfoRow label="Mã SKU" value={product.sku} />
            <InfoRow label="Mã barcode" value={product.barcode} />
            <InfoRow label="Khối lượng" value={product.weight ? `${Number(product.weight)}${product.weightUnit}` : null} />
            <InfoRow label="Đơn vị tính" value={product.unit} />
            <InfoRow label="Phân loại" value={isVariable ? 'Sản phẩm có biến thể' : 'Sản phẩm thường'} />
            <Button disabled={!product.description} onClick={() => setDescriptionOpen(true)} style={{ padding: 0 }} type="link">
              Xem mô tả
            </Button>
          </Col>
          <Col lg={9} xs={24}>
            <InfoRow label="Loại sản phẩm" value={product.category} />
            <InfoRow label="Nhãn hiệu" value={product.brand} />
            <InfoRow label="Tags" value={product.tags?.length ? product.tags.map((tag) => <Tag key={tag}>{tag}</Tag>) : null} />
            <InfoRow label="Ngày tạo" value={formatDate(product.createdAt)} />
            <InfoRow label="Ngày cập nhật cuối" value={formatDate(product.updatedAt)} />
          </Col>
          <Col lg={6} xs={24}>
            <Flex justify="flex-end">
              {productImages.length > 0 ? (
                <Image.PreviewGroup items={productImages.map((url) => resolveAssetUrl(url) ?? url)}>
                  <Image className="product-detail-image" src={resolveAssetUrl(productImages[0])} style={{ maxHeight: 160, maxWidth: 200, objectFit: 'contain' }} />
                </Image.PreviewGroup>
              ) : (
                <div className="product-image-placeholder">Không có ảnh</div>
              )}
            </Flex>
          </Col>
        </Row>
      </Card>

      <Row gutter={16}>
        <Col lg={16} xs={24}>
          <Card className="order-page-card" title="Giá sản phẩm">
            <Row gutter={24}>
              <Col md={12} xs={24}>
                <InfoRow label="Giá bán lẻ" value={isVariable ? formatPriceRange(product.variations) : formatMoney(product.regularPrice ?? 0)} />
                <InfoRow label="Giá nhập" value={isVariable ? null : formatMoney(product.costPrice ?? 0)} />
              </Col>
              <Col md={12} xs={24}>
                <InfoRow label="Giá bán buôn" value={isVariable ? null : formatMoney(product.wholesalePrice ?? 0)} />
                {!isVariable && product.salePrice ? (
                  <InfoRow
                    label="Giá khuyến mãi"
                    value={`${formatMoney(product.salePrice)}${product.dateOnSaleFrom || product.dateOnSaleTo ? ` (${product.dateOnSaleFrom ? formatDate(product.dateOnSaleFrom) : '...'} - ${product.dateOnSaleTo ? formatDate(product.dateOnSaleTo) : '...'})` : ''}`}
                  />
                ) : null}
              </Col>
            </Row>
            {isVariable ? <Text type="secondary">Giá bán, giá nhập của từng phân loại xem ở phần Biến thể sản phẩm bên dưới.</Text> : null}
          </Card>
        </Col>
        <Col lg={8} xs={24}>
          <Card className="order-page-card" title="Thông tin thêm">
            <Flex gap={12} vertical>
              <Checkbox checked={product.status === 'publish'} disabled>
                Cho phép bán
              </Checkbox>
              <Checkbox checked={product.manageStock || (isVariable && product.variations.some((variation) => variation.manageStock))} disabled>
                Quản lý tồn kho theo số lượng
              </Checkbox>
            </Flex>
          </Card>
        </Col>
      </Row>

      {isVariable ? (
        <Card
          className="order-page-card"
          extra={
            <Button icon={<PlusOutlined />} onClick={() => setEditingVariation(null)} size="small" type="primary">
              Thêm biến thể
            </Button>
          }
          title={`Biến thể sản phẩm (${product.variations.length})`}
        >
          {product.variations.length ? (
            <Table<ProductVariation> columns={variationColumns} dataSource={product.variations} pagination={false} rowKey="id" scroll={{ x: 1000 }} size="small" />
          ) : (
            <Empty description="Chưa có biến thể. Bấm Thêm biến thể để tạo." image={Empty.PRESENTED_IMAGE_SIMPLE} />
          )}
        </Card>
      ) : null}

      <Card className="order-page-card product-stock-card">
        <Tabs
          items={[
            {
              key: 'stock',
              label: 'Tồn kho',
              children: <Table<StockRow> columns={stockColumns} dataSource={stockRows} pagination={false} rowKey="key" scroll={{ x: 1100 }} size="middle" />,
            },
            { key: 'history', label: 'Lịch sử kho', disabled: true },
          ]}
        />
      </Card>

      <Modal footer={null} onCancel={() => setDescriptionOpen(false)} open={descriptionOpen} title="Mô tả sản phẩm">
        <Text className="product-description-text">{product.description}</Text>
      </Modal>

      <VariationFormModal
        accessToken={accessToken}
        onAuthExpired={onAuthExpired}
        onClose={() => setEditingVariation(undefined)}
        onSaved={(saved) => {
          setEditingVariation(undefined);
          onProductSaved(saved);
        }}
        open={editingVariation !== undefined}
        product={product}
        variation={editingVariation ?? null}
      />
    </section>
  );
}

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  const empty = value === null || value === undefined || value === '';

  return (
    <div className="info-row">
      <span className="info-label">{label}</span>
      <span className="info-value">: {empty ? NOT_AVAILABLE : value}</span>
    </div>
  );
}

function PriceText({ price, regularPrice }: { price: string | null; regularPrice: string | null }) {
  const onSale = price !== null && regularPrice !== null && Number(price) < Number(regularPrice);

  return (
    <Flex align="flex-end" vertical gap={0}>
      <Text strong>{price ? formatMoney(price) : 'N/A'}</Text>
      {onSale ? (
        <Text delete type="secondary">
          {formatMoney(regularPrice)}
        </Text>
      ) : null}
    </Flex>
  );
}

function formatNumber(value: string | null) {
  return Number(value ?? 0).toLocaleString('vi-VN');
}

export function formatPriceRange(variations: ProductVariation[]) {
  const prices = variations.map((variation) => variation.price).filter((price): price is string => price !== null).map(Number);

  if (!prices.length) return 'N/A';

  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max ? formatMoney(min) : `${formatMoney(min)} - ${formatMoney(max)}`;
}

export function formatVariationAttributes(attributes: ProductAttribute[] | undefined) {
  if (!attributes?.length) {
    return 'Chưa có phân loại';
  }

  return attributes.map((attribute) => `${attribute.name}: ${attribute.option}`).join(' / ');
}
