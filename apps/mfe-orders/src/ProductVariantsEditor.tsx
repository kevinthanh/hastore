import { useRef, useState } from 'react';
import { App, Button, Card, Image, Input, InputNumber, Select, Space, Table, Typography, Upload, type TableColumnsType } from 'antd';
import CloseOutlined from '@ant-design/icons/es/icons/CloseOutlined';
import DeleteOutlined from '@ant-design/icons/es/icons/DeleteOutlined';
import PictureOutlined from '@ant-design/icons/es/icons/PictureOutlined';
import PlusCircleOutlined from '@ant-design/icons/es/icons/PlusCircleOutlined';
import { readRequestError, resolveAssetUrl, uploadImage } from './api/client';
import { moneyInputProps, type AuthProps } from './ProductForms';
import type { ProductAttribute, ProductVariation } from './productTypes';

const { Text } = Typography;

/** Khớp giới hạn số biến thể mỗi sản phẩm ở API. */
export const MAX_VARIANTS = 200;

export type AttributeDef = {
  id: number;
  name: string;
  values: string[];
};

/** Giá trị người dùng đã sửa ở một phiên bản. Trường undefined nghĩa là dùng giá trị mặc định. */
export type VariantEdit = {
  /** Id biến thể đã có trong DB (khi sửa sản phẩm). */
  id?: string;
  status?: string;
  sku?: string;
  barcode?: string;
  imageUrl?: string | null;
  regularPrice?: number | null;
  wholesalePrice?: number | null;
  costPrice?: number | null;
  weight?: number | null;
  weightUnit?: string;
  stockQuantity?: number | null;
};

export type VariantCombo = {
  key: string;
  attributes: ProductAttribute[];
};

export type VariantDefaults = {
  regularPrice?: number | null;
  wholesalePrice?: number | null;
  costPrice?: number | null;
  weight?: number | null;
  weightUnit?: string;
};

let defSeed = 0;

export function newAttributeDef(name = ''): AttributeDef {
  defSeed += 1;
  return { id: defSeed, name, values: [] };
}

/** Tổ hợp tất cả giá trị thuộc tính (tích Descartes), bỏ qua thuộc tính chưa có tên hoặc giá trị. */
export function buildCombos(defs: AttributeDef[]): VariantCombo[] {
  const usable = defs.filter((def) => def.name.trim() && def.values.length > 0);

  if (usable.length === 0) {
    return [];
  }

  let combos: ProductAttribute[][] = [[]];

  for (const def of usable) {
    const next: ProductAttribute[][] = [];

    for (const combo of combos) {
      for (const value of def.values) {
        next.push([...combo, { name: def.name.trim(), option: value }]);
      }
    }

    combos = next;
  }

  return combos.map((attributes) => ({ key: comboKey(attributes), attributes }));
}

export function comboKey(attributes: ProductAttribute[]) {
  return attributes.map((attribute) => `${attribute.name}:${attribute.option}`).join('|');
}

/** Dựng lại danh sách thuộc tính (tên và các giá trị) từ các biến thể đã có. */
export function defsFromVariations(variations: ProductVariation[]): AttributeDef[] {
  const defs: AttributeDef[] = [];

  for (const variation of variations) {
    for (const attribute of variation.attributes) {
      let def = defs.find((candidate) => candidate.name === attribute.name);

      if (!def) {
        def = newAttributeDef(attribute.name);
        defs.push(def);
      }

      if (!def.values.includes(attribute.option)) {
        def.values.push(attribute.option);
      }
    }
  }

  return defs.length > 0 ? defs : [newAttributeDef('Kích thước')];
}

/** Nạp dữ liệu các biến thể đã có vào bảng phiên bản, theo khóa tổ hợp thuộc tính. */
export function editsFromVariations(variations: ProductVariation[]): Record<string, VariantEdit> {
  const edits: Record<string, VariantEdit> = {};

  for (const variation of variations) {
    edits[comboKey(variation.attributes)] = {
      id: variation.id,
      status: variation.status,
      sku: variation.sku ?? '',
      barcode: variation.barcode ?? '',
      imageUrl: variation.imageUrl,
      regularPrice: variation.regularPrice === null ? null : Number(variation.regularPrice),
      wholesalePrice: variation.wholesalePrice === null ? null : Number(variation.wholesalePrice),
      costPrice: variation.costPrice === null ? null : Number(variation.costPrice),
      weight: variation.weight === null ? null : Number(variation.weight),
      weightUnit: variation.weightUnit,
      stockQuantity: variation.stockQuantity ?? 0,
    };
  }

  return edits;
}

