/**
 * Điều khiển bật/tắt Web Push Notification trên header XuVi Hub và nút gửi thử.
 * Lưu ý cho iOS Safari PWA: Notification.requestPermission() phải gọi trực tiếp trong click handler,
 * không await lệnh mạng trước khi xin quyền.
 */

function chuyenBase64UrlSangBytes(chuoi) {
  const chuan = String(chuoi || '').replace(/-/g, '+').replace(/_/g, '/');
  const bu = chuan.length % 4 === 0 ? '' : '='.repeat(4 - (chuan.length % 4));
  const nhiPhan = atob(chuan + bu);
  const bytes = new Uint8Array(nhiPhan.length);
  for (let i = 0; i < nhiPhan.length; i += 1) {
    bytes[i] = nhiPhan.charCodeAt(i);
  }
  return bytes;
}

function cungKhoaVapid(sub, vapidPublicKey) {
  const khoaCu = sub?.options?.applicationServerKey;
  if (!khoaCu || !vapidPublicKey) return true;
  const a = new Uint8Array(khoaCu);
  let b;
  try {
    b = chuyenBase64UrlSangBytes(vapidPublicKey);
  } catch {
    return false;
  }
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function doanTenThietBi() {
  const ua = navigator.userAgent || '';
  let heDieuHanh = '';
  if (/iPhone/i.test(ua)) heDieuHanh = 'iPhone';
  else if (/iPad/i.test(ua)) heDieuHanh = 'iPad';
  else if (/Android/i.test(ua)) heDieuHanh = 'Android';
  else if (/Macintosh|Mac OS X/i.test(ua)) heDieuHanh = 'macOS';
  else if (/Windows/i.test(ua)) heDieuHanh = 'Windows';
  else if (/Linux/i.test(ua)) heDieuHanh = 'Linux';

  let trinhDuyet = '';
  if (/Edg\//i.test(ua)) trinhDuyet = 'Edge';
  else if (/CriOS|Chrome\//i.test(ua) && !/OPR\//i.test(ua)) trinhDuyet = 'Chrome';
  else if (/FxiOS|Firefox\//i.test(ua)) trinhDuyet = 'Firefox';
  else if (/Safari\//i.test(ua)) trinhDuyet = 'Safari';

  if (heDieuHanh && trinhDuyet) return `${heDieuHanh} · ${trinhDuyet}`;
  return heDieuHanh || trinhDuyet || 'Trình duyệt web';
}

export function khoiTaoThongBaoDay({ goiApi, hienThongBao, khiHetPhien }) {
  const nutThongBao = document.getElementById('nut-thong-bao');
  const nhanNut = document.getElementById('nhan-nut-thong-bao');
  const hop = document.getElementById('hop-thong-bao');
  const chipTrangThai = document.getElementById('trang-thai-chip-push');
  const thongTinThietBi = document.getElementById('thong-tin-thiet-bi-push');
  const nutBatTat = document.getElementById('nut-bat-tat-push');
  const nutGuiThu = document.getElementById('nut-gui-thu-push');
  const thongBaoHop = document.getElementById('loi-thong-bao-push');

  if (!nutThongBao || !hop || !nutBatTat || !nutGuiThu) {
    return {
      dongBoTrangThai: async () => {},
      dongHop: () => {},
    };
  }

  const hoTroPopover = Object.hasOwn(HTMLElement.prototype, 'popover');
  const hoTroPush =
    'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const laIos =
    /iP(hone|ad|od)/.test(navigator.userAgent || '') ||
    (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1);
  const laStandalone =
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
    navigator.standalone === true;

  let dangBat = false;
  let dangXuLy = false;
  let endpointHienTai = '';
  let soThietBi = null;
  let daCauHinhMayChu = true;

  function datLoi(noiDung, laLoi = false) {
    if (!thongBaoHop) return;
    thongBaoHop.textContent = noiDung || '';
    thongBaoHop.classList.toggle('la-loi', Boolean(laLoi));
  }

  function dongHop() {
    if (hoTroPopover) {
      if (hop.matches(':popover-open')) {
        try {
          hop.hidePopover();
        } catch {
          // Bỏ qua nếu popover đã đóng
        }
      }
    } else {
      hop.classList.remove('mo-du-phong');
      nutThongBao.setAttribute('aria-expanded', 'false');
    }
  }

  function capNhatGiaoDien() {
    nutThongBao.classList.toggle('dang-bat', dangBat);
    if (nhanNut) nhanNut.textContent = dangBat ? 'Đang bật' : 'Bật thông báo';
    nutThongBao.title = dangBat
      ? 'Thông báo đẩy đang bật trên thiết bị này'
      : 'Bật thông báo đẩy trên thiết bị này';
    nutThongBao.setAttribute(
      'aria-label',
      dangBat ? 'Thông báo đẩy đang bật' : 'Bật thông báo đẩy'
    );

    if (chipTrangThai) {
      chipTrangThai.textContent = dangBat ? 'Đang bật' : 'Đang tắt';
      chipTrangThai.classList.toggle('dang-bat', dangBat);
    }

    if (thongTinThietBi) {
      const nhanMay = doanTenThietBi();
      const phan = [`Thiết bị: ${nhanMay}`];
      if (Number.isInteger(soThietBi)) {
        phan.push(`${soThietBi} thiết bị đang nhận`);
      }
      thongTinThietBi.textContent = phan.join(' · ');
    }

    const biChan = hoTroPush && Notification.permission === 'denied';
    nutBatTat.disabled = dangXuLy || (!dangBat && biChan);
    nutBatTat.className = dangBat ? 'nut-phang' : 'nut-chinh';
    nutBatTat.textContent = dangXuLy
      ? 'Đang xử lý…'
      : dangBat
        ? 'Tắt thông báo'
        : 'Bật thông báo';

    nutGuiThu.hidden = !dangBat;
    nutGuiThu.disabled = dangXuLy || !daCauHinhMayChu;
  }

  async function laySubscriptionHienTai() {
    if (!hoTroPush) return null;
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const regMacDinh = reg || (await navigator.serviceWorker.getRegistration());
      if (!regMacDinh?.pushManager) return null;
      return await regMacDinh.pushManager.getSubscription();
    } catch {
      return null;
    }
  }

  async function dongBoTrangThai({ giuThongBao = false } = {}) {
    const sub = await laySubscriptionHienTai();
    endpointHienTai = sub?.endpoint || '';

    const qs = endpointHienTai ? `?endpoint=${encodeURIComponent(endpointHienTai)}` : '';
    try {
      const { ok, status, duLieu } = await goiApi(`/api/push-subscribe${qs}`);
      if (status === 401) {
        return;
      }
      if (ok && duLieu?.ok) {
        daCauHinhMayChu = Boolean(duLieu.da_cau_hinh);
        soThietBi = Number.isInteger(duLieu.so_thiet_bi) ? duLieu.so_thiet_bi : null;
        dangBat =
          hoTroPush &&
          Notification.permission === 'granted' &&
          Boolean(endpointHienTai) &&
          Boolean(duLieu.da_dang_ky);

        if (!giuThongBao) {
          if (!hoTroPush) {
            datLoi(
              laIos && !laStandalone
                ? 'Trên iPhone, bấm Chia sẻ → Thêm vào Màn hình chính rồi mở lại từ biểu tượng app để bật thông báo.'
                : 'Trình duyệt này chưa hỗ trợ thông báo đẩy Web Push.',
              true
            );
          } else if (Notification.permission === 'denied') {
            datLoi(
              'Bạn đã chặn quyền thông báo. Hãy mở Cài đặt trình duyệt/ứng dụng để cho phép lại.',
              true
            );
          } else if (!daCauHinhMayChu) {
            datLoi(
              'Máy chủ chưa cấu hình đủ khóa VAPID hoặc Supabase Service Role Key.',
              true
            );
          } else if (dangBat) {
            datLoi('Thiết bị này đã sẵn sàng nhận thông báo đẩy từ Hub.');
          } else {
            datLoi('');
          }
        }
      }
    } catch {
      if (!giuThongBao) {
        datLoi('Chưa kiểm tra được trạng thái thông báo đẩy.', true);
      }
    }
    capNhatGiaoDien();
  }

  async function batThongBao() {
    if (!hoTroPush) {
      datLoi(
        laIos && !laStandalone
          ? 'Trên iPhone, bấm Chia sẻ → Thêm vào Màn hình chính rồi mở lại từ biểu tượng app để bật thông báo.'
          : 'Trình duyệt này chưa hỗ trợ thông báo đẩy Web Push.',
        true
      );
      capNhatGiaoDien();
      return;
    }

    dangXuLy = true;
    datLoi('Đang xin quyền thông báo…');
    capNhatGiaoDien();

    try {
      // Bắt buộc gọi trực tiếp trong click handler để iOS Safari PWA hiện hộp thoại xin quyền
      const quyen = await Notification.requestPermission();
      if (quyen !== 'granted') {
        datLoi(
          quyen === 'denied'
            ? 'Bạn đã chặn quyền thông báo. Hãy mở Cài đặt trình duyệt/ứng dụng để cho phép lại.'
            : 'Bạn chưa cấp quyền thông báo.',
          true
        );
        return;
      }

      const trangThaiApi = await goiApi('/api/push-subscribe');
      if (trangThaiApi.status === 401) {
        dongHop();
        khiHetPhien?.('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
        return;
      }
      if (
        !trangThaiApi.ok ||
        !trangThaiApi.duLieu?.da_cau_hinh ||
        !trangThaiApi.duLieu?.vapid_public_key
      ) {
        daCauHinhMayChu = false;
        datLoi(
          'Máy chủ chưa cấu hình đủ khóa VAPID hoặc Supabase Service Role Key.',
          true
        );
        return;
      }

      const vapidPublicKey = trangThaiApi.duLieu.vapid_public_key;
      await navigator.serviceWorker.register('/sw.js');
      const reg = await navigator.serviceWorker.ready;

      let sub = await reg.pushManager.getSubscription();
      if (sub && !cungKhoaVapid(sub, vapidPublicKey)) {
        await goiApi('/api/push-subscribe', {
          method: 'DELETE',
          body: { endpoint: sub.endpoint },
        }).catch(() => {});
        await sub.unsubscribe().catch(() => {});
        sub = null;
      }

      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: chuyenBase64UrlSangBytes(vapidPublicKey),
        });
      }

      const resLuu = await goiApi('/api/push-subscribe', {
        method: 'POST',
        body: {
          subscription: sub.toJSON(),
          device_label: doanTenThietBi(),
        },
      });
      if (resLuu.status === 401) {
        dongHop();
        khiHetPhien?.('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
        return;
      }
      if (!resLuu.ok || !resLuu.duLieu?.ok) {
        datLoi(resLuu.duLieu?.error || 'Chưa lưu được đăng ký thông báo.', true);
        return;
      }

      endpointHienTai = sub.endpoint;
      dangBat = true;
      datLoi('Đã bật thông báo đẩy trên thiết bị này.');
      hienThongBao?.('Đã bật thông báo đẩy.');
      await dongBoTrangThai({ giuThongBao: true });
    } catch (loi) {
      const moTa = loi instanceof Error ? loi.message : '';
      datLoi(
        moTa ? `Chưa bật được thông báo: ${moTa}` : 'Chưa bật được thông báo. Vui lòng thử lại.',
        true
      );
    } finally {
      dangXuLy = false;
      capNhatGiaoDien();
    }
  }

  async function tatThongBao() {
    dangXuLy = true;
    datLoi('Đang tắt thông báo…');
    capNhatGiaoDien();

    try {
      const sub = await laySubscriptionHienTai();
      const endpointCanXoa = sub?.endpoint || endpointHienTai;
      if (endpointCanXoa) {
        const resXoa = await goiApi('/api/push-subscribe', {
          method: 'DELETE',
          body: { endpoint: endpointCanXoa },
        });
        if (resXoa.status === 401) {
          dongHop();
          khiHetPhien?.('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
          return;
        }
      }
      if (sub) {
        await sub.unsubscribe().catch(() => {});
      }

      endpointHienTai = '';
      dangBat = false;
      datLoi('Đã tắt thông báo đẩy trên thiết bị này.');
      hienThongBao?.('Đã tắt thông báo đẩy.');
      await dongBoTrangThai({ giuThongBao: true });
    } catch {
      datLoi('Chưa tắt được thông báo. Vui lòng thử lại.', true);
    } finally {
      dangXuLy = false;
      capNhatGiaoDien();
    }
  }

  async function guiThuThongBao() {
    dangXuLy = true;
    datLoi('Đang gửi thử 1 thông báo…');
    capNhatGiaoDien();

    try {
      const { ok, status, duLieu } = await goiApi('/api/push-test', {
        method: 'POST',
        body: endpointHienTai ? { endpoint: endpointHienTai } : {},
      });
      if (status === 401) {
        dongHop();
        khiHetPhien?.('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
        return;
      }
      if (ok && duLieu?.ok) {
        datLoi(`Đã gửi thử tới ${duLieu.da_gui} thiết bị.`);
        hienThongBao?.('Đã gửi thử 1 thông báo.');
      } else {
        datLoi(duLieu?.error || 'Gửi thử chưa thành công. Hãy thử tắt rồi bật lại thông báo.', true);
      }
      if (duLieu?.da_xoa > 0) {
        await dongBoTrangThai({ giuThongBao: true });
      }
    } catch {
      datLoi('Không kết nối được tới máy chủ để gửi thử.', true);
    } finally {
      dangXuLy = false;
      capNhatGiaoDien();
    }
  }

  nutBatTat.addEventListener('click', () => {
    if (dangBat) tatThongBao();
    else batThongBao();
  });
  nutGuiThu.addEventListener('click', guiThuThongBao);

  if (hoTroPopover) {
    hop.addEventListener('toggle', (event) => {
      if (event.newState === 'open') {
        dongBoTrangThai();
      }
    });
  } else {
    // Fallback cho trình duyệt cũ chưa hỗ trợ Popover API
    nutThongBao.removeAttribute('popovertarget');
    nutThongBao.setAttribute('aria-expanded', 'false');
    nutThongBao.setAttribute('aria-controls', hop.id);
    nutThongBao.addEventListener('click', (event) => {
      event.stopPropagation();
      const dangMo = hop.classList.toggle('mo-du-phong');
      nutThongBao.setAttribute('aria-expanded', String(dangMo));
      if (dangMo) dongBoTrangThai();
    });
    document.addEventListener('click', (event) => {
      if (
        hop.classList.contains('mo-du-phong') &&
        !hop.contains(event.target) &&
        !nutThongBao.contains(event.target)
      ) {
        dongHop();
      }
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && hop.classList.contains('mo-du-phong')) {
        dongHop();
        nutThongBao.focus();
      }
    });
  }

  capNhatGiaoDien();
  return { dongBoTrangThai, dongHop };
}
