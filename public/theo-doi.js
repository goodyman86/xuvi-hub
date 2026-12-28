/**
 * XuVi Hub — Script nhúng gọn nhẹ cho các web dự án (Numi, SignVN, Lumen VN, ...).
 *
 * Cách nhúng:
 * <script src="https://xuvihub.your-domain.workers.dev/theo-doi.js" data-project="numi" defer></script>
 *
 * Tự động gửi +1 lượt xem khi mở trang và gắn sẵn hàm:
 *   await window.guiGopY("Nội dung góp ý...", "email hoặc số liên hệ (tùy chọn)")
 */
(function khoiTaoTheoDoiXuVi() {
  const theScript =
    document.currentScript || document.querySelector('script[data-project][src*="theo-doi.js"]');

  if (!theScript) return;

  const projectId = (theScript.getAttribute('data-project') || '').trim();
  if (!projectId) return;

  const apiGoc = (() => {
    const tuyChinh = (theScript.getAttribute('data-api') || '').trim();
    if (tuyChinh) return tuyChinh.replace(/\/+$/, '');
    try {
      return new URL(theScript.src, window.location.href).origin;
    } catch {
      return window.location.origin;
    }
  })();

  // 1. Tự động ghi nhận lượt xem hôm nay
  try {
    fetch(`${apiGoc}/api/view`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project_id: projectId }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Không làm gián đoạn trải nghiệm trang chính
  }

  // 2. Cung cấp hàm gửi góp ý toàn cục cho các trang dự án gọi thẳng
  window.guiGopY = async function guiGopY(noiDung, lienHe = '') {
    const noiDungSach = typeof noiDung === 'string' ? noiDung.trim() : '';
    if (!noiDungSach) {
      return { ok: false, error: 'Vui lòng nhập nội dung góp ý.' };
    }

    const lienHeSach = typeof lienHe === 'string' ? lienHe.trim() : '';

    try {
      const phanHoi = await fetch(`${apiGoc}/api/gop-y`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_id: projectId,
          noi_dung: noiDungSach,
          lien_he: lienHeSach,
        }),
      });

      const duLieu = await phanHoi.json().catch(() => ({}));
      if (!phanHoi.ok) {
        return { ok: false, error: duLieu.error || 'Gửi góp ý chưa thành công.' };
      }
      return { ok: true, gop_y: duLieu.gop_y };
    } catch {
      return { ok: false, error: 'Không kết nối được tới máy chủ XuVi Hub.' };
    }
  };
})();
