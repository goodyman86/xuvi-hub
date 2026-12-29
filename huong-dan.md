# XuVi Hub — Hướng dẫn cài đặt & sử dụng

Trung tâm điều khiển cá nhân trên **Cloudflare Workers + D1** để theo dõi lượt xem, hộp thư góp ý cho các dự án (**Numi**, **SignVN**, **Lumen VN**) và đồng bộ 2 chiều xử lý đơn + góp ý trực tiếp với Numi.

---

## 1. Cấu hình danh sách dự án

Mở file `src/cau-hinh-du-an.js`:
- Cập nhật `url` thật của từng dự án (`numi`, `signvn`, `lumenvn`).
- Sau này muốn thêm dự án thứ 4, 5: chỉ cần thêm **1 dòng** mới `{ id, ten, url, mau }` vào mảng `DANH_SACH_DU_AN`. Cả API, thẻ dự án và bộ lọc góp ý sẽ tự động cập nhật.

---

## 2. Chạy thử trên máy (Local)

```bash
npm install
cp .dev.vars.example .dev.vars
# Mở .dev.vars và đặt mật khẩu bạn muốn cho ADMIN_PASSWORD

npm run db:migrate:local
npm run dev
```

Mở trình duyệt tại địa chỉ Wrangler hiển thị (mặc định `http://localhost:8787`), nhập mật khẩu trong `.dev.vars` để mở khóa.

---

## 3. Triển khai lên Cloudflare Workers + D1

1. Tạo cơ sở dữ liệu D1:
   ```bash
   npx wrangler d1 create xuvi-hub-db
   ```
   Sao chép `database_id` trả về và dán vào `wrangler.jsonc`.

2. Chạy migration tạo 2 bảng `luot_xem` và `gop_y` trên D1 thật:
   ```bash
   npm run db:migrate:remote
   ```

3. Đặt mật khẩu quản trị và khóa kết nối Numi (lưu dạng Secret, không lưu trong mã nguồn):
   ```bash
   npx wrangler secret put ADMIN_PASSWORD
   # Tùy chọn: lấy đơn hàng Numi trực tiếp vào XuVi Hub (nhập đúng giá trị ADMIN_KEY của Numi)
   npx wrangler secret put NUMI_ADMIN_KEY
   # Tùy chọn: bật nút "Xem bản đầy đủ ↗" mở thẳng bản full Numi (nhập đúng ADMIN_BYPASS_KEY của Numi)
   npx wrangler secret put NUMI_BYPASS_KEY
   ```
   *(Tài khoản đăng nhập mặc định là `admin`. Nếu muốn đổi tên đăng nhập khác, chạy thêm `npx wrangler secret put ADMIN_USERNAME`.)*

4. Deploy Worker:
   ```bash
   npm run deploy
   ```

---

## 4. Nhúng vào Numi, SignVN, Lumen VN

Thêm 1 thẻ `<script>` vào cuối `<head>` hoặc `<body>` của mỗi trang web (đổi `data-project` tương ứng với `id` trong `src/cau-hinh-du-an.js`):

```html
<!-- Numi -->
<script src="https://xuvi-hub.goodyman86-a14.workers.dev/theo-doi.js" data-project="numi" defer></script>

<!-- SignVN -->
<script src="https://xuvi-hub.goodyman86-a14.workers.dev/theo-doi.js" data-project="signvn" defer></script>

<!-- Lumen VN -->
<script src="https://xuvi-hub.goodyman86-a14.workers.dev/theo-doi.js" data-project="lumenvn" defer></script>
```

Khi trang tải xong, `theo-doi.js` tự gửi `POST /api/view`. Khi người dùng gửi góp ý trên trang của bạn, chỉ cần gọi thẳng:

```js
const ketQua = await window.guiGopY('Góp ý từ người dùng...', 'email@example.com');
if (ketQua.ok) {
  alert('Cảm ơn bạn đã góp ý!');
}
```
