'use client';

import { Select } from 'antd';
import { useListingParams } from './useListingParams';

const SORT_OPTIONS = [
  { label: 'Mới nhất', value: 'newest' },
  { label: 'Bán chạy', value: 'bestselling' },
  { label: 'Giá thấp đến cao', value: 'price_asc' },
  { label: 'Giá cao đến thấp', value: 'price_desc' },
];

export function ListingSort() {
  const { searchParams, update } = useListingParams();

  return (
    <Select
      aria-label="Sắp xếp"
      options={SORT_OPTIONS}
      style={{ width: 170 }}
      value={searchParams.get('sort') ?? 'newest'}
      onChange={(sort) => update({ sort })}
    />
  );
}
