export const PHONE_RULES = [
  { required: true, message: 'Nhập số điện thoại' },
  { pattern: /^\s*(\+?84|0)(?:[\s.-]?\d){9}\s*$/, message: 'Số điện thoại không hợp lệ' },
];
