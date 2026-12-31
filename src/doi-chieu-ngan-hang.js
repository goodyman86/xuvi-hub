/**
 * Đối chiếu đơn NCF của Numi với tin báo tiền về từ app ngân hàng (Google Apps Script).
 * Chỉ dùng cho Numi: giao diện chỉ gọi ở tab Numi và thẻ Numi trong Tổng quan.
 * Phía Apps Script chỉ trả đoạn mã NCF, thời gian và số tiền (xem mục 6 trong huong-dan.md).
 */
const HAN_GOI_MS = 15000; // Apps Script khởi động nguội có thể mất vài giây
const TTL_BO_NHO_MS = 60 * 1000;
const SO_DON_TOI_DA = 150;
const NGUONG_LECH_PHUT = 5;
const PHUT_MS = 60 * 1000;
const LECH_GIO_VN_MS = 7 * 60 * PHUT_MS;

let boNho = null; // { khoa, hetHan, ketQua }

export function xoaBoNhoDoiChieu() {
  boNho = null;
}

/** "NCF 301226 049  tuvi" và "NCF.301226.049.TUVI" cho cùng một kết quả. */
export function chuanHoaMaNcf(chuoi) {
  return String(chuoi || '')
    .normalize('NFC')
    .toUpperCase()
    .replace(/[\s._-]+/g, '');
}

/** Ngày + số thứ tự là phần định danh đơn; tên mục phía sau có thể bị khách gõ sai. */
function docSoDon(chuoi) {
  const khop = String(chuoi || '').match(/NCF[\s._-]*(\d{6})[\s._-]*(\d{3,4})/i);
  return khop ? `${khop[1]}-${Number(khop[2])}` : '';
}

function ngayVn(ms) {
  return Math.floor((ms + LECH_GIO_VN_MS) / (24 * 60 * PHUT_MS));
}

/** Số phút Hub trễ hơn Bank (âm: Hub sớm hơn). null khi lệch dưới 5 phút và cùng ngày. */
export function tinhLechPhut(hubMs, bankMs) {
  if (!Number.isFinite(hubMs) || !Number.isFinite(bankMs)) return null;
  // Hub chỉ có giờ tới phút, nên bỏ giây của Bank trước khi so
  const lech = Math.floor(hubMs / PHUT_MS) - Math.floor(bankMs / PHUT_MS);
  if (lech === 0) return null;
  return Math.abs(lech) >= NGUONG_LECH_PHUT || ngayVn(hubMs) !== ngayVn(bankMs) ? lech : null;
}

function nhomTheoSoDon(dsGiaoDich) {
  const theoSoDon = new Map();
  for (const gd of dsGiaoDich) {
    const soDon = docSoDon(gd.noi_dung);
    if (!soDon) continue;
    if (!theoSoDon.has(soDon)) theoSoDon.set(soDon, []);
    theoSoDon.get(soDon).push(gd);
  }
  return theoSoDon;
}

/** Ngân hàng có thể dán mã giao dịch liền sau, nên chỉ so phần đầu. */
function dungNoiDung(don, gd) {
  return chuanHoaMaNcf(gd.noi_dung).startsWith(chuanHoaMaNcf(don.tieu_de));
}

/**
 * Đoán đơn do hệ thống mở ('auto') hay admin bấm mở ('manual'). Numi không lưu ai mở, nhưng nhật ký
 * thật cho thấy đơn tự mở 2 đến 6 giây sau tin ngân hàng, nên giờ mở phải cùng phút hoặc phút kế tiếp.
 * Đơn mở trước giao dịch đầu tiên có trong Sheet thì không đủ căn cứ, không trả về.
 * @returns {Record<string, 'auto' | 'manual'>}
 */
export function doanCachMo(dsDon, dsGiaoDich) {
  const theoSoDon = nhomTheoSoDon(dsGiaoDich);
  const dauTien = Math.min(...dsGiaoDich.map((gd) => gd.thoi_gian));
  const ketQua = {};
  for (const don of dsDon) {
    if (!Number.isFinite(don.mo_luc) || don.mo_luc + PHUT_MS <= dauTien) continue;
    const tuMo = (theoSoDon.get(docSoDon(don.tieu_de)) || []).some((gd) => {
      const cach = Math.floor(don.mo_luc / PHUT_MS) - Math.floor(gd.thoi_gian / PHUT_MS);
      return (cach === 0 || cach === 1) && gd.so_tien >= don.gia && dungNoiDung(don, gd);
    });
    ketQua[don.id] = tuMo ? 'auto' : 'manual';
  }
  return ketQua;
}

/**
 * Ghép từng đơn với giao dịch ngân hàng. Đơn không có giao dịch thì không có trong kết quả.
 * @param {Array<{ id: number, tieu_de: string, gia: number, tao_luc?: number, mo_luc?: number }>} dsDon
 * @param {Array<{ noi_dung: string, thoi_gian: number, so_tien: number }>} dsGiaoDich
 * @param {Record<string, string>} [daKiemTra] dấu lệch của các đơn chủ web đã kiểm tra
 */
