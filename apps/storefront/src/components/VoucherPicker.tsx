'use client';

import { Alert, Button, Empty, Input, Modal, Radio, Spin } from 'antd';
import { useState } from 'react';
import { formatPrice } from '@/lib/format';
import { setVoucherCode, useVoucherCode } from '@/lib/voucher';
import { GiftOutlined } from './icons';
import styles from './VoucherPicker.module.css';

type Voucher = {
  code: string;
  name: string;
  type: 'amount' | 'percent';
  value: number;
  maxDiscount: number | null;
  minOrderTotal: number;
  endsAt: string | null;
};

type Props = {
  /** Tiền hàng của các món đang chọn, 0 khi chưa chọn món nào. */
  subtotal: number;
  discount?: number;
  /** Lý do server không nhận mã đang chọn. */
  error?: string | null;
};

const formatValue = (voucher: Voucher) =>
  voucher.type === 'percent' ? `${voucher.value}%` : formatPrice(voucher.value);

function readBlockReason(voucher: Voucher, subtotal: number) {
  if (!subtotal) return 'Vui lòng chọn sản phẩm trong giỏ hàng để dùng mã này';
  if (subtotal < voucher.minOrderTotal)
    return `Mua thêm ${formatPrice(voucher.minOrderTotal - subtotal)} để dùng mã này`;
  return null;
}

export function VoucherPicker({ subtotal, discount = 0, error }: Props) {
  const code = useVoucherCode();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<{ items?: Voucher[]; error?: string }>({});
  const [picked, setPicked] = useState('');
  const [typed, setTyped] = useState('');
  const [typedError, setTypedError] = useState<string>();

  // Tải lại mỗi lần mở để thấy mã mới và mã vừa hết lượt.
  async function openPicker() {
    setOpen(true);
    setPicked(code);
    setTyped('');
    setTypedError(undefined);
    setList({});

    try {
      const response = await fetch('/api/public/vouchers');
      if (!response.ok) throw new Error();
      setList((await response.json()) as { items: Voucher[] });
    } catch {
      setList({ error: 'Chưa tải được danh sách voucher, bạn vui lòng thử lại.' });
    }
  }

  function applyTyped() {
    const voucher = list.items?.find((item) => item.code === typed.trim().toUpperCase());

    if (!voucher) {
      setTypedError('Mã không tồn tại, đã hết hạn hoặc hết lượt.');
      return;
    }

    const reason = readBlockReason(voucher, subtotal);
    setTypedError(reason ?? undefined);
    if (!reason) setPicked(voucher.code);
  }

  return (
    <>
      <div className={styles.row}>
        <span className={styles.label}>
          <GiftOutlined /> Voucher Hastore
        </span>
        {code ? (
          <span className={error ? styles.invalid : styles.applied}>
            {error ?? (discount ? `${code}: -${formatPrice(discount)}` : code)}
          </span>
        ) : null}
        <Button type="link" onClick={openPicker}>
          {code ? 'Đổi mã' : 'Chọn hoặc nhập mã'}
        </Button>
      </div>

      <Modal
        cancelText="Trở lại"
        okText="Đồng ý"
        onCancel={() => setOpen(false)}
        onOk={() => {
          setVoucherCode(picked);
          setOpen(false);
        }}
        open={open}
        title="Chọn voucher Hastore"
        width={500}
      >
        <div className={styles.typed}>
          <Input
            aria-label="Mã voucher"
            placeholder="Mã voucher"
            maxLength={20}
            value={typed}
            onChange={(event) => setTyped(event.target.value.toUpperCase())}
            onPressEnter={applyTyped}
          />
          <Button disabled={!typed.trim() || !list.items} onClick={applyTyped}>
            Áp dụng
          </Button>
        </div>
        {typedError ? <div className={styles.invalid}>{typedError}</div> : null}

        <div className={styles.list}>
          {list.error ? <Alert type="error" showIcon title={list.error} /> : null}
          {!list.items && !list.error ? <Spin /> : null}
          {list.items && !list.items.length ? <Empty description="Chưa có voucher nào" /> : null}
          {list.items?.map((voucher) => {
            const reason = readBlockReason(voucher, subtotal);

            return (
              <div key={voucher.code}>
                <button
                  type="button"
                  className={styles.voucher}
                  disabled={Boolean(reason)}
                  aria-pressed={picked === voucher.code}
                  onClick={() => setPicked(picked === voucher.code ? '' : voucher.code)}
                >
                  <span className={styles.badge}>
                    <strong>{formatValue(voucher)}</strong>
                    {voucher.code}
                  </span>
                  <span className={styles.detail}>
                    <strong>{voucher.name}</strong>
                    <span>
                      {voucher.maxDiscount ? `Giảm tối đa ${formatPrice(voucher.maxDiscount)}. ` : ''}
                      Đơn tối thiểu {formatPrice(voucher.minOrderTotal)}
                    </span>
                    {voucher.endsAt ? <span>HSD: {new Date(voucher.endsAt).toLocaleDateString('vi-VN')}</span> : null}
                  </span>
                  <Radio checked={picked === voucher.code && !reason} disabled={Boolean(reason)} tabIndex={-1} />
                </button>
                {reason ? <div className={styles.reason}>{reason}</div> : null}
              </div>
            );
          })}
        </div>
      </Modal>
    </>
  );
}
