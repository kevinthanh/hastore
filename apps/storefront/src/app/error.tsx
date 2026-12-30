'use client';

import { Button, Result } from 'antd';

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <div className="card">
      <Result
        status="warning"
        title="Chưa tải được dữ liệu"
        subTitle="Bạn vui lòng thử lại sau ít phút."
        extra={
          <Button type="primary" onClick={retry}>
            Thử lại
          </Button>
        }
      />
    </div>
  );
}
