/**
 * Cache ngắn cho GET /api/tong-hop, chặn gọi dồn tới D1, Numi và Cloudflare GraphQL.
 * Hai tầng: Cache API (dùng chung trong một trung tâm dữ liệu) rồi tới bộ nhớ Worker.
 * Tài liệu Cloudflare chỉ cam kết Cache API chạy trên custom domain, nên trên workers.dev
 * bộ nhớ Worker là tầng dự phòng.
 * Chỉ gọi sau khi đã kiểm tra quyền quản trị.
 */

/** Không dài hơn mốc 2 phút của giao diện, để lần tự làm mới nào cũng lấy được số mới. */
export const TTL_CACHE_GIAY = 120;
/** Khi một nguồn đang lỗi: giữ ngắn để sớm thử lại mà vẫn không gọi dồn. */
export const TTL_CACHE_LOI_GIAY = 30;

const boNho = new Map();
let theHe = 0;

function taoKhoa(origin, loc) {
  return `${origin}/__cache/tong-hop?loc=${encodeURIComponent(loc)}`;
}

function ghiLoi(viec, loi) {
  console.error(
    JSON.stringify({
      message: 'loi_cache_tong_hop',
      viec,
      error: loi instanceof Error ? loi.message : String(loi),
    })
  );
}

/** Lấy trước khi đọc dữ liệu, truyền lại vào ghiCache. */
export function layTheHeCache() {
  return theHe;
}

/**
 * @param {string} origin
 * @param {string} loc
 * @returns {Promise<{ noiDung: string, tang: 'edge' | 'memory' } | null>}
 */
export async function docCache(origin, loc) {
  const khoa = taoKhoa(origin, loc);
  try {
    const banLuu = await caches.default.match(khoa);
    if (banLuu) return { noiDung: await banLuu.text(), tang: 'edge' };
  } catch (loi) {
    ghiLoi('doc', loi);
  }

  const muc = boNho.get(khoa);
  if (muc && Date.now() < muc.hetHan) return { noiDung: muc.noiDung, tang: 'memory' };
  boNho.delete(khoa);
  return null;
}

/**
 * Bỏ qua nếu cache vừa bị xóa trong lúc tổng hợp, vì số liệu đọc được có thể là bản trước thao tác.
 * @param {string} origin
 * @param {string} loc
 * @param {string} noiDung
 * @param {number} ttlGiay
 * @param {number} theHeLucDoc
 */
export async function ghiCache(origin, loc, noiDung, ttlGiay, theHeLucDoc) {
  if (theHeLucDoc !== theHe) return;
  const khoa = taoKhoa(origin, loc);
  boNho.set(khoa, { noiDung, hetHan: Date.now() + ttlGiay * 1000 });
  try {
    await caches.default.put(
      khoa,
      new Response(noiDung, {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': `max-age=${ttlGiay}`,
        },
      })
    );
  } catch (loi) {
    ghiLoi('ghi', loi);
  }
}

/**
 * Xóa sau khi quản trị viên đổi trạng thái góp ý hoặc xử lý đơn, để tải lại trang không thấy số cũ.
 * Không gọi từ API công khai (/api/view, /api/gop-y), nếu không người ngoài làm mất tác dụng cache.
 * @param {string} origin
 * @param {readonly string[]} dsLoc
 */
export async function xoaCache(origin, dsLoc) {
  theHe += 1;
  boNho.clear();
  try {
    await Promise.all(dsLoc.map((loc) => caches.default.delete(taoKhoa(origin, loc))));
  } catch (loi) {
    ghiLoi('xoa', loi);
  }
}
