# XuVi Hub — Hướng dẫn cài đặt & sử dụng

Trung tâm điều khiển cá nhân trên **Cloudflare Workers + D1** để theo dõi lượt xem, hộp thư góp ý cho các dự án (**Numi**, **SignVN**, **Lumen VN**) và đồng bộ 2 chiều xử lý đơn + góp ý trực tiếp với Numi.

---

## 1. Cấu hình danh sách dự án & tự động đồng bộ

- **Thêm dự án mới (thứ 4, 5, ...)**: mở `src/cau-hinh-du-an.js` và thêm **1 dòng** `{ id, ten, url, mau }` vào mảng `DANH_SACH_DU_AN` — API, 4 ô tổng quan, thẻ dự án và bộ lọc góp ý tự cập nhật theo. Đồng thời rà soát thêm các chỗ liên quan (đã ghi sẵn checklist trong `AGENTS.md`: `huong-dan.md`, `public/manifest.webmanifest`, `wrangler.jsonc`, `test/kiem-thu-api.test.js`).
- **Thêm mục mới bên Numi (như `Bài tây` / `BAITAY` hay các mục sau này)**: XuVi Hub đọc hoàn toàn động từ `/api/hop-thu` của Numi nên bảng **Nút "Xem bản đầy đủ"**, lịch sử tăng/giảm theo ngày, danh sách đơn và ô tra đơn NCF đều **tự động hiện mục mới** mà không cần sửa code.
- **Numi đổi cách đếm nút "Xem bản đầy đủ"**: dời `MOC_DEM_XEM_DU_NUMI` trong `src/co-so-du-lieu.js` sang ngày Numi đếm lại. Bản chụp trước mốc vẫn còn trong D1, chỉ không đem so sánh.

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

---

## 6. Đối chiếu đơn NCF của Numi với ngân hàng (Google Apps Script)

Dưới mỗi đơn NCF của Numi có dòng `Bank` (giờ app ngân hàng báo về Apps Script), `Hub` (giờ tạo đơn) và `Mở`. Đơn lệch tiền hoặc nội dung được tô nền nhạt và cộng vào `Cần xem`; bấm `Đã kiểm tra` để gỡ (chỉ lưu trên hub, không đổi đơn bên Numi), nếu sau đó đơn lệch kiểu khác thì tự hiện lại. Chưa có tin khớp thì cột Bank ghi `— Chờ đồng bộ`, quá 1 ngày sau khi mở tay thì ghi `— Không có tin`. Sau chữ `Mở` có nhãn `auto` (hệ thống tự mở) hoặc `manual` (admin mở); hub suy ra từ giờ: tin ngân hàng khớp và đơn mở cùng phút hoặc phút kế tiếp là `auto`.

1. Trong `core.js` trên Google Drive, dán 1 dòng này vào `doPost`, ngay **trước** dòng `const key = ...getProperty('APP_KEY')`:

   ```js
     if (p.hanh_dong === 'doi-chieu-numi') { try { return jsonOut_(docDonNumi_(p)); } catch (err) { return jsonOut_({ ok: false, error: String(err) }); } }
   ```

   rồi dán hàm này ngay trước `function ingestApp_(p)`:

   ```js
   /* ---------------- XuVi Hub đọc đối chiếu đơn Numi ----------------
    * Chỉ đọc, chỉ trả đoạn mã NCF, thời gian và số tiền của tiền VÀO. Không trả số dư, số TK, tên người chuyển.
    * Khóa riêng ở Script Property NUMI_DOC_KEY (từ 20 ký tự), khác khóa APP_KEY của Phím tắt. */
   function docDonNumi_(p) {
     const key = String(PropertiesService.getScriptProperties().getProperty('NUMI_DOC_KEY') || '').trim();
     if (key.length < 20 || String(p.key || '') !== key) return { ok: false, error: 'unauthorized' };
     const sh = ss_().getSheetByName(CONFIG.BANK_LEDGERS['Vietcombank']);
     if (!sh || sh.getLastRow() < 2) return { ok: true, danh_sach: [] };
     const dung = new RegExp(NUMI_RE.source, 'i');
     const gan = /ncf[\s._-]*\d{6}[\s._-]*\d{3,4}(?:[\s._-]*[a-z0-9]{1,12})?/i;   // khách gõ sai tên mục vẫn trả về để hub báo lệch
     const danh_sach = [];
     sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS.length).getValues().forEach(r => {
       if (!(r[0] instanceof Date) || !(Number(r[2]) > 0)) return;
       const nd = String(r[6]).normalize('NFC'), m = nd.match(dung) || nd.match(gan);
       if (m) danh_sach.push({ as_noi_dung: m[0], as_thoi_gian: r[0].toISOString(), as_so_tien: Math.round(Number(r[2])) });
     });
     danh_sach.sort((a, b) => (a.as_thoi_gian < b.as_thoi_gian ? 1 : -1));
     return { ok: true, danh_sach: danh_sach.slice(0, 1000) };
   }
   ```

