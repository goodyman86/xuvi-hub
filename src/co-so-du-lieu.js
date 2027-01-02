import { DANH_SACH_CHIA_SE, DANH_SACH_DU_AN, LOAI_SU_KIEN_CHIA_SE, layMaChiaSe } from './cau-hinh-du-an.js';

const MUI_GIO_VN = 'Asia/Ho_Chi_Minh';

// Numi đổi cách đếm nút "Xem bản đầy đủ" và đếm lại từ ngày này (Numi PR #70).
// Bản chụp cũ hơn vẫn giữ trong D1 nhưng không đem so sánh. Numi đổi cách đếm lần nữa thì dời mốc.
export const MOC_DEM_XEM_DU_NUMI = '2027-01-01';

/**
 * Định dạng mốc thời gian sang YYYY-MM-DD theo múi giờ Việt Nam.
 * @param {Date} [mocThoiGian]
 */
export function dinhDangNgayVN(mocThoiGian = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: MUI_GIO_VN,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(mocThoiGian);
}

/**
 * Tạo danh sách 7 ngày gần nhất (từ cũ đến mới, kết thúc là hôm nay theo giờ VN).
 * @param {Date} [mocThoiGian]
 */
export function layDanhSach7NgayVN(mocThoiGian = new Date()) {
  const ketQua = [];
  const motNgayMs = 24 * 60 * 60 * 1000;
  for (let i = 6; i >= 0; i -= 1) {
    ketQua.push(dinhDangNgayVN(new Date(mocThoiGian.getTime() - i * motNgayMs)));
  }
  return ketQua;
}

/**
 * Cộng +1 lượt xem cho project_id vào ngày hôm nay (gom 1 row / ngày / dự án).
 * @param {D1Database} db
 * @param {string} projectId
 * @param {string} [ngay]
 */
export async function tangLuotXem(db, projectId, ngay = dinhDangNgayVN()) {
  await db
    .prepare(
      `INSERT INTO luot_xem (ngay, project_id, so_luot)
       VALUES (?, ?, 1)
       ON CONFLICT(ngay, project_id)
       DO UPDATE SET so_luot = so_luot + 1`
    )
    .bind(ngay, projectId)
    .run();

  return { ngay, project_id: projectId };
}

/**
 * Lưu góp ý mới vào bảng gop_y.
 * @param {D1Database} db
 * @param {{ projectId: string, noiDung: string, lienHe: string }} duLieu
 */
export async function themGopY(db, { projectId, noiDung, lienHe }) {
  const banGhi = await db
    .prepare(
      `INSERT INTO gop_y (project_id, noi_dung, lien_he, trang_thai)
       VALUES (?, ?, ?, 'moi')
       RETURNING id, project_id, noi_dung, lien_he, trang_thai, created_at`
    )
    .bind(projectId, noiDung, lienHe)
    .first();

  return banGhi;
}

/**
 * Cập nhật trạng thái của 1 góp ý.
 * @param {D1Database} db
 * @param {number} id
 * @param {string} trangThai
 */
export async function capNhatTrangThaiGopY(db, id, trangThai) {
  const banGhi = await db
    .prepare(
      `UPDATE gop_y
       SET trang_thai = ?
       WHERE id = ?
       RETURNING id, project_id, noi_dung, lien_he, trang_thai, created_at`
    )
    .bind(trangThai, id)
    .first();

  return banGhi ?? null;
}

/**
 * Tổng hợp toàn bộ số liệu cho màn hình XuVi Hub.
 * @param {D1Database} db
 * @param {Array<{ id: string, ten: string, url: string, mau: string }>} danhSachDuAn
 * @param {Date} [mocThoiGian]
 */
