/**
 * Module gửi Web Push Notification trực tiếp (RFC 8291 aes128gcm + RFC 8292 VAPID ES256)
 * sử dụng thuần Web Crypto API (không phụ thuộc thư viện ngoài) và lưu đăng ký trên Supabase.
 */

export const SUPABASE_URL_MAC_DINH = 'https://wquagaeuucxpqenftwcd.supabase.co';
export const TEN_BANG_PUSH_MAC_DINH = 'xuvihub_push_subscriptions';
export const VAPID_SUBJECT_MAC_DINH = 'mailto:goodyman86@gmail.com';

export const ICON_THEO_DU_AN = {
  numi: '/logo-du-an/numi.png',
  engforkid: '/logo-du-an/engforkid.png',
  signvn: '/logo-du-an/signvn.png',
  lumenvn: '/logo-du-an/lumenvn.png',
  lumen: '/logo-du-an/lumenvn.png',
  hub: '/icon-192.png',
};

const MAY_CHU_DAY_HOP_LE =
  /^(?:[a-z0-9-]+\.)*(?:push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
const BO_MA_HOA_UTF8 = new TextEncoder();
const DO_DAI_PAYLOAD_TOI_DA_BYTE = 3600;
const HAN_GOI_PUSH_MS = 10_000;
const HAN_GOI_SUPABASE_MS = 10_000;

/**
 * Mã hóa Uint8Array/ArrayBuffer sang chuỗi base64url (không dùng spread để tránh tràn stack).
 * @param {ArrayBuffer | Uint8Array} duLieu
 */
export function maHoaBase64Url(duLieu) {
  const bytes = duLieu instanceof Uint8Array ? duLieu : new Uint8Array(duLieu);
  let chuoi = '';
  for (let i = 0; i < bytes.length; i += 1) {
    chuoi += String.fromCharCode(bytes[i]);
  }
  return btoa(chuoi).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Giải mã chuỗi base64url sang Uint8Array.
 * @param {string} chuoi
 */
export function giaiMaBase64Url(chuoi) {
  const chuan = String(chuoi || '').replace(/-/g, '+').replace(/_/g, '/');
  const bu = chuan.length % 4 === 0 ? '' : '='.repeat(4 - (chuan.length % 4));
  const nhiPhan = atob(chuan + bu);
  const bytes = new Uint8Array(nhiPhan.length);
  for (let i = 0; i < nhiPhan.length; i += 1) {
    bytes[i] = nhiPhan.charCodeAt(i);
  }
  return bytes;
}

function noiMangBytes(...cacMang) {
  let tong = 0;
  for (const mang of cacMang) tong += mang.length;
  const ketQua = new Uint8Array(tong);
  let viTri = 0;
  for (const mang of cacMang) {
    ketQua.set(mang, viTri);
    viTri += mang.length;
  }
  return ketQua;
}

function lamSachChuoi(giaTri, toiDa) {
  return String(giaTri ?? '')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, toiDa);
}

/**
 * Đảm bảo URL mở khi nhấn thông báo luôn là đường dẫn nội bộ hợp lệ của Hub.
 * @param {unknown} url
 */
export function anToanUrlNoiBo(url) {
  const chuoi = String(url ?? '').trim();
  if (!chuoi.startsWith('/') || chuoi.startsWith('//')) return '/';
  return chuoi.slice(0, 300);
}

/**
 * Kiểm tra endpoint Web Push có thuộc các nhà cung cấp hợp lệ (Apple, Google, Mozilla, Microsoft).
 * @param {unknown} endpoint
 */
export function laEndpointHopLe(endpoint) {
  if (typeof endpoint !== 'string') return false;
  const chuoi = endpoint.trim();
  if (!chuoi || chuoi.length > 1000) return false;
  try {
    const parsed = new URL(chuoi);
    if (parsed.protocol !== 'https:' || parsed.port) return false;
    return MAY_CHU_DAY_HOP_LE.test(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Suy ra nhãn thiết bị gọn nhẹ từ User-Agent khi client không gửi device_label.
 * @param {string} [userAgent='']
 */
export function suyNhanThietBi(userAgent = '') {
  const ua = String(userAgent || '');
  let heDieuHanh = '';
  if (/iPhone/i.test(ua)) heDieuHanh = 'iPhone';
  else if (/iPad/i.test(ua)) heDieuHanh = 'iPad';
  else if (/Android/i.test(ua)) heDieuHanh = 'Android';
  else if (/Macintosh|Mac OS X/i.test(ua)) heDieuHanh = 'macOS';
  else if (/Windows/i.test(ua)) heDieuHanh = 'Windows';
  else if (/Linux/i.test(ua)) heDieuHanh = 'Linux';

  let trinhDuyet = '';
  if (/Edg\//i.test(ua)) trinhDuyet = 'Edge';
  else if (/CriOS|Chrome\//i.test(ua) && !/OPR\//i.test(ua)) trinhDuyet = 'Chrome';
  else if (/FxiOS|Firefox\//i.test(ua)) trinhDuyet = 'Firefox';
  else if (/Safari\//i.test(ua)) trinhDuyet = 'Safari';

  if (heDieuHanh && trinhDuyet) return `${heDieuHanh} · ${trinhDuyet}`;
  return heDieuHanh || trinhDuyet || 'Trình duyệt web';
}

/**
 * Chuẩn hóa và kiểm tra dữ liệu đăng ký Push từ client.
 * Chấp nhận: { endpoint, keys: { p256dh, auth } }, { subscription: { endpoint, keys } }, hoặc { endpoint, p256dh, auth }.
 * @param {Record<string, any> | null} body
 * @param {string} [userAgent='']
 */
export function chuanHoaDangKyPush(body, userAgent = '') {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Dữ liệu đăng ký thông báo không hợp lệ.' };
  }

  const nguon =
    body.subscription && typeof body.subscription === 'object' ? body.subscription : body;
  const endpoint = typeof nguon.endpoint === 'string' ? nguon.endpoint.trim() : '';
  if (!laEndpointHopLe(endpoint)) {
    return { ok: false, error: 'Địa chỉ endpoint thông báo không hợp lệ.' };
  }

  const khoa = nguon.keys && typeof nguon.keys === 'object' ? nguon.keys : nguon;
  const p256dh = typeof khoa.p256dh === 'string' ? khoa.p256dh.trim() : '';
  const auth = typeof khoa.auth === 'string' ? khoa.auth.trim() : '';

  try {
    const p256dhBytes = giaiMaBase64Url(p256dh);
    const authBytes = giaiMaBase64Url(auth);
    if (p256dhBytes.length !== 65 || p256dhBytes[0] !== 4 || authBytes.length !== 16) {
      return { ok: false, error: 'Khóa mã hóa p256dh hoặc auth chưa đúng định dạng Web Push.' };
    }
  } catch {
    return { ok: false, error: 'Khóa mã hóa p256dh hoặc auth không giải mã được.' };
  }

  const nhanGuiLen = lamSachChuoi(body.device_label || nguon.device_label || '', 120);
  const deviceLabel = nhanGuiLen || suyNhanThietBi(userAgent);

  return {
    ok: true,
    subscription: {
      endpoint,
      p256dh,
      auth,
      device_label: deviceLabel,
    },
  };
}

export function coCauHinhSupabasePush(env) {
  return Boolean(typeof env?.SUPABASE_SERVICE_ROLE_KEY === 'string' && env.SUPABASE_SERVICE_ROLE_KEY.trim());
}

export function coCauHinhPush(env) {
  return Boolean(
    coCauHinhSupabasePush(env) &&
      typeof env?.VAPID_PUBLIC_KEY === 'string' &&
      env.VAPID_PUBLIC_KEY.trim() &&
      typeof env?.VAPID_PRIVATE_KEY === 'string' &&
      env.VAPID_PRIVATE_KEY.trim()
  );
}

function layTenBangPush(env) {
  const tuyChinh = typeof env?.SUPABASE_PUSH_TABLE === 'string' ? env.SUPABASE_PUSH_TABLE.trim() : '';
  if (tuyChinh && /^[a-zA-Z0-9_]+$/.test(tuyChinh)) return tuyChinh;
  return TEN_BANG_PUSH_MAC_DINH;
}

function layCauHinhSupabase(env) {
  const baseUrl = (
    typeof env?.SUPABASE_URL === 'string' && env.SUPABASE_URL.trim()
      ? env.SUPABASE_URL.trim()
      : SUPABASE_URL_MAC_DINH
  ).replace(/\/+$/, '');
  const apiKey =
    typeof env?.SUPABASE_SERVICE_ROLE_KEY === 'string' ? env.SUPABASE_SERVICE_ROLE_KEY.trim() : '';
  return { baseUrl, apiKey, bang: layTenBangPush(env) };
}

function goiSupabasePush(env, duongDan, init = {}, fetchImpl = fetch) {
  const { baseUrl, apiKey } = layCauHinhSupabase(env);
  const headers = new Headers(init.headers || {});
  headers.set('apikey', apiKey);
  // Khóa dạng mới sb_secret_ không dùng kèm Bearer JWT
  if (apiKey && !apiKey.startsWith('sb_secret_')) {
    headers.set('Authorization', `Bearer ${apiKey}`);
  }
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }

  return fetchImpl(`${baseUrl}${duongDan}`, {
    ...init,
    headers,
    signal: AbortSignal.timeout(HAN_GOI_SUPABASE_MS),
  });
}

async function danXuatHkdf(salt, ikm, info, doDaiByte) {
  const khoa = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info },
    khoa,
    doDaiByte * 8
  );
  return new Uint8Array(bits);
}

/**
 * Mã hóa payload Web Push theo chuẩn RFC 8291 (aes128gcm).
 * @param {{ p256dh: string, auth: string }} sub
 * @param {string} text
 * @returns {Promise<Uint8Array>}
 */
export async function maHoaPayloadWebPush(sub, text) {
  const uaPublic = giaiMaBase64Url(sub.p256dh);
  const authSecret = giaiMaBase64Url(sub.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4 || authSecret.length !== 16) {
    throw new Error('Khóa subscription Web Push không hợp lệ.');
  }

  const thietLapEc = { name: 'ECDH', namedCurve: 'P-256' };
  const capKhoaMay = await crypto.subtle.generateKey(thietLapEc, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', capKhoaMay.publicKey));
  const khoaPublicClient = await crypto.subtle.importKey('raw', uaPublic, thietLapEc, false, []);
  const biMatChung = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: khoaPublicClient }, capKhoaMay.privateKey, 256)
  );

  const infoIkm = noiMangBytes(BO_MA_HOA_UTF8.encode('WebPush: info\0'), uaPublic, asPublic);
  const ikm = await danXuatHkdf(authSecret, biMatChung, infoIkm, 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await danXuatHkdf(salt, ikm, BO_MA_HOA_UTF8.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await danXuatHkdf(salt, ikm, BO_MA_HOA_UTF8.encode('Content-Encoding: nonce\0'), 12);

  const khoaAes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const banRo = noiMangBytes(BO_MA_HOA_UTF8.encode(text), new Uint8Array([2]));
  const banMa = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, khoaAes, banRo)
  );

  // Header RFC 8291: salt (16B) || rs=4096 (4B BE) || idlen=65 (1B) || keyid/asPublic (65B)
  const header = noiMangBytes(salt, new Uint8Array([0, 0, 16, 0, asPublic.length]), asPublic);
  return noiMangBytes(header, banMa);
}

/**
 * Tạo header Authorization theo chuẩn VAPID (RFC 8292, ES256).
 * @param {{ VAPID_PUBLIC_KEY?: string, VAPID_PRIVATE_KEY?: string, VAPID_SUBJECT?: string }} env
 * @param {string} endpoint
 * @param {number} [nowMs]
 */
export async function taoHeaderVapid(env, endpoint, nowMs = Date.now()) {
  const pubB64 = String(env?.VAPID_PUBLIC_KEY || '').trim();
  const privB64 = String(env?.VAPID_PRIVATE_KEY || '').trim();
  const pubRaw = giaiMaBase64Url(pubB64);
  const privRaw = giaiMaBase64Url(privB64);
  if (pubRaw.length !== 65 || pubRaw[0] !== 4 || privRaw.length !== 32) {
    throw new Error('Cặp khóa VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY không đúng định dạng P-256.');
  }

  const jwk = {
    kty: 'EC',
    crv: 'P-256',
    x: maHoaBase64Url(pubRaw.slice(1, 33)),
    y: maHoaBase64Url(pubRaw.slice(33, 65)),
    d: maHoaBase64Url(privRaw),
    ext: true,
  };
  const khoaKy = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  const sub =
    typeof env?.VAPID_SUBJECT === 'string' && env.VAPID_SUBJECT.trim()
      ? env.VAPID_SUBJECT.trim()
      : VAPID_SUBJECT_MAC_DINH;
  const maHoaPhan = (obj) => maHoaBase64Url(BO_MA_HOA_UTF8.encode(JSON.stringify(obj)));
  const noiDungKy = `${maHoaPhan({ typ: 'JWT', alg: 'ES256' })}.${maHoaPhan({
    aud: new URL(endpoint).origin,
    exp: Math.floor(nowMs / 1000) + 12 * 3600,
    sub,
  })}`;
  const chuKy = new Uint8Array(
    await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, khoaKy, BO_MA_HOA_UTF8.encode(noiDungKy))
  );
  return `vapid t=${noiDungKy}.${maHoaBase64Url(chuKy)}, k=${pubB64}`;
}

function dongGoiPayloadWebPush({ title, body, url, tag, icon, duAn }) {
  const iconChon = icon || ICON_THEO_DU_AN[duAn] || ICON_THEO_DU_AN.hub;
  const goiTin = {
    title: lamSachChuoi(title || 'XuVi Hub', 120) || 'XuVi Hub',
    body: String(body ?? '').replace(/\u0000/g, '').trim().slice(0, 600),
    url: anToanUrlNoiBo(url),
    tag: lamSachChuoi(tag || '', 80),
    icon: iconChon,
  };

  let chuoi = JSON.stringify(goiTin);
  // Cắt dần nội dung để luôn nằm gọn trong 1 record aes128gcm 4096 byte
  while (BO_MA_HOA_UTF8.encode(chuoi).length > DO_DAI_PAYLOAD_TOI_DA_BYTE && goiTin.body.length > 0) {
    goiTin.body = goiTin.body.slice(0, Math.max(0, goiTin.body.length - 80)).trimEnd() + '…';
    chuoi = JSON.stringify(goiTin);
    if (goiTin.body === '…') {
      goiTin.body = '';
      chuoi = JSON.stringify(goiTin);
      break;
    }
  }
  return chuoi;
}

/**
 * Lưu hoặc cập nhật một subscription lên Supabase.
 * @param {Record<string, any>} env
 * @param {{ endpoint: string, p256dh: string, auth: string, device_label?: string }} sub
 * @param {typeof fetch} [fetchImpl=fetch]
 */
export async function luuDangKyPush(env, sub, fetchImpl = fetch) {
  if (!coCauHinhSupabasePush(env)) {
    return { ok: false, status: 503, error: 'Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY trên Worker.' };
  }

  const { bang } = layCauHinhSupabase(env);
  const dong = {
    endpoint: sub.endpoint,
    p256dh: sub.p256dh,
    auth: sub.auth,
    device_label: lamSachChuoi(sub.device_label || '', 120),
    updated_at: new Date().toISOString(),
  };

  try {
    const phanHoi = await goiSupabasePush(
      env,
      `/rest/v1/${bang}?on_conflict=endpoint`,
      {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(dong),
      },
      fetchImpl
    );
    if (!phanHoi.ok) {
      console.error(
        JSON.stringify({
          message: 'loi_luu_dang_ky_push',
          status: phanHoi.status,
        })
      );
      return { ok: false, status: 502, error: 'Chưa lưu được đăng ký thông báo lên Supabase.' };
    }
    return { ok: true, status: 200 };
  } catch (loi) {
    console.error(
      JSON.stringify({
        message: 'loi_luu_dang_ky_push',
        error: loi instanceof Error ? loi.message : String(loi),
      })
    );
    return { ok: false, status: 502, error: 'Lỗi kết nối khi lưu đăng ký thông báo lên Supabase.' };
  }
}

/**
 * Xóa một subscription khỏi Supabase theo endpoint.
 * @param {Record<string, any>} env
 * @param {string} endpoint
 * @param {typeof fetch} [fetchImpl=fetch]
 */
export async function xoaDangKyPush(env, endpoint, fetchImpl = fetch) {
  if (!coCauHinhSupabasePush(env)) {
    return { ok: false, status: 503, error: 'Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY trên Worker.' };
  }

  const { bang } = layCauHinhSupabase(env);
  try {
    const phanHoi = await goiSupabasePush(
      env,
      `/rest/v1/${bang}?endpoint=eq.${encodeURIComponent(endpoint)}`,
      { method: 'DELETE' },
      fetchImpl
    );
    if (!phanHoi.ok && phanHoi.status !== 404) {
      console.error(
        JSON.stringify({
          message: 'loi_xoa_dang_ky_push',
          status: phanHoi.status,
        })
      );
      return { ok: false, status: 502, error: 'Chưa xóa được đăng ký thông báo trên Supabase.' };
    }
    return { ok: true, status: 200 };
  } catch (loi) {
    console.error(
      JSON.stringify({
        message: 'loi_xoa_dang_ky_push',
        error: loi instanceof Error ? loi.message : String(loi),
      })
    );
    return { ok: false, status: 502, error: 'Lỗi kết nối khi xóa đăng ký thông báo trên Supabase.' };
  }
}

/**
 * Lấy danh sách subscription đang hoạt động từ Supabase.
 * @param {Record<string, any>} env
 * @param {typeof fetch} [fetchImpl=fetch]
 * @returns {Promise<Array<{ endpoint: string, p256dh: string, auth: string, device_label?: string, created_at?: string }>>}
 */
export async function layDanhSachDangKyPush(env, fetchImpl = fetch) {
  if (!coCauHinhSupabasePush(env)) return [];

  const { bang } = layCauHinhSupabase(env);
  try {
    const phanHoi = await goiSupabasePush(
      env,
      `/rest/v1/${bang}?select=endpoint,p256dh,auth,device_label,created_at&order=id.asc&limit=100`,
      { method: 'GET' },
      fetchImpl
    );
    if (!phanHoi.ok) {
      console.error(
        JSON.stringify({
          message: 'loi_lay_dang_ky_push',
          status: phanHoi.status,
        })
      );
      return [];
    }
    const duLieu = await phanHoi.json().catch(() => []);
    if (!Array.isArray(duLieu)) return [];
    return duLieu.filter((dong) => dong && laEndpointHopLe(dong.endpoint) && dong.p256dh && dong.auth);
  } catch (loi) {
    console.error(
      JSON.stringify({
        message: 'loi_lay_dang_ky_push',
        error: loi instanceof Error ? loi.message : String(loi),
      })
    );
    return [];
  }
}

async function guiMotThietBi(env, sub, payloadJson, { ttl, urgency, fetchImpl, khongChoThuLai }) {
  let maHttp = 0;
  for (let lan = 0; lan < 2; lan += 1) {
    try {
      const body = await maHoaPayloadWebPush(sub, payloadJson);
      const authorization = await taoHeaderVapid(env, sub.endpoint);
      const phanHoi = await fetchImpl(sub.endpoint, {
        method: 'POST',
        body,
        headers: {
          Authorization: authorization,
          'Content-Encoding': 'aes128gcm',
          'Content-Type': 'application/octet-stream',
          TTL: String(ttl),
          Urgency: urgency,
        },
        signal: AbortSignal.timeout(HAN_GOI_PUSH_MS),
      });
      maHttp = phanHoi.status;
    } catch {
      maHttp = 0;
    }
    if (maHttp && maHttp !== 429 && maHttp < 500) break;
    if (lan === 0 && !khongChoThuLai) {
      await new Promise((xong) => setTimeout(xong, 500));
    }
  }
  return maHttp;
}

/**
 * Gửi một thông báo Web Push tới tất cả thiết bị đã đăng ký (hoặc 1 endpoint chỉ định).
 * Tự động xóa khỏi Supabase nếu endpoint trả HTTP 404 hoặc 410.
 * @param {Record<string, any>} env
 * @param {{ title: string, body?: string, url?: string, tag?: string, icon?: string, duAn?: string, urgency?: string, ttl?: number }} noiDung
 * @param {{ fetchImpl?: typeof fetch, endpointChiDinh?: string, danhSachSan?: Array<any> | null, khongChoThuLai?: boolean }} [tuyChon]
 */
export async function sendPushNotification(
  env,
  { title, body = '', url = '/', tag = '', icon = '', duAn = '', urgency = 'high', ttl = 3600 },
  { fetchImpl = fetch, endpointChiDinh = '', danhSachSan = null, khongChoThuLai = false } = {}
) {
  if (!coCauHinhPush(env)) {
    return {
      ok: false,
      chua_cau_hinh: true,
      tong: 0,
      da_gui: 0,
      that_bai: 0,
      da_xoa: 0,
      error: 'Chưa cấu hình đủ VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY và SUPABASE_SERVICE_ROLE_KEY.',
    };
  }

  let danhSach = Array.isArray(danhSachSan)
    ? danhSachSan
    : await layDanhSachDangKyPush(env, fetchImpl);
  if (endpointChiDinh) {
    danhSach = danhSach.filter((sub) => sub.endpoint === endpointChiDinh);
  }

  if (danhSach.length === 0) {
    return { ok: true, tong: 0, da_gui: 0, that_bai: 0, da_xoa: 0 };
  }

  const payloadJson = dongGoiPayloadWebPush({ title, body, url, tag, icon, duAn });
  const ttlHopLe = Number.isInteger(ttl) && ttl >= 60 ? ttl : 3600;
  const urgencyHopLe = ['very-low', 'low', 'normal', 'high'].includes(urgency) ? urgency : 'high';

  let daGui = 0;
  let thatBai = 0;
  let daXoa = 0;

  await Promise.all(
    danhSach.map(async (sub) => {
      const maHttp = await guiMotThietBi(env, sub, payloadJson, {
        ttl: ttlHopLe,
        urgency: urgencyHopLe,
        fetchImpl,
        khongChoThuLai,
      });

      if (maHttp >= 200 && maHttp < 300) {
        daGui += 1;
        return;
      }

      thatBai += 1;
      if (maHttp === 404 || maHttp === 410) {
        const kqXoa = await xoaDangKyPush(env, sub.endpoint, fetchImpl);
        if (kqXoa.ok) daXoa += 1;
      } else {
        console.error(
          JSON.stringify({
            message: 'loi_gui_web_push',
            status: maHttp,
            tag: tag || '',
          })
        );
      }
    })
  );

  return {
    ok: daGui > 0,
    tong: danhSach.length,
    da_gui: daGui,
    that_bai: thatBai,
    da_xoa: daXoa,
  };
}