2. Trong dự án Apps Script nhận thông báo, mở **Cài đặt dự án → Thuộc tính tập lệnh**, thêm `NUMI_DOC_KEY` là một chuỗi ngẫu nhiên từ 20 ký tự.

3. Đặt 2 secret cho XuVi Hub (`NUMI_AS_URL` là link `/exec` mà Phím tắt iPhone đang gọi, `NUMI_AS_KEY` trùng `NUMI_DOC_KEY`):

   ```bash
   npx wrangler secret put NUMI_AS_URL
   npx wrangler secret put NUMI_AS_KEY
   ```

Không cần triển khai lại Apps Script, vì mã nạp `core.js` từ Drive mỗi lần chạy.

---

## 7. Thông báo đẩy Web Push (PWA) trực tiếp (không qua Telegram)

XuVi Hub gửi Web Push trực tiếp bằng **Cloudflare Workers + Web Crypto API** (chuẩn RFC 8291 / RFC 8292) và lưu danh sách thiết bị ở bảng riêng `public.xuvihub_push_subscriptions` trên Supabase project `gio-le` (không dùng chung `public.push_subscriptions` của Lumen VN).

### 7.1. Tạo bảng trên Supabase `gio-le`
Chạy nội dung file `docs/supabase-thong-bao-day.sql` trong **Supabase → SQL Editor** (đã tạo sẵn nếu dùng MCP).

### 7.2. Sinh cặp khóa VAPID & đặt Cloudflare Secrets
Chạy lệnh 1 dòng bằng Node.js để sinh cặp khóa P-256 base64url:

```bash
node -e "const crypto = require('node:crypto'); const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' }); const pub = publicKey.export({ format: 'jwk' }); const priv = privateKey.export({ format: 'jwk' }); const rawPub = Buffer.concat([Buffer.from([4]), Buffer.from(pub.x, 'base64url'), Buffer.from(pub.y, 'base64url')]).toString('base64url'); console.log('VAPID_PUBLIC_KEY=' + rawPub); console.log('VAPID_PRIVATE_KEY=' + priv.d);"
```

Sau đó đặt các secret trên Worker `xuvi-hub` (không lưu vào mã nguồn):

```bash
npx wrangler secret put VAPID_PUBLIC_KEY
npx wrangler secret put VAPID_PRIVATE_KEY
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY   # khóa service_role hoặc sb_secret_... của Supabase gio-le
# Tùy chọn:
npx wrangler secret put VAPID_SUBJECT               # mặc định mailto:goodyman86@gmail.com
npx wrangler secret put SUPABASE_URL                # mặc định https://wquagaeuucxpqenftwcd.supabase.co
npx wrangler secret put PUSH_WEBHOOK_SECRET         # khóa Bearer cho POST /api/push-notify
```

### 7.3. Bật & gửi thử trên iPhone / Desktop
1. **iPhone (Safari):** mở XuVi Hub → bấm **Chia sẻ → Thêm vào Màn hình chính** → mở từ biểu tượng ngoài màn hình chính → đăng nhập.
2. Bấm nút **Bật thông báo** trên thanh đầu trang → **Bật thông báo** → chọn **Cho phép**.
3. Sau khi trạng thái chuyển sang **Đang bật**, bấm **Gửi thử 1 thông báo** để kiểm tra ngay.

### 7.4. Các kịch bản tự động & webhook nội bộ
- **Góp ý mới** (`POST /api/gop-y`): bắn tức thì kèm icon dự án và mở thẳng `/?tab=<du_an>&muc=gop_y`.
- **Cron 5 phút/lần** (`*/5 * * * *`):
  - **Numi:** đơn NCF mới (`/?tab=numi&muc=don_ncf`), cảnh báo lệch tiền/lệch nội dung/trễ đối soát Apps Script (`/?tab=numi&muc=don_ncf&loc=can_xem`), góp ý mới dự phòng.
  - **SignVN:** góp ý mới vừa đồng bộ bù từ Durable Object `HopThu`.
  - **EngForKid:** lượt bấm đăng ký học thử mới và nhắc buổi sáng lúc **07:30 giờ VN** (khi còn học viên chưa đóng học phí hoặc sắp hết buổi).
- **Webhook nội bộ `POST /api/push-notify`** (xác thực `Authorization: Bearer <PUSH_WEBHOOK_SECRET>` hoặc phiên admin):

```bash
curl -X POST https://xuvi-hub.goodyman86-a14.workers.dev/api/push-notify \
  -H "Authorization: Bearer <PUSH_WEBHOOK_SECRET>" \
  -H "Content-Type: application/json" \
  -d '{"title":"Numi · Đơn mới","body":"NCF 020127 001 · 49.000đ","url":"/?tab=numi&muc=don_ncf","tag":"numi-don-moi","du_an":"numi"}'
```

Subscription trả lỗi `404` hoặc `410` từ Apple/Google/Mozilla/Microsoft sẽ tự động bị xóa khỏi Supabase.

