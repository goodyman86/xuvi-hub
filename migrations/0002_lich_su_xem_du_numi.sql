-- Lưu bản chụp (snapshot) hằng ngày bảng "Xem bản đầy đủ" của Numi để tính tăng/giảm so với hôm qua
CREATE TABLE IF NOT EXISTS lich_su_xem_du_numi (
  ngay TEXT NOT NULL,
  muc TEXT NOT NULL,
  thay_nut INTEGER NOT NULL DEFAULT 0,
  da_mo INTEGER NOT NULL DEFAULT 0,
  ti_le INTEGER,
  PRIMARY KEY (ngay, muc)
);

CREATE INDEX IF NOT EXISTS idx_lich_su_xem_du_numi_ngay
  ON lich_su_xem_du_numi (ngay DESC);
