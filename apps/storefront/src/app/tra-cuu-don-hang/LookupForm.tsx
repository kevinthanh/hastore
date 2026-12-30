'use client';

import { Alert, Button, Form, Input, Tag } from 'antd';
import { useState } from 'react';
import { formatPrice } from '@/lib/format';
import { paymentLabels, statusLabels } from '@/lib/orderLabels';
import { postPublic } from '@/lib/publicApi';
import styles from './page.module.css';

type OrderInfo = {
  number: string;
  status: string;
  createdAt: string;
  paymentMethod: string | null;
  subtotal: number;
  shippingFee: number;
  discount: number;
  total: number;
  items: { name: string; variationName: string | null; quantity: number; total: number }[];
};

export function LookupForm() {
  const [order, setOrder] = useState<OrderInfo>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(values: { number: string; phone: string }) {
    setLoading(true);
    setError(undefined);
    setOrder(undefined);

    try {
      setOrder(await postPublic<OrderInfo>('/orders/lookup', values));
    } catch (lookupError) {
      setError((lookupError as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.page}>
      <section className={`card ${styles.panel}`}>
        <h1 className={styles.title}>Tra cứu đơn hàng</h1>
        <Form layout="vertical" requiredMark={false} onFinish={handleSubmit}>
          <Form.Item label="Mã đơn hàng" name="number" rules={[{ required: true, message: 'Nhập mã đơn' }]}>
            <Input placeholder="HS000001" maxLength={20} />
          </Form.Item>
          <Form.Item
            label="Số điện thoại đặt hàng"
            name="phone"
            rules={[{ required: true, message: 'Nhập số điện thoại' }]}
          >
            <Input autoComplete="tel" inputMode="tel" maxLength={20} />
          </Form.Item>
          <Button block htmlType="submit" type="primary" size="large" loading={loading}>
            Tra cứu
          </Button>
        </Form>
        {error ? <Alert className={styles.result} type="error" showIcon title={error} /> : null}
      </section>
      {order ? (
        <section className={`card ${styles.panel}`} aria-live="polite">
          <h2 className={styles.title}>
            Đơn {order.number} <Tag color="magenta">{statusLabels[order.status] ?? order.status}</Tag>
          </h2>
          <p className={styles.muted}>
            Đặt lúc {new Date(order.createdAt).toLocaleString('vi-VN')}
            {order.paymentMethod ? `, ${paymentLabels[order.paymentMethod] ?? order.paymentMethod}` : ''}
          </p>
          <dl className={styles.summary}>
            {order.items.map((item, index) => (
              <div key={index} className={styles.row}>
                <dt>
                  {item.name}
                  {item.variationName ? ` (${item.variationName})` : ''} x {item.quantity}
                </dt>
                <dd>{formatPrice(item.total)}</dd>
              </div>
            ))}
            <div className={styles.row}>
              <dt>Phí giao hàng</dt>
              <dd>{formatPrice(order.shippingFee)}</dd>
            </div>
            {order.discount > 0 ? (
              <div className={styles.row}>
                <dt>Giảm giá</dt>
                <dd>-{formatPrice(order.discount)}</dd>
              </div>
            ) : null}
            <div className={`${styles.row} ${styles.total}`}>
              <dt>Tổng cộng</dt>
              <dd>{formatPrice(order.total)}</dd>
            </div>
          </dl>
        </section>
      ) : null}
    </div>
  );
}
