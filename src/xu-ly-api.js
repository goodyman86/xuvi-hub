import {
  DANH_SACH_DU_AN,
  LOAI_SU_KIEN_CHIA_SE,
  NOI_THEO_ORIGIN,
  ORIGIN_CAC_APP,
  TRANG_THAI_GOP_Y,
  layMaChiaSe,
  timDuAnTheoId,
  timDuAnTheoMaChiaSe,
} from './cau-hinh-du-an.js';
import {
  TTL_CACHE_GIAY,
  TTL_CACHE_LOI_GIAY,
  docCache,
  ghiCache,
  layTheHeCache,
  xoaCache,
} from './bo-nho-dem.js';
import { layDangXem } from './dang-xem.js';
import { layDuLieuEngForKid } from './engforkid.js';
import { buGopYSignVN } from './gop-y-signvn.js';
import { layNguonKhach } from './nguon-khach.js';
import { danhDauXongLumen, layViecLumen } from './viec-lumen.js';
import {
  doanCachMo,
  docDanhSachDon,
  ghepDoiChieu,
  layGiaoDichAppsScript,
} from './doi-chieu-ngan-hang.js';
import { layThongKeCloudflarePhu } from './thong-ke-cloudflare.js';
import {
  capNhatTrangThaiGopY,
  capNhatVaSoSanhXemDuNumi,
  demDangXem,
  ghiDangXem,
  ghiDonDaKiemTra,
  ghiSuKienChiaSe,
  layDonDaKiemTra,
  layDuLieuTongHop,
  layThongKeChiaSe,
  tangLuotXem,
  themGopY,
} from './co-so-du-lieu.js';
import {
  LOC_CHIA_SE_HOP_LE,
  chuanHoaLocChiaSe,
  layDuLieuNumi,
  layThongKeChiaSeNumi,
  taoUrlXemDayDuNumi,
  thucHienThaoTacNumi,
  traDonNumi,
} from './don-numi.js';
import { quetVaGuiThongBao } from './quet-thong-bao.js';
import {
  anToanUrlNoiBo,
  chuanHoaDangKyPush,
  coCauHinhPush,
  coCauHinhSupabasePush,
  laEndpointHopLe,
  layDanhSachDangKyPush,
  luuDangKyPush,
  sendPushNotification,
  xoaDangKyPush,
} from './thong-bao-day.js';
import {
  CORS_HEADERS,
  kiemTraQuyenAdmin,
  layTaiKhoanAdmin,
  layThoiHanPhienGiay,
  phanHoiJson,
  phanHoiOptions,
  soSanhAnToan,
  taoCorsTheoOrigin,
  taoHeaderCookieDangNhap,
  taoHeaderCookieDangXuat,
  taoTokenPhien,
} from './xac-thuc-cors.js';

const DO_DAI_NOI_DUNG_TOI_DA = 2000;
const DO_DAI_LIEN_HE_TOI_DA = 200;

function rutGonNoiDungGopY(noiDung, lienHe = '') {
  const sach = String(noiDung || '').replace(/\s+/g, ' ').trim();
  const tomTat = sach.length <= 160 ? sach : `${sach.slice(0, 159).trimEnd()}…`;
  return lienHe ? `${tomTat}\nLiên hệ: ${lienHe}` : tomTat;
}

async function kiemTraQuyenWebhookPush(request, env) {
  const webhookSecret =
    typeof env.PUSH_WEBHOOK_SECRET === 'string' ? env.PUSH_WEBHOOK_SECRET.trim() : '';
  const authHeader = request.headers.get('Authorization') || '';
  if (webhookSecret && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token && (await soSanhAnToan(token, webhookSecret))) {
      return null;
    }
  }
  return kiemTraQuyenAdmin(request, env);
}

/**
 * Đọc JSON body an toàn, tránh lỗi khi client gửi payload sai định dạng.
 * @param {Request} request
 */
async function docJsonAnToan(request) {
  try {
    const duLieu = await request.json();
    if (!duLieu || typeof duLieu !== 'object' || Array.isArray(duLieu)) {
      return null;
    }
    return duLieu;
  } catch {
    return null;
  }
}

/**
 * Nguồn chia sẻ: 'link' (gồm cả ?ref=share), 'qr' hoặc null.
 * Lượt cài app không biết đến từ link hay QR nên luôn là null.
 * @param {string} loaiSuKien
 * @param {unknown} nguon
 */
