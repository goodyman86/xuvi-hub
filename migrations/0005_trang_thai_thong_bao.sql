-- Lưu mốc quét và chống gửi trùng thông báo đẩy (đơn Numi, đối soát Apps Script, EngForKid).
CREATE TABLE IF NOT EXISTS trang_thai_thong_bao (
  khoa TEXT PRIMARY KEY,
  gia_tri TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