export async function layDuLieuTongHop(db, danhSachDuAn, mocThoiGian = new Date()) {
  const bayNgay = layDanhSach7NgayVN(mocThoiGian);
  const ngayBatDau = bayNgay[0];
  const homNay = bayNgay[bayNgay.length - 1];

  const [kq7Ngay, kqTongLuot, kqGopY, kqDemGopY] = await db.batch([
    db
      .prepare(
        `SELECT ngay, project_id, so_luot
         FROM luot_xem
         WHERE ngay >= ?
         ORDER BY ngay ASC`
      )
      .bind(ngayBatDau),
    db.prepare(
      `SELECT project_id, COALESCE(SUM(so_luot), 0) AS tong_luot
       FROM luot_xem
       GROUP BY project_id`
    ),
    db.prepare(
      `SELECT id, project_id, noi_dung, lien_he, trang_thai, created_at
       FROM gop_y
       ORDER BY created_at DESC, id DESC
       LIMIT 300`
    ),
    db.prepare(
      `SELECT project_id, trang_thai, COUNT(*) AS so_luong
       FROM gop_y
       GROUP BY project_id, trang_thai`
    ),
  ]);

  const banDoNgay = new Map();
  for (const dong of kq7Ngay.results || []) {
    banDoNgay.set(`${dong.project_id}:${dong.ngay}`, Number(dong.so_luot) || 0);
  }

  const banDoTong = new Map();
  for (const dong of kqTongLuot.results || []) {
    banDoTong.set(dong.project_id, Number(dong.tong_luot) || 0);
  }

  const demMoiTheoDuAn = new Map();
  let tongGopYChoXem = 0;
  for (const dong of kqDemGopY.results || []) {
    const soLuong = Number(dong.so_luong) || 0;
    if (dong.trang_thai === 'moi') {
      demMoiTheoDuAn.set(dong.project_id, soLuong);
    }
    if (dong.trang_thai !== 'xong') {
      tongGopYChoXem += soLuong;
    }
  }

  let tongHomNay = 0;
  let tong7Ngay = 0;

  const chiTietDuAn = danhSachDuAn.map((duAn) => {
    const bieuDo7Ngay = bayNgay.map((ngay) => {
      const soLuot = banDoNgay.get(`${duAn.id}:${ngay}`) || 0;
      tong7Ngay += soLuot;
      return { ngay, so_luot: soLuot };
    });

    const luotHomNay = banDoNgay.get(`${duAn.id}:${homNay}`) || 0;
    tongHomNay += luotHomNay;

    return {
      ...duAn,
      luot_xem_hom_nay: luotHomNay,
      tong_luot_xem: banDoTong.get(duAn.id) || 0,
      gop_y_moi: demMoiTheoDuAn.get(duAn.id) || 0,
      bieu_do_7_ngay: bieuDo7Ngay,
    };
  });

  return {
    ok: true,
    hom_nay: homNay,
    tong_quan: {
      hom_nay: tongHomNay,
      bay_ngay_qua: tong7Ngay,
      gop_y_cho_xem: tongGopYChoXem,
      du_an_dang_chay: danhSachDuAn.length,
    },
    du_an: chiTietDuAn,
    gop_y: kqGopY.results || [],
  };
}

/**
 * Lưu bản chụp (snapshot) hôm nay cho bảng "Xem bản đầy đủ" của Numi
 * và đối chiếu với bản chụp ngày hôm qua (hoặc ngày gần nhất trước hôm nay) để tính tăng/giảm.
 * Tự đảm bảo bảng tồn tại để không lỗi nếu chưa chạy migration mới trên remote.
 * @param {D1Database} db
 * @param {{ tu_ngay: string, danh_sach: Array<{ muc: string, thay_nut: number, da_mo: number, ti_le: number | null }> } | null} xemDu
 * @param {string} [homNay]
 */
