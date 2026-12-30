'use client';

import { Alert, Button, Empty, Form, Input, InputNumber, Radio, Result, Spin } from 'antd';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { DeleteOutlined } from '@/components/icons';
import { clearCart, isSameItem, MAX_QUANTITY, removeFromCart, setQuantity, useCart, type CartItem } from '@/lib/cart';
import type { Customer } from '@/lib/customer';
import { formatPrice } from '@/lib/format';
import { formatShippingFee, paymentLabels } from '@/lib/orderLabels';
import { productPath } from '@/lib/paths';
import { postPublic } from '@/lib/publicApi';
import styles from './page.module.css';

type QuoteLine = CartItem & {
  slug: string | null;
  name: string;
  variationName: string | null;
  imageUrl: string | null;
  unitPrice: number | null;
  lineTotal: number;
  error: string | null;
};

type Quote = { items: QuoteLine[]; subtotal: number; shippingFee: number | null; total: number };

type CheckoutForm = { customerName: string; phone: string; address: string; note?: string; paymentMethod: string };

export function CartView({ customer }: { customer?: Customer }) {
  const cart = useCart();
  const cartKey = JSON.stringify(cart);
  const [quoteState, setQuoteState] = useState<{ key: string; quote?: Quote; error?: string }>({ key: '' });
  const [reload, setReload] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string>();
  const [placedOrder, setPlacedOrder] = useState<{ number: string; total: number }>();
  // Giữ nguyên khi gửi lại do lỗi mạng, để server không tạo hai đơn.
  const requestId = useRef<string>(undefined);

  useEffect(() => {
    const items = JSON.parse(cartKey) as CartItem[];
    if (!items.length) return;

    let active = true;
    postPublic<Quote>('/cart/quote', { items })
      .then((quote) => active && setQuoteState({ key: cartKey, quote }))
      .catch((error: Error) => active && setQuoteState({ key: cartKey, error: error.message }));

    return () => {
      active = false;
    };
  }, [cartKey, reload]);

  const { quote } = quoteState;
  const stale = quoteState.key !== cartKey;
  const hasInvalidLine = quote?.items.some((line) => line.error) ?? false;

  async function handleSubmit(values: CheckoutForm) {
    if (!quote) return;
    setSubmitting(true);
    setSubmitError(undefined);
    requestId.current ??= `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    try {
      const order = await postPublic<{ number: string; total: number }>('/orders', {
        ...values,
        items: cart,
        expectedTotal: quote.total,
        requestId: requestId.current,
      });
      setPlacedOrder(order);
      requestId.current = undefined;
      clearCart();
      window.scrollTo({ top: 0 });
    } catch (error) {
      setSubmitError((error as Error).message);
      // Giá hoặc tồn kho có thể vừa đổi.
      setReload((value) => value + 1);
    } finally {
      setSubmitting(false);
    }
  }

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

  if (!cart.length) {
    return (
      <div className={`card ${styles.empty}`}>
        <Empty description="Giỏ hàng đang trống">
          <Button type="primary" href="/tim-kiem">
            Xem sản phẩm
          </Button>
        </Empty>
      </div>
    );
  }

  if (!quote) {
    return (
      <div className={`card ${styles.empty}`}>
        {quoteState.error ? (
          <Alert
            type="error"
            showIcon
            title={quoteState.error}
            action={<Button onClick={() => setReload((value) => value + 1)}>Thử lại</Button>}
          />
        ) : (
          <Spin />
        )}
      </div>
    );
  }

  // Vẽ theo giỏ hiện tại, lấy giá từ lần tính gần nhất.
  const lines = cart.flatMap((item) => {
    const line = quote.items.find((candidate) => isSameItem(candidate, item));
    return line ? [{ ...line, quantity: item.quantity }] : [];
  });

  return (
    <div className={styles.layout}>
      <section className={`card ${styles.panel}`}>
        <h1 className={styles.title}>Giỏ hàng</h1>
        <ul className={styles.lines}>
          {lines.map((line) => (
            <li key={`${line.productId}:${line.variationId}`} className={styles.line}>
              <div className={styles.thumb}>{line.imageUrl ? <img src={line.imageUrl} alt="" /> : null}</div>
              <div className={styles.lineInfo}>
                {line.slug ? <Link href={productPath(line.slug)}>{line.name}</Link> : <span>{line.name}</span>}
                {line.variationName ? <div className={styles.muted}>{line.variationName}</div> : null}
                <div className={styles.price}>{formatPrice(line.unitPrice)}</div>
                {line.error && !stale ? <div className={styles.error}>{line.error}</div> : null}
                <div className={styles.controls}>
                  <InputNumber
                    aria-label={`Số lượng ${line.name}`}
                    min={1}
                    max={MAX_QUANTITY}
                    precision={0}
                    value={line.quantity}
                    onChange={(value) => value && setQuantity(line, value)}
                  />
                  <Button
                    aria-label={`Xóa ${line.name}`}
                    icon={<DeleteOutlined />}
                    type="text"
                    onClick={() => removeFromCart(line)}
                  />
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className={`card ${styles.panel}`}>
        <h2 className={styles.title}>Thông tin nhận hàng</h2>
        <Form<CheckoutForm>
          layout="vertical"
          requiredMark={false}
          initialValues={{ paymentMethod: 'cod', customerName: customer?.name, phone: customer?.phone }}
          onFinish={handleSubmit}
        >
          <Form.Item
            label="Họ và tên"
            name="customerName"
            rules={[{ required: true, whitespace: true, message: 'Nhập họ tên' }]}
          >
            <Input autoComplete="name" maxLength={100} />
          </Form.Item>
          <Form.Item
            label="Số điện thoại"
            name="phone"
            rules={[
              { required: true, message: 'Nhập số điện thoại' },
              { pattern: /^\s*(\+?84|0)(?:[\s.-]?\d){9}\s*$/, message: 'Số điện thoại không hợp lệ' },
            ]}
          >
            <Input autoComplete="tel" inputMode="tel" maxLength={20} />
          </Form.Item>
          <Form.Item
            label="Địa chỉ nhận hàng"
            name="address"
            rules={[{ required: true, min: 10, whitespace: true, message: 'Nhập địa chỉ đầy đủ' }]}
          >
            <Input.TextArea autoComplete="street-address" autoSize={{ minRows: 2 }} maxLength={300} />
          </Form.Item>
          <Form.Item label="Ghi chú" name="note">
            <Input.TextArea autoSize={{ minRows: 1 }} maxLength={500} />
          </Form.Item>
          <Form.Item label="Thanh toán" name="paymentMethod">
            <Radio.Group vertical options={Object.entries(paymentLabels).map(([value, label]) => ({ value, label }))} />
          </Form.Item>
          <Form.Item noStyle shouldUpdate>
            {({ getFieldValue }) =>
              getFieldValue('paymentMethod') === 'bank_transfer' ? (
                <p className={styles.muted}>Shop sẽ gửi thông tin chuyển khoản khi gọi xác nhận đơn.</p>
              ) : null
            }
          </Form.Item>
          <dl className={styles.summary}>
            <dt>Tạm tính</dt>
            <dd>{formatPrice(quote.subtotal)}</dd>
            <dt>Phí giao hàng</dt>
            <dd>{formatShippingFee(quote.shippingFee, formatPrice)}</dd>
            <dt className={styles.total}>Tổng cộng</dt>
            <dd className={styles.total}>{formatPrice(quote.total)}</dd>
          </dl>
          {submitError || quoteState.error ? (
            <Alert className={styles.alert} type="error" showIcon title={submitError ?? quoteState.error} />
          ) : null}
          <Button
            block
            htmlType="submit"
            type="primary"
            size="large"
            disabled={hasInvalidLine || Boolean(quoteState.error)}
            loading={submitting || stale}
          >
            Đặt hàng
          </Button>
        </Form>
      </section>
    </div>
  );
}
