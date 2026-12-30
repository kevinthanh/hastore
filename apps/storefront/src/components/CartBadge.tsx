'use client';

import { Badge } from 'antd';
import type { ReactNode } from 'react';
import { useCart } from '@/lib/cart';

export function CartBadge({ children }: { children: ReactNode }) {
  const count = useCart().reduce((total, item) => total + item.quantity, 0);

  return (
    <Badge count={count} size="small">
      {children}
    </Badge>
  );
}
