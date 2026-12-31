/**
 * Bù góp ý SignVN còn thiếu trên hub: đọc Hộp thư SignVN (Durable Object HopThu, 300 thư mới nhất) rồi chép vào bảng gop_y.
 * Bình thường trình duyệt của khách tự gửi thêm một bản về hub (theo-doi.js); bản đó có thể không tới, và không có trước 29/12/2026.
 * Chỉ đọc hộp thư, không xóa hay sửa gì bên SignVN.
 */
import { choCoHan } from './dang-xem.js';

const CHO_BAN_CUA_TRINH_DUYET_MS = 10 * 60 * 1000; // thư mới hơn mốc này thì chờ trình duyệt gửi trước
const LECH_TOI_DA_GIAY = 300; // cùng nội dung, lệch giờ trong khoảng này là một thư

/**
 * @param {Record<string, any>} env
 * @returns {Promise<{ tong: number, may_thu: number, vua_bu: number } | null>} null khi chưa đọc được
 */
export async function buGopYSignVN(env, bayGio = Date.now()) {
  try {
    const hopThu = env.HOP_THU_SIGNVN;
    const cacThu = await choCoHan(hopThu.get(hopThu.idFromName('signvn')).list());
    const tomTat = {
      tong: cacThu.length,
      may_thu: cacThu.filter((r) => r.nguon !== 'nguoi').length,
      vua_bu: 0,
    };
    const canXet = cacThu.filter(
      (r) => r.nguon === 'nguoi' && r.t && bayGio - Date.parse(r.luc) > CHO_BAN_CUA_TRINH_DUYET_MS
    );
    if (!canXet.length) return tomTat;

    // Một câu lệnh cho mỗi thư, tự bỏ qua khi hub đã có, nên hai lượt tải cùng lúc cũng không chép trùng
    const chen = env.DB.prepare(
      `INSERT INTO gop_y (project_id, noi_dung, lien_he, trang_thai, created_at)
       SELECT 'signvn', ?1, ?2, 'moi', ?3
       WHERE NOT EXISTS (
         SELECT 1 FROM gop_y
         WHERE project_id = 'signvn' AND noi_dung = ?1
           AND ABS(unixepoch(created_at) - unixepoch(?3)) <= ${LECH_TOI_DA_GIAY}
       )`
    );
    const ketQua = await env.DB.batch(
      canXet
        .reverse()
        .map((r) =>
          chen.bind(
            r.ma ? `[${r.ma}] ${r.t}` : r.t,
            r.ct || '',
            new Date(r.luc).toISOString().slice(0, 19).replace('T', ' ')
          )
        )
    );
    tomTat.vua_bu = ketQua.reduce((tong, kq) => tong + (kq.meta?.changes || 0), 0);
    return tomTat;
  } catch (loi) {
    console.error(
      JSON.stringify({
        message: 'loi_bu_gop_y_signvn',
        error: loi instanceof Error ? loi.message : String(loi),
      })
    );
    return null;
  }
}