/** Soạn thuộc tính: mỗi dòng gồm tên thuộc tính và các giá trị (gõ rồi nhấn Enter để thêm). */
export function AttributeDefsEditor({ onChange, value }: { onChange: (value: AttributeDef[]) => void; value: AttributeDef[] }) {
  function update(id: number, patch: Partial<AttributeDef>) {
    onChange(value.map((def) => (def.id === id ? { ...def, ...patch } : def)));
  }

  return (
    <div className="attribute-editor">
      <div className="attribute-editor-row attribute-editor-head">
        <Text strong>Tên thuộc tính</Text>
        <Text strong>Giá trị</Text>
        <span />
      </div>

      {value.map((def) => (
        <div className="attribute-editor-row" key={def.id}>
          <Input maxLength={50} onChange={(event) => update(def.id, { name: event.target.value })} placeholder="Ví dụ: Màu sắc" value={def.name} />
          <Select
            mode="tags"
            notFoundContent={null}
            onChange={(values: string[]) => update(def.id, { values: [...new Set(values.map((item) => item.trim()).filter(Boolean))] })}
            open={false}
            placeholder="Gõ ký tự và ấn Enter để thêm thuộc tính"
            tokenSeparators={[',']}
            value={def.values}
          />
          {value.length > 1 ? (
            <Button aria-label="Xóa thuộc tính" icon={<DeleteOutlined />} onClick={() => onChange(value.filter((item) => item.id !== def.id))} type="text" />
          ) : (
            <span />
          )}
        </div>
      ))}

      <Button icon={<PlusCircleOutlined />} onClick={() => onChange([...value, newAttributeDef()])} type="link">
        Thêm thuộc tính khác
      </Button>
    </div>
  );
}

