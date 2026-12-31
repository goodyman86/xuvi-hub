const NUMI_ORIGIN = 'https://numi.goodyman86-a14.workers.dev';
const THOI_HAN_COOKIE_MS = 5 * 60 * 1000; // 5 phút cho mỗi lần lấy dữ liệu phía server

export const HANH_DONG_NUMI_HOP_LE = ['mo-don', 'khoa-don', 'xoa-don', 'fix', 'bo-fix', 'xoa'];

function chuyenHex(bytes) {
  let kq = '';
  for (let i = 0; i < bytes.length; i += 1) {
    kq += bytes[i].toString(16).padStart(2, '0');
  }
  return kq;
}

/**
 * Tạo giá trị cookie numi_ht khớp thuật toán ký HMAC-SHA256 của Numi.
 * @param {string} adminKey
 * @param {number} [hanMs]
 */
export async function taoCookieHopThuNumi(adminKey, hanMs = Date.now() + THOI_HAN_COOKIE_MS) {
  const han = String(hanMs);
  const boMaHoa = new TextEncoder();
  const khoa = await crypto.subtle.importKey(
    'raw',
    boMaHoa.encode(adminKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const chuKy = new Uint8Array(
    await crypto.subtle.sign('HMAC', khoa, boMaHoa.encode(`numi-hop-thu|${han}`))
  );
  return `${han}.${chuyenHex(chuKy)}`;
}

function giaiMaHtml(chuoi, giuXuongDong = false) {
  let kq = String(chuoi || '');
  if (giuXuongDong) {
    kq = kq.replace(/<br\s*\/?>/gi, '\n');
  }
  return kq
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();
}

function docGiaVnd(chiTiet) {
  const khop = String(chiTiet || '').match(/([\d.]+)\s*đ/i);
  if (!khop) return 0;
  const so = Number.parseInt(khop[1].replace(/\./g, ''), 10);
  return Number.isFinite(so) ? so : 0;
}

const MAU_GIO_NUMI = String.raw`(\d{1,2}):(\d{2}),?\s+(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})`;

/**
 * Tách giờ tạo đơn, giờ mở và phần còn lại từ "49.000đ, 07:10 29/12/2026, đã mở 07:12 29/12/2026, 1/3 thiết bị".
 * Giờ là mốc ms (Numi ghi giờ Việt Nam), null nếu không có.
 * @param {string} chiTiet
 */
export function tachGioDonNumi(chiTiet) {
  const chuoi = String(chiTiet || '');
  const doiMs = (m) => {
    if (!m) return null;
    const hai = (v) => v.padStart(2, '0');
    const nam = m[5].length === 2 ? `20${m[5]}` : m[5];
    const ms = Date.parse(`${nam}-${hai(m[4])}-${hai(m[3])}T${hai(m[1])}:${m[2]}:00+07:00`);
    return Number.isFinite(ms) ? ms : null;
  };

  const mauMo = new RegExp(`,?\\s*đã mở\\s+${MAU_GIO_NUMI}`, 'i');
  const moLuc = doiMs(chuoi.match(mauMo));
  const boMo = moLuc === null ? chuoi : chuoi.replace(mauMo, '');
  const mauTao = new RegExp(`,?\\s*${MAU_GIO_NUMI}`);
  const taoLuc = doiMs(boMo.match(mauTao));
  // Không đọc được giờ tạo thì giữ nguyên chi tiết để giao diện hiện như cũ
  if (taoLuc === null) return { tao_luc: null, mo_luc: null, chi_tiet_gon: chuoi };
  return { tao_luc: taoLuc, mo_luc: moLuc, chi_tiet_gon: boMo.replace(mauTao, '').trim() };
}

function tachCacHangDon(htmlPhan, nhom) {
  const danhSach = [];
  const bieuThucHang = /<tr><td>([\s\S]*?)<\/td><td[^>]*>([\s\S]*?)<\/td><\/tr>/gi;
  let khop;

  while ((khop = bieuThucHang.exec(htmlPhan)) !== null) {
    const cotThongTin = khop[1];
    const cotNut = khop[2];

    const khopNut = cotNut.match(/name="(khoa-don|mo-don)"\s+value="(\d+)"/i);
    if (!khopNut) continue;

    const daMo = khopNut[1].toLowerCase() === 'khoa-don';
    const id = Number.parseInt(khopNut[2], 10);

    const khopTieuDe = cotThongTin.match(/<b>([\s\S]*?)<\/b>/i);
    const khopMa = cotThongTin.match(/<code[^>]*>([\s\S]*?)<\/code>/i);
    const khopChiTiet = cotThongTin.match(/<small>([\s\S]*?)<\/small>/i);

    const tieuDe = khopTieuDe ? giaiMaHtml(khopTieuDe[1]) : `Đơn #${id}`;
    const ma = khopMa ? giaiMaHtml(khopMa[1]) : '';
    const chiTiet = khopChiTiet ? giaiMaHtml(khopChiTiet[1]) : '';
    const gia = docGiaVnd(chiTiet);

    danhSach.push({
      id,
      tieu_de: tieuDe,
      ma,
      gia,
      chi_tiet: chiTiet,
      ...tachGioDonNumi(chiTiet),
      da_mo: daMo,
      nhom,
    });
  }

  return danhSach;
}

/**
 * Phân tích khối HTML "Đơn mở bản đầy đủ" trả về từ /api/hop-thu của Numi.
 * @param {string} html
 */
export function phanTichDonTuHtmlNumi(html) {
  const chuoi = String(html || '');
  const viTriDon = chuoi.indexOf('Đơn mở bản đầy đủ:');
  if (viTriDon === -1) {
    return null;
  }

  const phanSau = chuoi.slice(viTriDon);
  const diemCatGopY = phanSau.search(/<article\b|<p class="cuoi">/i);
  const khoiDon = diemCatGopY >= 0 ? phanSau.slice(0, diemCatGopY) : phanSau;

  const khopHoanThanh = khoiDon.match(/Đơn mở bản đầy đủ:\s*<b>(\d+)<\/b>/i);
  const khopHomNay = khoiDon.match(/hôm nay:\s*<b>(\d+)<\/b>/i);
  const khopCanXem = khoiDon.match(/<b>(\d+)<\/b>\s*đơn cần bạn xem/i);

  const viTriCho = khoiDon.indexOf('Đơn cần bạn xem');
  const viTriNay = khoiDon.indexOf('Đơn đã hoàn thành hôm nay');
  const viTriCu = khoiDon.indexOf('Đơn đã hoàn thành các ngày trước');

  const moc = [
    { ten: 'can_xem', pos: viTriCho },
    { ten: 'hom_nay', pos: viTriNay },
    { ten: 'ngay_truoc', pos: viTriCu },
  ]
    .filter((m) => m.pos >= 0)
    .sort((a, b) => a.pos - b.pos);

  const danhSachDon = [];
  for (let i = 0; i < moc.length; i += 1) {
    const batDau = moc[i].pos;
    const ketThuc = i + 1 < moc.length ? moc[i + 1].pos : khoiDon.length;
    const doan = khoiDon.slice(batDau, ketThuc);
    danhSachDon.push(...tachCacHangDon(doan, moc[i].ten));
  }

  let tongDoanhThu = 0;
  let doanhThuHomNay = 0;
  for (const don of danhSachDon) {
    if (don.da_mo) {
      tongDoanhThu += don.gia;
      if (don.nhom === 'hom_nay') {
        doanhThuHomNay += don.gia;
      }
    }
  }

  return {
    da_hoan_thanh: khopHoanThanh
      ? Number.parseInt(khopHoanThanh[1], 10)
      : danhSachDon.filter((d) => d.da_mo).length,
    hom_nay: khopHomNay
      ? Number.parseInt(khopHomNay[1], 10)
      : danhSachDon.filter((d) => d.nhom === 'hom_nay').length,
    can_xem: khopCanXem
      ? Number.parseInt(khopCanXem[1], 10)
      : danhSachDon.filter((d) => !d.da_mo).length,
    tong_doanh_thu: tongDoanhThu,
    doanh_thu_hom_nay: doanhThuHomNay,
    danh_sach: danhSachDon.slice(0, 60),
  };
}

/**
 * Phân tích danh sách góp ý hiện có từ phần <article> của /api/hop-thu trên Numi.
 * @param {string} html
 */
export function phanTichGopYTuHtmlNumi(html) {
  const chuoi = String(html || '');
  const danhSach = [];
  const bieuThucThe = /<article\s+class="([^"]*)">([\s\S]*?)<\/article>/gi;
  let khop;

  while ((khop = bieuThucThe.exec(chuoi)) !== null) {
    const lop = khop[1] || '';
    const than = khop[2] || '';

    const khopNut = than.match(/name="(fix|bo-fix)"\s+value="(\d+)"/i);
    if (!khopNut) continue;

    const daFix = lop.includes('da-fix') || khopNut[1].toLowerCase() === 'bo-fix';
    const id = Number.parseInt(khopNut[2], 10);

    const cacSmall = [...than.matchAll(/<small(?:\s+class="([^"]*)")?>([\s\S]*?)<\/small>/gi)];
    const thoiGian = cacSmall[0] ? giaiMaHtml(cacSmall[0][2]) : '';
    const nguon = cacSmall[1] ? giaiMaHtml(cacSmall[1][2]) : '';

    const khopNoiDung = than.match(/<p>([\s\S]*?)<\/p>/i);
    const noiDung = khopNoiDung ? giaiMaHtml(khopNoiDung[1], true) : '';

    const smallLienHe = cacSmall.find((m) => /Liên hệ:/i.test(m[2]));
    let lienHe = smallLienHe ? giaiMaHtml(smallLienHe[2]).replace(/^Liên hệ:\s*/i, '').trim() : '';
    if (lienHe.toLowerCase() === 'không để lại') {
      lienHe = '';
    }

    danhSach.push({
      id,
      project_id: 'numi',
      nguon_du_lieu: 'numi',
      thoi_gian_hien_thi: thoiGian,
      nguon_khach: nguon,
      noi_dung: noiDung,
      lien_he: lienHe,
      da_fix: daFix,
      trang_thai: daFix ? 'xong' : 'moi',
    });
  }

  return {
    chua_fix: danhSach.filter((item) => !item.da_fix).length,
    da_fix: danhSach.filter((item) => item.da_fix).length,
    danh_sach: danhSach,
  };
}

function docSoVn(chuoi) {
  const sach = String(chuoi || '').replace(/[^\d]/g, '');
  if (!sach) return 0;
  const so = Number.parseInt(sach, 10);
  return Number.isFinite(so) ? so : 0;
}

/**
 * Phân tích các khối thống kê từ /api/hop-thu của Numi:
 * - Người truy cập (đang xem, tổng lượt ghé thăm)
 * - Cloudflare Web Analytics (Hôm nay, 7 ngày qua, 30 ngày qua)
 * - Khung cà phê (hôm nay, tổng, đếm từ ngày)
 * - Bảng Nút "Xem bản đầy đủ" (từng mục: thấy nút, đã mở, tỉ lệ)
 * @param {string} html
 */
export function phanTichThongKeTuHtmlNumi(html) {
  const chuoi = String(html || '');

  // 1. Người truy cập
  let nguoiTruyCap = null;
  const khopTruyCap = chuoi.match(
    /Người truy cập:\s*<b>([^<]+)<\/b>\s*đang xem,\s*<b>([^<]+)<\/b>\s*lượt ghé thăm/i
  );
  if (khopTruyCap) {
    nguoiTruyCap = {
      dang_xem: docSoVn(khopTruyCap[1]),
      tong_ghe_tham: docSoVn(khopTruyCap[2]),
    };
  }

  // 2. Cloudflare Web Analytics
  let webAnalytics = null;
  const khopWA = chuoi.match(/<div class="mo">Cloudflare Web Analytics([\s\S]*?)<\/div>/i);
  if (khopWA) {
    const thanWA = khopWA[1];
    const khopBang = thanWA.match(/<table>([\s\S]*?)<\/table>/i);
    if (khopBang) {
      const dong = [];
      const bieuThucHang = /<tr><td>([^<]+)<\/td>([\s\S]*?)<\/tr>/gi;
      let m;
      while ((m = bieuThucHang.exec(khopBang[1])) !== null) {
        const nhan = giaiMaHtml(m[1]);
        if (!nhan) continue;
        const cacO = [...m[2].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((x) => giaiMaHtml(x[1]));
        if (cacO.length >= 2) {
          dong.push({
            nhan,
            visits: docSoVn(cacO[0]),
            page_views: docSoVn(cacO[1]),
          });
        } else {
          dong.push({ nhan, visits: null, page_views: null });
        }
      }
      webAnalytics = { loi: '', dong };
    } else {
      const loiWA = giaiMaHtml(thanWA.replace(/^:\s*/, '').replace(/\.$/, ''));
      webAnalytics = { loi: loiWA, dong: [] };
    }
  }

  // 3. Bảng Nút "Xem bản đầy đủ"
  let xemDu = null;
  const khopXemDu = chuoi.match(
    /<div class="mo">Nút "Xem bản đầy đủ"([^<]*)<table>([\s\S]*?)<\/table>/i
  );
  if (khopXemDu) {
    const khopTu = khopXemDu[1].match(/đếm từ\s*([0-9/]+)/i);
    const danhSach = [];
    const bieuThucHang =
      /<tr><td>([\s\S]*?)<\/td><td>([\s\S]*?)<\/td><td>([\s\S]*?)<\/td><td>([\s\S]*?)<\/td><\/tr>/gi;
    let m;
    while ((m = bieuThucHang.exec(khopXemDu[2])) !== null) {
      const muc = giaiMaHtml(m[1]);
      if (!muc) continue;
      const thayNut = docSoVn(giaiMaHtml(m[2]));
      const daMo = docSoVn(giaiMaHtml(m[3]));
      const tiLeText = giaiMaHtml(m[4]);
      const khopTiLe = tiLeText.match(/(\d+)\s*%/);
      const tiLe = khopTiLe ? Number.parseInt(khopTiLe[1], 10) : null;
      danhSach.push({
        muc,
        thay_nut: thayNut,
        da_mo: daMo,
        ti_le: tiLe,
      });
    }
    xemDu = {
      tu_ngay: khopTu ? khopTu[1].trim() : '',
      danh_sach: danhSach,
    };
  }

  return {
    nguoi_truy_cap: nguoiTruyCap,
    web_analytics: webAnalytics,
    xem_du: xemDu,
  };
}

/**
 * Phân tích kết quả tra đơn NCF / mã 12 ký tự từ /api/hop-thu?tim=... của Numi.
 * @param {string} html
 */
export function phanTichKetQuaTraDonNumi(html) {
  const chuoi = String(html || '');
  const khopKetQua = chuoi.match(/Kết quả tra[\s\S]*?<table>([\s\S]*?)<\/table>/i);
  if (!khopKetQua) return [];
  return tachCacHangDon(khopKetQua[1], 'tra_don');
}

/**
 * Lấy đồng thời thông tin đơn, góp ý và thống kê trực tiếp từ /api/hop-thu của Numi.
 * @param {{ NUMI_ADMIN_KEY?: string, NUMI_BYPASS_KEY?: string, NUMI_ORIGIN?: string }} env
 * @param {typeof fetch} [fetchImpl]
 */
export async function layDuLieuNumi(env, fetchImpl = fetch) {
  const origin = (env.NUMI_ORIGIN || NUMI_ORIGIN).replace(/\/+$/, '');
  const coNutXemDayDu =
    typeof env.NUMI_BYPASS_KEY === 'string' && env.NUMI_BYPASS_KEY.trim().length > 0;
  const adminKey = typeof env.NUMI_ADMIN_KEY === 'string' ? env.NUMI_ADMIN_KEY.trim() : '';

  const macDinhGopY = { chua_fix: 0, da_fix: 0, danh_sach: [] };
  const macDinhThongKe = {
    nguoi_truy_cap: null,
    web_analytics: null,
    xem_du: null,
  };

  if (!adminKey) {
    return {
      don_numi: {
        da_cau_hinh: false,
        co_xem_day_du: coNutXemDayDu,
        url_quan_tri: `${origin}/api/hop-thu`,
        loi: 'Chưa cấu hình biến bí mật NUMI_ADMIN_KEY trên Worker.',
      },
      gop_y_numi: macDinhGopY,
      thong_ke_numi: macDinhThongKe,
    };
  }

  try {
    const goiNumi =
      fetchImpl === fetch && env.NUMI && typeof env.NUMI.fetch === 'function'
        ? (url, init) => env.NUMI.fetch(url, init)
        : fetchImpl;
    const cookieVal = await taoCookieHopThuNumi(adminKey);
    const phanHoi = await goiNumi(`${origin}/api/hop-thu`, {
      method: 'GET',
      headers: {
        Cookie: `numi_ht=${cookieVal}`,
        Accept: 'text/html',
      },
    });

    if (!phanHoi.ok) {
      return {
        don_numi: {
          da_cau_hinh: true,
          co_xem_day_du: coNutXemDayDu,
          url_quan_tri: `${origin}/api/hop-thu`,
          loi: `Numi phản hồi mã ${phanHoi.status}.`,
        },
        gop_y_numi: macDinhGopY,
        thong_ke_numi: macDinhThongKe,
      };
    }

    const html = await phanHoi.text();
    const don = phanTichDonTuHtmlNumi(html);
    if (!don) {
      return {
        don_numi: {
          da_cau_hinh: true,
          co_xem_day_du: coNutXemDayDu,
          url_quan_tri: `${origin}/api/hop-thu`,
          loi: 'NUMI_ADMIN_KEY chưa khớp với ADMIN_KEY trên Numi.',
        },
        gop_y_numi: macDinhGopY,
        thong_ke_numi: macDinhThongKe,
      };
    }

    const gopY = phanTichGopYTuHtmlNumi(html);
    const thongKe = phanTichThongKeTuHtmlNumi(html);

    return {
      don_numi: {
        da_cau_hinh: true,
        co_xem_day_du: coNutXemDayDu,
        url_quan_tri: `${origin}/api/hop-thu`,
        ...don,
      },
      gop_y_numi: gopY,
      thong_ke_numi: thongKe,
    };
  } catch (loi) {
    console.error(
      JSON.stringify({
        message: 'loi_lay_du_lieu_numi',
        error: loi instanceof Error ? loi.message : String(loi),
      })
    );
    return {
      don_numi: {
        da_cau_hinh: true,
        co_xem_day_du: coNutXemDayDu,
        url_quan_tri: `${origin}/api/hop-thu`,
        loi: 'Tạm thời chưa kết nối được tới Numi.',
      },
      gop_y_numi: macDinhGopY,
      thong_ke_numi: macDinhThongKe,
    };
  }
}

/**
 * Tra đơn NCF hoặc mã 12 ký tự trực tiếp từ /api/hop-thu?tim=... của Numi.
 * @param {{ NUMI_ADMIN_KEY?: string, NUMI_ORIGIN?: string }} env
 * @param {string} tuKhoa
 * @param {typeof fetch} [fetchImpl]
 */
export async function traDonNumi(env, tuKhoa, fetchImpl = fetch) {
  const adminKey = typeof env.NUMI_ADMIN_KEY === 'string' ? env.NUMI_ADMIN_KEY.trim() : '';
  if (!adminKey) {
    return { ok: false, status: 503, error: 'Chưa cấu hình biến bí mật NUMI_ADMIN_KEY.' };
  }

  const tim = String(tuKhoa || '').trim().slice(0, 60);
  if (!tim) {
    return { ok: false, status: 400, error: 'Vui lòng nhập mã NCF hoặc mã 12 ký tự để tra.' };
  }

  const origin = (env.NUMI_ORIGIN || NUMI_ORIGIN).replace(/\/+$/, '');
  const cookieVal = await taoCookieHopThuNumi(adminKey);
  const goiNumi =
    fetchImpl === fetch && env.NUMI && typeof env.NUMI.fetch === 'function'
      ? (url, init) => env.NUMI.fetch(url, init)
      : fetchImpl;

  try {
    const phanHoi = await goiNumi(`${origin}/api/hop-thu?tim=${encodeURIComponent(tim)}`, {
      method: 'GET',
      headers: {
        Cookie: `numi_ht=${cookieVal}`,
        Accept: 'text/html',
      },
    });

    if (!phanHoi.ok) {
      return { ok: false, status: 502, error: `Numi phản hồi mã ${phanHoi.status}.` };
    }

    const html = await phanHoi.text();
    if (!html.includes('Đơn mở bản đầy đủ:')) {
      return { ok: false, status: 502, error: 'NUMI_ADMIN_KEY chưa khớp với ADMIN_KEY trên Numi.' };
    }

    const danhSach = phanTichKetQuaTraDonNumi(html);
    return { ok: true, status: 200, tim, danh_sach: danhSach };
  } catch (loi) {
    console.error(
      JSON.stringify({
        message: 'loi_tra_don_numi',
        error: loi instanceof Error ? loi.message : String(loi),
      })
    );
    return { ok: false, status: 502, error: 'Tạm thời chưa kết nối được tới Numi.' };
  }
}

/**
 * Thực hiện thao tác xử lý đơn / góp ý trực tiếp lên /api/hop-thu của Numi (đồng bộ 2 chiều).
 * @param {{ NUMI_ADMIN_KEY?: string, NUMI_BYPASS_KEY?: string, NUMI_ORIGIN?: string }} env
 * @param {{ hanhDong: string, id: number }} thamSo
 * @param {typeof fetch} [fetchImpl]
 */
export async function thucHienThaoTacNumi(env, { hanhDong, id }, fetchImpl = fetch) {
  const adminKey = typeof env.NUMI_ADMIN_KEY === 'string' ? env.NUMI_ADMIN_KEY.trim() : '';
  if (!adminKey) {
    return { ok: false, status: 503, error: 'Chưa cấu hình biến bí mật NUMI_ADMIN_KEY.' };
  }

  if (!HANH_DONG_NUMI_HOP_LE.includes(hanhDong)) {
    return { ok: false, status: 400, error: 'Hành động thao tác Numi không hợp lệ.' };
  }

  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, status: 400, error: 'Mã ID thao tác không hợp lệ.' };
  }

  const origin = (env.NUMI_ORIGIN || NUMI_ORIGIN).replace(/\/+$/, '');
  const cookieVal = await taoCookieHopThuNumi(adminKey);

  const form = new FormData();
  form.set(hanhDong, String(id));
  if (hanhDong === 'xoa-don') {
    form.set('khoa-xoa', adminKey);
  }

  const goiNumi =
    fetchImpl === fetch && env.NUMI && typeof env.NUMI.fetch === 'function'
      ? (url, init) => env.NUMI.fetch(url, init)
      : fetchImpl;

  const phanHoi = await goiNumi(`${origin}/api/hop-thu`, {
    method: 'POST',
    headers: {
      Cookie: `numi_ht=${cookieVal}`,
      Origin: origin,
    },
    body: form,
    redirect: 'manual',
  });

  if (phanHoi.status !== 303 && !phanHoi.ok) {
    return {
      ok: false,
      status: 502,
      error: `Numi từ chối thao tác (mã ${phanHoi.status}).`,
    };
  }

  // Nếu Numi trả 200 kèm thông báo lỗi alert (vd: sai mật khẩu)
  if (phanHoi.status === 200) {
    const html = await phanHoi.text();
    const khopLoi = html.match(/role="alert"[^>]*>([\s\S]*?)<\/p>/i);
    if (khopLoi) {
      return { ok: false, status: 400, error: giaiMaHtml(khopLoi[1]) };
    }
  }

  // Tải lại dữ liệu mới nhất sau thao tác
  const duLieuMoi = await layDuLieuNumi(env, fetchImpl);
  return { ok: true, status: 200, ...duLieuMoi };
}

