# Hastore Admin Platform

Nền tảng quản lý đơn hàng và báo cáo cho `hastore.vn`.

## Giai đoạn hiện tại

- Backend NodeJS/TypeScript tại `apps/api`.
- Đồng bộ đơn hàng từ WooCommerce REST API.
- Lưu đơn hàng vào PostgreSQL bằng Prisma.
- Cung cấp API cho React admin ở giai đoạn tiếp theo.

## Chạy backend local

1. Cài dependencies:

```bash
npm install
```

2. Tạo file môi trường:

```bash
cp apps/api/.env.example apps/api/.env
```

3. Điền WooCommerce key và database URL trong `apps/api/.env`.

4. Chạy PostgreSQL local nếu chưa có database riêng:

```bash
docker compose up -d postgres
```

5. Generate Prisma client và migrate database:

```bash
npm run prisma:generate
npm run prisma:migrate
```

6. Chạy API:

```bash
npm run dev:api
```

## API đầu tiên

```txt
GET  /health
POST /api/orders/sync
GET  /api/orders
GET  /api/orders/:wooOrderId
POST /api/orders/stream-token
GET  /api/orders/stream?token=<short-lived-stream-token>
```

Ví dụ sync 50 đơn gần nhất:

```bash
curl -X POST http://localhost:4000/api/orders/sync ^
  -H "Content-Type: application/json" ^
  -d "{\"perPage\":50}"
```

## Chạy frontend micro frontend

Backend cần chạy trước ở:

```txt
http://localhost:4000
```

Sau đó build remote orders app và serve `remoteEntry.js`:

```bash
npm run build:orders
npm run preview:orders
```

Mở host admin shell:

```bash
npm run dev:admin
```

URL sử dụng:

```txt
Admin shell: http://localhost:5173
Orders remote: http://localhost:4174/assets/remoteEntry.js
```

Chạy toàn bộ môi trường dev bằng một lệnh:

```bash
pnpm dev:full
```

Lệnh này chạy API, admin shell, orders remote preview và orders remote build watch. Khi orders remote build lại, admin shell sẽ tự reload trình duyệt để nhận bundle mới.

Ghi chú: với `@originjs/vite-plugin-federation`, host có thể chạy dev bằng Vite, còn remote nên build trước rồi preview để có `remoteEntry.js`.

## Đăng nhập

Admin shell gọi backend JWT auth qua:

```txt
POST /api/auth/login
GET  /api/auth/me
POST /api/auth/logout
```

Tạo hoặc cập nhật tài khoản admin đầu tiên từ `.env`:

```bash
npm run seed:admin
```

Tài khoản local mặc định:

```txt
Email: admin@hastore.local
Username: admin
Phone: 0900000000
Password: admin
```

Session được lưu trong `localStorage` với JWT access token. Các API `/api/orders` bắt buộc có header `Authorization: Bearer <token>`.
Backend có giới hạn số lần gọi login/reset password trong một khoảng thời gian ngắn. Khi đăng xuất, JWT hiện tại được ghi vào bảng `RevokedAccessToken` để không dùng lại được.

## Realtime đơn hàng

Backend nhận webhook WooCommerce tại:

```txt
POST /api/webhooks/order
```

Luồng realtime: WooCommerce gọi webhook -> API lưu đơn vào PostgreSQL -> nếu là đơn mới thì phát SSE `new-order` -> màn đơn hàng tự reload, hiện toast và tăng badge chuông.

Khi deploy thật, webhook WooCommerce cần trỏ tới URL HTTPS public của API, ví dụ:

```txt
https://admin-domain-cua-ban.com/api/webhooks/order
```

Nếu đặt secret trong WooCommerce webhook thì điền cùng giá trị vào `WOOCOMMERCE_WEBHOOK_SECRET`.

## Quên mật khẩu

Backend hiện có luồng reset mật khẩu:

```txt
POST /api/auth/forgot-password
POST /api/auth/reset-password
```

Ở môi trường local/dev, chỉ trả `resetToken` trực tiếp khi bật biến `ALLOW_RESET_TOKEN_RESPONSE=true`. Tính năng này dùng để test nhanh modal "Quên mật khẩu?" của màn login.

Ở production, không trả token về browser; cần nối thêm email sender để gửi link reset mật khẩu.
