import { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Flex,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  type TableColumnsType,
} from 'antd';
import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import EditOutlined from '@ant-design/icons/es/icons/EditOutlined';
import PlusOutlined from '@ant-design/icons/es/icons/PlusOutlined';
import dayjs from 'dayjs';
import { apiRequest, readRequestError } from './api/client';
import { useApiQuery } from './api/useApiQuery';

const { Text, Title } = Typography;

type Voucher = {
  id: string;
  code: string;
  name: string;
  type: 'amount' | 'percent';
  value: number;
  maxDiscount: number | null;
  minOrderTotal: number;
  usageLimit: number | null;
  perPhoneLimit: number | null;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
  usedCount: number;
};

type VoucherFormValues = Omit<Voucher, 'id' | 'usedCount'>;

const INPUT_TIME_FORMAT = 'YYYY-MM-DDTHH:mm';
const money = (value: number) => `${value.toLocaleString('vi-VN')} đ`;

type VouchersViewProps = {
  accessToken?: string;
  onAuthExpired?: () => void;
};

export function VouchersView({ accessToken, onAuthExpired }: VouchersViewProps) {
  const { data, loading, error, reload } = useApiQuery<{ items: Voucher[] }>({
    path: '/api/vouchers',
    accessToken,
    onAuthExpired,
    fallbackError: 'Không tải được danh sách voucher',
  });
  const [form] = Form.useForm<VoucherFormValues>();
  const [editing, setEditing] = useState<Voucher | 'new'>();
  const [saving, setSaving] = useState(false);
  const [messageApi, messageHolder] = message.useMessage();
  const type = Form.useWatch('type', form);

  function openForm(voucher: Voucher | 'new') {
    form.resetFields();

    if (voucher !== 'new') {
      form.setFieldsValue({
        ...voucher,
        startsAt: voucher.startsAt ? dayjs(voucher.startsAt).format(INPUT_TIME_FORMAT) : null,
        endsAt: voucher.endsAt ? dayjs(voucher.endsAt).format(INPUT_TIME_FORMAT) : null,
      });
    }

    setEditing(voucher);
  }

  async function request(path: string, method: 'POST' | 'PUT' | 'DELETE', body: unknown, success: string) {
    if (!accessToken) return false;

    try {
      await apiRequest(path, { accessToken, onAuthExpired, method, body, fallbackError: 'Không lưu được voucher' });
      void messageApi.success(success);
      reload();
      return true;
    } catch (requestError) {
      void messageApi.error(readRequestError(requestError, 'Không lưu được voucher'));
      return false;
    }
  }

  async function handleSave(values: VoucherFormValues) {
    if (!editing) return;
    setSaving(true);
    const isNew = editing === 'new';
    const saved = await request(
      isNew ? '/api/vouchers' : `/api/vouchers/${editing.id}`,
      isNew ? 'POST' : 'PUT',
      {
        ...values,
        // Ô nhập giờ là giờ máy người dùng, gửi lên theo chuẩn ISO.
        startsAt: values.startsAt ? new Date(values.startsAt).toISOString() : null,
        endsAt: values.endsAt ? new Date(values.endsAt).toISOString() : null,
      },
      isNew ? 'Đã thêm voucher' : 'Đã lưu voucher',
    );
    setSaving(false);
    if (saved) setEditing(undefined);
  }

  const columns: TableColumnsType<Voucher> = [
    {
      title: 'Mã',
      dataIndex: 'code',
      render: (value: string, voucher) => (
        <Flex vertical>
          <Text strong>{value}</Text>
          <Text type="secondary">{voucher.name}</Text>
        </Flex>
      ),
    },
    {
      title: 'Giảm',
      width: 180,
      render: (_, voucher) =>
        voucher.type === 'percent'
          ? `${voucher.value}%${voucher.maxDiscount ? `, tối đa ${money(voucher.maxDiscount)}` : ''}`
          : money(voucher.value),
    },
    { title: 'Đơn tối thiểu', dataIndex: 'minOrderTotal', width: 140, render: money },
    {
      title: 'Đã dùng',
      width: 110,
      render: (_, voucher) => `${voucher.usedCount} / ${voucher.usageLimit ?? 'không giới hạn'}`,
    },
    {
      title: 'Thời gian',
      width: 200,
      render: (_, voucher) => {
        const format = (value: string | null) => (value ? dayjs(value).format('DD/MM/YYYY HH:mm') : 'không giới hạn');
        const ended = voucher.endsAt && dayjs(voucher.endsAt).isBefore(dayjs());
        return (
          <Flex vertical>
            <Text>Từ: {format(voucher.startsAt)}</Text>
            <Text>Đến: {format(voucher.endsAt)}</Text>
            {ended ? <Tag>Đã hết hạn</Tag> : null}
          </Flex>
        );
      },
    },
    {
      title: 'Đang bật',
      dataIndex: 'isActive',
      width: 90,
      render: (value: boolean, voucher) => (
        <Switch
          aria-label={`Bật ${voucher.code}`}
          checked={value}
          onChange={(isActive) =>
            void request(`/api/vouchers/${voucher.id}`, 'PUT', { ...voucher, isActive }, 'Đã cập nhật')
          }
        />
      ),
    },
    {
      title: '',
      width: 100,
      render: (_, voucher) => (
        <Space>
          <Button aria-label="Sửa voucher" icon={<EditOutlined />} onClick={() => openForm(voucher)} type="text" />
          <Popconfirm
            cancelText="Không"
            okText="Xóa"
            onConfirm={() => request(`/api/vouchers/${voucher.id}`, 'DELETE', undefined, 'Đã xóa voucher')}
            title="Xóa voucher này?"
          >
            <Button aria-label="Xóa voucher" danger icon={<DeleteOutlined />} type="text" />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Flex gap={16} vertical>
      {messageHolder}
      <Flex align="center" justify="space-between" wrap>
        <Title level={4} style={{ margin: 0 }}>
          Voucher
        </Title>
        <Button icon={<PlusOutlined />} onClick={() => openForm('new')} type="primary">
          Thêm voucher
        </Button>
      </Flex>
      {error ? <Alert action={<Button onClick={reload}>Thử lại</Button>} showIcon title={error} type="error" /> : null}
      <Card>
        <Table columns={columns} dataSource={data?.items ?? []} loading={loading} rowKey="id" scroll={{ x: 1000 }} />
      </Card>

      <Modal
        confirmLoading={saving}
        forceRender
        okText="Lưu"
        onCancel={() => setEditing(undefined)}
        onOk={() => form.submit()}
        open={Boolean(editing)}
        title={editing === 'new' ? 'Thêm voucher' : 'Sửa voucher'}
        width={640}
      >
        <Form
          form={form}
          initialValues={{ type: 'amount', minOrderTotal: 0, perPhoneLimit: 1, isActive: true }}
          layout="vertical"
          onFinish={handleSave}
        >
          <Form.Item
            label="Mã voucher"
            name="code"
            normalize={(value: string) => value.toUpperCase()}
            rules={[{ required: true, pattern: /^[A-Z0-9]{3,20}$/, message: '3 đến 20 chữ không dấu hoặc số' }]}
          >
            <Input disabled={editing !== 'new'} maxLength={20} />
          </Form.Item>
          <Form.Item
            label="Tên hiển thị cho khách"
            name="name"
            rules={[{ required: true, whitespace: true, message: 'Nhập tên voucher' }]}
          >
            <Input maxLength={150} placeholder="Giảm 20k cho đơn từ 200k" />
          </Form.Item>
          <Flex gap={16} wrap>
            <Form.Item label="Loại" name="type">
              <Select
                options={[
                  { value: 'amount', label: 'Giảm số tiền' },
                  { value: 'percent', label: 'Giảm theo %' },
                ]}
                style={{ width: 160 }}
              />
            </Form.Item>
            <Form.Item
              label={type === 'percent' ? 'Phần trăm giảm' : 'Số tiền giảm (đ)'}
              name="value"
              rules={[{ required: true, message: 'Nhập mức giảm' }]}
            >
              <InputNumber max={type === 'percent' ? 100 : undefined} min={1} precision={0} style={{ width: 160 }} />
            </Form.Item>
            {type === 'percent' ? (
              <Form.Item label="Giảm tối đa (đ)" name="maxDiscount">
                <InputNumber min={1} precision={0} style={{ width: 160 }} />
              </Form.Item>
            ) : null}
            <Form.Item label="Đơn tối thiểu (đ)" name="minOrderTotal">
              <InputNumber min={0} precision={0} style={{ width: 160 }} />
            </Form.Item>
            <Form.Item extra="Để trống: không giới hạn" label="Tổng số lượt" name="usageLimit">
              <InputNumber min={1} precision={0} style={{ width: 160 }} />
            </Form.Item>
            <Form.Item extra="Để trống: không giới hạn" label="Lượt mỗi số điện thoại" name="perPhoneLimit">
              <InputNumber min={1} precision={0} style={{ width: 160 }} />
            </Form.Item>
          </Flex>
          <Flex gap={16} wrap>
            <Form.Item label="Bắt đầu" name="startsAt">
              <Input type="datetime-local" />
            </Form.Item>
            <Form.Item label="Kết thúc" name="endsAt">
              <Input type="datetime-local" />
            </Form.Item>
            <Form.Item label="Đang bật" name="isActive" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Flex>
        </Form>
      </Modal>
    </Flex>
  );
}
