-- Đơn NCF của Numi bị lệch với bank mà chủ web đã kiểm tra xong.
-- dau_lech ghi lại kiểu lệch lúc bấm: lệch kiểu khác thì đơn hiện lại trong Cần xem.
CREATE TABLE IF NOT EXISTS don_da_kiem_tra (
  don_id INTEGER PRIMARY KEY,
  dau_lech TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
