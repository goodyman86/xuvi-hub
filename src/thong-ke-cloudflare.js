/**
 * Kéo số liệu Cloudflare Web Analytics (Visits / Page views) cho SignVN và Lumen VN
 * qua GraphQL API (lọc theo requestHost), có cache ngắn trong bộ nhớ Worker.
 */
import { TTL_CACHE_GIAY } from './bo-nho-dem.js';

const CACHE_TTL_MS = TTL_CACHE_GIAY * 1000;
const boNhoCache = new Map();

function catIsoKhongMs(ms) {
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Lấy mốc ISO bắt đầu của hôm nay, 7 ngày qua, 30 ngày qua theo giờ Việt Nam (UTC+7).
 */
function taoMocThoiGianVN() {
  const nowMs = Date.now();
  const lechVN = 7 * 60 * 60 * 1000;
  const nowVN = new Date(nowMs + lechVN);

  const nam = nowVN.getUTCFullYear();
  const thang = nowVN.getUTCMonth();
  const ngay = nowVN.getUTCDate();

  const dauNgayHomNayMs = Date.UTC(nam, thang, ngay) - lechVN;
  const bayNgayTruocMs = dauNgayHomNayMs - 6 * 24 * 60 * 60 * 1000;
  const baMuoiNgayTruocMs = dauNgayHomNayMs - 29 * 24 * 60 * 60 * 1000;

  return {
    until: catIsoKhongMs(nowMs),
    hom_nay: catIsoKhongMs(dauNgayHomNayMs),
    bay_ngay: catIsoKhongMs(bayNgayTruocMs),
    ba_muoi_ngay: catIsoKhongMs(baMuoiNgayTruocMs),
  };
}

/**
 * Gọi Cloudflare GraphQL API cho một khoảng thời gian theo requestHost.
 */
async function goiGraphQLMotMoc(env, host, since, until) {
  const query = `
    query ($accountTag: string!, $host: string!, $since: Time!, $until: Time!) {
      viewer {
        accounts(filter: { accountTag: $accountTag }) {
          rumPageloadEventsAdaptiveGroups(
            filter: {
              AND: [
                { requestHost: $host }
                { datetime_geq: $since, datetime_leq: $until }
              ]
            }
            limit: 100
          ) {
            count
            sum {
              visits
            }
          }
        }
      }
    }
  `;

  const res = await fetch('https://api.cloudflare.com/client/v4/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query,
      variables: {
        accountTag: env.CF_ACCOUNT_ID,
        host,
        since,
        until,
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Cloudflare GraphQL lỗi HTTP ${res.status}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(json.errors[0].message || 'Lỗi GraphQL từ Cloudflare.');
  }

  const nhom =
    json?.data?.viewer?.accounts?.[0]?.rumPageloadEventsAdaptiveGroups || [];

  let visits = 0;
  let page_views = 0;
  for (const dong of nhom) {
    page_views += Number(dong?.count || 0);
    visits += Number(dong?.sum?.visits || 0);
  }

  return { visits, page_views };
}

/**
 * Lấy số liệu 3 mốc (Hôm nay, 7 ngày qua, 30 ngày qua) cho 1 host.
 */
async function layThongKeMotSite(env, host, boQuaCache) {
  if (!host) {
    return { da_cau_hinh: false };
  }

  const bayGio = Date.now();
  const banCache = boNhoCache.get(host);
  if (!boQuaCache && banCache && bayGio - banCache.luc < CACHE_TTL_MS) {
    return banCache.duLieu;
  }

  const moc = taoMocThoiGianVN();
  const [homNay, bayNgay, baMuoiNgay] = await Promise.all([
    goiGraphQLMotMoc(env, host, moc.hom_nay, moc.until),
    goiGraphQLMotMoc(env, host, moc.bay_ngay, moc.until),
    goiGraphQLMotMoc(env, host, moc.ba_muoi_ngay, moc.until),
  ]);

  const duLieu = {
    da_cau_hinh: true,
    cap_nhat_luc: new Date(bayGio).toISOString(),
    hom_nay: homNay,
    bay_ngay: bayNgay,
    ba_muoi_ngay: baMuoiNgay,
  };

  boNhoCache.set(host, { luc: bayGio, duLieu });
  return duLieu;
}

/**
 * Lấy số liệu Cloudflare Web Analytics cho SignVN và Lumen VN.
 * @param {Record<string, any>} env
 * @param {{ boQuaCache?: boolean }} [tuyChon]
 */
export async function layThongKeCloudflarePhu(env, { boQuaCache = false } = {}) {
  if (!env.CF_ACCOUNT_ID || !env.CF_ANALYTICS_TOKEN) {
    return {
      ok: false,
      error: 'Chưa cấu hình CF_ACCOUNT_ID hoặc CF_ANALYTICS_TOKEN.',
      signvn: { da_cau_hinh: false },
      lumen: { da_cau_hinh: false },
    };
  }

  try {
    const [signvn, lumen] = await Promise.all([
      layThongKeMotSite(env, 'signvn.goodyman86-a14.workers.dev', boQuaCache),
      layThongKeMotSite(env, 'gio-le.goodyman86-a14.workers.dev', boQuaCache),
    ]);

    return { ok: true, signvn, lumen };
  } catch (loi) {
    return {
      ok: false,
      error: loi instanceof Error ? loi.message : String(loi),
      signvn: { da_cau_hinh: false },
      lumen: { da_cau_hinh: false },
    };
  }
}
