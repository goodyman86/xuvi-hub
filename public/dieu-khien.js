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
  bangXemDuMo: false,
  tuKhoaTraDon: '',
  ketQuaTraDon: null,
  dangTraDon: false,
  dangTai: false,
  henGioThongBao: null,
};

const phanTu = {
  ngayHienTai: document.getElementById('ngay-hien-tai'),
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
  trangThaiTai: document.getElementById('trang-thai-tai'),
  luoiDuAn: document.getElementById('luoi-du-an'),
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
function layCheDoHeThong() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function apDungCheDoMau(cheDo) {
  const theMeta = document.querySelector('meta[name="color-scheme"]');
  if (!theMeta) return;
  theMeta.content = cheDo === 'light' || cheDo === 'dark' ? cheDo : 'light dark';
}

function doiCheDoMau() {
  let daLuu = null;
  try {
    daLuu = localStorage.getItem(KHOA_GIAO_DIEN);
  } catch {
    daLuu = null;
  }

  const heThong = layCheDoHeThong();
  const hienTai = daLuu === 'light' || daLuu === 'dark' ? daLuu : heThong;
  const mucTieu = hienTai === 'dark' ? 'light' : 'dark';

  try {
    if (mucTieu === heThong) {
      localStorage.removeItem(KHOA_GIAO_DIEN);
      apDungCheDoMau(null);
    } else {
      localStorage.setItem(KHOA_GIAO_DIEN, mucTieu);
      apDungCheDoMau(mucTieu);
    }
  } catch {
    apDungCheDoMau(mucTieu);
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
  });

  const duLieu = await phanHoi.json().catch(() => ({}));
  return { status: phanHoi.status, ok: phanHoi.ok, duLieu };
}

function hienManKhoa(thongBaoLoi = '') {
  phanTu.manCho?.classList.add('an');
  phanTu.noiDungChinh.classList.add('an');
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
  phanTu.manCho?.classList.add('an');
  phanTu.manKhoa.classList.add('an');
  phanTu.noiDungChinh.classList.remove('an');
  phanTu.nutLamMoi.classList.remove('an');
  phanTu.nutKhoa.classList.remove('an');
}

async function taiDuLieu(imLangKhiChuaDangNhap = false) {
  if (trangThai.dangTai) return false;
  trangThai.dangTai = true;
  phanTu.nutLamMoi.disabled = true;
  phanTu.trangThaiTai.textContent = 'Đang tải...';

  try {
    const queryLoc = encodeURIComponent(trangThai.locChiaSeNumi || 'tat_ca');
    const { status, ok, duLieu } = await goiApi(`/api/tong-hop?loc_chia_se=${queryLoc}`);
    if (status === 401) {
      hienManKhoa(imLangKhiChuaDangNhap ? '' : duLieu.error || 'Phiên đăng nhập đã hết hạn.');
      return false;
    }

    if (!ok || !duLieu.ok) {
      const loi = duLieu.error || 'Không tải được dữ liệu.';
      if (!trangThai.duLieu) {
        hienManKhoa(loi);
      } else {
        hienThongBao(loi);
      }
      return false;
    }

    trangThai.duLieu = duLieu;
    hienDashboard();
    veToanBoGiaoDien();

    const gioCapNhat = new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
    phanTu.trangThaiTai.textContent = `Cập nhật lúc ${gioCapNhat}`;
    return true;
  } catch {
    const loiMang = 'Không kết nối được tới máy chủ.';
    if (!trangThai.duLieu) {
      hienManKhoa(loiMang);
    } else {
      hienThongBao(loiMang);
    }
    return false;
  } finally {
    trangThai.dangTai = false;
    phanTu.nutLamMoi.disabled = false;
  }
}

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
  { ma: 'tat_ca', nhan: `Tất cả (${(donNumi.danh_sach || []).length})` },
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
  cham.style.backgroundColor = '#7c5cfa';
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
      nhanVip.textContent = item.co_vip ? 'Còn hạn' : 'Hết hạn';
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