function chuanHoaNguon(loaiSuKien, nguon) {
  if (loaiSuKien === 'app_install') return null;
  if (nguon === 'qr') return 'qr';
  return nguon === 'link' || nguon === 'share' ? 'link' : null;
}

/**
 * Trình duyệt luôn nhận no-store, chỉ Worker giữ cache. X-Hub-Cache cho biết số liệu lấy từ đâu.
 * @param {string} noiDung JSON đã tạo sẵn
 * @param {string} nguonCache
 */
function phanHoiTongHop(noiDung, nguonCache) {
  return new Response(noiDung, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Hub-Cache': nguonCache,
      ...CORS_HEADERS,
    },
  });
}

/**
 * Gom số liệu từ D1, Numi, Cloudflare Web Analytics và bộ đếm người đang xem.
 * @param {Record<string, any>} env
 * @param {string} locChiaSe
 * @param {boolean} boQuaCache
 */
async function taoTongHop(env, locChiaSe, boQuaCache) {
  const [
    tongHop,
    duLieuNumi,
    chiaSeNumi,
    cfPhu,
    lanToa,
    dangXem,
    viecLumen,
    nguonKhach,
    engforkid,
    dangXemEfk,
  ] = await Promise.all([
    buGopYSignVN(env).then(async (hopThuSignVN) => ({
      ...(await layDuLieuTongHop(env.DB, DANH_SACH_DU_AN)),
      hop_thu_signvn: hopThuSignVN,
    })),
    layDuLieuNumi(env),
    layThongKeChiaSeNumi(env, locChiaSe),
    layThongKeCloudflarePhu(env, { boQuaCache }),
    layThongKeChiaSe(env.DB),
    layDangXem(env),
    layViecLumen(env),
    layNguonKhach(env, { boQuaCache }),
    layDuLieuEngForKid(env),
    // Lỗi D1 ở đây chỉ làm ẩn số đang xem, không làm hỏng trang tổng quan
    demDangXem(env.DB).catch(() => null),
  ]);

  let thongKeNumi = duLieuNumi.thong_ke_numi || null;
  if (thongKeNumi?.xem_du) {
    thongKeNumi = {
      ...thongKeNumi,
      xem_du: await capNhatVaSoSanhXemDuNumi(env.DB, thongKeNumi.xem_du, tongHop.hom_nay),
    };
  }

  const truyCapNumi = thongKeNumi?.nguoi_truy_cap;
  const truyCap = {
    ...dangXem,
    numi: { dang_xem: truyCapNumi?.dang_xem, phien_o_lai: truyCapNumi?.tong_ghe_tham },
  };

  // Nguồn chưa cấu hình không tính là lỗi: thử lại sớm cũng không có thêm số
  const coNguonLoi =
    Boolean(duLieuNumi.don_numi?.da_cau_hinh && duLieuNumi.don_numi.loi) ||
    Boolean(chiaSeNumi.da_cau_hinh && !chiaSeNumi.ok) ||
    !engforkid.ok ||
    Boolean(env.CF_ACCOUNT_ID && env.CF_ANALYTICS_TOKEN && !cfPhu.ok);

  return {
    coNguonLoi,
    duLieu: {
      ...tongHop,
      cap_nhat_luc: new Date().toISOString(),
      tong_quan: {
        ...tongHop.tong_quan,
        du_an_dang_chay: tongHop.du_an.length + 1, // thêm EngForKid
        chia_se: lanToa?.tat_ca ?? null,
      },
      engforkid: { ...engforkid, chia_se: lanToa?.theo_du_an.engforkid ?? null, dang_xem: dangXemEfk },
      du_an: tongHop.du_an.map((duAn) => ({
        ...duAn,
        chia_se: lanToa?.theo_du_an[duAn.id] ?? null,
        nguon_khach: nguonKhach?.[duAn.id] ?? null,
        dang_xem: truyCap[duAn.id]?.dang_xem ?? null,
        phien_o_lai: truyCap[duAn.id]?.phien_o_lai ?? null,
      })),
      don_numi: duLieuNumi.don_numi,
      gop_y_numi: duLieuNumi.gop_y_numi,
      thong_ke_numi: thongKeNumi,
      chia_se_numi: chiaSeNumi,
      cf_analytics_phu: cfPhu,
      viec_lumen: viecLumen,
    },
  };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const duongDan = url.pathname;
    const phuongThuc = request.method.toUpperCase();

    try {
      // POST /api/track-share { du_an, loai_su_kien, nguon } — lượt chia sẻ, mở từ link/QR, cài app
      if (duongDan === '/api/track-share') {
        const cors = taoCorsTheoOrigin(request, ORIGIN_CAC_APP);
        if (phuongThuc === 'OPTIONS') return phanHoiOptions(cors);
        if (phuongThuc !== 'POST') {
          return phanHoiJson({ ok: false, error: 'Chỉ nhận phương thức POST.' }, 405, {
            ...cors,
            Allow: 'POST, OPTIONS',
          });
        }

        const origin = request.headers.get('Origin');
        if (origin && !ORIGIN_CAC_APP.includes(origin)) {
          return phanHoiJson({ ok: false, error: 'Tên miền này không được phép gửi.' }, 403, cors);
        }

        const body = await docJsonAnToan(request);
        const duAn = timDuAnTheoMaChiaSe(body?.du_an);
        if (!duAn) {
          return phanHoiJson({ ok: false, error: 'Mã dự án (du_an) không hợp lệ.' }, 400, cors);
        }
        if (!LOAI_SU_KIEN_CHIA_SE.includes(body.loai_su_kien)) {
          return phanHoiJson({ ok: false, error: 'loai_su_kien không hợp lệ.' }, 400, cors);
        }

        const suKien = {
          duAn: layMaChiaSe(duAn),
          loaiSuKien: body.loai_su_kien,
          nguon: chuanHoaNguon(body.loai_su_kien, body.nguon),
        };
        await ghiSuKienChiaSe(env.DB, suKien);
        return phanHoiJson({ ok: true }, 201, cors);
      }

      // POST /api/dang-xem { noi: 'web' | 'app', phien } — nhịp "đang xem" của EngForKid.
      // Trang gửi dạng text/plain nên không có preflight.
      if (duongDan === '/api/dang-xem' && phuongThuc === 'POST') {
        const origin = request.headers.get('Origin');
        const noi = NOI_THEO_ORIGIN[origin];
        if (!noi) return phanHoiJson({ ok: false, error: 'Tên miền này không được phép gửi.' }, 403);
        const cors = taoCorsTheoOrigin(request, Object.keys(NOI_THEO_ORIGIN));
        const body = await docJsonAnToan(request);
        if (typeof body?.phien !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(body.phien)) {
          return phanHoiJson({ ok: false, error: 'phien không hợp lệ.' }, 400, cors);
        }
        await ghiDangXem(env.DB, { phien: body.phien, noi });
        return phanHoiJson({ ok: true }, 200, cors);
      }

      // Preflight CORS cho toàn bộ API
      if (duongDan.startsWith('/api/') && phuongThuc === 'OPTIONS') {
        return phanHoiOptions();
      }

      // POST /api/dang-nhap { tai_khoan, mat_khau, ghi_nho }
      if (duongDan === '/api/dang-nhap' && phuongThuc === 'POST') {
        const matKhauHeThong = typeof env.ADMIN_PASSWORD === 'string' ? env.ADMIN_PASSWORD : '';
        if (!matKhauHeThong) {
          return phanHoiJson(
            { ok: false, error: 'Chưa cấu hình biến môi trường ADMIN_PASSWORD trên Worker.' },
            500
          );
        }

        const body = await docJsonAnToan(request);
        const taiKhoanGuiLen =
          typeof body?.tai_khoan === 'string' ? body.tai_khoan.trim().toLowerCase() : '';
        const matKhauGuiLen = typeof body?.mat_khau === 'string' ? body.mat_khau : '';
        const ghiNho = Boolean(body?.ghi_nho);

        if (!taiKhoanGuiLen || !matKhauGuiLen) {
          return phanHoiJson({ ok: false, error: 'Vui lòng nhập đủ tài khoản và mật khẩu.' }, 400);
        }

        const taiKhoanChuan = layTaiKhoanAdmin(env).toLowerCase();
        const [dungTaiKhoan, dungMatKhau] = await Promise.all([
          soSanhAnToan(taiKhoanGuiLen, taiKhoanChuan),
          soSanhAnToan(matKhauGuiLen, matKhauHeThong),
        ]);

        if (!dungTaiKhoan || !dungMatKhau) {
          return phanHoiJson({ ok: false, error: 'Tài khoản hoặc mật khẩu chưa đúng.' }, 401);
        }

        const thoiHan = layThoiHanPhienGiay(ghiNho);
        const token = await taoTokenPhien(taiKhoanChuan, matKhauHeThong, thoiHan);
        const cookieHeader = taoHeaderCookieDangNhap(token, request, ghiNho);

        return phanHoiJson(
          { ok: true, tai_khoan: layTaiKhoanAdmin(env) },
          200,
          { 'Set-Cookie': cookieHeader }
        );
      }

      // POST /api/dang-xuat
      if (duongDan === '/api/dang-xuat' && phuongThuc === 'POST') {
        return phanHoiJson(
          { ok: true },
          200,
          { 'Set-Cookie': taoHeaderCookieDangXuat(request) }
        );
      }

      // POST /api/view { project_id }
      if (duongDan === '/api/view' && phuongThuc === 'POST') {
        const body = await docJsonAnToan(request);
        const duAn = body ? timDuAnTheoId(body.project_id) : null;
        if (!duAn) {
          return phanHoiJson({ ok: false, error: 'Mã dự án (project_id) không hợp lệ.' }, 400);
        }

        const ketQua = await tangLuotXem(env.DB, duAn.id);
        return phanHoiJson({ ok: true, ...ketQua }, 200);
      }

      // POST /api/gop-y { project_id, noi_dung, lien_he }
      if (duongDan === '/api/gop-y' && phuongThuc === 'POST') {
        const body = await docJsonAnToan(request);
        const duAn = body ? timDuAnTheoId(body.project_id) : null;
        if (!duAn) {
          return phanHoiJson({ ok: false, error: 'Mã dự án (project_id) không hợp lệ.' }, 400);
        }

        const noiDung = typeof body.noi_dung === 'string' ? body.noi_dung.trim() : '';
        if (!noiDung) {
          return phanHoiJson({ ok: false, error: 'Vui lòng nhập nội dung góp ý.' }, 400);
        }
        if (noiDung.length > DO_DAI_NOI_DUNG_TOI_DA) {
          return phanHoiJson(
            { ok: false, error: `Nội dung góp ý tối đa ${DO_DAI_NOI_DUNG_TOI_DA} ký tự.` },
            400
          );
        }

        const lienHe =
          typeof body.lien_he === 'string'
            ? body.lien_he.trim().slice(0, DO_DAI_LIEN_HE_TOI_DA)
            : '';

        const gopY = await themGopY(env.DB, {
          projectId: duAn.id,
          noiDung,
          lienHe,
        });

        if (coCauHinhPush(env)) {
          const tabDich = duAn.id === 'lumenvn' ? 'lumen' : duAn.id;
          const tacVuPush = sendPushNotification(env, {
            title: `${duAn.ten} · Góp ý mới`,
            body: rutGonNoiDungGopY(noiDung, lienHe),
            url: `/?tab=${tabDich}&muc=gop_y`,
            tag: `gop-y-${duAn.id}`,
            duAn: duAn.id,
          }).catch((loi) => {
            console.error(
              JSON.stringify({
                message: 'loi_push_gop_y',
                project_id: duAn.id,
                error: loi instanceof Error ? loi.message : String(loi),
              })
            );
          });
          if (ctx && typeof ctx.waitUntil === 'function') {
            ctx.waitUntil(tacVuPush);
          } else {
            await tacVuPush;
          }
        }

        return phanHoiJson({ ok: true, gop_y: gopY }, 201);
      }

      // GET /api/numi/xem-day-du — chuyển hướng thẳng sang bản đầy đủ của Numi (không lộ key ra frontend)
      if (duongDan === '/api/numi/xem-day-du' && phuongThuc === 'GET') {
        const loiXacThuc = await kiemTraQuyenAdmin(request, env);
        if (loiXacThuc) {
          return new Response(null, {
            status: 302,
            headers: { Location: '/', 'Cache-Control': 'no-store' },
          });
        }

        const urlDich = taoUrlXemDayDuNumi(env);
        if (!urlDich) {
          return new Response(
            `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Xem bản đầy đủ Numi</title><body style="font-family:system-ui,sans-serif;max-width:460px;margin:48px auto;padding:0 16px;line-height:1.6"><h2>Chưa cấu hình NUMI_BYPASS_KEY</h2><p>Thêm biến bí mật <code>NUMI_BYPASS_KEY</code> (trùng với <code>ADMIN_BYPASS_KEY</code> của Numi) trên Cloudflare Workers để mở thẳng bản đầy đủ bằng 1 chạm.</p><p><a href="https://numi.goodyman86-a14.workers.dev">Mở trang Numi thường ↗</a></p></body></html>`,
            {
              status: 503,
              headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-store',
              },
            }
          );
        }

        return new Response(null, {
          status: 302,
          headers: {
            Location: urlDich,
            'Cache-Control': 'no-store',
            'Referrer-Policy': 'no-referrer',
          },
        });
      }

      // GET /api/numi/tra-don?tim=... — tra đơn NCF hoặc mã 12 ký tự trực tiếp trên Numi
      if (duongDan === '/api/numi/tra-don' && phuongThuc === 'GET') {
        const loiXacThuc = await kiemTraQuyenAdmin(request, env);
        if (loiXacThuc) return loiXacThuc;

        const tuKhoa = url.searchParams.get('tim') || '';
        const ketQua = await traDonNumi(env, tuKhoa);
        if (!ketQua.ok) {
          return phanHoiJson({ ok: false, error: ketQua.error }, ketQua.status || 400);
        }

        return phanHoiJson(
          { ok: true, tim: ketQua.tim, danh_sach: ketQua.danh_sach },
          200
        );
      }

      // POST /api/numi/doi-chieu { danh_sach, force } — ghép đơn NCF với tin ngân hàng ở Apps Script (chỉ Numi)
      if (duongDan === '/api/numi/doi-chieu' && phuongThuc === 'POST') {
        const loiXacThuc = await kiemTraQuyenAdmin(request, env);
        if (loiXacThuc) return loiXacThuc;

        const body = await docJsonAnToan(request);
        const [nguon, daKiemTra] = await Promise.all([
          layGiaoDichAppsScript(env, { boQuaBoNho: body?.force === true }),
          layDonDaKiemTra(env.DB),
        ]);
        const dsDon = docDanhSachDon(body?.danh_sach);
        return phanHoiJson(
          {
            ok: true,
            da_cau_hinh: nguon.da_cau_hinh,
            loi: nguon.loi,
            theo_don: ghepDoiChieu(dsDon, nguon.danh_sach, daKiemTra),
            cach_mo: doanCachMo(dsDon, nguon.danh_sach),
          },
          200
        );
      }

      // POST /api/numi/da-kiem-tra { id, dau_lech, da_kiem_tra } — gỡ đơn lệch khỏi Cần xem (chỉ lưu trên hub)
      if (duongDan === '/api/numi/da-kiem-tra' && phuongThuc === 'POST') {
        const loiXacThuc = await kiemTraQuyenAdmin(request, env);
        if (loiXacThuc) return loiXacThuc;

        const body = await docJsonAnToan(request);
        const id = body?.id;
        const dauLech = typeof body?.dau_lech === 'string' ? body.dau_lech.slice(0, 200) : '';
        if (!Number.isInteger(id) || id <= 0 || !dauLech || typeof body.da_kiem_tra !== 'boolean') {
          return phanHoiJson({ ok: false, error: 'Thông tin đơn đã kiểm tra không hợp lệ.' }, 400);
        }

        await ghiDonDaKiemTra(env.DB, { id, dauLech, daKiemTra: body.da_kiem_tra });
        return phanHoiJson({ ok: true }, 200);
      }

      // POST /api/numi/thao-tac { hanh_dong, id } — đồng bộ xử lý đơn & góp ý 2 chiều với Numi
      if (duongDan === '/api/numi/thao-tac' && phuongThuc === 'POST') {
        const loiXacThuc = await kiemTraQuyenAdmin(request, env);
        if (loiXacThuc) return loiXacThuc;

        const body = await docJsonAnToan(request);
        const hanhDong = typeof body?.hanh_dong === 'string' ? body.hanh_dong.trim() : '';
        const id = Number.parseInt(String(body?.id ?? ''), 10);

        const ketQua = await thucHienThaoTacNumi(env, { hanhDong, id });
        // Xóa cả khi báo lỗi, vì Numi có thể đã ghi xong rồi mới lỗi ở bước đọc lại
        await xoaCache(url.origin, LOC_CHIA_SE_HOP_LE);
        if (!ketQua.ok) {
          return phanHoiJson({ ok: false, error: ketQua.error }, ketQua.status || 400);
        }

        let thongKeNumi = ketQua.thong_ke_numi || null;
        if (thongKeNumi?.xem_du) {
          thongKeNumi = {
            ...thongKeNumi,
            xem_du: await capNhatVaSoSanhXemDuNumi(env.DB, thongKeNumi.xem_du),
          };
        }

        return phanHoiJson(
          {
            ok: true,
            don_numi: ketQua.don_numi,
            gop_y_numi: ketQua.gop_y_numi,
            thong_ke_numi: thongKeNumi,
          },
          200
        );
      }

      // POST /api/lumen/da-xu-ly { id } — đánh dấu một mục trong hộp thư Lumen VN đã xử lý
      if (duongDan === '/api/lumen/da-xu-ly' && phuongThuc === 'POST') {
        const loiXacThuc = await kiemTraQuyenAdmin(request, env);
        if (loiXacThuc) return loiXacThuc;

        const id = (await docJsonAnToan(request))?.id;
        if (!Number.isInteger(id) || id <= 0) {
          return phanHoiJson({ ok: false, error: 'Mã mục không hợp lệ.' }, 400);
        }

        const viecLumen = await danhDauXongLumen(env, id);
        await xoaCache(url.origin, LOC_CHIA_SE_HOP_LE);
        return viecLumen
          ? phanHoiJson({ ok: true, viec_lumen: viecLumen }, 200)
          : phanHoiJson({ ok: false, error: 'Chưa ghi được sang Lumen VN, vui lòng thử lại.' }, 502);
      }

      // GET /api/numi/chia-se?loc=hom_nay|7_ngay|30_ngay|tat_ca — thống kê Chia sẻ & VIP 7 ngày từ Numi
      if (duongDan === '/api/numi/chia-se' && phuongThuc === 'GET') {
        const loiXacThuc = await kiemTraQuyenAdmin(request, env);
        if (loiXacThuc) return loiXacThuc;

        const loc = url.searchParams.get('loc') || 'tat_ca';
        const chiaSeNumi = await layThongKeChiaSeNumi(env, loc);
        return phanHoiJson({ ok: true, chia_se_numi: chiaSeNumi }, 200);
      }

// GET /api/cf-analytics — số liệu Cloudflare Web Analytics cho SignVN & Lumen VN
      if (duongDan === '/api/cf-analytics' && phuongThuc === 'GET') {
        const loiXacThuc = await kiemTraQuyenAdmin(request, env);
        if (loiXacThuc) return loiXacThuc;

        const ketQua = await layThongKeCloudflarePhu(env);
        return phanHoiJson(ketQua, 200);
      }

      // GET /api/tong-hop?force=1 (bảo vệ bằng phiên đăng nhập hoặc ADMIN_PASSWORD), force=1 bỏ qua cache
      if (duongDan === '/api/tong-hop' && phuongThuc === 'GET') {
        const loiXacThuc = await kiemTraQuyenAdmin(request, env);
        if (loiXacThuc) return loiXacThuc;

        const loc = chuanHoaLocChiaSe(url.searchParams.get('loc_chia_se'));
        const epLamMoi = url.searchParams.get('force') === '1';

        if (epLamMoi) {
          await xoaCache(url.origin, LOC_CHIA_SE_HOP_LE);
        } else {
          const banLuu = await docCache(url.origin, loc);
          if (banLuu) return phanHoiTongHop(banLuu.noiDung, `HIT-${banLuu.tang}`);
        }

        const theHe = layTheHeCache();
        const { duLieu, coNguonLoi } = await taoTongHop(env, loc, epLamMoi);
        const noiDung = JSON.stringify(duLieu);
        const ttl = coNguonLoi ? TTL_CACHE_LOI_GIAY : TTL_CACHE_GIAY;
        await ghiCache(url.origin, loc, noiDung, ttl, theHe);
        return phanHoiTongHop(noiDung, epLamMoi ? 'BYPASS' : 'MISS');
      }

      // PATCH /api/gop-y/:id (bảo vệ bằng phiên đăng nhập hoặc ADMIN_PASSWORD)
      const khopId = duongDan.match(/^\/api\/gop-y\/(\d+)$/);
      if (khopId && phuongThuc === 'PATCH') {
        const loiXacThuc = await kiemTraQuyenAdmin(request, env);
        if (loiXacThuc) return loiXacThuc;

        const id = Number.parseInt(khopId[1], 10);
        const body = await docJsonAnToan(request);
        const trangThai = typeof body?.trang_thai === 'string' ? body.trang_thai.trim() : '';

        if (!TRANG_THAI_GOP_Y.includes(trangThai)) {
          return phanHoiJson(
            { ok: false, error: 'Trạng thái phải là một trong: moi, dang_ngo, xong.' },
            400
          );
        }

        const capNhat = await capNhatTrangThaiGopY(env.DB, id, trangThai);
        if (!capNhat) {
          return phanHoiJson({ ok: false, error: 'Không tìm thấy góp ý này.' }, 404);
        }

        await xoaCache(url.origin, LOC_CHIA_SE_HOP_LE);
        return phanHoiJson({ ok: true, gop_y: capNhat }, 200);
      }

      // GET /api/push-subscribe — trả VAPID public key và trạng thái đăng ký trên Supabase
      if (duongDan === '/api/push-subscribe' && phuongThuc === 'GET') {
        const loiXacThuc = await kiemTraQuyenAdmin(request, env);
        if (loiXacThuc) return loiXacThuc;

        const endpointTra = (url.searchParams.get('endpoint') || '').trim();
        const ds = coCauHinhSupabasePush(env) ? await layDanhSachDangKyPush(env) : [];
        return phanHoiJson(
          {
            ok: true,
            da_cau_hinh: coCauHinhPush(env),
            vapid_public_key:
              typeof env.VAPID_PUBLIC_KEY === 'string' ? env.VAPID_PUBLIC_KEY.trim() : '',
            so_thiet_bi: ds.length,
            da_dang_ky: Boolean(endpointTra && ds.some((dong) => dong.endpoint === endpointTra)),
          },
          200
        );
      }

      // POST /api/push-subscribe — lưu hoặc cập nhật Web Push subscription
      if (duongDan === '/api/push-subscribe' && phuongThuc === 'POST') {
        const loiXacThuc = await kiemTraQuyenAdmin(request, env);
        if (loiXacThuc) return loiXacThuc;

        if (!coCauHinhSupabasePush(env)) {
          return phanHoiJson(
            { ok: false, error: 'Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY trên Worker.' },
            503
          );
        }

        const body = await docJsonAnToan(request);
        const chuanHoa = chuanHoaDangKyPush(body, request.headers.get('User-Agent') || '');
        if (!chuanHoa.ok) {
          return phanHoiJson({ ok: false, error: chuanHoa.error }, 400);
        }

        const ketQua = await luuDangKyPush(env, chuanHoa.subscription);
        if (!ketQua.ok) {
          return phanHoiJson({ ok: false, error: ketQua.error }, ketQua.status || 502);
        }
        return phanHoiJson(
          { ok: true, device_label: chuanHoa.subscription.device_label },
          200
        );
      }

      // DELETE /api/push-subscribe — hủy đăng ký khi tắt thông báo
      if (duongDan === '/api/push-subscribe' && phuongThuc === 'DELETE') {
        const loiXacThuc = await kiemTraQuyenAdmin(request, env);
        if (loiXacThuc) return loiXacThuc;

        if (!coCauHinhSupabasePush(env)) {
          return phanHoiJson(
            { ok: false, error: 'Chưa cấu hình SUPABASE_SERVICE_ROLE_KEY trên Worker.' },
            503
          );
        }

        const body = await docJsonAnToan(request);
        const endpoint =
          (typeof body?.endpoint === 'string' && body.endpoint.trim()) ||
          (url.searchParams.get('endpoint') || '').trim();
        if (!laEndpointHopLe(endpoint)) {
          return phanHoiJson({ ok: false, error: 'Địa chỉ endpoint thông báo không hợp lệ.' }, 400);
        }

        const ketQua = await xoaDangKyPush(env, endpoint);
        if (!ketQua.ok) {
          return phanHoiJson({ ok: false, error: ketQua.error }, ketQua.status || 502);
        }
        return phanHoiJson({ ok: true }, 200);
      }

      // POST /api/push-test — gửi thử 1 thông báo tới thiết bị hiện tại (hoặc tất cả thiết bị)
      if (duongDan === '/api/push-test' && phuongThuc === 'POST') {
        const loiXacThuc = await kiemTraQuyenAdmin(request, env);
        if (loiXacThuc) return loiXacThuc;

        const body = await docJsonAnToan(request);
        const endpoint = typeof body?.endpoint === 'string' ? body.endpoint.trim() : '';
        if (endpoint && !laEndpointHopLe(endpoint)) {
          return phanHoiJson({ ok: false, error: 'Địa chỉ endpoint thông báo không hợp lệ.' }, 400);
        }

        const ketQua = await sendPushNotification(
          env,
          {
            title: 'XuVi Hub · Thông báo thử',
            body: 'Kết nối Web Push hoạt động tốt trên thiết bị này.',
            url: '/',
            tag: 'xuvihub-test',
            duAn: 'hub',
          },
          { endpointChiDinh: endpoint }
        );
        if (ketQua.chua_cau_hinh) {
          return phanHoiJson({ ok: false, error: ketQua.error }, 503);
        }
        return phanHoiJson(
          {
            ok: ketQua.ok,
            tong: ketQua.tong,
            da_gui: ketQua.da_gui,
            that_bai: ketQua.that_bai,
            da_xoa: ketQua.da_xoa,
            ...(ketQua.da_gui === 0 && ketQua.tong === 0
              ? { error: 'Chưa có thiết bị nào đăng ký thông báo đẩy.' }
              : {}),
          },
          200
        );
      }

      // POST /api/push-notify — webhook nội bộ (PUSH_WEBHOOK_SECRET hoặc phiên admin) để các app chủ động bắn báo
      if (duongDan === '/api/push-notify' && phuongThuc === 'POST') {
        const loiXacThuc = await kiemTraQuyenWebhookPush(request, env);
        if (loiXacThuc) return loiXacThuc;

        const body = await docJsonAnToan(request);
        const title = typeof body?.title === 'string' ? body.title.trim() : '';
        if (!title || title.length > 120) {
          return phanHoiJson(
            { ok: false, error: 'Tiêu đề (title) bắt buộc và tối đa 120 ký tự.' },
            400
          );
        }

        const noiDung = typeof body?.body === 'string' ? body.body.trim() : '';
        if (noiDung.length > 500) {
          return phanHoiJson({ ok: false, error: 'Nội dung (body) tối đa 500 ký tự.' }, 400);
        }

        const urlRaw = body?.url === undefined ? '/' : typeof body.url === 'string' ? body.url.trim() : '';
        if (!urlRaw.startsWith('/') || urlRaw.startsWith('//')) {
          return phanHoiJson(
            { ok: false, error: 'Đường dẫn (url) phải là đường dẫn nội bộ bắt đầu bằng "/".' },
            400
          );
        }

        const tag = typeof body?.tag === 'string' ? body.tag.trim().slice(0, 80) : '';
        const duAn = typeof body?.du_an === 'string' ? body.du_an.trim().toLowerCase() : '';

        const ketQua = await sendPushNotification(env, {
          title,
          body: noiDung,
          url: anToanUrlNoiBo(urlRaw),
          tag,
          duAn,
        });
        if (ketQua.chua_cau_hinh) {
          return phanHoiJson({ ok: false, error: ketQua.error }, 503);
        }
        return phanHoiJson(
          {
            ok: ketQua.ok,
            tong: ketQua.tong,
            da_gui: ketQua.da_gui,
            that_bai: ketQua.that_bai,
            da_xoa: ketQua.da_xoa,
          },
          200
        );
      }

      // Các đường dẫn /api/* khác
      if (duongDan.startsWith('/api/')) {
        return phanHoiJson({ ok: false, error: 'Không tìm thấy đường dẫn API.' }, 404);
      }

      // Phục vụ tài nguyên tĩnh từ thư mục public/
      if (env.ASSETS) {
        const phanHoiTinh = await env.ASSETS.fetch(request);
        if (duongDan === '/theo-doi.js') {
          const headers = new Headers(phanHoiTinh.headers);
          headers.set('Access-Control-Allow-Origin', CORS_HEADERS['Access-Control-Allow-Origin']);
          return new Response(phanHoiTinh.body, {
            status: phanHoiTinh.status,
            statusText: phanHoiTinh.statusText,
            headers,
          });
        }
        if (duongDan === '/sw.js') {
          const headers = new Headers(phanHoiTinh.headers);
          headers.set('Cache-Control', 'no-cache');
          return new Response(phanHoiTinh.body, {
            status: phanHoiTinh.status,
            statusText: phanHoiTinh.statusText,
            headers,
          });
        }
        return phanHoiTinh;
      }

      return new Response('Không tìm thấy tài nguyên.', { status: 404 });
    } catch (loi) {
      console.error(
        JSON.stringify({
          message: 'loi_xu_ly_api',
          method: phuongThuc,
          path: duongDan,
          error: loi instanceof Error ? loi.message : String(loi),
        })
      );
      return phanHoiJson({ ok: false, error: 'Đã xảy ra lỗi hệ thống.' }, 500);
    }
  },

  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(
      quetVaGuiThongBao(env).catch((loi) => {
        console.error(
          JSON.stringify({
            message: 'loi_cron_thong_bao_day',
            error: loi instanceof Error ? loi.message : String(loi),
          })
        );
      })
    );
  },
};
