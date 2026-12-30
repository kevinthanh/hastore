import {
  DownOutlined,
  FileSearchOutlined,
  HeartOutlined,
  GiftOutlined,
  PhoneOutlined,
  ShoppingCartOutlined,
  UserOutlined,
} from './icons';
import Link from 'next/link';
import { site } from '@/config/site';
import type { Customer } from '@/lib/customer';
import { AccountMenu } from './AccountMenu';
import { CartBadge } from './CartBadge';
import { HeaderSwitch } from './HeaderSwitch';
import { Logo } from './Logo';
import { SearchBox } from './SearchBox';
import styles from './SiteHeader.module.css';

export function SiteHeader({ customer }: { customer?: Customer }) {
  return (
    <HeaderSwitch>
      <div className={styles.topBar}>
        <div className={`container ${styles.topBarInner}`}>
          {site.hotline ? (
            <a href={`tel:${site.hotline.replace(/\s/g, '')}`}>
              <PhoneOutlined /> Mua hàng: <strong>{site.hotline}</strong>
            </a>
          ) : (
            <span>Chào mừng bạn đến với {site.name}</span>
          )}
          <nav className={styles.topLinks} aria-label="Tài khoản và đơn hàng">
            <Link href="/tra-cuu-don-hang">
              <FileSearchOutlined /> Tra cứu đơn hàng
            </Link>
            <Link href="/da-thich">
              <HeartOutlined /> Đã thích
            </Link>
            {customer ? (
              <AccountMenu customer={customer} className={styles.account}>
                <UserOutlined /> {customer.name} <DownOutlined />
              </AccountMenu>
            ) : (
              <>
                <Link href="/dang-ky">Đăng ký</Link>
                <Link href="/dang-nhap">
                  <UserOutlined /> Đăng nhập
                </Link>
              </>
            )}
          </nav>
        </div>
      </div>
      <header className={styles.header}>
        <div className={`container ${styles.headerInner}`}>
          <Logo />
          <div className={styles.search}>
            <SearchBox />
          </div>
          <nav className={styles.actions} aria-label="Giỏ hàng và ưu đãi">
            <Link href="/gio-hang" className={styles.action}>
              <CartBadge>
                <ShoppingCartOutlined className={styles.actionIcon} />
              </CartBadge>
              Giỏ hàng
            </Link>
            <Link href="/uu-dai" className={styles.action}>
              <GiftOutlined className={styles.actionIcon} />
              Ưu đãi
            </Link>
          </nav>
        </div>
      </header>
    </HeaderSwitch>
  );
}
