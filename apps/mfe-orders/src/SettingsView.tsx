import { useState } from 'react';
import { Alert, Button, Card, Flex, Form, InputNumber, message, Spin, Typography } from 'antd';
import { apiRequest, readRequestError } from './api/client';
import { useApiQuery } from './api/useApiQuery';

const { Title } = Typography;

type ShippingForm = { fee: number | null; freeFrom: number | null };

type SettingsViewProps = {
  accessToken?: string;
  onAuthExpired?: () => void;
};

export function SettingsView({ accessToken, onAuthExpired }: SettingsViewProps) {
  const { data, error, reload } = useApiQuery<ShippingForm>({
    path: '/api/settings/shipping',
    accessToken,
    onAuthExpired,
    fallbackError: 'Không tải được cài đặt',
  });
  const [saving, setSaving] = useState(false);
  const [messageApi, messageHolder] = message.useMessage();

  async function handleSave({ fee, freeFrom }: ShippingForm) {
    if (!accessToken) return;
    setSaving(true);

    try {
      await apiRequest('/api/settings/shipping', {
        accessToken,
        onAuthExpired,
        method: 'PUT',
        body: { fee: fee ?? null, freeFrom: freeFrom ?? null },
        fallbackError: 'Không lưu được phí giao hàng',
      });
      void messageApi.success('Đã lưu phí giao hàng');
      reload();
    } catch (requestError) {
      void messageApi.error(readRequestError(requestError, 'Không lưu được phí giao hàng'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Flex gap={16} vertical>
      {messageHolder}
      <Title level={4} style={{ margin: 0 }}>
        Cài đặt
      </Title>
      {error ? <Alert action={<Button onClick={reload}>Thử lại</Button>} showIcon title={error} type="error" /> : null}
      <Card style={{ maxWidth: 520 }} title="Phí giao hàng cho đơn đặt trên web">
        {data ? (
          <Form<ShippingForm> initialValues={data} layout="vertical" onFinish={handleSave}>
            <Form.Item
              extra="Nhập 0 để miễn phí. Để trống nếu chưa có mức cố định, web sẽ ghi shop báo khi xác nhận đơn."
              label="Phí mỗi đơn (đ)"
              name="fee"
            >
              <InputNumber max={10_000_000} min={0} precision={0} step={1000} style={{ width: 220 }} />
            </Form.Item>
            <Form.Item
              extra="Đơn có tiền hàng từ mức này được miễn phí giao, tính trước khi trừ voucher. Để trống nếu không áp dụng."
              label="Miễn phí giao cho đơn từ (đ)"
              name="freeFrom"
            >
              <InputNumber min={1} precision={0} step={10_000} style={{ width: 220 }} />
            </Form.Item>
            <Button htmlType="submit" loading={saving} type="primary">
              Lưu
            </Button>
          </Form>
        ) : (
          <Spin />
        )}
      </Card>
    </Flex>
  );
}
