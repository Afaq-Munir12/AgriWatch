-- ============================================================
-- AgriWatch — OPTIONAL, ADD-ONLY: store City / town / village from sign-up
-- ------------------------------------------------------------
-- Safe to run more than once. Adds nullable columns only; no data is changed,
-- no policy is changed, nothing is dropped.
-- Without this, sign-up still works: the website retries without `city` and
-- keeps city/tehsil/district in the user's auth metadata instead.
-- Run in Supabase → SQL Editor on the ORIGINAL application project.
-- ============================================================
ALTER TABLE public.website_signup_requests ADD COLUMN IF NOT EXISTS city text;

-- Profile tables used after approval (only if they exist):
DO $$
BEGIN
  IF to_regclass('public.farmers') IS NOT NULL THEN
    ALTER TABLE public.farmers ADD COLUMN IF NOT EXISTS city text;
  END IF;
  IF to_regclass('public.public_users') IS NOT NULL THEN
    ALTER TABLE public.public_users ADD COLUMN IF NOT EXISTS city text;
    ALTER TABLE public.public_users ADD COLUMN IF NOT EXISTS tehsil text;
  END IF;
END $$;

-- Note: if an approval trigger/function copies signup rows into farmers /
-- public_users, add `city` (and `tehsil` for public) to that copy as well.
