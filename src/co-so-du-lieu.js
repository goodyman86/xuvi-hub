const MUI_GIO_VN = 'Asia/Ho_Chi_Minh';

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
