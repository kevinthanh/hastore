import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Flex,
  Image,
  Input,
  Row,
  Select,
  Space,
  Spin,
  Statistic,
  Table,
  Tag,
  Typography,
  type TableColumnsType,
} from 'antd';
import ArrowLeftOutlined from '@ant-design/icons/es/icons/ArrowLeftOutlined';
import FilterOutlined from '@ant-design/icons/es/icons/FilterOutlined';
import ReloadOutlined from '@ant-design/icons/es/icons/ReloadOutlined';
import RightOutlined from '@ant-design/icons/es/icons/RightOutlined';
import SearchOutlined from '@ant-design/icons/es/icons/SearchOutlined';
import ShopOutlined from '@ant-design/icons/es/icons/ShopOutlined';
import { ProductDetailPanel, type ProductEditPayload } from './ProductDetailPanel';
import { formatDate, formatMoney } from './orderFormatters';
import { productStatusColors, productStatusLabels } from './productMeta';
import type { Product, ProductsResponse, ProductVariation } from './productTypes';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';
const { Text } = Typography;

type ProductsViewProps = {
  accessToken?: string;
  onAuthExpired?: () => void;
  onBackToProducts: () => void;
  onOpenProductDetail: (product: Product) => void;
  productId?: number;
};

type SyncVariationsResponse = {
  savedCount: number;
  product: Product | null;
};

const DEFAULT_IN_STOCK_QUANTITY = 1;

const statusOptions = [
  { label: 'Tất cả trạng thái', value: '' },
  { label: 'Đang bán', value: 'publish' },
  { label: 'Bản nháp', value: 'draft' },
  { label: 'Chờ duyệt', value: 'pending' },
];

const stockStatusOptions = [
  { label: 'Tất cả tồn kho', value: '' },
  { label: 'Còn hàng', value: 'instock' },
  { label: 'Hết hàng', value: 'outofstock' },
  { label: 'Chờ hàng', value: 'onbackorder' },
];

