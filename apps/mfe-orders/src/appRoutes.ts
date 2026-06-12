export type AppRoute =
  | { name: 'overview' }
  | { name: 'orders' }
  | { name: 'order-detail'; id: number }
  | { name: 'products' }
  | { name: 'product-detail'; id: number }
  | { name: 'flash-sales' }
  | { name: 'reports' }
  | { name: 'profit-calculator'; tab?: 'shopee' | 'tiktok' }
  | { name: 'shopee-connect' }
  | { name: 'shopee-calculator' }
  | { name: 'shopee-flash-sale' }
  | { name: 'tiktok-calculator' };

export type AppRouteKey =
  | 'overview'
  | 'orders'
  | 'products'
  | 'flash-sales'
  | 'reports'
  | 'profit-calculator'
  | 'shopee-connect'
  | 'shopee-calculator'
  | 'shopee-flash-sale'
  | 'tiktok-calculator';

export function readAppRoute(pathname = window.location.pathname): AppRoute {
  if (/^\/overview\/?$/.test(pathname) || pathname === '/') {
    return { name: 'overview' };
  }

  const orderDetailMatch = pathname.match(/^\/orders\/(\d+)\/?$/);

  if (orderDetailMatch) {
    return { name: 'order-detail', id: Number(orderDetailMatch[1]) };
  }

  const productDetailMatch = pathname.match(/^\/products\/(\d+)\/?$/);

  if (productDetailMatch) {
    return { name: 'product-detail', id: Number(productDetailMatch[1]) };
  }

  if (/^\/products\/?$/.test(pathname)) {
    return { name: 'products' };
  }

  if (/^\/flash-sales\/?$/.test(pathname)) {
    return { name: 'flash-sales' };
  }

  if (/^\/reports\/?$/.test(pathname)) {
    return { name: 'reports' };
  }

  if (/^\/profit-calculator\/?$/.test(pathname)) {
    return { name: 'profit-calculator' };
  }

  if (/^\/shopee\/flash-sale\/?$/.test(pathname)) {
    return { name: 'shopee-flash-sale' };
  }

  if (/^\/shopee\/calculator\/?$/.test(pathname)) {
    return { name: 'profit-calculator', tab: 'shopee' };
  }

  if (/^\/tiktok\/calculator\/?$/.test(pathname)) {
    return { name: 'profit-calculator', tab: 'tiktok' };
  }

  if (/^\/shopee/.test(pathname)) {
    return { name: 'shopee-connect' };
  }

  return { name: 'orders' };
}

export function readAppRouteFromShell(routeKey: AppRouteKey | undefined, pathname = window.location.pathname): AppRoute {
  if (!routeKey) {
    return readAppRoute(pathname);
  }

  if (routeKey === 'shopee-connect') return { name: 'shopee-connect' };
  if (routeKey === 'shopee-calculator') return { name: 'shopee-calculator' };
  if (routeKey === 'shopee-flash-sale') return { name: 'shopee-flash-sale' };
  if (routeKey === 'tiktok-calculator') return { name: 'tiktok-calculator' };
  if (routeKey === 'profit-calculator') {
    if (/^\/tiktok\/calculator\/?$/.test(pathname)) return { name: 'profit-calculator', tab: 'tiktok' };
    return { name: 'profit-calculator', tab: 'shopee' };
  }

  if (routeKey === 'products') {
    const productDetailMatch = pathname.match(/^\/products\/(\d+)\/?$/);
    return productDetailMatch ? { name: 'product-detail', id: Number(productDetailMatch[1]) } : { name: 'products' };
  }

  if (routeKey === 'flash-sales') {
    return { name: 'flash-sales' };
  }

  if (routeKey === 'reports') {
    return { name: 'reports' };
  }

  if (routeKey === 'overview') {
    return { name: 'overview' };
  }

  const orderDetailMatch = pathname.match(/^\/orders\/(\d+)\/?$/);
  return orderDetailMatch ? { name: 'order-detail', id: Number(orderDetailMatch[1]) } : { name: 'orders' };
}

export function buildOverviewPath() {
  return '/overview';
}

export function buildOrderListPath() {
  return '/orders';
}

export function buildOrderDetailPath(orderId: number) {
  return `/orders/${orderId}`;
}

export function buildProductListPath() {
  return '/products';
}

export function buildProductDetailPath(productId: number) {
  return `/products/${productId}`;
}

export function buildFlashSalesPath() {
  return '/flash-sales';
}

export function buildShopeeConnectPath() {
  return '/shopee/connect';
}

export function buildShopeeFlashSalePath() {
  return '/shopee/flash-sale';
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

export function navigateTo(pathname: string) {
  window.history.pushState({}, '', pathname);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
