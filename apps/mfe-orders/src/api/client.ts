export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';

export const SESSION_INVALID_MESSAGE = 'Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.';
export const SESSION_EXPIRED_MESSAGE = 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export type ApiRequestOptions = {
  accessToken: string;
  onAuthExpired?: () => void;
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  fallbackError?: string;
};

export async function apiRequest<T>(path: string, options: ApiRequestOptions): Promise<T> {
  const { accessToken, onAuthExpired, method = 'GET', body, fallbackError = 'Yêu cầu thất bại' } = options;

  const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (response.status === 401) {
    onAuthExpired?.();
    throw new ApiError(SESSION_EXPIRED_MESSAGE, 401);
  }

  if (!response.ok) {
    throw new ApiError(await readResponseError(response, `${fallbackError} (${response.status})`), response.status);
  }

  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export function readRequestError(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

async function readResponseError(response: Response, fallback: string) {
  try {
    const data = (await response.json()) as { message?: unknown };
    return typeof data.message === 'string' && data.message.trim() ? data.message.trim() : fallback;
  } catch {
    return fallback;
  }
}

export type UploadedImage = {
  url: string;
  fileName: string;
  size: number;
};

/** Upload một ảnh (multipart). `url` là đường dẫn tương đối (/uploads/...) để lưu vào imageUrl. */
export async function uploadImage(file: File, options: Pick<ApiRequestOptions, 'accessToken' | 'onAuthExpired'>): Promise<UploadedImage> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_BASE_URL}/api/uploads/images`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${options.accessToken}` },
    body: formData,
  });

  if (response.status === 401) {
    options.onAuthExpired?.();
    throw new ApiError(SESSION_EXPIRED_MESSAGE, 401);
  }

  if (!response.ok) {
    throw new ApiError(await readResponseError(response, `Không upload được ảnh (${response.status})`), response.status);
  }

  return (await response.json()) as UploadedImage;
}

/** Ảnh upload lưu dạng /uploads/...; ghép với API_BASE_URL khi hiển thị. */
export function resolveAssetUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  return url.startsWith('/') ? `${API_BASE_URL}${url}` : url;
}
