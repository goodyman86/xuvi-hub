import { khoiTaoThongBaoDay } from './thong-bao-day.js';

const KHOA_GIAO_DIEN = 'xuvihub_theme';

const NHAN_TRANG_THAI = [
  { ma: 'moi', nhan: 'Mới' },
  { ma: 'dang_ngo', nhan: 'Đang ngó' },
  { ma: 'xong', nhan: 'Xong rồi' },
];

const trangThai = {
  duLieu: null,
  boLoc: 'tat_ca',
  boLocDonNumi: 'hom_nay',
  locChiaSeNumi: 'tat_ca',
  dangTaiChiaSeNumi: false,
  ngayGopYMo: new Map(),
  ngayDonMo: new Map(),
  bangXemDuMo: null, // null: chưa bấm lần nào, mở sẵn trên desktop và gập trên điện thoại
  tuKhoaTraDon: '',
  hienDoanhThu: false,
  ketQuaTraDon: null,
  dangTraDon: false,
  doiChieuNumi: { theoDon: {}, cachMo: {}, loi: '', luot: 0 }, // giờ và tiền bank theo id đơn, lấy từ Apps Script
  luotTai: null, // lượt tải đang chạy, null là rảnh
  lastRefreshAt: 0,
  soThaoTac: 0, // tăng khi bắt đầu và khi xong mỗi thao tác ghi
  henGioThongBao: null,
};

const phanTu = {
  ngayHienTai: document.getElementById('ngay-hien-tai'),
  nutThongBao: document.getElementById('nut-thong-bao'),
  nutLamMoi: document.getElementById('nut-lam-moi'),
  nutDoiNen: document.getElementById('nut-doi-nen'),
  nutKhoa: document.getElementById('nut-khoa'),
  manCho: document.getElementById('man-cho'),
  manKhoa: document.getElementById('man-khoa'),
  formDangNhap: document.getElementById('form-dang-nhap'),
  oTaiKhoan: document.getElementById('o-tai-khoan'),
  oMatKhau: document.getElementById('o-mat-khau'),
  nutHienMatKhau: document.getElementById('nut-hien-mat-khau'),
  oGhiNho: document.getElementById('o-ghi-nho'),
  nutMoKhoa: document.getElementById('nut-mo-khoa'),
  loiDangNhap: document.getElementById('loi-dang-nhap'),
  noiDungChinh: document.getElementById('noi-dung-chinh'),
  soHomNay: document.getElementById('so-hom-nay'),
  soBayNgay: document.getElementById('so-bay-ngay'),
  soChoXem: document.getElementById('so-cho-xem'),
  soDuAn: document.getElementById('so-du-an'),
  dongChiaSe: document.getElementById('dong-chia-se'),
  trangThaiTai: document.getElementById('trang-thai-tai'),
  luoiDuAn: document.getElementById('luoi-du-an'),
  khungDuAn: document.getElementById('khung-du-an'),
  khoiEngForKid: document.getElementById('khoi-engforkid'),
  cotPhai: document.getElementById('cot-phai'),
  khoiLanToa: document.getElementById('khoi-lan-toa'),
  khoiViecLumen: document.getElementById('khoi-viec-lumen'),
  khoiNguonKhach: document.getElementById('khoi-nguon-khach'),
  chamTrang: document.getElementById('cham-trang'),
  thanhWorkspace: document.getElementById('thanh-workspace'),
  noiDungThongKeNumi: document.getElementById('noi-dung-thong-ke-numi'),
  noiDungChiaSeNumi: document.getElementById('noi-dung-chia-se-numi'),
  noiDungDonNumi: document.getElementById('noi-dung-don-numi'),
  nutNumiQuanTri: document.getElementById('nut-numi-quan-tri'),
  boLocGopY: document.getElementById('bo-loc-gop-y'),
  danhSachGopY: document.getElementById('danh-sach-gop-y'),
  khuGopY: document.getElementById('khu-gop-y'),
  thongBaoNhanh: document.getElementById('thong-bao-nhanh'),
};

const dinhDangSo = new Intl.NumberFormat('vi-VN');

function hienThongBao(noiDung) {
  phanTu.thongBaoNhanh.textContent = noiDung;
  phanTu.thongBaoNhanh.classList.add('hien');
  if (trangThai.henGioThongBao) {
    clearTimeout(trangThai.henGioThongBao);
  }
  trangThai.henGioThongBao = setTimeout(() => {
    phanTu.thongBaoNhanh.classList.remove('hien');
  }, 2400);
}

/* --- Chuyển đổi Sáng / Tối mượt mà theo chuẩn Modern Web Guidance --- */
function apDungCheDoMau(cheDo) {
  const toi = cheDo === 'dark';
  const theMeta = document.querySelector('meta[name="color-scheme"]');
  if (theMeta) theMeta.content = toi ? 'dark' : 'light';
  const theMauThanh = document.querySelector('meta[name="theme-color"]');
  if (theMauThanh) theMauThanh.content = toi ? '#141517' : '#FAF8F4';
}

// Mặc định nền sáng; chỉ chuyển tối khi người dùng tự bấm nút
function doiCheDoMau() {
  const dangToi = document.querySelector('meta[name="color-scheme"]')?.content === 'dark';
  const mucTieu = dangToi ? 'light' : 'dark';
  apDungCheDoMau(mucTieu);
  try {
    localStorage.setItem(KHOA_GIAO_DIEN, mucTieu);
  } catch {
    // Trình duyệt chặn localStorage: vẫn đổi được cho lần mở này
  }
}

window.addEventListener('storage', (suKien) => {
  if (suKien.key === KHOA_GIAO_DIEN) {
    apDungCheDoMau(suKien.newValue);
  }
});

/* --- Định dạng ngày giờ Việt Nam --- */
function dinhDangNgayNgan(chuoiNgay) {
  const phan = String(chuoiNgay || '').split('-');
  if (phan.length !== 3) return chuoiNgay;
  return `${phan[2]}/${phan[1]}`;
}

function dinhDangThoiGianGopY(chuoiUtc) {
  if (!chuoiUtc) return '';
  const iso = chuoiUtc.includes('T') ? chuoiUtc : `${chuoiUtc.replace(' ', 'T')}Z`;
  const ngay = new Date(iso);
  if (Number.isNaN(ngay.getTime())) return chuoiUtc;

  const gio = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(ngay);

  const lich = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(ngay);

  return `${gio} · ${lich}`;
}

/* --- Gọi API (tự gửi HttpOnly cookie cùng nguồn) --- */
async function goiApi(duongDan, tuyChon = {}) {
  const headers = new Headers(tuyChon.headers || {});
  if (tuyChon.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const phanHoi = await fetch(duongDan, {
    method: tuyChon.method || 'GET',
    credentials: 'same-origin',
    headers,
    body: tuyChon.body ? JSON.stringify(tuyChon.body) : undefined,
    signal: tuyChon.signal,
  });

  const duLieu = await phanHoi.json().catch(() => ({}));
  return { status: phanHoi.status, ok: phanHoi.ok, duLieu };
}

// Thanh pill và thanh đáy nằm ngoài khu nội dung nên phải ẩn riêng khi chưa đăng nhập
function hienThanhDieuHuong(hien) {
  phanTu.thanhWorkspace?.classList.toggle('an', !hien);
  document.getElementById('thanh-day-mobile')?.classList.toggle('an', !hien);
}

function hienManKhoa(thongBaoLoi = '') {
  thongBaoDay?.dongHop();
  hienThanhDieuHuong(false);
  phanTu.manCho?.classList.add('an');
  phanTu.noiDungChinh.classList.add('an');
  phanTu.nutThongBao?.classList.add('an');
  phanTu.nutLamMoi.classList.add('an');
  phanTu.nutKhoa.classList.add('an');
  phanTu.manKhoa.classList.remove('an');
  phanTu.loiDangNhap.textContent = thongBaoLoi;
  if (!phanTu.oTaiKhoan.value.trim()) {
    phanTu.oTaiKhoan.focus();
  } else {
    phanTu.oMatKhau.focus();
  }
}

function hienDashboard() {
  const vuaVao = phanTu.noiDungChinh.classList.contains('an');
  hienThanhDieuHuong(true);
  phanTu.manCho?.classList.add('an');
  phanTu.manKhoa.classList.add('an');
  phanTu.noiDungChinh.classList.remove('an');
  phanTu.nutThongBao?.classList.remove('an');
  phanTu.nutLamMoi.classList.remove('an');
  phanTu.nutKhoa.classList.remove('an');
  if (vuaVao) thongBaoDay?.dongBoTrangThai();
}

const thongBaoDay = khoiTaoThongBaoDay({
  goiApi,
  hienThongBao,
  khiHetPhien: hienManKhoa,
});

function docDichTuUrl(searchChuoi) {
  const thamSo = new URLSearchParams(searchChuoi || '');
  const tabRaw = (thamSo.get('tab') || '').trim().toLowerCase();
  const mucRaw = (thamSo.get('muc') || '').trim().toLowerCase();
  const locRaw = (thamSo.get('loc') || '').trim().toLowerCase();
  if (!tabRaw && !mucRaw && !locRaw) return null;

  if (tabRaw === 'don_ncf') {
    return { tab: 'numi', muc: 'don_ncf', loc: locRaw };
  }
  if (tabRaw === 'gop_y') {
    return { tab: 'tong_quan', muc: 'gop_y', loc: locRaw };
  }
  const banDoTab = {
    tong_quan: 'tong_quan',
    numi: 'numi',
    engforkid: 'engforkid',
    signvn: 'signvn',
    lumen: 'lumenvn',
    lumenvn: 'lumenvn',
  };
  const tab = banDoTab[tabRaw] || 'tong_quan';
  const muc = mucRaw === 'don_ncf' || mucRaw === 'gop_y' || mucRaw === 'du_an' ? mucRaw : null;
  return { tab, muc, loc: locRaw };
}

function apDungDichDieuHuong(dich) {
  if (!dich) return;
  if (dich.tab === 'numi' && dich.loc === 'can_xem') {
    trangThai.boLocDonNumi = 'can_xem';
    if (trangThai.duLieu) veKhuDonNumi();
  }
  const boLoc = dich.tab === 'tong_quan' ? 'tat_ca' : boLocTheoTab(dich.tab);
  apDungTabWorkspace(dich.tab, dich.muc, boLoc);
}

let dichChoMo = docDichTuUrl(window.location.search);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || data.type !== 'xuvihub-mo-dich' || typeof data.url !== 'string') return;
    try {
      const target = new URL(data.url, window.location.origin);
      if (target.origin !== window.location.origin) return;
      window.history.replaceState(null, '', `${target.pathname}${target.search}`);
      const dich = docDichTuUrl(target.search);
      if (dich) {
        if (trangThai.duLieu) {
          apDungDichDieuHuong(dich);
          taiDuLieu({ epLamMoi: true, tuDong: true });
        } else {
          dichChoMo = dich;
        }
      }
    } catch {
      // Bỏ qua URL tin nhắn không hợp lệ
    }
  });
}

/* --- Tải và tự làm mới số liệu --- */
const NGHI_KHI_QUAY_LAI_MS = 2 * 60 * 1000;
const CHU_KY_TU_LAM_MOI_MS = 5 * 60 * 1000;
// Điện thoại có thể treo request khi app xuống nền: quá hạn thì hủy để lần sau còn chạy được
const HAN_TAI_MS = 30 * 1000;

function dangGoTraDon() {
  return document.activeElement?.classList.contains('o-tra-don') ?? false;
}

/**
 * @param {{ epLamMoi?: boolean, tuDong?: boolean, imLangKhiChuaDangNhap?: boolean }} [tuyChon]
 *   epLamMoi: bấm tay, gọi kèm force=1 và thay luôn lượt tự động đang chạy.
 *   tuDong: chạy ngầm, không khóa nút và không báo lỗi mạng.
 */
async function taiDuLieu({
  epLamMoi = false,
  tuDong = false,
  imLangKhiChuaDangNhap = false,
} = {}) {
  if (trangThai.luotTai) {
    if (!epLamMoi || trangThai.luotTai.epLamMoi) return false;
    huyLuotTai();
  }

  const luot = { epLamMoi, huy: new AbortController() };
  trangThai.luotTai = luot;
  const henGioHuy = setTimeout(() => luot.huy.abort(), HAN_TAI_MS);
  const locLucGoi = trangThai.locChiaSeNumi || 'tat_ca';
  const soThaoTacLucGoi = trangThai.soThaoTac;
  if (!tuDong) {
    phanTu.nutLamMoi.disabled = true;
    phanTu.trangThaiTai.textContent = 'Đang tải...';
  }

  try {
    const { status, ok, duLieu } = await goiApi(
      `/api/tong-hop?loc_chia_se=${encodeURIComponent(locLucGoi)}${epLamMoi ? '&force=1' : ''}`,
      { signal: luot.huy.signal }
    );
    if (trangThai.luotTai !== luot) return false; // đã bị lượt bấm tay hoặc đăng xuất thay thế

    if (status === 401) {
      hienManKhoa(imLangKhiChuaDangNhap ? '' : duLieu.error || 'Phiên đăng nhập đã hết hạn.');
      return false;
    }

    if (!ok || !duLieu.ok) {
      const loi = duLieu.error || 'Không tải được dữ liệu.';
      if (!trangThai.duLieu) {
        hienManKhoa(loi);
      } else if (!tuDong) {
        hienThongBao(loi);
      }
      return false;
    }

    // Vừa đổi trạng thái hoặc đang gõ ô tra đơn: bỏ kết quả chạy ngầm để không ghi đè
    if (tuDong && (trangThai.soThaoTac !== soThaoTacLucGoi || dangGoTraDon())) return false;

    // Bộ lọc Chia sẻ đổi trong lúc chờ: giữ số của bộ lọc mới
    if (
      trangThai.duLieu &&
      (trangThai.dangTaiChiaSeNumi || trangThai.locChiaSeNumi !== locLucGoi)
    ) {
      duLieu.chia_se_numi = trangThai.duLieu.chia_se_numi;
    }

    const chuDangGo = document.querySelector('.o-tra-don')?.value;
    trangThai.duLieu = duLieu;
    trangThai.lastRefreshAt = Date.now();
    hienDashboard();
    veToanBoGiaoDien();
    if (dichChoMo) {
      const dich = dichChoMo;
      dichChoMo = null;
      apDungDichDieuHuong(dich);
    }
    const oTraMoi = document.querySelector('.o-tra-don');
    if (oTraMoi && chuDangGo !== undefined) oTraMoi.value = chuDangGo;
    taiDoiChieuNumi(epLamMoi);
    return true;
  } catch {
    if (trangThai.luotTai !== luot) return false;
    const loiMang = 'Không kết nối được tới máy chủ.';
    if (!trangThai.duLieu) {
      hienManKhoa(loiMang);
    } else if (!tuDong) {
      hienThongBao(loiMang);
    }
    return false;
  } finally {
    clearTimeout(henGioHuy);
    if (trangThai.luotTai === luot) {
      trangThai.luotTai = null;
      phanTu.nutLamMoi.disabled = false;
      veNhanCapNhat();
    }
  }
}

function huyLuotTai() {
  const luot = trangThai.luotTai;
  trangThai.luotTai = null;
  luot?.huy.abort();
  phanTu.nutLamMoi.disabled = false;
}

// Dùng giờ máy chủ tổng hợp số liệu, nên khi lấy từ cache nhãn vẫn đúng tuổi của số
function veNhanCapNhat() {
  const luc = trangThai.duLieu && new Date(trangThai.duLieu.cap_nhat_luc || trangThai.lastRefreshAt);
  phanTu.trangThaiTai.textContent = luc
    ? `Cập nhật lúc ${new Intl.DateTimeFormat('vi-VN', {
        timeZone: 'Asia/Ho_Chi_Minh',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(luc)}`
    : '';
}

function tuLamMoi() {
  if (
    document.visibilityState !== 'visible' ||
    !navigator.onLine ||
    trangThai.luotTai ||
    !trangThai.duLieu ||
    !phanTu.manKhoa.classList.contains('an') ||
    dangGoTraDon()
  ) {
    return;
  }
  taiDuLieu({ tuDong: true });
}

document.addEventListener('visibilitychange', () => {
  if (Date.now() - trangThai.lastRefreshAt >= NGHI_KHI_QUAY_LAI_MS) tuLamMoi();
});
setInterval(tuLamMoi, CHU_KY_TU_LAM_MOI_MS);

/* --- Render giao diện --- */
function layTatCaGopY() {
  const dsD1 = trangThai.duLieu?.gop_y || [];
  const dsNumi = trangThai.duLieu?.gop_y_numi?.danh_sach || [];
  return [...dsD1, ...dsNumi];
}

function tinhLaiChiSoGopY() {
  const { du_an: dsDuAn, tong_quan: tongQuan } = trangThai.duLieu;
  const tatCa = layTatCaGopY();
  const demMoi = new Map();
  let tongChoXem = 0;

  for (const item of tatCa) {
    if (item.trang_thai === 'moi') {
      demMoi.set(item.project_id, (demMoi.get(item.project_id) || 0) + 1);
    }
    if (item.trang_thai !== 'xong') {
      tongChoXem += 1;
    }
  }

  tongQuan.gop_y_cho_xem = tongChoXem;
  for (const duAn of dsDuAn) {
    duAn.gop_y_moi = demMoi.get(duAn.id) || 0;
  }
}

function veToanBoGiaoDien() {
  if (!trangThai.duLieu) return;
  tinhLaiChiSoGopY();
  const { hom_nay: homNay, tong_quan: tongQuan, du_an: dsDuAn } = trangThai.duLieu;

  phanTu.ngayHienTai.textContent = dinhDangNgayDayDu(homNay);
  phanTu.soHomNay.textContent = dinhDangSo.format(tongQuan.hom_nay || 0);
  phanTu.soBayNgay.textContent = dinhDangSo.format(tongQuan.bay_ngay_qua || 0);
  phanTu.soChoXem.textContent = dinhDangSo.format(tongQuan.gop_y_cho_xem || 0);
  phanTu.soDuAn.textContent = dinhDangSo.format(tongQuan.du_an_dang_chay || dsDuAn.length);
  veDongChiaSeTong(tongQuan.chia_se);

  veLuoiDuAn();
  veKhuThongKeNumi();
  veKhuChiaSeNumi();
  veKhuDonNumi();
  veBoLocGopY();
  veDanhSachGopY();
}

