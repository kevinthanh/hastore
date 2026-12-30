'use client';

import { Pagination } from 'antd';
import styles from './ProductListing.module.css';
import { useListingParams } from './useListingParams';

export function ListingPagination({ page, limit, total }: { page: number; limit: number; total: number }) {
  const { update } = useListingParams();

  return (
    <Pagination
      align="center"
      className={styles.pagination}
      current={page}
      hideOnSinglePage
      onChange={(target) => update({ page: String(target) })}
      pageSize={limit}
      showSizeChanger={false}
      total={total}
    />
  );
}
