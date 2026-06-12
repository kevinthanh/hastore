import { useState } from 'react';
import { Alert, Button, Form, Input, Modal, Space } from 'antd';
import LockOutlined from '@ant-design/icons/es/icons/LockOutlined';
import UserOutlined from '@ant-design/icons/es/icons/UserOutlined';
import { forgotPassword, resetPassword } from './auth.api';
import type { ForgotPasswordValues, ResetPasswordValues } from './auth.types';

type ForgotPasswordModalProps = {
  onCancel: () => void;
  open: boolean;
};

export function ForgotPasswordModal({ onCancel, open }: ForgotPasswordModalProps) {
  const [forgotLoading, setForgotLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleForgotPassword(values: ForgotPasswordValues) {
    setForgotLoading(true);
    setError(null);
    setMessage(null);
    setResetToken('');

    try {
      const data = await forgotPassword(values.identifier);

      if (data.resetToken) {
        setResetToken(data.resetToken);
        setMessage('Đã tạo reset token local. Nhập mật khẩu mới để cập nhật tài khoản.');
      } else {
        setMessage('Nếu tài khoản tồn tại, hệ thống đã tạo yêu cầu đặt lại mật khẩu.');
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không tạo được yêu cầu đặt lại mật khẩu.');
    } finally {
      setForgotLoading(false);
    }
  }

  async function handleResetPassword(values: ResetPasswordValues) {
    setResetLoading(true);
    setError(null);

    try {
      await resetPassword(values.token, values.password);
      setMessage('Đã cập nhật mật khẩu. Hãy đăng nhập lại bằng mật khẩu mới.');
      setResetToken('');
      onCancel();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Không cập nhật được mật khẩu.');
    } finally {
      setResetLoading(false);
    }
  }

  return (
    <Modal footer={null} onCancel={onCancel} open={open} title="Quên mật khẩu">
      <Space className="forgot-stack" direction="vertical" size="middle">
        {error ? <Alert message={error} showIcon type="error" /> : null}
        {message ? <Alert message={message} showIcon type="success" /> : null}

        <Form<ForgotPasswordValues> layout="vertical" onFinish={handleForgotPassword} requiredMark={false}>
          <Form.Item
            label="Tài khoản"
            name="identifier"
            rules={[{ required: true, message: 'Nhập email, tên đăng nhập hoặc số điện thoại' }]}
          >
            <Input
              autoComplete="username"
              placeholder="Email, tên đăng nhập hoặc số điện thoại"
              prefix={<UserOutlined />}
            />
          </Form.Item>
          <Button block htmlType="submit" loading={forgotLoading} type="primary">
            Tạo reset token
          </Button>
        </Form>

        <Form<ResetPasswordValues>
          initialValues={{ token: resetToken }}
          key={resetToken || 'empty-reset-token'}
          layout="vertical"
          onFinish={handleResetPassword}
          requiredMark={false}
        >
          <Form.Item
            label="Reset token"
            name="token"
            rules={[{ required: true, message: 'Nhập reset token' }]}
          >
            <Input.TextArea autoSize={{ minRows: 2, maxRows: 4 }} />
          </Form.Item>

          <Form.Item
            label="Mật khẩu mới"
            name="password"
            rules={[
              { required: true, message: 'Nhập mật khẩu mới' },
              { min: 8, message: 'Mật khẩu tối thiểu 8 ký tự' },
            ]}
          >
            <Input.Password autoComplete="new-password" prefix={<LockOutlined />} />
          </Form.Item>

          <Form.Item
            dependencies={['password']}
            label="Nhập lại mật khẩu mới"
            name="confirmPassword"
            rules={[
              { required: true, message: 'Nhập lại mật khẩu mới' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('password') === value) {
                    return Promise.resolve();
                  }

                  return Promise.reject(new Error('Mật khẩu nhập lại không khớp'));
                },
              }),
            ]}
          >
            <Input.Password autoComplete="new-password" prefix={<LockOutlined />} />
          </Form.Item>

          <Button block htmlType="submit" loading={resetLoading}>
            Cập nhật mật khẩu
          </Button>
        </Form>
      </Space>
    </Modal>
  );
}