const LOC_CHIA_SE_NUMI = [
  { ma: 'hom_nay', nhan: 'Hôm nay' },
  { ma: '7_ngay', nhan: '7 ngày' },
  { ma: '30_ngay', nhan: '30 ngày' },
  { ma: 'tat_ca', nhan: 'Tất cả' },
];

const NHAN_TRANG_THAI_CHIA_SE = {
  moi_mo: 'Mới mở',
  da_dung: 'Đã dùng',
  da_cai: 'Đã cài',
};

async function taiChiaSeNumi(locMoi = trangThai.locChiaSeNumi) {
  if (trangThai.dangTaiChiaSeNumi) return;
  trangThai.locChiaSeNumi = locMoi;
  trangThai.dangTaiChiaSeNumi = true;
  veKhuChiaSeNumi();

  try {
    const { status, ok, duLieu } = await goiApi(
      `/api/numi/chia-se?loc=${encodeURIComponent(locMoi)}`
    );

    if (status === 401) {
      hienManKhoa('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
      return;
    }

    if (!ok || !duLieu.ok || !duLieu.chia_se_numi) {
      trangThai.duLieu.chia_se_numi = {
        ok: false,
        loc: locMoi,
        loi: duLieu.error || 'Chưa tải được dữ liệu Chia sẻ & VIP 7 ngày.',
      };
    } else {
      trangThai.duLieu.chia_se_numi = duLieu.chia_se_numi;
    }
  } catch {
    trangThai.duLieu.chia_se_numi = {
      ok: false,
      loc: locMoi,
      loi: 'Lỗi kết nối khi làm mới Chia sẻ & VIP 7 ngày.',
    };
  } finally {
    trangThai.dangTaiChiaSeNumi = false;
    veKhuChiaSeNumi();
  }
}

function veKhuChiaSeNumi() {
  if (!phanTu.noiDungChiaSeNumi) return;
  phanTu.noiDungChiaSeNumi.textContent = '';

  const cs = trangThai.duLieu?.chia_se_numi;
  const locHienTai = trangThai.locChiaSeNumi || 'tat_ca';

  const khung = document.createElement('div');
  khung.className = 'khung-chia-se-numi';

  // Thanh đầu: tiêu đề + bộ lọc thời gian + nút làm mới
  const dau = document.createElement('div');
  dau.className = 'dau-chia-se-numi';

  const tieuDeWrap = document.createElement('div');
  tieuDeWrap.className = 'tieu-de-co-cham';

  const cham = document.createElement('span');
  cham.className = 'cham-nho';
  cham.style.backgroundColor = 'var(--numi)';
  cham.setAttribute('aria-hidden', 'true');

  const tieuDe = document.createElement('h3');
  tieuDe.className = 'tieu-de-chia-se-numi';
  tieuDe.textContent = 'Numi — Chia sẻ & VIP 7 ngày';
  tieuDeWrap.append(cham, tieuDe);

  const dieuKhien = document.createElement('div');
  dieuKhien.className = 'dieu-khien-chia-se-numi';

  const nhomLoc = document.createElement('div');
  nhomLoc.className = 'luoi-loc-chia-se';
  nhomLoc.setAttribute('role', 'tablist');
  nhomLoc.setAttribute('aria-label', 'Lọc thời gian Chia sẻ & VIP 7 ngày');

  for (const muc of LOC_CHIA_SE_NUMI) {
    const nut = document.createElement('button');
    nut.type = 'button';
    nut.role = 'tab';
    nut.disabled = trangThai.dangTaiChiaSeNumi;
    nut.setAttribute('aria-selected', String(locHienTai === muc.ma));
    nut.className = `nut-loc nut-loc-chia-se${locHienTai === muc.ma ? ' dang-chon' : ''}`;
    nut.textContent = muc.nhan;
    nut.addEventListener('click', () => {
      if (locHienTai === muc.ma && !cs?.loi) return;
      taiChiaSeNumi(muc.ma);
    });
    nhomLoc.append(nut);
  }

  const nutLamMoi = document.createElement('button');
  nutLamMoi.type = 'button';
  nutLamMoi.className = 'nut-nho';
  nutLamMoi.disabled = trangThai.dangTaiChiaSeNumi;
  nutLamMoi.textContent = trangThai.dangTaiChiaSeNumi ? 'Đang tải...' : 'Làm mới';
  nutLamMoi.addEventListener('click', () => taiChiaSeNumi(locHienTai));

  dieuKhien.append(nhomLoc, nutLamMoi);
  dau.append(tieuDeWrap, dieuKhien);
  khung.append(dau);

  // Trạng thái lỗi nhẹ (không làm sập các mục khác)
  if (!cs || cs.loi) {
    const hopLoi = document.createElement('div');
    hopLoi.className = 'loi-chia-se-numi';

    const noiDungLoi = document.createElement('span');
    noiDungLoi.textContent =
      cs?.loi || 'Chưa nhận được dữ liệu Chia sẻ & VIP 7 ngày từ Numi.';

    const nutThuLai = document.createElement('button');
    nutThuLai.type = 'button';
    nutThuLai.className = 'nut-nho';
    nutThuLai.disabled = trangThai.dangTaiChiaSeNumi;
    nutThuLai.textContent = 'Thử lại';
    nutThuLai.addEventListener('click', () => taiChiaSeNumi(locHienTai));

    hopLoi.append(noiDungLoi, nutThuLai);
    khung.append(hopLoi);
    phanTu.noiDungChiaSeNumi.append(khung);
    return;
  }

  // Hàng 5 thẻ KPI gọn
  const luoiKpi = document.createElement('div');
  luoiKpi.className = 'luoi-kpi-chia-se';

  const tongDaDung = Number(cs.tong_da_dung) || 0;
  const tongDaCai = Number(cs.tong_da_cai) || 0;
  const tongDungCai = tongDaDung + tongDaCai;
  const tyLe = cs.ty_le_chuyen_doi ?? 0;

  const danhSachKpi = [
    {
      nhan: 'Mã chia sẻ đã tạo',
      giaTri: dinhDangSo.format(cs.tong_ma_ref || 0),
      phu: '',
      noiBat: false,
    },
    {
      nhan: 'Lượt mở link',
      giaTri: dinhDangSo.format(cs.tong_mo_link || 0),
      phu: '',
      noiBat: false,
    },
    {
      nhan: 'Lượt đã dùng / đã cài',
      giaTri: dinhDangSo.format(tongDungCai),
      phu: `${dinhDangSo.format(tongDaDung)} dùng · ${dinhDangSo.format(tongDaCai)} cài`,
      noiBat: false,
    },
    {
      nhan: 'Thiết bị đang có VIP còn hạn',
      giaTri: dinhDangSo.format(cs.tong_thiet_bi_vip_con_han || 0),
      phu: '',
      noiBat: (cs.tong_thiet_bi_vip_con_han || 0) > 0,
    },
    {
      nhan: 'Tỷ lệ chuyển đổi (%)',
      giaTri: `${tyLe}%`,
      phu: '',
      noiBat: false,
    },
  ];

  for (const kpi of danhSachKpi) {
    const o = document.createElement('div');
    o.className = `o-kpi-chia-se${kpi.noiBat ? ' noi-bat' : ''}`;

    const nhan = document.createElement('span');
    nhan.className = 'nhan-kpi-chia-se';
    nhan.textContent = kpi.nhan;

    const giaTri = document.createElement('strong');
    giaTri.className = 'gia-tri-kpi-chia-se';
    giaTri.textContent = kpi.giaTri;

    o.append(nhan, giaTri);
    if (kpi.phu) {
      const phu = document.createElement('span');
      phu.className = 'phu-kpi-chia-se';
      phu.textContent = kpi.phu;
      o.append(phu);
    }
    luoiKpi.append(o);
  }
  khung.append(luoiKpi);

  // 2 bảng rút gọn: Top 5 mã chia sẻ & 10 lượt kích hoạt gần nhất
  const luoiBang = document.createElement('div');
  luoiBang.className = 'luoi-bang-chia-se';

  // Bảng 1: Top 5 mã chia sẻ hiệu quả nhất
  const cotTop = document.createElement('div');
  cotTop.className = 'cot-bang-chia-se';

  const tdTop = document.createElement('h4');
  tdTop.className = 'tieu-de-bang-chia-se';
  tdTop.textContent = 'Top 5 mã chia sẻ hiệu quả nhất';
  cotTop.append(tdTop);

  const top5 = Array.isArray(cs.top_5_ma_ref) ? cs.top_5_ma_ref : [];
  if (top5.length === 0) {
    const trong = document.createElement('div');
    trong.className = 'trong-chia-se-numi';
    trong.textContent = 'Chưa có mã chia sẻ nào trong khoảng thời gian này.';
    cotTop.append(trong);
  } else {
    const cuon = document.createElement('div');
    cuon.className = 'khung-cuon-bang';

    const bang = document.createElement('table');
    bang.className = 'bang-chia-se-numi';

    const thead = document.createElement('thead');
    const trH = document.createElement('tr');
    for (const [tenCot, laSo] of [
      ['Mã ref', false],
      ['Mở link', true],
      ['Dùng / Cài', true],
      ['VIP', false],
    ]) {
      const th = document.createElement('th');
      th.scope = 'col';
      if (laSo) th.className = 'cot-so';
      th.textContent = tenCot;
      trH.append(th);
    }
    thead.append(trH);

    const tbody = document.createElement('tbody');
    for (const item of top5) {
      const tr = document.createElement('tr');

      const tdMa = document.createElement('td');
      const code = document.createElement('code');
      code.className = 'ma-don-code';
      code.textContent = item.ma_ref || '—';
      tdMa.append(code);

      const tdMo = document.createElement('td');
      tdMo.className = 'cot-so';
      tdMo.textContent = dinhDangSo.format(item.so_luot_bam_link || 0);

      const dung = Number(item.so_luot_da_dung) || 0;
      const cai = Number(item.so_luot_da_cai) || 0;
      const tdDungCai = document.createElement('td');
      tdDungCai.className = 'cot-so';
      const soTong = document.createElement('strong');
      soTong.textContent = dinhDangSo.format(dung + cai);
      const phu = document.createElement('span');
      phu.className = 'phu-dung-cai';
      phu.textContent = `${dung} / ${cai}`;
      tdDungCai.append(soTong, phu);

      const tdVip = document.createElement('td');
      const nhanVip = document.createElement('span');
      nhanVip.className = `nhan-tt-chia-se${item.co_vip ? ' con-han' : ''}`;
      // Người chia sẻ chỉ có VIP khi đã có bạn dùng hoặc cài qua mã, nên chưa có lượt nào thì chưa từng có VIP
      nhanVip.textContent = item.co_vip ? 'Còn hạn' : dung + cai > 0 ? 'Hết hạn' : 'Chưa có VIP';
      tdVip.append(nhanVip);

      tr.append(tdMa, tdMo, tdDungCai, tdVip);
      tbody.append(tr);
    }

    bang.append(thead, tbody);
    cuon.append(bang);
    cotTop.append(cuon);
  }

  // Bảng 2: 10 lượt kích hoạt gần nhất
  const cotLuot = document.createElement('div');
  cotLuot.className = 'cot-bang-chia-se';

  const tdLuot = document.createElement('h4');
  tdLuot.className = 'tieu-de-bang-chia-se';
  tdLuot.textContent = '10 lượt kích hoạt gần nhất';
  cotLuot.append(tdLuot);

  const luot10 = Array.isArray(cs.luot_kich_hoat_gan_nhat)
    ? cs.luot_kich_hoat_gan_nhat
    : [];
  if (luot10.length === 0) {
    const trong = document.createElement('div');
    trong.className = 'trong-chia-se-numi';
    trong.textContent = 'Chưa có lượt kích hoạt nào trong khoảng thời gian này.';
    cotLuot.append(trong);
  } else {
    const cuon = document.createElement('div');
    cuon.className = 'khung-cuon-bang';

    const bang = document.createElement('table');
    bang.className = 'bang-chia-se-numi';

    const thead = document.createElement('thead');
    const trH = document.createElement('tr');
    for (const tenCot of ['Thời gian', 'Mã ref', 'Trạng thái']) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = tenCot;
      trH.append(th);
    }
    thead.append(trH);

    const tbody = document.createElement('tbody');
    for (const item of luot10) {
      const tr = document.createElement('tr');

      const tdGio = document.createElement('td');
      tdGio.textContent = item.tao_luc ? dinhDangThoiGianGopY(item.tao_luc) : '—';

      const tdMa = document.createElement('td');
      const code = document.createElement('code');
      code.className = 'ma-don-code';
      code.textContent = item.ma_ref || '—';
      tdMa.append(code);

      const tt = item.trang_thai || '';
      const tdTt = document.createElement('td');
      const nhanTt = document.createElement('span');
      const lopTt = tt === 'da_dung' ? ' da-dung' : tt === 'da_cai' ? ' da-cai' : '';
      nhanTt.className = `nhan-tt-chia-se${lopTt}`;
      nhanTt.textContent = NHAN_TRANG_THAI_CHIA_SE[tt] || tt || '—';
      tdTt.append(nhanTt);

      tr.append(tdGio, tdMa, tdTt);
      tbody.append(tr);
    }

    bang.append(thead, tbody);
    cuon.append(bang);
    cotLuot.append(cuon);
  }

  luoiBang.append(cotTop, cotLuot);
  khung.append(luoiBang);

  phanTu.noiDungChiaSeNumi.append(khung);
}

/* --- Lan tỏa: lượt chia sẻ, mở từ link/QR, cài app --- */
const MUC_LAN_TOA = [
  {
    ma: 'share_click',
    nhan: 'Lượt chia sẻ',
    nhanTong: 'Chia sẻ:',
    nhanBadge: 'chia sẻ',
    giaiThich: 'Số lần khách bấm nút chia sẻ hoặc tạo mã QR',
  },
  {
    ma: 'share_open',
    nhan: 'Mở từ chia sẻ',
    nhanTong: 'Mở:',
    nhanBadge: 'mở',
    giaiThich: 'Số trình duyệt mở app từ link hoặc QR chia sẻ, mỗi trình duyệt tính 1 lần',
  },
  {
    ma: 'app_install',
    nhan: 'Đã cài app',
    nhanTong: 'Cài:',
    nhanBadge: 'cài app',
    giaiThich: 'Số lần cài app hoặc mở lần đầu từ màn hình chính',
  },
];

function taoMucLanToa(muc, chiaSe, nhanTruoc) {
  const span = document.createElement('span');
  span.title = `${muc.giaiThich} (hôm nay ${dinhDangSo.format(chiaSe.hom_nay[muc.ma])})`;
  const so = document.createElement('strong');
  so.textContent = dinhDangSo.format(chiaSe.tong[muc.ma]);
  if (nhanTruoc) span.append(`${muc.nhanTong} `, so);
  else span.append(so, ` ${muc.nhanBadge}`);
  return span;
}

function noiMucLanToa(chiaSe, nhanTruoc) {
  return MUC_LAN_TOA.flatMap((muc, i) => [
    ...(i > 0 ? [' · '] : []),
    taoMucLanToa(muc, chiaSe, nhanTruoc),
  ]);
}

/* Dòng gộp cả 3 app dưới 4 ô KPI */
function veDongChiaSeTong(chiaSe) {
  phanTu.dongChiaSe.classList.toggle('an', !chiaSe);
  if (!chiaSe) return;
  const phu = document.createElement('span');
  phu.className = 'phu-dong-chia-se';
  phu.textContent = '(tổng cộng)';
  phanTu.dongChiaSe.replaceChildren(...noiMucLanToa(chiaSe, true), ' ', phu);
}

/* Thanh gọn trong thẻ dự án, nằm trên bảng Cloudflare */
function taoBadgeChiaSe(chiaSe) {
  const badge = document.createElement('div');
  badge.className = 'badge-chia-se';
  const muiTen = document.createElement('span');
  muiTen.setAttribute('aria-hidden', 'true');
  muiTen.textContent = '↗ ';
  badge.append(muiTen, ...noiMucLanToa(chiaSe, false));
  return badge;
}

function tinhTiLe(tuSo, mauSo) {
  return mauSo > 0 ? `${dinhDangSo.format(Math.round((tuSo / mauSo) * 100))}%` : '—';
}

/* Dòng "N cần xử lý" trên thẻ dự án, có việc thì bấm được để tới danh sách */
function taoPillViec({ tong, chiTiet, ghiChu, khiBam }) {
  const pill = document.createElement(tong > 0 ? 'button' : 'div');
  pill.className = 'pill-don';
  pill.title = ghiChu;
  if (tong > 0) {
    pill.type = 'button';
    pill.classList.add('pill-viec');
    pill.addEventListener('click', khiBam);
  }
  const so = document.createElement('strong');
  so.textContent = dinhDangSo.format(tong);
  pill.append(so, ' cần xử lý');
  const phan = chiTiet.filter(([n]) => n > 0).map(([n, nhan]) => `${dinhDangSo.format(n)} ${nhan}`);
  if (phan.length) pill.append(` (${phan.join(', ')})`);
  return pill;
}

const LOAI_VIEC_LUMEN = {
  sua: ['Sửa nhà thờ', 'Mở nhà thờ này'],
  them: ['Bổ sung nhà thờ', 'Tìm trong app'],
  loi: ['Lỗi kinh', 'Mở bài kinh này'],
  baocao: ['Báo cáo bài', 'Mở nhà thờ này'],
};

function taoLinkViec(url, chu, lop = 'nut-nho') {
  const link = document.createElement('a');
  link.className = lop;
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener';
  link.textContent = chu;
  return link;
}

