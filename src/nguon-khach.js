/**
 * Khách đến từ đâu và dùng thiết bị gì trong 7 ngày qua, theo Visits của Cloudflare Web Analytics.
 * Mỗi app một lần gọi GraphQL, có cache ngắn trong bộ nhớ Worker.
 */
import { TTL_CACHE_GIAY } from './bo-nho-dem.js';
import { DANH_SACH_DU_AN } from './cau-hinh-du-an.js';
import { taoMocThoiGianVN } from './thong-ke-cloudflare.js';

const HAN_CHO_MS = 5000;
const SO_NGUON_HIEN = 5;
const boNhoCache = new Map();

/** Gộp nhiều tên miền (và tên gói app Android) của cùng một nơi. Xếp theo thứ tự ưu tiên. */
const TEN_NGUON = [
  [/(^|\.)(facebook|fb|messenger)\./, 'Facebook'],
  [/(^|\.)(instagram|threads)\./, 'Instagram, Threads'],
  [/(^|\.)(zalo|zaloapp|zing)(\.|$)/, 'Zalo'],
  [/(^|\.)tiktok\./, 'TikTok'],
  [/(^|\.)(youtube\.|youtu\.be$)/, 'YouTube'],
  [/(^|\.)mail\.google\./, 'Gmail'],
  [/(^|\.)google\./, 'Google'],
  [/(^|\.)coccoc\./, 'Cốc Cốc'],
  [/(^|\.)bing\./, 'Bing'],
  [/(^|\.)msn\./, 'MSN (trang chủ Edge)'],
  [/^com\.lumenvn\.app$/, 'App Lumen VN (Android)'],
  [/(^|\.)(chatgpt|openai)\./, 'ChatGPT'],
];

const TEN_THIET_BI = { mobile: 'Điện thoại', desktop: 'Máy tính', tablet: 'Máy tính bảng' };

const TEN_APP_THEO_HOST = new Map(DANH_SACH_DU_AN.map((d) => [new URL(d.url).host, d.ten]));

/** @param {string} host */
export function datTenNguon(host) {
  const h = String(host || '').trim().toLowerCase().replace(/^www\./, '');
  if (!h) return 'Mở thẳng';
  return TEN_APP_THEO_HOST.get(h) ?? TEN_NGUON.find(([mau]) => mau.test(h))?.[1] ?? h;
}

/**
 * Cộng visits theo tên, xếp giảm dần, phần sau gộp vào "Khác".
 * @param {Array<{ sum?: { visits?: number }, dimensions?: Record<string, string> }>} nhom
 * @param {(dimensions: Record<string, string>) => string} layTen
 * @param {number} [soHien]
 */
export function gopTheoTen(nhom, layTen, soHien = Infinity) {
  const dem = new Map();
  for (const dong of nhom || []) {
    const visits = Number(dong?.sum?.visits || 0);
    if (visits <= 0) continue; // chuyển trang trong cùng web không phải lượt ghé
    const ten = layTen(dong.dimensions || {});
    dem.set(ten, (dem.get(ten) || 0) + visits);
  }
  const ds = [...dem].map(([ten, visits]) => ({ ten, visits })).sort((a, b) => b.visits - a.visits);
  const tong = ds.reduce((t, d) => t + d.visits, 0);
  const khac = ds.slice(soHien).reduce((t, d) => t + d.visits, 0);
  const dong = ds.slice(0, soHien);
  if (khac > 0) dong.push({ ten: 'Khác', visits: khac });
  return { tong, dong };
}

const QUERY = `
  query ($accountTag: string!, $host: string!, $since: Time!, $until: Time!) {
    viewer {
      accounts(filter: { accountTag: $accountTag }) {
        nguon: rumPageloadEventsAdaptiveGroups(
          filter: { requestHost: $host, datetime_geq: $since, datetime_leq: $until }
          orderBy: [sum_visits_DESC]
          limit: 200
        ) {
          sum { visits }
          avg { sampleInterval }
          dimensions { refererHost }
        }
        thiet_bi: rumPageloadEventsAdaptiveGroups(
          filter: { requestHost: $host, datetime_geq: $since, datetime_leq: $until }
          orderBy: [sum_visits_DESC]
          limit: 20
        ) {
          sum { visits }
          dimensions { deviceType }
        }
      }
    }
  }
`;

