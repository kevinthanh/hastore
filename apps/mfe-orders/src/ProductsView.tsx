import { useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  DatePicker,
  Divider,
  Dropdown,
  Empty,
  Flex,
  Image,
  Input,
  App,
  Popover,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  type TableColumnsType,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import DoubleRightOutlined from '@ant-design/icons/es/icons/DoubleRightOutlined';
import DownOutlined from '@ant-design/icons/es/icons/DownOutlined';
import DownloadOutlined from '@ant-design/icons/es/icons/DownloadOutlined';
import FilterOutlined from '@ant-design/icons/es/icons/FilterOutlined';
import PlusOutlined from '@ant-design/icons/es/icons/PlusOutlined';
import SearchOutlined from '@ant-design/icons/es/icons/SearchOutlined';
import UploadOutlined from '@ant-design/icons/es/icons/UploadOutlined';
import { apiRequest, readRequestError, resolveAssetUrl, SESSION_INVALID_MESSAGE } from './api/client';
import { useApiQuery } from './api/useApiQuery';
import { buildProductCreatePath, buildProductEditPath, navigateTo } from './appRoutes';
import { formatVariationAttributes, ProductDetailPanel } from './ProductDetailPanel';
import { formatMoney } from './orderFormatters';
import { productStatusColors, productStatusLabels, productTypeLabels, stockStatusColors, stockStatusLabels } from './productMeta';
import type { Product, ProductFacets, ProductsResponse, ProductVariation } from './productTypes';
import type { TryOnConfig } from './try-on';

const { Text, Link } = Typography;

type ProductsViewProps = {
  accessToken?: string;
  onAuthExpired?: () => void;
  onBackToProducts: () => void;
  onOpenProductDetail: (product: Product) => void;
  productId?: string;
};

type ProductFilters = {
  category?: string;
  brand?: string;
  status?: string;
  stockStatus?: string;
  type?: string;
  /** Khoảng ngày tạo, lưu dạng chuỗi ISO để ghi được vào localStorage. */
  range?: [string, string] | null;
};

const FILTER_STORAGE_KEY = 'hastore.products.filters';
const EXPORT_PAGE_SIZE = 100;

const statusOptions = Object.entries(productStatusLabels).map(([value, label]) => ({ label, value }));
const stockStatusOptions = Object.entries(stockStatusLabels).map(([value, label]) => ({ label, value }));
const typeOptions = Object.entries(productTypeLabels).map(([value, label]) => ({ label, value }));

function readSavedFilters(): ProductFilters {
  try {
    const raw = window.localStorage.getItem(FILTER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ProductFilters) : {};
  } catch {
    return {};
  }
}

function writeSavedFilters(filters: ProductFilters) {
  try {
    window.localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(filters));
    return true;
  } catch {
    return false;
  }
}

