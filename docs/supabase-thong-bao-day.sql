-- Bảng lưu đăng ký Web Push Notification (PWA) riêng cho XuVi Hub trên Supabase project gio-le.
-- KHÔNG dùng chung bảng public.push_subscriptions (bảng đó đang phục vụ nhắc lễ của Lumen VN).
-- Chạy một lần trong Supabase → SQL Editor.
CREATE TABLE IF NOT EXISTS public.xuvihub_push_subscriptions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  device_label text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.xuvihub_push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.xuvihub_push_subscriptions FROM anon, authenticated;
GRANT ALL ON public.xuvihub_push_subscriptions TO service_role;
