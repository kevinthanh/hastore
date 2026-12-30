'use client';

import { Button, Checkbox, Drawer, Radio } from 'antd';
import { useState } from 'react';
import { FilterOutlined } from './icons';
import styles from './ProductListing.module.css';
import { useListingParams } from './useListingParams';

const PRICE_RANGES = [
  { label: 'Tất cả', min: '', max: '' },
  { label: 'Dưới 100.000đ', min: '', max: '100000' },
  { label: '100.000đ - 200.000đ', min: '100000', max: '200000' },
  { label: '200.000đ - 300.000đ', min: '200000', max: '300000' },
  { label: 'Trên 300.000đ', min: '300000', max: '' },
].map((range) => ({ ...range, value: `${range.min}-${range.max}` }));

export function ListingFilters({ brands, showOnSale }: { brands: string[]; showOnSale: boolean }) {
  const { searchParams, update } = useListingParams();
  const [open, setOpen] = useState(false);

  const filters = (
    <>
      {showOnSale ? (
        <div className={styles.filterGroup}>
          <Checkbox
            checked={searchParams.get('onSale') === 'true'}
            onChange={(event) => update({ onSale: event.target.checked ? 'true' : undefined })}
          >
            Đang giảm giá
          </Checkbox>
        </div>
      ) : null}
      <div className={styles.filterGroup}>
        <h2 className={styles.filterTitle}>Khoảng giá</h2>
        <Radio.Group
          vertical
          options={PRICE_RANGES}
          value={`${searchParams.get('minPrice') ?? ''}-${searchParams.get('maxPrice') ?? ''}`}
          onChange={(event) => {
            const [min, max] = String(event.target.value).split('-');
            update({ minPrice: min || undefined, maxPrice: max || undefined });
          }}
        />
      </div>
      {brands.length ? (
        <div className={styles.filterGroup}>
          <h2 className={styles.filterTitle}>Thương hiệu</h2>
          <Checkbox.Group
            className={styles.options}
            options={brands}
            value={searchParams.getAll('brand')}
            onChange={(brand) => update({ brand })}
          />
        </div>
      ) : null}
    </>
  );

  return (
    <>
      <aside className={`card ${styles.filters}`} aria-label="Bộ lọc">
        {filters}
      </aside>
      <Button className={styles.filterButton} icon={<FilterOutlined />} onClick={() => setOpen(true)}>
        Bộ lọc
      </Button>
      <Drawer open={open} onClose={() => setOpen(false)} placement="right" size={300} title="Bộ lọc">
        {filters}
      </Drawer>
    </>
  );
}
