import { useMemo, useState } from 'react';
import { App, Button, Card, Divider, Empty, Flex, Image, Input, Popover, Select, Space, Table, Tabs, Tooltip, Typography, Alert, type TableColumnsType } from 'antd';
import FilterOutlined from '@ant-design/icons/es/icons/FilterOutlined';
import PrinterOutlined from '@ant-design/icons/es/icons/PrinterOutlined';
import SearchOutlined from '@ant-design/icons/es/icons/SearchOutlined';
import { resolveAssetUrl } from './api/client';
import { useApiQuery } from './api/useApiQuery';
import { buildProductDetailPath, buildProductListPath, navigateTo } from './appRoutes';
import { formatMoney } from './orderFormatters';
import { productStatusLabels, productTypeLabels, stockStatusLabels } from './productMeta';
import type { ProductFacets } from './productTypes';

const { Link, Text } = Typography;

type InventoryRow = {
  key: string;
  productId: string;
  variationId: string | null;
  name: string;
  variationName: string | null;
  sku: string | null;
  barcode: string | null;
  imageUrl: string | null;
  category: string | null;
  brand: string | null;
  type: string;
  status: string;
  manageStock: boolean;
  stockQuantity: number | null;
  stockStatus: string;
  regularPrice: string | null;
  wholesalePrice: string | null;
  costPrice: string | null;
  createdAt: string;
};

