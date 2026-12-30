'use client';

import { Alert, Button, Checkbox, Form, Input } from 'antd';
import Link from 'next/link';
import { useState } from 'react';
import { postPublic } from '@/lib/publicApi';
import styles from './Auth.module.css';
import { PHONE_RULES } from './rules';

type Values = { name: string; password: string; remember: boolean };

/** Hai bước như mẫu: số điện thoại trước, rồi họ tên và mật khẩu. */
export function RegisterForm() {
  const [phone, setPhone] = useState<string>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);

  async function handleSubmit(values: Values) {
    setLoading(true);
    setError(undefined);

    try {
      await postPublic('/auth/register', { ...values, phone });
      window.location.assign('/tai-khoan');
    } catch (registerError) {
      setError((registerError as Error).message);
      setLoading(false);
    }
  }

  return (
    <>
      {phone === undefined ? (
        <Form<{ phone: string }> key="phone" size="large" onFinish={(values) => setPhone(values.phone)}>
          <Form.Item name="phone" rules={PHONE_RULES}>
            <Input aria-label="Số điện thoại" placeholder="Số điện thoại" autoComplete="tel" inputMode="tel" />
          </Form.Item>
          <Button block type="primary" htmlType="submit">
            TIẾP THEO
          </Button>
        </Form>
      ) : (
        <Form<Values> key="account" size="large" initialValues={{ remember: true }} onFinish={handleSubmit}>
          <p className={styles.phone}>
            Số điện thoại: <strong>{phone}</strong>
            <Button type="link" onClick={() => setPhone(undefined)}>
              Đổi số
            </Button>
          </p>
          <Form.Item name="name" rules={[{ required: true, whitespace: true, message: 'Nhập họ tên' }]}>
            <Input aria-label="Họ và tên" placeholder="Họ và tên" autoComplete="name" maxLength={100} />
          </Form.Item>
          <Form.Item name="password" rules={[{ required: true, min: 8, message: 'Mật khẩu ít nhất 8 ký tự' }]}>
            <Input.Password aria-label="Mật khẩu" placeholder="Mật khẩu" autoComplete="new-password" maxLength={72} />
          </Form.Item>
          <Form.Item
            name="confirm"
            dependencies={['password']}
            rules={[
              { required: true, message: 'Nhập lại mật khẩu' },
              ({ getFieldValue }) => ({
                validator: (_, value) =>
                  !value || value === getFieldValue('password')
                    ? Promise.resolve()
                    : Promise.reject(new Error('Mật khẩu nhập lại chưa khớp')),
              }),
            ]}
          >
            <Input.Password
              aria-label="Nhập lại mật khẩu"
              placeholder="Nhập lại mật khẩu"
              autoComplete="new-password"
            />
          </Form.Item>
          {error ? <Alert className={styles.error} type="error" showIcon title={error} /> : null}
          <Button block type="primary" htmlType="submit" loading={loading}>
            ĐĂNG KÝ
          </Button>
          <Form.Item name="remember" valuePropName="checked" className={styles.remember}>
            <Checkbox>Duy trì đăng nhập</Checkbox>
          </Form.Item>
        </Form>
      )}
      <p className={styles.switch}>
        Bạn đã có tài khoản? <Link href="/dang-nhap">Đăng nhập</Link>
      </p>
    </>
  );
}