const iso = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

/**
 * Mốc bắt đầu phải trùng dòng "7 ngày qua" trên thẻ của chính app đó thì hai tổng mới khớp:
 * Numi tính đúng 7 x 24 giờ (worker.js của Numi), SignVN và Lumen VN tính từ 0 giờ của 6 ngày trước.
 * @param {string} id
 * @param {number} bayGio
 */
export function layMocBatDau(id, bayGio) {
  return id === 'numi' ? iso(bayGio - 7 * 864e5) : taoMocThoiGianVN(bayGio).bay_ngay;
}

/** Cloudflare có lúc trả số lấy mẫu, app ít khách thì lệch hẳn thẻ: hỏi lại tối đa 3 lần. Numi đông khách, lấy mẫu là bình thường. */
async function layMotApp(env, id, host, bayGio, fetchImpl) {
  let taiKhoan;
  for (let lan = 0; lan < (id === 'numi' ? 1 : 3); lan += 1) {
    taiKhoan = await hoiCloudflare(env, id, host, bayGio, fetchImpl);
    const { nguon = [] } = taiKhoan;
    if (nguon.length && nguon.every((d) => Number(d.avg?.sampleInterval || 1) <= 1)) break;
  }
  return {
    ok: true,
    nguon: gopTheoTen(taiKhoan.nguon, (d) => datTenNguon(d.refererHost), SO_NGUON_HIEN),
    thiet_bi: gopTheoTen(
      taiKhoan.thiet_bi,
      (d) => TEN_THIET_BI[String(d.deviceType || '').toLowerCase()] ?? 'Không rõ'
    ),
  };
}

async function hoiCloudflare(env, id, host, bayGio, fetchImpl) {
  const res = await fetchImpl('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    signal: AbortSignal.timeout(HAN_CHO_MS),
    headers: {
      Authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: QUERY,
      variables: {
        accountTag: env.CF_ACCOUNT_ID,
        host,
        since: layMocBatDau(id, bayGio),
        until: iso(bayGio),
      },
    }),
  });
  if (!res.ok) throw new Error(`Cloudflare trả mã ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors[0].message || 'Lỗi GraphQL');
  const taiKhoan = json.data?.viewer?.accounts?.[0];
  if (!taiKhoan) throw new Error('Không có dữ liệu cho tài khoản này');
  return taiKhoan;
}

/**
 * @param {Record<string, any>} env
 * @param {{ boQuaCache?: boolean, fetchImpl?: typeof fetch }} [tuyChon]
 * @returns {Promise<Record<string, any> | null>} null khi chưa cài khóa; app nào lỗi thì { ok: false, loi }
 */
export async function layNguonKhach(env, { boQuaCache = false, fetchImpl = fetch } = {}) {
  if (!env.CF_ACCOUNT_ID || !env.CF_ANALYTICS_TOKEN) return null;
  const bayGio = Date.now();
  const cacDong = await Promise.all(
    DANH_SACH_DU_AN.map(async ({ id, url }) => {
      const { host } = new URL(url);
      const cu = boNhoCache.get(host);
      if (!boQuaCache && cu && bayGio - cu.luc < TTL_CACHE_GIAY * 1000) return [id, cu.duLieu];
      try {
        const duLieu = await layMotApp(env, id, host, bayGio, fetchImpl);
        boNhoCache.set(host, { luc: bayGio, duLieu });
        return [id, duLieu];
      } catch (loi) {
        const chu = loi instanceof Error ? loi.message : String(loi);
        console.error(JSON.stringify({ message: 'loi_lay_nguon_khach', du_an: id, error: chu }));
        return [id, { ok: false, loi: chu.slice(0, 200) }];
      }
    })
  );
  return Object.fromEntries(cacDong);
}
