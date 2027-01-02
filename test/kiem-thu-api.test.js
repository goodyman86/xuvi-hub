import { env, exports } from 'cloudflare:workers';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { docCache, ghiCache, layTheHeCache, xoaCache } from '../src/bo-nho-dem.js';
import { capNhatVaSoSanhXemDuNumi, layDonDaKiemTra, demDangXem, layThongKeChiaSe } from '../src/co-so-du-lieu.js';
import { layDangXem } from '../src/dang-xem.js';
import { buGopYSignVN } from '../src/gop-y-signvn.js';
import { datTenNguon, gopTheoTen, layMocBatDau, layNguonKhach } from '../src/nguon-khach.js';
import { layThongKeMotSite } from '../src/thong-ke-cloudflare.js';
import { layViecLumen } from '../src/viec-lumen.js';
import {
  doanCachMo,
  ghepDoiChieu,
  layGiaoDichAppsScript,
  tinhLechPhut,
  xoaBoNhoDoiChieu,
} from '../src/doi-chieu-ngan-hang.js';
import {
  LOC_CHIA_SE_HOP_LE,
  layThongKeChiaSeNumi,
  phanTichDonTuHtmlNumi,
  phanTichGopYTuHtmlNumi,
  phanTichKetQuaTraDonNumi,
  phanTichThongKeTuHtmlNumi,
  tachGioDonNumi,
  thucHienThaoTacNumi,
} from '../src/don-numi.js';

import { layDuLieuEngForKid } from '../src/engforkid.js';
import worker from '../src/xu-ly-api.js';
import { quetVaGuiThongBao } from '../src/quet-thong-bao.js';
import {
  chuanHoaDangKyPush,
  giaiMaBase64Url,
  maHoaBase64Url,
  maHoaPayloadWebPush,
  sendPushNotification,
  taoHeaderVapid,
} from '../src/thong-bao-day.js';

const MAT_KHAU_TEST = 'mat-khau-kiem-thu-xuvi';

