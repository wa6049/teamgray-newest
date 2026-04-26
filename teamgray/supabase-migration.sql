-- ============================================================
-- TeamGray: Users Table + RBAC
-- Run this in Supabase Dashboard → SQL Editor
-- ============================================================

-- Drop old table if it exists (safe — recreates with correct schema)
DROP TABLE IF EXISTS public.users CASCADE;

-- Create users table linked to Supabase auth.users
CREATE TABLE public.users (
  id              UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email           TEXT,
  full_name       TEXT DEFAULT '',
  role            TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'analyst', 'viewer')),
  wallet_address  TEXT,
  last_login      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Helper: checks whether the signed-in user is an admin without recursive RLS policy lookups
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = auth.uid()
      AND role = 'admin'
  );
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;

-- Policy: authenticated app users can read profiles for login/admin display
CREATE POLICY "authenticated_read_users" ON public.users
  FOR SELECT TO authenticated USING (true);

-- Policy: admins can read all users
CREATE POLICY "admins_read_all" ON public.users
  FOR SELECT TO authenticated USING (public.is_admin());

-- Policy: admins can update any user
CREATE POLICY "admins_update_all" ON public.users
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Policy: admins can insert users
CREATE POLICY "admins_insert" ON public.users
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

-- Auto-create user profile on signup (trigger)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.users (id, email, role)
  VALUES (new.id, new.email, 'viewer')
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- ============================================================
-- After running, create your first admin:
-- 1. Go to Supabase Auth → Users → Add User (set email+password)
-- 2. Then run:
--    UPDATE public.users SET role = 'admin', full_name = 'Admin'
--    WHERE email = 'your-admin@email.com';
-- ============================================================
