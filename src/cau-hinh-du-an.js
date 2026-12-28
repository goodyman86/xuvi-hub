/**
 * Danh sách dự án duy nhất của XuVi Hub.
 * Muốn thêm dự án thứ 4, 5 sau này: chỉ cần thêm đúng 1 dòng mới vào mảng bên dưới.
 * Backend, thẻ dự án và bộ lọc góp ý sẽ tự động cập nhật theo mảng này.
 */
export const DANH_SACH_DU_AN = [
  {
    id: 'numi',
    ten: 'Numi',
    url: 'https://numi.goodyman86-a14.workers.dev',
    mau: '#7C5CFA',
  },
  {
    id: 'signvn',
    ten: 'SignVN',
    url: 'https://signvn.goodyman86-a14.workers.dev/',
    mau: '#E07A22',
  },
  {
    id: 'lumenvn',
    ten: 'Lumen VN',
    url: 'https://gio-le.goodyman86-a14.workers.dev/#/',
    mau: '#2B6CB0',
  },
];

export const TRANG_THAI_GOP_Y = ['moi', 'dang_ngo', 'xong'];

/**
 * Tìm dự án theo mã id.
 * @param {string} projectId
 */
export function timDuAnTheoId(projectId) {
  if (typeof projectId !== 'string') return null;
  const maChuan = projectId.trim();
  return DANH_SACH_DU_AN.find((duAn) => duAn.id === maChuan) ?? null;
}