/** Bảng "Phiên bản" sinh từ các tổ hợp thuộc tính, cho sửa SKU, mã vạch, giá, tồn kho và ảnh từng phiên bản. */
export function VariantsTable({
  accessToken,
  combos,
  defaults,
  edits,
  onAuthExpired,
  onEdit,
  onRemove,
  productName,
}: AuthProps & {
  combos: VariantCombo[];
  defaults: VariantDefaults;
  edits: Record<string, VariantEdit>;
  onEdit: (key: string, patch: VariantEdit) => void;
  /** Bỏ một tổ hợp khỏi danh sách phiên bản (không tạo hoặc xóa biến thể đó). */
  onRemove: (key: string) => void;
  productName: string;
}) {
  const columns: TableColumnsType<VariantCombo> = [
    {
      title: 'Tên phiên bản',
      key: 'name',
      fixed: 'left',
      width: 320,
      render: (_, combo) => (
        <div className="variant-name-cell">
          <VariantImageCell
            accessToken={accessToken}
            onAuthExpired={onAuthExpired}
            onChange={(imageUrl) => onEdit(combo.key, { imageUrl })}
            value={edits[combo.key]?.imageUrl ?? null}
          />
          <Text>{[productName.trim(), combo.attributes.map((attribute) => attribute.option).join(' / ')].filter(Boolean).join(' - ')}</Text>
        </div>
      ),
    },
    {
      title: 'Mã SKU',
      key: 'sku',
      width: 150,
      render: (_, combo) => <Input maxLength={100} onChange={(event) => onEdit(combo.key, { sku: event.target.value })} value={edits[combo.key]?.sku ?? ''} />,
    },
    {
      title: 'Barcode',
      key: 'barcode',
      width: 150,
      render: (_, combo) => <Input maxLength={100} onChange={(event) => onEdit(combo.key, { barcode: event.target.value })} value={edits[combo.key]?.barcode ?? ''} />,
    },
    {
      title: 'Giá bán lẻ',
      key: 'regularPrice',
      align: 'right',
      width: 160,
      render: (_, combo) => (
        <InputNumber {...moneyInputProps} onChange={(value) => onEdit(combo.key, { regularPrice: value })} value={resolveNumber(edits[combo.key]?.regularPrice, defaults.regularPrice)} />
      ),
    },
    {
      title: 'Giá bán buôn',
      key: 'wholesalePrice',
      align: 'right',
      width: 160,
      render: (_, combo) => (
        <InputNumber {...moneyInputProps} onChange={(value) => onEdit(combo.key, { wholesalePrice: value })} value={resolveNumber(edits[combo.key]?.wholesalePrice, defaults.wholesalePrice)} />
      ),
    },
    {
      title: 'Giá nhập',
      key: 'costPrice',
      align: 'right',
      width: 160,
      render: (_, combo) => (
        <InputNumber {...moneyInputProps} onChange={(value) => onEdit(combo.key, { costPrice: value })} value={resolveNumber(edits[combo.key]?.costPrice, defaults.costPrice)} />
      ),
    },
    {
      title: 'Khối lượng',
      key: 'weight',
      width: 200,
      render: (_, combo) => (
        <Space.Compact style={{ width: '100%' }}>
          <InputNumber
            min={0}
            onChange={(value) => onEdit(combo.key, { weight: value })}
            precision={2}
            style={{ width: '100%' }}
            value={resolveNumber(edits[combo.key]?.weight, defaults.weight)}
          />
          <Select
            onChange={(value) => onEdit(combo.key, { weightUnit: value })}
            options={[
              { label: 'g', value: 'g' },
              { label: 'kg', value: 'kg' },
            ]}
            style={{ width: 72 }}
            value={edits[combo.key]?.weightUnit ?? defaults.weightUnit ?? 'g'}
          />
        </Space.Compact>
      ),
    },
    {
      title: 'Tồn kho',
      key: 'stockQuantity',
      align: 'right',
      width: 130,
      render: (_, combo) => (
        <InputNumber {...moneyInputProps} onChange={(value) => onEdit(combo.key, { stockQuantity: value })} value={edits[combo.key]?.stockQuantity ?? 0} />
      ),
    },
    {
      title: '',
      key: 'remove',
      fixed: 'right',
      width: 56,
      render: (_, combo) => <Button aria-label="Bỏ phiên bản này" icon={<DeleteOutlined />} onClick={() => onRemove(combo.key)} type="text" />,
    },
  ];

  return (
    <Card className="order-page-card" title={`Phiên bản (${combos.length})`}>
      <Table<VariantCombo> columns={columns} dataSource={combos} pagination={false} rowKey="key" scroll={{ x: 1390 }} size="middle" />
      {combos.length >= MAX_VARIANTS ? <Text type="danger">Tối đa {MAX_VARIANTS} phiên bản cho mỗi sản phẩm.</Text> : null}
    </Card>
  );
}

/** Ô ảnh vuông của một phiên bản: bấm để chọn ảnh, nút x để xóa. */
function VariantImageCell({
  accessToken,
  onAuthExpired,
  onChange,
  value,
}: AuthProps & {
  onChange: (value: string | null) => void;
  value: string | null;
}) {
  const { message } = App.useApp();
  const [uploading, setUploading] = useState(false);
  const uploadingRef = useRef(false);

  async function handleUpload(file: File) {
    if (!accessToken || uploadingRef.current) return;

    uploadingRef.current = true;
    setUploading(true);

    try {
      const uploaded = await uploadImage(file, { accessToken, onAuthExpired });
      onChange(uploaded.url);
    } catch (uploadError) {
      void message.error(readRequestError(uploadError, 'Không upload được ảnh'));
    } finally {
      uploadingRef.current = false;
      setUploading(false);
    }
  }

  return (
    <div className="variant-thumb">
      <Upload
        accept="image/jpeg,image/png,image/webp,image/gif"
        beforeUpload={(file) => {
          void handleUpload(file);
          return false;
        }}
        showUploadList={false}
      >
        <div aria-label="Chọn ảnh phiên bản" className={uploading ? 'variant-thumb-box uploading' : 'variant-thumb-box'} role="button" tabIndex={0}>
          {value ? <Image preview={false} src={resolveAssetUrl(value)} /> : <PictureOutlined />}
        </div>
      </Upload>
      {value ? (
        <button aria-label="Xóa ảnh phiên bản" className="image-gallery-remove" onClick={() => onChange(null)} type="button">
          <CloseOutlined />
        </button>
      ) : null}
    </div>
  );
}

function resolveNumber(edited: number | null | undefined, fallback: number | null | undefined) {
  return edited === undefined ? (fallback ?? null) : edited;
}