export function ProductsView({
  accessToken,
  onAuthExpired,
  onBackToProducts,
  onOpenProductDetail,
  productId,
}: ProductsViewProps) {
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedProductDetail, setSelectedProductDetail] = useState<Product | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [stockStatus, setStockStatus] = useState('');
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncingVariationProductId, setSyncingVariationProductId] = useState<number | null>(null);
  const [updatingProductId, setUpdatingProductId] = useState<number | null>(null);
  const [updatingVariationId, setUpdatingVariationId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(pageSize) });
    if (search.trim()) params.set('search', search.trim());
    if (status) params.set('status', status);
    if (stockStatus) params.set('stockStatus', stockStatus);
    return params.toString();
  }, [search, status, stockStatus, page, pageSize]);

  const columns = useMemo<TableColumnsType<Product>>(
    () => [
      {
        title: 'Sản phẩm',
        dataIndex: 'name',
        ellipsis: true,
        width: 420,
        render: (_, product) => (
          <Flex align="center" className="table-product-cell" gap={10}>
            {product.imageUrl ? (
              <Image className="detail-product-image" height={44} preview={false} src={product.imageUrl} width={44} />
            ) : (
              <div className="product-thumb-placeholder">SP</div>
            )}
            <Flex className="table-text-stack" vertical gap={0}>
              <Text ellipsis={{ tooltip: product.name }} strong>
                {product.name}
              </Text>
              <Text ellipsis={{ tooltip: product.sku ? `SKU ${product.sku}` : 'Chưa có SKU' }} type="secondary">
                {product.sku ? `SKU ${product.sku}` : 'Chưa có SKU'}
              </Text>
            </Flex>
          </Flex>
        ),
      },
      {
        title: 'Trạng thái',
        dataIndex: 'status',
        ellipsis: true,
        width: 130,
        render: (value: string) => (
          <Tag color={productStatusColors[value] ?? 'default'}>{productStatusLabels[value] ?? value}</Tag>
        ),
      },
      {
        title: 'Tồn kho',
        dataIndex: 'stockStatus',
        ellipsis: true,
        width: 220,
        render: (_value: string | null, product) => <ProductStockLabel product={product} />,
      },
      {
        title: 'Có thể bán',
        dataIndex: 'availableToSellQuantity',
        ellipsis: true,
        width: 140,
        render: (_value: number | null | undefined, product) => <ProductSaleableStockLabel product={product} />,
      },
      {
        title: 'Giá',
        dataIndex: 'price',
        align: 'right',
        ellipsis: true,
        width: 130,
        render: (value: string | null) => <Text strong>{value ? formatMoney(value) : 'N/A'}</Text>,
      },
      {
        title: 'Cập nhật',
        dataIndex: 'dateModified',
        ellipsis: true,
        width: 150,
        render: (value: string | null) => formatDate(value),
      },
      {
        title: '',
        key: 'action',
        align: 'right',
        width: 48,
        render: () => <RightOutlined />,
      },
    ],
    [],
  );

  async function loadProducts() {
    setLoading(true);
    setError(null);

    if (!accessToken) {
      setProducts([]);
      setTotal(0);
      setError('Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.');
      setLoading(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/products?${queryString}`, {
        headers: getAuthHeaders(accessToken),
      });

      if (response.status === 401) {
        onAuthExpired?.();
        throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
      }

      if (!response.ok) {
        throw new Error(`Không đọc được danh sách sản phẩm (${response.status})`);
      }

      const data = (await response.json()) as ProductsResponse;
      setProducts(data.items);
      setTotal(data.pagination.total);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không đọc được dữ liệu sản phẩm');
    } finally {
      setLoading(false);
    }
  }

  async function syncProducts() {
    setSyncing(true);
    setError(null);

    if (!accessToken) {
      setError('Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.');
      setSyncing(false);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/products/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(accessToken),
        },
        body: JSON.stringify({ perPage: 50 }),
      });

      if (response.status === 401) {
        onAuthExpired?.();
        throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
      }

      if (!response.ok) {
        throw new Error(`Đồng bộ sản phẩm thất bại (${response.status})`);
      }

      setRefreshTick((tick) => tick + 1);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không đồng bộ được sản phẩm WooCommerce');
    } finally {
      setSyncing(false);
    }
  }

  async function syncProductVariations(product: Product) {
    setSyncingVariationProductId(product.wooProductId);
    setError(null);

    if (!accessToken) {
      setError('Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.');
      setSyncingVariationProductId(null);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/products/${product.wooProductId}/variations/sync`, {
        method: 'POST',
        headers: getAuthHeaders(accessToken),
      });

      if (response.status === 401) {
        onAuthExpired?.();
        throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
      }

      if (!response.ok) {
        throw new Error(await readErrorMessage(response, `Không đồng bộ được biến thể (${response.status})`));
      }

      const data = (await response.json()) as SyncVariationsResponse;
      replaceProduct(data.product);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không đồng bộ được biến thể sản phẩm');
    } finally {
      setSyncingVariationProductId(null);
    }
  }

  async function updateProduct(product: Product, payload: ProductEditPayload) {
    setUpdatingProductId(product.wooProductId);
    setError(null);

    if (!accessToken) {
      setError('Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.');
      setUpdatingProductId(null);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/products/${product.wooProductId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(accessToken),
        },
        body: JSON.stringify(payload),
      });

      if (response.status === 401) {
        onAuthExpired?.();
        throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
      }

      if (!response.ok) {
        throw new Error(await readErrorMessage(response, `Không cập nhật được sản phẩm (${response.status})`));
      }

      replaceProduct((await response.json()) as Product);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không cập nhật được sản phẩm');
      throw requestError;
    } finally {
      setUpdatingProductId(null);
    }
  }

  async function updateVariation(product: Product, variation: ProductVariation, payload: ProductEditPayload) {
    setUpdatingVariationId(variation.wooVariationId);
    setError(null);

    if (!accessToken) {
      setError('Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.');
      setUpdatingVariationId(null);
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/api/products/${product.wooProductId}/variations/${variation.wooVariationId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(accessToken),
        },
        body: JSON.stringify(payload),
      });

      if (response.status === 401) {
        onAuthExpired?.();
        throw new Error('Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.');
      }

      if (!response.ok) {
        throw new Error(await readErrorMessage(response, `Không cập nhật được biến thể (${response.status})`));
      }

      replaceProduct((await response.json()) as Product);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không cập nhật được biến thể');
      throw requestError;
    } finally {
      setUpdatingVariationId(null);
    }
  }

  function replaceProduct(product: Product | null | undefined) {
    if (!product) {
      return;
    }

    setProducts((items) => items.map((item) => (item.wooProductId === product.wooProductId ? product : item)));
    setSelectedProductDetail((current) => (current?.wooProductId === product.wooProductId ? product : current));
  }

  useEffect(() => {
    setPage(1);
  }, [search, status, stockStatus]);

  useEffect(() => {
    if (!productId) {
      void loadProducts();
    }
  }, [queryString, accessToken, refreshTick, productId]);

  useEffect(() => {
    if (!productId || !accessToken) {
      setSelectedProductDetail(null);
      return;
    }

    let cancelled = false;
    setLoadingDetail(true);

    fetch(`${API_BASE_URL}/api/products/${productId}`, {
      headers: getAuthHeaders(accessToken),
    })
      .then((res) => {
        if (res.status === 401) {
          onAuthExpired?.();
          return null;
        }
        return res.ok ? (res.json() as Promise<Product>) : null;
      })
      .then((detail) => {
        if (!cancelled) {
          setSelectedProductDetail(detail);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSelectedProductDetail(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [productId, accessToken, refreshTick]);

  if (productId) {
    const detailProduct = selectedProductDetail ?? products.find((item) => item.wooProductId === productId) ?? null;

    return (
      <section className="orders-mfe products-mfe">
        <div className="detail-route-header">
          <Button icon={<ArrowLeftOutlined />} onClick={onBackToProducts}>
            Danh sách sản phẩm
          </Button>
          <Space className="orders-actions" wrap>
            <Button icon={<ReloadOutlined spin={syncing} />} loading={syncing} onClick={syncProducts} type="primary">
              Đồng bộ
            </Button>
          </Space>
        </div>

        {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}

        <ProductDetailPanel
          loading={loadingDetail}
          onSyncVariations={syncProductVariations}
          onUpdateProduct={updateProduct}
          onUpdateVariation={updateVariation}
          product={detailProduct}
          syncingVariations={Boolean(detailProduct && syncingVariationProductId === detailProduct.wooProductId)}
          updatingProduct={Boolean(detailProduct && updatingProductId === detailProduct.wooProductId)}
          updatingVariationId={updatingVariationId}
        />
      </section>
    );
  }

  return (
    <section className="orders-mfe products-mfe">
      <Row gutter={[12, 12]}>
        <Col lg={6} md={8} sm={12} xs={24}>
          <Card className="stat-card">
            <Statistic prefix={<ShopOutlined />} title="Tổng sản phẩm trong DB" value={total} />
          </Card>
        </Col>
        <Col lg={6} md={8} sm={12} xs={24}>
          <Card className="stat-card">
            <Statistic title="Đang hiển thị" value={products.length} />
          </Card>
        </Col>
      </Row>

      <Card className="orders-card">
        <div className="orders-toolbar">
          <Space wrap>
            <Input
              allowClear
              className="orders-search"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tên sản phẩm, SKU..."
              prefix={<SearchOutlined />}
              value={search}
            />
            <Select className="orders-status" onChange={setStatus} options={statusOptions} prefix={<FilterOutlined />} value={status} />
            <Select className="orders-status" onChange={setStockStatus} options={stockStatusOptions} value={stockStatus} />
          </Space>

          <Space className="orders-actions" wrap>
            <Button icon={<ReloadOutlined spin={syncing} />} loading={syncing} onClick={syncProducts} type="primary">
              Đồng bộ sản phẩm
            </Button>
          </Space>
        </div>

        {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}

        <div className="orders-list">
          <Table<Product>
            columns={columns}
            dataSource={products}
            expandable={{
              expandedRowRender: (product) => (
                <ProductVariationsTree
                  onOpenProductDetail={onOpenProductDetail}
                  onSyncVariations={syncProductVariations}
                  product={product}
                  syncing={syncingVariationProductId === product.wooProductId}
                />
              ),
              onExpand: (expanded, product) => {
                const hasVariationIds = product.variationCount > 0 || product.type === 'variable';
                const hasSyncedVariations = (product.variations?.length ?? 0) > 0;

                if (expanded && hasVariationIds && !hasSyncedVariations && syncingVariationProductId !== product.wooProductId) {
                  void syncProductVariations(product);
                }
              },
              rowExpandable: (product) => product.type === 'variable' || product.variationCount > 0 || (product.variations?.length ?? 0) > 0,
            }}
            loading={loading}
            locale={{ emptyText: <Empty description="Chưa có sản phẩm phù hợp" /> }}
            onRow={(product) => ({
              onClick: (event) => {
                if (isProductRowAction(event.target)) {
                  return;
                }

                onOpenProductDetail(product);
              },
            })}
            pagination={{
              current: page,
              onChange: (newPage, newPageSize) => {
                setPage(newPage);
                setPageSize(newPageSize);
              },
              pageSize,
              pageSizeOptions: [5, 10, 20, 50, 100],
              showSizeChanger: true,
              showTotal: (count) => `Tổng ${count} sản phẩm`,
              total,
            }}
            rowKey="id"
            scroll={{ x: 1240 }}
            size="middle"
            tableLayout="fixed"
          />
        </div>
      </Card>
    </section>
  );
}

function ProductVariationsTree({
  onOpenProductDetail,
  onSyncVariations,
  product,
  syncing,
}: {
  onOpenProductDetail: (product: Product) => void;
  onSyncVariations: (product: Product) => void;
  product: Product;
  syncing: boolean;
}) {
  const variations = product.variations ?? [];
  const editableVariationColumns = useMemo<TableColumnsType<ProductVariation>>(
    () => [
      {
        title: 'Phân loại',
        dataIndex: 'attributes',
        width: 340,
        render: (_, variation) => (
          <Flex className="table-text-stack" vertical gap={0}>
            <Text ellipsis={{ tooltip: formatVariationAttributes(variation) }} strong>
              {formatVariationAttributes(variation)}
            </Text>
            <Text type="secondary">ID biến thể {variation.wooVariationId}</Text>
          </Flex>
        ),
      },
      {
        title: 'SKU',
        dataIndex: 'sku',
        width: 150,
        render: (value: string | null) => value || 'N/A',
      },
      {
        title: 'Tồn kho',
        dataIndex: 'stockStatus',
        width: 220,
        render: (_value: string | null, variation) => <VariationStockLabel variation={variation} />,
      },
      {
        title: 'Có thể bán',
        dataIndex: 'availableToSellQuantity',
        width: 140,
        render: (_value: number | null | undefined, variation) => <VariationSaleableStockLabel variation={variation} />,
      },
      {
        title: 'Giá',
        dataIndex: 'price',
        align: 'right',
        width: 130,
        render: (value: string | null) => <Text strong>{value ? formatMoney(value) : 'N/A'}</Text>,
      },
      {
        title: 'Cập nhật',
        dataIndex: 'dateModified',
        width: 150,
        render: (value: string | null) => formatDate(value),
      },
    ],
    [],
  );

  return (
    <div className="product-variation-tree" onClick={(event) => event.stopPropagation()}>
      <Flex align="center" className="product-variation-tree-header" justify="space-between">
        <Space wrap>
          <Text strong>Biến thể / phân loại</Text>
          <Text type="secondary">
            {variations.length > 0 ? `${variations.length}/${product.variationCount || variations.length} đã đồng bộ` : 'Chưa có dữ liệu biến thể'}
          </Text>
        </Space>
        <Space wrap>
          <Button loading={syncing} onClick={() => onSyncVariations(product)} size="small">
            Đồng bộ biến thể
          </Button>
          <Button onClick={() => onOpenProductDetail(product)} size="small" type="link">
            Xem chi tiết
          </Button>
        </Space>
      </Flex>

      {variations.length > 0 ? (
        <Table<ProductVariation>
          columns={editableVariationColumns}
          dataSource={variations}
          pagination={false}
          rowKey="id"
          scroll={{ x: 1130 }}
          size="small"
          tableLayout="fixed"
        />
      ) : syncing ? (
        <div className="product-variation-loading">
          <Spin />
          <Text type="secondary">Đang lấy biến thể từ WooCommerce...</Text>
        </div>
      ) : (
        <Empty description="Chưa có biến thể trong DB. Bấm Đồng bộ biến thể để lấy phân loại từ WooCommerce." image={Empty.PRESENTED_IMAGE_SIMPLE} />
      )}
    </div>
  );
}

function calculateVariationStockTotal(product: Product) {
  const trackedQuantities =
    product.variations
      ?.map((variation) => getDisplayStockQuantity(variation.stockQuantity, variation.stockStatus))
      .filter((quantity): quantity is number => quantity !== null) ?? [];

  if (!trackedQuantities.length) {
    return null;
  }

  return trackedQuantities.reduce((total, quantity) => total + quantity, 0);
}

function ProductStockLabel({ product }: { product: Product }) {
  return (
    <Flex vertical gap={0}>
      <StockQuantitySummary quantity={getProductDisplayStockQuantity(product)} />
      <Text type="secondary">{formatProductVersionCount(product)}</Text>
    </Flex>
  );
}

function VariationStockLabel({ variation }: { variation: ProductVariation }) {
  return <StockQuantitySummary quantity={getDisplayStockQuantity(variation.stockQuantity, variation.stockStatus)} />;
}

function ProductSaleableStockLabel({ product }: { product: Product }) {
  return (
    <SaleableStockLabel
      quantity={getProductAvailableToSellQuantity(product)}
      reservedQuantity={product.reservedQuantity ?? 0}
      versionLabel={formatProductVersionCount(product)}
    />
  );
}

function VariationSaleableStockLabel({ variation }: { variation: ProductVariation }) {
  return (
    <SaleableStockLabel
      quantity={
        variation.availableToSellQuantity !== undefined
          ? variation.availableToSellQuantity
          : getDisplayStockQuantity(variation.stockQuantity, variation.stockStatus)
      }
      reservedQuantity={variation.reservedQuantity ?? 0}
    />
  );
}

function getDisplayStockQuantity(quantity: number | null, stockStatus: string | null) {
  if (stockStatus === 'outofstock') {
    return 0;
  }

  if (stockStatus === 'instock' && (quantity === null || quantity <= 0)) {
    return DEFAULT_IN_STOCK_QUANTITY;
  }

  return quantity;
}

function getProductDisplayStockQuantity(product: Product) {
  const variationStockTotal = calculateVariationStockTotal(product);
  const productStockQuantity = getDisplayStockQuantity(product.stockQuantity, product.stockStatus);

  return product.type === 'variable' && !product.manageStock
    ? variationStockTotal ?? productStockQuantity
    : productStockQuantity;
}

function getProductAvailableToSellQuantity(product: Product) {
  if (product.availableToSellQuantity !== undefined) {
    return product.availableToSellQuantity;
  }

  return getProductDisplayStockQuantity(product);
}

function formatProductVersionCount(product: Product) {
  const versionCount = Math.max(product.variationCount, product.variations?.length ?? 0, 1);

  return `${versionCount} phiên bản`;
}

function SaleableStockLabel({
  quantity,
  reservedQuantity,
  versionLabel,
}: {
  quantity: number | null;
  reservedQuantity: number;
  versionLabel?: string;
}) {
  return (
    <Flex vertical gap={0}>
      <StockQuantitySummary quantity={quantity} />
      {versionLabel ? <Text type="secondary">{versionLabel}</Text> : null}
      {reservedQuantity > 0 ? <Text type="secondary">Giữ {reservedQuantity}</Text> : null}
    </Flex>
  );
}

function StockQuantitySummary({ quantity }: { quantity: number | null }) {
  return (
    <Flex align="center" gap={6} wrap>
      <Text strong type={quantity === null ? 'secondary' : undefined}>
        {quantity === null ? '-' : quantity}
      </Text>
    </Flex>
  );
}

function isProductRowAction(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return Boolean(
      target.closest('.ant-table-row-expand-icon') ||
      target.closest('.product-variation-tree') ||
      target.closest('button') ||
      target.closest('a'),
  );
}

function formatVariationAttributes(variation: ProductVariation) {
  if (!variation.attributes?.length) {
    return 'Chưa có phân loại';
  }

  return variation.attributes
    .map((attribute) => {
      const label = attribute.name || attribute.slug || 'Phân loại';
      const option = attribute.option || attribute.options?.join(', ');
      return option ? `${label}: ${option}` : label;
    })
    .join(' / ');
}

async function readErrorMessage(response: Response, fallback: string) {
  try {
    const body = (await response.json()) as { message?: unknown };
    return typeof body.message === 'string' && body.message.trim() ? body.message.trim() : fallback;
  } catch {
    return fallback;
  }
}

function getAuthHeaders(accessToken: string): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}` };
}