/**
 * Giữ tên hàm cũ để tương thích.
 */
export async function layThongTinDonNumi(env, fetchImpl = fetch) {
  const { don_numi } = await layDuLieuNumi(env, fetchImpl);
  return don_numi;
}

export const LOC_CHIA_SE_HOP_LE = ['hom_nay', '7_ngay', '30_ngay', 'tat_ca'];

/**
 * Chuẩn hóa mã bộ lọc thời gian cho thống kê Chia sẻ & VIP 7 ngày của Numi.
 * @param {string} [loc]
 */
export function chuanHoaLocChiaSe(loc) {
  const chuan = String(loc || '').trim().toLowerCase();
  return LOC_CHIA_SE_HOP_LE.includes(chuan) ? chuan : 'tat_ca';
}

/**
 * Lấy thống kê Chia sẻ & VIP 7 ngày trực tiếp từ Worker Numi (/api/admin/chia-se).
 * Tái sử dụng env.NUMI_ADMIN_KEY phía server, không lộ key ra trình duyệt và không làm sập các mục khác nếu lỗi.
 * @param {{ NUMI_ADMIN_KEY?: string, NUMI_BYPASS_KEY?: string, NUMI_ORIGIN?: string, NUMI?: { fetch: typeof fetch } }} env
 * @param {string} [loc='tat_ca']
 * @param {typeof fetch} [fetchImpl=fetch]
 */
