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
export function taoMocThoiGianVN(nowMs = Date.now()) {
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

const SO_NGAY = 30;
const SO_LAN_GOI = 3;
const NGAY_MS = 24 * 60 * 60 * 1000;

/** Một câu hỏi, mỗi ngày (giờ Việt Nam) một nhóm riêng; n0 là hôm nay. */
function taoQueryTheoNgay(dauHomNayMs, nowMs) {
  const cacNgay = Array.from({ length: SO_NGAY }, (_, i) => {
    const tu = catIsoKhongMs(dauHomNayMs - i * NGAY_MS);
    const den = catIsoKhongMs(i ? dauHomNayMs - (i - 1) * NGAY_MS : nowMs);
    return `n${i}: rumPageloadEventsAdaptiveGroups(
      filter: { requestHost: $host, datetime_geq: "${tu}", datetime_lt: "${den}" }
      limit: 1
    ) { count sum { visits } avg { sampleInterval } }`;
  });
  return `query ($accountTag: string!, $host: string!) {
    viewer { accounts(filter: { accountTag: $accountTag }) { ${cacNgay.join('\n')} } }
  }`;
}

/**
 * Cloudflare có lúc trả số lấy mẫu (cứ 10 lượt ghi 1), web ít khách thì thành 0 hoặc lệch hẳn.
 * Vì vậy hỏi lại vài lần và với mỗi ngày giữ bản ít lấy mẫu nhất.
 */
async function laySoTheoNgay(env, host, nowMs, fetchImpl) {
  const query = taoQueryTheoNgay(Date.parse(taoMocThoiGianVN(nowMs).hom_nay), nowMs);
  let totNhat = null;

  for (let lan = 0; lan < SO_LAN_GOI; lan += 1) {
    const res = await fetchImpl('https://api.cloudflare.com/client/v4/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.CF_ANALYTICS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query, variables: { accountTag: env.CF_ACCOUNT_ID, host } }),
    });
    if (!res.ok) throw new Error(`Cloudflare GraphQL lỗi HTTP ${res.status}`);

    const json = await res.json();
    if (json.errors?.length) {
      throw new Error(json.errors[0].message || 'Lỗi GraphQL từ Cloudflare.');
    }

    const taiKhoan = json?.data?.viewer?.accounts?.[0] || {};
    const banMoi = Array.from({ length: SO_NGAY }, (_, i) => {
      const dong = taiKhoan[`n${i}`]?.[0];
      return {
        visits: Number(dong?.sum?.visits || 0),
        page_views: Number(dong?.count || 0),
        // Ngày trống có thể vì mẫu thưa bỏ sót, nên xếp sau bản có số
        lay_mau: dong ? Number(dong.avg?.sampleInterval || 1) : Infinity,
      };
    });
    totNhat = totNhat
      ? totNhat.map((cu, i) => (banMoi[i].lay_mau < cu.lay_mau ? banMoi[i] : cu))
      : banMoi;
    // Trống hết cũng hỏi lại: mẫu thưa có thể bỏ sót toàn bộ web ít khách
    const coSo = banMoi.filter((n) => n.lay_mau < Infinity);
    if (coSo.length && coSo.every((n) => n.lay_mau <= 1)) break;
  }
  return totNhat;
}

const congNgay = (cacNgay, soNgay) =>
  cacNgay.slice(0, soNgay).reduce(
    (tong, n) => ({ visits: tong.visits + n.visits, page_views: tong.page_views + n.page_views }),
    { visits: 0, page_views: 0 }
  );

/**
 * Lấy số liệu 3 mốc (Hôm nay, 7 ngày qua, 30 ngày qua) cho 1 host, cộng từ cùng một bảng theo ngày
 * nên mốc dài không bao giờ nhỏ hơn mốc ngắn.
 */
export async function layThongKeMotSite(env, host, boQuaCache, fetchImpl = fetch) {
  const bayGio = Date.now();
  const banCache = boNhoCache.get(host);
  if (!boQuaCache && banCache && bayGio - banCache.luc < CACHE_TTL_MS) {
    return banCache.duLieu;
  }

  const cacNgay = await laySoTheoNgay(env, host, bayGio, fetchImpl);
  const duLieu = {
    da_cau_hinh: true,
    cap_nhat_luc: new Date(bayGio).toISOString(),
    hom_nay: congNgay(cacNgay, 1),
    bay_ngay: congNgay(cacNgay, 7),
    ba_muoi_ngay: congNgay(cacNgay, SO_NGAY),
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
