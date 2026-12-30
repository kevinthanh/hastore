'use client';

import { Alert, Button, Checkbox, Form, Input } from 'antd';
import Link from 'next/link';
import { useState } from 'react';
import { postPublic } from '@/lib/publicApi';
import styles from './Auth.module.css';
import { PHONE_RULES } from './rules';

type Values = { phone: string; password: string; remember: boolean };

export function LoginForm({ next }: { next: string }) {
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(values: Values) {
    setLoading(true);
    setError(undefined);

    try {
      await postPublic('/auth/login', values);
      // Tải lại cả trang để đầu trang nhận phiên đăng nhập mới.
      window.location.assign(next);
    } catch (loginError) {
      setError((loginError as Error).message);
      setLoading(false);
    }
  }

  return (
    <>
      <Form<Values> size="large" initialValues={{ remember: true }} onFinish={handleSubmit}>
        <Form.Item name="phone" rules={PHONE_RULES}>
          <Input aria-label="Số điện thoại" placeholder="Số điện thoại" autoComplete="username" inputMode="tel" />
        </Form.Item>
        <Form.Item name="password" rules={[{ required: true, message: 'Nhập mật khẩu' }]}>
          <Input.Password aria-label="Mật khẩu" placeholder="Mật khẩu" autoComplete="current-password" />
        </Form.Item>
        {error ? <Alert className={styles.error} type="error" showIcon title={error} /> : null}
        <Button block type="primary" htmlType="submit" loading={loading}>
          ĐĂNG NHẬP
        </Button>
        <Form.Item name="remember" valuePropName="checked" className={styles.remember}>
          <Checkbox>Duy trì đăng nhập</Checkbox>
        </Form.Item>
      </Form>
      <p className={styles.switch}>
        Bạn mới biết đến Hastore? <Link href="/dang-ky">Đăng ký</Link>
      </p>
    </>
  );
}