/* Khối "Cần xử lý" của Lumen VN: từng mục khách gửi, nút mở đúng chỗ cần sửa */
function veKhoiViecLumen(maTab) {
  const viec = trangThai.duLieu?.viec_lumen;
  const khoi = phanTu.khoiViecLumen;
  const hien = maTab === 'lumenvn' && viec?.danh_sach?.length > 0;
  khoi.classList.toggle('an', !hien);
  if (!hien) return;

  const dau = document.createElement('div');
  dau.className = 'dau-lan-toa';
  const tieuDe = document.createElement('h2');
  tieuDe.id = 'tieu-de-viec-lumen';
  tieuDe.textContent = `Cần xử lý (${dinhDangSo.format(viec.tong)})`;
  const phu = document.createElement('span');
  phu.className = 'ghi-chu-nho';
  phu.textContent = 'Khách gửi trong app';
  dau.append(tieuDe, phu);

  khoi.replaceChildren(
    dau,
    ...viec.danh_sach.map((muc) => {
      const [tenLoai, chuNut] = LOAI_VIEC_LUMEN[muc.loai];
      const dong = document.createElement('article');
      dong.className = 'dong-gop-y';

      const dauDong = document.createElement('div');
      dauDong.className = 'dau-dong-gop-y';
      const ten = document.createElement('strong');
      ten.textContent = `${tenLoai}: ${muc.ten}`;
      const luc = document.createElement('time');
      luc.className = 'thoi-gian-gop-y';
      luc.dateTime = muc.luc;
      luc.textContent = dinhDangThoiGianGopY(muc.luc);
      dauDong.append(ten, luc);
      dong.append(dauDong);

      const them = (nhan, giaTri) => {
        if (!giaTri) return;
        const p = document.createElement('p');
        p.className = 'noi-dung-gop-y';
        if (nhan) p.append(`${nhan}: `);
        p.append(/^https?:\/\/\S+$/.test(giaTri) ? taoLinkViec(giaTri, giaTri, '') : giaTri);
        dong.append(p);
      };
      them('Địa chỉ', muc.dia_chi);
      them('', muc.noi_dung);
      them('Nguồn', muc.nguon);
      them('Liên hệ', muc.lien_he);

      const nhomNut = document.createElement('div');
      nhomNut.className = 'nhom-hanh-dong-gop-y';
      if (muc.link_sua) nhomNut.append(taoLinkViec(muc.link_sua, `${chuNut} ↗`, 'nut-nho nut-mo-don'));
      if (muc.link_ban_do) nhomNut.append(taoLinkViec(muc.link_ban_do, 'Bản đồ ↗'));
      const nutXong = document.createElement('button');
      nutXong.type = 'button';
      nutXong.className = 'nut-nho';
      nutXong.textContent = 'Đã xử lý';
      nutXong.addEventListener('click', () => danhDauXongViecLumen(muc.id, nutXong));
      nhomNut.append(nutXong);
      dong.append(nhomNut);
      return dong;
    })
  );
}