export async function capNhatVaSoSanhXemDuNumi(db, xemDu, homNay = dinhDangNgayVN()) {
  if (!xemDu || !Array.isArray(xemDu.danh_sach) || xemDu.danh_sach.length === 0) {
    return xemDu;
  }

  try {
    await db
      .prepare(
        `CREATE TABLE IF NOT EXISTS lich_su_xem_du_numi (
          ngay TEXT NOT NULL,
          muc TEXT NOT NULL,
          thay_nut INTEGER NOT NULL DEFAULT 0,
          da_mo INTEGER NOT NULL DEFAULT 0,
          ti_le INTEGER,
          PRIMARY KEY (ngay, muc)
        )`
      )
      .run();

    // Lưu / cập nhật bản chụp của ngày hôm nay
    const lenhGhi = xemDu.danh_sach.map((dong) =>
      db
        .prepare(
          `INSERT INTO lich_su_xem_du_numi (ngay, muc, thay_nut, da_mo, ti_le)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(ngay, muc)
           DO UPDATE SET
             thay_nut = excluded.thay_nut,
             da_mo = excluded.da_mo,
             ti_le = excluded.ti_le`
        )
        .bind(homNay, dong.muc, dong.thay_nut, dong.da_mo, dong.ti_le)
    );
    await db.batch(lenhGhi);

    // Tìm ngày gần nhất trước hôm nay (ưu tiên hôm qua)
    const mocTruoc = await db
      .prepare(
        `SELECT MAX(ngay) AS ngay_truoc
         FROM lich_su_xem_du_numi
         WHERE ngay < ? AND ngay >= ?`
      )
      .bind(homNay, MOC_DEM_XEM_DU_NUMI)
      .first();

    const ngaySoSanh = mocTruoc?.ngay_truoc || null;
    if (!ngaySoSanh) {
      return {
        ...xemDu,
        ngay_so_sanh: null,
        danh_sach: xemDu.danh_sach.map((dong) => ({
          ...dong,
          chenh_thay_nut: null,
          chenh_da_mo: null,
          chenh_ti_le: null,
        })),
      };
    }

    const { results: dsTruoc } = await db
      .prepare(
        `SELECT muc, thay_nut, da_mo, ti_le
         FROM lich_su_xem_du_numi
         WHERE ngay = ?`
      )
      .bind(ngaySoSanh)
      .all();

    const banDoTruoc = new Map();
    for (const dong of dsTruoc || []) {
      banDoTruoc.set(dong.muc, {
        thay_nut: Number(dong.thay_nut) || 0,
        da_mo: Number(dong.da_mo) || 0,
        ti_le: dong.ti_le === null || dong.ti_le === undefined ? null : Number(dong.ti_le),
      });
    }

    return {
      ...xemDu,
      ngay_so_sanh: ngaySoSanh,
      danh_sach: xemDu.danh_sach.map((dong) => {
        const cu = banDoTruoc.get(dong.muc);
        if (!cu) {
          return {
            ...dong,
            chenh_thay_nut: null,
            chenh_da_mo: null,
            chenh_ti_le: null,
          };
        }
        return {
          ...dong,
          chenh_thay_nut: dong.thay_nut - cu.thay_nut,
          chenh_da_mo: dong.da_mo - cu.da_mo,
          chenh_ti_le:
            dong.ti_le !== null && cu.ti_le !== null ? dong.ti_le - cu.ti_le : null,
        };
      }),
    };
  } catch (loi) {
    console.error(
      JSON.stringify({
        message: 'loi_lich_su_xem_du_numi',
        error: loi instanceof Error ? loi.message : String(loi),
      })
    );
    return {
      ...xemDu,
      ngay_so_sanh: null,
    };
  }
}

/**
 * Tự đảm bảo bảng su_kien_chia_se tồn tại, vì deploy từ GitHub không chạy migration trên remote.
 * @param {D1Database} db
 */
async function damBaoBangSuKienChiaSe(db) {
  await db.batch([
    db.prepare(
      `CREATE TABLE IF NOT EXISTS su_kien_chia_se (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        du_an TEXT NOT NULL,
        loai_su_kien TEXT NOT NULL CHECK (loai_su_kien IN ('share_click', 'share_open', 'app_install')),
        nguon TEXT CHECK (nguon IN ('link', 'qr'))
      )`
    ),
    db.prepare(
      `CREATE INDEX IF NOT EXISTS idx_su_kien_chia_se_thong_ke
       ON su_kien_chia_se (du_an, loai_su_kien, nguon, created_at)`
    ),
  ]);
}

/**
 * Ghi 1 sự kiện chia sẻ / mở từ chia sẻ / cài app.
 * @param {D1Database} db
 * @param {{ duAn: string, loaiSuKien: string, nguon: 'link' | 'qr' | null }} suKien
 */
export async function ghiSuKienChiaSe(db, { duAn, loaiSuKien, nguon }) {
  await damBaoBangSuKienChiaSe(db);
  await db
    .prepare('INSERT INTO su_kien_chia_se (du_an, loai_su_kien, nguon) VALUES (?, ?, ?)')
    .bind(duAn, loaiSuKien, nguon)
    .run();
}

function taoBoDemChiaSe() {
  const taoDem = () => Object.fromEntries(LOAI_SU_KIEN_CHIA_SE.map((loai) => [loai, 0]));
  return { hom_nay: taoDem(), tong: taoDem(), link: taoDem(), qr: taoDem() };
}

/**
 * Đếm sự kiện chia sẻ của từng dự án và gộp cả hub: hôm nay (giờ VN), tổng cộng,
 * và tổng tách theo nguồn link / qr. Trả null khi lỗi để dashboard vẫn hiện các số khác.
 * @param {D1Database} db
 * @param {Date} [mocThoiGian]
 */
