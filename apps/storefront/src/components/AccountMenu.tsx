'use client';

import { Descriptions, Dropdown, message, Modal } from 'antd';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import type { Customer } from '@/lib/customer';
import { postPublic } from '@/lib/publicApi';

type Props = {
  customer: Customer;
  /** Kiểu và nội dung của nút mở menu. Nút dựng ở đây để Dropdown gắn được sự kiện bấm. */
  className: string;
  children: ReactNode;
};

export function AccountMenu({ customer, className, children }: Props) {
  const router = useRouter();
  const [infoOpen, setInfoOpen] = useState(false);
  const [messageApi, messageHolder] = message.useMessage();

  async function logout() {
    try {
      await postPublic('/auth/logout', {});
      // Tải lại cả trang để đầu trang bỏ phiên cũ.
      window.location.assign('/');
    } catch (error) {
      void messageApi.error((error as Error).message);
    }
  }

  const items = [
    { key: 'info', label: 'Thông tin tài khoản', onClick: () => setInfoOpen(true) },
    { key: 'orders', label: 'Đơn hàng của tôi', onClick: () => router.push('/tai-khoan') },
    { key: 'favorites', label: 'Sản phẩm đã thích', onClick: () => router.push('/da-thich') },
    { type: 'divider' as const },
    { key: 'logout', label: 'Đăng xuất', onClick: () => void logout() },
  ];

  return (
    <>
      {messageHolder}
      <Dropdown menu={{ items }} trigger={['click']}>
        <button type="button" className={className}>
          {children}
        </button>
      </Dropdown>
      <Modal footer={null} onCancel={() => setInfoOpen(false)} open={infoOpen} title="Thông tin tài khoản" width={360}>
        <Descriptions
          column={1}
          items={[
            { key: 'name', label: 'Họ tên', children: customer.name },
            { key: 'phone', label: 'Số điện thoại', children: customer.phone },
          ]}
        />
      </Modal>
    </>
  );
}
