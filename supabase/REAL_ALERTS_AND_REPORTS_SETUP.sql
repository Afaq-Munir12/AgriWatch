-- AgriWatch: real drought alerts (NDMA dispatch → farmers / public) and saved NDMA reports.
-- Run once in the Supabase SQL editor. Safe to run again. Only ADDS things:
--   1 helper function, 2 tables, their security rules, and live updates for alerts.
-- Nothing existing is changed or deleted.

-- ---------------------------------------------------------------------------
-- Who may send alerts and make reports: an approved NDMA officer (the same check the website
-- uses to open the NDMA portal: website_signup_requests role 'pdma', status 'approved'),
-- or an AgriWatch admin. Website (Supabase) logins only; phone-app Firebase tokens get false.
-- ---------------------------------------------------------------------------
create or replace function public.agriwatch_is_ndma_officer_v1()
returns boolean
language sql
stable
security definer
set search_path to 'pg_catalog', 'public'
as $$
  select case
    when public.agriwatch_complaints_web_uid_v1() is null then false
    else exists (
      select 1 from public.website_signup_requests w
      where w.user_id = public.agriwatch_complaints_web_uid_v1()
        and w.role = 'pdma'
        and w.status = 'approved'
    ) or coalesce(public.is_agriwatch_admin(public.agriwatch_complaints_web_uid_v1()), false)
  end;
$$;
revoke all on function public.agriwatch_is_ndma_officer_v1() from public;
grant execute on function public.agriwatch_is_ndma_officer_v1() to authenticated;

-- ---------------------------------------------------------------------------
-- Drought alerts
-- ---------------------------------------------------------------------------
create table if not exists public.drought_alerts (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('ALT-' || to_char(now() at time zone 'Asia/Karachi', 'YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 5))),
  district text not null check (char_length(district) between 2 and 100),   -- 'All Pakistan' = national
  province text,
  loc_id text,
  severity text not null check (severity in ('Normal', 'Moderate', 'Severe', 'Extreme')),
  message text not null check (char_length(message) between 5 and 1000),
  audience text not null default 'Farmers + Public' check (audience in ('Farmers + Public', 'Farmers', 'Public')),
  p_drought numeric check (p_drought is null or (p_drought >= 0 and p_drought <= 1)),
  forecast_month date,
  status text not null default 'active' check (status in ('active', 'withdrawn')),
  created_by uuid not null default public.agriwatch_complaints_web_uid_v1(),
  created_by_name text check (created_by_name is null or char_length(created_by_name) <= 120),
  created_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  withdrawn_by uuid
);
create index if not exists drought_alerts_created_idx on public.drought_alerts (created_at desc);
create index if not exists drought_alerts_district_idx on public.drought_alerts (lower(district));

alter table public.drought_alerts enable row level security;

drop policy if exists "alerts: anyone reads active" on public.drought_alerts;
drop policy if exists "alerts: officers read all" on public.drought_alerts;
drop policy if exists "alerts: officers send" on public.drought_alerts;
drop policy if exists "alerts: officers withdraw" on public.drought_alerts;

-- Active alerts are public warnings: guests, farmers, public users and the phone app can read them.
create policy "alerts: anyone reads active" on public.drought_alerts
  for select to anon, authenticated using (status = 'active');
-- Officers also see withdrawn ones in their history.
create policy "alerts: officers read all" on public.drought_alerts
  for select to authenticated using (public.agriwatch_is_ndma_officer_v1());
create policy "alerts: officers send" on public.drought_alerts
  for insert to authenticated
  with check (
    public.agriwatch_is_ndma_officer_v1()
    and created_by = public.agriwatch_complaints_web_uid_v1()
    and status = 'active' and withdrawn_at is null and withdrawn_by is null
  );
create policy "alerts: officers withdraw" on public.drought_alerts
  for update to authenticated
  using (public.agriwatch_is_ndma_officer_v1())
  with check (public.agriwatch_is_ndma_officer_v1());

-- Only the withdraw fields can ever be changed after sending; nobody can delete.
revoke all on public.drought_alerts from anon, authenticated;
grant select on public.drought_alerts to anon, authenticated;
grant insert (district, province, loc_id, severity, message, audience, p_drought, forecast_month, created_by_name)
  on public.drought_alerts to authenticated;
grant update (status, withdrawn_at, withdrawn_by) on public.drought_alerts to authenticated;

-- Live updates: a new alert appears on farmers' and public screens without a refresh.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'drought_alerts') then
    alter publication supabase_realtime add table public.drought_alerts;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Saved NDMA reports (a snapshot of the numbers, so a report downloads the same later)
-- ---------------------------------------------------------------------------
create table if not exists public.ndma_reports (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default ('RPT-' || to_char(now() at time zone 'Asia/Karachi', 'YYMMDD') || '-' || upper(substr(md5(gen_random_uuid()::text), 1, 5))),
  district text not null check (char_length(district) between 2 and 100),   -- 'All districts' = national
  period_from date not null,
  period_to date not null check (period_to >= period_from),
  summary jsonb not null,
  created_by uuid not null default public.agriwatch_complaints_web_uid_v1(),
  created_by_name text check (created_by_name is null or char_length(created_by_name) <= 120),
  created_at timestamptz not null default now()
);
create index if not exists ndma_reports_created_idx on public.ndma_reports (created_at desc);

alter table public.ndma_reports enable row level security;
drop policy if exists "reports: officers read" on public.ndma_reports;
drop policy if exists "reports: officers create" on public.ndma_reports;
create policy "reports: officers read" on public.ndma_reports
  for select to authenticated using (public.agriwatch_is_ndma_officer_v1());
create policy "reports: officers create" on public.ndma_reports
  for insert to authenticated
  with check (public.agriwatch_is_ndma_officer_v1() and created_by = public.agriwatch_complaints_web_uid_v1()
              and pg_column_size(summary) < 200000);

revoke all on public.ndma_reports from anon, authenticated;
grant select on public.ndma_reports to authenticated;
grant insert (district, period_from, period_to, summary, created_by_name) on public.ndma_reports to authenticated;
