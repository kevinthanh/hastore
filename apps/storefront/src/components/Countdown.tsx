'use client';

import { Statistic } from 'antd';
import { useRouter } from 'next/navigation';

export function Countdown({ endsAt }: { endsAt: string }) {
  const router = useRouter();

  return (
    <Statistic.Timer
      type="countdown"
      prefix="Kết thúc sau"
      value={endsAt}
      format="HH:mm:ss"
      onFinish={() => router.refresh()}
      styles={{ content: { color: '#e11d74', fontSize: 15, fontWeight: 700 } }}
    />
  );
}
