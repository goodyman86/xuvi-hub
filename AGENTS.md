# Quy tắc dự án XuVi Hub

## 1. Quy tắc tự động đồng bộ khi thêm mục mới hoặc dự án mới

### Khi thêm mục/tính năng mới bên Numi (ví dụ: `Bài tây` / `BAITAY`, hoặc các mục mới sau này)
- **Không hardcode** danh sách mục hay số lượng mục cố định (như "22 mục", "23 mục") trong mã nguồn XuVi Hub.
- Toàn bộ các khu vực sau phải luôn đọc và hiển thị **động** từ dữ liệu trả về của `/api/hop-thu` trên Numi:
  - Bảng `Nút "Xem bản đầy đủ"` ([src/don-numi.js](src/don-numi.js) → `phanTichThongKeTuHtmlNumi`, [public/dieu-khien.js](public/dieu-khien.js) → `veKhuThongKeNumi`).
  - Lịch sử so sánh tăng/giảm theo ngày trong D1 ([src/co-so-du-lieu.js](src/co-so-du-lieu.js) → `capNhatVaSoSanhXemDuNumi`).
  - Danh sách đơn hàng, doanh thu và ô tra đơn NCF ([src/don-numi.js](src/don-numi.js) → `phanTichDonTuHtmlNumi`, `phanTichKetQuaTraDonNumi`).
- Nếu bên Numi đổi cấu trúc HTML của `/api/hop-thu` hoặc thêm nhóm thống kê mới, kiểm tra và cập nhật đồng bộ ở `src/don-numi.js`, `public/dieu-khien.js` và `test/kiem-thu-api.test.js`.

### Khi thêm dự án mới (dự án thứ 4, 5, ...) vào XuVi Hub
Bắt buộc rà soát và tự cập nhật đầy đủ các chỗ liên quan sau:
1. `src/cau-hinh-du-an.js`: thêm 1 dòng `{ id, ten, url, mau }` vào `DANH_SACH_DU_AN` (backend API, 4 ô số tổng quan, lưới thẻ dự án và thanh lọc góp ý 1 chạm tự động cập nhật theo mảng này).
2. `wrangler.jsonc`: nếu dự án mới chạy trên Cloudflare Workers và cần đồng bộ dữ liệu nội bộ (như `NUMI`), thêm Service Binding tương ứng vào `services`.
3. `public/manifest.webmanifest`: cập nhật trường `description` nếu có liệt kê tên các dự án.
4. `huong-dan.md`: bổ sung thẻ `<script src="https://xuvi-hub.goodyman86-a14.workers.dev/theo-doi.js" data-project="..." defer></script>` và biến secret (nếu có).
5. `.dev.vars.example`: bổ sung biến môi trường mới (nếu có).
6. `test/kiem-thu-api.test.js`: cập nhật số lượng dự án dự kiến và thêm test cho phần tích hợp mới.

## 2. Quy trình triển khai & kiểm thử
- Chủ dự án triển khai trực tiếp từ **GitHub (`main`) → Cloudflare Workers Builds** (không chạy source trên máy local).
- Trước khi push lên `main`:
  1. Chạy `npm run version:build` (cập nhật `public/ban.txt` & `public/ban.js` để giao diện báo có bản mới).
  2. Chạy `npm test` đảm bảo toàn bộ test pass trên Cloudflare Workers runtime.
  3. Chạy `git pull --rebase origin main && git push origin main`.
- Toàn bộ tên file mã nguồn giữ chuẩn **tiếng Việt không dấu**.
## 3. Phân vai tự động (khi chạy chế độ Orchestrator)
- **Model chính / Orchestrator (`Gemini Neon`):**
  - Chỉ đảm nhận: phân tích yêu cầu, thiết kế kiến trúc, lập kế hoạch (`/plan`), xác định danh sách file cần sửa, và kiểm tra/duyệt kết quả cuối cùng.
  - Không tự đọc/quét tràn lan các file không liên quan hoặc gõ lại toàn bộ file lớn nếu không cần thiết.
- **Model thực thi / Executor (`Gemini Helium`):**
  - Đảm nhận: tìm kiếm file cụ thể, viết/sửa code theo đúng kế hoạch, chạy lệnh build/test (`npm run version:build`, `npm test`), và sửa lỗi cú pháp nhỏ nếu có.
  - Làm gọn từng bước, chỉ thay đổi đúng phần liên quan đến yêu cầu.
- **Quy tắc chung bổ sung:**
  - Căn đều chữ (`text-align: justify`) cho các đoạn mô tả hoặc nội dung góp ý dài.
  - Trước khi sửa nhiều file, tóm tắt ngắn gọn kế hoạch gồm (1) file nào sẽ tạo/sửa và (2) làm gì.
  - Không xóa dữ liệu, không đổi cấu hình Secrets/Bindings/D1 khi chưa có yêu cầu rõ ràng.
