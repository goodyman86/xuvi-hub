/**
 * Số liệu EngForKid (English for Kids Ms Phượng) trên XuVi Hub: đọc số gộp từ app quản lý english-center-crm qua
 * service binding ENGFORKID (entrypoint HubSoLieu). Chỉ đọc, không có khoá hay địa chỉ nào nằm trên hub.
 * EngForKid không nằm trong DANH_SACH_DU_AN vì không đếm lượt xem và góp ý qua hub như 3 app kia.
 */
const THONG_TIN = {
  ten: 'EngForKid',
  ten_day_du: 'EngForKid · English for Kids Ms Phượng',
  url: 'https://engforkid.com',
};
const HAN_CHO_MS = 12_000;

/** @param {Record<string, any>} env */
export async function layDuLieuEngForKid(env) {
  let henGio;
  try {
    if (!env.ENGFORKID) throw new Error('Chưa nối với app quản lý');
    const kq = await Promise.race([
      env.ENGFORKID.laySoLieu(),
      new Promise((_, loi) => {
        henGio = setTimeout(() => loi(new Error('App quản lý trả lời quá lâu')), HAN_CHO_MS);
      }),
    ]);
    if (!kq?.ok) throw new Error(kq?.loi || 'App quản lý không trả số liệu');
    return { ...kq.so_lieu, ...THONG_TIN, ok: true };
  } catch (loi) {
    const chu = loi instanceof Error ? loi.message : String(loi);
    console.error(JSON.stringify({ message: 'loi_so_lieu_engforkid', error: chu }));
    return { ...THONG_TIN, ok: false, loi: chu };
  } finally {
    clearTimeout(henGio);
  }
}
