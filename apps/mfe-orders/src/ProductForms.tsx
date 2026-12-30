import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Col,
  DatePicker,
  Flex,
  Form,
  Image,
  Input,
  InputNumber,
  App,
  Modal,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Typography,
  Upload,
  type FormInstance,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import CloseOutlined from '@ant-design/icons/es/icons/CloseOutlined';
import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import PlusOutlined from '@ant-design/icons/es/icons/PlusOutlined';
import UploadOutlined from '@ant-design/icons/es/icons/UploadOutlined';
import { apiRequest, readRequestError, resolveAssetUrl, uploadImage } from './api/client';
import type {
  Product,
  ProductAttribute,
  ProductVariation,
  ProductVariationPayload,
  StockPricePayload,
} from './productTypes';

const { Text } = Typography;

export type AuthProps = {
  accessToken?: string;
  onAuthExpired?: () => void;
};

export type StockPriceValues = {
  sku?: string;
  barcode?: string;
  status?: string;
  regularPrice?: number | null;
  wholesalePrice?: number | null;
  costPrice?: number | null;
  salePrice?: number | null;
  saleRange?: [Dayjs | null, Dayjs | null] | null;
  manageStock?: boolean;
  stockQuantity?: number | null;
  stockStatus?: string;
  imageUrl?: string | null;
};

export type VariationValues = StockPriceValues & {
  id?: string;
  weight?: number | null;
  weightUnit?: string;
  attributes?: ProductAttribute[];
};

export const productStatusOptions = [
  { label: 'Đang bán', value: 'publish' },
  { label: 'Bản nháp', value: 'draft' },
  { label: 'Riêng tư', value: 'private' },
];

const stockStatusOptions = [
  { label: 'Còn hàng', value: 'instock' },
  { label: 'Hết hàng', value: 'outofstock' },
  { label: 'Chờ hàng', value: 'onbackorder' },
];

export const defaultStockPriceValues: StockPriceValues = {
  status: 'publish',
  manageStock: true,
  stockQuantity: 0,
  stockStatus: 'instock',
};

