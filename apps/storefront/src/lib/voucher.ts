'use client';

import { createLocalStore } from './localStore';

/** Mã khách đang chọn, dùng chung cho giỏ hàng và trang thanh toán. */
const store = createLocalStore<string>('hastore-voucher', '', (value) => typeof value === 'string');

export const useVoucherCode = store.useValue;
export const setVoucherCode = store.write;
