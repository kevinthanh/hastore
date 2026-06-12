import { Alert } from 'antd';

export default function RemoteOrdersFallback() {
  return (
    <Alert
      description="Hãy build và preview mfe-orders ở port 4174 trước khi mở admin shell."
      message="Chưa tải được module đơn hàng"
      showIcon
      type="warning"
    />
  );
}
