export type NavLink = {
  label: string;
  href: string;
};

type SiteConfig = {
  name: string;
  description: string;
  // Để null khi chưa có thông tin thật, giao diện sẽ tự ẩn dòng tương ứng.
  hotline: string | null;
  email: string | null;
  address: string | null;
};

export const site: SiteConfig = {
  name: 'Hastore',
  description: 'Mỹ phẩm, trang điểm và chăm sóc da tại Hastore.',
  hotline: null,
  email: null,
  address: null,
};

export const footerGroups: { title: string; links: NavLink[] }[] = [
  {
    title: 'Hỗ trợ khách hàng',
    links: [
      { label: 'Tra cứu đơn hàng', href: '/tra-cuu-don-hang' },
      { label: 'Hướng dẫn mua hàng', href: '/huong-dan-mua-hang' },
      { label: 'Hình thức thanh toán', href: '/hinh-thuc-thanh-toan' },
    ],
  },
  {
    title: 'Chính sách',
    links: [
      { label: 'Chính sách giao hàng', href: '/chinh-sach-giao-hang' },
      { label: 'Chính sách đổi trả', href: '/chinh-sach-doi-tra' },
      { label: 'Bảo mật thông tin', href: '/chinh-sach-bao-mat' },
    ],
  },
];
