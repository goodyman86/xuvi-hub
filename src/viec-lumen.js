/**
 * Số mục chưa xử lý trong hộp thư "Gửi bổ sung" của Lumen VN (Durable Object Inbox, 500 mục gần nhất).
 * Chỉ đếm, không trả nội dung hay liên hệ của người gửi. Góp ý (kind "gopy") bỏ qua vì hub đã nhận riêng.
 */
import { choCoHan } from './dang-xem.js';

const LOAI = ['them', 'sua', 'loi', 'baocao'];

/**
 * @param {Record<string, any>} env
 * @returns {Promise<{ tong: number, them: number, sua: number, loi: number, baocao: number } | null>} null khi chưa đọc được
 */
export async function layViecLumen(env) {
  try {
    const hopThu = env.HOP_THU_LUMEN;
    const phanHoi = await choCoHan(hopThu.get(hopThu.idFromName('all')).fetch('https://do/'));
    const { rows } = await choCoHan(phanHoi.json());
    const dem = { tong: 0, them: 0, sua: 0, loi: 0, baocao: 0 };
    for (const { kind, done } of rows) {
      if (done || !LOAI.includes(kind)) continue;
      dem[kind] += 1;
      dem.tong += 1;
    }
    return dem;
  } catch (loi) {
    console.error(
      JSON.stringify({
        message: 'loi_lay_viec_lumen',
        error: loi instanceof Error ? loi.message : String(loi),
      })
    );
    return null;
  }
}