export async function layThongKeChiaSe(db, mocThoiGian = new Date()) {
  try {
    await damBaoBangSuKienChiaSe(db);

    // created_at lưu giờ UTC dạng "YYYY-MM-DD HH:MM:SS"
    const dauNgayUtc = new Date(`${dinhDangNgayVN(mocThoiGian)}T00:00:00+07:00`)
      .toISOString()
      .slice(0, 19)
      .replace('T', ' ');

    const { results } = await db
      .prepare(
        `SELECT du_an, loai_su_kien, nguon,
                COUNT(*) AS tong,
                SUM(created_at >= ?) AS hom_nay
         FROM su_kien_chia_se
         GROUP BY du_an, loai_su_kien, nguon`
      )
      .bind(dauNgayUtc)
      .all();

    const tatCa = taoBoDemChiaSe();
    const theoDuAn = {};
    const banDoMa = new Map();
    for (const duAn of DANH_SACH_CHIA_SE) {
      theoDuAn[duAn.id] = taoBoDemChiaSe();
      banDoMa.set(layMaChiaSe(duAn), theoDuAn[duAn.id]);
    }

    for (const dong of results || []) {
      const cuaDuAn = banDoMa.get(dong.du_an);
      if (!cuaDuAn) continue;
      for (const boDem of [cuaDuAn, tatCa]) {
        boDem.tong[dong.loai_su_kien] += dong.tong;
        boDem.hom_nay[dong.loai_su_kien] += dong.hom_nay;
        if (dong.nguon) boDem[dong.nguon][dong.loai_su_kien] += dong.tong;
      }
    }

    return { tat_ca: tatCa, theo_du_an: theoDuAn };
  } catch (loi) {
    console.error(
      JSON.stringify({
        message: 'loi_thong_ke_chia_se',
        error: loi instanceof Error ? loi.message : String(loi),
      })
    );
    return null;
  }
}

