import { lazy, Suspense, useState } from 'react';
import { Button, Spin } from 'antd';
import EyeOutlined from '@ant-design/icons/es/icons/EyeOutlined';
import type { TryOnConfig } from './tryOnTypes';

// Lazy-load the modal so MediaPipe is never fetched unless user opens it
const TryOnModal = lazy(() => import('./TryOnModal').then((m) => ({ default: m.TryOnModal })));

type TryOnButtonProps = {
  config: TryOnConfig;
  productName: string;
};

export function TryOnButton({ config, productName }: TryOnButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button icon={<EyeOutlined />} onClick={() => setOpen(true)} size="small" type="default">
        Thử ngay
      </Button>

      {open && (
        <Suspense fallback={<Spin size="small" />}>
          <TryOnModal
            key={`${config.type}-${config.color}`}
            config={config}
            onClose={() => setOpen(false)}
            open={open}
            productName={productName}
          />
        </Suspense>
      )}
    </>
  );
}
