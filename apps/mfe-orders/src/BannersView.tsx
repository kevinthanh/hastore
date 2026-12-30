import { useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Flex,
  Form,
  Image,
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
  Upload,
  type TableColumnsType,
} from 'antd';
import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import EditOutlined from '@ant-design/icons/es/icons/EditOutlined';
import PlusOutlined from '@ant-design/icons/es/icons/PlusOutlined';
import UploadOutlined from '@ant-design/icons/es/icons/UploadOutlined';
import dayjs from 'dayjs';
import { apiRequest, readRequestError, resolveAssetUrl, uploadImage } from './api/client';
import { useApiQuery } from './api/useApiQuery';

const { Text, Title } = Typography;

type Banner = {
  id: string;
  position: string;
  title: string;
  imageUrl: string;
  linkUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
};

type BannerFormValues = Omit<Banner, 'id'>;

/** Khớp với BANNER_POSITIONS ở API. */
const POSITIONS = [
  { value: 'home_top', label: 'Trang chủ: slider đầu trang', size: '980 x 320' },
  { value: 'home_sidebar', label: 'Trang chủ: cột trái dưới danh mục', size: '400 x 640' },
  { value: 'home_middle', label: 'Trang chủ: slider giữa trang', size: '980 x 320' },
  { value: 'floating', label: 'Trang chủ: ô nổi góc phải', size: '200 x 220' },
  { value: 'auth_side', label: 'Đăng nhập, đăng ký: ảnh bên trái', size: '640 x 600' },
];

const INPUT_TIME_FORMAT = 'YYYY-MM-DDTHH:mm';

type BannersViewProps = {
  accessToken?: string;
  onAuthExpired?: () => void;
};

/** Giá trị là đường dẫn ảnh do Form truyền vào, chỉ đổi qua nút tải lên. */
function ImageField({ value, uploading, onUpload }: { value?: string; uploading: boolean; onUpload: (file: File) => Promise<void> }) {
  return (
    <Flex align="flex-start" gap={12} vertical>
      {value ? <Image alt="" src={resolveAssetUrl(value)} style={{ maxHeight: 180, objectFit: 'contain' }} /> : null}
      <Upload
        accept="image/jpeg,image/png,image/webp,image/gif"
        beforeUpload={(file) => {
          void onUpload(file);
          return false;
        }}
        showUploadList={false}
      >
        <Button icon={<UploadOutlined />} loading={uploading}>
          Tải ảnh lên
        </Button>
      </Upload>
    </Flex>
  );
}

