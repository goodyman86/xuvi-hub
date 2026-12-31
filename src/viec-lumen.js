/**
 * Mục khách gửi trong app Lumen VN (bổ sung, sửa nhà thờ, lỗi kinh, báo cáo bài) chưa xử lý, đọc từ Durable Object Inbox.
 * Góp ý (kind "gopy") bỏ qua vì hub đã nhận riêng. Mỗi mục có sẵn link tới chỗ cần sửa (trường link, map do Lumen tính).
 */
import { choCoHan } from './dang-xem.js';

const LOAI = ['them', 'sua', 'loi', 'baocao'];
const URL_LUMEN = 'https://gio-le.goodyman86-a14.workers.dev';
const TOI_DA_MUC = 50;

const goiHopThu = async (env, thamSo = '') => {
  const hopThu = env.HOP_THU_LUMEN;
  const phanHoi = await choCoHan(
    hopThu.get(hopThu.idFromName('all')).fetch(`https://do/${thamSo}`)
  );
  return (await choCoHan(phanHoi.json())).rows;
};

const ghiLoi = (message, loi) =>
  console.error(
    JSON.stringify({ message, error: loi instanceof Error ? loi.message : String(loi) })
  );

function tomTat(rows) {
  const ketQua = { tong: 0, them: 0, sua: 0, loi: 0, baocao: 0, danh_sach: [] };
  for (const r of rows) {
    if (r.done || !LOAI.includes(r.kind)) continue;
    ketQua[r.kind] += 1;
    ketQua.tong += 1;
    if (ketQua.danh_sach.length >= TOI_DA_MUC) continue;
    ketQua.danh_sach.push({
      id: r.id,
      loai: r.kind,
      luc: r.at || '',
      ten: r.n || '',
      dia_chi: r.a || '',
      noi_dung: r.t || '',
      nguon: /^#/.test(r.s || '') ? '' : r.s || '',
      lien_he: r.ct || '',
      link_sua: /^\/#\//.test(r.link || '') ? URL_LUMEN + r.link : '',
      link_ban_do: /^https?:\/\//.test(r.map || '') ? r.map : '',
    });
  }
  return ketQua;
}

/**
 * @param {Record<string, any>} env
 * @returns {Promise<Record<string, any> | null>} số đếm theo loại và danh_sach, null khi chưa đọc được
 */
export async function layViecLumen(env) {
  try {
    return tomTat(await goiHopThu(env));
  } catch (loi) {
    ghiLoi('loi_lay_viec_lumen', loi);
    return null;
  }
}

/** Đánh dấu một mục đã xử lý trong hộp thư Lumen VN, trả về danh sách mới hoặc null khi lỗi. */
export async function danhDauXongLumen(env, id) {
  try {
    return tomTat(await goiHopThu(env, `?done=${id}`));
  } catch (loi) {
    ghiLoi('loi_xong_viec_lumen', loi);
    return null;
  }
}