export function ProductsView({
  accessToken,
  onAuthExpired,
  onBackToProducts,
  onOpenProductDetail,
  productId,
}: ProductsViewProps) {
  const { message } = App.useApp();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<ProductFilters>(readSavedFilters);
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [deletingVariationId, setDeletingVariationId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const filterParams = useMemo(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (filters.category) params.set('category', filters.category);
    if (filters.brand) params.set('brand', filters.brand);
    if (filters.status) params.set('status', filters.status);
    if (filters.stockStatus) params.set('stockStatus', filters.stockStatus);
    if (filters.type) params.set('type', filters.type);
    if (filters.range) {
      params.set('createdFrom', dayjs(filters.range[0]).startOf('day').toISOString());
      params.set('createdTo', dayjs(filters.range[1]).endOf('day').toISOString());
    }
    params.set('sort', sort);
    return params;
  }, [search, filters, sort]);

  const queryString = useMemo(() => {
    const params = new URLSearchParams(filterParams);
    params.set('page', String(page));
    params.set('limit', String(pageSize));
    return params.toString();
  }, [filterParams, page, pageSize]);

  const listQuery = useApiQuery<ProductsResponse>({
    path: productId ? null : `/api/products?${queryString}`,
    accessToken,
    onAuthExpired,
    fallbackError: 'Không đọc được danh sách sản phẩm',
    refreshTick,
  });

  const detailQuery = useApiQuery<Product>({
    path: productId ? `/api/products/${productId}` : null,
    accessToken,
    onAuthExpired,
    fallbackError: 'Không đọc được chi tiết sản phẩm',
    refreshTick,
  });

  const facetsQuery = useApiQuery<ProductFacets>({
    path: productId ? null : '/api/products/facets',
    accessToken,
    onAuthExpired,
    fallbackError: 'Không đọc được danh sách loại và nhãn hiệu',
    refreshTick,
  });

  const products = listQuery.data?.items ?? [];
  const total = listQuery.data?.pagination.total ?? 0;
  const error = actionError ?? (productId ? detailQuery.error : listQuery.error);
  const activeOtherFilters = [filters.status, filters.stockStatus, filters.type].filter(Boolean).length;

  const columns = useMemo<TableColumnsType<Product>>(
    () => [
      // Cột mũi tên mở biến thể đặt đầu tiên (thay cho expandIconColumnIndex đã bị bỏ).
      Table.EXPAND_COLUMN,
      {
        title: 'Ảnh',
        dataIndex: 'imageUrl',
        align: 'center',
        width: 80,
        render: (value: string | null) =>
          value ? (
            <Image className="detail-product-image" height={36} preview={false} src={resolveAssetUrl(value)} width={36} />
          ) : (
            <div className="product-thumb-placeholder">SP</div>
          ),
      },
      {
        title: 'Sản phẩm',
        dataIndex: 'name',
        ellipsis: true,
        render: (_, product) => (
          <Flex vertical gap={0}>
            <Link ellipsis onClick={() => onOpenProductDetail(product)}>
              {product.name}
            </Link>
            {product.sku ? <Text type="secondary">SKU {product.sku}</Text> : null}
          </Flex>
        ),
      },
      {
        title: 'Loại',
        dataIndex: 'category',
        ellipsis: true,
        width: 160,
        render: (value: string | null) => value || <Text type="secondary">-</Text>,
      },
      {
        title: 'Nhãn hiệu',
        dataIndex: 'brand',
        ellipsis: true,
        width: 160,
        render: (value: string | null) => value || <Text type="secondary">-</Text>,
      },
      {
        title: 'Có thể bán',
        key: 'sellable',
        align: 'center',
        width: 130,
        render: (_, product) => <QuantityCell product={product} />,
      },
      {
        title: 'Tồn kho',
        key: 'stock',
        align: 'center',
        width: 130,
        render: (_, product) => <QuantityCell product={product} />,
      },
      {
        title: 'Ngày khởi tạo',
        dataIndex: 'createdAt',
        width: 150,
        sorter: true,
        sortDirections: ['descend', 'ascend'],
        sortOrder: sort === 'newest' ? 'descend' : 'ascend',
        render: (value: string) => new Date(value).toLocaleDateString('vi-VN'),
      },
    ],
    [onOpenProductDetail, sort],
  );

  function updateFilters(patch: Partial<ProductFilters>) {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  }

  function replaceProduct(product: Product) {
    listQuery.setData((current) =>
      current ? { ...current, items: current.items.map((item) => (item.id === product.id ? product : item)) } : current,
    );
    detailQuery.setData((current) => (current?.id === product.id ? product : current));
    // Danh sách và gợi ý loại/nhãn hiệu dùng chung khóa query khi quay lại, nên cần tải lại.
    setRefreshTick((tick) => tick + 1);
  }

  function saveFilters() {
    void (writeSavedFilters(filters) ? message.success('Đã lưu bộ lọc, lần sau mở trang sẽ dùng lại') : message.error('Không lưu được bộ lọc trên trình duyệt này'));
  }

  async function exportProducts() {
    if (!accessToken) {
      setActionError(SESSION_INVALID_MESSAGE);
      return;
    }

    setExporting(true);
    setActionError(null);

    try {
      const rows: string[][] = [['Tên sản phẩm', 'Phân loại', 'SKU', 'Loại', 'Nhãn hiệu', 'Kiểu', 'Trạng thái', 'Giá bán', 'Tồn kho', 'Ngày khởi tạo']];

      for (let exportPage = 1; ; exportPage += 1) {
        const params = new URLSearchParams(filterParams);
        params.set('page', String(exportPage));
        params.set('limit', String(EXPORT_PAGE_SIZE));

        const data = await apiRequest<ProductsResponse>(`/api/products?${params.toString()}`, {
          accessToken,
          onAuthExpired,
          fallbackError: 'Không xuất được danh sách sản phẩm',
        });

        for (const product of data.items) {
          const created = new Date(product.createdAt).toLocaleDateString('vi-VN');
          const common = [product.category ?? '', product.brand ?? '', productTypeLabels[product.type] ?? product.type, productStatusLabels[product.status] ?? product.status];

          if (product.type === 'variable' && product.variations.length) {
            for (const variation of product.variations) {
              rows.push([product.name, formatVariationAttributes(variation.attributes), variation.sku ?? '', ...common, variation.price ?? '', variation.manageStock ? String(variation.stockQuantity ?? 0) : '', created]);
            }
          } else {
            rows.push([product.name, '', product.sku ?? '', ...common, product.price ?? '', product.manageStock ? String(product.stockQuantity ?? 0) : '', created]);
          }
        }

        if (data.items.length < EXPORT_PAGE_SIZE || exportPage >= data.pagination.totalPages) {
          break;
        }
      }

      downloadCsv(`san-pham-${dayjs().format('YYYYMMDD-HHmm')}.csv`, rows);
      void message.success(`Đã xuất ${rows.length - 1} dòng`);
    } catch (requestError) {
      setActionError(readRequestError(requestError, 'Không xuất được danh sách sản phẩm'));
    } finally {
      setExporting(false);
    }
  }

  async function deleteProduct(product: Product) {
    if (!accessToken) {
      setActionError(SESSION_INVALID_MESSAGE);
      return;
    }

    setDeleting(true);
    setActionError(null);

    try {
      await apiRequest(`/api/products/${product.id}`, {
        accessToken,
        onAuthExpired,
        method: 'DELETE',
        fallbackError: 'Không xóa được sản phẩm',
      });
      void message.success(`Đã xóa sản phẩm ${product.name}`);
      setRefreshTick((tick) => tick + 1);
      onBackToProducts();
    } catch (requestError) {
      setActionError(readRequestError(requestError, 'Không xóa được sản phẩm'));
    } finally {
      setDeleting(false);
    }
  }

  async function duplicateProduct(product: Product) {
    if (!accessToken) {
      setActionError(SESSION_INVALID_MESSAGE);
      return;
    }

    setDuplicating(true);
    setActionError(null);

    try {
      const copy = await apiRequest<Product>(`/api/products/${product.id}/duplicate`, {
        accessToken,
        onAuthExpired,
        method: 'POST',
        fallbackError: 'Không sao chép được sản phẩm',
      });
      void message.success('Đã tạo bản sao ở trạng thái nháp, hãy kiểm tra và bổ sung SKU');
      navigateTo(buildProductEditPath(copy.id));
    } catch (requestError) {
      setActionError(readRequestError(requestError, 'Không sao chép được sản phẩm'));
    } finally {
      setDuplicating(false);
    }
  }

  async function deleteVariation(product: Product, variation: ProductVariation) {
    if (!accessToken) {
      setActionError(SESSION_INVALID_MESSAGE);
      return;
    }

    setDeletingVariationId(variation.id);
    setActionError(null);

    try {
      const updatedProduct = await apiRequest<Product>(`/api/products/${product.id}/variations/${variation.id}`, {
        accessToken,
        onAuthExpired,
        method: 'DELETE',
        fallbackError: 'Không xóa được biến thể',
      });
      replaceProduct(updatedProduct);
    } catch (requestError) {
      setActionError(readRequestError(requestError, 'Không xóa được biến thể'));
    } finally {
      setDeletingVariationId(null);
    }
  }

  if (productId) {
    const detailProduct = detailQuery.data ?? products.find((item) => item.id === productId) ?? null;

    return (
      <ProductDetailPanel
        accessToken={accessToken}
        deleting={deleting}
        deletingVariationId={deletingVariationId}
        duplicating={duplicating}
        error={error}
        loading={detailQuery.loading}
        onAuthExpired={onAuthExpired}
        onBack={onBackToProducts}
        onDeleteProduct={deleteProduct}
        onDeleteVariation={deleteVariation}
        onDuplicate={duplicateProduct}
        onProductSaved={(saved) => {
          void message.success('Đã lưu sản phẩm');
          replaceProduct(saved);
        }}
        product={detailProduct}
        tryOnConfig={detailProduct ? resolveTryOnConfig(detailProduct) : undefined}
      />
    );
  }

  const comingSoon = (label: string, icon?: React.ReactNode) => (
    <Tooltip title="Sắp có">
      <Button disabled icon={icon} type="text">
        {label}
      </Button>
    </Tooltip>
  );

  const otherFilters = (
    <Flex className="product-other-filters" gap={12} vertical>
      <Select allowClear onChange={(value) => updateFilters({ status: value })} options={statusOptions} placeholder="Trạng thái bán" value={filters.status} />
      <Select allowClear onChange={(value) => updateFilters({ stockStatus: value })} options={stockStatusOptions} placeholder="Tình trạng tồn kho" value={filters.stockStatus} />
      <Select allowClear onChange={(value) => updateFilters({ type: value })} options={typeOptions} placeholder="Kiểu sản phẩm" value={filters.type} />
      <Button
        disabled={!activeOtherFilters}
        onClick={() => updateFilters({ status: undefined, stockStatus: undefined, type: undefined })}
        size="small"
        type="link"
      >
        Xóa các bộ lọc này
      </Button>
    </Flex>
  );

  return (
    <section className="orders-mfe products-mfe product-list-page">
      <div className="product-list-toolbar">
        <Space orientation="horizontal" size={0} separator={<Divider orientation="vertical" />} wrap>
          <Button icon={<DownloadOutlined />} loading={exporting} onClick={() => void exportProducts()} type="text">
            Xuất file
          </Button>
          {comingSoon('Nhập file', <UploadOutlined />)}
          {comingSoon('Lô - HSD')}
          {comingSoon('Combo')}
          {comingSoon('Sản phẩm quy đổi')}
        </Space>

        <Space.Compact>
          <Button icon={<PlusOutlined />} onClick={() => navigateTo(buildProductCreatePath())} type="primary">
            Thêm sản phẩm
          </Button>
          <Dropdown
            menu={{
              items: [
                { key: 'simple', label: 'Thêm sản phẩm đơn giản' },
                { key: 'variable', label: 'Thêm sản phẩm có biến thể' },
              ],
              onClick: ({ key }) => navigateTo(buildProductCreatePath(key === 'variable' ? 'variable' : undefined)),
            }}
            trigger={['click']}
          >
            <Button aria-label="Chọn kiểu sản phẩm" icon={<DownOutlined />} type="primary" />
          </Dropdown>
        </Space.Compact>
      </div>

      <Card className="orders-card product-list-card">
        <Tabs items={[{ key: 'all', label: 'Tất cả sản phẩm' }]} />

        <Flex className="product-filter-bar" gap={8} wrap>
          <Input
            allowClear
            className="product-search"
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Tìm kiếm theo mã sản phẩm, tên sản phẩm, loại, nhãn hiệu"
            prefix={<SearchOutlined />}
            value={search}
          />
          <Space.Compact className="product-filter-group">
            <Select
              allowClear
              className="product-filter-select"
              onChange={(value) => updateFilters({ category: value })}
              options={(facetsQuery.data?.categories ?? []).map((value) => ({ label: value, value }))}
              placeholder="Loại sản phẩm"
              value={filters.category}
            />
            <DatePicker.RangePicker
              allowClear
              format="DD/MM/YYYY"
              onChange={(range: [Dayjs | null, Dayjs | null] | null) =>
                updateFilters({ range: range?.[0] && range[1] ? [range[0].toISOString(), range[1].toISOString()] : null })
              }
              placeholder={['Ngày tạo từ', 'đến']}
              value={filters.range ? [dayjs(filters.range[0]), dayjs(filters.range[1])] : null}
            />
            <Select
              allowClear
              className="product-filter-select"
              onChange={(value) => updateFilters({ brand: value })}
              options={(facetsQuery.data?.brands ?? []).map((value) => ({ label: value, value }))}
              placeholder="Nhãn hiệu"
              value={filters.brand}
            />
            <Popover content={otherFilters} placement="bottomRight" title="Bộ lọc khác" trigger="click">
              <Button icon={<FilterOutlined />} iconPlacement="end">
                Bộ lọc khác{activeOtherFilters ? ` (${activeOtherFilters})` : ''}
              </Button>
            </Popover>
          </Space.Compact>
          <Button onClick={saveFilters}>Lưu bộ lọc</Button>
        </Flex>

        {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}

        {selectedKeys.length > 0 ? (
          <Flex align="center" className="product-selection-bar" gap={8}>
            <Text>Đã chọn {selectedKeys.length} sản phẩm</Text>
            <Button onClick={() => setSelectedKeys([])} size="small" type="link">
              Bỏ chọn
            </Button>
          </Flex>
        ) : null}

        <div className="orders-list">
          <Table<Product>
            columns={columns}
            dataSource={products}
            expandable={{
              expandedRowRender: (product) => <ProductVariationsTable product={product} />,
              rowExpandable: (product) => product.type === 'variable' && product.variations.length > 0,
              expandIcon: ({ expandable, expanded, onExpand, record }) =>
                expandable ? (
                  <Button
                    aria-label={expanded ? 'Thu gọn biến thể' : 'Xem biến thể'}
                    className={expanded ? 'product-expand-icon expanded' : 'product-expand-icon'}
                    icon={<DoubleRightOutlined />}
                    onClick={(event) => onExpand(record, event)}
                    size="small"
                    type="text"
                  />
                ) : null,
              columnWidth: 48,
            }}
            loading={listQuery.loading}
            locale={{ emptyText: <Empty description="Chưa có sản phẩm phù hợp" /> }}
            onChange={(_pagination, _filters, sorter) => {
              const order = Array.isArray(sorter) ? sorter[0]?.order : sorter.order;
              setSort(order === 'ascend' ? 'oldest' : 'newest');
              setPage(1);
            }}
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
            rowSelection={{
              selectedRowKeys: selectedKeys,
              onChange: (keys) => setSelectedKeys(keys as string[]),
            }}
            scroll={{ x: 960 }}
            size="middle"
          />
        </div>
      </Card>

    </section>
  );
}