async function danhDauXongViecLumen(id, nut) {
  nut.disabled = true;
  trangThai.soThaoTac += 1;
  try {
    const { ok, status, duLieu } = await goiApi('/api/lumen/da-xu-ly', { method: 'POST', body: { id } });
    if (status === 401) {
      hienManKhoa('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
      return;
    }
    if (!ok || !duLieu.ok) {
      hienThongBao(duLieu.error || 'Chưa đánh dấu được, vui lòng thử lại.');
      return;
    }
    trangThai.duLieu.viec_lumen = duLieu.viec_lumen;
    veToanBoGiaoDien();
    hienThongBao('Đã đánh dấu xử lý xong.');
  } catch {
    hienThongBao('Lỗi kết nối, vui lòng thử lại.');
  } finally {
    trangThai.soThaoTac += 1;
    nut.disabled = false;
  }
}

/* Khối "Lan tỏa & Chia sẻ" ở cột phải của tab dự án */
function veKhoiLanToa(maTab) {
  const duAn = trangThai.duLieu?.du_an.find((d) => d.id === maTab);
  const chiaSe = duAn?.chia_se;
  phanTu.khoiLanToa.classList.toggle('an', !chiaSe);
  if (!chiaSe) return;

  const dau = document.createElement('div');
  dau.className = 'dau-lan-toa';
  const tieuDe = document.createElement('h2');
  tieuDe.id = 'tieu-de-lan-toa';
  tieuDe.textContent = 'Lan tỏa & Chia sẻ';
  const phu = document.createElement('span');
  phu.className = 'ghi-chu-nho';
  phu.textContent = 'Tổng cộng';
  dau.append(tieuDe, phu);

  const luoiSo = document.createElement('div');
  luoiSo.className = 'luoi-lan-toa';
  for (const muc of MUC_LAN_TOA) {
    const o = document.createElement('div');
    o.className = 'o-lan-toa';
    o.title = muc.giaiThich;
    const so = document.createElement('strong');
    so.className = 'gia-tri-so';
    so.textContent = dinhDangSo.format(chiaSe.tong[muc.ma]);
    const nhan = document.createElement('span');
    nhan.className = 'nhan-so';
    nhan.textContent = muc.nhan;
    const homNay = document.createElement('span');
    homNay.className = 'hom-nay-lan-toa';
    homNay.textContent = `Hôm nay ${dinhDangSo.format(chiaSe.hom_nay[muc.ma])}`;
    o.append(so, nhan, homNay);
    luoiSo.append(o);
  }

  // Không tính "cài / mở": app đã cài đếm cả người không đến từ link chia sẻ
  const { share_click: soChiaSe, share_open: soMo } = chiaSe.tong;
  const cacDong = [
    [['Mở / Chia sẻ:', tinhTiLe(soMo, soChiaSe)]],
  ];
  for (const [ma, nhan] of [
    ['link', 'Link'],
    ['qr', 'QR'],
  ]) {
    const { share_click: chiaSeNguon, share_open: moNguon } = chiaSe[ma];
    if (chiaSeNguon + moNguon === 0) continue;
    cacDong.push([
      [`${nhan}, chia sẻ:`, dinhDangSo.format(chiaSeNguon)],
      [`${nhan}, mở:`, dinhDangSo.format(moNguon)],
    ]);
  }

  const chiTiet = document.createElement('div');
  chiTiet.className = 'chi-tiet-lan-toa';
  for (const [nhan, giaTri] of cacDong.flat()) {
    const o = document.createElement('span');
    const so = document.createElement('strong');
    so.textContent = giaTri;
    o.append(`${nhan} `, so);
    chiTiet.append(o);
  }

  phanTu.khoiLanToa.replaceChildren(dau, luoiSo, chiTiet);
}

/* Bảng thanh ngang: tên, thanh theo tỉ lệ, phần trăm và số visits */
function taoBangTiLe(tieuDe, { tong, dong }) {
  const bang = document.createElement('table');
  bang.className = 'bang-ti-le';
  const chuThich = document.createElement('caption');
  chuThich.textContent = tieuDe;
  const than = document.createElement('tbody');
  for (const { ten, visits } of dong) {
    const phanTram = tong > 0 ? (visits / tong) * 100 : 0;
    const chuPhanTram = phanTram > 0 && phanTram < 1 ? '<1%' : `${Math.round(phanTram)}%`;
    const hang = document.createElement('tr');
    hang.title = `${ten}: ${dinhDangSo.format(visits)} visits (${chuPhanTram})`;
    const oTen = document.createElement('th');
    oTen.scope = 'row';
    oTen.textContent = ten;
    const oThanh = document.createElement('td');
    oThanh.className = 'o-thanh';
    const thanh = document.createElement('span');
    thanh.style.width = `${Math.max(phanTram, 1)}%`;
    oThanh.append(thanh);
    const oPhanTram = document.createElement('td');
    const dam = document.createElement('strong');
    dam.textContent = chuPhanTram;
    oPhanTram.append(dam);
    const oSo = document.createElement('td');
    oSo.textContent = dinhDangSo.format(visits);
    hang.append(oTen, oThanh, oPhanTram, oSo);
    than.append(hang);
  }
  bang.append(chuThich, than);
  return bang;
}

/* Khối "Khách đến từ đâu" ở cột phải của tab dự án */
function veKhoiNguonKhach(maTab) {
  const khoi = phanTu.khoiNguonKhach;
  const duAn = trangThai.duLieu?.du_an.find((d) => d.id === maTab);
  const nguonKhach = duAn?.nguon_khach;
  khoi.classList.toggle('an', !nguonKhach);
  if (!nguonKhach) return;
  khoi.style.setProperty('--mau-du-an', duAn.mau);

  const dau = document.createElement('div');
  dau.className = 'dau-lan-toa';
  const tieuDe = document.createElement('h2');
  tieuDe.id = 'tieu-de-nguon-khach';
  tieuDe.textContent = 'Khách đến từ đâu';
  const phu = document.createElement('span');
  phu.className = 'ghi-chu-nho';
  phu.textContent = '7 ngày qua · Visits';
  dau.append(tieuDe, phu);

  const than = document.createElement('div');
  than.className = 'than-nguon-khach';
  const coSo = nguonKhach.ok && nguonKhach.nguon.tong > 0;
  if (coSo) {
    than.append(taoBangTiLe('Nguồn', nguonKhach.nguon));
    if (nguonKhach.thiet_bi.tong > 0) than.append(taoBangTiLe('Thiết bị', nguonKhach.thiet_bi));
  }
  const ghiChu = document.createElement('p');
  ghiChu.className = 'ghi-chu-nho';
  ghiChu.textContent = coSo
    ? '"Mở thẳng" gồm gõ địa chỉ, quét QR, mở từ app và cả lượt không rõ nguồn, như link trong ứng dụng chat.'
    : nguonKhach.ok
      ? 'Chưa có lượt ghé nào trong 7 ngày qua.'
      : `Chưa lấy được số từ Cloudflare: ${nguonKhach.loi}`;
  than.append(ghiChu);
  khoi.replaceChildren(dau, than);
}

function dinhDangTien(soTien) {
  return `${dinhDangSo.format(Number(soTien) || 0)}đ`;
}

/* --- EngForKid --- */
const MAU_ENGFORKID = '#15803d';

const ICON_MU =
  '<path d="M22 9L12 5 2 9l10 4 10-4z"/><path d="M6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5"/><path d="M22 9v6"/>';

const ICON_NHA =
  '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-7h6v7"/>';

// Logo thật của từng app, chép vào public/logo-du-an/
const LOGO_DU_AN = new Set(['numi', 'signvn', 'lumenvn', 'engforkid']);

const ICON_MAT =
  '<path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>';
const ICON_MAT_TAT = `${ICON_MAT}<path d="M3 3l18 18"/>`;

function taoSvg(hinh) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${hinh}</svg>`;
}

function taoPhanTu(the, lop, ...con) {
  const el = document.createElement(the);
  if (lop) el.className = lop;
  el.append(...con);
  return el;
}

function taoLinkEngForKid(efk) {
  const link = taoLinkViec(efk.url, 'Mở web ↗', 'nut-lien-ket nut-mo-web');
  link.rel = 'noopener noreferrer';
  link.addEventListener('click', (suKien) => suKien.stopPropagation());
  return link;
}

function taoLoiEngForKid(efk) {
  return taoPhanTu('p', 'ghi-chu-nho', `Chưa lấy được số liệu: ${efk.loi}. Bấm Làm mới để thử lại.`);
}

/* Thẻ tóm tắt ở Tổng quan */
function chuDangXemEfk(dx) {
  return `Đang xem: web ${dinhDangSo.format(dx.web)} · app quản lý ${dinhDangSo.format(dx.app)}`;
}

/* Tên các tài khoản đang đăng nhập app quản lý và web (chỉ ở tab EngForKid) */
function taoKhoiDangNhap(ds) {
  const cot = (tieuDe, muc, chu) =>
    taoPhanTu(
      'div',
      'cot-dang-nhap',
      taoPhanTu('h3', '', `${tieuDe} (${dinhDangSo.format(muc.length)})`),
      muc.length
        ? taoPhanTu('ul', '', ...muc.map((m) => taoPhanTu('li', '', taoPhanTu('span', '', m.ten), taoPhanTu('small', '', chu(m)))))
        : taoPhanTu('p', 'ghi-chu-nho', 'Chưa có ai.')
    );
  return taoPhanTu(
    'div',
    'the-efk khoi-dang-nhap',
    taoPhanTu('div', 'dau-lan-toa', taoPhanTu('h2', '', 'Đang đăng nhập'), taoPhanTu('span', 'ghi-chu-nho', '5 phút gần nhất')),
    taoPhanTu(
      'div',
      'luoi-dang-nhap',
      cot('App quản lý', ds.app, (m) => m.vai_tro),
      cot('Web', ds.web, (m) => (m.dang_lam ? `Đang làm bài: ${m.dang_lam}` : 'Đang xem web'))
    )
  );
}

function taoTheEngForKid(efk) {
  const the = taoPhanTu('article', 'the-du-an the-engforkid');
  the.dataset.duAn = 'engforkid';
  the.style.setProperty('--mau-du-an', MAU_ENGFORKID);
  the.style.setProperty('--mau-nhat', '#f0fdf4');

  const ten = taoPhanTu(
    'div',
    'ten-du-an-wrap',
    taoPhanTu('span', 'cham-mau'),
    taoPhanTu('h3', 'ten-du-an', efk.ten)
  );
  const dx = efk.dang_xem;
  if (dx) ten.append(taoPhanTu('span', 'dang-xem', `${dinhDangSo.format(dx.web + dx.app)} đang xem`));
  const dau = taoPhanTu('div', 'dau-the-du-an', ten);
  if (!efk.ok) {
    dau.append(taoPhanTu('span', 'nhan-gop-y-moi', 'Lỗi số liệu'));
  }

  const chan = taoPhanTu('div', 'chan-the-du-an', taoLinkEngForKid(efk));
  chan.addEventListener('click', (suKien) => suKien.stopPropagation());
  the.addEventListener('click', () => {
    if (tabWorkspaceHienTai !== 'tong_quan') return;
    if (window.getSelection()?.toString()) return;
    apDungTabWorkspace('engforkid');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  if (!efk.ok) {
    the.append(dau, taoPhanTu('div', 'than-the-du-an', taoLoiEngForKid(efk), chan));
    return the;
  }

  const so = (nhan, giaTri, phu) => {
    const o = taoPhanTu(
      'div',
      'o-efk-gon',
      taoPhanTu('strong', 'gia-tri-so', giaTri),
      taoPhanTu('span', 'nhan-so', nhan)
    );
    if (phu) o.append(taoPhanTu('span', 'phu-efk', phu));
    return o;
  };
  const luoi = taoPhanTu(
    'div',
    'luoi-efk-gon',
    so('Tổng học viên', dinhDangSo.format(efk.tong_hoc_vien)),
    so('Đang học', dinhDangSo.format(efk.dang_hoc)),
    so(
      'Sắp hết buổi / Chưa đóng phí',
      `${dinhDangSo.format(efk.sap_het_buoi)} / ${dinhDangSo.format(efk.chua_dong_hoc_phi)}`
    ),
    so(
      'Truy cập 30 ngày / tổng',
      `${efk.truy_cap.ba_muoi_ngay == null ? '—' : dinhDangSo.format(efk.truy_cap.ba_muoi_ngay)} / ${dinhDangSo.format(efk.truy_cap.tong)}`
    )
  );

  const homNay = taoPhanTu(
    'div',
    'luot-hom-nay',
    taoPhanTu('strong', '', dinhDangSo.format(efk.truy_cap.hom_nay)),
    taoPhanTu('span', '', 'lượt truy cập hôm nay')
  );
  const chiSo = taoPhanTu('div', 'chi-so-du-an', homNay);
  const ds7Ngay = efk.truy_cap.bay_ngay || [];
  const homQua = ds7Ngay.at(-2);
  if (homQua) {
    const chuHomQua = taoPhanTu(
      'span',
      'luot-hom-qua',
      'hôm qua: ',
      taoPhanTu('strong', '', dinhDangSo.format(homQua.so_luot))
    );
    chuHomQua.title = 'Cả ngày hôm qua';
    chiSo.append(chuHomQua);
  }
  const than = taoPhanTu('div', 'than-the-du-an', chiSo);
  if (dx) than.append(taoPhanTu('p', 'dang-xem-efk', chuDangXemEfk(dx)));
  if (ds7Ngay.length) than.append(taoBieuDo7Ngay(ds7Ngay, efk.ten, 'lượt truy cập'));
  than.append(luoi);
  if (efk.chia_se) than.append(taoBadgeChiaSe(efk.chia_se));
  than.append(chan);

  the.append(dau, than);
  return the;
}

function taoOSoLieu({ icon, mau, giaTri, nhan, phu }) {
  const bieuTuong = taoPhanTu('span', `icon-efk ${mau}`);
  bieuTuong.innerHTML = taoSvg(icon);
  const chu = taoPhanTu(
    'div',
    'chu-efk',
    taoPhanTu('strong', 'gia-tri-so', giaTri),
    taoPhanTu('span', 'nhan-so', nhan)
  );
  if (phu) chu.append(taoPhanTu('span', 'phu-efk', phu));
  return taoPhanTu('div', 'o-efk', bieuTuong, chu);
}

function taoODoanhThu(efk) {
  const chuSo = () => {
    if (!trangThai.hienDoanhThu) return '*******';
    return dinhDangTien(efk.tong_doanh_thu);
  };
  const o = taoOSoLieu({
    icon: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    mau: 'mau-ngoc',
    giaTri: chuSo(),
    nhan: 'Tổng doanh thu',
  });
  const nut = taoPhanTu('button', 'nut-mat');
  nut.type = 'button';
  const veNut = () => {
    nut.innerHTML = taoSvg(trangThai.hienDoanhThu ? ICON_MAT_TAT : ICON_MAT);
    const chu = trangThai.hienDoanhThu ? 'Ẩn doanh thu' : 'Hiện doanh thu';
    nut.title = chu;
    nut.setAttribute('aria-label', chu);
    nut.setAttribute('aria-pressed', String(trangThai.hienDoanhThu));
  };
  veNut();
  nut.addEventListener('click', () => {
    trangThai.hienDoanhThu = !trangThai.hienDoanhThu;
    o.querySelector('.gia-tri-so').textContent = chuSo();
    veNut();
  });
  o.append(nut);
  return o;
}

// Lớp do chủ lớp tự đặt nên tô theo thứ tự; tình trạng và học phí tô theo tên để màu không đổi khi thiếu mục
const MAU_LOP = ['#f59e0b', '#10b981', '#3b82f6', '#d946ef', '#06b6d4', '#f43f5e', '#84cc16', '#94a3b8'];
const MAU_THEO_TEN = {
  'Đang học': '#8a9a5b',
  'Chờ xếp lớp': '#94a3b8',
  'Học thử / Test': '#a855f7',
  'Bảo lưu': '#f59e0b',
  'Đã nghỉ': '#ef4444',
  'Đã đóng': '#10b981',
  'Chưa đóng': '#ef4444',
  'Sắp hết hạn': '#f59e0b',
};

function taoBieuDoTron(tieuDe, dsMuc) {
  const tong = dsMuc.reduce((cong, muc) => cong + muc.so, 0);
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 42 42');
  svg.setAttribute('aria-hidden', 'true');
  let daVe = 0;
  const chuThich = taoPhanTu('ul', 'chu-thich-tron');
  dsMuc.forEach((muc, i) => {
    const mau = MAU_THEO_TEN[muc.nhan] || MAU_LOP[i % MAU_LOP.length];
    const phan = tong > 0 ? (muc.so / tong) * 100 : 0;
    // Bán kính 15.9155 cho chu vi đúng 100, nên nét đứt tính thẳng theo phần trăm
    const vong = document.createElementNS(NS, 'circle');
    for (const [k, v] of Object.entries({
      cx: 21,
      cy: 21,
      r: 15.9155,
      fill: 'none',
      stroke: mau,
      'stroke-width': 6,
      'stroke-dasharray': `${phan} ${100 - phan}`,
      'stroke-dashoffset': 25 - daVe,
    })) {
      vong.setAttribute(k, v);
    }
    svg.append(vong);
    daVe += phan;

    const cham = taoPhanTu('span', 'cham-nho');
    cham.style.backgroundColor = mau;
    chuThich.append(
      taoPhanTu(
        'li',
        '',
        cham,
        taoPhanTu('span', 'ten-muc-tron', muc.nhan),
        taoPhanTu('strong', '', dinhDangSo.format(muc.so)),
        taoPhanTu('span', 'phu-efk', `(${Math.round(phan)}%)`)
      )
    );
  });
  const tam = taoPhanTu(
    'div',
    'tam-tron',
    taoPhanTu('strong', '', dinhDangSo.format(tong)),
    taoPhanTu('span', '', 'học viên')
  );
  return taoPhanTu(
    'article',
    'the-efk',
    taoPhanTu('h3', '', tieuDe),
    taoPhanTu('div', 'than-tron', taoPhanTu('div', 'vong-tron', svg, tam), chuThich)
  );
}

/* Nội dung tab EngForKid */
function veKhoiEngForKid(maTab) {
  const khoi = phanTu.khoiEngForKid;
  const efk = trangThai.duLieu?.engforkid;
  const hien = maTab === 'engforkid' && Boolean(efk);
  khoi.classList.toggle('an', !hien);
  if (!hien) return;
  if (!efk.ok) {
    khoi.replaceChildren(taoPhanTu('div', 'canh-bao-efk', taoLoiEngForKid(efk), taoLinkEngForKid(efk)));
    return;
  }

  const canhBao = taoPhanTu(
    'div',
    'canh-bao-efk',
    taoPhanTu(
      'p',
      '',
      `${dinhDangSo.format(efk.chua_dong_hoc_phi)} học viên chưa đóng học phí · ${dinhDangSo.format(efk.sap_het_buoi)} bé sắp hết buổi`
    ),
    taoLinkEngForKid(efk)
  );

  const dau = taoPhanTu('div', 'dau-lan-toa', taoPhanTu('h2', '', 'Số liệu trung tâm'));
  if (efk.dang_xem) dau.append(taoPhanTu('span', 'ghi-chu-nho', chuDangXemEfk(efk.dang_xem)));

  const homNay = (muc) => `Hôm nay: ${dinhDangSo.format(muc.hom_nay)}`;
  const luoi = taoPhanTu(
    'div',
    'luoi-efk',
    taoOSoLieu({
      icon: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 4a4 4 0 0 1 0 8M22 21v-2a5 5 0 0 0-3-4.5"/>',
      mau: 'mau-la',
      giaTri: dinhDangSo.format(efk.tong_hoc_vien),
      nhan: 'Tổng học viên',
    }),
    taoOSoLieu({
      icon: '<circle cx="12" cy="12" r="10"/><path d="M8 12l3 3 5-6"/>',
      mau: 'mau-la',
      giaTri: dinhDangSo.format(efk.dang_hoc),
      nhan: 'Đang học',
    }),
    taoOSoLieu({
      icon: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 11h6"/>',
      mau: 'mau-do',
      giaTri: dinhDangSo.format(efk.da_nghi),
      nhan: 'Đã nghỉ học',
      phu: efk.ly_do_nghi_nhieu_nhat ? `Nhiều nhất: ${efk.ly_do_nghi_nhieu_nhat}` : '',
    }),
    taoODoanhThu(efk),
    taoOSoLieu({
      icon: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
      mau: 'mau-tim',
      giaTri: `${dinhDangSo.format(efk.ty_le_diem_danh)}%`,
      nhan: 'Tỷ lệ điểm danh',
    }),
    taoOSoLieu({
      icon: ICON_MAT,
      mau: 'mau-la',
      giaTri: dinhDangSo.format(efk.truy_cap.tong),
      nhan: 'Lượt truy cập trang chính',
      phu: homNay(efk.truy_cap),
    }),
    taoOSoLieu({
      icon: ICON_MU,
      mau: 'mau-do',
      giaTri: dinhDangSo.format(efk.dang_ky_hoc_thu.tong),
      nhan: 'Lượt bấm Đăng ký học thử',
      phu: homNay(efk.dang_ky_hoc_thu),
    }),
    taoOSoLieu({
      icon: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>',
      mau: 'mau-tim',
      giaTri: dinhDangSo.format(efk.tra_cuu_feedback.tong),
      nhan: 'Lượt tra cứu feedback',
      phu: homNay(efk.tra_cuu_feedback),
    })
  );

  const bieuDo = taoPhanTu(
    'div',
    'luoi-tron',
    taoBieuDoTron('Học viên theo lớp', efk.theo_lop),
    taoBieuDoTron('Học viên theo tình trạng học', efk.theo_tinh_trang),
    taoBieuDoTron('Học viên theo trạng thái học phí', efk.theo_hoc_phi)
  );

  khoi.replaceChildren(canhBao, dau, luoi, ...(efk.dang_dang_nhap ? [taoKhoiDangNhap(efk.dang_dang_nhap)] : []), bieuDo);
}

/* Biểu đồ cột mảnh 7 ngày gần nhất, ngày cuối là hôm nay */
function taoBieuDo7Ngay(ds7Ngay, ten, donVi) {
  // Biểu đồ cột mảnh 7 ngày gần nhất
  const khungBieuDo = document.createElement('div');
  khungBieuDo.className = 'khung-bieu-do';

  const bieuDo = document.createElement('div');
  bieuDo.className = 'bieu-do-7-ngay';
  bieuDo.setAttribute('aria-label', `Biểu đồ ${donVi} 7 ngày gần nhất của ${ten}`);

  const caoNhat = Math.max(1, ...ds7Ngay.map((d) => d.so_luot || 0));

  // Chạm vào cột: dòng giữa trục ngày hiện số của ngày đó, chạm lần nữa thì bỏ chọn
  const mocGiua = document.createElement('span');
  mocGiua.textContent = '7 ngày gần nhất';
  mocGiua.setAttribute('aria-live', 'polite');

  for (const diem of ds7Ngay) {
    const cot = document.createElement('button');
    cot.type = 'button';
    cot.className = 'cot-ngay';
    const soLuot = dinhDangSo.format(diem.so_luot || 0);
    const moTa = `${dinhDangNgayNgan(diem.ngay)}: ${soLuot} ${donVi}`;
    cot.title = moTa;
    cot.setAttribute('aria-label', moTa);
    cot.setAttribute('aria-pressed', 'false');
    cot.addEventListener('click', (suKien) => {
      // Không để thẻ dự án bắt cú chạm rồi chuyển tab
      suKien.stopPropagation();
      const chon = cot.getAttribute('aria-pressed') !== 'true';
      for (const khac of bieuDo.children) khac.setAttribute('aria-pressed', 'false');
      cot.setAttribute('aria-pressed', String(chon));
      bieuDo.classList.toggle('dang-chon', chon);
      mocGiua.classList.toggle('dang-chon', chon);
      mocGiua.textContent = chon
        ? `${dinhDangNgayNgan(diem.ngay)}: ${soLuot} lượt`
        : '7 ngày gần nhất';
    });

    const thanh = document.createElement('div');
    thanh.className = `thanh-cot${diem.so_luot === 0 ? ' rong' : ''}`;
    const phanTram = diem.so_luot === 0 ? 6 : Math.max(14, Math.round((diem.so_luot / caoNhat) * 100));
    thanh.style.height = `${phanTram}%`;

    cot.append(thanh);
    bieuDo.append(cot);
  }

  const trucNgay = document.createElement('div');
  trucNgay.className = 'nhan-truc-ngay';
  const ngayDau = ds7Ngay[0] ? dinhDangNgayNgan(ds7Ngay[0].ngay) : '';
  const ngayCuoi = ds7Ngay[ds7Ngay.length - 1]
    ? dinhDangNgayNgan(ds7Ngay[ds7Ngay.length - 1].ngay)
    : '';

  const mocDau = document.createElement('span');
  mocDau.textContent = ngayDau;
  const mocCuoi = document.createElement('span');
  mocCuoi.textContent = ngayCuoi;
  trucNgay.append(mocDau, mocGiua, mocCuoi);

  khungBieuDo.append(bieuDo, trucNgay);
  return khungBieuDo;
}

function veLuoiDuAn() {
  // Giữ vị trí đang vuốt khi vẽ lại thẻ
  const viTriVuot = phanTu.luoiDuAn.scrollLeft;
  phanTu.luoiDuAn.textContent = '';
  const donNumi = trangThai.duLieu.don_numi;

  for (const duAn of trangThai.duLieu.du_an) {
    const the = document.createElement('article');
    the.className = 'the-du-an';
    the.style.setProperty('--mau-du-an', duAn.mau);
    if (duAn.mau_nhat) the.style.setProperty('--mau-nhat', duAn.mau_nhat);

    // Đầu thẻ: chấm màu + tên + góp ý mới
    const dauThe = document.createElement('div');
    dauThe.className = 'dau-the-du-an';

    const tenWrap = document.createElement('div');
    tenWrap.className = 'ten-du-an-wrap';

    const cham = document.createElement('span');
    cham.className = 'cham-mau';
    cham.setAttribute('aria-hidden', 'true');

    const ten = document.createElement('h3');
    ten.className = 'ten-du-an';
    ten.textContent = duAn.ten;

    tenWrap.append(cham, ten);

    if (Number.isInteger(duAn.dang_xem)) {
      const dangXem = document.createElement('span');
      dangXem.className = 'dang-xem';
      dangXem.textContent = `${dinhDangSo.format(duAn.dang_xem)} đang xem`;
      tenWrap.append(dangXem);
    }

    const nhanMoi = document.createElement('span');
    nhanMoi.className = `nhan-gop-y-moi${duAn.gop_y_moi > 0 ? ' co-moi' : ''}`;
    nhanMoi.textContent =
      duAn.gop_y_moi > 0 ? `${duAn.gop_y_moi} góp ý mới` : '0 góp ý mới';

    dauThe.append(tenWrap, nhanMoi);

    // Số lần mở trang hôm nay
    const chiSo = document.createElement('div');
    chiSo.className = 'chi-so-du-an';

    const homNayWrap = document.createElement('div');
    homNayWrap.className = 'luot-hom-nay';

    const soHomNay = document.createElement('strong');
    soHomNay.textContent = dinhDangSo.format(duAn.luot_xem_hom_nay || 0);

    const chuHomNay = document.createElement('span');
    chuHomNay.textContent = 'lượt mở trang hôm nay';
    homNayWrap.append(soHomNay, chuHomNay);

    chiSo.append(homNayWrap);

    // Phần tử cuối của biểu đồ là hôm nay, kế cuối là hôm qua
    const homQua = duAn.bieu_do_7_ngay?.at(-2);
    if (homQua) {
      const chuHomQua = document.createElement('span');
      chuHomQua.className = 'luot-hom-qua';
      chuHomQua.title = 'Cả ngày hôm qua';
      const soHomQua = document.createElement('strong');
      soHomQua.textContent = dinhDangSo.format(homQua.so_luot || 0);
      chuHomQua.append('hôm qua: ', soHomQua);
      chiSo.append(chuHomQua);
    }

    const khungBieuDo = taoBieuDo7Ngay(duAn.bieu_do_7_ngay || [], duAn.ten, 'lượt mở trang');

    // Đơn (riêng Numi) + mục cần xử lý (riêng Lumen VN) + tổng phiên ở lại từ 2 phút
    const tomTatNumi = document.createElement('div');
    tomTatNumi.className = 'tom-tat-numi';

    if (duAn.id === 'numi' && donNumi && !donNumi.loi && typeof donNumi.da_hoan_thanh === 'number') {
      const pillDon = document.createElement('div');
      pillDon.className = 'pill-don';

      const soXong = document.createElement('strong');
      soXong.textContent = dinhDangSo.format(donNumi.da_hoan_thanh);
      pillDon.append(soXong, ' đơn xong');
      if (donNumi.hom_nay > 0) pillDon.append(` (hôm nay ${dinhDangSo.format(donNumi.hom_nay)})`);

      const canXem = document.createElement('span');
      canXem.dataset.canXem = 'the';
      pillDon.append(' · ', canXem);
      tomTatNumi.append(pillDon);
    }

    const viecLumen = duAn.id === 'lumenvn' ? trangThai.duLieu.viec_lumen : null;
    if (viecLumen) {
      tomTatNumi.append(
        taoPillViec({
          tong: viecLumen.tong,
          chiTiet: [
            [viecLumen.them, 'bổ sung'],
            [viecLumen.sua, 'sửa'],
            [viecLumen.loi, 'lỗi kinh'],
            [viecLumen.baocao, 'báo cáo'],
          ],
          ghiChu: 'Mục khách gửi trong app Lumen VN, chưa đánh dấu đã xử lý',
          khiBam: () => {
            apDungTabWorkspace('lumenvn');
            phanTu.khoiViecLumen.scrollIntoView({ block: 'start', behavior: 'smooth' });
          },
        })
      );
    }

    if (duAn.id === 'signvn') {
      const chuaXong = layTatCaGopY().filter(
        (g) => g.project_id === 'signvn' && g.trang_thai !== 'xong'
      ).length;
      tomTatNumi.append(
        taoPillViec({
          tong: chuaXong,
          chiTiet: [[chuaXong, 'góp ý']],
          ghiChu: 'Góp ý SignVN chưa chuyển sang "Xong rồi"',
          khiBam: () => apDungTabWorkspace('signvn', 'gop_y'),
        })
      );
    }

    if (Number.isInteger(duAn.phien_o_lai)) {
      const dongGheTham = document.createElement('div');
      dongGheTham.className = 'dong-ghe-tham';
      dongGheTham.title = 'Tổng cộng từ trước đến nay, chỉ tính khi khách ở lại web đủ 2 phút';
      const soGheTham = document.createElement('strong');
      soGheTham.textContent = dinhDangSo.format(duAn.phien_o_lai);
      const dongHo = document.createElement('span');
      dongHo.className = 'icon-dong-ho';
      dongHo.setAttribute('aria-hidden', 'true');
      dongHo.innerHTML =
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
      dongGheTham.append(dongHo, soGheTham, ' phiên ở lại ≥ 2p');
      tomTatNumi.append(dongGheTham);
    }

    // Bảng Cloudflare Web Analytics dùng chung cho cả 3 thẻ (Numi, SignVN, Lumen VN)
    let hopCfThe = null;
    if (duAn.id === 'numi') {
      const waNumi = trangThai.duLieu.thong_ke_numi?.web_analytics;
      if (waNumi && (waNumi.loi || (Array.isArray(waNumi.dong) && waNumi.dong.length > 0))) {
        hopCfThe = taoHopCfAnalytics(waNumi.dong, waNumi.loi);
      }
    } else {
      const cfPhu = trangThai.duLieu.cf_analytics_phu;
      const duLieuCfThe =
        duAn.id === 'signvn' ? cfPhu?.signvn : duAn.id === 'lumenvn' ? cfPhu?.lumen : null;

      if (duLieuCfThe?.da_cau_hinh) {
        hopCfThe = taoHopCfAnalytics([
          {
            nhan: 'Hôm nay',
            visits: duLieuCfThe.hom_nay?.visits || 0,
            page_views: duLieuCfThe.hom_nay?.page_views || 0,
          },
          {
            nhan: '7 ngày qua',
            visits: duLieuCfThe.bay_ngay?.visits || 0,
            page_views: duLieuCfThe.bay_ngay?.page_views || 0,
          },
          {
            nhan: '30 ngày qua',
            visits: duLieuCfThe.ba_muoi_ngay?.visits || 0,
            page_views: duLieuCfThe.ba_muoi_ngay?.page_views || 0,
          },
        ]);
      }
    }

    // Nút mở web thật + lọc góp ý dự án
    const chanThe = document.createElement('div');
    chanThe.className = 'chan-the-du-an';
    // Mọi nút/link trong hàng này có việc riêng, không để lan thành bấm thẻ
    chanThe.addEventListener('click', (suKien) => suKien.stopPropagation());

    const nutMoWeb = document.createElement('a');
    nutMoWeb.className = 'nut-lien-ket nut-mo-web';
    nutMoWeb.href = duAn.url;
    nutMoWeb.target = '_blank';
    nutMoWeb.rel = 'noopener noreferrer';
    nutMoWeb.textContent = 'Mở web ↗';

    const nutLocDuAn = document.createElement('button');
    nutLocDuAn.type = 'button';
    nutLocDuAn.className = 'nut-phang';
    nutLocDuAn.textContent = 'Lọc góp ý';
    nutLocDuAn.addEventListener('click', () => {
      trangThai.boLoc = duAn.id;
      veBoLocGopY();
      veDanhSachGopY();
      phanTu.khuGopY.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    chanThe.append(nutMoWeb, nutLocDuAn);

    const cuoiThe = document.createElement('div');
    cuoiThe.className = 'cuoi-the-du-an';
    if (duAn.chia_se) cuoiThe.append(taoBadgeChiaSe(duAn.chia_se));
    if (hopCfThe) cuoiThe.append(hopCfThe);
    cuoiThe.append(chanThe);

    const thanThe = document.createElement('div');
    thanThe.className = 'than-the-du-an';
    thanThe.append(chiSo, khungBieuDo);
    if (tomTatNumi.childElementCount > 0) thanThe.append(tomTatNumi);
    thanThe.append(cuoiThe);

    the.append(dauThe, thanThe);

    // Ở Tổng quan: bấm vào thẻ để mở tab của dự án đó
    the.addEventListener('click', () => {
      if (tabWorkspaceHienTai !== 'tong_quan') return;
      // Đang bôi đen chữ trên thẻ thì không chuyển tab
      if (window.getSelection()?.toString()) return;
      apDungTabWorkspace(duAn.id);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    phanTu.luoiDuAn.append(the);
  }

  const efk = trangThai.duLieu.engforkid;
  if (efk) phanTu.luoiDuAn.append(taoTheEngForKid(efk));

  phanTu.chamTrang.replaceChildren(
    ...[...trangThai.duLieu.du_an, ...(efk ? [{ mau: MAU_ENGFORKID }] : [])].map((duAn) => {
      const cham = document.createElement('span');
      cham.style.setProperty('--mau-du-an', duAn.mau);
      return cham;
    })
  );
  phanTu.luoiDuAn.scrollLeft = viTriVuot;
  capNhatChamTrang();
}

/* Tô đậm chấm ứng với thẻ đang xem khi vuốt ngang trên điện thoại */
function capNhatChamTrang() {
  const { scrollLeft, scrollWidth, clientWidth } = phanTu.luoiDuAn;
  const cacCham = [...phanTu.chamTrang.children];
  const quangCuon = scrollWidth - clientWidth;
  const viTri = quangCuon > 0 ? Math.round((scrollLeft / quangCuon) * (cacCham.length - 1)) : 0;
  cacCham.forEach((cham, i) => cham.classList.toggle('dang-xem-the', i === viTri));
}

phanTu.luoiDuAn.addEventListener('scroll', capNhatChamTrang, { passive: true });

function taoHopCfAnalytics(danhSachDong, loi = '') {
  const hop = document.createElement('div');
  hop.className = 'hop-cf-the';

  const tieuDeCf = document.createElement('div');
  tieuDeCf.className = 'tieu-de-cf-the';
  tieuDeCf.textContent = 'Cloudflare Web Analytics';
  hop.append(tieuDeCf);

  if (loi) {
    const ghiChuLoi = document.createElement('p');
    ghiChuLoi.className = 'ghi-chu-the-numi';
    ghiChuLoi.textContent = loi;
    hop.append(ghiChuLoi);
    return hop;
  }

  const bangCf = document.createElement('table');
  bangCf.className = 'bang-nho-numi';

  const theadCf = document.createElement('thead');
  const trHeadCf = document.createElement('tr');
  for (const tenCot of ['', 'Visits', 'Page views']) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = tenCot;
    trHeadCf.append(th);
  }
  theadCf.append(trHeadCf);

  const tbodyCf = document.createElement('tbody');
  for (const muc of danhSachDong || []) {
    const tr = document.createElement('tr');
    const tdNhan = document.createElement('td');
    tdNhan.textContent = muc.nhan;
    const tdV = document.createElement('td');
    tdV.textContent = muc.visits === null || muc.visits === undefined ? '—' : dinhDangSo.format(muc.visits);
    const tdPv = document.createElement('td');
    tdPv.textContent =
      muc.page_views === null || muc.page_views === undefined ? '—' : dinhDangSo.format(muc.page_views);
    tr.append(tdNhan, tdV, tdPv);
    tbodyCf.append(tr);
  }

  bangCf.append(theadCf, tbodyCf);
  hop.append(bangCf);
  return hop;
}

function laNgayHomQua(ngayKey, homNayKey) {
  if (!ngayKey || !homNayKey) return false;
  const mocNay = Date.parse(`${homNayKey}T00:00:00+07:00`);
  const mocTruoc = Date.parse(`${ngayKey}T00:00:00+07:00`);
  if (!Number.isFinite(mocNay) || !Number.isFinite(mocTruoc)) return false;
  return Math.round((mocNay - mocTruoc) / 86400000) === 1;
}

function taoNhanXuHuong(chenh, donVi = '', tenMoc = 'hôm qua') {
  if (typeof chenh !== 'number' || !Number.isFinite(chenh)) return null;

  const span = document.createElement('span');
  if (chenh > 0) {
    span.className = 'xu-huong tang';
    span.textContent = `▲ +${dinhDangSo.format(chenh)}${donVi}`;
    span.title = `Tăng ${dinhDangSo.format(chenh)}${donVi} so với ${tenMoc}`;
    span.setAttribute('aria-label', span.title);
    return span;
  }
  if (chenh < 0) {
    span.className = 'xu-huong giam';
    span.textContent = `▼ ${dinhDangSo.format(Math.abs(chenh))}${donVi}`;
    span.title = `Giảm ${dinhDangSo.format(Math.abs(chenh))}${donVi} so với ${tenMoc}`;
    span.setAttribute('aria-label', span.title);
    return span;
  }
  span.className = 'xu-huong giu-nguyen';
  span.textContent = `• 0${donVi}`;
  span.title = `Không đổi so với ${tenMoc}`;
  span.setAttribute('aria-label', span.title);
  return span;
}

function veKhuThongKeNumi() {
  if (!phanTu.noiDungThongKeNumi) return;
  phanTu.noiDungThongKeNumi.textContent = '';

  const donNumi = trangThai.duLieu.don_numi;
  const thongKe = trangThai.duLieu.thong_ke_numi;
  if (!donNumi || donNumi.loi || !thongKe) return;

  const { xem_du: xemDu } = thongKe;

  if (!xemDu) return;

  // Bảng Nút "Xem bản đầy đủ" kèm biểu tượng tăng/giảm so với ngày hôm qua
  if (xemDu && Array.isArray(xemDu.danh_sach) && xemDu.danh_sach.length > 0) {
    const homNay = trangThai.duLieu.hom_nay || '';
    const coSoSanh = Boolean(xemDu.ngay_so_sanh);
    const laHomQua = coSoSanh && laNgayHomQua(xemDu.ngay_so_sanh, homNay);
    const tenMoc = laHomQua
      ? 'hôm qua'
      : coSoSanh
        ? `ngày ${dinhDangNgayNgan(xemDu.ngay_so_sanh)}`
        : 'hôm qua';

    const khoiXemDu = document.createElement('details');
    khoiXemDu.className = 'khung-xem-du-numi';
    khoiXemDu.open =
      trangThai.bangXemDuMo ?? window.matchMedia('(min-width: 768px)').matches;

    const tieuDe = document.createElement('summary');
    tieuDe.className = 'tieu-de-ngay-gop-y tieu-de-xem-du';
    // Chỉ nhớ khi người dùng tự bấm; lúc click thì khối chưa kịp đổi trạng thái
    tieuDe.addEventListener('click', () => {
      trangThai.bangXemDuMo = !khoiXemDu.open;
    });

    const nhan = document.createElement('span');
    nhan.className = 'nhan-ngay-gop-y';
    nhan.textContent = `Nút "Xem bản đầy đủ" (${xemDu.danh_sach.length} mục)${xemDu.tu_ngay ? `, đếm từ ${xemDu.tu_ngay}` : ''}`;

    const moc = document.createElement('span');
    moc.className = 'tong-gop-y-ngay moc-so-sanh';
    moc.textContent = coSoSanh
      ? laHomQua
        ? `So với hôm qua (${dinhDangNgayNgan(xemDu.ngay_so_sanh)})`
        : `So với ngày ${dinhDangNgayNgan(xemDu.ngay_so_sanh)}`
      : 'Đang lưu mốc hôm nay · ▲/▼ hiện từ ngày mai';

    tieuDe.append(nhan, moc);

    const noiDungBang = document.createElement('div');
    noiDungBang.className = 'noi-dung-xem-du';

    const bocBang = document.createElement('div');
    bocBang.className = 'khung-cuon-bang';

    const bang = document.createElement('table');
    bang.className = 'bang-xem-du-numi';

    const thead = document.createElement('thead');
    const trHead = document.createElement('tr');
    for (const tenCot of ['Mục', 'Thấy nút', 'Đã mở', 'Tỉ lệ (so với hôm qua)']) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = tenCot;
      trHead.append(th);
    }
    thead.append(trHead);

    const tbody = document.createElement('tbody');
    for (const r of xemDu.danh_sach) {
      const tr = document.createElement('tr');

      const tdMuc = document.createElement('td');
      tdMuc.textContent = r.muc;

      const tdThay = document.createElement('td');
      tdThay.append(document.createTextNode(dinhDangSo.format(r.thay_nut || 0)));
      if (typeof r.chenh_thay_nut === 'number' && r.chenh_thay_nut !== 0) {
        const tag = document.createElement('span');
        tag.className = `chenh-luot ${r.chenh_thay_nut > 0 ? 'tang' : 'giam'}`;
        tag.textContent = `${r.chenh_thay_nut > 0 ? '+' : ''}${dinhDangSo.format(r.chenh_thay_nut)}`;
        tdThay.append(tag);
      }

      const tdMo = document.createElement('td');
      const soMo = document.createElement('strong');
      soMo.textContent = dinhDangSo.format(r.da_mo || 0);
      tdMo.append(soMo);
      if (typeof r.chenh_da_mo === 'number' && r.chenh_da_mo !== 0) {
        const tag = document.createElement('span');
        tag.className = `chenh-luot ${r.chenh_da_mo > 0 ? 'tang' : 'giam'}`;
        tag.textContent = `${r.chenh_da_mo > 0 ? '+' : ''}${dinhDangSo.format(r.chenh_da_mo)}`;
        tdMo.append(tag);
      }

      const tdTiLe = document.createElement('td');
      const bocTiLe = document.createElement('span');
      bocTiLe.className = 'o-ti-le-wrap';

      const giaTriTiLe = document.createElement('span');
      giaTriTiLe.textContent = r.ti_le === null || r.ti_le === undefined ? '—' : `${r.ti_le}%`;
      bocTiLe.append(giaTriTiLe);

      const nhanXuHuong = taoNhanXuHuong(r.chenh_ti_le, '%', tenMoc);
      if (nhanXuHuong) {
        bocTiLe.append(nhanXuHuong);
      }
      tdTiLe.append(bocTiLe);

      tr.append(tdMuc, tdThay, tdMo, tdTiLe);
      tbody.append(tr);
    }

    bang.append(thead, tbody);
    bocBang.append(bang);

    const ghiChu = document.createElement('p');
    ghiChu.className = 'ghi-chu-bang-xem-du';
    ghiChu.textContent =
      'Mỗi khách tính một lần cho mỗi mục trong một lượt ghé, không tính máy này.\nThấy nút: khách nhìn thấy hoặc bấm nút mở bài (mời cà phê).\nĐã mở: khách trả tiền thật và được mở bài, không tính mã quà và mã Admin.';

    noiDungBang.append(bocBang, ghiChu);
    khoiXemDu.append(tieuDe, noiDungBang);
    phanTu.noiDungThongKeNumi.append(khoiXemDu);
  }
}

function dinhDangGioNgay(moc) {
  const phan = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(moc))
      .map((p) => [p.type, p.value])
  );
  return `${phan.hour}:${phan.minute} ${phan.day}/${phan.month}`;
}

function dinhDangLechPhut(phut) {
  const tuyet = Math.abs(phut);
  const gio = Math.floor(tuyet / 60);
  const ngay = Math.floor(gio / 24);
  const chu = ngay ? `${ngay} ngày` : gio ? `${gio}h${tuyet % 60 ? `${tuyet % 60}p` : ''}` : `${tuyet}p`;
  return `(${phut > 0 ? '+' : '−'}${chu})`;
}

// Ba cột Bank | Hub | Mở của mỗi đơn, kèm cảnh báo lệch tiền hoặc lệch nội dung
function taoDoiChieuDon(don) {
  const bank = trangThai.doiChieuNumi.theoDon[don.id];
  const cachMo = don.mo_luc ? trangThai.doiChieuNumi.cachMo[don.id] : '';
  const khung = document.createElement('div');
  khung.className = 'doi-chieu-don';
  khung.dataset.donId = don.id;

  const themMoc = (nhan, moc, lechPhut, nhanPhu = '') => {
    const el = document.createElement('span');
    el.className = 'moc-doi-chieu';
    const ten = document.createElement('b');
    ten.textContent = nhan;
    el.append(ten);
    if (nhanPhu) {
      const the = document.createElement('small');
      the.className = `the-cach-mo ${nhanPhu}`;
      the.textContent = nhanPhu;
      the.title =
        nhanPhu === 'auto'
          ? 'Hệ thống tự mở ngay khi có tin ngân hàng'
          : 'Admin mở tay: không có tin ngân hàng khớp ngay lúc mở';
      ten.append(' ', the);
    }
    if (lechPhut) {
      const phu = document.createElement('small');
      phu.className = `lech-phut${lechPhut > 0 ? ' tre' : ''}`;
      phu.textContent = dinhDangLechPhut(lechPhut);
      phu.title = `${lechPhut > 0 ? 'Trễ' : 'Sớm'} hơn giờ bank báo ${Math.abs(lechPhut)} phút`;
      ten.append(' ', phu);
    }
    const gio = document.createElement('span');
    gio.textContent = moc ? dinhDangGioNgay(moc) : '—';
    el.append(gio);
    khung.append(el);
    return el;
  };
  const hangCanhBao = document.createElement('div');
  hangCanhBao.className = `hang-canh-bao${bank?.da_kiem_tra ? ' da-kiem-tra' : ''}`;
  const themCanhBao = (chu, lop = '') => {
    const el = document.createElement('span');
    el.className = `canh-bao-lech${lop}`;
    el.textContent = chu;
    hangCanhBao.append(el);
  };

  const mocBank = themMoc('Bank', bank?.as_thoi_gian);
  if (bank) {
    mocBank.title = `Nội dung: ${bank.as_noi_dung} · ${dinhDangTien(bank.as_so_tien)}`;
  } else {
    const cho = document.createElement('small');
    cho.className = 'cho-dong-bo';
    // Đơn đã mở quá 1 ngày mà chưa có tin thì gần như chắc chắn tin sẽ không về nữa
    const hetCho = cachMo === 'manual' && Date.now() - don.mo_luc > 24 * 60 * 60 * 1000;
    cho.textContent = hetCho ? 'Không có tin' : 'Chờ đồng bộ';
    mocBank.lastElementChild.append(' ', cho);
    mocBank.title =
      trangThai.doiChieuNumi.loi ||
      'Apps Script chưa có tin ngân hàng nào khớp mã đơn này. Đơn mở tay hoặc sót tin thì sẽ không có giờ Bank.';
  }
  themMoc('Hub', don.tao_luc, bank?.lech_phut_hub);
  themMoc('Mở', don.mo_luc, bank?.lech_phut_mo, cachMo);

  if (bank?.lech_tien) {
    themCanhBao(`Lệch tiền: Bank ${dinhDangTien(bank.as_so_tien)} ≠ Hub ${dinhDangTien(don.gia)}`);
  }
  if (bank?.lech_noi_dung) themCanhBao(`Lệch nội dung: Bank "${bank.as_noi_dung}"`, ' cam');
  if (bank?.so_lan_chuyen > 1) themCanhBao(`Bank nhận ${bank.so_lan_chuyen} lần`, ' cam');
  if (bank?.dau_lech) {
    const nut = document.createElement('button');
    nut.type = 'button';
    nut.className = 'nut-nho nut-kiem-tra';
    nut.textContent = bank.da_kiem_tra ? '✓ Đã kiểm tra' : 'Đã kiểm tra';
    nut.setAttribute('aria-pressed', String(bank.da_kiem_tra));
    nut.title = bank.da_kiem_tra
      ? 'Bấm lần nữa để đưa đơn này trở lại Cần xem'
      : 'Gỡ đơn này khỏi Cần xem, không đổi gì bên Numi';
    nut.addEventListener('click', () => danhDauDaKiemTra(don.id, !bank.da_kiem_tra, nut));
    hangCanhBao.append(nut);
  }
  if (hangCanhBao.childElementCount) khung.append(hangCanhBao);
  return khung;
}

async function danhDauDaKiemTra(id, daKiemTra, nut) {
  const bank = trangThai.doiChieuNumi.theoDon[id];
  if (!bank) return;
  nut.disabled = true;
  try {
    const { ok, status, duLieu } = await goiApi('/api/numi/da-kiem-tra', {
      method: 'POST',
      body: { id, dau_lech: bank.dau_lech, da_kiem_tra: daKiemTra },
    });
    if (status === 401) {
      hienManKhoa('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
      return;
    }
    if (!ok || !duLieu.ok) {
      hienThongBao(duLieu.error || 'Chưa lưu được, bạn thử lại nhé.');
      return;
    }
    trangThai.doiChieuNumi.luot += 1; // bỏ lượt đối chiếu đang chạy, vì có thể đọc trước lúc lưu
    const moiNhat = trangThai.doiChieuNumi.theoDon[id];
    if (moiNhat?.dau_lech === bank.dau_lech) moiNhat.da_kiem_tra = daKiemTra;
    veLaiDoiChieuNumi();
    hienThongBao(daKiemTra ? 'Đã gỡ đơn khỏi Cần xem.' : 'Đã đưa đơn trở lại Cần xem.');
  } catch {
    hienThongBao('Lỗi kết nối, chưa lưu được.');
  } finally {
    nut.disabled = false;
  }
}

// 'tien', 'noi-dung' hoặc '' nếu khớp bank hoặc đã kiểm tra xong
function kieuLechDon(don) {
  const bank = trangThai.doiChieuNumi.theoDon[don.id];
  if (bank?.da_kiem_tra) return '';
  return bank?.lech_tien ? 'tien' : bank?.lech_noi_dung ? 'noi-dung' : '';
}

function laDonCanXem(don) {
  return don.nhom === 'can_xem' || kieuLechDon(don) !== '';
}

// Số đơn chờ xác nhận do Numi đếm, cộng các đơn khác bị lệch tiền hoặc nội dung
function demCanXemNumi() {
  const donNumi = trangThai.duLieu?.don_numi;
  const donLech = (donNumi?.danh_sach || []).filter((d) => d.nhom !== 'can_xem' && kieuLechDon(d));
  return (donNumi?.can_xem || 0) + donLech.length;
}

function capNhatSoCanXem() {
  const so = demCanXemNumi();
  const chu = dinhDangSo.format(so);
  document.querySelectorAll('[data-can-xem]').forEach((el) => {
    const kieu = el.dataset.canXem;
    if (kieu === 'o') {
      el.classList.toggle('noi-bat', so > 0);
      el.querySelector('strong').textContent = chu;
    } else if (kieu === 'the') {
      el.classList.toggle('can-xem-noi', so > 0);
      el.textContent = `${chu} cần xem`;
    } else {
      el.textContent = `Cần xem (${so})`;
    }
  });
  capNhatCanXemTheoNgay();
}

// Nhãn "N cần xem" trên dòng ngày, để đơn lệch không bị khuất khi ngày đang gập
function capNhatCanXemTheoNgay() {
  const donTheoId = new Map(
    (trangThai.duLieu?.don_numi?.danh_sach || []).map((d) => [String(d.id), d])
  );
  document.querySelectorAll('[data-don-can-xem]').forEach((el) => {
    const so = el.dataset.donCanXem
      .split(',')
      .filter((id) => donTheoId.has(id) && laDonCanXem(donTheoId.get(id))).length;
    el.textContent = `${dinhDangSo.format(so)} cần xem`;
    el.hidden = so === 0;
  });
}

function layDonDangHienNumi() {
  return [
    ...(trangThai.duLieu?.don_numi?.danh_sach || []),
    ...(trangThai.ketQuaTraDon?.danh_sach || []),
  ];
}

// Thay tại chỗ để không mất chữ đang gõ trong ô tra đơn
function veLaiDoiChieuNumi() {
  const donTheoId = new Map(layDonDangHienNumi().map((d) => [String(d.id), d]));
  document.querySelectorAll('.doi-chieu-don').forEach((el) => {
    const don = donTheoId.get(el.dataset.donId);
    if (!don) return;
    el.closest('.dong-don-numi').dataset.lech = kieuLechDon(don);
    el.replaceWith(taoDoiChieuDon(don));
  });
  // Đơn vừa phát hiện lệch phải hiện ra ngay nếu đang lọc Cần xem
  if (trangThai.boLocDonNumi === 'can_xem') veDanhSachDonNumi();
  capNhatSoCanXem();
  const ghiChu = document.querySelector('.ghi-chu-doi-chieu');
  if (ghiChu) {
    ghiChu.textContent = trangThai.doiChieuNumi.loi;
    ghiChu.hidden = !trangThai.doiChieuNumi.loi;
  }
}

// Chỉ gọi ở tab Numi và Tổng quan (thẻ Numi có số Cần xem), không gọi ở SignVN và Lumen VN
async function taiDoiChieuNumi(epLamMoi = false) {
  if (!['numi', 'tong_quan'].includes(tabWorkspaceHienTai)) return;
  const danhSach = [...new Map(layDonDangHienNumi().map((d) => [d.id, d])).values()].map(
    ({ id, tieu_de, gia, tao_luc, mo_luc }) => ({ id, tieu_de, gia, tao_luc, mo_luc })
  );
  if (danhSach.length === 0) return;

  const luot = (trangThai.doiChieuNumi.luot += 1);
  let loi = 'Tạm thời chưa đọc được Apps Script.';
  let theoDon = null;
  let cachMo = {};
  try {
    const { ok, status, duLieu } = await goiApi('/api/numi/doi-chieu', {
      method: 'POST',
      body: { danh_sach: danhSach, force: epLamMoi },
    });
    if (status === 401) return; // lượt tải chính lo việc đăng nhập lại
    if (ok && duLieu.ok) {
      loi = duLieu.loi || '';
      if (!loi) {
        theoDon = duLieu.theo_don || {};
        cachMo = duLieu.cach_mo || {};
      }
    }
  } catch {
    // Giữ lời báo mặc định
  }
  if (luot !== trangThai.doiChieuNumi.luot) return; // đã có lượt mới hơn
  // Lỗi tạm thời thì giữ số đã đối chiếu lần trước
  if (theoDon) {
    trangThai.doiChieuNumi.theoDon = theoDon;
    trangThai.doiChieuNumi.cachMo = cachMo;
  }
  trangThai.doiChieuNumi.loi = loi;
  veLaiDoiChieuNumi();
}

function taoDongDonNumi(don) {
  const dong = document.createElement('article');
  dong.className = 'dong-don-numi';
  dong.dataset.lech = kieuLechDon(don);

  const trai = document.createElement('div');
  trai.className = 'thong-tin-don';

  const dongTieuDe = document.createElement('div');
  dongTieuDe.className = 'tieu-de-don-hang';
  dongTieuDe.append(document.createTextNode(don.tieu_de));

  if (don.ma) {
    const code = document.createElement('code');
    code.className = 'ma-don-code';
    code.textContent = don.ma;
    dongTieuDe.append(code);
  }

  const chiTiet = document.createElement('p');
  chiTiet.className = 'chi-tiet-don-hang';
  chiTiet.textContent = don.tao_luc ? don.chi_tiet_gon : don.chi_tiet;

  trai.append(dongTieuDe, chiTiet);

  const cumPhai = document.createElement('div');
  cumPhai.className = 'thao-tac-don-hang';

  const nhanTt = document.createElement('span');
  nhanTt.className = `nhan-tt-don${don.da_mo ? '' : ' can-xem'}`;
  nhanTt.textContent = don.da_mo ? 'Đã mở' : 'Cần xem';

  const nutChinhDon = document.createElement('button');
  nutChinhDon.type = 'button';
  nutChinhDon.className = `nut-nho${don.da_mo ? '' : ' nut-mo-don'}`;
  nutChinhDon.textContent = don.da_mo ? 'Khóa lại' : 'Đã nhận tiền';
  nutChinhDon.addEventListener('click', () =>
    thucHienThaoTacNumiUI(
      don.da_mo ? 'khoa-don' : 'mo-don',
      don.id,
      cumPhai,
      don.da_mo ? 'Đã khóa lại đơn.' : 'Đã xác nhận tiền và mở đơn.'
    )
  );

  const nutXoaDon = document.createElement('button');
  nutXoaDon.type = 'button';
  nutXoaDon.className = 'nut-nho nut-xoa-nho';
  nutXoaDon.textContent = 'Xóa';
  nutXoaDon.addEventListener('click', () => {
    if (!window.confirm(`Xóa đơn "${don.tieu_de}" khỏi Numi? Thao tác này không hoàn tác được.`)) {
      return;
    }
    thucHienThaoTacNumiUI('xoa-don', don.id, cumPhai, 'Đã xóa đơn trên Numi.');
  });

  cumPhai.append(nhanTt, nutChinhDon, nutXoaDon);
  dong.append(trai, taoDoiChieuDon(don), cumPhai);
  return dong;
}

function veKhuDonNumi() {
  if (!phanTu.noiDungDonNumi) return;
  phanTu.noiDungDonNumi.textContent = '';

  const donNumi = trangThai.duLieu.don_numi;
  if (donNumi?.url_quan_tri && phanTu.nutNumiQuanTri) {
    phanTu.nutNumiQuanTri.href = donNumi.url_quan_tri;
  }

  const khung = document.createElement('div');
  khung.className = 'khung-don-numi';

  const tenKhoi = document.createElement('h3');
  tenKhoi.className = 'ten-khoi-don';
  tenKhoi.textContent = 'Đơn hàng Numi';
  khung.append(tenKhoi);

  if (!donNumi || donNumi.loi) {
    const thongBao = document.createElement('div');
    thongBao.className = 'thong-bao-don-numi';
    if (!donNumi || !donNumi.da_cau_hinh) {
      thongBao.append(
        document.createTextNode('Chưa kết nối đơn Numi. Thêm biến bí mật '),
        (() => {
          const c = document.createElement('code');
          c.textContent = 'NUMI_ADMIN_KEY';
          return c;
        })(),
        document.createTextNode(' (trùng với ADMIN_KEY của Numi) trên Cloudflare Workers để xem trực tiếp tại đây.')
      );
    } else {
      thongBao.textContent = donNumi.loi;
    }
    khung.append(thongBao);
    phanTu.noiDungDonNumi.append(khung);
    return;
  }

  // Hàng 4 ô số gọn: Đã hoàn thành, Hôm nay, Cần xem, Doanh thu
  const luoi = document.createElement('div');
  luoi.className = 'tom-tat-don-grid';

  const cacO = [
    { nhan: 'Đã hoàn thành', giaTri: dinhDangSo.format(donNumi.da_hoan_thanh || 0), noiBat: false },
    { nhan: 'Hoàn thành hôm nay', giaTri: dinhDangSo.format(donNumi.hom_nay || 0), noiBat: false },
    { nhan: 'Cần xem', giaTri: '0', noiBat: false, canXem: true }, // số do capNhatSoCanXem điền
    { nhan: 'Doanh thu', giaTri: dinhDangTien(donNumi.tong_doanh_thu || 0), noiBat: false },
  ];

  for (const o of cacO) {
    const el = document.createElement('div');
    el.className = `o-don-nho${o.noiBat ? ' noi-bat' : ''}`;
    const span = document.createElement('span');
    span.textContent = o.nhan;
    const strong = document.createElement('strong');
    strong.textContent = o.giaTri;
    el.append(span, strong);
    if (o.canXem) el.dataset.canXem = 'o';
    luoi.append(el);
  }
  khung.append(luoi);

  // Ô tra đơn NCF / mã 12 ký tự
  const formTra = document.createElement('form');
  formTra.className = 'thanh-tra-don';
  formTra.addEventListener('submit', (e) => {
    e.preventDefault();
    thucHienTraDonNumi(oTra.value);
  });

  const oTra = document.createElement('input');
  oTra.type = 'search';
  oTra.className = 'o-tra-don';
  oTra.value = trangThai.tuKhoaTraDon;
  oTra.placeholder = 'Tra đơn NCF (vd: 281226 053) hoặc mã 12 ký tự';
  oTra.setAttribute('aria-label', 'Tra đơn NCF hoặc mã 12 ký tự');

  const nutTra = document.createElement('button');
  nutTra.type = 'submit';
  nutTra.className = 'nut-phang';
  nutTra.disabled = trangThai.dangTraDon;
  nutTra.textContent = trangThai.dangTraDon ? 'Đang tra...' : 'Tra đơn';

  formTra.append(oTra, nutTra);

  if (trangThai.ketQuaTraDon || trangThai.tuKhoaTraDon) {
    const nutXoaTra = document.createElement('button');
    nutXoaTra.type = 'button';
    nutXoaTra.className = 'nut-phang';
    nutXoaTra.textContent = 'Xóa lọc';
    nutXoaTra.addEventListener('click', () => {
      trangThai.tuKhoaTraDon = '';
      trangThai.ketQuaTraDon = null;
      veKhuDonNumi();
    });
    formTra.append(nutXoaTra);
  }
  khung.append(formTra);

  // Kết quả tra đơn (nếu đang tra)
  if (trangThai.ketQuaTraDon) {
    const vungKq = document.createElement('div');
    vungKq.className = 'ket-qua-tra-don';

    const tieuDeKq = document.createElement('div');
    tieuDeKq.className = 'tieu-de-tra-don';
    if (trangThai.ketQuaTraDon.loi) {
      tieuDeKq.textContent = trangThai.ketQuaTraDon.loi;
      vungKq.append(tieuDeKq);
    } else if (trangThai.ketQuaTraDon.danh_sach.length === 0) {
      tieuDeKq.textContent = `Không tìm thấy đơn nào khớp "${trangThai.ketQuaTraDon.tim}" trong hệ thống.`;
      vungKq.append(tieuDeKq);
    } else {
      tieuDeKq.textContent = `Kết quả tra "${trangThai.ketQuaTraDon.tim}" (${trangThai.ketQuaTraDon.danh_sach.length} đơn):`;
      vungKq.append(tieuDeKq);
      for (const don of trangThai.ketQuaTraDon.danh_sach) {
        vungKq.append(taoDongDonNumi(don));
      }
    }
    khung.append(vungKq);
  }

  // Bộ lọc 1 chạm cho đơn Numi
  const thanhLoc = document.createElement('div');
  thanhLoc.className = 'thanh-loc-don';
  thanhLoc.setAttribute('role', 'tablist');
  thanhLoc.setAttribute('aria-label', 'Lọc đơn Numi');

  const cacMucLoc = [
    { ma: 'tat_ca', nhan: `Tất cả (${(donNumi.danh_sach || []).length})` },
    { ma: 'can_xem', nhan: 'Cần xem' },
    { ma: 'hom_nay', nhan: `Hôm nay (${donNumi.hom_nay || 0})` },
    { ma: 'ngay_truoc', nhan: 'Ngày trước' },
  ];

  for (const muc of cacMucLoc) {
    const nut = document.createElement('button');
    nut.type = 'button';
    nut.role = 'tab';
    nut.setAttribute('aria-selected', String(trangThai.boLocDonNumi === muc.ma));
    nut.className = `nut-loc${trangThai.boLocDonNumi === muc.ma ? ' dang-chon' : ''}`;
    nut.textContent = muc.nhan;
    if (muc.ma === 'can_xem') nut.dataset.canXem = 'loc';
    nut.addEventListener('click', () => {
      trangThai.boLocDonNumi = muc.ma;
      veKhuDonNumi();
    });
    thanhLoc.append(nut);
  }
  khung.append(thanhLoc);

  const ghiChuDoiChieu = document.createElement('p');
  ghiChuDoiChieu.className = 'ghi-chu-doi-chieu';
  ghiChuDoiChieu.textContent = trangThai.doiChieuNumi.loi;
  ghiChuDoiChieu.hidden = !trangThai.doiChieuNumi.loi;
  khung.append(ghiChuDoiChieu);

  const danhSach = document.createElement('div');
  danhSach.className = 'danh-sach-don-numi';
  khung.append(danhSach);

  phanTu.noiDungDonNumi.append(khung);
  veDanhSachDonNumi();
  capNhatSoCanXem();
}

function veDanhSachDonNumi() {
  const khung = document.querySelector('.danh-sach-don-numi');
  if (!khung) return;

  const boLoc = trangThai.boLocDonNumi;
  const dsLoc = (trangThai.duLieu.don_numi?.danh_sach || []).filter((d) =>
    boLoc === 'tat_ca' ? true : boLoc === 'can_xem' ? laDonCanXem(d) : d.nhom === boLoc
  );

  if (dsLoc.length === 0) {
    const trong = document.createElement('div');
    trong.className = 'hop-thu-trong';
    trong.textContent = 'Không có đơn nào trong mục này.';
    khung.replaceChildren(trong);
    return;
  }
  khung.replaceChildren(...gomDonTheoNgay(dsLoc).map(taoKhoiNgayDon));
  capNhatCanXemTheoNgay();
}

// Ngày tính theo lúc mở đơn (giống Numi), đơn chưa mở tính theo lúc tạo. Ngày mới nhất lên đầu.
function gomDonTheoNgay(dsDon) {
  const nhom = new Map();
  for (const don of dsDon) {
    const moc = don.mo_luc || don.tao_luc;
    const { ngayKey } = layNgayVaMocGopY({ created_at: moc ? new Date(moc).toISOString() : '' });
    if (!nhom.has(ngayKey)) nhom.set(ngayKey, []);
    nhom.get(ngayKey).push(don);
  }
  return [...nhom.entries()]
    .sort((a, b) => {
      if (a[0] === 'khac') return 1;
      if (b[0] === 'khac') return -1;
      return b[0].localeCompare(a[0]);
    })
    .map(([ngayKey, danhSach]) => ({ ngayKey, danhSach }));
}

// Mặc định mở ngày mới nhất; lọc Cần xem thì mở hết
function taoKhoiNgayDon({ ngayKey, danhSach }, viTri) {
  const laHomNay = ngayKey === trangThai.duLieu.hom_nay;

  const khoiNgay = document.createElement('details');
  khoiNgay.className = 'gom-ngay-gop-y';
  khoiNgay.open =
    trangThai.boLocDonNumi === 'can_xem' ||
    (trangThai.ngayDonMo.get(ngayKey) ?? viTri === 0);
  khoiNgay.addEventListener('toggle', () => {
    // Lọc Cần xem tự mở hết nên không ghi nhớ
    if (trangThai.boLocDonNumi !== 'can_xem') trangThai.ngayDonMo.set(ngayKey, khoiNgay.open);
  });

  const tieuDe = document.createElement('summary');
  tieuDe.className = 'tieu-de-ngay-gop-y';

  const nhanNgay = document.createElement('span');
  nhanNgay.className = 'nhan-ngay-gop-y';
  nhanNgay.textContent =
    ngayKey === 'khac'
      ? 'Ngày khác'
      : `${laHomNay ? 'Hôm nay, ' : 'Ngày '}${dinhDangNgayDayDu(ngayKey)}`;

  const thongKe = document.createElement('span');
  thongKe.className = 'thong-ke-ngay-gop-y';

  const nhanCanXem = document.createElement('span');
  nhanCanXem.className = 'nhan-cho-xem-ngay';
  nhanCanXem.dataset.donCanXem = danhSach.map((d) => d.id).join(',');

  const doanhThu = danhSach.reduce((tong, d) => tong + (d.da_mo ? d.gia : 0), 0);
  const tongNgay = document.createElement('span');
  tongNgay.className = 'tong-gop-y-ngay';
  tongNgay.textContent = `${dinhDangSo.format(danhSach.length)} đơn · ${dinhDangTien(doanhThu)}`;

  thongKe.append(nhanCanXem, tongNgay);
  tieuDe.append(nhanNgay, thongKe);

  const noiDungNgay = document.createElement('div');
  noiDungNgay.append(...danhSach.map(taoDongDonNumi));

  khoiNgay.append(tieuDe, noiDungNgay);
  return khoiNgay;
}

function veBoLocGopY() {
  phanTu.boLocGopY.textContent = '';

  const danhSachNut = [
    { ma: 'tat_ca', nhan: 'Tất cả', mau: null },
    ...trangThai.duLieu.du_an.map((d) => ({ ma: d.id, nhan: d.ten, mau: d.mau })),
    { ma: 'cho_xem', nhan: 'Chờ xem', mau: null },
  ];

  for (const muc of danhSachNut) {
    const nut = document.createElement('button');
    nut.type = 'button';
    nut.role = 'tab';
    nut.setAttribute('aria-selected', String(trangThai.boLoc === muc.ma));
    nut.className = `nut-loc${trangThai.boLoc === muc.ma ? ' dang-chon' : ''}`;

    if (muc.mau) {
      const cham = document.createElement('span');
      cham.className = 'cham-nho';
      cham.style.backgroundColor = muc.mau;
      cham.setAttribute('aria-hidden', 'true');
      nut.append(cham);
    }

    nut.append(document.createTextNode(muc.nhan));
    nut.addEventListener('click', () => {
      trangThai.boLoc = muc.ma;
      veBoLocGopY();
      veDanhSachGopY();
    });

    phanTu.boLocGopY.append(nut);
  }
}

function layGopYDaLoc() {
  const tatCa = layTatCaGopY();
  if (trangThai.boLoc === 'tat_ca') return tatCa;
  if (trangThai.boLoc === 'cho_xem') {
    return tatCa.filter((item) => item.trang_thai !== 'xong');
  }
  return tatCa.filter((item) => item.project_id === trangThai.boLoc);
}

function dinhDangNgayDayDu(chuoiNgay) {
  if (!chuoiNgay || chuoiNgay === 'khac') return 'Ngày khác';
  const phan = String(chuoiNgay).split('-');
  if (phan.length !== 3) return chuoiNgay;
  return `${phan[2]}/${phan[1]}/${phan[0]}`;
}

function layNgayVaMocGopY(gopY) {
  if (gopY.nguon_du_lieu === 'numi') {
    const chuoi = String(gopY.thoi_gian_hien_thi || '').trim();
    const khopNgay = chuoi.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (khopNgay) {
      const dd = khopNgay[1].padStart(2, '0');
      const mm = khopNgay[2].padStart(2, '0');
      const namSo = Number.parseInt(khopNgay[3], 10);
      const yyyy = khopNgay[3].length === 2 ? String(2000 + namSo) : String(namSo);
      const ngayKey = `${yyyy}-${mm}-${dd}`;
      const khopGio = chuoi.match(/(\d{1,2}):(\d{2})/);
      const hh = khopGio ? khopGio[1].padStart(2, '0') : '00';
      const mi = khopGio ? khopGio[2] : '00';
      const mocMs = Date.parse(`${ngayKey}T${hh}:${mi}:00+07:00`);
      return { ngayKey, mocMs: Number.isFinite(mocMs) ? mocMs : 0 };
    }
    return { ngayKey: 'khac', mocMs: 0 };
  }

  if (gopY.created_at) {
    const iso = gopY.created_at.includes('T')
      ? gopY.created_at
      : `${gopY.created_at.replace(' ', 'T')}Z`;
    const ngay = new Date(iso);
    if (!Number.isNaN(ngay.getTime())) {
      const cacPhan = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(ngay);
      const nam = cacPhan.find((p) => p.type === 'year')?.value;
      const thang = cacPhan.find((p) => p.type === 'month')?.value;
      const ngaySo = cacPhan.find((p) => p.type === 'day')?.value;
      if (nam && thang && ngaySo) {
        return { ngayKey: `${nam}-${thang}-${ngaySo}`, mocMs: ngay.getTime() };
      }
    }
  }

  return { ngayKey: 'khac', mocMs: 0 };
}

function gomGopYTheoNgay(dsHienThi) {
  const nhomTheoNgay = new Map();

  for (const gopY of dsHienThi) {
    const { ngayKey, mocMs } = layNgayVaMocGopY(gopY);
    if (!nhomTheoNgay.has(ngayKey)) {
      nhomTheoNgay.set(ngayKey, []);
    }
    nhomTheoNgay.get(ngayKey).push({ gopY, mocMs });
  }

  return [...nhomTheoNgay.entries()]
    .sort((a, b) => {
      if (a[0] === 'khac') return 1;
      if (b[0] === 'khac') return -1;
      return b[0].localeCompare(a[0]);
    })
    .map(([ngayKey, danhSachKemMoc]) => {
      danhSachKemMoc.sort((a, b) => b.mocMs - a.mocMs);
      const danhSach = danhSachKemMoc.map((item) => item.gopY);
      const choXem = danhSach.filter((item) => item.trang_thai !== 'xong').length;
      return { ngayKey, danhSach, choXem };
    });
}

function taoTheGopY(gopY, banDoDuAn) {
  const laGopYNumi = gopY.nguon_du_lieu === 'numi';
  const duAn = banDoDuAn.get(gopY.project_id) || {
    ten: gopY.project_id,
    mau: '#73726c',
  };

  const dong = document.createElement('article');
  dong.className = `dong-gop-y${gopY.trang_thai === 'xong' ? ' da-xong' : ''}`;
  dong.style.setProperty('--mau-du-an', duAn.mau);

  // Hàng đầu: nhãn dự án + thời gian (+ nguồn khách nếu từ hộp thư Numi)
  const dauDong = document.createElement('div');
  dauDong.className = 'dau-dong-gop-y';

  const trai = document.createElement('div');
  trai.className = 'thong-tin-trai';

  const nhanDuAn = document.createElement('span');
  nhanDuAn.className = 'nhan-du-an';
  const cham = document.createElement('span');
  cham.className = 'cham-nho';
  cham.style.backgroundColor = duAn.mau;
  cham.setAttribute('aria-hidden', 'true');
  nhanDuAn.append(cham, document.createTextNode(duAn.ten));

  const thoiGian = document.createElement('time');
  thoiGian.className = 'thoi-gian-gop-y';
  if (laGopYNumi) {
    thoiGian.textContent = gopY.thoi_gian_hien_thi || '';
  } else {
    thoiGian.dateTime = gopY.created_at;
    thoiGian.textContent = dinhDangThoiGianGopY(gopY.created_at);
  }

  trai.append(nhanDuAn, thoiGian);
  if (laGopYNumi && gopY.nguon_khach) {
    const nguonEl = document.createElement('span');
    nguonEl.className = 'nguon-khach';
    nguonEl.textContent = `· ${gopY.nguon_khach}`;
    trai.append(nguonEl);
  }
  dauDong.append(trai);

  // Nội dung góp ý (căn đều text-align: justify)
  const noiDung = document.createElement('p');
  noiDung.className = 'noi-dung-gop-y';
  noiDung.textContent = gopY.noi_dung;

  // Chân dòng: liên hệ (nếu có) + nút thao tác trạng thái
  const chanDong = document.createElement('div');
  chanDong.className = 'chan-dong-gop-y';

  if (gopY.lien_he && gopY.lien_he.trim()) {
    const lienHe = document.createElement('span');
    lienHe.className = 'lien-he-gop-y';
    lienHe.textContent = `Liên hệ: ${gopY.lien_he}`;
    chanDong.append(lienHe);
  }

  if (laGopYNumi) {
    const nhomHanhDong = document.createElement('div');
    nhomHanhDong.className = 'nhom-hanh-dong-gop-y';

    const nutFix = document.createElement('button');
    nutFix.type = 'button';
    nutFix.className = `nut-nho${gopY.da_fix ? '' : ' nut-mo-don'}`;
    nutFix.textContent = gopY.da_fix ? 'Mở lại' : 'Đã fix';
    nutFix.addEventListener('click', () =>
      thucHienThaoTacNumiUI(
        gopY.da_fix ? 'bo-fix' : 'fix',
        gopY.id,
        nhomHanhDong,
        gopY.da_fix ? 'Đã mở lại góp ý trên Numi.' : 'Đã đánh dấu xong trên Numi.'
      )
    );

    const nutXoa = document.createElement('button');
    nutXoa.type = 'button';
    nutXoa.className = 'nut-nho nut-xoa-nho';
    nutXoa.textContent = 'Xóa';
    nutXoa.addEventListener('click', () => {
      if (!window.confirm('Xóa góp ý này khỏi Numi?')) return;
      thucHienThaoTacNumiUI('xoa', gopY.id, nhomHanhDong, 'Đã xóa góp ý trên Numi.');
    });

    nhomHanhDong.append(nutFix, nutXoa);
    chanDong.append(nhomHanhDong);
  } else {
    const nhomTrangThai = document.createElement('div');
    nhomTrangThai.className = 'nhom-trang-thai';
    nhomTrangThai.setAttribute('role', 'group');
    nhomTrangThai.setAttribute('aria-label', 'Trạng thái góp ý');

    for (const tt of NHAN_TRANG_THAI) {
      const nut = document.createElement('button');
      nut.type = 'button';
      nut.className = `nut-trang-thai${gopY.trang_thai === tt.ma ? ' dang-bat' : ''}`;
      nut.textContent = tt.nhan;
      nut.setAttribute('aria-pressed', String(gopY.trang_thai === tt.ma));

      nut.addEventListener('click', () => doiTrangThaiGopY(gopY, tt.ma, nhomTrangThai));
      nhomTrangThai.append(nut);
    }

    chanDong.append(nhomTrangThai);
  }

  dong.append(dauDong, noiDung, chanDong);
  return dong;
}

/* Ở bộ lọc SignVN: cho biết Hộp thư SignVN có gì, để số 0 trên hub không bị hiểu là mất thư */
function taoGhiChuHopThuSignVN() {
  const hopThu = trangThai.duLieu.hop_thu_signvn;
  const ghiChu = document.createElement('p');
  ghiChu.className = 'ghi-chu-hop-thu';
  let chu = 'Hub chưa đọc được Hộp thư SignVN. ';
  if (hopThu && hopThu.tong === 0) chu = 'Hộp thư SignVN đang trống. ';
  else if (hopThu) {
    const mayThu = hopThu.may_thu
      ? `, trong đó ${dinhDangSo.format(hopThu.may_thu)} thư gửi từ máy thử (không đưa về hub)`
      : '';
    chu = `Hộp thư SignVN có ${dinhDangSo.format(hopThu.tong)} thư${mayThu}. `;
  }
  ghiChu.append(chu, taoLinkViec('https://signvn.goodyman86-a14.workers.dev/api/hop-thu', 'Mở hộp thư ↗', ''));
  return ghiChu;
}

function veDanhSachGopY() {
  phanTu.danhSachGopY.textContent = '';
  if (trangThai.boLoc === 'signvn') phanTu.danhSachGopY.append(taoGhiChuHopThuSignVN());

  const banDoDuAn = new Map(trangThai.duLieu.du_an.map((d) => [d.id, d]));
  const dsHienThi = layGopYDaLoc();

  if (dsHienThi.length === 0) {
    const trong = document.createElement('div');
    trong.className = 'hop-thu-trong';
    trong.textContent = 'Chưa có góp ý nào trong mục này.';
    phanTu.danhSachGopY.append(trong);
    return;
  }

  const homNay = trangThai.duLieu.hom_nay || '';
  const cacNhomNgay = gomGopYTheoNgay(dsHienThi);

  for (const nhom of cacNhomNgay) {
    const laHomNay = Boolean(homNay) && nhom.ngayKey === homNay;
    const macDinhMo = laHomNay || trangThai.boLoc === 'cho_xem';
    const dangMo = trangThai.ngayGopYMo.has(nhom.ngayKey)
      ? trangThai.ngayGopYMo.get(nhom.ngayKey)
      : macDinhMo;

    const khoiNgay = document.createElement('details');
    khoiNgay.className = `gom-ngay-gop-y${laHomNay ? ' la-hom-nay' : ''}`;
    khoiNgay.open = dangMo;
    khoiNgay.addEventListener('toggle', () => {
      trangThai.ngayGopYMo.set(nhom.ngayKey, khoiNgay.open);
    });

    const tieuDe = document.createElement('summary');
    tieuDe.className = 'tieu-de-ngay-gop-y';

    const nhanNgay = document.createElement('span');
    nhanNgay.className = 'nhan-ngay-gop-y';
    nhanNgay.textContent = laHomNay
      ? `Hôm nay, ${dinhDangNgayDayDu(nhom.ngayKey)}`
      : nhom.ngayKey === 'khac'
        ? 'Ngày khác'
        : `Ngày ${dinhDangNgayDayDu(nhom.ngayKey)}`;

    const thongKe = document.createElement('span');
    thongKe.className = 'thong-ke-ngay-gop-y';

    if (nhom.choXem > 0) {
      const nhanCho = document.createElement('span');
      nhanCho.className = 'nhan-cho-xem-ngay';
      nhanCho.textContent = `${nhom.choXem} chờ xem`;
      thongKe.append(nhanCho);
    }

    const tongNgay = document.createElement('span');
    tongNgay.className = 'tong-gop-y-ngay';
    tongNgay.textContent = `${nhom.danhSach.length} góp ý`;
    thongKe.append(tongNgay);

    tieuDe.append(nhanNgay, thongKe);

    const noiDungNgay = document.createElement('div');
    noiDungNgay.className = 'noi-dung-ngay-gop-y';
    for (const gopY of nhom.danhSach) {
      noiDungNgay.append(taoTheGopY(gopY, banDoDuAn));
    }

    khoiNgay.append(tieuDe, noiDungNgay);
    phanTu.danhSachGopY.append(khoiNgay);
  }
}

async function thucHienTraDonNumi(tuKhoaMoi) {
  const tim = String(tuKhoaMoi || '').trim();
  trangThai.tuKhoaTraDon = tim;

  if (!tim) {
    trangThai.ketQuaTraDon = null;
    veKhuDonNumi();
    return;
  }

  trangThai.dangTraDon = true;
  veKhuDonNumi();

  try {
    const { ok, status, duLieu } = await goiApi(
      `/api/numi/tra-don?tim=${encodeURIComponent(tim)}`
    );

    if (status === 401) {
      hienManKhoa('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
      return;
    }

    if (!ok || !duLieu.ok) {
      trangThai.ketQuaTraDon = {
        tim,
        danh_sach: [],
        loi: duLieu.error || 'Không tra được đơn trên Numi.',
      };
      return;
    }

    trangThai.ketQuaTraDon = {
      tim: duLieu.tim || tim,
      danh_sach: duLieu.danh_sach || [],
      loi: '',
    };
  } catch {
    trangThai.ketQuaTraDon = {
      tim,
      danh_sach: [],
      loi: 'Lỗi kết nối khi tra đơn trên Numi.',
    };
  } finally {
    trangThai.dangTraDon = false;
    veKhuDonNumi();
    if (trangThai.ketQuaTraDon?.danh_sach.length) taiDoiChieuNumi();
  }
}

async function thucHienThaoTacNumiUI(hanhDong, id, vungNut, thongBaoThanhCong) {
  const cacNut = vungNut.querySelectorAll('button');
  cacNut.forEach((n) => {
    n.disabled = true;
  });

  trangThai.soThaoTac += 1;
  try {
    const { ok, status, duLieu } = await goiApi('/api/numi/thao-tac', {
      method: 'POST',
      body: { hanh_dong: hanhDong, id },
    });

    if (status === 401) {
      hienManKhoa('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
      return;
    }

    if (!ok || !duLieu.ok) {
      hienThongBao(duLieu.error || 'Thao tác trên Numi chưa thành công.');
      return;
    }

    trangThai.duLieu.don_numi = duLieu.don_numi;
    trangThai.duLieu.gop_y_numi = duLieu.gop_y_numi;
    if (duLieu.thong_ke_numi) {
      trangThai.duLieu.thong_ke_numi = duLieu.thong_ke_numi;
    }
    veToanBoGiaoDien();
    if (trangThai.tuKhoaTraDon && trangThai.ketQuaTraDon) {
      thucHienTraDonNumi(trangThai.tuKhoaTraDon);
    } else {
      taiDoiChieuNumi();
    }
    hienThongBao(thongBaoThanhCong);
  } catch {
    hienThongBao('Lỗi kết nối khi đồng bộ thao tác sang Numi.');
  } finally {
    trangThai.soThaoTac += 1;
    cacNut.forEach((n) => {
      n.disabled = false;
    });
  }
}

async function doiTrangThaiGopY(gopY, trangThaiMoi, nhomNut) {
  if (gopY.trang_thai === trangThaiMoi) return;

  const trangThaiCu = gopY.trang_thai;
  const cacNut = nhomNut.querySelectorAll('button');
  cacNut.forEach((n) => {
    n.disabled = true;
  });

  trangThai.soThaoTac += 1;
  try {
    const { ok, status, duLieu } = await goiApi(`/api/gop-y/${gopY.id}`, {
      method: 'PATCH',
      body: { trang_thai: trangThaiMoi },
    });

    if (status === 401) {
      hienManKhoa('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
      return;
    }

    if (!ok || !duLieu.ok) {
      hienThongBao(duLieu.error || 'Không đổi được trạng thái.');
      return;
    }

    gopY.trang_thai = trangThaiMoi;
    tinhLaiChiSoGopY();
    veToanBoGiaoDien();

    const nhanMoi = NHAN_TRANG_THAI.find((t) => t.ma === trangThaiMoi)?.nhan || trangThaiMoi;
    hienThongBao(`Đã chuyển sang "${nhanMoi}".`);
  } catch {
    gopY.trang_thai = trangThaiCu;
    hienThongBao('Lỗi kết nối khi cập nhật trạng thái.');
  } finally {
    trangThai.soThaoTac += 1;
    cacNut.forEach((n) => {
      n.disabled = false;
    });
  }
}

/* --- Sự kiện giao diện --- */
phanTu.nutDoiNen.addEventListener('click', doiCheDoMau);

phanTu.nutLamMoi.addEventListener('click', () => {
  taiDuLieu({ epLamMoi: true });
});

phanTu.nutHienMatKhau.addEventListener('click', () => {
  const dangAn = phanTu.oMatKhau.type === 'password';
  phanTu.oMatKhau.type = dangAn ? 'text' : 'password';
  phanTu.nutHienMatKhau.textContent = dangAn ? 'Ẩn' : 'Hiện';
  phanTu.nutHienMatKhau.setAttribute('aria-pressed', String(dangAn));
  phanTu.nutHienMatKhau.setAttribute('aria-label', dangAn ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
  phanTu.oMatKhau.focus();
});

phanTu.nutKhoa.addEventListener('click', async () => {
  phanTu.nutKhoa.disabled = true;
  try {
    await goiApi('/api/dang-xuat', { method: 'POST' });
  } catch {
    // Vẫn chuyển về màn đăng nhập ngay cả khi rớt mạng
  } finally {
    phanTu.nutKhoa.disabled = false;
    huyLuotTai();
    trangThai.duLieu = null;
    trangThai.hienDoanhThu = false;
    phanTu.oMatKhau.value = '';
    hienManKhoa('');
    hienThongBao('Đã đăng xuất.');
  }
});

phanTu.formDangNhap.addEventListener('submit', async (suKien) => {
  suKien.preventDefault();
  const taiKhoan = phanTu.oTaiKhoan.value.trim();
  const matKhau = phanTu.oMatKhau.value;
  const ghiNho = Boolean(phanTu.oGhiNho.checked);

  if (!taiKhoan) {
    phanTu.loiDangNhap.textContent = 'Vui lòng nhập tài khoản.';
    phanTu.oTaiKhoan.focus();
    return;
  }
  if (!matKhau) {
    phanTu.loiDangNhap.textContent = 'Vui lòng nhập mật khẩu.';
    phanTu.oMatKhau.focus();
    return;
  }

  phanTu.loiDangNhap.textContent = '';
  phanTu.nutMoKhoa.disabled = true;
  phanTu.nutMoKhoa.textContent = 'Đang vào...';

  try {
    const { ok, duLieu } = await goiApi('/api/dang-nhap', {
      method: 'POST',
      body: {
        tai_khoan: taiKhoan,
        mat_khau: matKhau,
        ghi_nho: ghiNho,
      },
    });

    if (!ok || !duLieu.ok) {
      phanTu.loiDangNhap.textContent = duLieu.error || 'Tài khoản hoặc mật khẩu chưa đúng.';
      phanTu.oMatKhau.select();
      return;
    }

    phanTu.oMatKhau.value = '';
    await taiDuLieu();
  } catch {
    phanTu.loiDangNhap.textContent = 'Không kết nối được tới máy chủ.';
  } finally {
    phanTu.nutMoKhoa.disabled = false;
    phanTu.nutMoKhoa.textContent = 'Đăng nhập';
  }
});

/* --- Khởi chạy: tự kiểm tra phiên đăng nhập qua HttpOnly cookie --- */
taiDuLieu({ imLangKhiChuaDangNhap: true });
/* =========================================================
   NÂNG CẤP WORKSPACE TAB, ĐIỀU HƯỚNG ↗ & BOTTOM NAV MOBILE
   ========================================================= */

let tabWorkspaceHienTai = 'tong_quan';

function layKhuNumiChinh() {
  return (
    phanTu.noiDungDonNumi?.closest('.khu-vuc') ||
    phanTu.noiDungThongKeNumi?.closest('.khu-vuc') ||
    phanTu.noiDungDonNumi
  );
}

// Bộ lọc góp ý mặc định của từng tab
function boLocTheoTab(maTab) {
  return maTab === 'tong_quan' ? 'tat_ca' : maTab;
}

/* Đặt khối chi tiết vào cột phải ở tab dự án, trả về chỗ cũ ở Tổng quan.
   Chỉ dời khi sai chỗ để không mất vị trí cuộn và ô đang nhập. */
function xepKhoiChiTiet(maTab) {
  const { cotPhai, khuGopY, noiDungChinh, noiDungThongKeNumi, noiDungChiaSeNumi } = phanTu;
  const coBangNumi = maTab === 'numi' && noiDungThongKeNumi.childElementCount > 0;
  const khoiPhai = maTab === 'tong_quan' || maTab === 'engforkid' ? null : coBangNumi ? noiDungThongKeNumi : khuGopY;

  if (khoiPhai !== noiDungThongKeNumi && noiDungThongKeNumi.parentNode === cotPhai) {
    noiDungChiaSeNumi.before(noiDungThongKeNumi);
  }
  if (khoiPhai !== khuGopY && khuGopY.parentNode === cotPhai) {
    noiDungChinh.append(khuGopY);
  }
  // Khối Lan tỏa nằm sẵn trong cột phải: bảng Numi đứng trên, hộp thư góp ý đứng dưới
  if (khoiPhai && khoiPhai.parentNode !== cotPhai) {
    if (khoiPhai === noiDungThongKeNumi) cotPhai.prepend(khoiPhai);
    else cotPhai.append(khoiPhai);
  }
}

/* Dựng lại bố cục của tab đang xem, gọi sau mỗi lần vẽ lại dữ liệu */
function capNhatBoCucTheoTab() {
  const maTab = tabWorkspaceHienTai;

  // Khối chi tiết Numi chỉ hiện ở tab Numi; ở Tổng quan số chính đã có trên thẻ Numi
  layKhuNumiChinh()?.classList.toggle('an-theo-tab', maTab !== 'numi');
  phanTu.khungDuAn.classList.toggle('mot-du-an', maTab !== 'tong_quan');

  const dsDuAn = trangThai.duLieu?.du_an || [];
  phanTu.luoiDuAn.querySelectorAll('.the-du-an').forEach((the, idx) => {
    const ma = dsDuAn[idx]?.id ?? the.dataset.duAn;
    the.classList.toggle('an-theo-tab', maTab !== 'tong_quan' && ma !== maTab);
  });

  // Tab EngForKid có bố cục riêng, không dùng thẻ bên trái và hộp thư góp ý
  const laEng = maTab === 'engforkid';
  phanTu.khungDuAn.classList.toggle('an', laEng);
  phanTu.khuGopY.classList.toggle('an-theo-tab', laEng);
  veKhoiEngForKid(maTab);

  veKhoiViecLumen(maTab);
  veKhoiLanToa(maTab);
  veKhoiNguonKhach(maTab);
  xepKhoiChiTiet(maTab);
  capNhatChamTrang();
}

/* Chuyển tab. Bộ lọc góp ý theo tab mới, trừ khi boLoc chỉ định khác */
function apDungTabWorkspace(maTab, cuonDenMuc = null, boLoc = boLocTheoTab(maTab)) {
  tabWorkspaceHienTai = maTab;

  // Cập nhật trạng thái nút trên thanh Workspace
  document.querySelectorAll('.nut-workspace').forEach((nut) => {
    const chon = nut.dataset.tab === maTab;
    nut.classList.toggle('dang-chon', chon);
    nut.setAttribute('aria-selected', String(chon));
  });

  // Cập nhật thanh đáy Mobile
  document.querySelectorAll('.nut-day-mobile').forEach((nut) => {
    const khop =
      cuonDenMuc === 'gop_y'
        ? nut.dataset.nav === 'gop_y'
        : (maTab === 'tong_quan' && nut.dataset.nav === 'tong_quan') ||
          (maTab === 'numi' && nut.dataset.nav === 'don_ncf');
    nut.classList.toggle('dang-chon', khop);
  });

  if (trangThai.duLieu) {
    trangThai.boLoc = boLoc;
    veBoLocGopY();
    veDanhSachGopY();
  }
  capNhatBoCucTheoTab();
  taiDoiChieuNumi();

  // Cuộn mượt tới đúng mục nếu có yêu cầu
  if (cuonDenMuc === 'du_an') {
    phanTu.luoiDuAn.closest('.khu-vuc')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (cuonDenMuc === 'don_ncf') {
    phanTu.noiDungDonNumi?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (cuonDenMuc === 'gop_y') {
    phanTu.khuGopY?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function khoiTaoThanhWorkspace() {
  const thanh = phanTu.thanhWorkspace;
  if (!trangThai.duLieu || !thanh || thanh.childElementCount > 0) return;

  const cacTab = [
    { ma: 'tong_quan', ten: 'Tổng quan', mau: null },
    ...(trangThai.duLieu.du_an || []).map((d) => ({
      ma: d.id,
      ten: d.ten,
      mau: d.mau,
    })),
  ];
  const efk = trangThai.duLieu.engforkid;
  if (efk) cacTab.push({ ma: 'engforkid', ten: efk.ten_day_du, mau: MAU_ENGFORKID });

  for (const t of cacTab) {
    const nut = document.createElement('button');
    nut.type = 'button';
    nut.role = 'tab';
    nut.dataset.tab = t.ma;
    nut.className = `nut-workspace${t.ma === tabWorkspaceHienTai ? ' dang-chon' : ''}`;
    nut.title = t.ten;
    nut.setAttribute('aria-label', t.ten);
    nut.setAttribute('aria-selected', String(t.ma === tabWorkspaceHienTai));
    if (t.mau) nut.style.setProperty('--mau-du-an', t.mau);
    // Dự án chưa có logo thì dùng chữ đầu
    if (LOGO_DU_AN.has(t.ma)) {
      const logo = taoPhanTu('img', 'logo-tab');
      logo.src = `/logo-du-an/${t.ma}.png`;
      logo.alt = '';
      logo.width = 26;
      logo.height = 26;
      nut.append(logo);
    } else if (t.ma === 'tong_quan') nut.innerHTML = taoSvg(ICON_NHA); // chuỗi SVG cố định
    else nut.textContent = t.ten.slice(0, 2);
    if (t.mau) {
      const cham = document.createElement('span');
      cham.className = 'cham-nho';
      cham.setAttribute('aria-hidden', 'true');
      nut.append(cham);
    }
    nut.addEventListener('click', () => apDungTabWorkspace(t.ma));
    thanh.append(nut);
  }
}

function ganDieuHuongBonTheTongQuan() {
  const cauHinh = [
    {
      el: phanTu.soHomNay?.closest('.o-so'),
      hanhDong: () => apDungTabWorkspace('tong_quan', 'du_an'),
    },
    {
      el: phanTu.soBayNgay?.closest('.o-so'),
      hanhDong: () => apDungTabWorkspace('tong_quan', 'du_an'),
    },
    {
      el: phanTu.soChoXem?.closest('.o-so'),
      hanhDong: () => apDungTabWorkspace('tong_quan', 'gop_y', 'cho_xem'),
    },
    {
      el: phanTu.soDuAn?.closest('.o-so'),
      hanhDong: () => apDungTabWorkspace('tong_quan', 'du_an'),
    },
  ];

  for (const item of cauHinh) {
    if (!item.el || item.el.dataset.daGanLink) continue;
    item.el.dataset.daGanLink = '1';
    item.el.setAttribute('role', 'button');
    item.el.setAttribute('tabindex', '0');
    item.el.addEventListener('click', item.hanhDong);
    item.el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        item.hanhDong();
      }
    });
  }
}

function khoiTaoThanhDayMobile() {
  if (document.getElementById('thanh-day-mobile')) return;

  const nav = document.createElement('nav');
  nav.id = 'thanh-day-mobile';
  nav.className = 'thanh-day-mobile';
  nav.setAttribute('aria-label', 'Điều hướng nhanh trên điện thoại');

  const muc = [
    {
      id: 'tong_quan',
      bieuTuong: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-7h6v7"/>',
      nhan: 'Tổng quan',
      click: () => {
        apDungTabWorkspace('tong_quan');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
    {
      id: 'don_ncf',
      bieuTuong: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
      nhan: 'Đơn NCF',
      click: () => apDungTabWorkspace('numi', 'don_ncf'),
    },
    {
      id: 'tra_don',
      bieuTuong: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/>',
      nhan: 'Tra đơn',
      click: () => {
        apDungTabWorkspace('numi', 'don_ncf');
        setTimeout(() => {
          const oTra = document.querySelector('.o-tra-don');
          if (oTra) {
            oTra.scrollIntoView({ behavior: 'smooth', block: 'center' });
            oTra.focus();
          }
        }, 120);
      },
    },
    {
      id: 'gop_y',
      bieuTuong: '<path d="M21 15a1 1 0 0 1-1 1H8l-5 5V5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1z"/>',
      nhan: 'Góp ý',
      // Luôn mở danh sách gộp của mọi dự án, không giữ bộ lọc của tab đang xem
      click: () => apDungTabWorkspace('tong_quan', 'gop_y'),
    },
  ];

  for (const m of muc) {
    const nut = document.createElement('button');
    nut.type = 'button';
    nut.dataset.nav = m.id;
    nut.className = `nut-day-mobile${m.id === 'tong_quan' ? ' dang-chon' : ''}`;

    const icon = document.createElement('span');
    icon.className = 'bieu-tuong-day';
    icon.setAttribute('aria-hidden', 'true');
    // Chuỗi SVG cố định ở trên, không chứa dữ liệu người dùng
    icon.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${m.bieuTuong}</svg>`;

    const nhan = document.createElement('span');
    nhan.textContent = m.nhan;

    nut.append(icon, nhan);

    if (m.id === 'gop_y') {
      const badge = document.createElement('span');
      badge.id = 'cham-dem-gop-y-mobile';
      badge.className = 'cham-dem-mobile an';
      badge.textContent = '0';
      nut.append(badge);
    }

    nut.addEventListener('click', m.click);
    nav.append(nut);
  }

  document.body.append(nav);
}

