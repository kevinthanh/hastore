export const productStatusLabels: Record<string, string> = {
  publish: 'Đang bán',
  draft: 'Bản nháp',
  pending: 'Chờ duyệt',
  private: 'Riêng tư',
};

export const productStatusColors: Record<string, string> = {
  publish: 'green',
  draft: 'default',
  pending: 'orange',
  private: 'purple',
};

export const stockStatusLabels: Record<string, string> = {
  instock: 'Còn hàng',
  outofstock: 'Hết hàng',
  onbackorder: 'Chờ hàng',
};

export const stockStatusColors: Record<string, string> = {
  instock: 'green',
  outofstock: 'red',
  onbackorder: 'gold',
};

export const productTypeLabels: Record<string, string> = {
  simple: 'Đơn giản',
  variable: 'Có biến thể',
  grouped: 'Nhóm sản phẩm',
  external: 'Bên ngoài',
};
