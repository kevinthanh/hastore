import type { Metadata } from 'next';
import { Button, Result } from 'antd';

export const metadata: Metadata = { title: 'Không tìm thấy trang' };

export default function NotFound() {
  return (
    <div className="card">
      <Result
        status="404"
        title="Không tìm thấy trang"
        subTitle="Trang này chưa có hoặc đã được chuyển đi."
        extra={
          <Button type="primary" href="/">
            Về trang chủ
          </Button>
        }
      />
    </div>
  );
}