function capNhatNhanMauFilterVaNgay() {
  if (!trangThai.duLieu) return;
  const dsDuAn = trangThai.duLieu.du_an || [];
  const banDoTheoTen = new Map(dsDuAn.map((d) => [d.ten, d]));

  // 1. Gắn thuộc tính màu cho các nút lọc Hộp thư góp ý
  phanTu.boLocGopY?.querySelectorAll('.nut-loc').forEach((nut) => {
    const ten = nut.textContent.trim();
    const duAn = banDoTheoTen.get(ten);
    if (duAn) {
      nut.dataset.mau = duAn.mau;
      nut.style.setProperty('--mau-loc', duAn.mau);
    }
  });

  // 2. Gắn nhãn đếm màu từng dự án lên mỗi dòng tiêu đề ngày trong Hộp thư góp ý
  const cacNhomNgay = gomGopYTheoNgay(layGopYDaLoc());
  const banDoDuAn = new Map(dsDuAn.map((d) => [d.id, d]));

  phanTu.danhSachGopY?.querySelectorAll('.gom-ngay-gop-y').forEach((el, idx) => {
    const nhom = cacNhomNgay[idx];
    const thongKeEl = el.querySelector('.thong-ke-ngay-gop-y');
    if (!nhom || !thongKeEl) return;

    thongKeEl.querySelectorAll('.nhan-dem-du-an-ngay').forEach((cu) => cu.remove());

    const demTheoDuAn = new Map();
    for (const item of nhom.danhSach) {
      demTheoDuAn.set(item.project_id, (demTheoDuAn.get(item.project_id) || 0) + 1);
    }

    const diemChen = thongKeEl.firstChild;
    for (const [projectId, soLuong] of demTheoDuAn.entries()) {
      const duAn = banDoDuAn.get(projectId);
      if (!duAn) continue;
      const badge = document.createElement('span');
      badge.className = 'nhan-dem-du-an-ngay';
      badge.style.setProperty('--mau-du-an', duAn.mau);

      const cham = document.createElement('span');
      cham.className = 'cham-nho';
      cham.style.backgroundColor = duAn.mau;
      cham.setAttribute('aria-hidden', 'true');

      badge.append(cham, document.createTextNode(`${duAn.ten} (${soLuong})`));
      thongKeEl.insertBefore(badge, diemChen);
    }
  });

  // 3. Cập nhật chấm đếm số góp ý chờ xem trên thanh đáy Mobile
  const badgeMobile = document.getElementById('cham-dem-gop-y-mobile');
  if (badgeMobile) {
    const choXem = trangThai.duLieu.tong_quan?.gop_y_cho_xem || 0;
    badgeMobile.textContent = String(choXem);
    badgeMobile.classList.toggle('an', choXem <= 0);
  }
}

