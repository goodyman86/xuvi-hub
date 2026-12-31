# XuVi Hub — Hướng dẫn cài đặt & sử dụng

Trung tâm điều khiển cá nhân trên **Cloudflare Workers + D1** để theo dõi lượt xem, hộp thư góp ý cho các dự án (**Numi**, **SignVN**, **Lumen VN**) và đồng bộ 2 chiều xử lý đơn + góp ý trực tiếp với Numi.

---

## 1. Cấu hình danh sách dự án & tự động đồng bộ

- **Thêm dự án mới (thứ 4, 5, ...)**: mở `src/cau-hinh-du-an.js` và thêm **1 dòng** `{ id, ten, url, mau }` vào mảng `DANH_SACH_DU_AN` — API, 4 ô tổng quan, thẻ dự án và bộ lọc góp ý tự cập nhật theo. Đồng thời rà soát thêm các chỗ liên quan (đã ghi sẵn checklist trong `AGENTS.md`: `huong-dan.md`, `public/manifest.webmanifest`, `wrangler.jsonc`, `test/kiem-thu-api.test.js`).
- **Thêm mục mới bên Numi (như `Bài tây` / `BAITAY` hay các mục sau này)**: XuVi Hub đọc hoàn toàn động từ `/api/hop-thu` của Numi nên bảng **Nút "Xem bản đầy đủ"**, lịch sử tăng/giảm theo ngày, danh sách đơn và ô tra đơn NCF đều **tự động hiện mục mới** mà không cần sửa code.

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

---

## 5. Đếm lượt chia sẻ, mở từ link/QR và cài app

App gửi `POST /api/track-share` với `{ du_an, loai_su_kien, nguon }`:

- `du_an`: `numi`, `signvn` hoặc `lumen`
- `loai_su_kien`: `share_click`, `share_open` hoặc `app_install`
- `nguon`: `link` hoặc `qr`, bỏ trống nếu không rõ (lượt cài app luôn lưu trống)

Chỉ các domain khai báo trong `DANH_SACH_DU_AN` gửi được. Bảng `su_kien_chia_se` tự tạo ở lần gọi đầu, không cần chạy migration tay.

Đặt đoạn dưới vào **1 file `.js`** của từng app (CSP của Numi và SignVN chặn script viết thẳng trong HTML). Ở Numi, nạp file này **trước** `numi.js`, vì `numi.js` xóa `?ref=` khỏi địa chỉ sau khi đọc.

```js
const HUB_TRACK_URL = 'https://xuvi-hub.goodyman86-a14.workers.dev/api/track-share';
const TEN_DU_AN = 'numi'; // đổi thành 'signvn' hoặc 'lumen'

function guiSuKienChiaSe(loai_su_kien, nguon) {
  fetch(HUB_TRACK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ du_an: TEN_DU_AN, loai_su_kien, nguon }),
    keepalive: true,
  }).catch(() => {});
}

function demMotLan(khoa, loai_su_kien, nguon) {
  try {
    if (localStorage.getItem(khoa)) return;
    localStorage.setItem(khoa, '1');
  } catch {
    return; // trình duyệt chặn localStorage thì bỏ qua, tránh đếm lặp
  }
  guiSuKienChiaSe(loai_su_kien, nguon);
}

// 1. Mở app từ link/QR chia sẻ. Numi dùng ?ref=<mã VIP> nên mọi mã ref đều tính là mở từ chia sẻ
const thamSo = new URLSearchParams(window.location.search);
const ref = thamSo.get('ref');
if (TEN_DU_AN === 'numi' ? ref : ['share', 'link', 'qr'].includes(ref)) {
  const laQr = ref === 'qr' || thamSo.get('nguon') === 'qr';
  demMotLan('da_dem_mo_chia_se', 'share_open', laQr ? 'qr' : 'link');
}

// 2. Cài PWA (Android / Chrome) hoặc mở lần đầu từ màn hình chính (iOS)
window.addEventListener('appinstalled', () => demMotLan('da_dem_cai_app', 'app_install'));
if (window.matchMedia('(display-mode: standalone)').matches) {
  demMotLan('da_dem_cai_app', 'app_install');
}

// 3. SignVN, Lumen VN: tạo link chia sẻ có gắn nguồn, đặt trước dấu # nếu có
function taoLinkChiaSe(nguon = 'link') {
  const url = new URL(window.location.href);
  url.searchParams.set('ref', nguon === 'qr' ? 'qr' : 'share');
  return url.href;
}

// 4. Trong nút Chia sẻ / Tạo QR:
// guiSuKienChiaSe('share_click', 'link'); // hoặc 'qr'
```

- **SignVN, Lumen VN**: dùng `taoLinkChiaSe('link')` cho ô link và `taoLinkChiaSe('qr')` cho mã QR. Link chia sẻ thiếu `?ref=` thì không đếm được lượt mở.
- **Numi**: giữ nguyên `?ref=<mã VIP>`, chỉ thêm `&nguon=qr` vào địa chỉ trong mã QR để tách nguồn. Không đổi thành `?ref=share`, vì sẽ mất mã tính VIP 7 ngày.

---

## 6. Tự làm mới số liệu và cache

- **Worker**: `GET /api/tong-hop` được cache 120 giây (30 giây khi Numi hoặc Cloudflare Analytics đang lỗi). `?force=1` bỏ qua cache và ghi bản mới. Đổi trạng thái góp ý hoặc xử lý đơn Numi trên hub sẽ xóa cache.
- **Giao diện**: tự tải lại mỗi 5 phút và khi quay lại app sau ít nhất 2 phút, chỉ khi đang mở và có mạng. Nút ↻ luôn gọi `?force=1`.
- Header `X-Hub-Cache` cho biết số liệu lấy từ đâu: `HIT-edge`, `HIT-memory`, `MISS` hoặc `BYPASS`.
