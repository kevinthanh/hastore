'use client';

import { Button, message } from 'antd';
import { postPublic } from '@/lib/publicApi';

export function LogoutButton() {
  const [messageApi, messageHolder] = message.useMessage();

  async function logout() {
    try {
      await postPublic('/auth/logout', {});
      window.location.assign('/');
    } catch (error) {
      void messageApi.error((error as Error).message);
    }
  }

  return (
    <>
      {messageHolder}
      <Button onClick={logout}>Đăng xuất</Button>
    </>
  );
}
