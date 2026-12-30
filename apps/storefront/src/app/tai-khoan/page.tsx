import { Button, Empty, Tag } from 'antd';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCustomer, getCustomerOrders } from '@/lib/customer';
import { formatPrice } from '@/lib/format';
import { statusLabels } from '@/lib/orderLabels';
import { LogoutButton } from './LogoutButton';
import styles from './page.module.css';

export const metadata: Metadata = { title: 'Tài khoản' };

export default async function AccountPage() {
  const customer = await getCustomer();

  if (!customer) redirect('/dang-nhap?next=/tai-khoan');

  const orders = await getCustomerOrders();

  return (
    <div className={styles.page}>
      <section className={`card ${styles.profile}`}>
        <div>
          <h1 className={styles.title}>{customer.name}</h1>
          <div className={styles.muted}>{customer.phone}</div>
        </div>
        <LogoutButton />
      </section>
      <section className={`card ${styles.orders}`}>
        <h2 className={styles.title}>Đơn hàng của tôi</h2>
        {orders.length ? (
          <ul className={styles.list}>
            {orders.map((order) => (
              <li key={order.number} className={styles.order}>
                <div className={styles.orderHead}>
                  <strong>{order.number}</strong>
                  <Tag color="magenta">{statusLabels[order.status] ?? order.status}</Tag>
                  <span className={styles.muted}>
                    {new Date(order.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                  </span>
                </div>
                {order.items.map((item, index) => (
                  <div key={index}>
                    {item.name}
                    {item.variationName ? ` (${item.variationName})` : ''} x {item.quantity}
                  </div>
                ))}
                <div className={styles.total}>{formatPrice(order.total)}</div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty description="Chưa có đơn nào đặt bằng tài khoản này">
            <Button type="primary" href="/tim-kiem">
              Xem sản phẩm
            </Button>
          </Empty>
        )}
      </section>
    </div>
  );
}
