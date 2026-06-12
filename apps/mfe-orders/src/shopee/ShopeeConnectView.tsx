import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Divider,
  Empty,
  Form,
  Input,
  List,
  Space,
  Switch,
  Tag,
  Typography,
} from 'antd';
import ApiOutlined from '@ant-design/icons/es/icons/ApiOutlined';
import DisconnectOutlined from '@ant-design/icons/es/icons/DisconnectOutlined';
import PlusOutlined from '@ant-design/icons/es/icons/PlusOutlined';
import ShopOutlined from '@ant-design/icons/es/icons/ShopOutlined';
import ThunderboltOutlined from '@ant-design/icons/es/icons/ThunderboltOutlined';
import { ApiError } from '../api/client';
import { buildShopeeFlashSalePath, navigateTo } from '../appRoutes';
import { disconnectShop, fetchShopeeAuthUrl, fetchShopeeStatus, saveShopeePartnerConfig } from './shopee.api';
import type { ShopeeConnectedShop, ShopeeStatus } from './shopee.types';

const { Title, Text, Paragraph } = Typography;

type ConfigFormValues = { partnerId: string; partnerKey: string; isSandbox: boolean };

type Props = { accessToken?: string; onAuthExpired?: () => void };

export function ShopeeConnectView({ accessToken, onAuthExpired }: Props) {
  const [status, setStatus] = useState<ShopeeStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [disconnectingId, setDisconnectingId] = useState<number | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form] = Form.useForm<ConfigFormValues>();

  const searchParams = new URLSearchParams(window.location.search);
  const justConnected = searchParams.get('connected') === 'true';
  const callbackError = searchParams.get('error');

  useEffect(() => {
    if (!accessToken) return;
    void load();
  }, [accessToken]);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setStatus(await fetchShopeeStatus(accessToken!));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { onAuthExpired?.(); return; }
      setError(err instanceof Error ? err.message : 'Không tải được trạng thái');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveConfig(values: ConfigFormValues) {
    setSavingConfig(true);
    setError(null);
    try {
      await saveShopeePartnerConfig(accessToken!, values.partnerId.trim(), values.partnerKey.trim(), values.isSandbox ?? false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lưu cấu hình thất bại');
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleAddShop() {
    setConnecting(true);
    setError(null);
    try {
      window.location.href = await fetchShopeeAuthUrl(accessToken!);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lấy được URL đăng nhập Shopee');
      setConnecting(false);
    }
  }

  async function handleDisconnect(shop: ShopeeConnectedShop) {
    setDisconnectingId(shop.shopId);
    try {
      await disconnectShop(accessToken!, shop.shopId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ngắt kết nối thất bại');
    } finally {
      setDisconnectingId(null);
    }
  }

  if (loading) return <section className="orders-mfe" />;

  return (
    <section className="orders-mfe">
      <div style={{ maxWidth: 640 }}>
        <Title level={4} style={{ marginBottom: 4 }}>
          <ApiOutlined style={{ marginRight: 8 }} />
          Kết nối Shopee
        </Title>
        <Text type="secondary">Quản lý tài khoản Shopee và Flash Sale.</Text>

        <div style={{ marginTop: 16 }}>
          {callbackError && !justConnected ? (
            <Alert className="orders-alert" description="Đăng nhập Shopee thất bại. Vui lòng thử lại." showIcon type="error" />
          ) : null}
          {justConnected ? (
            <Alert className="orders-alert" description="Kết nối shop thành công!" showIcon type="success" />
          ) : null}
          {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}

          {!status?.configured ? (
            <Card title="Thiết lập ứng dụng Shopee">
              <Paragraph type="secondary" style={{ marginBottom: 20 }}>
                Để sử dụng tính năng Flash Sale, bạn cần có tài khoản{' '}
                <a href="https://open.shopee.com" target="_blank" rel="noreferrer">Shopee Open Platform</a>.
                Đây là bước thiết lập một lần duy nhất.
              </Paragraph>

              <Form form={form} layout="vertical" onFinish={handleSaveConfig}>
                <Form.Item
                  label="Partner ID"
                  name="partnerId"
                  rules={[{ required: true, message: 'Nhập Partner ID' }]}
                  extra="Lấy tại Shopee Open Platform › My Apps › App Info"
                >
                  <Input placeholder="Ví dụ: 2008017" size="large" />
                </Form.Item>

                <Form.Item
                  label="Partner Key"
                  name="partnerKey"
                  rules={[{ required: true, message: 'Nhập Partner Key' }]}
                >
                  <Input.Password placeholder="Partner Key" size="large" />
                </Form.Item>

                <Form.Item name="isSandbox" valuePropName="checked" initialValue={false}>
                  <Switch checkedChildren="Sandbox" unCheckedChildren="Production" />
                </Form.Item>

                <Button block htmlType="submit" loading={savingConfig} size="large" type="primary">
                  Lưu và tiếp tục
                </Button>
              </Form>
            </Card>
          ) : (
            <Card
              title={
                <Space>
                  <ShopOutlined />
                  <span>Shop đã đăng nhập ({status.shops.length})</span>
                </Space>
              }
              extra={
                <Button icon={<PlusOutlined />} loading={connecting} onClick={handleAddShop} type="primary">
                  Đăng nhập Shopee
                </Button>
              }
            >
              {status.shops.length === 0 ? (
                <Empty description="Chưa có shop nào" image={Empty.PRESENTED_IMAGE_SIMPLE}>
                  <Button icon={<PlusOutlined />} loading={connecting} onClick={handleAddShop} type="primary">
                    Đăng nhập Shopee
                  </Button>
                </Empty>
              ) : (
                <List
                  dataSource={status.shops}
                  renderItem={(shop) => (
                    <List.Item
                      actions={[
                        <Button
                          icon={<ThunderboltOutlined />}
                          key="fs"
                          onClick={() => navigateTo(`${buildShopeeFlashSalePath()}?shopId=${shop.shopId}`)}
                          size="small"
                          type="link"
                        >
                          Flash Sale
                        </Button>,
                        <Button
                          danger
                          icon={<DisconnectOutlined />}
                          key="dc"
                          loading={disconnectingId === shop.shopId}
                          onClick={() => handleDisconnect(shop)}
                          size="small"
                          type="text"
                        />,
                      ]}
                    >
                      <List.Item.Meta
                        avatar={<ShopOutlined style={{ fontSize: 22, color: '#ee4d2d' }} />}
                        title={
                          <Space>
                            <Text strong>{shop.shopName ?? `Shop ${shop.shopId}`}</Text>
                            <Tag>ID {shop.shopId}</Tag>
                          </Space>
                        }
                        description={`Token hết hạn: ${new Date(shop.expiresAt).toLocaleString('vi-VN')}`}
                      />
                    </List.Item>
                  )}
                />
              )}

              <Divider style={{ margin: '12px 0' }} />
              <Text type="secondary" style={{ fontSize: 12 }}>
                Mỗi lần nhấn "Đăng nhập Shopee", trình duyệt sẽ chuyển đến trang xác thực của Shopee để bạn đăng nhập và cấp quyền.
              </Text>
            </Card>
          )}
        </div>
      </div>
    </section>
  );
}
