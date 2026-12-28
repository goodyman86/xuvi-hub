const KHOA_GIAO_DIEN = 'xuvihub_theme';

const NHAN_TRANG_THAI = [
  { ma: 'moi', nhan: 'Mới' },
  { ma: 'dang_ngo', nhan: 'Đang ngó' },
  { ma: 'xong', nhan: 'Xong rồi' },
];

const trangThai = {
  duLieu: null,
  boLoc: 'tat_ca',
  dangTai: false,
  henGioThongBao: null,
};

const phanTu = {
  ngayHienTai: document.getElementById('ngay-hien-tai'),
  nutLamMoi: document.getElementById('nut-lam-moi'),
  nutDoiNen: document.getElementById('nut-doi-nen'),
  nutKhoa: document.getElementById('nut-khoa'),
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
    const { status, ok, duLieu } = await goiApi('/api/tong-hop');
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
function tinhLaiChiSoGopY() {
  const { du_an: dsDuAn, gop_y: dsGopY, tong_quan: tongQuan } = trangThai.duLieu;
  const demMoi = new Map();
  let tongChoXem = 0;

  for (const item of dsGopY) {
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
  const { hom_nay: homNay, tong_quan: tongQuan, du_an: dsDuAn } = trangThai.duLieu;

  phanTu.ngayHienTai.textContent = dinhDangNgayNgan(homNay);
  phanTu.soHomNay.textContent = dinhDangSo.format(tongQuan.hom_nay || 0);
  phanTu.soBayNgay.textContent = dinhDangSo.format(tongQuan.bay_ngay_qua || 0);
  phanTu.soChoXem.textContent = dinhDangSo.format(tongQuan.gop_y_cho_xem || 0);
  phanTu.soDuAn.textContent = dinhDangSo.format(tongQuan.du_an_dang_chay || dsDuAn.length);

  veLuoiDuAn();
  veBoLocGopY();
  veDanhSachGopY();
}

function veLuoiDuAn() {
  phanTu.luoiDuAn.textContent = '';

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
    chuHomNay.textContent = 'hôm nay';
    homNayWrap.append(soHomNay, chuHomNay);

    const tongLuot = document.createElement('span');
    tongLuot.className = 'tong-luot';
    tongLuot.textContent = `Tổng ${dinhDangSo.format(duAn.tong_luot_xem || 0)}`;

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
    const mocCuoi = document.createElement('span');
    mocCuoi.textContent = ngayCuoi;
    trucNgay.append(mocDau, mocCuoi);

    khungBieuDo.append(bieuDo, trucNgay);

    // Nút mở web thật + lọc góp ý dự án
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
    the.append(dauThe, chiSo, khungBieuDo, chanThe);
    phanTu.luoiDuAn.append(the);
  }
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
  const tatCa = trangThai.duLieu.gop_y || [];
  if (trangThai.boLoc === 'tat_ca') return tatCa;
  if (trangThai.boLoc === 'cho_xem') {
    return tatCa.filter((item) => item.trang_thai !== 'xong');
  }
  return tatCa.filter((item) => item.project_id === trangThai.boLoc);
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

  for (const gopY of dsHienThi) {
    const duAn = banDoDuAn.get(gopY.project_id) || {
      ten: gopY.project_id,
      mau: '#73726c',
    };

    const dong = document.createElement('article');
    dong.className = `dong-gop-y${gopY.trang_thai === 'xong' ? ' da-xong' : ''}`;
    dong.style.setProperty('--mau-du-an', duAn.mau);

    // Hàng đầu: nhãn dự án + thời gian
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
    thoiGian.dateTime = gopY.created_at;
    thoiGian.textContent = dinhDangThoiGianGopY(gopY.created_at);

    trai.append(nhanDuAn, thoiGian);
    dauDong.append(trai);

    // Nội dung góp ý (căn đều text-align: justify)
    const noiDung = document.createElement('p');
    noiDung.className = 'noi-dung-gop-y';
    noiDung.textContent = gopY.noi_dung;

    // Chân dòng: liên hệ (nếu có) + nút gạt nhanh trạng thái
    const chanDong = document.createElement('div');
    chanDong.className = 'chan-dong-gop-y';

    if (gopY.lien_he && gopY.lien_he.trim()) {
      const lienHe = document.createElement('span');
      lienHe.className = 'lien-he-gop-y';
      lienHe.textContent = `Liên hệ: ${gopY.lien_he}`;
      chanDong.append(lienHe);
    }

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
    dong.append(dauDong, noiDung, chanDong);
    phanTu.danhSachGopY.append(dong);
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
