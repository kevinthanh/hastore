export const statusLabels: Record<string, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  shipping: 'Đang giao',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
  returned: 'Hoàn trả',
};

export const statusColors: Record<string, string> = {
  pending: 'orange',
  confirmed: 'cyan',
  shipping: 'blue',
  completed: 'green',
  cancelled: 'red',
  returned: 'purple',
};

/** Trạng thái đích hợp lệ, khớp với ORDER_STATUS_TRANSITIONS ở API. */
export const statusTransitions: Record<string, string[]> = {
  pending: ['confirmed', 'shipping', 'completed', 'cancelled'],
  confirmed: ['pending', 'shipping', 'completed', 'cancelled'],
  shipping: ['completed', 'cancelled', 'returned'],
  completed: ['returned'],
  cancelled: [],
  returned: [],
};

/** Đơn ở các trạng thái này không sửa được thông tin. */
export const lockedOrderStatuses = new Set(['completed', 'cancelled', 'returned']);

/** Chỉ sửa được dòng hàng khi đơn ở các trạng thái này. */
export const itemEditableStatuses = new Set(['pending', 'confirmed']);

export const paymentMethodOptions = [
  { label: 'Tiền mặt khi nhận hàng (COD)', value: 'cod' },
  { label: 'Chuyển khoản', value: 'bank_transfer' },
  { label: 'Tiền mặt tại cửa hàng', value: 'cash' },
  { label: 'Ví điện tử', value: 'ewallet' },
];

export const paymentMethodLabels: Record<string, string> = Object.fromEntries(
  paymentMethodOptions.map((option) => [option.value, option.label]),
);

export const channelOptions = [
  { label: 'Bán trực tiếp', value: 'manual' },
  { label: 'Web', value: 'web' },
  { label: 'Facebook', value: 'facebook' },
  { label: 'Zalo', value: 'zalo' },
  { label: 'TikTok', value: 'tiktok' },
  { label: 'Shopee', value: 'shopee' },
  { label: 'Khác', value: 'other' },
];

export const channelLabels: Record<string, string> = Object.fromEntries(channelOptions.map((option) => [option.value, option.label]));

export const deliveryMethodOptions = [
  { label: 'Đẩy qua hãng vận chuyển', value: 'carrier' },
  { label: 'Đẩy vận chuyển ngoài', value: 'external' },
  { label: 'Khách nhận tại cửa hàng', value: 'store_pickup' },
  { label: 'Giao hàng sau', value: 'deliver_later' },
];

export const deliveryMethodLabels: Record<string, string> = Object.fromEntries(
  deliveryMethodOptions.map((option) => [option.value, option.label]),
);
