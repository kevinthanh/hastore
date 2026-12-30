'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/** Đọc và đổi bộ lọc trên URL. Đổi bộ lọc luôn quay về trang 1. */
export function useListingParams() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function update(changes: Record<string, string | string[] | undefined>) {
    const params = new URLSearchParams(searchParams);
    params.delete('page');

    for (const [key, value] of Object.entries(changes)) {
      params.delete(key);
      for (const item of [value ?? []].flat()) params.append(key, item);
    }

    router.push(`${pathname}?${params}`);
  }

  return { searchParams, update };
}
