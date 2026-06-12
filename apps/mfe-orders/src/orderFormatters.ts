export function formatMoney(value: string | number | null | undefined) {
  return Number(value || 0).toLocaleString('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  });
}

export function formatDate(value: string | null | undefined) {
  if (!value) return 'N/A';

  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function joinText(parts: Array<string | null | undefined>, fallback = 'N/A') {
  const value = parts.filter(Boolean).join(', ').trim();
  return value || fallback;
}
