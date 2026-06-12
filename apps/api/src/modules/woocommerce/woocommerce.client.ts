import type {
  WooOrder,
  WooProduct,
  WooProductUpdatePayload,
  WooProductVariation,
  WooProductVariationUpdatePayload,
} from './woocommerce.types.js';

type WooCommerceClientOptions = {
  baseUrl: string;
  consumerKey: string;
  consumerSecret: string;
};

export type ListWooOrdersParams = {
  page?: number;
  perPage?: number;
  status?: string;
  after?: string;
  before?: string;
  /** ISO 8601 UTC. Chỉ lấy đơn có date_modified sau mốc này (WooCommerce >= 5.8). */
  modifiedAfter?: string;
};

export type ListWooProductsParams = {
  page?: number;
  perPage?: number;
  status?: string;
  search?: string;
  sku?: string;
};

export type ListWooProductVariationsParams = {
  page?: number;
  perPage?: number;
  status?: string;
};

export class WooCommerceRequestError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly responseBody: string,
  ) {
    super(message);
  }
}

export class WooCommerceClient {
  private readonly baseUrl: string;
  private readonly authHeader: string;

  constructor(options: WooCommerceClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.authHeader = `Basic ${Buffer.from(`${options.consumerKey}:${options.consumerSecret}`).toString('base64')}`;
  }

  async listOrders(params: ListWooOrdersParams = {}): Promise<WooOrder[]> {
    const url = new URL('/wp-json/wc/v3/orders', this.baseUrl);

    url.searchParams.set('page', String(params.page ?? 1));
    url.searchParams.set('per_page', String(params.perPage ?? 50));
    url.searchParams.set('orderby', 'date');
    url.searchParams.set('order', 'desc');

    if (params.status) {
      url.searchParams.set('status', params.status);
    }

    if (params.after) {
      url.searchParams.set('after', params.after);
    }

    if (params.before) {
      url.searchParams.set('before', params.before);
    }

    if (params.modifiedAfter) {
      url.searchParams.set('modified_after', params.modifiedAfter);
      // Mốc thời gian gửi đi là UTC nên yêu cầu WooCommerce so sánh theo GMT.
      url.searchParams.set('dates_are_gmt', 'true');
    }

    const response = await fetch(url, {
      headers: {
        Authorization: this.authHeader,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`WooCommerce orders request failed: ${response.status} ${body}`);
    }

    return (await response.json()) as WooOrder[];
  }

  async listProducts(params: ListWooProductsParams = {}): Promise<WooProduct[]> {
    const url = new URL('/wp-json/wc/v3/products', this.baseUrl);

    url.searchParams.set('page', String(params.page ?? 1));
    url.searchParams.set('per_page', String(params.perPage ?? 50));
    url.searchParams.set('orderby', 'date');
    url.searchParams.set('order', 'desc');

    if (params.status) {
      url.searchParams.set('status', params.status);
    }

    if (params.search) {
      url.searchParams.set('search', params.search);
    }

    if (params.sku) {
      url.searchParams.set('sku', params.sku);
    }

    const response = await fetch(url, {
      headers: {
        Authorization: this.authHeader,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`WooCommerce products request failed: ${response.status} ${body}`);
    }

    return (await response.json()) as WooProduct[];
  }

  async getProduct(wooProductId: number): Promise<WooProduct> {
    const url = new URL(`/wp-json/wc/v3/products/${wooProductId}`, this.baseUrl);

    const response = await fetch(url, {
      headers: {
        Authorization: this.authHeader,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      const body = await response.text();
      throw new WooCommerceRequestError(`WooCommerce product request failed: ${response.status}`, response.status, body);
    }

    return (await response.json()) as WooProduct;
  }

  async listProductVariations(wooProductId: number, params: ListWooProductVariationsParams = {}): Promise<WooProductVariation[]> {
    const url = new URL(`/wp-json/wc/v3/products/${wooProductId}/variations`, this.baseUrl);

    url.searchParams.set('page', String(params.page ?? 1));
    url.searchParams.set('per_page', String(params.perPage ?? 100));
    url.searchParams.set('orderby', 'menu_order');
    url.searchParams.set('order', 'asc');

    if (params.status) {
      url.searchParams.set('status', params.status);
    }

    const response = await fetch(url, {
      headers: {
        Authorization: this.authHeader,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      const body = await response.text();
      throw new WooCommerceRequestError(`WooCommerce product variations request failed: ${response.status}`, response.status, body);
    }

    return (await response.json()) as WooProductVariation[];
  }

  async updateProduct(wooProductId: number, payload: WooProductUpdatePayload): Promise<WooProduct> {
    const url = new URL(`/wp-json/wc/v3/products/${wooProductId}`, this.baseUrl);

    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: this.authHeader,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new WooCommerceRequestError(`WooCommerce product update failed: ${response.status}`, response.status, body);
    }

    return (await response.json()) as WooProduct;
  }

  async updateProductVariation(
    wooProductId: number,
    wooVariationId: number,
    payload: WooProductVariationUpdatePayload,
  ): Promise<WooProductVariation> {
    const url = new URL(`/wp-json/wc/v3/products/${wooProductId}/variations/${wooVariationId}`, this.baseUrl);

    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: this.authHeader,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new WooCommerceRequestError(`WooCommerce product variation update failed: ${response.status}`, response.status, body);
    }

    return (await response.json()) as WooProductVariation;
  }

  async updateOrder(wooOrderId: number, payload: Partial<Pick<WooOrder, 'status'>>): Promise<WooOrder> {
    const url = new URL(`/wp-json/wc/v3/orders/${wooOrderId}`, this.baseUrl);

    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: this.authHeader,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const body = await response.text();
      throw new WooCommerceRequestError(`WooCommerce order update failed: ${response.status}`, response.status, body);
    }

    return (await response.json()) as WooOrder;
  }
}