export function ghepDoiChieu(dsDon, dsGiaoDich, daKiemTra = {}) {
  const theoSoDon = nhomTheoSoDon(dsGiaoDich);
  const ketQua = {};
  for (const don of dsDon) {
    const ungVien = theoSoDon.get(docSoDon(don.tieu_de));
    if (!ungVien) continue;

    const diem = (gd) => (dungNoiDung(don, gd) ? 2 : 0) + (gd.so_tien === don.gia ? 1 : 0);
    const chon = [...ungVien].sort(
      (a, b) => diem(b) - diem(a) || a.thoi_gian - b.thoi_gian
    )[0];

    const lechTien = chon.so_tien !== don.gia;
    const lechNoiDung = !dungNoiDung(don, chon);
    // Lệch kiểu khác thì dấu khác, nên lần kiểm tra cũ không che lệch mới
    const dauLech =
      lechTien || lechNoiDung ? `${chon.so_tien}/${don.gia}/${chuanHoaMaNcf(chon.noi_dung)}` : '';

    ketQua[don.id] = {
      as_noi_dung: chon.noi_dung,
      as_thoi_gian: new Date(chon.thoi_gian).toISOString(),
      as_so_tien: chon.so_tien,
      so_lan_chuyen: ungVien.length,
      lech_tien: lechTien,
      lech_noi_dung: lechNoiDung,
      dau_lech: dauLech,
      da_kiem_tra: dauLech !== '' && daKiemTra[don.id] === dauLech,
      lech_phut_hub: tinhLechPhut(don.tao_luc, chon.thoi_gian),
      lech_phut_mo: tinhLechPhut(don.mo_luc, chon.thoi_gian),
    };
  }
  return ketQua;
}

function docGiaoDich(danhSach) {
  return danhSach
    .map((r) => ({
      noi_dung: String(r?.as_noi_dung ?? '').replace(/\s+/g, ' ').trim().slice(0, 80),
      thoi_gian: Date.parse(r?.as_thoi_gian),
      so_tien: Number(r?.as_so_tien),
    }))
    .filter((r) => r.noi_dung && Number.isFinite(r.thoi_gian) && r.so_tien > 0);
}

function ghiLoi(loi) {
  console.error(
    JSON.stringify({
      message: 'loi_doi_chieu_apps_script',
      error: loi instanceof Error ? `${loi.name}: ${loi.message}` : String(loi),
    })
  );
}

/**
 * Đọc các giao dịch NCF từ Apps Script. Không ném lỗi: lỗi nào cũng trả danh sách rỗng kèm lời báo.
 * @param {{ NUMI_AS_URL?: string, NUMI_AS_KEY?: string }} env
 * @param {{ boQuaBoNho?: boolean, fetchImpl?: typeof fetch }} [tuyChon]
 */
export async function layGiaoDichAppsScript(env, { boQuaBoNho = false, fetchImpl = fetch } = {}) {
  const diaChi = String(env.NUMI_AS_URL || '').trim();
  const khoa = String(env.NUMI_AS_KEY || '').trim();
  if (!diaChi || !khoa) {
    return {
      da_cau_hinh: false,
      loi: 'Chưa nối Apps Script: thêm NUMI_AS_URL và NUMI_AS_KEY trên Cloudflare Workers để xem giờ Bank.',
      danh_sach: [],
    };
  }
  if (!diaChi.startsWith('https://script.google.com/')) {
    return {
      da_cau_hinh: true,
      loi: 'NUMI_AS_URL phải là link ứng dụng web https://script.google.com/.../exec.',
      danh_sach: [],
    };
  }

  const khoaBoNho = `${diaChi}|${khoa}`;
  if (!boQuaBoNho && boNho?.khoa === khoaBoNho && Date.now() < boNho.hetHan) return boNho.ketQua;

  let loi = 'Tạm thời chưa đọc được Apps Script.';
  try {
    // Apps Script trả 302 sang googleusercontent.com, fetch tự đi theo
    const phanHoi = await fetchImpl(diaChi, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hanh_dong: 'doi-chieu-numi', key: khoa }),
      signal: AbortSignal.timeout(HAN_GOI_MS),
    });
    const duLieu = phanHoi.ok ? await phanHoi.json().catch(() => null) : null;

    if (duLieu?.ok === true && Array.isArray(duLieu.danh_sach)) {
      const ketQua = { da_cau_hinh: true, loi: '', danh_sach: docGiaoDich(duLieu.danh_sach) };
      boNho = { khoa: khoaBoNho, hetHan: Date.now() + TTL_BO_NHO_MS, ketQua };
      return ketQua;
    }
    if (duLieu?.error === 'unauthorized') {
      loi = 'Apps Script từ chối khóa: kiểm tra NUMI_AS_KEY và bản core.js trên Drive.';
    }
    ghiLoi(`HTTP ${phanHoi.status} ${String(duLieu?.error || 'phản hồi không đúng dạng').slice(0, 200)}`);
  } catch (e) {
    ghiLoi(e);
  }
  return { da_cau_hinh: true, loi, danh_sach: [] };
}

/** Lọc danh sách đơn giao diện gửi lên. */
export function docDanhSachDon(danhSach) {
  if (!Array.isArray(danhSach)) return [];
  const so = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  return danhSach
    .slice(0, SO_DON_TOI_DA)
    .filter((d) => Number.isInteger(d?.id) && typeof d.tieu_de === 'string')
    .map((d) => ({
      id: d.id,
      tieu_de: d.tieu_de.slice(0, 80),
      gia: so(d.gia) ?? 0,
      tao_luc: so(d.tao_luc),
      mo_luc: so(d.mo_luc),
    }));
}
