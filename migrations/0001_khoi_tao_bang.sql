-- Bảng 1: Lượt xem gom theo ngày (múi giờ Việt Nam YYYY-MM-DD) và project_id để tiết kiệm row
CREATE TABLE IF NOT EXISTS luot_xem (
  ngay TEXT NOT NULL,
  project_id TEXT NOT NULL,
  so_luot INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ngay, project_id)
);

CREATE INDEX IF NOT EXISTS idx_luot_xem_project_ngay
  ON luot_xem (project_id, ngay);

-- Bảng 2: Góp ý người dùng từ các dự án
CREATE TABLE IF NOT EXISTS gop_y (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id TEXT NOT NULL,
  noi_dung TEXT NOT NULL,
  lien_he TEXT NOT NULL DEFAULT '',
  trang_thai TEXT NOT NULL DEFAULT 'moi' CHECK (trang_thai IN ('moi', 'dang_ngo', 'xong')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_gop_y_loc
  ON gop_y (project_id, trang_thai, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gop_y_moi_nhat
  ON gop_y (created_at DESC);
