export type AppRoute =
  | { name: 'overview' }
  | { name: 'orders' }
  | { name: 'order-create' }
  | { name: 'order-detail'; id: string }
  | { name: 'order-edit'; id: string }
  | { name: 'products' }
  | { name: 'inventory' }
  | { name: 'product-create' }
  | { name: 'product-edit'; id: string }
  | { name: 'product-detail'; id: string }
  | { name: 'flash-sales' }
  | { name: 'banners' }
  | { name: 'customers' }
  | { name: 'vouchers' }
  | { name: 'settings' }
  | { name: 'returns' }
  | { name: 'reports' }
  | { name: 'profit-calculator'; tab?: 'shopee' | 'tiktok' }
  | { name: 'shopee-calculator' }
  | { name: 'tiktok-calculator' }
  | { name: 'try-on' };

export type AppRouteKey =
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

// Id đơn hàng và sản phẩm là cuid (chữ thường và số).
const ORDER_CREATE_PATTERN = /^\/orders\/create\/?$/;
const ORDER_EDIT_PATTERN = /^\/orders\/([a-z0-9]+)\/edit\/?$/;
const ORDER_DETAIL_PATTERN = /^\/orders\/([a-z0-9]+)\/?$/;
const PRODUCT_CREATE_PATTERN = /^\/products\/create\/?$/;
const PRODUCT_EDIT_PATTERN = /^\/products\/([a-z0-9]+)\/edit\/?$/;
const PRODUCT_DETAIL_PATTERN = /^\/products\/([a-z0-9]+)\/?$/;

export function readAppRoute(pathname = window.location.pathname): AppRoute {
  if (/^\/overview\/?$/.test(pathname) || pathname === '/') {
    return { name: 'overview' };
  }

  if (ORDER_CREATE_PATTERN.test(pathname)) {
    return { name: 'order-create' };
  }

  const orderEditMatch = pathname.match(ORDER_EDIT_PATTERN);

  if (orderEditMatch) {
    return { name: 'order-edit', id: orderEditMatch[1] };
  }

  const orderDetailMatch = pathname.match(ORDER_DETAIL_PATTERN);

  if (orderDetailMatch) {
    return { name: 'order-detail', id: orderDetailMatch[1] };
  }

  if (PRODUCT_CREATE_PATTERN.test(pathname)) {
    return { name: 'product-create' };
  }

  const productEditMatch = pathname.match(PRODUCT_EDIT_PATTERN);

  if (productEditMatch) {
    return { name: 'product-edit', id: productEditMatch[1] };
  }

  const productDetailMatch = pathname.match(PRODUCT_DETAIL_PATTERN);

  if (productDetailMatch) {
    return { name: 'product-detail', id: productDetailMatch[1] };
  }

  if (/^\/products\/?$/.test(pathname)) {
    return { name: 'products' };
  }

  if (/^\/inventory\/?$/.test(pathname)) {
    return { name: 'inventory' };
  }

  if (/^\/flash-sales\/?$/.test(pathname)) {
    return { name: 'flash-sales' };
  }

  if (/^\/settings\/?$/.test(pathname)) {
    return { name: 'settings' };
  }

  if (/^\/vouchers\/?$/.test(pathname)) {
    return { name: 'vouchers' };
  }

  if (/^\/customers\/?$/.test(pathname)) {
    return { name: 'customers' };
  }

  if (/^\/banners\/?$/.test(pathname)) {
    return { name: 'banners' };
  }

  if (/^\/returns\/?$/.test(pathname)) {
    return { name: 'returns' };
  }

  if (/^\/reports\/?$/.test(pathname)) {
    return { name: 'reports' };
  }

  if (/^\/profit-calculator\/?$/.test(pathname)) {
    return { name: 'profit-calculator' };
  }

  if (/^\/shopee\/calculator\/?$/.test(pathname)) {
    return { name: 'profit-calculator', tab: 'shopee' };
  }

  if (/^\/tiktok\/calculator\/?$/.test(pathname)) {
    return { name: 'profit-calculator', tab: 'tiktok' };
  }

  if (/^\/try-on\/?$/.test(pathname)) {
    return { name: 'try-on' };
  }

  return { name: 'orders' };
}

