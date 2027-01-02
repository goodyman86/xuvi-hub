export const TEN_COOKIE_PHIEN = 'xuvihub_session';
const THOI_HAN_PHIEN_NGAN_GIAY = 12 * 60 * 60; // 12 giờ
const THOI_HAN_GHI_NHO_GIAY = 7 * 24 * 60 * 60; // 7 ngày

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Password',
  'Access-Control-Max-Age': '86400',
};

/**
 * Trả phản hồi JSON kèm CORS và tắt cache cho API.
 * @param {unknown} duLieu
 * @param {number} [status=200]
 * @param {Record<string, string>} [extraHeaders]
 */
export function phanHoiJson(duLieu, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(duLieu), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

/**
 * Phản hồi preflight CORS cho yêu cầu OPTIONS.
 * @param {Record<string, string>} [extraHeaders]
 */
export function phanHoiOptions(extraHeaders = {}) {
  return new Response(null, {
    status: 204,
    headers: { ...CORS_HEADERS, ...extraHeaders },
  });
}

/**
 * Header CORS chỉ mở cho các origin trong danh sách, thay cho CORS mở "*" của API chung.
 * @param {Request} request
 * @param {string[]} dsOrigin
 */
export function taoCorsTheoOrigin(request, dsOrigin) {
  const origin = request.headers.get('Origin');
  return {
    'Access-Control-Allow-Origin': dsOrigin.includes(origin) ? origin : dsOrigin[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

/**
 * So sánh chuỗi bí mật theo hằng số thời gian (băm SHA-256 trước để tránh rò độ dài).
 * @param {string} giaTriGuiLen
 * @param {string} giaTriChuan
 */
export async function soSanhAnToan(giaTriGuiLen, giaTriChuan) {
  const boMaHoa = new TextEncoder();
  const [bamGuiLen, bamChuan] = await Promise.all([
    crypto.subtle.digest('SHA-256', boMaHoa.encode(giaTriGuiLen)),
    crypto.subtle.digest('SHA-256', boMaHoa.encode(giaTriChuan)),
  ]);
  return crypto.subtle.timingSafeEqual(bamGuiLen, bamChuan);
}

function maHoaBase64Url(bytes) {
  let chuoi = '';
  for (let i = 0; i < bytes.length; i += 1) {
    chuoi += String.fromCharCode(bytes[i]);
  }
  return btoa(chuoi).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function giaiMaBase64Url(chuoi) {
  const chuan = chuoi.replace(/-/g, '+').replace(/_/g, '/');
  const bu = chuan.length % 4 === 0 ? '' : '='.repeat(4 - (chuan.length % 4));
  const nhiPhan = atob(chuan + bu);
  const bytes = new Uint8Array(nhiPhan.length);
  for (let i = 0; i < nhiPhan.length; i += 1) {
    bytes[i] = nhiPhan.charCodeAt(i);
  }
  return bytes;
}

async function taoKhoaHmac(biMat) {
  const boMaHoa = new TextEncoder();
  return crypto.subtle.importKey(
    'raw',
    boMaHoa.encode(`xuvihub-session:${biMat}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

/**
 * Tạo token phiên đăng nhập được ký bằng HMAC-SHA256.
 * @param {string} taiKhoan
 * @param {string} biMat
 * @param {number} thoiHanGiay
 */
export async function taoTokenPhien(taiKhoan, biMat, thoiHanGiay) {
  const boMaHoa = new TextEncoder();
  const hetHan = Math.floor(Date.now() / 1000) + thoiHanGiay;
  const payload = maHoaBase64Url(boMaHoa.encode(JSON.stringify({ u: taiKhoan, exp: hetHan })));
  const khoa = await taoKhoaHmac(biMat);
  const chuKy = new Uint8Array(await crypto.subtle.sign('HMAC', khoa, boMaHoa.encode(payload)));
  return `${payload}.${maHoaBase64Url(chuKy)}`;
}

/**
 * Xác minh chữ ký và thời hạn của token phiên.
 * @param {string} token
 * @param {string} biMat
 */
async function xacMinhTokenPhien(token, biMat) {
  if (!token || typeof token !== 'string') return null;
  const phan = token.split('.');
  if (phan.length !== 2) return null;

  const [payloadB64, chuKyB64] = phan;
  if (!payloadB64 || !chuKyB64) return null;

  try {
    const boMaHoa = new TextEncoder();
    const khoa = await taoKhoaHmac(biMat);
    const chuKyBytes = giaiMaBase64Url(chuKyB64);
    const hopLe = await crypto.subtle.verify('HMAC', khoa, chuKyBytes, boMaHoa.encode(payloadB64));
    if (!hopLe) return null;

    const payloadJson = new TextDecoder().decode(giaiMaBase64Url(payloadB64));
    const duLieu = JSON.parse(payloadJson);
    const hienTai = Math.floor(Date.now() / 1000);
    if (!duLieu || typeof duLieu.exp !== 'number' || duLieu.exp <= hienTai) {
      return null;
    }
    return duLieu;
  } catch {
    return null;
  }
}

/**
 * Đọc giá trị 1 cookie theo tên từ header Cookie.
 * @param {Request} request
 * @param {string} tenCookie
 */
function docCookie(request, tenCookie) {
  const chuoiCookie = request.headers.get('Cookie');
  if (!chuoiCookie) return '';
  const cacMuc = chuoiCookie.split(';');
  for (const muc of cacMuc) {
    const viTri = muc.indexOf('=');
    if (viTri === -1) continue;
    const ten = muc.slice(0, viTri).trim();
    if (ten === tenCookie) {
      return muc.slice(viTri + 1).trim();
    }
  }
  return '';
}

/**
 * Tạo chuỗi header Set-Cookie cho phiên đăng nhập.
 * @param {string} token
 * @param {Request} request
 * @param {boolean} ghiNho
 */
export function taoHeaderCookieDangNhap(token, request, ghiNho) {
  const laHttps = new URL(request.url).protocol === 'https:';
  const cacThuocTinh = [
    `${TEN_COOKIE_PHIEN}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (laHttps) cacThuocTinh.push('Secure');
  if (ghiNho) cacThuocTinh.push(`Max-Age=${THOI_HAN_GHI_NHO_GIAY}`);
  return cacThuocTinh.join('; ');
}

/**
 * Tạo chuỗi header Set-Cookie để xóa phiên đăng nhập.
 * @param {Request} request
 */
export function taoHeaderCookieDangXuat(request) {
  const laHttps = new URL(request.url).protocol === 'https:';
  const cacThuocTinh = [
    `${TEN_COOKIE_PHIEN}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (laHttps) cacThuocTinh.push('Secure');
  return cacThuocTinh.join('; ');
}

export function layThoiHanPhienGiay(ghiNho) {
  return ghiNho ? THOI_HAN_GHI_NHO_GIAY : THOI_HAN_PHIEN_NGAN_GIAY;
}

/**
 * Lấy tài khoản quản trị chuẩn (mặc định là "admin" nếu chưa đặt ADMIN_USERNAME).
 * @param {{ ADMIN_USERNAME?: string }} env
 */
export function layTaiKhoanAdmin(env) {
  const ten = typeof env.ADMIN_USERNAME === 'string' ? env.ADMIN_USERNAME.trim() : '';
  return ten || 'admin';
}

/**
 * Lấy mật khẩu quản trị từ header Authorization (Bearer) hoặc X-Admin-Password.
 * @param {Request} request
 */
function layMatKhauTuHeader(request) {
  const authHeader = request.headers.get('Authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const headerRieng = request.headers.get('X-Admin-Password');
  return headerRieng ? headerRieng.trim() : '';
}

/**
 * Xác thực quyền truy cập qua HttpOnly session cookie hoặc header mật khẩu.
 * Trả về null nếu hợp lệ, hoặc Response lỗi (401/500) nếu không hợp lệ.
 * @param {Request} request
 * @param {{ ADMIN_PASSWORD?: string }} env
 */
export async function kiemTraQuyenAdmin(request, env) {
  const matKhauHeThong = typeof env.ADMIN_PASSWORD === 'string' ? env.ADMIN_PASSWORD : '';
  if (!matKhauHeThong) {
    return phanHoiJson(
      { ok: false, error: 'Chưa cấu hình biến môi trường ADMIN_PASSWORD trên Worker.' },
      500
    );
  }

  // 1. Ưu tiên kiểm tra cookie phiên HttpOnly
  const tokenCookie = docCookie(request, TEN_COOKIE_PHIEN);
  if (tokenCookie) {
    const phien = await xacMinhTokenPhien(tokenCookie, matKhauHeThong);
    if (phien) return null;
  }

  // 2. Dự phòng cho gọi API trực tiếp bằng Authorization / X-Admin-Password
  const matKhauHeader = layMatKhauTuHeader(request);
  if (matKhauHeader) {
    const hopLe = await soSanhAnToan(matKhauHeader, matKhauHeThong);
    if (hopLe) return null;
    return phanHoiJson({ ok: false, error: 'Mật khẩu không đúng.' }, 401);
  }

  return phanHoiJson({ ok: false, error: 'Vui lòng đăng nhập để xem dữ liệu.' }, 401);
}
