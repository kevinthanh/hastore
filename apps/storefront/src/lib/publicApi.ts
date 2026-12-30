/** Gọi API công khai từ trình duyệt, qua rewrite trong next.config.ts. */
export async function postPublic<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`/api/public${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => null);
  const result = await response?.json().catch(() => null);

  if (!response?.ok) {
    // Chỉ hiện lời nhắn của các lỗi do khách, lỗi máy chủ dùng câu chung.
    const message = response && response.status < 500 ? result?.message : null;
    throw new Error(message ?? 'Chưa kết nối được máy chủ, bạn vui lòng thử lại.');
  }

  return result as T;
}
