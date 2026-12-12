-- AgriWatch: saved irrigation schedules (one row per field the farmer plans).
-- Run once in the Supabase SQL editor. Safe to run again.
-- The page also works without this table (it then keeps the plan on the phone only).

create table if not exists public.irrigation_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  field_id uuid references public.farmer_fields(id) on delete set null,
  name text not null default 'My field',
  crop text not null,
  sow_date date,
  acres numeric(10,2) not null check (acres > 0),
  loc_id text,
  field_lat double precision,                   -- the farmer's own field point on the water map
  field_lon double precision,
  soil text not null default 'loam' check (soil in ('sandy', 'loam', 'clay')),
  efficiency numeric(3,2) not null default 0.60 check (efficiency between 0.3 and 0.95),
  last_watered date,
  canal jsonb not null default '{}'::jsonb,     -- warabandi turn, canal id, own closure dates, rotation
  tubewell jsonb not null default '{}'::jsonb,  -- cusec, max hours a day, cost per hour, lat/lon
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- if the table was created from an earlier copy of this file
alter table public.irrigation_plans add column if not exists field_lat double precision;
alter table public.irrigation_plans add column if not exists field_lon double precision;

alter table public.irrigation_plans enable row level security;

drop policy if exists "Own irrigation plans: read" on public.irrigation_plans;
drop policy if exists "Own irrigation plans: insert" on public.irrigation_plans;
drop policy if exists "Own irrigation plans: update" on public.irrigation_plans;
drop policy if exists "Own irrigation plans: delete" on public.irrigation_plans;
create policy "Own irrigation plans: read" on public.irrigation_plans for select using (auth.uid() = user_id);
create policy "Own irrigation plans: insert" on public.irrigation_plans for insert with check (auth.uid() = user_id);
create policy "Own irrigation plans: update" on public.irrigation_plans for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Own irrigation plans: delete" on public.irrigation_plans for delete using (auth.uid() = user_id);

create index if not exists irrigation_plans_user_idx on public.irrigation_plans(user_id);