export async function layThongKeChiaSeNumi(env, loc = 'tat_ca', fetchImpl = fetch) {
  const locChuan = chuanHoaLocChiaSe(loc);
  const origin = (env.NUMI_ORIGIN || NUMI_ORIGIN).replace(/\/+$/, '');
  const adminKey = typeof env.NUMI_ADMIN_KEY === 'string' ? env.NUMI_ADMIN_KEY.trim() : '';

  if (!adminKey) {
    return {
      ok: false,
      da_cau_hinh: false,
      loc: locChuan,
      loi: 'Chưa cấu hình biến bí mật NUMI_ADMIN_KEY trên Worker.',
    };
  }

  try {
    const goiNumi =
      fetchImpl === fetch && env.NUMI && typeof env.NUMI.fetch === 'function'
        ? (url, init) => env.NUMI.fetch(url, init)
        : fetchImpl;
    const cookieVal = await taoCookieHopThuNumi(adminKey);
    const phanHoi = await goiNumi(
      `${origin}/api/admin/chia-se?loc=${encodeURIComponent(locChuan)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${adminKey}`,
          Cookie: `numi_ht=${cookieVal}`,
          Accept: 'application/json',
        },
      }
    );

    if (!phanHoi.ok) {
      let loiChiTiet = `Numi phản hồi mã ${phanHoi.status}.`;
      try {
        const bodyLoi = await phanHoi.json();
        if (bodyLoi && typeof bodyLoi.error === 'string' && bodyLoi.error.trim()) {
          loiChiTiet = bodyLoi.error.trim();
        }
      } catch {
        // Giữ thông báo lỗi theo mã HTTP
      }
      console.error(
        JSON.stringify({
          message: 'loi_lay_chia_se_numi',
          status: phanHoi.status,
          loc: locChuan,
          error: loiChiTiet,
        })
      );
      return {
        ok: false,
        da_cau_hinh: true,
        loc: locChuan,
        loi: loiChiTiet,
      };
    }

    const duLieu = await phanHoi.json().catch(() => null);
    if (!duLieu || typeof duLieu !== 'object' || duLieu.ok === false) {
      const loiApi =
        duLieu && typeof duLieu.error === 'string' && duLieu.error.trim()
          ? duLieu.error.trim()
          : 'Dữ liệu Chia sẻ & VIP 7 ngày từ Numi chưa hợp lệ.';
      console.error(
        JSON.stringify({
          message: 'loi_lay_chia_se_numi',
          loc: locChuan,
          error: loiApi,
        })
      );
      return {
        ok: false,
        da_cau_hinh: true,
        loc: locChuan,
        loi: loiApi,
      };
    }

    const topMa = Array.isArray(duLieu.top_10_ma_ref) ? duLieu.top_10_ma_ref.slice(0, 5) : [];
    const luotGanNhat = Array.isArray(duLieu.luot_kich_hoat_gan_nhat)
      ? duLieu.luot_kich_hoat_gan_nhat.slice(0, 10)
      : [];

    return {
      ok: true,
      da_cau_hinh: true,
      chua_cau_hinh: Boolean(duLieu.chua_cau_hinh),
      loc: chuanHoaLocChiaSe(duLieu.loc || locChuan),
      trang_thai_ct: duLieu.trang_thai_ct || null,
      tu_ngay: duLieu.tu_ngay || null,
      den_ngay: duLieu.den_ngay || null,
      tong_ma_ref: Number(duLieu.tong_ma_ref) || 0,
      tong_mo_link: Number(duLieu.tong_mo_link) || 0,
      tong_da_dung: Number(duLieu.tong_da_dung) || 0,
      tong_da_cai: Number(duLieu.tong_da_cai) || 0,
      tong_thiet_bi_vip_con_han: Number(duLieu.tong_thiet_bi_vip_con_han) || 0,
      ty_le_chuyen_doi:
        duLieu.ty_le_chuyen_doi === null || duLieu.ty_le_chuyen_doi === undefined
          ? 0
          : Number(duLieu.ty_le_chuyen_doi) || 0,
      top_5_ma_ref: topMa,
      luot_kich_hoat_gan_nhat: luotGanNhat,
    };
  } catch (loi) {
    console.error(
      JSON.stringify({
        message: 'loi_lay_chia_se_numi',
        loc: locChuan,
        error: loi instanceof Error ? loi.message : String(loi),
      })
    );
    return {
      ok: false,
      da_cau_hinh: true,
      loc: locChuan,
      loi: 'Tạm thời chưa kết nối được tới API Chia sẻ & VIP 7 ngày của Numi.',
    };
  }
}

/**
 * Tạo URL mở khóa bản đầy đủ Numi qua /api/admin-bypass (chỉ gọi từ phía server).
 * @param {{ NUMI_BYPASS_KEY?: string, NUMI_ORIGIN?: string }} env
 */
export function taoUrlXemDayDuNumi(env) {
  const bypassKey = typeof env.NUMI_BYPASS_KEY === 'string' ? env.NUMI_BYPASS_KEY.trim() : '';
  if (!bypassKey) return null;
  const origin = (env.NUMI_ORIGIN || NUMI_ORIGIN).replace(/\/+$/, '');
  return `${origin}/api/admin-bypass?key=${encodeURIComponent(bypassKey)}`;
}
