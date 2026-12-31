/**
 * Số người đang xem và tổng phiên ở lại từ 2 phút của SignVN và Lumen VN, đọc thẳng từ bộ đếm (Durable Object) của từng app.
 * Chỉ đọc, không cộng thêm lượt nào. Numi lấy riêng từ trang Hộp thư (don-numi.js).
 */
const HAN_CHO_MS = 3000;

/** Mỗi app một cách đọc, khóa là id dự án trên hub. */
const CACH_DOC = {
  signvn: async (env) => {
    const boDem = env.DEM_SIGNVN;
    const { now, total } = await boDem.get(boDem.idFromName('signvn')).stats();
    return { dang_xem: now, phien_o_lai: total };
  },
  lumenvn: async (env) => {
    const boDem = env.DEM_LUMEN;
    // Không gửi mã phiên (sid) nên bộ đếm chỉ trả số, không tính hub là một người xem
    const phanHoi = await boDem.get(boDem.idFromName('all')).fetch('https://do/');
    const { n, total } = await phanHoi.json();
    return { dang_xem: n, phien_o_lai: total };
  },
};

/**
 * Chờ tối đa 3 giây, để một app chậm không làm treo cả trang tổng quan.
 * @template T
 * @param {Promise<T>} viec
 * @returns {Promise<T>}
 */
export function choCoHan(viec) {
  let henGio;
  const quaHan = new Promise((_, tuChoi) => {
    henGio = setTimeout(() => tuChoi(new Error('Quá hạn chờ')), HAN_CHO_MS);
  });
  return Promise.race([viec, quaHan]).finally(() => clearTimeout(henGio));
}

const soHopLe = (so) => (Number.isInteger(so) && so >= 0 ? so : null);

/**
 * @param {Record<string, any>} env
 * @returns {Promise<Record<string, { dang_xem: number | null, phien_o_lai: number | null }>>} null khi chưa đọc được, để thẻ ẩn số thay vì hiện sai
 */
export async function layDangXem(env) {
  const cacDong = await Promise.all(
    Object.entries(CACH_DOC).map(async ([id, doc]) => {
      try {
        const kq = await choCoHan(doc(env));
        return [id, { dang_xem: soHopLe(kq.dang_xem), phien_o_lai: soHopLe(kq.phien_o_lai) }];
      } catch (loi) {
        console.error(
          JSON.stringify({
            message: 'loi_lay_dang_xem',
            du_an: id,
            error: loi instanceof Error ? loi.message : String(loi),
          })
        );
        return [id, { dang_xem: null, phien_o_lai: null }];
      }
    })
  );
  return Object.fromEntries(cacDong);
}
