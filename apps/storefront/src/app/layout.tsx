import type { Metadata, Viewport } from 'next';
import { Roboto } from 'next/font/google';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import { ConfigProvider } from 'antd';
import viVN from 'antd/locale/vi_VN';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { MobileNav } from '@/components/MobileNav';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { site } from '@/config/site';
import { getCategories } from '@/lib/api';
import { getCustomer } from '@/lib/customer';
import { storefrontTheme } from '@/theme/theme';
import './globals.css';

const roboto = Roboto({
  subsets: ['vietnamese', 'latin'],
  variable: '--font-roboto',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: site.name, template: `%s | ${site.name}` },
  description: site.description,
};

export const viewport: Viewport = {
  themeColor: '#e11d74',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // API lỗi thì vẫn hiện khung trang, chỉ thiếu danh mục.
  const categories = await getCategories().catch(() => []);
  // Đọc cookie ngoài catch để Next vẫn nhận biết trang phải dựng theo từng lượt xem.
  await cookies();
  const customer = await getCustomer().catch(() => null);

  return (
    <html lang="vi" className={roboto.variable}>
      <body>
        <AntdRegistry>
          <ConfigProvider locale={viVN} theme={storefrontTheme}>
            <SiteHeader customer={customer ?? undefined} />
            <main className="container page">{children}</main>
            <SiteFooter categories={categories} />
            <MobileNav categories={categories} customer={customer ?? undefined} />
          </ConfigProvider>
        </AntdRegistry>
      </body>
    </html>
  );
}
