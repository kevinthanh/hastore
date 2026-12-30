export type AdminRouteKey =
  | 'overview'
  | 'orders'
  | 'order-create'
  | 'products'
  | 'inventory'
  | 'flash-sales'
  | 'banners'
  | 'customers'
  | 'vouchers'
  | 'settings'
  | 'returns'
  | 'reports'
  | 'profit-calculator'
  | 'shopee-calculator'
  | 'tiktok-calculator'
  | 'try-on';

export function readAdminRoute(pathname = window.location.pathname): AdminRouteKey {
  if (pathname.startsWith('/overview') || pathname === '/') {
    return 'overview';
  }

  if (/^\/orders\/create\/?$/.test(pathname)) {
    return 'order-create';
  }

  if (pathname.startsWith('/products')) {
    return 'products';
  }

  if (pathname.startsWith('/inventory')) {
    return 'inventory';
  }

  if (pathname.startsWith('/flash-sales')) {
    return 'flash-sales';
  }

  if (pathname.startsWith('/settings')) {
    return 'settings';
  }

  if (pathname.startsWith('/vouchers')) {
    return 'vouchers';
  }

  if (pathname.startsWith('/customers')) {
    return 'customers';
  }

  if (pathname.startsWith('/banners')) {
    return 'banners';
  }

  if (pathname.startsWith('/returns')) {
    return 'returns';
  }

  if (pathname.startsWith('/reports')) {
    return 'reports';
  }

  if (pathname.startsWith('/profit-calculator')) {
    return 'profit-calculator';
  }

  if (pathname.startsWith('/shopee/calculator')) {
    return 'profit-calculator';
  }

  if (pathname.startsWith('/tiktok/calculator')) {
    return 'profit-calculator';
  }

  if (pathname.startsWith('/try-on')) {
    return 'try-on';
  }

  return 'orders';
}

const PAGE_TITLES: Record<AdminRouteKey, string> = {
  overview: 'Tổng quan',
  orders: 'Danh sách đơn hàng',
  'order-create': 'Tạo đơn hàng',
  products: 'Danh sách sản phẩm',
  inventory: 'Quản lý kho',
  'flash-sales': 'Flash Sale',
  banners: 'Banner quảng cáo',
  customers: 'Khách hàng',
  vouchers: 'Voucher',
  settings: 'Cài đặt',
  returns: 'Khách trả hàng',
  reports: 'Báo cáo',
  'profit-calculator': 'Tính lỗ lãi Sàn',
  'shopee-calculator': 'Tính lỗ lãi Sàn',
  'tiktok-calculator': 'Tính lỗ lãi Sàn',
  'try-on': 'Thử sản phẩm AR',
};

/** Tiêu đề hiển thị ở header chung theo trang đang mở. */
export function getPageTitle(pathname = window.location.pathname) {
  return PAGE_TITLES[readAdminRoute(pathname)];
}

/** Trang tạo/sửa đơn hàng, thêm/sửa/chi tiết sản phẩm có thanh tiêu đề riêng và nhiều nội dung, nên ẩn header chung để có thêm chỗ. */
export function isFullPageRoute(pathname = window.location.pathname) {
  return (
    /^\/(orders|products)\/create\/?$/.test(pathname) ||
    /^\/(orders|products)\/[^/]+\/edit\/?$/.test(pathname) ||
    /^\/products\/[^/]+\/?$/.test(pathname)
  );
}

export function navigateTo(pathname: string) {
  window.history.pushState({}, '', pathname);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
