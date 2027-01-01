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
    mau: '#6D28D9',
    mau_nhat: '#F5F3FF',
  },
  {
    id: 'signvn',
    ten: 'SignVN',
    url: 'https://signvn.goodyman86-a14.workers.dev/',
    mau: '#0B57D0',
    mau_nhat: '#EFF6FF',
  },
  {
    id: 'lumenvn',
    ma_chia_se: 'lumen', // mã ngắn app gửi lên /api/track-share, khác id trên hub
    ten: 'Lumen VN',
    url: 'https://gio-le.goodyman86-a14.workers.dev/#/',
    mau: '#B45309',
    mau_nhat: '#FEF3C7',
  },
];

/**
 * Web chỉ gửi lượt chia sẻ về hub, không đếm lượt xem và góp ý qua hub nên không nằm trong DANH_SACH_DU_AN.
 */
export const DANH_SACH_CHIA_SE = [...DANH_SACH_DU_AN, { id: 'engforkid', url: 'https://engforkid.com' }];

/** Trang được gửi nhịp "đang xem" của EngForKid, theo Origin. */
export const NOI_THEO_ORIGIN = {
  'https://engforkid.com': 'web',
  'https://admin.engforkid.com': 'app',
};

export const LOAI_SU_KIEN_CHIA_SE = ['share_click', 'share_open', 'app_install'];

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

/**
 * Mã dự án lưu trong bảng su_kien_chia_se (mặc định trùng id).
 * @param {{ id: string, ma_chia_se?: string }} duAn
 */
export function layMaChiaSe(duAn) {
  return duAn.ma_chia_se ?? duAn.id;
}

/**
 * Tìm dự án theo mã app gửi lên /api/track-share, nhận cả mã ngắn lẫn id trên hub.
 * @param {unknown} ma
 */
export function timDuAnTheoMaChiaSe(ma) {
  if (typeof ma !== 'string') return null;
  const maChuan = ma.trim();
  return DANH_SACH_CHIA_SE.find((duAn) => layMaChiaSe(duAn) === maChuan || duAn.id === maChuan) ?? null;
}

/**
 * Origin của các app được phép gọi /api/track-share từ trình duyệt.
 */
export const ORIGIN_CAC_APP = DANH_SACH_CHIA_SE.map((duAn) => new URL(duAn.url).origin);
