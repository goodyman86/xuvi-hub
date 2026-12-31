/**
 * Số liệu EngForKid (English for Kids Ms Phượng) trên XuVi Hub.
 * Đang là SỐ MẪU chép từ app quản lý ngày 31/12/2026, chưa nối API thật.
 * Khi nối nguồn thật: chỉ cần thay thân hàm layDuLieuEngForKid, giữ nguyên tên các trường.
 * EngForKid không nằm trong DANH_SACH_DU_AN vì không đếm lượt xem và góp ý qua hub như 3 app kia.
 */
const SO_LIEU_MAU = {
  la_so_mau: true,
  ten: 'EngForKid',
  ten_day_du: 'EngForKid · English for Kids Ms Phượng',
  url: 'https://engforkid.com',
  tong_hoc_vien: 17,
  dang_hoc: 12,
  da_nghi: 4,
  ly_do_nghi_nhieu_nhat: null,
  chua_dong_hoc_phi: 1,
  sap_het_buoi: 1,
  tong_doanh_thu: null, // số đồng, null là chưa có nguồn
  ty_le_diem_danh: 55,
  truy_cap: { tong: 5465, hom_nay: 63 },
  dang_ky_hoc_thu: { tong: 5, hom_nay: 0 },
  tra_cuu_feedback: { tong: 709, hom_nay: 3 },
  theo_lop: [
    { nhan: 'Beginners', so: 6 },
    { nhan: 'Movers', so: 3 },
    { nhan: 'Starters', so: 3 },
    { nhan: 'Practice Flyers', so: 1 },
  ],
  theo_tinh_trang: [
    { nhan: 'Đang học', so: 12 },
    { nhan: 'Chờ xếp lớp', so: 1 },
    { nhan: 'Đã nghỉ', so: 4 },
  ],
  theo_hoc_phi: [
    { nhan: 'Đã đóng', so: 16 },
    { nhan: 'Chưa đóng', so: 1 },
  ],
};

export async function layDuLieuEngForKid() {
  return structuredClone(SO_LIEU_MAU);
}
