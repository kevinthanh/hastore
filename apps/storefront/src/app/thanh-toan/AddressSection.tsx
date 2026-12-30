'use client';

import { Button, Checkbox, Form, Input, Modal, Radio, Tag } from 'antd';
import { useState } from 'react';
import { EnvironmentOutlined, PlusOutlined } from '@/components/icons';
import { saveAddress, type Address } from '@/lib/addresses';
import type { Customer } from '@/lib/customer';
import styles from './page.module.css';

export const formatAddress = (address: Address) => `${address.detail}, ${address.area}`;

type Props = {
  addresses: Address[];
  selected?: Address;
  onSelect: (id: string) => void;
  customer?: Customer;
  /** Đang mở hộp thoại nào: nhập địa chỉ, chọn địa chỉ hay không. */
  dialog: Dialog;
  onDialog: (dialog: Dialog) => void;
};

export type Dialog = { type: 'closed' } | { type: 'list' } | { type: 'form'; address?: Address };

type AddressForm = Pick<Address, 'name' | 'phone' | 'area' | 'detail' | 'kind' | 'isDefault'>;

export function AddressSection({ addresses, selected, onSelect, customer, dialog, onDialog }: Props) {
  const editing = dialog.type === 'form' ? dialog.address : undefined;
  const [picked, setPicked] = useState<string>();

  function handleSave(values: AddressForm) {
    const id = editing?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    saveAddress({ ...values, id, owner: customer?.phone ?? '' });
    onSelect(id);
    onDialog({ type: 'closed' });
  }

  return (
    <section className={`card ${styles.block} ${styles.address}`}>
      <h2 className={styles.addressTitle}>
        <EnvironmentOutlined /> Địa chỉ nhận hàng
      </h2>
      {selected ? (
        <div className={styles.addressRow}>
          <strong>
            {selected.name} ({selected.phone})
          </strong>
          <span>{formatAddress(selected)}</span>
          {selected.isDefault ? <Tag color="magenta">Mặc định</Tag> : null}
          <Button
            type="link"
            onClick={() => {
              setPicked(selected.id);
              onDialog({ type: 'list' });
            }}
          >
            Thay đổi
          </Button>
        </div>
      ) : (
        <Button icon={<PlusOutlined />} onClick={() => onDialog({ type: 'form' })}>
          Thêm địa chỉ nhận hàng
        </Button>
      )}

      <Modal
        cancelText="Trở lại"
        okText="Xác nhận"
        onCancel={() => onDialog({ type: 'closed' })}
        onOk={() => {
          if (picked) onSelect(picked);
          onDialog({ type: 'closed' });
        }}
        open={dialog.type === 'list'}
        title="Địa chỉ của tôi"
      >
        <Radio.Group
          vertical
          className={styles.addressList}
          value={picked}
          onChange={(event) => setPicked(event.target.value)}
        >
          {addresses.map((address) => (
            <div key={address.id} className={styles.addressItem}>
              <Radio value={address.id}>
                <strong>
                  {address.name} ({address.phone})
                </strong>
                <div>{formatAddress(address)}</div>
                <Tag>{address.kind === 'office' ? 'Văn phòng' : 'Nhà riêng'}</Tag>
                {address.isDefault ? <Tag color="magenta">Mặc định</Tag> : null}
              </Radio>
              <Button type="link" onClick={() => onDialog({ type: 'form', address })}>
                Cập nhật
              </Button>
            </div>
          ))}
        </Radio.Group>
        <Button icon={<PlusOutlined />} onClick={() => onDialog({ type: 'form' })}>
          Thêm địa chỉ mới
        </Button>
      </Modal>

      <Modal
        destroyOnHidden
        footer={null}
        onCancel={() => onDialog({ type: 'closed' })}
        open={dialog.type === 'form'}
        title={editing ? 'Cập nhật địa chỉ' : 'Địa chỉ mới'}
      >
        <Form<AddressForm>
          layout="vertical"
          requiredMark={false}
          initialValues={editing ?? { name: customer?.name, phone: customer?.phone, kind: 'home', isDefault: false }}
          onFinish={handleSave}
        >
          <div className={styles.formRow}>
            <Form.Item
              label="Họ và tên"
              name="name"
              rules={[{ required: true, whitespace: true, message: 'Nhập họ tên' }]}
            >
              <Input autoComplete="name" maxLength={100} />
            </Form.Item>
            <Form.Item
              label="Số điện thoại"
              name="phone"
              rules={[
                { required: true, message: 'Nhập số điện thoại' },
                { pattern: /^\s*(\+?84|0)(?:[\s.-]?\d){9}\s*$/, message: 'Số điện thoại không hợp lệ' },
              ]}
            >
              <Input autoComplete="tel" inputMode="tel" maxLength={20} />
            </Form.Item>
          </div>
          <Form.Item
            label="Phường/Xã, Tỉnh/Thành phố"
            name="area"
            rules={[{ required: true, whitespace: true, message: 'Nhập phường xã và tỉnh thành' }]}
          >
            <Input maxLength={120} placeholder="Ví dụ: Phường Hà Đông, Hà Nội" />
          </Form.Item>
          <Form.Item
            label="Địa chỉ cụ thể"
            name="detail"
            rules={[{ required: true, min: 8, whitespace: true, message: 'Nhập số nhà, tên đường (ít nhất 8 ký tự)' }]}
          >
            <Input.TextArea autoComplete="street-address" autoSize={{ minRows: 2 }} maxLength={170} />
          </Form.Item>
          <Form.Item label="Loại địa chỉ" name="kind">
            <Radio.Group
              optionType="button"
              options={[
                { value: 'home', label: 'Nhà riêng' },
                { value: 'office', label: 'Văn phòng' },
              ]}
            />
          </Form.Item>
          <Form.Item name="isDefault" valuePropName="checked">
            <Checkbox>Đặt làm địa chỉ mặc định</Checkbox>
          </Form.Item>
          <div className={styles.formActions}>
            <Button onClick={() => onDialog({ type: 'closed' })}>Trở lại</Button>
            <Button type="primary" htmlType="submit">
              Hoàn thành
            </Button>
          </div>
        </Form>
      </Modal>
    </section>
  );
}
