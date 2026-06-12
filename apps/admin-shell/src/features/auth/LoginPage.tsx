import { Alert, Button, Card, Checkbox, Form, Input, Typography } from 'antd';
import LockOutlined from '@ant-design/icons/es/icons/LockOutlined';
import UserOutlined from '@ant-design/icons/es/icons/UserOutlined';
import type { LoginValues } from './auth.types';

const { Text, Title } = Typography;

type LoginPageProps = {
  error: string | null;
  loading: boolean;
  onForgotPassword: () => void;
  onLogin: (values: LoginValues) => void | Promise<void>;
};

export function LoginPage({ error, loading, onForgotPassword, onLogin }: LoginPageProps) {
  return (
    <main className="login-page">
      <section className="login-panel">
        <div className="login-copy">
          <div className="brand-mark">H</div>
          <Title level={1}>Hastore Admin</Title>
          <Text>Quản lý đơn hàng, đồng bộ WooCommerce và theo dõi báo cáo bán hàng.</Text>
        </div>

        <Card className="login-card">
          <Title level={3}>Đăng nhập</Title>
          {error ? <Alert className="login-alert" message={error} showIcon type="error" /> : null}
          <Form<LoginValues>
            initialValues={{ remember: true }}
            layout="vertical"
            onFinish={onLogin}
            requiredMark={false}
          >
            <Form.Item
              label="Tài khoản"
              name="identifier"
              rules={[{ required: true, message: 'Nhập email, tên đăng nhập hoặc số điện thoại' }]}
            >
              <Input
                autoComplete="username"
                placeholder="Email, tên đăng nhập hoặc số điện thoại"
                prefix={<UserOutlined />}
                size="large"
              />
            </Form.Item>

            <Form.Item
              label="Mật khẩu"
              name="password"
              rules={[{ required: true, message: 'Nhập mật khẩu' }]}
            >
              <Input.Password autoComplete="current-password" prefix={<LockOutlined />} size="large" />
            </Form.Item>

            <div className="login-options">
              <Form.Item name="remember" valuePropName="checked">
                <Checkbox>Ghi nhớ đăng nhập</Checkbox>
              </Form.Item>
              <Button onClick={onForgotPassword} type="link">
                Quên mật khẩu?
              </Button>
            </div>

            <Button block htmlType="submit" loading={loading} size="large" type="primary">
              Đăng nhập
            </Button>
          </Form>
        </Card>
      </section>
    </main>
  );
}