/** Số lượng kèm số phiên bản, giống danh sách sản phẩm mẫu: "12 (1 phiên bản)". */
function QuantityCell({ product }: { product: Product }) {
  const quantity = product.type === 'variable' ? (product.totalStockQuantity ?? 0) : product.manageStock ? (product.stockQuantity ?? 0) : null;
  const versionCount = Math.max(product.variations.length, 1);

  return (
    <Flex align="center" vertical gap={0}>
      <Text>{quantity === null ? '-' : quantity}</Text>
      <Text type="secondary">({versionCount} phiên bản)</Text>
    </Flex>
  );
}

function ProductVariationsTable({ product }: { product: Product }) {
  const columns: TableColumnsType<ProductVariation> = [
    {
      title: 'Phân loại',
      dataIndex: 'attributes',
      render: (_, variation) => <Text strong>{formatVariationAttributes(variation.attributes)}</Text>,
    },
    {
      title: 'SKU',
      dataIndex: 'sku',
      width: 150,
      render: (value: string | null) => value || 'N/A',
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
      width: 170,
      render: (value: string, variation) => (
        <Space size={4}>
          <Tag color={stockStatusColors[value] ?? 'default'}>{stockStatusLabels[value] ?? value}</Tag>
          {variation.manageStock ? <Text>{variation.stockQuantity ?? 0}</Text> : null}
        </Space>
      ),
    },
    {
      title: 'Giá bán',
      dataIndex: 'price',
      align: 'right',
      width: 130,
      render: (value: string | null) => <Text strong>{value ? formatMoney(value) : 'N/A'}</Text>,
    },
  ];

  return (
    <div className="product-variation-tree">
      <Table<ProductVariation> columns={columns} dataSource={product.variations} pagination={false} rowKey="id" scroll={{ x: 720 }} size="small" />
    </div>
  );
}

