'use client';

import { Alert, Button, Empty, Input, Result, Spin } from 'antd';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { VoucherPicker } from '@/components/VoucherPicker';
import { useAddresses } from '@/lib/addresses';
import { removeFromCart, useCart, type CartItem } from '@/lib/cart';
import type { Customer } from '@/lib/customer';
import { formatPrice } from '@/lib/format';
import { formatShippingFee, paymentLabels } from '@/lib/orderLabels';
import { postPublic } from '@/lib/publicApi';
import { useQuote, type Quote, type QuoteLine } from '@/lib/useQuote';
import { setVoucherCode, useVoucherCode } from '@/lib/voucher';
import { AddressSection, formatAddress, type Dialog } from './AddressSection';
import styles from './page.module.css';

export function CheckoutView({ customer }: { customer?: Customer }) {
  const items = useCart().filter((item) => item.selected);
  const voucherCode = useVoucherCode();
  const { quote, lines, stale, error, refresh } = useQuote(items, voucherCode);
  const [placedOrder, setPlacedOrder] = useState<{ number: string; total: number }>();

  if (placedOrder) {
    return (
      <div className="card">
        <Result
          status="success"
          title={`Đặt hàng thành công, mã đơn ${placedOrder.number}`}
          subTitle={`Tổng tiền ${formatPrice(placedOrder.total)}. Shop sẽ gọi cho bạn để xác nhận. Hãy lưu mã đơn để tra cứu.`}
          extra={[
            <Button key="lookup" type="primary" href="/tra-cuu-don-hang">
              Tra cứu đơn hàng
            </Button>,
            <Button key="home" href="/">
              Tiếp tục mua sắm
            </Button>,
          ]}
        />
      </div>
    );
  }

  if (!items.length) {
    return (
      <div className={`card ${styles.empty}`}>
        <Empty description="Bạn chưa chọn sản phẩm nào để thanh toán">
          <Button type="primary" href="/gio-hang">
            Về giỏ hàng
          </Button>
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

  return (
    <CheckoutForm
      customer={customer}
      items={items}
      lines={lines}
      quote={quote}
      stale={stale}
      quoteError={error}
      voucherCode={voucherCode}
      refresh={refresh}
      onPlaced={setPlacedOrder}
    />
  );
}

type FormProps = {
  customer?: Customer;
  items: CartItem[];
  lines: QuoteLine[];
  quote: Quote;
  stale: boolean;
  quoteError?: string;
  voucherCode: string;
  refresh: () => void;
  onPlaced: (order: { number: string; total: number }) => void;
};

/** Chỉ dựng sau khi có báo giá, lúc đó sổ địa chỉ trong trình duyệt đã đọc được. */
function CheckoutForm({ customer, items, lines, quote, stale, quoteError, voucherCode, refresh, onPlaced }: FormProps) {
  const addresses = useAddresses(customer?.phone ?? '');
  const [addressId, setAddressId] = useState<string>();
  const address =
    addresses.find((item) => item.id === addressId) ?? addresses.find((item) => item.isDefault) ?? addresses[0];
  // Chưa có địa chỉ nào thì mở sẵn hộp thoại nhập.
  const [dialog, setDialog] = useState<Dialog>(() => (addresses.length ? { type: 'closed' } : { type: 'form' }));
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('cod');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string>();
  // Giữ nguyên khi gửi lại do lỗi mạng, để server không tạo hai đơn.
  const requestId = useRef<string>(undefined);

  const listTotal = lines.reduce((sum, line) => sum + line.regularPrice * line.quantity, 0);
  const productDiscount = listTotal - quote.subtotal;

  async function handleOrder() {
    if (!address) {
      setDialog({ type: 'form' });
      return;
    }

    setSubmitting(true);
    setSubmitError(undefined);
    requestId.current ??= `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    try {
      const order = await postPublic<{ number: string; total: number }>('/orders', {
        customerName: address.name,
        phone: address.phone,
        address: formatAddress(address),
        note,
        paymentMethod,
        items,
        voucherCode,
        expectedTotal: quote.total,
        requestId: requestId.current,
      });
      onPlaced(order);
      // Món chưa chọn vẫn nằm lại trong giỏ.
      removeFromCart(items);
      setVoucherCode('');
      window.scrollTo({ top: 0 });
    } catch (requestError) {
      setSubmitError((requestError as Error).message);
      // Giá hoặc tồn kho có thể vừa đổi.
      refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.checkout}>
      <h1 className={styles.srOnly}>Thanh toán</h1>
      <AddressSection
        addresses={addresses}
        selected={address}
        onSelect={setAddressId}
        customer={customer}
        dialog={dialog}
        onDialog={setDialog}
      />

      <section className={`card ${styles.block}`}>
        <div className={`${styles.line} ${styles.head}`}>
          <h2 className={styles.title}>Sản phẩm</h2>
          <span>Đơn giá</span>
          <span>Số lượng</span>
          <span>Thành tiền</span>
        </div>
        <ul className={styles.lines}>
          {lines.map((line) => (
            <li key={`${line.productId}:${line.variationId}`} className={styles.line}>
              <div className={styles.product}>
                <div className={styles.thumb}>{line.imageUrl ? <img src={line.imageUrl} alt="" /> : null}</div>
                <div>
                  <div className={styles.name}>{line.name}</div>
                  {line.variationName ? <div className={styles.muted}>Loại: {line.variationName}</div> : null}
                  {line.error && !stale ? <div className={styles.error}>{line.error}</div> : null}
                </div>
              </div>
              <span className={styles.unit}>
                {formatPrice(line.unitPrice)}
                {line.unitPrice !== null && line.regularPrice > line.unitPrice ? (
                  <s>{formatPrice(line.regularPrice)}</s>
                ) : null}
              </span>
              <span className={styles.count}>x {line.quantity}</span>
              <strong className={styles.amount}>{formatPrice(line.lineTotal)}</strong>
            </li>
          ))}
        </ul>
        <Link href="/gio-hang">Sửa giỏ hàng</Link>

        <div className={styles.extra}>
          <label className={styles.note}>
            Lời nhắn:
            <Input
              maxLength={500}
              placeholder="Lưu ý cho shop"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          </label>
          <div className={styles.shipping}>
            <span>Phương thức vận chuyển:</span>
            <strong>Giao hàng tiêu chuẩn</strong>
            <span className={styles.fee}>{formatShippingFee(quote.shippingFee, formatPrice)}</span>
          </div>
        </div>
      </section>

      <section className={`card ${styles.block}`}>
        <VoucherPicker subtotal={quote.subtotal} discount={quote.discount} error={quote.voucherError} />
        {quote.voucherError ? (
          <div className={styles.right}>
            <Button type="link" onClick={() => setVoucherCode('')}>
              Bỏ mã này
            </Button>
          </div>
        ) : null}
      </section>

      <section className={`card ${styles.block}`}>
        <div className={styles.payment}>
          <h2 className={styles.title}>Phương thức thanh toán</h2>
          <div className={styles.methods}>
            {Object.entries(paymentLabels).map(([value, label]) => (
              <Button
                key={value}
                aria-pressed={paymentMethod === value}
                className={paymentMethod === value ? styles.picked : undefined}
                onClick={() => setPaymentMethod(value)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>
        {paymentMethod === 'bank_transfer' ? (
          <p className={styles.muted}>Shop sẽ gửi thông tin chuyển khoản khi gọi xác nhận đơn.</p>
        ) : null}

        <dl className={styles.summary}>
          <dt>Tổng tiền hàng</dt>
          <dd>{formatPrice(listTotal)}</dd>
          <dt>Phí vận chuyển</dt>
          <dd>{formatShippingFee(quote.shippingFee, formatPrice)}</dd>
          {productDiscount > 0 ? (
            <>
              <dt>Ưu đãi sản phẩm</dt>
              <dd>-{formatPrice(productDiscount)}</dd>
            </>
          ) : null}
          {quote.discount ? (
            <>
              <dt>Voucher giảm giá</dt>
              <dd>-{formatPrice(quote.discount)}</dd>
            </>
          ) : null}
          <dt>Tổng thanh toán</dt>
          <dd className={styles.total}>{formatPrice(quote.total)}</dd>
        </dl>

        {submitError || quoteError ? (
          <Alert className={styles.alert} type="error" showIcon title={submitError ?? quoteError} />
        ) : null}
        <div className={styles.right}>
          <Button
            type="primary"
            size="large"
            className={styles.order}
            disabled={lines.some((line) => line.error) || Boolean(quote.voucherError) || Boolean(quoteError)}
            loading={submitting || stale}
            onClick={handleOrder}
          >
            Đặt hàng
          </Button>
        </div>
      </section>
    </div>
  );
}
