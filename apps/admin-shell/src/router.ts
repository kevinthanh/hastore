export type AdminRouteKey =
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

export function readAdminRoute(pathname = window.location.pathname): AdminRouteKey {
  if (pathname.startsWith('/overview') || pathname === '/') {
    return 'overview';
  }

  if (pathname.startsWith('/products')) {
    return 'products';
  }

  if (pathname.startsWith('/flash-sales')) {
    return 'flash-sales';
  }

  if (pathname.startsWith('/reports')) {
    return 'reports';
  }

  if (pathname.startsWith('/profit-calculator')) {
    return 'profit-calculator';
  }

  if (pathname.startsWith('/shopee/flash-sale')) {
    return 'shopee-flash-sale';
  }

  if (pathname.startsWith('/shopee/calculator')) {
    return 'profit-calculator';
  }

  if (pathname.startsWith('/tiktok/calculator')) {
    return 'profit-calculator';
  }

  if (pathname.startsWith('/shopee')) {
    return 'shopee-connect';
  }

  return 'orders';
}

export function navigateTo(pathname: string) {
  window.history.pushState({}, '', pathname);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