// Bọc lại veToanBoGiaoDien & veDanhSachGopY để tự đồng bộ mỗi lần render
const _veToanBoGoc = veToanBoGiaoDien;
veToanBoGiaoDien = function veToanBoNangCap() {
  _veToanBoGoc();
  khoiTaoThanhWorkspace();
  ganDieuHuongBonTheTongQuan();
  khoiTaoThanhDayMobile();
  khoiTaoNutVeTop();
  capNhatNhanMauFilterVaNgay();
  capNhatBoCucTheoTab();
};

const _veDanhSachGopYGoc = veDanhSachGopY;
veDanhSachGopY = function veDanhSachGopYNangCap() {
  _veDanhSachGopYGoc();
  capNhatNhanMauFilterVaNgay();
};


function khoiTaoNutVeTop() {
  if (document.getElementById('nut-ve-top')) return;
  const nut = document.createElement('button');
  nut.type = 'button';
  nut.id = 'nut-ve-top';
  nut.className = 'nut-ve-top';
  nut.title = 'Lên đầu trang';
  nut.setAttribute('aria-label', 'Lên đầu trang');
  nut.textContent = '↑';
  nut.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  document.body.append(nut);

  const capNhatHien = () => {
    nut.classList.toggle('hien', window.scrollY > 220);
  };
  window.addEventListener('scroll', capNhatHien, { passive: true });
  capNhatHien();
}