export function readAppRouteFromShell(routeKey: AppRouteKey | undefined, pathname = window.location.pathname): AppRoute {
  if (!routeKey) {
    return readAppRoute(pathname);
  }

  if (routeKey === 'shopee-calculator') return { name: 'shopee-calculator' };
  if (routeKey === 'tiktok-calculator') return { name: 'tiktok-calculator' };
  if (routeKey === 'try-on') return { name: 'try-on' };
  if (routeKey === 'profit-calculator') {
    if (/^\/tiktok\/calculator\/?$/.test(pathname)) return { name: 'profit-calculator', tab: 'tiktok' };
    return { name: 'profit-calculator', tab: 'shopee' };
  }

  if (routeKey === 'products') {
    if (PRODUCT_CREATE_PATTERN.test(pathname)) return { name: 'product-create' };

    const productEditMatch = pathname.match(PRODUCT_EDIT_PATTERN);
    if (productEditMatch) return { name: 'product-edit', id: productEditMatch[1] };

    const productDetailMatch = pathname.match(PRODUCT_DETAIL_PATTERN);
    return productDetailMatch ? { name: 'product-detail', id: productDetailMatch[1] } : { name: 'products' };
  }

  if (routeKey === 'inventory') {
    return { name: 'inventory' };
  }

  if (routeKey === 'flash-sales') {
    return { name: 'flash-sales' };
  }

  if (routeKey === 'settings') {
    return { name: 'settings' };
  }

  if (routeKey === 'vouchers') {
    return { name: 'vouchers' };
  }

  if (routeKey === 'customers') {
    return { name: 'customers' };
  }

  if (routeKey === 'banners') {
    return { name: 'banners' };
  }

  if (routeKey === 'returns') {
    return { name: 'returns' };
  }

  if (routeKey === 'reports') {
    return { name: 'reports' };
  }

  if (routeKey === 'overview') {
    return { name: 'overview' };
  }

  if (routeKey === 'order-create') return { name: 'order-create' };

  const orderEditMatch = pathname.match(ORDER_EDIT_PATTERN);
  if (orderEditMatch) return { name: 'order-edit', id: orderEditMatch[1] };

  const orderDetailMatch = pathname.match(ORDER_DETAIL_PATTERN);
  return orderDetailMatch ? { name: 'order-detail', id: orderDetailMatch[1] } : { name: 'orders' };
}

export function buildOverviewPath() {
  return '/overview';
}

export function buildOrderListPath() {
  return '/orders';
}

export function buildOrderCreatePath() {
  return '/orders/create';
}

export function buildOrderEditPath(orderId: string) {
  return `/orders/${orderId}/edit`;
}

export function buildOrderDetailPath(orderId: string) {
  return `/orders/${orderId}`;
}

export function buildProductListPath() {
  return '/products';
}

export function buildProductCreatePath(type?: 'variable') {
  return type === 'variable' ? '/products/create?type=variable' : '/products/create';
}

export function buildProductEditPath(productId: string) {
  return `/products/${productId}/edit`;
}

export function buildProductDetailPath(productId: string) {
  return `/products/${productId}`;
}

export function buildInventoryPath() {
  return '/inventory';
}

export function buildFlashSalesPath() {
  return '/flash-sales';
}

export function buildReturnsPath() {
  return '/returns';
}

export function buildShopeeCalculatorPath() {
  return '/shopee/calculator';
}

export function buildTikTokCalculatorPath() {
  return '/tiktok/calculator';
}

export function buildProfitCalculatorPath() {
  return '/profit-calculator';
}

export function buildTryOnPath() {
  return '/try-on';
}

export function navigateTo(pathname: string) {
  window.history.pushState({}, '', pathname);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