function dinhDangTien(soTien) {
  return `${dinhDangSo.format(Number(soTien) || 0)}đ`;
}

function veLuoiDuAn() {
  phanTu.luoiDuAn.textContent = '';
  const donNumi = trangThai.duLieu.don_numi;

  for (const duAn of trangThai.duLieu.du_an) {
    const the = document.createElement('article');
    the.className = 'the-du-an';
    the.style.setProperty('--mau-du-an', duAn.mau);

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

    const nhanMoi = document.createElement('span');
    nhanMoi.className = `nhan-gop-y-moi${duAn.gop_y_moi > 0 ? ' co-moi' : ''}`;
    nhanMoi.textContent =
      duAn.gop_y_moi > 0 ? `${duAn.gop_y_moi} góp ý mới` : '0 góp ý mới';

    dauThe.append(tenWrap, nhanMoi);

    // Chỉ số lượt xem hôm nay / tổng
    const chiSo = document.createElement('div');
    chiSo.className = 'chi-so-du-an';

    const homNayWrap = document.createElement('div');
    homNayWrap.className = 'luot-hom-nay';

    const soHomNay = document.createElement('strong');
    soHomNay.textContent = dinhDangSo.format(duAn.luot_xem_hom_nay || 0);

    const chuHomNay = document.createElement('span');
    chuHomNay.textContent = 'lượt xem hôm nay';
    homNayWrap.append(soHomNay, chuHomNay);

    const tongLuot = document.createElement('span');
    tongLuot.className = 'tong-luot';
    tongLuot.textContent = `Tổng: ${dinhDangSo.format(duAn.tong_luot_xem || 0)} lượt`;

    chiSo.append(homNayWrap, tongLuot);

    // Biểu đồ cột mảnh 7 ngày gần nhất
    const khungBieuDo = document.createElement('div');
    khungBieuDo.className = 'khung-bieu-do';

    const bieuDo = document.createElement('div');
    bieuDo.className = 'bieu-do-7-ngay';
    bieuDo.setAttribute('aria-label', `Lượt xem 7 ngày gần nhất của ${duAn.ten}`);

    const ds7Ngay = duAn.bieu_do_7_ngay || [];
    const caoNhat = Math.max(1, ...ds7Ngay.map((d) => d.so_luot || 0));

    for (const diem of ds7Ngay) {
      const cot = document.createElement('div');
      cot.className = 'cot-ngay';
      cot.title = `${dinhDangNgayNgan(diem.ngay)}: ${dinhDangSo.format(diem.so_luot)} lượt xem`;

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
    const mocGiua = document.createElement('span');
    mocGiua.textContent = '7 ngày gần nhất';
    const mocCuoi = document.createElement('span');
    mocCuoi.textContent = ngayCuoi;
    trucNgay.append(mocDau, mocGiua, mocCuoi);

    khungBieuDo.append(bieuDo, trucNgay);

    // Dòng tóm tắt đơn nhanh riêng cho thẻ Numi
    let dongDon = null;
    if (duAn.id === 'numi' && donNumi && !donNumi.loi && typeof donNumi.da_hoan_thanh === 'number') {
      dongDon = document.createElement('div');
      dongDon.className = 'tom-tat-don-the';

      const benTrai = document.createElement('span');
      const soXong = document.createElement('strong');
      soXong.textContent = dinhDangSo.format(donNumi.da_hoan_thanh);
      benTrai.append(soXong, document.createTextNode(' đơn xong'));
      if (donNumi.hom_nay > 0) {
        benTrai.append(document.createTextNode(` (hôm nay ${donNumi.hom_nay})`));
      }

      const benPhai = document.createElement('span');
      if (donNumi.can_xem > 0) {
        benPhai.className = 'can-xem-noi';
        benPhai.textContent = `${donNumi.can_xem} cần xem`;
      } else {
        benPhai.textContent = '0 cần xem';
      }

      dongDon.append(benTrai, benPhai);
    }

    // Bảng Cloudflare Web Analytics riêng cho thẻ SignVN và Lumen VN
    const cfPhu = trangThai.duLieu.cf_analytics_phu;
    const duLieuCfThe =
      duAn.id === 'signvn' ? cfPhu?.signvn : duAn.id === 'lumenvn' ? cfPhu?.lumen : null;

    if (duLieuCfThe?.da_cau_hinh) {
      dongDon = document.createElement('div');
      dongDon.className = 'hop-cf-the';

      const tieuDeCf = document.createElement('div');
      tieuDeCf.className = 'tieu-de-cf-the';
      tieuDeCf.textContent = 'Cloudflare Web Analytics';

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
      for (const [nhan, muc] of [
        ['Hôm nay', duLieuCfThe.hom_nay],
        ['7 ngày qua', duLieuCfThe.bay_ngay],
        ['30 ngày qua', duLieuCfThe.ba_muoi_ngay],
      ]) {
        const tr = document.createElement('tr');
        const tdNhan = document.createElement('td');
        tdNhan.textContent = nhan;
        const tdV = document.createElement('td');
        tdV.textContent = dinhDangSo.format(muc?.visits || 0);
        const tdPv = document.createElement('td');
        tdPv.textContent = dinhDangSo.format(muc?.page_views || 0);
        tr.append(tdNhan, tdV, tdPv);
        tbodyCf.append(tr);
      }

      bangCf.append(theadCf, tbodyCf);
      dongDon.append(tieuDeCf, bangCf);
    }

    // Nút mở web thật + lọc góp ý dự án (+ nút Xem bản đầy đủ cho Numi)
    const chanThe = document.createElement('div');
    chanThe.className = 'chan-the-du-an';

    const nutMoWeb = document.createElement('a');
    nutMoWeb.className = 'nut-lien-ket';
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

    if (duAn.id === 'numi') {
      const nutDayDu = document.createElement('a');
      nutDayDu.className = 'nut-lien-ket nut-nhan-numi nut-day-du';
      nutDayDu.href = '/api/numi/xem-day-du';
      nutDayDu.target = '_blank';
      nutDayDu.rel = 'noopener noreferrer';
      nutDayDu.textContent = 'Xem bản đầy đủ ↗';
      chanThe.append(nutDayDu);
    }

    if (dongDon) {
      the.append(dauThe, chiSo, khungBieuDo, dongDon, chanThe);
    } else {
      the.append(dauThe, chiSo, khungBieuDo, chanThe);
    }
    phanTu.luoiDuAn.append(the);
  }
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

  const {
    nguoi_truy_cap: truyCap,
    web_analytics: wa,
    xem_du: xemDu,
  } = thongKe;

  if (!truyCap && !wa && !xemDu) return;

  // Hàng 2 thẻ: Người truy cập, Cloudflare Web Analytics
  if (truyCap || wa) {
    const luoi = document.createElement('div');
    luoi.className = 'luoi-thong-ke-numi';

    if (truyCap) {
      const the = document.createElement('article');
      the.className = 'the-thong-ke-numi';

      const tieuDe = document.createElement('div');
      tieuDe.className = 'tieu-de-the-numi';
      tieuDe.textContent = 'Người truy cập';

      const chiSo = document.createElement('div');
      chiSo.className = 'chi-so-the-numi';

      const soChinh = document.createElement('strong');
      soChinh.textContent = dinhDangSo.format(truyCap.dang_xem || 0);
      const nhanChinh = document.createElement('span');
      nhanChinh.textContent = 'đang xem';
      chiSo.append(soChinh, nhanChinh);

      const dongPhu = document.createElement('div');
      dongPhu.className = 'dong-phu-numi';
      const soTong = document.createElement('strong');
      soTong.textContent = dinhDangSo.format(truyCap.tong_ghe_tham || 0);
      dongPhu.append(soTong, document.createTextNode(' lượt ghé thăm tất cả'));

      const ghiChu = document.createElement('p');
      ghiChu.className = 'ghi-chu-the-numi';
      ghiChu.textContent = 'Một lượt được tính khi khách ở lại đủ 2 phút.';

      the.append(tieuDe, chiSo, dongPhu, ghiChu);
      luoi.append(the);
    }

    if (wa) {
      const the = document.createElement('article');
      the.className = 'the-thong-ke-numi the-wa-numi';

      const tieuDe = document.createElement('div');
      tieuDe.className = 'tieu-de-the-numi';
      tieuDe.textContent = 'Cloudflare Web Analytics';

      the.append(tieuDe);

      if (wa.loi) {
        const loi = document.createElement('p');
        loi.className = 'ghi-chu-the-numi';
        loi.textContent = wa.loi;
        the.append(loi);
      } else if (wa.dong && wa.dong.length > 0) {
        const bang = document.createElement('table');
        bang.className = 'bang-nho-numi';

        const thead = document.createElement('thead');
        const trHead = document.createElement('tr');
        for (const tenCot of ['', 'Visits', 'Page views']) {
          const th = document.createElement('th');
          th.scope = 'col';
          th.textContent = tenCot;
          trHead.append(th);
        }
        thead.append(trHead);

        const tbody = document.createElement('tbody');
        for (const d of wa.dong) {
          const tr = document.createElement('tr');
          const tdNhan = document.createElement('td');
          tdNhan.textContent = d.nhan;

          const tdV = document.createElement('td');
          tdV.textContent = d.visits === null ? '—' : dinhDangSo.format(d.visits);

          const tdPv = document.createElement('td');
          tdPv.textContent = d.page_views === null ? '—' : dinhDangSo.format(d.page_views);

          tr.append(tdNhan, tdV, tdPv);
          tbody.append(tr);
        }

        bang.append(thead, tbody);
        the.append(bang);

        const ghiChu = document.createElement('p');
        ghiChu.className = 'ghi-chu-the-numi';
        ghiChu.textContent = 'Ước tính từ mẫu Cloudflare, cập nhật 5 phút một lần.';
        the.append(ghiChu);
      }

      luoi.append(the);
    }

    phanTu.noiDungThongKeNumi.append(luoi);
  }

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
    khoiXemDu.open = trangThai.bangXemDuMo;
    khoiXemDu.addEventListener('toggle', () => {
      trangThai.bangXemDuMo = khoiXemDu.open;
    });

    const tieuDe = document.createElement('summary');
    tieuDe.className = 'tieu-de-ngay-gop-y tieu-de-xem-du';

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
      'Mỗi khách tính một lần cho mỗi mục trong một lượt ghé, không tính máy này. Dưới 30 lượt thấy nút thì tỉ lệ chưa đáng tin.';

    noiDungBang.append(bocBang, ghiChu);
    khoiXemDu.append(tieuDe, noiDungBang);
    phanTu.noiDungThongKeNumi.append(khoiXemDu);
  }
}