const KHOI_TAO_BANG_SQL = [
  `CREATE TABLE IF NOT EXISTS luot_xem (
    ngay TEXT NOT NULL,
    project_id TEXT NOT NULL,
    so_luot INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (ngay, project_id)
  )`,
  `CREATE TABLE IF NOT EXISTS gop_y (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id TEXT NOT NULL,
    noi_dung TEXT NOT NULL,
    lien_he TEXT NOT NULL DEFAULT '',
    trang_thai TEXT NOT NULL DEFAULT 'moi' CHECK (trang_thai IN ('moi', 'dang_ngo', 'xong')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
];

describe('API XuVi Hub', () => {
  beforeAll(async () => {
    for (const sql of KHOI_TAO_BANG_SQL) {
      await env.DB.prepare(sql).run();
    }
  });

  beforeEach(async () => {
    await xoaCache('http://example.com', LOC_CHIA_SE_HOP_LE);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM luot_xem'),
      env.DB.prepare('DELETE FROM gop_y'),
    ]);
  });

  it('trả về đầy đủ header CORS cho yêu cầu OPTIONS', async () => {
    const res = await exports.default.fetch('http://example.com/api/view', { method: 'OPTIONS' });
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('PATCH');
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('DELETE');
  });

  it('cộng dồn lượt xem hôm nay theo ngày + project_id và từ chối mã dự án lạ', async () => {
    const resLoi = await exports.default.fetch('http://example.com/api/view', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project_id: 'khong-ton-tai' }),
    });
    expect(resLoi.status).toBe(400);

    for (let i = 0; i < 3; i += 1) {
      const res = await exports.default.fetch('http://example.com/api/view', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project_id: 'numi' }),
      });
      expect(res.status).toBe(200);
      expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    }

    const { results } = await env.DB.prepare('SELECT * FROM luot_xem').all();
    expect(results).toHaveLength(1);
    expect(results[0].project_id).toBe('numi');
    expect(results[0].so_luot).toBe(3);
  });

  it('lưu góp ý mới và từ chối góp ý trống', async () => {
    const resTrong = await exports.default.fetch('http://example.com/api/gop-y', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project_id: 'signvn', noi_dung: '   ' }),
    });
    expect(resTrong.status).toBe(400);

    const resOk = await exports.default.fetch('http://example.com/api/gop-y', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: 'signvn',
        noi_dung: 'Giao diện ký tài liệu nhanh, mong thêm xuất PDF hàng loạt.',
        lien_he: 'minh@example.com',
      }),
    });
    expect(resOk.status).toBe(201);
    const data = await resOk.json();
    expect(data.ok).toBe(true);
    expect(data.gop_y.trang_thai).toBe('moi');
    expect(data.gop_y.project_id).toBe('signvn');
  });

  it('bảo vệ GET /api/tong-hop và PATCH /api/gop-y/:id bằng ADMIN_PASSWORD', async () => {
    // Thiếu mật khẩu -> 401
    const resThieu = await exports.default.fetch('http://example.com/api/tong-hop');
    expect(resThieu.status).toBe(401);

    // Sai mật khẩu -> 401
    const resSai = await exports.default.fetch('http://example.com/api/tong-hop', {
      headers: { Authorization: 'Bearer sai-mat-khau' },
    });
    expect(resSai.status).toBe(401);

    // Tạo dữ liệu mẫu
    await exports.default.fetch('http://example.com/api/view', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project_id: 'lumenvn' }),
    });
    const resGopY = await exports.default.fetch('http://example.com/api/gop-y', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        project_id: 'lumenvn',
        noi_dung: 'Chữ dễ đọc, thêm nút tăng cỡ chữ trên điện thoại nhé.',
      }),
    });
    const { gop_y: gopYMoi } = await resGopY.json();

    // Đúng mật khẩu -> 200 kèm đủ 3 dự án và thống kê
    const resTongHop = await exports.default.fetch('http://example.com/api/tong-hop', {
      headers: { Authorization: `Bearer ${MAT_KHAU_TEST}` },
    });
    expect(resTongHop.status).toBe(200);
    const tongHop = await resTongHop.json();
    expect(tongHop.ok).toBe(true);
    expect(tongHop.tong_quan.hom_nay).toBe(1);
    expect(tongHop.tong_quan.bay_ngay_qua).toBe(1);
    expect(tongHop.tong_quan.gop_y_cho_xem).toBe(1);
    expect(tongHop.tong_quan.du_an_dang_chay).toBe(4); // 3 app và EngForKid
    expect(tongHop.du_an).toHaveLength(3);
    expect(tongHop.engforkid).toMatchObject({ ok: true, tong_hoc_vien: 17, url: 'https://engforkid.com' });
    expect(tongHop.du_an[0].bieu_do_7_ngay).toHaveLength(7);

    // Đổi trạng thái không có mật khẩu -> 401
    const resPatchKhongQuyen = await exports.default.fetch(`http://example.com/api/gop-y/${gopYMoi.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trang_thai: 'dang_ngo' }),
    });
    expect(resPatchKhongQuyen.status).toBe(401);

    // Đổi trạng thái hợp lệ -> 200
    const resPatchOk = await exports.default.fetch(`http://example.com/api/gop-y/${gopYMoi.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${MAT_KHAU_TEST}`,
      },
      body: JSON.stringify({ trang_thai: 'xong' }),
    });
    expect(resPatchOk.status).toBe(200);
    const duLieuCapNhat = await resPatchOk.json();
    expect(duLieuCapNhat.gop_y.trang_thai).toBe('xong');

    // Góp ý chờ xem giảm về 0
    const resSau = await exports.default.fetch('http://example.com/api/tong-hop', {
      headers: { Authorization: `Bearer ${MAT_KHAU_TEST}` },
    });
    const tongHopSau = await resSau.json();
    expect(tongHopSau.tong_quan.gop_y_cho_xem).toBe(0);
  });

  it('đăng nhập tạo HttpOnly cookie hợp lệ, từ chối cookie giả và đăng xuất xóa cookie', async () => {
    // Sai tài khoản hoặc mật khẩu -> 401
    const resSai = await exports.default.fetch('http://example.com/api/dang-nhap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tai_khoan: 'admin', mat_khau: 'sai-mat-khau', ghi_nho: true }),
    });
    expect(resSai.status).toBe(401);

    // Đúng tài khoản (mặc định admin) + mật khẩu -> 200 kèm Set-Cookie HttpOnly
    const resDangNhap = await exports.default.fetch('http://example.com/api/dang-nhap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tai_khoan: 'admin', mat_khau: MAT_KHAU_TEST, ghi_nho: true }),
    });
    expect(resDangNhap.status).toBe(200);
    const setCookie = resDangNhap.headers.get('Set-Cookie') || '';
    expect(setCookie).toContain('xuvihub_session=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Max-Age=604800');

    const cookieGiaTri = setCookie.split(';')[0];

    // Dùng cookie phiên để gọi GET /api/tong-hop -> 200
    const resCoCookie = await exports.default.fetch('http://example.com/api/tong-hop', {
      headers: { Cookie: cookieGiaTri },
    });
    expect(resCoCookie.status).toBe(200);

    // Cookie bị sửa chữ ký -> 401
    const resCookieGia = await exports.default.fetch('http://example.com/api/tong-hop', {
      headers: { Cookie: `${cookieGiaTri}x` },
    });
    expect(resCookieGia.status).toBe(401);

    // Đăng xuất -> xóa cookie (Max-Age=0)
    const resDangXuat = await exports.default.fetch('http://example.com/api/dang-xuat', {
      method: 'POST',
    });
    expect(resDangXuat.status).toBe(200);
    expect(resDangXuat.headers.get('Set-Cookie')).toContain('Max-Age=0');
  });

  it('phân tích đúng đơn Numi từ HTML và chuyển hướng bảo mật cho nút Xem bản đầy đủ', async () => {
    const htmlMau = `
      <div class="mo">Đơn mở bản đầy đủ: <b>2</b> đơn đã hoàn thành (hôm nay: <b>1</b>), <b>1</b> đơn cần bạn xem.
        <p class="nhom-don"><small>Đơn cần bạn xem (1):</small></p>
        <table>
          <tr><td><b>NCF 291226 003</b> <code>AAAA BBBB CCCC</code><br><small>49.000đ, 08:15 29/12/2026, khách báo đã chuyển, chưa thấy tin ngân hàng</small></td><td><button name="mo-don" value="13">Đã nhận tiền</button></td></tr>
        </table>
        <p class="nhom-don"><small>Đơn đã hoàn thành hôm nay, 29/12/2026 (1):</small></p>
        <table>
          <tr><td><b>NCF 291226 002</b> <code>DDDD EEEE FFFF</code><br><small>99.000đ, 07:10 29/12/2026, đã mở 07:12 29/12/2026, 1/3 thiết bị</small></td><td><button name="khoa-don" value="12">Khóa lại</button></td></tr>
        </table>
        <details class="gom gom-don"><summary>Đơn đã hoàn thành các ngày trước (1 đơn, 1 ngày)</summary>
          <table>
            <tr><td><b>NCF 281226 001</b> <code>1111 2222 3333</code><br><small>49.000đ, 20:00 28/12/2026, đã mở 20:02 28/12/2026</small></td><td><button name="khoa-don" value="11">Khóa lại</button></td></tr>
          </table>
        </details>
      </div>
    `;

    const kq = phanTichDonTuHtmlNumi(htmlMau);
    expect(kq).not.toBeNull();
    expect(kq.da_hoan_thanh).toBe(2);
    expect(kq.hom_nay).toBe(1);
    expect(kq.can_xem).toBe(1);
    expect(kq.tong_doanh_thu).toBe(148000);
    expect(kq.doanh_thu_hom_nay).toBe(99000);
    expect(kq.danh_sach).toHaveLength(3);
    expect(kq.danh_sach[0].nhom).toBe('can_xem');
    expect(kq.danh_sach[0].da_mo).toBe(false);

    // Chưa đăng nhập -> chuyển hướng về trang đăng nhập /
    const resChuaDn = await exports.default.fetch('http://example.com/api/numi/xem-day-du', {
      redirect: 'manual',
    });
    expect(resChuaDn.status).toBe(302);
    expect(resChuaDn.headers.get('Location')).toBe('/');

    // Đã đăng nhập -> chuyển hướng sang /api/admin-bypass của Numi kèm Referrer-Policy: no-referrer
    const resDaDn = await exports.default.fetch('http://example.com/api/numi/xem-day-du', {
      headers: { Authorization: `Bearer ${MAT_KHAU_TEST}` },
      redirect: 'manual',
    });
    expect(resDaDn.status).toBe(302);
    expect(resDaDn.headers.get('Location')).toBe(
      'https://numi.goodyman86-a14.workers.dev/api/admin-bypass?key=khoa-bypass-numi-test'
    );
    expect(resDaDn.headers.get('Referrer-Policy')).toBe('no-referrer');
  });

  it('phân tích đúng góp ý Numi và gửi thao tác 2 chiều đúng định dạng Numi', async () => {
    const htmlGopY = `
      <div class="mo">Đơn mở bản đầy đủ: <b>0</b> đơn đã hoàn thành.</div>
      <article class="">
        <small>09:10 29/12/2026</small> <small class="nd">người thật · iPhone</small>
        <p>Dòng 1<br>Dòng 2 rất hay</p>
        <small>Liên hệ: minh@example.com</small>
        <span class="nut-gop-y">
          <button name="fix" value="41" class="nut-fix">○ Đã fix</button>
          <button name="xoa" value="41">Xoá</button>
        </span>
      </article>
      <article class="da-fix">
        <small>20:00 28/12/2026</small> <small class="nd">người thật</small>
        <p>Góp ý cũ đã xử lý</p>
        <small>Liên hệ: không để lại</small>
        <span class="nut-gop-y">
          <button name="bo-fix" value="40" class="nut-fix xong">✓ Đã fix</button>
          <button name="xoa" value="40">Xoá</button>
        </span>
      </article>
    `;

    const kqGopY = phanTichGopYTuHtmlNumi(htmlGopY);
    expect(kqGopY.chua_fix).toBe(1);
    expect(kqGopY.da_fix).toBe(1);
    expect(kqGopY.danh_sach).toHaveLength(2);
    expect(kqGopY.danh_sach[0].noi_dung).toBe('Dòng 1\nDòng 2 rất hay');
    expect(kqGopY.danh_sach[0].lien_he).toBe('minh@example.com');
    expect(kqGopY.danh_sach[1].lien_he).toBe('');
    expect(kqGopY.danh_sach[1].da_fix).toBe(true);

    // Chưa đăng nhập gọi POST /api/numi/thao-tac -> 401
    const res401 = await exports.default.fetch('http://example.com/api/numi/thao-tac', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hanh_dong: 'mo-don', id: 10 }),
    });
    expect(res401.status).toBe(401);

    // Giả lập fetch tới Numi để kiểm tra đúng Cookie HMAC, Origin và FormData (gồm khoa-xoa khi xoa-don)
    const cacLanGoi = [];
    const mockFetch = async (url, opts) => {
      cacLanGoi.push({ url, method: opts.method, headers: opts.headers, body: opts.body });
      if (opts.method === 'POST') {
        return new Response(null, { status: 303, headers: { Location: '/api/hop-thu' } });
      }
      return new Response(htmlGopY, { status: 200, headers: { 'Content-Type': 'text/html' } });
    };

    const ketQuaXoaDon = await thucHienThaoTacNumi(
      { NUMI_ADMIN_KEY: 'khoa-numi-bi-mat', NUMI_ORIGIN: 'https://numi.goodyman86-a14.workers.dev' },
      { hanhDong: 'xoa-don', id: 99 },
      mockFetch
    );
    expect(ketQuaXoaDon.ok).toBe(true);
    expect(cacLanGoi).toHaveLength(2);
    expect(cacLanGoi[0].method).toBe('POST');
    expect(cacLanGoi[0].headers.Origin).toBe('https://numi.goodyman86-a14.workers.dev');
    expect(cacLanGoi[0].headers.Cookie).toMatch(/^numi_ht=\d+\.[0-9a-f]{64}$/);
    expect(cacLanGoi[0].body.get('xoa-don')).toBe('99');
    expect(cacLanGoi[0].body.get('khoa-xoa')).toBe('khoa-numi-bi-mat');
  });

  it('phân tích đúng thống kê Numi, kết quả tra đơn và tính tăng/giảm so với hôm qua', async () => {
    const htmlDayDu = `
      <p class="mo">Người truy cập: <b>7</b> đang xem, <b>5.259</b> lượt ghé thăm tất cả.<br><small>Chỉ bạn thấy số này.</small></p>
      <div class="mo">Cloudflare Web Analytics<table><tr><td></td><th>Visits</th><th>Page views</th></tr><tr><td>Hôm nay</td><td><b>159</b></td><td><b>359</b></td></tr><tr><td>7 ngày qua</td><td><b>17.877</b></td><td><b>52.762</b></td></tr><tr><td>30 ngày qua</td><td><b>17.410</b></td><td><b>52.240</b></td></tr></table><small>Ghi chú</small></div>
      <div class="mo">Nút "Xem bản đầy đủ", đếm từ 25/12/2026<table><tr><th>Mục</th><th>Thấy nút</th><th>Đã mở</th><th>Tỉ lệ</th></tr><tr><td>Chỉ tay</td><td>65</td><td><b>65</b></td><td>100%</td></tr><tr><td>Tử vi</td><td>725</td><td><b>605</b></td><td>83%</td></tr><tr><td>Bài tây</td><td>12</td><td><b>5</b></td><td>42%</td></tr><tr><td>Nốt ruồi</td><td>0</td><td><b>0</b></td><td></td></tr></table><small>Ghi chú</small></div>
      <div class="mo">Đơn mở bản đầy đủ: <b>1</b> đơn đã hoàn thành.
        <p><small>Kết quả tra "<b>281226 053</b>" (1 đơn):</small></p>
        <table><tr><td><b>NCF 281226 053</b> <code>AAAA BBBB CCCC</code><br><small>49.000đ, 20:00 28/12/2026, đã mở 20:02 28/12/2026</small></td><td><button name="khoa-don" value="53">Khóa lại</button></td></tr></table>
      </div>
    `;

    const tk = phanTichThongKeTuHtmlNumi(htmlDayDu);
    expect(tk.nguoi_truy_cap).toEqual({ dang_xem: 7, tong_ghe_tham: 5259 });
    expect(tk.web_analytics.dong).toHaveLength(3);
    expect(tk.web_analytics.dong[0]).toEqual({ nhan: 'Hôm nay', visits: 159, page_views: 359 });
    expect(tk.xem_du.tu_ngay).toBe('25/12/2026');
    expect(tk.xem_du.danh_sach).toHaveLength(4);
    expect(tk.xem_du.danh_sach[2]).toEqual({ muc: 'Bài tây', thay_nut: 12, da_mo: 5, ti_le: 42 });
    expect(tk.xem_du.danh_sach[3].ti_le).toBeNull();

    const kqTra = phanTichKetQuaTraDonNumi(htmlDayDu);
    expect(kqTra).toHaveLength(1);
    expect(kqTra[0].id).toBe(53);
    expect(kqTra[0].tieu_de).toBe('NCF 281226 053');

    // Bản chụp theo cách đếm cũ (trước mốc 01/01/2027) không được đem so sánh
    await capNhatVaSoSanhXemDuNumi(env.DB, tk.xem_du, '2026-12-31');
    const ngayDauDem = await capNhatVaSoSanhXemDuNumi(env.DB, tk.xem_du, '2027-01-01');
    expect(ngayDauDem.ngay_so_sanh).toBeNull();
    expect(ngayDauDem.danh_sach[0].chenh_thay_nut).toBeNull();

    // Lưu mốc hôm qua (2027-01-02)
    await capNhatVaSoSanhXemDuNumi(
      env.DB,
      {
        tu_ngay: '25/12/2026',
        danh_sach: [
          { muc: 'Chỉ tay', thay_nut: 60, da_mo: 57, ti_le: 95 },
          { muc: 'Tử vi', thay_nut: 700, da_mo: 595, ti_le: 85 },
        ],
      },
      '2027-01-02'
    );

    // So sánh ngày hôm nay (2027-01-03) với hôm qua (2027-01-02)
    const sauSoSanh = await capNhatVaSoSanhXemDuNumi(env.DB, tk.xem_du, '2027-01-03');
    expect(sauSoSanh.ngay_so_sanh).toBe('2027-01-02');
    expect(sauSoSanh.danh_sach[0].chenh_ti_le).toBe(5); // 100 - 95 = +5% (tăng)
    expect(sauSoSanh.danh_sach[0].chenh_da_mo).toBe(8); // 65 - 57 = +8
    expect(sauSoSanh.danh_sach[1].chenh_ti_le).toBe(-2); // 83 - 85 = -2% (giảm)
  });

  it('lấy thống kê Chia sẻ & VIP 7 ngày từ Numi, cắt Top 5 / 10 lượt và xử lý lỗi nhẹ', async () => {
    // Chưa đăng nhập gọi GET /api/numi/chia-se -> 401
    const res401 = await exports.default.fetch('http://example.com/api/numi/chia-se?loc=7_ngay');
    expect(res401.status).toBe(401);

    // Đã đăng nhập -> 200 kèm chia_se_numi (khi chưa có NUMI_ADMIN_KEY trong env test -> lỗi nhẹ)
    const res200 = await exports.default.fetch('http://example.com/api/numi/chia-se?loc=7_ngay', {
      headers: { Authorization: `Bearer ${MAT_KHAU_TEST}` },
    });
    expect(res200.status).toBe(200);
    const body200 = await res200.json();
    expect(body200.ok).toBe(true);
    expect(body200.chia_se_numi.ok).toBe(false);
    expect(body200.chia_se_numi.loc).toBe('7_ngay');

    // Mock fetch thành công: kiểm tra Authorization + Cookie HMAC + query + cắt Top 5 & 10 lượt
    let daGoi = null;
    const top10 = Array.from({ length: 8 }, (_, i) => ({
      ma_ref: `REF${i + 1}A`,
      so_luot_bam_link: 20 - i,
      so_luot_da_dung: 5,
      so_luot_da_cai: 2,
      co_vip: i % 2 === 0,
      ty_le_chuyen_doi: 35,
    }));
    const luot20 = Array.from({ length: 14 }, (_, i) => ({
      ma_ref: `REF${(i % 3) + 1}A`,
      trang_thai: i % 3 === 0 ? 'da_cai' : i % 3 === 1 ? 'da_dung' : 'moi_mo',
      tao_luc: '2026-12-30T08:00:00Z',
    }));

    const mockOk = async (url, init) => {
      daGoi = { url, init };
      return Response.json({
        ok: true,
        loc: '7_ngay',
        tong_ma_ref: 12,
        tong_mo_link: 85,
        tong_da_dung: 21,
        tong_da_cai: 9,
        tong_thiet_bi_vip_con_han: 14,
        ty_le_chuyen_doi: 35.3,
        top_10_ma_ref: top10,
        luot_kich_hoat_gan_nhat: luot20,
      });
    };

    const kqOk = await layThongKeChiaSeNumi(
      { NUMI_ADMIN_KEY: 'khoa-numi-test', NUMI_ORIGIN: 'https://numi.goodyman86-a14.workers.dev' },
      '7_ngay',
      mockOk
    );
    expect(daGoi.url).toBe('https://numi.goodyman86-a14.workers.dev/api/admin/chia-se?loc=7_ngay');
    expect(daGoi.init.headers.Authorization).toBe('Bearer khoa-numi-test');
    expect(daGoi.init.headers.Cookie).toMatch(/^numi_ht=\d+\.[0-9a-f]{64}$/);
    expect(kqOk.ok).toBe(true);
    expect(kqOk.tong_ma_ref).toBe(12);
    expect(kqOk.tong_mo_link).toBe(85);
    expect(kqOk.tong_da_dung).toBe(21);
    expect(kqOk.tong_da_cai).toBe(9);
    expect(kqOk.tong_thiet_bi_vip_con_han).toBe(14);
    expect(kqOk.ty_le_chuyen_doi).toBe(35.3);
    expect(kqOk.top_5_ma_ref).toHaveLength(5);
    expect(kqOk.luot_kich_hoat_gan_nhat).toHaveLength(10);

    // Mock Numi trả 503 -> trả lỗi nhẹ, không ném exception
    const mock503 = async () =>
      Response.json({ ok: false, error: 'Numi đang bảo trì.' }, { status: 503 });
    const kqLoi = await layThongKeChiaSeNumi(
      { NUMI_ADMIN_KEY: 'khoa-numi-test' },
      'hom_nay',
      mock503
    );
    expect(kqLoi.ok).toBe(false);
    expect(kqLoi.loc).toBe('hom_nay');
    expect(kqLoi.loi).toBe('Numi đang bảo trì.');
  });

  const guiSuKien = (body, origin = 'https://numi.goodyman86-a14.workers.dev') =>
    exports.default.fetch('http://example.com/api/track-share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) },
      body: JSON.stringify(body),
    });

  it('POST /api/track-share chỉ mở CORS cho domain của 3 app và từ chối dữ liệu lạ', async () => {
    for (const app of ['numi', 'signvn', 'gio-le']) {
      const origin = `https://${app}.goodyman86-a14.workers.dev`;
      const res = await exports.default.fetch('http://example.com/api/track-share', {
        method: 'OPTIONS',
        headers: { Origin: origin },
      });
      expect(res.status).toBe(204);
      expect(res.headers.get('Access-Control-Allow-Origin')).toBe(origin);
      expect(res.headers.get('Access-Control-Allow-Headers')).toContain('Content-Type');
    }

    const hopLe = { du_an: 'numi', loai_su_kien: 'share_click', nguon: 'link' };
    const resLa = await guiSuKien(hopLe, 'https://trang-la.example');
    expect(resLa.status).toBe(403);
    expect(resLa.headers.get('Access-Control-Allow-Origin')).not.toBe('https://trang-la.example');

    expect((await guiSuKien({ ...hopLe, du_an: 'khong-co' })).status).toBe(400);
    expect((await guiSuKien({ ...hopLe, loai_su_kien: 'xem' })).status).toBe(400);
    expect((await exports.default.fetch('http://example.com/api/track-share')).status).toBe(405);
  });

  it('đếm chia sẻ, mở, cài app theo dự án, nguồn, hôm nay (giờ VN) và gộp cả hub', async () => {
    const truoc = await layThongKeChiaSe(env.DB); // tự tạo bảng khi chưa chạy migration
    expect(truoc.tat_ca.tong).toEqual({ share_click: 0, share_open: 0, app_install: 0 });

    for (const suKien of [
      { du_an: 'numi', loai_su_kien: 'share_click', nguon: 'link' },
      { du_an: 'numi', loai_su_kien: 'share_click', nguon: 'qr' },
      { du_an: 'numi', loai_su_kien: 'share_open', nguon: 'share' },
      { du_an: 'numi', loai_su_kien: 'app_install', nguon: 'link' },
      { du_an: 'lumen', loai_su_kien: 'share_open', nguon: 'qr' },
      { du_an: 'lumenvn', loai_su_kien: 'share_open' },
    ]) {
      const res = await guiSuKien(suKien);
      expect(res.status).toBe(201);
    }

    const { results } = await env.DB.prepare(
      'SELECT du_an, loai_su_kien, nguon FROM su_kien_chia_se ORDER BY id'
    ).all();
    expect(results[2].nguon).toBe('link'); // ?ref=share tính là link
    expect(results[3].nguon).toBeNull(); // cài app không gắn nguồn
    expect(results[5]).toEqual({ du_an: 'lumen', loai_su_kien: 'share_open', nguon: null });

    const res = await exports.default.fetch('http://example.com/api/tong-hop', {
      headers: { Authorization: `Bearer ${MAT_KHAU_TEST}` },
    });
    const tongHop = await res.json();
    const numi = tongHop.du_an.find((d) => d.id === 'numi').chia_se;
    const lumen = tongHop.du_an.find((d) => d.id === 'lumenvn').chia_se;
    expect(numi.tong).toEqual({ share_click: 2, share_open: 1, app_install: 1 });
    expect(numi.link).toEqual({ share_click: 1, share_open: 1, app_install: 0 });
    expect(numi.qr).toEqual({ share_click: 1, share_open: 0, app_install: 0 });
    expect(lumen.tong.share_open).toBe(2);
    expect(tongHop.tong_quan.chia_se.hom_nay).toEqual({
      share_click: 2,
      share_open: 3,
      app_install: 1,
    });

    // Nửa đêm giờ VN là 17:00 UTC hôm trước
    await env.DB.batch([
      env.DB.prepare('DELETE FROM su_kien_chia_se'),
      env.DB.prepare(
        `INSERT INTO su_kien_chia_se (created_at, du_an, loai_su_kien) VALUES
         ('2026-12-30 16:59:59', 'signvn', 'share_click'),
         ('2026-12-30 17:00:00', 'signvn', 'share_click')`
      ),
    ]);
    const tk = await layThongKeChiaSe(env.DB, new Date('2026-12-31T03:00:00Z'));
    expect(tk.theo_du_an.signvn.tong.share_click).toBe(2);
    expect(tk.theo_du_an.signvn.hom_nay.share_click).toBe(1);
  });

  it('trả số người đang xem của SignVN, Lumen VN và để null khi không đọc được', async () => {
    const res = await exports.default.fetch('http://example.com/api/tong-hop', {
      headers: { Authorization: `Bearer ${MAT_KHAU_TEST}` },
    });
    const { du_an: duAn } = await res.json();
    expect(duAn.find((d) => d.id === 'signvn')).toMatchObject({ dang_xem: 4, phien_o_lai: 29 });
    expect(duAn.find((d) => d.id === 'lumenvn')).toMatchObject({ dang_xem: 0, phien_o_lai: 150 });
    expect(duAn.find((d) => d.id === 'numi')).toMatchObject({ dang_xem: null, phien_o_lai: null });

    expect(await layDangXem({})).toEqual({
      signvn: { dang_xem: null, phien_o_lai: null },
      lumenvn: { dang_xem: null, phien_o_lai: null },
    });
  });

  it('bù góp ý SignVN còn thiếu, không trùng bản trình duyệt đã gửi', async () => {
    const hopThu = env.HOP_THU_SIGNVN.get(env.HOP_THU_SIGNVN.idFromName('signvn'));
    const thu = (id, luc, t, them = {}) => ({ id, luc, t, ct: '', nguon: 'nguoi', may: '', ma: '', ...them });
    await hopThu.datThu([
      thu(5, new Date().toISOString(), 'vừa gửi, chờ trình duyệt'),
      thu(4, '2026-12-30T01:00:00.000Z', 'thư thử', { nguon: 'may' }),
      thu(3, '2026-12-29T05:00:00.000Z', 'đã có trên hub', { ma: 'P.102' }),
      thu(2, '2026-12-27T05:00:00.000Z', 'trùng chữ khác ngày'),
      thu(1, '2026-12-26T05:00:00.000Z', 'trùng chữ khác ngày', { ct: 'a@b.vn' }),
    ]);
    await env.DB.prepare(
      "INSERT INTO gop_y (project_id, noi_dung, trang_thai, created_at) VALUES ('signvn', '[P.102] đã có trên hub', 'xong', '2026-12-29 05:00:02')"
    ).run();

    const soLan = await Promise.all([buGopYSignVN(env), buGopYSignVN(env)]);
    expect(soLan[0].vua_bu + soLan[1].vua_bu).toBe(2);
    expect(soLan[0]).toMatchObject({ tong: 5, may_thu: 1 });

    const res = await exports.default.fetch('http://example.com/api/tong-hop', {
      headers: { Authorization: `Bearer ${MAT_KHAU_TEST}` },
    });
    const { gop_y: gopY } = await res.json();
    expect(gopY.map((g) => [g.noi_dung, g.trang_thai, g.created_at, g.lien_he])).toEqual([
      ['[P.102] đã có trên hub', 'xong', '2026-12-29 05:00:02', ''],
      ['trùng chữ khác ngày', 'moi', '2026-12-27 05:00:00', ''],
      ['trùng chữ khác ngày', 'moi', '2026-12-26 05:00:00', 'a@b.vn'],
    ]);

    await hopThu.datThu([]);
    expect(await buGopYSignVN({})).toBeNull();
  });

  it('đếm mục chưa xử lý của Lumen VN, bỏ góp ý và mục đã xong, chỉ giữ link an toàn', async () => {
    const res = await exports.default.fetch('http://example.com/api/tong-hop', {
      headers: { Authorization: `Bearer ${MAT_KHAU_TEST}` },
    });
    const chu = await res.text();
    const { danh_sach: danhSach, ...dem } = JSON.parse(chu).viec_lumen;
    expect(dem).toEqual({ tong: 4, them: 2, sua: 1, loi: 1, baocao: 0 });
    expect(danhSach.map((m) => m.id)).toEqual([1, 2, 3, 5]);
    expect(danhSach[2].link_sua).toBe('https://gio-le.goodyman86-a14.workers.dev/#/nha-tho/50');
    expect(chu).not.toContain('javascript:');
    expect(chu).not.toContain('gop-y-rieng');

    expect(await layViecLumen({})).toBeNull();
  });

  it('đánh dấu mục Lumen VN đã xử lý, cần đăng nhập và mã hợp lệ', async () => {
    const goi = (body, headers = { Authorization: `Bearer ${MAT_KHAU_TEST}` }) =>
      exports.default.fetch('http://example.com/api/lumen/da-xu-ly', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
      });

    expect((await goi({ id: 3 }, {})).status).toBe(401);
    expect((await goi({ id: '3&x=1' })).status).toBe(400);
    const { viec_lumen: viec } = await (await goi({ id: 3 })).json();
    expect(viec.tong).toBe(3);
    expect(viec.danh_sach.map((m) => m.id)).toEqual([1, 2, 5]);
  });

  it('số Cloudflare: cộng từ từng ngày, hỏi lại khi bị lấy mẫu, mốc dài không nhỏ hơn mốc ngắn', async () => {
    const dong = (visits, sampleInterval) => [{ count: visits, sum: { visits }, avg: { sampleInterval } }];
    const cacLan = [
      { n0: dong(10, 10), n1: dong(3, 1), n20: dong(40, 10) },
      { n0: dong(8, 1), n1: [], n20: dong(35, 1) },
    ];
    let lan = 0;
    const kq = await layThongKeMotSite({}, 'thu.example', true, async () =>
      Response.json({ data: { viewer: { accounts: [cacLan[lan++]] } } })
    );
    expect(lan).toBe(2);
    expect([kq.hom_nay, kq.bay_ngay, kq.ba_muoi_ngay].map((m) => m.visits)).toEqual([8, 11, 46]);
  });

  it('gộp nguồn khách và thiết bị theo visits, app lỗi không kéo app khác', async () => {
    const ten = {
      '': 'Mở thẳng',
      'l.facebook.com': 'Facebook',
      'com.facebook.katana': 'Facebook',
      'www.google.com.vn': 'Google',
      'mail.google.com': 'Gmail',
      'com.zing.zalo': 'Zalo',
      'zalo.me': 'Zalo',
      'signvn.goodyman86-a14.workers.dev': 'SignVN',
      'notfacebook.com': 'notfacebook.com',
      'com.lumenvn.app': 'App Lumen VN (Android)',
      'ntp.msn.com': 'MSN (trang chủ Edge)',
    };
    const luc = Date.parse('2026-12-31T07:46:00Z');
    expect(layMocBatDau('numi', luc)).toBe('2026-12-24T07:46:00Z');
    expect(layMocBatDau('lumenvn', luc)).toBe('2026-12-24T17:00:00Z');
    for (const [host, mong] of Object.entries(ten)) expect(datTenNguon(host)).toBe(mong);

    const nhom = [5, 4, 3, 0].map((visits, i) => ({ sum: { visits }, dimensions: { x: `n${i}` } }));
    expect(gopTheoTen(nhom, (d) => d.x, 1)).toEqual({
      tong: 12,
      dong: [
        { ten: 'n0', visits: 5 },
        { ten: 'Khác', visits: 7 },
      ],
    });

    expect(await layNguonKhach({})).toBeNull();
    const im = vi.spyOn(console, 'error').mockImplementation(() => {});
    const kq = await layNguonKhach(
      { CF_ACCOUNT_ID: 'a', CF_ANALYTICS_TOKEN: 'b' },
      {
        boQuaCache: true,
        fetchImpl: async (_url, init) => {
          const { host } = JSON.parse(init.body).variables;
          if (host.startsWith('gio-le')) return Response.json({ errors: [{ message: 'hết hạn mức' }] });
          return Response.json({
            data: {
              viewer: {
                accounts: [
                  {
                    nguon: [
                      { sum: { visits: 6 }, dimensions: { refererHost: 'm.facebook.com' } },
                      { sum: { visits: 2 }, dimensions: { refererHost: 'l.facebook.com' } },
                      { sum: { visits: 0 }, dimensions: { refererHost: host } },
                    ],
                    thiet_bi: [{ sum: { visits: 8 }, dimensions: { deviceType: 'mobile' } }],
                  },
                ],
              },
            },
          });
        },
      }
    );
    im.mockRestore();
    expect(kq.numi.nguon).toEqual({ tong: 8, dong: [{ ten: 'Facebook', visits: 8 }] });
    expect(kq.signvn.thiet_bi.dong).toEqual([{ ten: 'Điện thoại', visits: 8 }]);
    expect(kq.lumenvn).toEqual({ ok: false, loi: 'hết hạn mức' });
  });

  it('cache GET /api/tong-hop, force=1 lấy số mới, đổi trạng thái góp ý thì xóa cache', async () => {
    const goi = (duoi = '', headers = { Authorization: `Bearer ${MAT_KHAU_TEST}` }) =>
      exports.default.fetch(`http://example.com/api/tong-hop${duoi}`, { headers });
    const themLuotXem = () =>
      exports.default.fetch('http://example.com/api/view', {
        method: 'POST',
        body: JSON.stringify({ project_id: 'numi' }),
      });

    const lan1 = await goi();
    expect(lan1.headers.get('X-Hub-Cache')).toBe('MISS');
    const duLieu1 = await lan1.json();
    expect(duLieu1.tong_quan.hom_nay).toBe(0);
    await themLuotXem();

    const lan2 = await goi();
    expect(lan2.headers.get('X-Hub-Cache')).toMatch(/^HIT-/);
    expect(lan2.headers.get('Cache-Control')).toBe('no-store');
    expect(await lan2.json()).toEqual(duLieu1);

    // Có cache vẫn phải đăng nhập, kể cả với force=1
    expect((await goi('', {})).status).toBe(401);
    expect((await goi('?force=1', {})).status).toBe(401);

    // Bộ lọc khác có bản cache riêng; force=1 làm mới mọi bộ lọc
    const loc7 = await goi('?loc_chia_se=7_ngay');
    expect(loc7.headers.get('X-Hub-Cache')).toBe('MISS');
    expect((await loc7.json()).chia_se_numi.loc).toBe('7_ngay');
    await themLuotXem();
    const ep = await goi('?loc_chia_se=7_ngay&force=1');
    expect(ep.headers.get('X-Hub-Cache')).toBe('BYPASS');
    expect((await ep.json()).tong_quan.hom_nay).toBe(2);
    const sauEp = await goi('?loc_chia_se=7_ngay');
    expect(sauEp.headers.get('X-Hub-Cache')).toMatch(/^HIT-/);
    expect((await sauEp.json()).tong_quan.hom_nay).toBe(2);
    expect((await (await goi()).json()).tong_quan.hom_nay).toBe(2);

    // Góp ý mới từ người ngoài không xóa cache, quản trị viên đổi trạng thái thì có
    const resGopY = await exports.default.fetch('http://example.com/api/gop-y', {
      method: 'POST',
      body: JSON.stringify({ project_id: 'numi', noi_dung: 'Thử cache' }),
    });
    const { gop_y: gopY } = await resGopY.json();
    expect((await goi()).headers.get('X-Hub-Cache')).toMatch(/^HIT-/);
    await exports.default.fetch(`http://example.com/api/gop-y/${gopY.id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${MAT_KHAU_TEST}` },
      body: JSON.stringify({ trang_thai: 'dang_ngo' }),
    });
    const sauPatch = await goi();
    expect(sauPatch.headers.get('X-Hub-Cache')).toBe('MISS');
    expect((await sauPatch.json()).gop_y[0].trang_thai).toBe('dang_ngo');
  });

  it('dùng bộ nhớ Worker khi Cache API không chạy, hết hạn thì bỏ, không ghi số đọc trước khi xóa', async () => {
    const goc = 'http://example.com';
    const gia = {
      match: vi.spyOn(caches.default, 'match').mockResolvedValue(undefined),
      put: vi.spyOn(caches.default, 'put').mockRejectedValue(new Error('không hỗ trợ')),
    };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await ghiCache(goc, 'tat_ca', '{"a":1}', 120, layTheHeCache());
      expect(await docCache(goc, 'tat_ca')).toEqual({ noiDung: '{"a":1}', tang: 'memory' });

      const bayGio = Date.now();
      const dongHo = vi.spyOn(Date, 'now').mockReturnValue(bayGio + 121_000);
      expect(await docCache(goc, 'tat_ca')).toBeNull();
      dongHo.mockRestore();

      const theHeCu = layTheHeCache();
      await xoaCache(goc, LOC_CHIA_SE_HOP_LE);
      await ghiCache(goc, 'tat_ca', '{"a":2}', 120, theHeCu);
      expect(await docCache(goc, 'tat_ca')).toBeNull();
      expect(gia.put).toHaveBeenCalledTimes(1);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it('tách giờ tạo và giờ mở từ chi tiết đơn Numi', () => {
    expect(tachGioDonNumi('99.000đ, 07:10 29/12/2026, đã mở 07:12 29/12/2026, 1/3 thiết bị')).toEqual({
      tao_luc: Date.parse('2026-12-29T07:10:00+07:00'),
      mo_luc: Date.parse('2026-12-29T07:12:00+07:00'),
      chi_tiet_gon: '99.000đ, 1/3 thiết bị',
    });
    // Numi dùng dateStyle short nên năm có thể chỉ có 2 số
    expect(tachGioDonNumi('49.000đ, 08:15 1/1/27, khách báo đã chuyển')).toEqual({
      tao_luc: Date.parse('2027-01-01T08:15:00+07:00'),
      mo_luc: null,
      chi_tiet_gon: '49.000đ, khách báo đã chuyển',
    });
    expect(tachGioDonNumi('49.000đ').chi_tiet_gon).toBe('49.000đ');
  });

  it('ghép đơn NCF với tin ngân hàng, báo lệch tiền, nội dung và giờ', () => {
    const luc = (gio) => Date.parse(`2026-12-30T${gio}:00+07:00`);
    const don = (id, tieu_de, gia = 20000) => ({ id, tieu_de, gia, tao_luc: luc('10:00'), mo_luc: luc('10:09') });
    const gd = (noi_dung, so_tien = 20000, gio = '10:02') => ({ noi_dung, so_tien, thoi_gian: luc(gio) });

    const kq = ghepDoiChieu(
      [
        don(1, 'NCF 301226 049 TUVI'),
        don(2, 'NCF 301226 050 IQ'),
        don(3, 'NCF 301226 051 EQ'),
        don(4, 'NCF 301226 052 80NAM', 10000),
        don(5, 'NCF 301226 053 TAROT'),
        don(6, 'NCF 301226 054 FULL30', 49000),
      ],
      [
        gd('ncf.301226.049.tuvi'),
        gd('NCF 301226 050 IQ', 15000),
        gd('NCF 301226 051 TUVI'),
        gd('NCF 301226 052 80NAMFT263', 10000),
        gd('NCF 301226 054 FULL30', 20000, '09:00'),
        gd('NCF 301226 054 FULL30', 49000, '09:30'),
      ]
    );

    expect(kq[1]).toMatchObject({
      as_noi_dung: 'ncf.301226.049.tuvi',
      as_thoi_gian: '2026-12-30T03:02:00.000Z',
      as_so_tien: 20000,
      lech_tien: false,
      lech_noi_dung: false,
      lech_phut_hub: null,
      lech_phut_mo: 7,
    });
    expect(kq[2]).toMatchObject({ lech_tien: true, lech_noi_dung: false });
    expect(kq[3]).toMatchObject({ lech_tien: false, lech_noi_dung: true });
    expect(kq[4]).toMatchObject({ lech_tien: false, lech_noi_dung: false });
    expect(kq[5]).toBeUndefined();
    expect(kq[6]).toMatchObject({ as_so_tien: 49000, so_lan_chuyen: 2, lech_tien: false, lech_phut_hub: 30 });

    expect(tinhLechPhut(luc('10:06'), luc('10:02'))).toBeNull();
    expect(tinhLechPhut(luc('10:07'), luc('10:02') + 59000)).toBe(5);
    expect(tinhLechPhut(luc('10:00'), luc('10:30'))).toBe(-30);
    const nuaDem = Date.parse('2026-12-31T00:01:00+07:00');
    expect(tinhLechPhut(nuaDem, nuaDem - 2 * 60000)).toBe(2); // khác ngày
  });

  it('đọc Apps Script đúng khóa, giữ bộ nhớ ngắn và không ném lỗi khi hỏng', async () => {
    xoaBoNhoDoiChieu();
    const cauHinh = { NUMI_AS_URL: 'https://script.google.com/macros/s/thu/exec', NUMI_AS_KEY: 'khoa-doc' };
    const banGhi = { as_noi_dung: 'NCF 301226 049 TUVI', as_thoi_gian: '2026-12-30T03:02:00.000Z', as_so_tien: 20000 };
    const goi = vi.fn(async () => Response.json({ ok: true, danh_sach: [banGhi, { as_noi_dung: 'hỏng' }] }));

    const kq = await layGiaoDichAppsScript(cauHinh, { fetchImpl: goi });
    expect(kq).toMatchObject({ da_cau_hinh: true, loi: '' });
    expect(kq.danh_sach).toHaveLength(1);
    expect(JSON.parse(goi.mock.calls[0][1].body)).toEqual({ hanh_dong: 'doi-chieu-numi', key: 'khoa-doc' });
    await layGiaoDichAppsScript(cauHinh, { fetchImpl: goi });
    expect(goi).toHaveBeenCalledTimes(1);
    await layGiaoDichAppsScript(cauHinh, { fetchImpl: goi, boQuaBoNho: true });
    expect(goi).toHaveBeenCalledTimes(2);

    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const hong of [
      async () => new Response('<html>Lỗi</html>'),
      async () => Response.json({ ok: false, error: 'unauthorized' }),
      async () => {
        throw new Error('mất mạng');
      },
    ]) {
      const loi = await layGiaoDichAppsScript(cauHinh, { fetchImpl: hong, boQuaBoNho: true });
      expect(loi.danh_sach).toEqual([]);
      expect(loi.loi).not.toBe('');
    }
    vi.restoreAllMocks();
    xoaBoNhoDoiChieu();
  });

  it('API đối chiếu cần đăng nhập và trả rỗng khi chưa nối Apps Script', async () => {
    const goi = (headers) =>
      exports.default.fetch('http://example.com/api/numi/doi-chieu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ danh_sach: [{ id: 1, tieu_de: 'NCF 301226 049 TUVI', gia: 20000 }] }),
      });
    expect((await goi({})).status).toBe(401);
    const res = await goi({ Authorization: `Bearer ${MAT_KHAU_TEST}` });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, da_cau_hinh: false, theo_don: {} });
  });

  it('đánh dấu đơn lệch đã kiểm tra, bỏ đánh dấu và hiện lại khi lệch kiểu khác', async () => {
    const goi = (body, headers = { Authorization: `Bearer ${MAT_KHAU_TEST}` }) =>
      exports.default.fetch('http://example.com/api/numi/da-kiem-tra', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
      });
    const don = [{ id: 7, tieu_de: 'NCF 301226 050 IQ', gia: 20000 }];
    const gd = (so_tien) => [{ noi_dung: 'NCF 301226 050 IQ', so_tien, thoi_gian: 1 }];
    const { dau_lech } = ghepDoiChieu(don, gd(15000))[7];

    expect((await goi({ id: 7, dau_lech, da_kiem_tra: true }, {})).status).toBe(401);
    expect((await goi({ id: 7, dau_lech: '', da_kiem_tra: true })).status).toBe(400);

    expect((await goi({ id: 7, dau_lech, da_kiem_tra: true })).status).toBe(200);
    const daLuu = await layDonDaKiemTra(env.DB);
    expect(ghepDoiChieu(don, gd(15000), daLuu)[7]).toMatchObject({ lech_tien: true, da_kiem_tra: true });
    expect(ghepDoiChieu(don, gd(5000), daLuu)[7].da_kiem_tra).toBe(false);
    expect(ghepDoiChieu(don, gd(20000), daLuu)[7]).toMatchObject({ dau_lech: '', da_kiem_tra: false });

    await goi({ id: 7, dau_lech, da_kiem_tra: false });
    expect(await layDonDaKiemTra(env.DB)).toEqual({});
  });

  it('phân biệt đơn hệ thống tự mở với đơn admin mở tay', () => {
    const luc = (gio) => Date.parse(`2026-12-30T${gio}+07:00`);
    const don = (id, so, gio) => ({ id, tieu_de: `NCF 301226 ${so} IQ`, gia: 20000, mo_luc: gio ? luc(`${gio}:00`) : undefined });
    const gd = (so, gio, so_tien = 20000, muc = 'IQ') => ({ noi_dung: `NCF 301226 ${so} ${muc}`, so_tien, thoi_gian: luc(gio) });
    const kq = doanCachMo(
      [
        don(1, '018', '14:06'), // cùng phút
        don(2, '019', '14:07'), // tin tới giây 58, mở sang phút sau
        don(3, '002', '07:54'), // không có tin
        don(4, '020', '14:30'), // có tin nhưng mở trễ
        don(5, '021', '14:10'), // thiếu tiền nên hệ thống không tự mở
        don(6, '022', '14:10'), // sai nội dung
        don(7, '023', null), // chưa mở
        don(8, '001', '00:10'), // trước giao dịch đầu tiên trong Sheet
      ],
      [
        gd('900', '01:00:00'),
        gd('018', '14:06:42'),
        gd('019', '14:06:58'),
        gd('020', '14:08:00'),
        gd('021', '14:10:01', 15000),
        gd('022', '14:10:01', 20000, 'EQ'),
      ]
    );
    expect(kq).toEqual({ 1: 'auto', 2: 'auto', 3: 'manual', 4: 'manual', 5: 'manual', 6: 'manual' });
    expect(doanCachMo([don(1, '018', '14:06')], [])).toEqual({});
  });

  it('EngForKid: app quản lý lỗi hoặc chưa nối thì báo lỗi, không làm hỏng trang', async () => {
    expect(await layDuLieuEngForKid({})).toMatchObject({ ok: false, loi: 'Chưa nối với app quản lý' });
    const hong = { laySoLieu: async () => ({ ok: false, loi: 'App quản lý trả mã 500' }) };
    expect(await layDuLieuEngForKid({ ENGFORKID: hong })).toMatchObject({ ok: false, loi: 'App quản lý trả mã 500' });
  });

  it('nhận lượt chia sẻ của engforkid.com và trả về cùng số của EngForKid', async () => {
    const res = await exports.default.fetch('http://example.com/api/track-share', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://engforkid.com' },
      body: JSON.stringify({ du_an: 'engforkid', loai_su_kien: 'share_click', nguon: 'link' }),
    });
    expect(res.status).toBe(201);
    const tk = await layThongKeChiaSe(env.DB);
    expect(tk.theo_du_an.engforkid.tong.share_click).toBe(1);
  });

  it('đếm người đang xem web và app EngForKid, bỏ trang lạ', async () => {
    const gui = (origin, phien) =>
      exports.default.fetch('http://example.com/api/dang-xem', {
        method: 'POST',
        headers: { Origin: origin },
        body: JSON.stringify({ phien }),
      });
    expect((await gui('https://engforkid.com', 'phien-web-1')).status).toBe(200);
    expect((await gui('https://engforkid.com', 'phien-web-1')).status).toBe(200);
    expect((await gui('https://admin.engforkid.com', 'phien-app-1')).status).toBe(200);
    expect((await gui('https://la.example', 'phien-la-01')).status).toBe(403);
    expect(await demDangXem(env.DB)).toEqual({ web: 1, app: 1 });
    expect(await demDangXem(env.DB, Math.floor(Date.now() / 1000) + 600)).toEqual({ web: 0, app: 0 });
  });

  async function taoCapKhoaVapidTest() {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
      'verify',
    ]);
    const pubRaw = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
    const privJwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
    return {
      VAPID_PUBLIC_KEY: maHoaBase64Url(pubRaw),
      VAPID_PRIVATE_KEY: privJwk.d,
      publicKey: kp.publicKey,
    };
  }

  async function taoSubTest(endpoint = 'https://fcm.googleapis.com/fcm/send/thiet-bi-1') {
    const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
      'deriveBits',
    ]);
    const pubRaw = new Uint8Array(await crypto.subtle.exportKey('raw', kp.publicKey));
    const authBytes = crypto.getRandomValues(new Uint8Array(16));
    const p256dh = maHoaBase64Url(pubRaw);
    const auth = maHoaBase64Url(authBytes);
    return {
      endpoint,
      p256dh,
      auth,
      keys: { p256dh, auth },
      uaPublic: pubRaw,
      authBytes,
      keyPair: kp,
    };
  }

  async function giaiMaPayloadTest(payloadBytes, sub) {
    const view = new DataView(
      payloadBytes.buffer,
      payloadBytes.byteOffset,
      payloadBytes.byteLength
    );
    const salt = payloadBytes.slice(0, 16);
    expect(view.getUint32(16, false)).toBe(4096);
    const idlen = payloadBytes[20];
    expect(idlen).toBe(65);
    const asPublic = payloadBytes.slice(21, 21 + idlen);
    expect(asPublic[0]).toBe(4);
    const ciphertext = payloadBytes.slice(21 + idlen);

    const enc = new TextEncoder();
    const noi = (...arrs) => {
      const out = new Uint8Array(arrs.reduce((s, a) => s + a.length, 0));
      let off = 0;
      for (const a of arrs) {
        out.set(a, off);
        off += a.length;
      }
      return out;
    };
    const hkdf = async (s, ikm, info, len) => {
      const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
      return new Uint8Array(
        await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: s, info }, k, len * 8)
      );
    };
    const asKey = await crypto.subtle.importKey(
      'raw',
      asPublic,
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      []
    );
    const secret = new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: 'ECDH', public: asKey },
        sub.keyPair.privateKey,
        256
      )
    );
    const ikm = await hkdf(
      sub.authBytes,
      secret,
      noi(enc.encode('WebPush: info\0'), sub.uaPublic, asPublic),
      32
    );
    const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
    const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
    const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
    const plain = new Uint8Array(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aes, ciphertext)
    );
    expect(plain[plain.length - 1]).toBe(2);
    return JSON.parse(new TextDecoder().decode(plain.slice(0, -1)));
  }

  it('mã hóa Web Push chuẩn RFC 8291 (aes128gcm) và ký VAPID ES256 hợp lệ', async () => {
    const vapid = await taoCapKhoaVapidTest();
    const sub = await taoSubTest();

    const goc = {
      title: 'Numi · Đơn NCF mới',
      body: 'NCF 020127 001 · 49.000đ',
      url: '/?tab=numi&muc=don_ncf',
      tag: 'numi-don-moi',
      icon: '/logo-du-an/numi.png',
    };
    const maHoa = await maHoaPayloadWebPush(sub, JSON.stringify(goc));
    expect(await giaiMaPayloadTest(maHoa, sub)).toEqual(goc);

    const header = await taoHeaderVapid(
      { ...vapid, VAPID_SUBJECT: 'mailto:admin@xuvi.test' },
      sub.endpoint,
      1798880000000
    );
    const khop = header.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/);
    expect(khop).not.toBeNull();
    expect(khop[4]).toBe(vapid.VAPID_PUBLIC_KEY);
    const jwtHeader = JSON.parse(new TextDecoder().decode(giaiMaBase64Url(khop[1])));
    const jwtPayload = JSON.parse(new TextDecoder().decode(giaiMaBase64Url(khop[2])));
    expect(jwtHeader).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(jwtPayload.aud).toBe('https://fcm.googleapis.com');
    expect(jwtPayload.sub).toBe('mailto:admin@xuvi.test');

    const hopLe = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      vapid.publicKey,
      giaiMaBase64Url(khop[3]),
      new TextEncoder().encode(`${khop[1]}.${khop[2]}`)
    );
    expect(hopLe).toBe(true);

    expect(chuanHoaDangKyPush({ endpoint: 'https://evil.example/push', keys: sub.keys }).ok).toBe(
      false
    );
    expect(
      chuanHoaDangKyPush({ subscription: { endpoint: sub.endpoint, keys: sub.keys } }, 'iPhone')
        .ok
    ).toBe(true);
  });

  it('kiểm tra xác thực và mã lỗi cho /api/push-subscribe, /api/push-test và /api/push-notify', async () => {
    // Thiếu xác thực -> 401
    expect((await exports.default.fetch('http://example.com/api/push-subscribe')).status).toBe(401);
    expect(
      (await exports.default.fetch('http://example.com/api/push-subscribe', { method: 'POST' }))
        .status
    ).toBe(401);
    expect(
      (await exports.default.fetch('http://example.com/api/push-subscribe', { method: 'DELETE' }))
        .status
    ).toBe(401);
    expect(
      (await exports.default.fetch('http://example.com/api/push-test', { method: 'POST' })).status
    ).toBe(401);
    expect(
      (await exports.default.fetch('http://example.com/api/push-notify', { method: 'POST' })).status
    ).toBe(401);

    // Chưa cấu hình VAPID/Supabase -> GET 200 (da_cau_hinh: false), POST/DELETE/test 503
    const resGet = await exports.default.fetch('http://example.com/api/push-subscribe', {
      headers: { Authorization: `Bearer ${MAT_KHAU_TEST}` },
    });
    expect(resGet.status).toBe(200);
    expect(await resGet.json()).toEqual({
      ok: true,
      da_cau_hinh: false,
      vapid_public_key: '',
      so_thiet_bi: 0,
      da_dang_ky: false,
    });
    expect(
      (
        await exports.default.fetch('http://example.com/api/push-subscribe', {
          method: 'POST',
          headers: { Authorization: `Bearer ${MAT_KHAU_TEST}` },
        })
      ).status
    ).toBe(503);
    expect(
      (
        await exports.default.fetch('http://example.com/api/push-test', {
          method: 'POST',
          headers: { Authorization: `Bearer ${MAT_KHAU_TEST}` },
        })
      ).status
    ).toBe(503);

    // Đủ cấu hình -> kiểm tra POST/DELETE /api/push-subscribe và POST /api/push-notify bằng PUSH_WEBHOOK_SECRET
    const vapid = await taoCapKhoaVapidTest();
    const sub = await taoSubTest('https://web.push.apple.com/test-iphone');
    const customEnv = {
      ...env,
      VAPID_PUBLIC_KEY: vapid.VAPID_PUBLIC_KEY,
      VAPID_PRIVATE_KEY: vapid.VAPID_PRIVATE_KEY,
      SUPABASE_URL: 'https://supabase.test',
      SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test_key',
      PUSH_WEBHOOK_SECRET: 'khoa-webhook-bi-mat',
    };

    const cacLenhGoi = [];
    vi.stubGlobal('fetch', async (url, init = {}) => {
      cacLenhGoi.push({ url: String(url), method: init.method || 'GET', init });
      if (String(url).startsWith('https://supabase.test/rest/v1/xuvihub_push_subscriptions')) {
        if ((init.method || 'GET') === 'GET') {
          return Response.json([
            {
              endpoint: sub.endpoint,
              p256dh: sub.p256dh,
              auth: sub.auth,
              device_label: 'iPhone · Safari',
            },
          ]);
        }
        return new Response(null, { status: 204 });
      }
      return new Response(null, { status: 201 });
    });

    try {
      const resBadSub = await worker.fetch(
        new Request('http://example.com/api/push-subscribe', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${MAT_KHAU_TEST}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ endpoint: 'https://bad.example/1', keys: sub.keys }),
        }),
        customEnv,
        { waitUntil: () => {} }
      );
      expect(resBadSub.status).toBe(400);

      const resSave = await worker.fetch(
        new Request('http://example.com/api/push-subscribe', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${MAT_KHAU_TEST}`,
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1',
          },
          body: JSON.stringify({ subscription: { endpoint: sub.endpoint, keys: sub.keys } }),
        }),
        customEnv,
        { waitUntil: () => {} }
      );
      expect(resSave.status).toBe(200);
      expect(await resSave.json()).toEqual({ ok: true, device_label: 'iPhone · Safari' });

      const resBadUrl = await worker.fetch(
        new Request('http://example.com/api/push-notify', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer khoa-webhook-bi-mat',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ title: 'Test', url: 'https://evil.example' }),
        }),
        customEnv,
        { waitUntil: () => {} }
      );
      expect(resBadUrl.status).toBe(400);

      const resNotify = await worker.fetch(
        new Request('http://example.com/api/push-notify', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer khoa-webhook-bi-mat',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            title: 'Numi · Test Webhook',
            body: 'Đơn mới 49.000đ',
            url: '/?tab=numi&muc=don_ncf',
            tag: 'numi-test',
            du_an: 'numi',
          }),
        }),
        customEnv,
        { waitUntil: () => {} }
      );
      expect(resNotify.status).toBe(200);
      expect(await resNotify.json()).toEqual({
        ok: true,
        tong: 1,
        da_gui: 1,
        that_bai: 0,
        da_xoa: 0,
      });

      const lanGuiPush = cacLenhGoi.find((c) => c.url === sub.endpoint);
      expect(await giaiMaPayloadTest(lanGuiPush.init.body, sub)).toEqual({
        title: 'Numi · Test Webhook',
        body: 'Đơn mới 49.000đ',
        url: '/?tab=numi&muc=don_ncf',
        tag: 'numi-test',
        icon: '/logo-du-an/numi.png',
      });

      const resDel = await worker.fetch(
        new Request('http://example.com/api/push-subscribe', {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${MAT_KHAU_TEST}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }),
        customEnv,
        { waitUntil: () => {} }
      );
      expect(resDel.status).toBe(200);
      expect(
        cacLenhGoi.some(
          (c) =>
            c.method === 'DELETE' &&
            c.url.includes(encodeURIComponent(sub.endpoint))
        )
      ).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('sendPushNotification tự động xóa subscription khỏi Supabase khi endpoint trả 404 hoặc 410', async () => {
    const vapid = await taoCapKhoaVapidTest();
    const subOk = await taoSubTest('https://fcm.googleapis.com/fcm/send/ok-1');
    const sub404 = await taoSubTest('https://fcm.googleapis.com/fcm/send/het-han-404');
    const sub410 = await taoSubTest('https://web.push.apple.com/het-han-410');
    const sub500 = await taoSubTest('https://push.services.mozilla.com/loi-tam-500');

    const cacXoa = [];
    const mockFetch = async (url, init = {}) => {
      const u = String(url);
      if (u.startsWith('https://supabase.test/rest/v1/xuvihub_push_subscriptions')) {
        if (init.method === 'DELETE') {
          cacXoa.push(u);
          return new Response(null, { status: 204 });
        }
        return Response.json([subOk, sub404, sub410, sub500]);
      }
      if (u === subOk.endpoint) return new Response(null, { status: 201 });
      if (u === sub404.endpoint) return new Response(null, { status: 404 });
      if (u === sub410.endpoint) return new Response(null, { status: 410 });
      return new Response(null, { status: 500 });
    };

    const im = vi.spyOn(console, 'error').mockImplementation(() => {});
    const kq = await sendPushNotification(
      {
        VAPID_PUBLIC_KEY: vapid.VAPID_PUBLIC_KEY,
        VAPID_PRIVATE_KEY: vapid.VAPID_PRIVATE_KEY,
        SUPABASE_URL: 'https://supabase.test',
        SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test_key',
      },
      {
        title: 'SignVN · Góp ý mới',
        body: 'Cần thêm biển báo mới',
        url: '/?tab=signvn&muc=gop_y',
        tag: 'gop-y-signvn',
        duAn: 'signvn',
      },
      { fetchImpl: mockFetch, khongChoThuLai: true }
    );
    im.mockRestore();

    expect(kq).toEqual({ ok: true, tong: 4, da_gui: 1, that_bai: 3, da_xoa: 2 });
    expect(cacXoa).toHaveLength(2);
    expect(cacXoa.some((u) => u.includes(encodeURIComponent(sub404.endpoint)))).toBe(true);
    expect(cacXoa.some((u) => u.includes(encodeURIComponent(sub410.endpoint)))).toBe(true);
    expect(cacXoa.some((u) => u.includes(encodeURIComponent(sub500.endpoint)))).toBe(false);
    expect(cacXoa.some((u) => u.includes(encodeURIComponent(subOk.endpoint)))).toBe(false);
  });

  it('POST /api/gop-y gửi thông báo tức thì kèm icon và tab tương ứng khi đã cấu hình Push', async () => {
    const vapid = await taoCapKhoaVapidTest();
    const sub = await taoSubTest('https://fcm.googleapis.com/fcm/send/gop-y-test');
    const customEnv = {
      ...env,
      VAPID_PUBLIC_KEY: vapid.VAPID_PUBLIC_KEY,
      VAPID_PRIVATE_KEY: vapid.VAPID_PRIVATE_KEY,
      SUPABASE_URL: 'https://supabase.test',
      SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test_key',
    };

    let payloadGui = null;
    vi.stubGlobal('fetch', async (url, init = {}) => {
      if (String(url).startsWith('https://supabase.test/rest/v1/xuvihub_push_subscriptions')) {
        return Response.json([sub]);
      }
      if (String(url) === sub.endpoint) {
        payloadGui = init.body;
        return new Response(null, { status: 201 });
      }
      return new Response(null, { status: 404 });
    });

    const tacVuCho = [];
    try {
      const res = await worker.fetch(
        new Request('http://example.com/api/gop-y', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            project_id: 'lumenvn',
            noi_dung: 'Bổ sung giờ lễ chiều Chúa Nhật nhé.',
            lien_he: 'lan@example.com',
          }),
        }),
        customEnv,
        { waitUntil: (p) => tacVuCho.push(p) }
      );
      expect(res.status).toBe(201);
      await Promise.all(tacVuCho);
      expect(payloadGui).not.toBeNull();
      expect(await giaiMaPayloadTest(payloadGui, sub)).toEqual({
        title: 'Lumen VN · Góp ý mới',
        body: 'Bổ sung giờ lễ chiều Chúa Nhật nhé.\nLiên hệ: lan@example.com',
        url: '/?tab=lumen&muc=gop_y',
        tag: 'gop-y-lumenvn',
        icon: '/logo-du-an/lumenvn.png',
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('quetVaGuiThongBao lưu baseline lần đầu, bắn đủ kịch bản mới và không gửi trùng', async () => {
    await env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS trang_thai_thong_bao (khoa TEXT PRIMARY KEY, gia_tri TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT (datetime(\'now\')))'
    ).run();
    await env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS don_da_kiem_tra (don_id INTEGER PRIMARY KEY, dau_lech TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime(\'now\')))'
    ).run();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM trang_thai_thong_bao'),
      env.DB.prepare('DELETE FROM don_da_kiem_tra'),
    ]);

    const vapid = await taoCapKhoaVapidTest();
    const sub = await taoSubTest('https://fcm.googleapis.com/fcm/send/cron-test');
    const hopThuSignVN = env.HOP_THU_SIGNVN.get(env.HOP_THU_SIGNVN.idFromName('signvn'));
    await hopThuSignVN.datThu([]);

    // Đánh dấu đơn 104 là đã kiểm tra để đảm bảo không bị báo lại
    const dauLech104 = '15000/49000/NCF020127104IQ';
    await env.DB.prepare('INSERT INTO don_da_kiem_tra (don_id, dau_lech) VALUES (104, ?)').bind(
      dauLech104
    ).run();

    let htmlNumi = `
      <div class="mo">Đơn mở bản đầy đủ: <b>1</b> đơn đã hoàn thành (hôm nay: <b>1</b>), <b>0</b> đơn cần bạn xem.
        <p class="nhom-don"><small>Đơn đã hoàn thành hôm nay, 02/01/2027 (1):</small></p>
        <table>
          <tr><td><b>NCF 020127 100 TUVI</b> <code>AAAA BBBB CCCC</code><br><small>49.000đ, 06:00 02/01/2027, đã mở 06:01 02/01/2027</small></td><td><button name="khoa-don" value="100">Khóa lại</button></td></tr>
        </table>
      </div>
    `;
    let giaoDichAs = [
      {
        as_noi_dung: 'NCF 020127 100 TUVI',
        as_thoi_gian: '2027-01-02T00:00:00.000Z',
        as_so_tien: 49000,
      },
    ];
    let duLieuEfk = {
      ok: true,
      so_lieu: {
        dang_ky_hoc_thu: { tong: 5, hom_nay: 1 },
        chua_dong_hoc_phi: 2,
        sap_het_buoi: 3,
      },
    };
    const daGuiPayloads = [];

    const customEnv = {
      ...env,
      VAPID_PUBLIC_KEY: vapid.VAPID_PUBLIC_KEY,
      VAPID_PRIVATE_KEY: vapid.VAPID_PRIVATE_KEY,
      SUPABASE_URL: 'https://supabase.test',
      SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_test_key',
      NUMI_ADMIN_KEY: 'khoa-numi-test',
      NUMI_ORIGIN: 'https://numi.test',
      NUMI_AS_URL: 'https://script.google.com/macros/s/test/exec',
      NUMI_AS_KEY: 'khoa-as-test',
      NUMI: { fetch: async () => new Response(htmlNumi, { status: 200 }) },
      ENGFORKID: { laySoLieu: async () => duLieuEfk },
    };

    const mockFetch = async (url, init = {}) => {
      const u = String(url);
      if (u.startsWith('https://supabase.test/rest/v1/xuvihub_push_subscriptions')) {
        return Response.json([sub]);
      }
      if (u.startsWith('https://numi.test/api/hop-thu')) {
        return new Response(htmlNumi, { status: 200 });
      }
      if (u === customEnv.NUMI_AS_URL) {
        return Response.json({ ok: true, danh_sach: giaoDichAs });
      }
      if (u === sub.endpoint) {
        daGuiPayloads.push(await giaiMaPayloadTest(init.body, sub));
        return new Response(null, { status: 201 });
      }
      return new Response(null, { status: 404 });
    };

    // Lần 1 (07:00 VN): chỉ khởi tạo baseline, chưa bắn thông báo (chưa tới khung 07:30 VN)
    const kq1 = await quetVaGuiThongBao(customEnv, {
      bayGio: Date.parse('2027-01-02T00:00:00Z'),
      fetchImpl: mockFetch,
      khongChoThuLai: true,
    });
    expect(kq1.so_thong_bao).toBe(0);
    expect(daGuiPayloads).toHaveLength(0);

    // Lần 2 (07:35 VN): phát sinh đơn mới, lệch tiền, lệch nội dung, chờ bank, chưa tự mở, đơn đã kiểm tra, góp ý SignVN bù, đăng ký học thử & nhắc sáng
    htmlNumi = `
      <div class="mo">Đơn mở bản đầy đủ: <b>1</b> đơn đã hoàn thành (hôm nay: <b>1</b>), <b>5</b> đơn cần bạn xem.
        <p class="nhom-don"><small>Đơn cần bạn xem (5):</small></p>
        <table>
          <tr><td><b>NCF 020127 101 TUVI</b> <code>1111 2222 3333</code><br><small>49.000đ, 07:20 02/01/2027, khách báo đã chuyển</small></td><td><button name="mo-don" value="101">Đã nhận tiền</button></td></tr>
          <tr><td><b>NCF 020127 102 IQ</b> <code>4444 5555 6666</code><br><small>49.000đ, 07:30 02/01/2027, khách báo đã chuyển</small></td><td><button name="mo-don" value="102">Đã nhận tiền</button></td></tr>
          <tr><td><b>NCF 020127 103 TUVI</b> <code>7777 8888 9999</code><br><small>49.000đ, 07:30 02/01/2027, khách báo đã chuyển</small></td><td><button name="mo-don" value="103">Đã nhận tiền</button></td></tr>
          <tr><td><b>NCF 020127 104 IQ</b> <code>0000 1111 2222</code><br><small>49.000đ, 07:30 02/01/2027, khách báo đã chuyển</small></td><td><button name="mo-don" value="104">Đã nhận tiền</button></td></tr>
          <tr><td><b>NCF 020127 105 EQ</b> <code>3333 4444 5555</code><br><small>49.000đ, 07:25 02/01/2027, khách báo đã chuyển</small></td><td><button name="mo-don" value="105">Đã nhận tiền</button></td></tr>
        </table>
      </div>
    `;
    giaoDichAs = [
      { as_noi_dung: 'NCF 020127 102 IQ', as_thoi_gian: '2027-01-02T00:31:00Z', as_so_tien: 20000 },
      { as_noi_dung: 'NCF 020127 103 EQ', as_thoi_gian: '2027-01-02T00:31:00Z', as_so_tien: 49000 },
      { as_noi_dung: 'NCF 020127 104 IQ', as_thoi_gian: '2027-01-02T00:31:00Z', as_so_tien: 15000 },
      { as_noi_dung: 'NCF 020127 105 EQ', as_thoi_gian: '2027-01-02T00:28:00Z', as_so_tien: 49000 },
    ];
    await hopThuSignVN.datThu([
      {
        id: 1,
        luc: '2027-01-02T00:10:00Z',
        t: 'Góp ý từ SignVN bị trễ',
        ct: '',
        nguon: 'nguoi',
        may: 'iPhone',
        ma: '',
      },
    ]);
    duLieuEfk = {
      ok: true,
      so_lieu: {
        dang_ky_hoc_thu: { tong: 7, hom_nay: 3 },
        chua_dong_hoc_phi: 2,
        sap_het_buoi: 3,
      },
    };

    const kq2 = await quetVaGuiThongBao(customEnv, {
      bayGio: Date.parse('2027-01-02T00:35:00Z'),
      fetchImpl: mockFetch,
      khongChoThuLai: true,
    });
    expect(kq2.so_thong_bao).toBe(5);
    expect(kq2.da_gui).toBe(5);

    const theoTag = Object.fromEntries(daGuiPayloads.map((p) => [p.tag, p]));
    expect(theoTag['numi-don-moi']).toMatchObject({
      title: 'Numi · 5 đơn NCF mới',
      url: '/?tab=numi&muc=don_ncf',
      icon: '/logo-du-an/numi.png',
    });
    expect(theoTag['numi-doi-chieu']).toMatchObject({
      title: 'Numi · 4 cảnh báo đối soát',
      url: '/?tab=numi&muc=don_ncf&loc=can_xem',
      icon: '/logo-du-an/numi.png',
    });
    expect(theoTag['numi-doi-chieu'].body).toContain('NCF 020127 101 TUVI');
    expect(theoTag['numi-doi-chieu'].body).toContain('NCF 020127 102 IQ');
    expect(theoTag['numi-doi-chieu'].body).toContain('NCF 020127 103 TUVI');
    expect(theoTag['numi-doi-chieu'].body).not.toContain('NCF 020127 104');
    expect(theoTag['gop-y-signvn']).toMatchObject({
      title: 'SignVN · Góp ý mới',
      url: '/?tab=signvn&muc=gop_y',
      icon: '/logo-du-an/signvn.png',
    });
    expect(theoTag['engforkid-hoc-thu']).toMatchObject({
      title: 'EngForKid · Đăng ký học thử mới',
      body: 'Có 2 lượt bấm đăng ký học thử mới (hôm nay: 3).',
      url: '/?tab=engforkid',
      icon: '/logo-du-an/engforkid.png',
    });
    expect(theoTag['engforkid-nhac-sang-2027-01-02']).toMatchObject({
      title: 'EngForKid · Nhắc buổi sáng',
      body: '2 học viên chưa đóng học phí · 3 bé sắp hết buổi',
      url: '/?tab=engforkid',
      icon: '/logo-du-an/engforkid.png',
    });

    // Lần 3 (07:40 VN): không đổi dữ liệu -> không bắn trùng
    const kq3 = await quetVaGuiThongBao(customEnv, {
      bayGio: Date.parse('2027-01-02T00:40:00Z'),
      fetchImpl: mockFetch,
      khongChoThuLai: true,
    });
    expect(kq3.so_thong_bao).toBe(0);
    await hopThuSignVN.datThu([]);
  });
});
