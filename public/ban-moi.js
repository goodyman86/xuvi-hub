// Báo có bản mới (giống Numi & SignVN): mỗi khi trang hiện lại hoặc mở lại từ bộ nhớ đệm,
// đọc /ban.txt (cache: 'no-store') rồi so với VERSION đóng trong ban.js.
// Chỉ hiện thanh nhắc với nút "Tải lại", không tự reload đột ngột.
import { VERSION } from './ban.js';

const hop = document.getElementById('ban-moi');
if (hop) {
  const [nutTaiLai, nutBoQua] = hop.querySelectorAll('button');
  const NGHI_MS = 60_000;
  let lanTruoc = -NGHI_MS;
  let banMoi = '';
  let daBoQua = '';

  async function kiemTra(epBuoc = false) {
    if (document.hidden || !hop.hidden) return;
    if (!epBuoc && performance.now() - lanTruoc < NGHI_MS) return;
    lanTruoc = performance.now();

    try {
      const phanHoi = await fetch('/ban.txt', {
        cache: 'no-store',
        signal: AbortSignal.timeout?.(12_000),
      });
      const ma = phanHoi.ok ? (await phanHoi.text()).trim() : '';
      if (/^[0-9a-f]{16}$/.test(ma) && ma !== VERSION && (epBuoc || ma !== daBoQua)) {
        banMoi = ma;
        hop.hidden = false;
      }
    } catch {
      // Mất mạng: lần hiện lại sau sẽ kiểm tra tiếp
    }
  }

  nutTaiLai.addEventListener('click', () => location.reload());
  nutBoQua.addEventListener('click', () => {
    daBoQua = banMoi;
    hop.hidden = true;
  });

  document.addEventListener('visibilitychange', () => kiemTra(false));
  window.addEventListener('pageshow', (suKien) => {
    if (suKien.persisted) kiemTra(true);
  });

  // Kiểm tra 1 lần lúc mới mở trang để bắt trường hợp trình duyệt giữ bản cũ trong cache
  kiemTra(false);
}