/** Tự tạo bảng don_da_kiem_tra, vì deploy từ GitHub không chạy migration trên remote. */
async function damBaoBangDaKiemTra(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS don_da_kiem_tra (
        don_id INTEGER PRIMARY KEY,
        dau_lech TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();
}

/**
 * Đánh dấu (hoặc bỏ đánh dấu) một đơn Numi bị lệch là đã kiểm tra.
 * @param {D1Database} db
 * @param {{ id: number, dauLech: string, daKiemTra: boolean }} thamSo
 */
export async function ghiDonDaKiemTra(db, { id, dauLech, daKiemTra }) {
  await damBaoBangDaKiemTra(db);
  if (!daKiemTra) {
    await db.prepare('DELETE FROM don_da_kiem_tra WHERE don_id = ?').bind(id).run();
    return;
  }
  await db
    .prepare(
      `INSERT INTO don_da_kiem_tra (don_id, dau_lech) VALUES (?, ?)
       ON CONFLICT (don_id) DO UPDATE SET dau_lech = excluded.dau_lech, created_at = datetime('now')`
    )
    .bind(id, dauLech)
    .run();
}

/**
 * Lấy các đơn đã kiểm tra: { id: dau_lech }. Lỗi thì trả rỗng, đơn lệch vẫn hiện để không bị sót.
 * @param {D1Database} db
 * @returns {Promise<Record<string, string>>}
 */
export async function layDonDaKiemTra(db) {
  try {
    await damBaoBangDaKiemTra(db);
    const { results } = await db.prepare('SELECT don_id, dau_lech FROM don_da_kiem_tra').all();
    return Object.fromEntries((results || []).map((d) => [d.don_id, d.dau_lech]));
  } catch (loi) {
    console.error(
      JSON.stringify({
        message: 'loi_lay_don_da_kiem_tra',
        error: loi instanceof Error ? loi.message : String(loi),
      })
    );
    return {};
  }
}

/* Người đang xem web EngForKid và app quản lý: trang gửi nhịp mỗi 60 giây, quá 150 giây coi như đã rời. */
const HAN_DANG_XEM_GIAY = 150;

async function damBaoBangDangXem(db) {
  await db
    .prepare('CREATE TABLE IF NOT EXISTS dang_xem (phien TEXT PRIMARY KEY, noi TEXT NOT NULL, luc INTEGER NOT NULL)')
    .run();
}

export async function ghiDangXem(db, { phien, noi }, luc = Math.floor(Date.now() / 1000)) {
  await damBaoBangDangXem(db);
  await db
    .prepare(
      'INSERT INTO dang_xem (phien, noi, luc) VALUES (?1, ?2, ?3) ON CONFLICT (phien) DO UPDATE SET noi = ?2, luc = ?3'
    )
    .bind(phien, noi, luc)
    .run();
}

/** @returns {Promise<{ web: number, app: number }>} */
export async function demDangXem(db, luc = Math.floor(Date.now() / 1000)) {
  await damBaoBangDangXem(db);
  await db.prepare('DELETE FROM dang_xem WHERE luc < ?').bind(luc - HAN_DANG_XEM_GIAY).run();
  const { results } = await db.prepare('SELECT noi, COUNT(*) AS so FROM dang_xem GROUP BY noi').all();
  const dem = { web: 0, app: 0 };
  for (const dong of results) dem[dong.noi] = dong.so;
  return dem;
}

/* Trạng thái quét và chống gửi trùng thông báo đẩy (tự tạo bảng vì deploy từ GitHub không chạy migration remote). */
async function damBaoBangTrangThaiThongBao(db) {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS trang_thai_thong_bao (
        khoa TEXT PRIMARY KEY,
        gia_tri TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();
}

/**
 * Đọc các mốc trạng thái thông báo từ D1.
 * @param {D1Database} db
 * @param {string[]} [dsKhoa]
 * @returns {Promise<Record<string, string>>}
 */
export async function docTrangThaiThongBao(db, dsKhoa) {
  await damBaoBangTrangThaiThongBao(db);
  if (Array.isArray(dsKhoa) && dsKhoa.length > 0) {
    const dauHoi = dsKhoa.map(() => '?').join(', ');
    const { results } = await db
      .prepare(`SELECT khoa, gia_tri FROM trang_thai_thong_bao WHERE khoa IN (${dauHoi})`)
      .bind(...dsKhoa)
      .all();
    return Object.fromEntries((results || []).map((dong) => [dong.khoa, String(dong.gia_tri)]));
  }
  const { results } = await db.prepare('SELECT khoa, gia_tri FROM trang_thai_thong_bao').all();
  return Object.fromEntries((results || []).map((dong) => [dong.khoa, String(dong.gia_tri)]));
}

/**
 * Ghi (upsert) một hoặc nhiều cặp khóa-giá trị vào bảng trang_thai_thong_bao.
 * @param {D1Database} db
 * @param {Record<string, string>} capKhoaGiaTri
 */
export async function ghiTrangThaiThongBao(db, capKhoaGiaTri) {
  const cacCap = Object.entries(capKhoaGiaTri || {}).filter(
    ([khoa, giaTri]) => typeof khoa === 'string' && khoa && giaTri !== undefined && giaTri !== null
  );
  if (cacCap.length === 0) return;

  await damBaoBangTrangThaiThongBao(db);
  const lenh = cacCap.map(([khoa, giaTri]) =>
    db
      .prepare(
        `INSERT INTO trang_thai_thong_bao (khoa, gia_tri, updated_at)
         VALUES (?, ?, datetime('now'))
         ON CONFLICT (khoa) DO UPDATE SET
           gia_tri = excluded.gia_tri,
           updated_at = datetime('now')`
      )
      .bind(khoa, String(giaTri))
  );
  await db.batch(lenh);
}

/**
 * Kiểm tra xem góp ý cùng project_id và nội dung đã xuất hiện trong soPhut phút gần nhất hay chưa
 * (dùng để chống gửi trùng giữa POST /api/gop-y tức thì và cron quét gop_y_numi).
 * @param {D1Database} db
 * @param {string} projectId
 * @param {string} noiDung
 * @param {number} [soPhut=30]
 */
export async function daCoGopYGanDay(db, projectId, noiDung, soPhut = 30) {
  const sach = String(noiDung || '').trim();
  if (!projectId || !sach) return false;
  const phutHopLe = Number.isFinite(soPhut) && soPhut > 0 ? Math.floor(soPhut) : 30;
  const dong = await db
    .prepare(
      `SELECT 1 AS co
       FROM gop_y
       WHERE project_id = ?1
         AND TRIM(noi_dung) = ?2
         AND created_at >= datetime('now', ?3)
       LIMIT 1`
    )
    .bind(projectId, sach, `-${phutHopLe} minutes`)
    .first();
  return Boolean(dong?.co);
}

