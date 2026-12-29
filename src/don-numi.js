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

/**
 * Lấy đồng thời thông tin đơn và góp ý trực tiếp từ /api/hop-thu của Numi.
 * @param {{ NUMI_ADMIN_KEY?: string, NUMI_BYPASS_KEY?: string, NUMI_ORIGIN?: string }} env
 * @param {typeof fetch} [fetchImpl]
 */
export async function layDuLieuNumi(env, fetchImpl = fetch) {
  const origin = (env.NUMI_ORIGIN || NUMI_ORIGIN).replace(/\/+$/, '');
  const coNutXemDayDu =
    typeof env.NUMI_BYPASS_KEY === 'string' && env.NUMI_BYPASS_KEY.trim().length > 0;
  const adminKey = typeof env.NUMI_ADMIN_KEY === 'string' ? env.NUMI_ADMIN_KEY.trim() : '';

  const macDinhGopY = { chua_fix: 0, da_fix: 0, danh_sach: [] };

  if (!adminKey) {
    return {
      don_numi: {
        da_cau_hinh: false,
        co_xem_day_du: coNutXemDayDu,
        url_quan_tri: `${origin}/api/hop-thu`,
        loi: 'Chưa cấu hình biến bí mật NUMI_ADMIN_KEY trên Worker.',
      },
      gop_y_numi: macDinhGopY,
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
      };
    }

    const gopY = phanTichGopYTuHtmlNumi(html);

    return {
      don_numi: {
        da_cau_hinh: true,
        co_xem_day_du: coNutXemDayDu,
        url_quan_tri: `${origin}/api/hop-thu`,
        ...don,
      },
      gop_y_numi: gopY,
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
    };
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
