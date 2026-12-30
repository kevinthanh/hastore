import path from 'node:path';
import type { NextConfig } from 'next';

const API_URL = process.env.API_URL ?? 'http://localhost:4000';

const nextConfig: NextConfig = {
  // Gốc monorepo có nhiều lockfile nên phải chỉ rõ, nếu không Next tự đoán.
  // Ảnh và API nằm ở máy chủ API nhưng trình duyệt gọi qua cùng tên miền của web.
  rewrites: async () => [
    { source: '/uploads/:path*', destination: `${API_URL}/uploads/:path*` },
    // Giỏ hàng và đặt hàng gọi từ trình duyệt, chỉ chuyển tiếp các API công khai.
    { source: '/api/public/:path*', destination: `${API_URL}/api/public/:path*` },
  ],
  turbopack: {
    root: path.join(import.meta.dirname, '../..'),
  },
};

export default nextConfig;