export function BannersView({ accessToken, onAuthExpired }: BannersViewProps) {
  const { data, loading, error, reload } = useApiQuery<{ items: Banner[] }>({
    path: '/api/banners',
    accessToken,
    onAuthExpired,
    fallbackError: 'Không tải được danh sách banner',
  });
  const [form] = Form.useForm<BannerFormValues>();
  const [editing, setEditing] = useState<Banner | 'new'>();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [messageApi, messageHolder] = message.useMessage();
  const position = Form.useWatch('position', form);

  function openForm(banner: Banner | 'new') {
    form.resetFields();

    if (banner !== 'new') {
      form.setFieldsValue({
        ...banner,
        startsAt: banner.startsAt ? dayjs(banner.startsAt).format(INPUT_TIME_FORMAT) : null,
        endsAt: banner.endsAt ? dayjs(banner.endsAt).format(INPUT_TIME_FORMAT) : null,
      });
    }

    setEditing(banner);
  }

  async function handleUpload(file: File) {
    if (!accessToken) return;
    setUploading(true);

    try {
      const uploaded = await uploadImage(file, { accessToken, onAuthExpired });
      form.setFieldsValue({ imageUrl: uploaded.url });
      void form.validateFields(['imageUrl']);
    } catch (uploadError) {
      void messageApi.error(readRequestError(uploadError, 'Không upload được ảnh'));
    } finally {
      setUploading(false);
    }
  }

  async function request(path: string, method: 'POST' | 'PUT' | 'DELETE', body: unknown, success: string) {
    if (!accessToken) return false;

    try {
      await apiRequest(path, { accessToken, onAuthExpired, method, body, fallbackError: 'Không lưu được banner' });
      void messageApi.success(success);
      reload();
      return true;
    } catch (requestError) {
      void messageApi.error(readRequestError(requestError, 'Không lưu được banner'));
      return false;
    }
  }

  const toPayload = (values: BannerFormValues) => ({
    ...values,
    // Ô nhập giờ là giờ máy người dùng, gửi lên theo chuẩn ISO.
    startsAt: values.startsAt ? new Date(values.startsAt).toISOString() : null,
    endsAt: values.endsAt ? new Date(values.endsAt).toISOString() : null,
  });

  async function handleSave(values: BannerFormValues) {
    if (!editing) return;
    setSaving(true);
    const isNew = editing === 'new';
    const saved = await request(
      isNew ? '/api/banners' : `/api/banners/${editing.id}`,
      isNew ? 'POST' : 'PUT',
      toPayload(values),
      isNew ? 'Đã thêm banner' : 'Đã lưu banner',
    );
    setSaving(false);
    if (saved) setEditing(undefined);
  }

  const columns: TableColumnsType<Banner> = [
    {
      title: 'Ảnh',
      dataIndex: 'imageUrl',
      width: 140,
      render: (value: string) => (
        <Image alt="" height={56} src={resolveAssetUrl(value)} style={{ objectFit: 'cover' }} width={112} />
      ),
    },
    {
      title: 'Tên banner',
      dataIndex: 'title',
      render: (value: string, banner) => (
        <Flex vertical>
          <Text strong>{value}</Text>
          {banner.linkUrl ? <Text type="secondary">{banner.linkUrl}</Text> : null}
        </Flex>
      ),
    },
    {
      title: 'Vị trí',
      dataIndex: 'position',
      width: 240,
      render: (value: string) => POSITIONS.find((item) => item.value === value)?.label ?? value,
    },
    { title: 'Thứ tự', dataIndex: 'sortOrder', width: 80 },
    {
      title: 'Thời gian',
      width: 190,
      render: (_, banner) => {
        const format = (value: string | null) => (value ? dayjs(value).format('DD/MM/YYYY HH:mm') : 'không giới hạn');
        const ended = banner.endsAt && dayjs(banner.endsAt).isBefore(dayjs());
        return (
          <Flex vertical>
            <Text>Từ: {format(banner.startsAt)}</Text>
            <Text>Đến: {format(banner.endsAt)}</Text>
            {ended ? <Tag>Đã hết hạn</Tag> : null}
          </Flex>
        );
      },
    },
    {
      title: 'Hiển thị',
      dataIndex: 'isActive',
      width: 90,
      render: (value: boolean, banner) => (
        <Switch
          aria-label={`Hiển thị ${banner.title}`}
          checked={value}
          onChange={(isActive) =>
            void request(`/api/banners/${banner.id}`, 'PUT', { ...banner, isActive }, 'Đã cập nhật')
          }
        />
      ),
    },
    {
      title: '',
      width: 100,
      render: (_, banner) => (
        <Space>
          <Button aria-label="Sửa banner" icon={<EditOutlined />} onClick={() => openForm(banner)} type="text" />
          <Popconfirm
            cancelText="Không"
            okText="Xóa"
            onConfirm={() => request(`/api/banners/${banner.id}`, 'DELETE', undefined, 'Đã xóa banner')}
            title="Xóa banner này?"
          >
            <Button aria-label="Xóa banner" danger icon={<DeleteOutlined />} type="text" />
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
          Banner quảng cáo
        </Title>
        <Button icon={<PlusOutlined />} onClick={() => openForm('new')} type="primary">
          Thêm banner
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
        title={editing === 'new' ? 'Thêm banner' : 'Sửa banner'}
        width={640}
      >
        <Form
          form={form}
          initialValues={{ position: 'home_top', sortOrder: 0, isActive: true }}
          layout="vertical"
          onFinish={handleSave}
        >
          <Form.Item label="Vị trí hiển thị" name="position">
            <Select options={POSITIONS.map(({ value, label }) => ({ value, label }))} />
          </Form.Item>
          <Form.Item
            label="Tên banner"
            name="title"
            rules={[{ required: true, whitespace: true, message: 'Nhập tên banner' }]}
          >
            <Input maxLength={150} />
          </Form.Item>
          <Form.Item
            extra={`Kích thước nên dùng: ${POSITIONS.find((item) => item.value === position)?.size ?? ''} px. JPG, PNG, WEBP hoặc GIF.`}
            label="Ảnh"
            name="imageUrl"
            rules={[{ required: true, message: 'Tải ảnh banner lên' }]}
          >
            <ImageField onUpload={handleUpload} uploading={uploading} />
          </Form.Item>
          <Form.Item label="Bấm vào banner thì mở (không bắt buộc)" name="linkUrl">
            <Input placeholder="/uu-dai hoặc https://..." />
          </Form.Item>
          <Flex gap={16} wrap>
            <Form.Item label="Bắt đầu" name="startsAt">
              <Input type="datetime-local" />
            </Form.Item>
            <Form.Item label="Kết thúc" name="endsAt">
              <Input type="datetime-local" />
            </Form.Item>
            <Form.Item label="Thứ tự (nhỏ hiện trước)" name="sortOrder">
              <InputNumber precision={0} />
            </Form.Item>
            <Form.Item label="Hiển thị" name="isActive" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Flex>
        </Form>
      </Modal>
    </Flex>
  );
}