function taoDongDonNumi(don) {
  const dong = document.createElement('article');
  dong.className = 'dong-don-numi';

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
  chiTiet.textContent = don.chi_tiet;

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
  dong.append(trai, cumPhai);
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
    { nhan: 'Cần xem', giaTri: dinhDangSo.format(donNumi.can_xem || 0), noiBat: (donNumi.can_xem || 0) > 0 },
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
    { ma: 'can_xem', nhan: `Cần xem (${donNumi.can_xem || 0})` },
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
    nut.addEventListener('click', () => {
      trangThai.boLocDonNumi = muc.ma;
      veKhuDonNumi();
    });
    thanhLoc.append(nut);
  }
  khung.append(thanhLoc);

  // Danh sách các đơn
  const tatCaDon = donNumi.danh_sach || [];
  const dsLoc =
    trangThai.boLocDonNumi === 'tat_ca'
      ? tatCaDon
      : tatCaDon.filter((d) => d.nhom === trangThai.boLocDonNumi);

  if (dsLoc.length === 0) {
    const trong = document.createElement('div');
    trong.className = 'hop-thu-trong';
    trong.textContent = 'Không có đơn nào trong mục này.';
    khung.append(trong);
  } else {
    for (const don of dsLoc) {
      khung.append(taoDongDonNumi(don));
    }
  }

  phanTu.noiDungDonNumi.append(khung);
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

