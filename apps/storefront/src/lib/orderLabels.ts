export const statusLabels: Record<string, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  shipping: 'Đang giao',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
  returned: 'Hoàn trả',
};

export const paymentLabels: Record<string, string> = {
  cod: 'Tiền mặt khi nhận hàng (COD)',
  bank_transfer: 'Chuyển khoản',
};

export const formatShippingFee = (fee: number | null, format: (value: number) => string) => {
  if (fee === null) return 'Shop sẽ báo khi xác nhận';
  return fee === 0 ? 'Miễn phí' : format(fee);
};