type InventoryResponse = {
  items: InventoryRow[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  summary: {
    totalRows: number;
    totalQuantity: number;
    inventoryValue: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
};

type InventoryFilters = {
  category?: string;
  brand?: string;
  status?: string;
  stockStatus?: string;
  type?: string;
};

type SortField = 'createdAt' | 'sellable' | 'stock';

type InventoryViewProps = {
  accessToken?: string;
  onAuthExpired?: () => void;
};

const FILTER_STORAGE_KEY = 'hastore.inventory.filters';

const statusOptions = Object.entries(productStatusLabels).map(([value, label]) => ({ label, value }));
const stockStatusOptions = [
  ...Object.entries(stockStatusLabels).map(([value, label]) => ({ label, value })),
  { label: 'Sắp hết hàng (từ 5 trở xuống)', value: 'low' },
];
const typeOptions = Object.entries(productTypeLabels).map(([value, label]) => ({ label, value }));

function readSavedFilters(): InventoryFilters {
  try {
    const raw = window.localStorage.getItem(FILTER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as InventoryFilters) : {};
  } catch {
    return {};
  }
}

export function InventoryView({ accessToken, onAuthExpired }: InventoryViewProps) {
  const { message } = App.useApp();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<InventoryFilters>(readSavedFilters);
  const [sort, setSort] = useState<{ field: SortField; order: 'asc' | 'desc' }>({ field: 'createdAt', order: 'desc' });
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(pageSize), sort: sort.field, order: sort.order });
    if (search.trim()) params.set('search', search.trim());
    if (filters.category) params.set('category', filters.category);
    if (filters.brand) params.set('brand', filters.brand);
    if (filters.status) params.set('status', filters.status);
    if (filters.stockStatus) params.set('stockStatus', filters.stockStatus);
    if (filters.type) params.set('type', filters.type);
    return params.toString();
  }, [search, filters, sort, page, pageSize]);

  const inventoryQuery = useApiQuery<InventoryResponse>({
    path: `/api/inventory?${queryString}`,
    accessToken,
    onAuthExpired,
    fallbackError: 'Không đọc được dữ liệu kho',
  });

  const facetsQuery = useApiQuery<ProductFacets>({
    path: '/api/products/facets',
    accessToken,
    onAuthExpired,
    fallbackError: 'Không đọc được danh sách loại và nhãn hiệu',
  });

  const rows = inventoryQuery.data?.items ?? [];
  const total = inventoryQuery.data?.pagination.total ?? 0;
  const summary = inventoryQuery.data?.summary;
  const activeOtherFilters = [filters.stockStatus, filters.type].filter(Boolean).length;

  function updateFilters(patch: Partial<InventoryFilters>) {
    setFilters((current) => ({ ...current, ...patch }));
    setPage(1);
  }

  function saveFilters() {
    try {
      window.localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(filters));
      void message.success('Đã lưu bộ lọc, lần sau mở trang sẽ dùng lại');
    } catch {
      void message.error('Không lưu được bộ lọc trên trình duyệt này');
    }
  }

  const sortOrderFor = (field: SortField) => (sort.field === field ? (sort.order === 'asc' ? ('ascend' as const) : ('descend' as const)) : null);

  const columns = useMemo<TableColumnsType<InventoryRow>>(
    () => [
      {
        title: 'Ảnh',
        dataIndex: 'imageUrl',
        align: 'center',
        width: 80,
        render: (value: string | null) =>
          value ? <Image className="detail-product-image" height={36} preview={false} src={resolveAssetUrl(value)} width={36} /> : <div className="product-thumb-placeholder">SP</div>,
      },
      {
        title: 'Tên phiên bản sản phẩm',
        dataIndex: 'name',
        ellipsis: true,
        render: (_, row) => (
          <Flex vertical gap={0}>
            <Link ellipsis onClick={() => navigateTo(buildProductDetailPath(row.productId))}>
              {row.variationName ? `${row.name} - ${row.variationName}` : row.name}
            </Link>
            <Text type="secondary">{row.sku || row.barcode || 'Chưa có SKU'}</Text>
          </Flex>
        ),
      },
      {
        title: 'Có thể bán',
        key: 'sellable',
        align: 'center',
        width: 130,
        sorter: true,
        sortOrder: sortOrderFor('sellable'),
        render: (_, row) => <QuantityCell row={row} />,
      },
      {
        title: 'Tồn kho',
        key: 'stock',
        align: 'center',
        width: 120,
        sorter: true,
        sortOrder: sortOrderFor('stock'),
        render: (_, row) => <QuantityCell row={row} />,
      },
      {
        title: 'Ngày khởi tạo',
        key: 'createdAt',
        width: 150,
        sorter: true,
        sortOrder: sortOrderFor('createdAt'),
        render: (_, row) => new Date(row.createdAt).toLocaleDateString('vi-VN'),
      },
      { title: 'Giá bán lẻ', dataIndex: 'regularPrice', align: 'right', width: 130, render: (value: string | null) => formatPlain(value) },
      { title: 'Giá nhập', dataIndex: 'costPrice', align: 'right', width: 130, render: (value: string | null) => formatPlain(value) },
      { title: 'Giá bán buôn', dataIndex: 'wholesalePrice', align: 'right', width: 140, render: (value: string | null) => formatPlain(value) },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sort],
  );

  const comingSoon = (label: string, icon?: React.ReactNode) => (
    <Tooltip title="Sắp có">
      <Button disabled icon={icon} type="text">
        {label}
      </Button>
    </Tooltip>
  );

  const otherFilters = (
    <Flex className="product-other-filters" gap={12} vertical>
      <Select allowClear onChange={(value) => updateFilters({ stockStatus: value })} options={stockStatusOptions} placeholder="Tình trạng tồn kho" value={filters.stockStatus} />
      <Select allowClear onChange={(value) => updateFilters({ type: value })} options={typeOptions} placeholder="Kiểu sản phẩm" value={filters.type} />
      <Button disabled={!activeOtherFilters} onClick={() => updateFilters({ stockStatus: undefined, type: undefined })} size="small" type="link">
        Xóa các bộ lọc này
      </Button>
    </Flex>
  );

  return (
    <section className="orders-mfe products-mfe product-list-page">
      <div className="product-list-toolbar">
        <Space orientation="horizontal" size={0} separator={<Divider orientation="vertical" />} wrap>
          {comingSoon('In tem mã', <PrinterOutlined />)}
          {comingSoon('Loại sản phẩm')}
          {comingSoon('Lô - HSD')}
          {comingSoon('Combo')}
          {comingSoon('Sản phẩm quy đổi')}
        </Space>

        <Button onClick={() => navigateTo(buildProductListPath())} type="primary">
          Xem danh sách sản phẩm
        </Button>
      </div>

      <Card className="orders-card product-list-card">
        <Tabs
          items={[{ key: 'all', label: 'Tất cả phiên bản sản phẩm' }]}
          tabBarExtraContent={
            summary ? (
              <Space className="inventory-summary" separator={<Divider orientation="vertical" />} size={0}>
                <Text type="secondary">Tổng tồn: <Text strong>{summary.totalQuantity.toLocaleString('vi-VN')}</Text></Text>
                <Text type="secondary">Giá trị tồn (theo giá nhập): <Text strong>{formatMoney(summary.inventoryValue)}</Text></Text>
                <Text type="secondary">Sắp hết: <Text strong type={summary.lowStockCount ? 'warning' : undefined}>{summary.lowStockCount}</Text></Text>
                <Text type="secondary">Hết hàng: <Text strong type={summary.outOfStockCount ? 'danger' : undefined}>{summary.outOfStockCount}</Text></Text>
              </Space>
            ) : null
          }
        />

        <Flex className="product-filter-bar" gap={8} wrap>
          <Input
            allowClear
            className="product-search"
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo mã sản phẩm, tên sản phẩm, barcode"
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
            <Select
              allowClear
              className="product-filter-select"
              onChange={(value) => updateFilters({ brand: value })}
              options={(facetsQuery.data?.brands ?? []).map((value) => ({ label: value, value }))}
              placeholder="Nhãn hiệu"
              value={filters.brand}
            />
            <Select allowClear className="product-filter-select" onChange={(value) => updateFilters({ status: value })} options={statusOptions} placeholder="Trạng thái" value={filters.status} />
            <Popover content={otherFilters} placement="bottomRight" title="Bộ lọc khác" trigger="click">
              <Button icon={<FilterOutlined />} iconPlacement="end">
                Bộ lọc khác{activeOtherFilters ? ` (${activeOtherFilters})` : ''}
              </Button>
            </Popover>
          </Space.Compact>
          <Button onClick={saveFilters}>Lưu bộ lọc</Button>
        </Flex>

        {inventoryQuery.error ? <Alert className="orders-alert" description={inventoryQuery.error} showIcon type="error" /> : null}

        {selectedKeys.length > 0 ? (
          <Flex align="center" className="product-selection-bar" gap={8}>
            <Text>Đã chọn {selectedKeys.length} phiên bản</Text>
            <Button onClick={() => setSelectedKeys([])} size="small" type="link">
              Bỏ chọn
            </Button>
          </Flex>
        ) : null}

        <div className="orders-list">
          <Table<InventoryRow>
            columns={columns}
            dataSource={rows}
            loading={inventoryQuery.loading}
            locale={{ emptyText: <Empty description="Chưa có sản phẩm phù hợp" /> }}
            onChange={(_pagination, _filters, sorter) => {
              const single = Array.isArray(sorter) ? sorter[0] : sorter;
              const key = single?.columnKey;

              if (single?.order && (key === 'sellable' || key === 'stock' || key === 'createdAt')) {
                setSort({ field: key, order: single.order === 'ascend' ? 'asc' : 'desc' });
              } else {
                // Bỏ sắp xếp thì quay về mới nhất trước.
                setSort({ field: 'createdAt', order: 'desc' });
              }

              setPage(1);
            }}
            pagination={{
              current: page,
              onChange: (newPage, newPageSize) => {
                setPage(newPage);
                setPageSize(newPageSize);
              },
              pageSize,
              pageSizeOptions: [10, 20, 50, 100],
              showSizeChanger: true,
              showTotal: (count) => `Tổng ${count} phiên bản`,
              total,
            }}
            rowKey="key"
            rowSelection={{ selectedRowKeys: selectedKeys, onChange: (keys) => setSelectedKeys(keys as string[]) }}
            scroll={{ x: 1100 }}
            size="middle"
          />
        </div>
      </Card>
    </section>
  );
}

/** Số lượng tồn (có thể âm). Không theo dõi số lượng thì hiện dấu gạch. */
function QuantityCell({ row }: { row: InventoryRow }) {
  return row.stockQuantity === null ? <Text type="secondary">-</Text> : <Text>{row.stockQuantity}</Text>;
}

function formatPlain(value: string | null) {
  return Number(value ?? 0).toLocaleString('vi-VN');
}