function veDanhSachGopY() {
  phanTu.danhSachGopY.textContent = '';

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
  }
}

async function thucHienThaoTacNumiUI(hanhDong, id, vungNut, thongBaoThanhCong) {
  const cacNut = vungNut.querySelectorAll('button');
  cacNut.forEach((n) => {
    n.disabled = true;
  });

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
    }
    hienThongBao(thongBaoThanhCong);
  } catch {
    hienThongBao('Lỗi kết nối khi đồng bộ thao tác sang Numi.');
  } finally {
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
    cacNut.forEach((n) => {
      n.disabled = false;
    });
  }
}

/* --- Sự kiện giao diện --- */
phanTu.nutDoiNen.addEventListener('click', doiCheDoMau);

phanTu.nutLamMoi.addEventListener('click', () => {
  taiDuLieu(false);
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
    trangThai.duLieu = null;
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
    await taiDuLieu(false);
  } catch {
    phanTu.loiDangNhap.textContent = 'Không kết nối được tới máy chủ.';
  } finally {
    phanTu.nutMoKhoa.disabled = false;
    phanTu.nutMoKhoa.textContent = 'Đăng nhập';
  }
});

/* --- Khởi chạy: tự kiểm tra phiên đăng nhập qua HttpOnly cookie --- */
taiDuLieu(true);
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

