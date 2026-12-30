'use client';

import { Alert, Button, Checkbox, Empty, InputNumber, Popconfirm, Select, Spin } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { DeleteOutlined, MinusOutlined, PlusOutlined } from '@/components/icons';
import { VoucherPicker } from '@/components/VoucherPicker';
import {
  changeVariation,
  isSameItem,
  MAX_QUANTITY,
  removeFromCart,
  setQuantity,
  setSelected,
  useCart,
} from '@/lib/cart';
import { addFavorites } from '@/lib/favorites';
import { formatPrice } from '@/lib/format';
import { productPath } from '@/lib/paths';
import { useQuote } from '@/lib/useQuote';
import { useVoucherCode } from '@/lib/voucher';
import styles from './page.module.css';

export function CartView() {
  const router = useRouter();
  const cart = useCart();
  const { quote, lines, stale, error, refresh } = useQuote(cart);
  const voucherCode = useVoucherCode();
  // Giảm giá chỉ tính trên các món đang chọn.
  const picked = useQuote(
    voucherCode ? cart.filter((item) => item.selected && !lines.find((line) => isSameItem(line, item))?.error) : [],
    voucherCode,
  );

  if (!cart.length) {
    return (
      <div className={`card ${styles.empty}`}>
        <Empty description="Giỏ hàng đang trống">
          <Button type="primary" href="/tim-kiem">
            Xem sản phẩm
          </Button>{' '}
          <Button href="/da-thich">Sản phẩm đã thích</Button>
        </Empty>
      </div>
    );
  }

  if (!quote) {
    return (
      <div className={`card ${styles.empty}`}>
        {error ? (
          <Alert type="error" showIcon title={error} action={<Button onClick={refresh}>Thử lại</Button>} />
        ) : (
          <Spin />
        )}
      </div>
    );
  }

  // Dòng lỗi (hết hàng, ngừng bán) không chọn mua được.
  const buyable = lines.filter((line) => !line.error);
  const chosen = buyable.filter((line) => line.selected);
  const invalid = lines.filter((line) => line.error);
  const ticked = cart.filter((item) => item.selected);
  const allChosen = buyable.length > 0 && chosen.length === buyable.length;
  const subtotal = chosen.reduce((sum, line) => sum + (line.unitPrice ?? 0) * line.quantity, 0);
  const applied = chosen.length && voucherCode && !picked.stale ? picked.quote : undefined;
  const discount = applied?.discount ?? 0;

  const selectAll = (
    <Checkbox
      aria-label="Chọn tất cả"
      checked={allChosen}
      indeterminate={!allChosen && chosen.length > 0}
      disabled={!buyable.length}
      onChange={(event) => setSelected(buyable, event.target.checked)}
    />
  );

  return (
    <div className={styles.cart}>
      <h1 className={styles.srOnly}>Giỏ hàng</h1>
      <div className={`card ${styles.row} ${styles.head}`}>
        {selectAll}
        <span>Sản phẩm</span>
        <span>Đơn giá</span>
        <span>Số lượng</span>
        <span>Số tiền</span>
        <span>Thao tác</span>
      </div>

      <ul className={`card ${styles.lines}`}>
        {lines.map((line) => (
          <li key={`${line.productId}:${line.variationId}`} className={`${styles.row} ${styles.line}`}>
            <Checkbox
              aria-label={`Chọn ${line.name}`}
              checked={!line.error && line.selected}
              disabled={Boolean(line.error)}
              onChange={(event) => setSelected([line], event.target.checked)}
            />
            <div className={styles.product}>
              <div className={styles.thumb}>{line.imageUrl ? <img src={line.imageUrl} alt="" /> : null}</div>
              <div className={styles.info}>
                {line.slug ? (
                  <Link className={styles.name} href={productPath(line.slug)}>
                    {line.name}
                  </Link>
                ) : (
                  <span className={styles.name}>{line.name}</span>
                )}
                {line.options.length ? (
                  <label className={styles.variation}>
                    Phân loại hàng:
                    <Select
                      size="small"
                      popupMatchSelectWidth={false}
                      value={line.variationId}
                      options={line.options.map((option) => ({
                        value: option.id,
                        label: option.inStock ? option.name : `${option.name} (hết hàng)`,
                        disabled: !option.inStock,
                      }))}
                      onChange={(value) => value && changeVariation(line, value)}
                    />
                  </label>
                ) : null}
                {line.error && !stale ? <div className={styles.error}>{line.error}</div> : null}
              </div>
            </div>
            <span className={styles.unit}>{formatPrice(line.unitPrice)}</span>
            <div className={styles.quantity}>
              <Button
                aria-label={`Giảm số lượng ${line.name}`}
                icon={<MinusOutlined />}
                disabled={line.quantity <= 1}
                onClick={() => setQuantity(line, line.quantity - 1)}
              />
              <InputNumber
                aria-label={`Số lượng ${line.name}`}
                controls={false}
                min={1}
                max={MAX_QUANTITY}
                precision={0}
                value={line.quantity}
                onChange={(value) => value && setQuantity(line, value)}
              />
              <Button
                aria-label={`Tăng số lượng ${line.name}`}
                icon={<PlusOutlined />}
                disabled={line.quantity >= MAX_QUANTITY}
                onClick={() => setQuantity(line, line.quantity + 1)}
              />
            </div>
            <span className={styles.amount}>{formatPrice((line.unitPrice ?? 0) * line.quantity)}</span>
            <div className={styles.actions}>
              <Button
                aria-label={`Xóa ${line.name}`}
                icon={<DeleteOutlined />}
                type="text"
                onClick={() => removeFromCart([line])}
              >
                Xóa
              </Button>
              {line.slug ? (
                <Link className={styles.similar} href={`${productPath(line.slug)}#tuong-tu`}>
                  Sản phẩm tương tự
                </Link>
              ) : null}
            </div>
          </li>
        ))}
      </ul>

      <div className={`card ${styles.bar}`}>
        {error ? (
          <Alert type="error" showIcon title={error} action={<Button onClick={refresh}>Thử lại</Button>} />
        ) : null}
        <div className={styles.voucher}>
          <VoucherPicker subtotal={subtotal} discount={discount} error={applied?.voucherError} />
        </div>
        <div className={styles.barRow}>
          <label className={styles.selectAll}>
            {selectAll} Chọn tất cả ({buyable.length})
          </label>
          <Popconfirm
            cancelText="Không"
            okText="Xóa"
            title={`Xóa ${ticked.length} sản phẩm đã chọn?`}
            disabled={!ticked.length}
            onConfirm={() => removeFromCart(cart.filter((item) => ticked.some((other) => isSameItem(item, other))))}
          >
            <Button type="text" disabled={!ticked.length}>
              Xóa
            </Button>
          </Popconfirm>
          <Button
            type="text"
            className={styles.favorite}
            disabled={!ticked.length}
            onClick={() => {
              addFavorites(ticked);
              removeFromCart(ticked);
            }}
          >
            Lưu vào mục Đã thích
          </Button>
          <Link href="/da-thich">Xem mục Đã thích</Link>
          {invalid.length ? (
            <Button type="text" onClick={() => removeFromCart(invalid)}>
              Bỏ sản phẩm không mua được
            </Button>
          ) : null}
          <div className={styles.checkout}>
            <span>
              Tổng cộng ({chosen.length} sản phẩm):{' '}
              <strong className={styles.total}>{formatPrice(subtotal - discount)}</strong>
            </span>
            <Button
              type="primary"
              size="large"
              className={styles.buy}
              disabled={!chosen.length || stale || Boolean(error)}
              onClick={() => router.push('/thanh-toan')}
            >
              Mua hàng
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