/** Ghi CSV có BOM để Excel đọc đúng tiếng Việt. */
function downloadCsv(fileName: string, rows: string[][]) {
  const escapeCell = (cell: string) => (/[",\n\r]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell);
  const content = `${String.fromCharCode(0xfeff)}${rows.map((row) => row.map(escapeCell).join(',')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// Suy ra loại thử AR từ tên sản phẩm, màu lấy từ thuộc tính "Màu"/"Color" của biến thể.
function resolveTryOnConfig(product: Product): TryOnConfig | undefined {
  const name = product.name.toLowerCase();

  const isLipstick = /\bson\b|lipstick|lip\s?color/i.test(name);
  const isEyeshadow = /phấn\s?mắt|eyeshadow/i.test(name);
  const isBlush = /phấn\s?má|blush|rouge/i.test(name);

  const colorOptions = product.variations.flatMap((variation) =>
    variation.attributes.filter((attribute) => /màu|color/i.test(attribute.name)).map((attribute) => attribute.option),
  );
  const swatches = resolveColorSwatches([...new Set(colorOptions)]);

  if (isLipstick) return { type: 'lipstick', color: swatches[0] ?? '#c0392b', swatches };
  if (isEyeshadow) return { type: 'eyeshadow', color: swatches[0] ?? '#8e44ad', swatches };
  if (isBlush) return { type: 'blush', color: swatches[0] ?? '#e91e8c', swatches };

  return undefined;
}

// Map Vietnamese/English color names to hex. Falls back to CSS color parsing.
const NAMED_COLORS: Record<string, string> = {
  đỏ: '#c0392b', 'do': '#c0392b', red: '#c0392b',
  hồng: '#e91e8c', 'hong': '#e91e8c', pink: '#e91e8c',
  cam: '#e67e22', orange: '#e67e22',
  tím: '#8e44ad', 'tim': '#8e44ad', purple: '#8e44ad', violet: '#7d3c98',
  nâu: '#795548', 'nau': '#795548', brown: '#795548', nude: '#c4956a',
  san: '#fa8072', coral: '#ff6b6b',
  đào: '#ffb347', peach: '#ffb347',
};

function resolveColorSwatches(options: string[] | undefined): string[] {
  if (!options?.length) return [];
  return options
    .map((opt) => {
      const key = opt.toLowerCase().trim();
      if (NAMED_COLORS[key]) return NAMED_COLORS[key];
      // If the option already looks like a hex code
      if (/^#[0-9a-f]{3,6}$/i.test(key)) return key;
      return null;
    })
    .filter((v): v is string => v !== null);
}