function apDungTabWorkspace(maTab, cuonDenMuc = null) {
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
      (maTab === 'tong_quan' && nut.dataset.nav === 'tong_quan') ||
      (maTab === 'numi' && nut.dataset.nav === 'don_ncf') ||
      (cuonDenMuc === 'gop_y' && nut.dataset.nav === 'gop_y');
    nut.classList.toggle('dang-chon', khop);
  });

  const khuDuAn = phanTu.luoiDuAn?.closest('.khu-vuc');
  const khuNumi = layKhuNumiChinh();

  if (maTab === 'tong_quan') {
    khuDuAn?.classList.remove('an-theo-tab');
    khuNumi?.classList.remove('an-theo-tab');
    if (trangThai.duLieu) {
      phanTu.luoiDuAn.querySelectorAll('.the-du-an').forEach((the) => {
        the.classList.remove('an-theo-tab');
      });
    }
  } else {
    khuDuAn?.classList.remove('an-theo-tab');
    if (khuNumi) {
      khuNumi.classList.toggle('an-theo-tab', maTab !== 'numi');
    }
    if (trangThai.duLieu) {
      const dsDuAn = trangThai.duLieu.du_an || [];
      phanTu.luoiDuAn.querySelectorAll('.the-du-an').forEach((the, idx) => {
        const duAn = dsDuAn[idx];
        the.classList.toggle('an-theo-tab', Boolean(duAn && duAn.id !== maTab));
      });
      // Tự động lọc góp ý theo đúng dự án khi mở tab của dự án đó
      trangThai.boLoc = maTab;
      veBoLocGopY();
      veDanhSachGopY();
    }
  }

  // Cuộn mượt tới đúng mục nếu có yêu cầu
  if (cuonDenMuc === 'du_an') {
    khuDuAn?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (cuonDenMuc === 'don_ncf') {
    phanTu.noiDungDonNumi?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (cuonDenMuc === 'gop_y') {
    phanTu.khuGopY?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function khoiTaoThanhWorkspace() {
  if (!trangThai.duLieu || document.getElementById('thanh-workspace')) return;
  const luoiSoLieu = phanTu.soHomNay?.closest('.luoi-so-lieu');
  if (!luoiSoLieu || !luoiSoLieu.parentNode) return;

  const thanh = document.createElement('nav');
  thanh.id = 'thanh-workspace';
  thanh.className = 'thanh-workspace';
  thanh.setAttribute('role', 'tablist');
  thanh.setAttribute('aria-label', 'Chuyển không gian dự án');

  const cacTab = [
    { ma: 'tong_quan', ten: 'Tổng quan', mau: null },
    ...(trangThai.duLieu.du_an || []).map((d) => ({
      ma: d.id,
      ten: d.ten,
      mau: d.mau,
    })),
  ];

  for (const t of cacTab) {
    const nut = document.createElement('button');
    nut.type = 'button';
    nut.role = 'tab';
    nut.dataset.tab = t.ma;
    nut.className = `nut-workspace${t.ma === tabWorkspaceHienTai ? ' dang-chon' : ''}`;
    if (t.mau) {
      nut.dataset.mau = t.mau;
      nut.style.setProperty('--mau-tab', t.mau);
      const cham = document.createElement('span');
      cham.className = 'cham-nho';
      cham.style.backgroundColor = t.mau;
      cham.setAttribute('aria-hidden', 'true');
      nut.append(cham);
    }
    nut.append(document.createTextNode(t.ten));
    nut.addEventListener('click', () => {
      if (t.ma === 'tong_quan') {
        trangThai.boLoc = 'tat_ca';
        veBoLocGopY();
        veDanhSachGopY();
      }
      apDungTabWorkspace(t.ma);
    });
    thanh.append(nut);
  }

  luoiSoLieu.parentNode.insertBefore(thanh, luoiSoLieu);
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
      hanhDong: () => {
        trangThai.boLoc = 'cho_xem';
        veBoLocGopY();
        veDanhSachGopY();
        apDungTabWorkspace('tong_quan', 'gop_y');
      },
    },
    {
      el: phanTu.soDuAn?.closest('.o-so'),
      hanhDong: () => apDungTabWorkspace('tong_quan', 'du_an'),
    },
  ];

  for (const item of cauHinh) {
    if (!item.el || item.el.dataset.daGanLink) continue;
    item.el.dataset.daGanLink = '1';
    item.el.classList.add('co-link');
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
      bieuTuong: '⊞',
      nhan: 'Tổng quan',
      click: () => {
        trangThai.boLoc = 'tat_ca';
        veBoLocGopY();
        veDanhSachGopY();
        apDungTabWorkspace('tong_quan');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      },
    },
    {
      id: 'don_ncf',
      bieuTuong: '▤',
      nhan: 'Đơn NCF',
      click: () => apDungTabWorkspace('numi', 'don_ncf'),
    },
    {
      id: 'gop_y',
      bieuTuong: '✉',
      nhan: 'Góp ý',
      click: () => {
        trangThai.boLoc = 'cho_xem';
        veBoLocGopY();
        veDanhSachGopY();
        apDungTabWorkspace(tabWorkspaceHienTai, 'gop_y');
      },
    },
    {
      id: 'tra_don',
      bieuTuong: '⌕',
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
  ];

  for (const m of muc) {
    const nut = document.createElement('button');
    nut.type = 'button';
    nut.dataset.nav = m.id;
    nut.className = `nut-day-mobile${m.id === 'tong_quan' ? ' dang-chon' : ''}`;

    const icon = document.createElement('span');
    icon.className = 'bieu-tuong-day';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = m.bieuTuong;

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
  apDungTabWorkspace(tabWorkspaceHienTai);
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
