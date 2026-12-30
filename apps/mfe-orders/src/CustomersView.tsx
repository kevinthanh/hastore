import { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Flex,
  Input,
  message,
  Modal,
  Popconfirm,
  Table,
  Typography,
  type TableColumnsType,
} from 'antd';
import KeyOutlined from '@ant-design/icons/es/icons/KeyOutlined';
import dayjs from 'dayjs';
import { apiRequest, readRequestError } from './api/client';
import { useApiQuery } from './api/useApiQuery';

const { Paragraph, Text, Title } = Typography;

type Customer = { id: string; name: string; phone: string; createdAt: string; orderCount: number };

type CustomersViewProps = {
  accessToken?: string;
  onAuthExpired?: () => void;
};

export function CustomersView({ accessToken, onAuthExpired }: CustomersViewProps) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useApiQuery<{ items: Customer[]; total: number; pageSize: number }>({
    path: `/api/customers?${new URLSearchParams({ search, page: String(page) })}`,
    accessToken,
    onAuthExpired,
    fallbackError: 'Không tải được danh sách khách hàng',
  });
  const [resetResult, setResetResult] = useState<{ customer: Customer; password: string }>();
  const [messageApi, messageHolder] = message.useMessage();

  async function resetPassword(customer: Customer) {
    if (!accessToken) return;

    try {
      const { password } = await apiRequest<{ password: string }>(`/api/customers/${customer.id}/reset-password`, {
        accessToken,
        onAuthExpired,
        method: 'POST',
        fallbackError: 'Không cấp lại được mật khẩu',
      });
      setResetResult({ customer, password });
    } catch (requestError) {
      void messageApi.error(readRequestError(requestError, 'Không cấp lại được mật khẩu'));
    }
  }

  const columns: TableColumnsType<Customer> = [
    { title: 'Họ tên', dataIndex: 'name' },
    { title: 'Số điện thoại', dataIndex: 'phone', width: 160 },
    { title: 'Đơn đã đặt', dataIndex: 'orderCount', width: 120 },
    {
      title: 'Ngày đăng ký',
      dataIndex: 'createdAt',
      width: 160,
      render: (value: string) => dayjs(value).format('DD/MM/YYYY HH:mm'),
    },
    {
      title: '',
      width: 200,
      render: (_, customer) => (
        <Popconfirm
          cancelText="Không"
          description="Mật khẩu cũ sẽ không dùng được nữa."
          okText="Cấp lại"
          onConfirm={() => resetPassword(customer)}
          title={`Cấp mật khẩu mới cho ${customer.name}?`}
        >
          <Button icon={<KeyOutlined />}>Cấp lại mật khẩu</Button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <Flex gap={16} vertical>
      {messageHolder}
      <Flex align="center" gap={12} justify="space-between" wrap>
        <Title level={4} style={{ margin: 0 }}>
          Khách hàng
        </Title>
        <Input.Search
          allowClear
          onSearch={(value) => {
            setSearch(value.trim());
            setPage(1);
          }}
          placeholder="Tìm theo tên hoặc số điện thoại"
          style={{ maxWidth: 320 }}
        />
      </Flex>
      {error ? <Alert action={<Button onClick={reload}>Thử lại</Button>} showIcon title={error} type="error" /> : null}
      <Card>
        <Table
          columns={columns}
          dataSource={data?.items ?? []}
          loading={loading}
          pagination={{
            current: page,
            pageSize: data?.pageSize,
            total: data?.total,
            onChange: setPage,
            showSizeChanger: false,
          }}
          rowKey="id"
          scroll={{ x: 800 }}
        />
      </Card>

      <Modal
        destroyOnHidden
        footer={<Button onClick={() => setResetResult(undefined)}>Đóng</Button>}
        mask={{ closable: false }}
        onCancel={() => setResetResult(undefined)}
        open={Boolean(resetResult)}
        title="Mật khẩu mới"
      >
        {resetResult ? (
          <>
            <Paragraph>
              Gửi cho {resetResult.customer.name} ({resetResult.customer.phone}). Mật khẩu chỉ hiện một lần này.
            </Paragraph>
            <Paragraph copyable={{ text: resetResult.password }}>
              <Text code style={{ fontSize: 20 }}>
                {resetResult.password}
              </Text>
            </Paragraph>
          </>
        ) : null}
      </Modal>
    </Flex>
  );
}
