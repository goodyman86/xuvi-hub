-- Sự kiện lan tỏa của các app: bấm chia sẻ, mở từ link/QR, cài app (mỗi sự kiện 1 dòng)
-- du_an không đặt CHECK để thêm dự án mới không phải dựng lại bảng; API đã chặn mã lạ.
CREATE TABLE IF NOT EXISTS su_kien_chia_se (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  du_an TEXT NOT NULL,
  loai_su_kien TEXT NOT NULL CHECK (loai_su_kien IN ('share_click', 'share_open', 'app_install')),
  nguon TEXT CHECK (nguon IN ('link', 'qr'))
);

CREATE INDEX IF NOT EXISTS idx_su_kien_chia_se_thong_ke
  ON su_kien_chia_se (du_an, loai_su_kien, nguon, created_at);