export const moneyInputProps = {
  min: 0,
  precision: 0,
  style: { width: '100%' },
  formatter: (value: number | string | undefined) => `${value ?? ''}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
  parser: (value: string | undefined) => Number((value ?? '').replace(/\./g, '')) || 0,
};

/** Tạo mới hoặc sửa một biến thể của sản phẩm. */
export function VariationFormModal({
  accessToken,
  onAuthExpired,
  onClose,
  onSaved,
  open,
  product,
  variation,
}: AuthProps & {
  onClose: () => void;
  onSaved: (product: Product) => void;
  open: boolean;
  product: Product;
  variation: ProductVariation | null;
}) {
  const [form] = Form.useForm<VariationValues>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(variation);

  function handleAfterOpenChange(visible: boolean) {
    if (!visible) {
      form.resetFields();
      setError(null);
      return;
    }

    form.setFieldsValue(
      variation
        ? {
            ...toStockPriceValues(variation),
            weight: variation.weight === null ? null : Number(variation.weight),
            weightUnit: variation.weightUnit,
            attributes: variation.attributes,
          }
        : { ...defaultStockPriceValues, weightUnit: 'g', attributes: suggestAttributeNames(product) },
    );
  }

  async function submit() {
    const values = await form.validateFields();
    if (!accessToken) return;

    setSaving(true);
    setError(null);

    const basePath = `/api/products/${product.id}/variations`;

    try {
      const saved = await apiRequest<Product>(isEdit ? `${basePath}/${variation?.id}` : basePath, {
        accessToken,
        onAuthExpired,
        method: isEdit ? 'PATCH' : 'POST',
        body: toVariationPayload(values),
        fallbackError: 'Không lưu được biến thể',
      });
      onSaved(saved);
    } catch (requestError) {
      setError(readRequestError(requestError, 'Không lưu được biến thể'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      afterOpenChange={handleAfterOpenChange}
      confirmLoading={saving}
      destroyOnHidden
      forceRender
      mask={{ closable: false }}
      okText={isEdit ? 'Lưu thay đổi' : 'Thêm biến thể'}
      onCancel={onClose}
      onOk={() => void submit()}
      open={open}
      title={isEdit ? 'Sửa biến thể' : `Thêm biến thể cho ${product.name}`}
      width={760}
    >
      <Form<VariationValues> form={form} layout="vertical">
        {error ? <Alert className="orders-alert" description={error} showIcon type="error" /> : null}
        <AttributeFields name="attributes" />
        <Row gutter={12}>
          <Col md={8} xs={12}>
            <Form.Item label="SKU" name="sku">
              <Input allowClear maxLength={100} />
            </Form.Item>
          </Col>
          <Col md={8} xs={12}>
            <Form.Item label="Mã vạch" name="barcode">
              <Input allowClear maxLength={100} />
            </Form.Item>
          </Col>
          <Col md={8} xs={24}>
            <Form.Item label="Trạng thái" name="status">
              <Select options={productStatusOptions} />
            </Form.Item>
          </Col>
          <Col md={8} xs={24}>
            <Form.Item label="Khối lượng">
              <Space.Compact style={{ width: '100%' }}>
                <Form.Item name="weight" noStyle>
                  <InputNumber min={0} precision={2} style={{ width: '100%' }} />
                </Form.Item>
                <Form.Item name="weightUnit" noStyle>
                  <Select options={[{ label: 'g', value: 'g' }, { label: 'kg', value: 'kg' }]} style={{ width: 80 }} />
                </Form.Item>
              </Space.Compact>
            </Form.Item>
          </Col>
          <Col md={8} xs={24}>
            <Form.Item label="Ảnh" name="imageUrl">
              <ImageUploadField accessToken={accessToken} onAuthExpired={onAuthExpired} />
            </Form.Item>
          </Col>
        </Row>
        <StockPriceFields form={form} />
      </Form>
    </Modal>
  );
}

/** Ô upload một ảnh, value là đường dẫn ảnh đã upload. Dùng như control của Form.Item. */
export function ImageUploadField({
  accessToken,
  onAuthExpired,
  onChange,
  value,
}: AuthProps & {
  onChange?: (value: string | null) => void;
  value?: string | null;
}) {
  const { message } = App.useApp();
  const [uploading, setUploading] = useState(false);

  async function handleUpload(file: File) {
    if (!accessToken) return;

    setUploading(true);
    try {
      const uploaded = await uploadImage(file, { accessToken, onAuthExpired });
      onChange?.(uploaded.url);
    } catch (uploadError) {
      void message.error(readRequestError(uploadError, 'Không upload được ảnh'));
    } finally {
      setUploading(false);
    }
  }

  return (
    <Flex align="center" gap={8}>
      {value ? <Image height={40} src={resolveAssetUrl(value)} width={40} /> : null}
      <Upload
        accept="image/jpeg,image/png,image/webp,image/gif"
        beforeUpload={(file) => {
          void handleUpload(file);
          return false;
        }}
        showUploadList={false}
      >
        <Button icon={<UploadOutlined />} loading={uploading} size="small">
          {value ? 'Đổi ảnh' : 'Tải ảnh'}
        </Button>
      </Upload>
      {value ? (
        <Button aria-label="Xóa ảnh" danger icon={<DeleteOutlined />} onClick={() => onChange?.(null)} size="small" type="text" />
      ) : null}
    </Flex>
  );
}

const MAX_PRODUCT_IMAGES = 10;

/** Thẻ "Ảnh sản phẩm": ô thêm ảnh và danh sách ảnh có nút xóa. Ảnh đầu tiên là ảnh chính. Dùng như control của Form.Item. */
export function ImageGalleryCard({
  accessToken,
  onAuthExpired,
  onChange,
  value = [],
}: AuthProps & {
  onChange?: (value: string[]) => void;
  value?: string[];
}) {
  const { message } = App.useApp();
  const [uploadingCount, setUploadingCount] = useState(0);
  // Nhiều file được chọn cùng lúc sẽ upload song song, nên giữ danh sách mới nhất ở ref để không ghi đè nhau.
  const latestRef = useRef(value);

  useEffect(() => {
    latestRef.current = value;
  }, [value]);

  async function handleUpload(file: File) {
    if (!accessToken) return;

    if (latestRef.current.length >= MAX_PRODUCT_IMAGES) {
      void message.warning(`Mỗi sản phẩm chỉ được tối đa ${MAX_PRODUCT_IMAGES} ảnh.`);
      return;
    }

    setUploadingCount((count) => count + 1);

    try {
      const uploaded = await uploadImage(file, { accessToken, onAuthExpired });
      const next = [...latestRef.current, uploaded.url].slice(0, MAX_PRODUCT_IMAGES);
      latestRef.current = next;
      onChange?.(next);
    } catch (uploadError) {
      void message.error(readRequestError(uploadError, 'Không upload được ảnh'));
    } finally {
      setUploadingCount((count) => count - 1);
    }
  }

  function removeImage(url: string) {
    const next = latestRef.current.filter((image) => image !== url);
    latestRef.current = next;
    onChange?.(next);
  }

  return (
    <Card
      className="order-page-card"
      extra={
        value.length > 0 ? (
          <Button
            onClick={() => {
              latestRef.current = [];
              onChange?.([]);
            }}
            type="link"
          >
            Xóa tất cả
          </Button>
        ) : null
      }
      title={`Ảnh sản phẩm (${value.length})`}
    >
      <div className="image-gallery">
        <Upload
          accept="image/jpeg,image/png,image/webp,image/gif"
          beforeUpload={(file) => {
            void handleUpload(file);
            return false;
          }}
          disabled={value.length >= MAX_PRODUCT_IMAGES}
          multiple
          showUploadList={false}
        >
          <div className="image-gallery-add" role="button" tabIndex={0}>
            {uploadingCount > 0 ? <Spin /> : <PlusOutlined />}
          </div>
        </Upload>

        <Image.PreviewGroup>
          {value.map((url, index) => (
            <div className="image-gallery-item" key={url}>
              <Image height={90} src={resolveAssetUrl(url)} width={90} />
              {index === 0 && value.length > 1 ? <span className="image-gallery-main">Ảnh chính</span> : null}
              <button aria-label="Xóa ảnh" className="image-gallery-remove" onClick={() => removeImage(url)} type="button">
                <CloseOutlined />
              </button>
            </div>
          ))}
        </Image.PreviewGroup>
      </div>
    </Card>
  );
}

export function StockPriceFields({ form }: { form: FormInstance }) {
  const manageStock = Form.useWatch('manageStock', form) as boolean | undefined;

  return (
    <Row gutter={12}>
      <Col md={8} xs={12}>
        <Form.Item label="Giá bán lẻ" name="regularPrice" rules={[{ required: true, message: 'Nhập giá bán' }]}>
          <InputNumber {...moneyInputProps} />
        </Form.Item>
      </Col>
      <Col md={8} xs={12}>
        <Form.Item label="Giá bán buôn" name="wholesalePrice">
          <InputNumber {...moneyInputProps} />
        </Form.Item>
      </Col>
      <Col md={8} xs={12}>
        <Form.Item label="Giá nhập" name="costPrice">
          <InputNumber {...moneyInputProps} />
        </Form.Item>
      </Col>
      <Col md={8} xs={12}>
        <SalePriceField />
      </Col>
      <Col md={16} xs={24}>
        <Form.Item label="Thời gian khuyến mãi" name="saleRange" tooltip="Để trống để áp dụng giá khuyến mãi không giới hạn">
          <DatePicker.RangePicker allowEmpty={[true, true]} className="full-width-input" format="DD/MM/YYYY HH:mm" showTime />
        </Form.Item>
      </Col>
      <Col md={8} xs={12}>
        <Form.Item label="Quản lý tồn kho theo số lượng" name="manageStock" valuePropName="checked">
          <Switch />
        </Form.Item>
      </Col>
      {manageStock ? (
        <Col md={8} xs={12}>
          <Form.Item label="Số lượng tồn" name="stockQuantity" rules={[{ required: true, message: 'Nhập số lượng tồn' }]}>
            <InputNumber {...moneyInputProps} />
          </Form.Item>
        </Col>
      ) : (
        <Col md={8} xs={12}>
          <Form.Item label="Trạng thái tồn kho" name="stockStatus">
            <Select options={stockStatusOptions} />
          </Form.Item>
        </Col>
      )}
    </Row>
  );
}

/** Giá khuyến mãi, phải nhỏ hơn giá bán lẻ. Dùng trong Form có trường `regularPrice`. */
export function SalePriceField() {
  return (
    <Form.Item
      dependencies={['regularPrice']}
      label="Giá khuyến mãi"
      name="salePrice"
      rules={[
        ({ getFieldValue }) => ({
          validator: async (_, value: number | null | undefined) => {
            const regularPrice = getFieldValue('regularPrice') as number | null | undefined;
            if (value !== null && value !== undefined && regularPrice !== null && regularPrice !== undefined && value >= regularPrice) {
              throw new Error('Giá khuyến mãi phải nhỏ hơn giá bán lẻ');
            }
          },
        }),
      ]}
    >
      <InputNumber {...moneyInputProps} />
    </Form.Item>
  );
}

export function AttributeFields({ name }: { name: string | Array<string | number> }) {
  return (
    <Form.List
      name={name}
      rules={[
        {
          validator: async (_, attributes: ProductAttribute[] | undefined) => {
            if (!attributes?.length) throw new Error('Cần ít nhất một thuộc tính');
          },
        },
      ]}
    >
      {(fields, { add, remove }, { errors }) => (
        <>
          <Text strong>Thuộc tính</Text>
          {fields.map((field) => (
            <Row gutter={8} key={field.key}>
              <Col span={10}>
                <Form.Item name={[field.name, 'name']} rules={[{ required: true, whitespace: true, message: 'Tên thuộc tính' }]}>
                  <Input placeholder="Ví dụ: Màu" />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name={[field.name, 'option']} rules={[{ required: true, whitespace: true, message: 'Giá trị' }]}>
                  <Input placeholder="Ví dụ: Đỏ" />
                </Form.Item>
              </Col>
              <Col span={2}>
                <Button aria-label="Xóa thuộc tính" icon={<DeleteOutlined />} onClick={() => remove(field.name)} type="text" />
              </Col>
            </Row>
          ))}
          <Form.ErrorList errors={errors} />
          <Button icon={<PlusOutlined />} onClick={() => add({ name: '', option: '' })} size="small" type="dashed">
            Thêm thuộc tính
          </Button>
        </>
      )}
    </Form.List>
  );
}

export function toStockPriceValues(item: Product | ProductVariation): StockPriceValues {
  return {
    sku: item.sku ?? undefined,
    barcode: item.barcode ?? undefined,
    status: item.status,
    regularPrice: toNumberOrNull(item.regularPrice),
    wholesalePrice: toNumberOrNull(item.wholesalePrice),
    costPrice: toNumberOrNull(item.costPrice),
    salePrice: toNumberOrNull(item.salePrice),
    saleRange:
      item.dateOnSaleFrom || item.dateOnSaleTo
        ? [item.dateOnSaleFrom ? dayjs(item.dateOnSaleFrom) : null, item.dateOnSaleTo ? dayjs(item.dateOnSaleTo) : null]
        : null,
    manageStock: item.manageStock,
    stockQuantity: item.stockQuantity,
    stockStatus: item.stockStatus,
    imageUrl: item.imageUrl,
  };
}

export function toStockPricePayload(values: StockPriceValues): StockPricePayload {
  const manageStock = values.manageStock ?? true;

  return {
    sku: values.sku?.trim() || null,
    barcode: values.barcode?.trim() || null,
    status: values.status,
    regularPrice: values.regularPrice ?? null,
    wholesalePrice: values.wholesalePrice ?? null,
    costPrice: values.costPrice ?? null,
    salePrice: values.salePrice ?? null,
    dateOnSaleFrom: values.saleRange?.[0]?.toISOString() ?? null,
    dateOnSaleTo: values.saleRange?.[1]?.toISOString() ?? null,
    manageStock,
    stockQuantity: manageStock ? (values.stockQuantity ?? 0) : null,
    stockStatus: manageStock ? undefined : values.stockStatus,
    imageUrl: values.imageUrl ?? null,
  };
}

export function toVariationPayload(values: VariationValues): ProductVariationPayload {
  return {
    ...toStockPricePayload({ ...defaultStockPriceValues, ...values }),
    id: values.id,
    weight: values.weight ?? null,
    weightUnit: values.weightUnit,
    attributes: (values.attributes ?? []).map((attribute) => ({ name: attribute.name.trim(), option: attribute.option.trim() })),
  };
}

/** Gợi ý tên thuộc tính theo các biến thể đã có (ví dụ Màu, Size). */
function suggestAttributeNames(product: Product): ProductAttribute[] {
  const names = product.variations[0]?.attributes.map((attribute) => attribute.name) ?? [];
  return names.length ? names.map((name) => ({ name, option: '' })) : [{ name: '', option: '' }];
}

function toNumberOrNull(value: string | null | undefined) {
  if (value === undefined || value === null || value === '') return null;
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : null;
}
