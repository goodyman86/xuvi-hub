/**
 * Số người đang xem của SignVN và Lumen VN, đọc thẳng từ bộ đếm (Durable Object) của từng app.
 * Chỉ đọc, không cộng thêm lượt nào. Numi lấy riêng từ trang Hộp thư (don-numi.js).
 */
const HAN_CHO_MS = 3000;

/** Mỗi app một cách đọc, khóa là id dự án trên hub. */
const CACH_DOC = {
  signvn: async (env) => {
    const boDem = env.DEM_SIGNVN;
    return (await boDem.get(boDem.idFromName('signvn')).stats()).now;
  },
  lumenvn: async (env) => {
    const boDem = env.DEM_LUMEN;
    // Không gửi mã phiên (sid) nên bộ đếm chỉ trả số, không tính hub là một người xem
    const phanHoi = await boDem.get(boDem.idFromName('all')).fetch('https://do/');
    return (await phanHoi.json()).n;
  },
};

/**
 * @param {Record<string, any>} env
 * @returns {Promise<Record<string, number | null>>} null khi chưa đọc được, để thẻ ẩn số thay vì hiện sai
 */
export async function layDangXem(env) {
  const cacDong = await Promise.all(
    Object.entries(CACH_DOC).map(async ([id, doc]) => {
      let henGio;
      try {
        const so = await Promise.race([
          doc(env),
          new Promise((_, tuChoi) => {
            henGio = setTimeout(() => tuChoi(new Error('Quá hạn chờ')), HAN_CHO_MS);
          }),
        ]);
        return [id, Number.isInteger(so) && so >= 0 ? so : null];
      } catch (loi) {
        console.error(
          JSON.stringify({
            message: 'loi_lay_dang_xem',
            du_an: id,
            error: loi instanceof Error ? loi.message : String(loi),
          })
        );
        return [id, null];
      } finally {
        clearTimeout(henGio);
      }
    })
  );
  return Object.fromEntries(cacDong);
}
