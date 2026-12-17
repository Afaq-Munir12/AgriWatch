-- =====================================================================
-- AgriWatch: optional farmer verification
-- Run once in Supabase → SQL Editor. Safe to run again (idempotent).
--
-- What changes:
--   1. Farmers get access straight after sign-up (status 'approved').
--      Verification becomes a separate, optional badge:
--        verification_status = none | pending | needs_info | verified | rejected
--   2. New farm details: village/mouza, farming status, water source per field.
--   3. Farmers submit proof through submit_farmer_verification();
--      admins decide through decide_farmer_verification().
--   4. Complaints remember whether the reporter was a verified farmer.
--   5. NDMA/PDMA officers still need admin approval (unchanged).
--
-- Does NOT touch: the Firebase phone bridge, aw_* tables, mobile tables.
-- =====================================================================

-- 1. New columns on website_signup_requests ---------------------------
alter table public.website_signup_requests
  add column if not exists city                      text,
  add column if not exists village                   text,
  add column if not exists farming_status            text,
  add column if not exists father_name               text,
  add column if not exists verification_status       text not null default 'none',
  add column if not exists verification_proof        text,
  add column if not exists cnic_masked               text,
  add column if not exists govt_card_number          text,
  add column if not exists sim_own_cnic              boolean,
  add column if not exists verification_note         text,
  add column if not exists verification_submitted_at timestamptz,
  add column if not exists verified_at               timestamptz,
  add column if not exists verified_by               uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'wsr_verification_status_chk') then
    alter table public.website_signup_requests add constraint wsr_verification_status_chk
      check (verification_status in ('none','pending','needs_info','verified','rejected'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'wsr_farming_status_chk') then
    alter table public.website_signup_requests add constraint wsr_farming_status_chk
      check (farming_status is null or farming_status in ('owner','tenant','sharecropper','family'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'wsr_verification_proof_chk') then
    alter table public.website_signup_requests add constraint wsr_verification_proof_chk
      check (verification_proof is null or verification_proof in ('govt_card','land_record','tenancy','local_letter'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'wsr_cnic_masked_chk') then
    -- Only the masked form is ever stored, e.g. 35201-*******-1
    alter table public.website_signup_requests add constraint wsr_cnic_masked_chk
      check (cnic_masked is null or cnic_masked ~ '^[0-9]{5}-\*{7}-[0-9]$');
  end if;
end $$;

-- 2. Water source per field -------------------------------------------
alter table public.farmer_fields add column if not exists water_source text;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'farmer_fields_water_source_chk') then
    alter table public.farmer_fields add constraint farmer_fields_water_source_chk
      check (water_source is null or water_source in ('canal','tubewell','both','rainfed'));
  end if;
end $$;

-- 3. Protect verification fields from self-editing --------------------
-- Non-admins can still edit their name/area/village, but not their role,
-- approval or verification. The two functions below set a transaction-local
-- flag so they are the only way to change verification fields.
create or replace function public.protect_website_request_fields()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if public.is_agriwatch_admin(auth.uid())
     or coalesce(current_setting('agriwatch.trusted_write', true), '') = 'on' then
    return new;
  end if;

  new.user_id                   := old.user_id;
  new.email                     := old.email;
  new.role                      := old.role;
  new.status                    := old.status;
  new.documents                 := old.documents;
  new.submitted_at              := old.submitted_at;
  new.decided_at                := old.decided_at;
  new.verification_status       := old.verification_status;
  new.verification_proof        := old.verification_proof;
  new.cnic_masked               := old.cnic_masked;
  new.govt_card_number          := old.govt_card_number;
  new.sim_own_cnic              := old.sim_own_cnic;
  new.father_name               := old.father_name;
  new.verification_note         := old.verification_note;
  new.verification_submitted_at := old.verification_submitted_at;
  new.verified_at               := old.verified_at;
  new.verified_by               := old.verified_by;
  return new;
end;
$function$;

-- 4. Sign-up insert rule: Public and Farmer get access at once ----------
-- (Farmer 'pending' is still accepted so an older deployed site keeps working.)
drop policy if exists "user can create own website request" on public.website_signup_requests;
create policy "user can create own website request"
  on public.website_signup_requests for insert to authenticated
  with check (
    auth.uid() = user_id
    and (
      (role = 'public'  and status = 'approved')
      or (role = 'farmer' and status in ('approved','pending'))
      or (role = 'pdma'   and status = 'pending')
    )
    and verification_status in ('none','pending')
    and verified_at is null
    and verified_by is null
    and verification_note is null
    and (cnic_masked is null or role = 'farmer')
  );

-- 5. Farmer submits (or re-submits) proof ------------------------------
create or replace function public.submit_farmer_verification(
  p_proof        text,
  p_documents    jsonb,
  p_cnic_masked  text,
  p_father_name  text default null,
  p_govt_card    text default null,
  p_sim_own      boolean default null
) returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_row public.website_signup_requests%rowtype;
  v_doc jsonb;
begin
  if v_uid is null then raise exception 'Please sign in again.'; end if;

  select * into v_row from public.website_signup_requests
   where user_id = v_uid and role = 'farmer';
  if not found then raise exception 'No farmer account found for this login.'; end if;
  if v_row.status = 'rejected' then raise exception 'This farmer account is blocked. Contact AgriWatch support.'; end if;
  if v_row.verification_status = 'verified' then raise exception 'You are already a verified farmer.'; end if;
  if v_row.verification_status = 'pending' and v_row.verification_submitted_at > now() - interval '1 minute' then
    raise exception 'Your documents were just submitted. Please wait.';
  end if;

  if p_proof not in ('govt_card','land_record','tenancy','local_letter') then
    raise exception 'Choose which proof you are giving.';
  end if;
  if p_cnic_masked is null or p_cnic_masked !~ '^[0-9]{5}-\*{7}-[0-9]$' then
    raise exception 'CNIC must be 13 digits.';
  end if;
  if jsonb_typeof(p_documents) <> 'array'
     or jsonb_array_length(p_documents) < 2
     or jsonb_array_length(p_documents) > 6 then
    raise exception 'Upload your CNIC (front and back) and one proof document.';
  end if;
  for v_doc in select * from jsonb_array_elements(p_documents) loop
    if coalesce(v_doc->>'path','') not like v_uid::text || '/%' then
      raise exception 'A document does not belong to this account.';
    end if;
  end loop;
  if p_proof = 'govt_card' and coalesce(btrim(p_govt_card),'') = '' then
    raise exception 'Enter your Kissan Card / Hari Card number.';
  end if;

  perform set_config('agriwatch.trusted_write', 'on', true);
  update public.website_signup_requests set
    verification_status       = 'pending',
    verification_proof        = p_proof,
    documents                 = p_documents,
    cnic_masked               = p_cnic_masked,
    father_name               = nullif(btrim(left(p_father_name, 80)), ''),
    govt_card_number          = nullif(btrim(left(p_govt_card, 40)), ''),
    sim_own_cnic              = p_sim_own,
    verification_note         = null,
    verification_submitted_at = now()
  where user_id = v_uid and role = 'farmer';
  perform set_config('agriwatch.trusted_write', '', true);
end;
$function$;

revoke all on function public.submit_farmer_verification(text, jsonb, text, text, text, boolean) from public, anon;
grant execute on function public.submit_farmer_verification(text, jsonb, text, text, text, boolean) to authenticated;

-- 6. Admin decides ------------------------------------------------------
-- decision: verified | needs_info | rejected
-- After 'verified' or 'rejected' the document list is cleared; the admin
-- screen deletes the files from storage first (privacy: keep the decision,
-- not the papers).
create or replace function public.decide_farmer_verification(
  p_user_id  uuid,
  p_decision text,
  p_note     text default null
) returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if not public.is_agriwatch_admin(auth.uid()) then
    raise exception 'Only AgriWatch admins can verify farmers.';
  end if;
  if p_decision not in ('verified','needs_info','rejected') then
    raise exception 'Unknown decision.';
  end if;
  if p_decision in ('needs_info','rejected') and coalesce(btrim(p_note),'') = '' then
    raise exception 'Tell the farmer what is wrong or missing.';
  end if;

  update public.website_signup_requests set
    verification_status = p_decision,
    verification_note   = nullif(btrim(left(p_note, 500)), ''),
    verified_at         = case when p_decision = 'verified' then now() else null end,
    verified_by         = auth.uid(),
    documents           = case when p_decision = 'needs_info' then documents else '[]'::jsonb end
  where user_id = p_user_id and role = 'farmer';

  if not found then raise exception 'Farmer not found.'; end if;
end;
$function$;

revoke all on function public.decide_farmer_verification(uuid, text, text) from public, anon;
grant execute on function public.decide_farmer_verification(uuid, text, text) to authenticated;

-- 7. Storage: allow deleting verification files -------------------------
drop policy if exists "admins delete verification documents" on storage.objects;
create policy "admins delete verification documents"
  on storage.objects for delete to authenticated
  using (bucket_id = 'verification-documents' and public.is_agriwatch_admin(auth.uid()));

drop policy if exists "user deletes own verification documents" on storage.objects;
create policy "user deletes own verification documents"
  on storage.objects for delete to authenticated
  using (bucket_id = 'verification-documents' and (storage.foldername(name))[1] = auth.uid()::text);

-- 8. Complaints remember if the reporter was a verified farmer ----------
alter table public.complaints add column if not exists reporter_verified boolean not null default false;

create or replace function public.agriwatch_set_reporter_verified_v1()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  -- Always computed here; a value sent by the browser is ignored.
  new.reporter_verified := new.user_id is not null and exists (
    select 1 from public.website_signup_requests w
     where w.user_id = new.user_id
       and w.role = 'farmer'
       and w.verification_status = 'verified'
  );
  return new;
end;
$function$;

drop trigger if exists set_reporter_verified on public.complaints;
create trigger set_reporter_verified
  before insert on public.complaints
  for each row execute function public.agriwatch_set_reporter_verified_v1();

-- 9. Existing accounts --------------------------------------------------
-- Farmers an admin already approved WITH documents were checked by a person,
-- so they become verified. Farmers still waiting get access now and keep
-- their documents in the verification queue.
select set_config('agriwatch.trusted_write', 'on', false);

update public.website_signup_requests
   set verification_status = 'verified',
       verified_at         = coalesce(decided_at, now()),
       verification_proof  = coalesce(verification_proof, 'land_record')
 where role = 'farmer' and status = 'approved'
   and verification_status = 'none'
   and jsonb_array_length(documents) > 0;

update public.website_signup_requests
   set status                    = 'approved',
       verification_status       = case when jsonb_array_length(documents) > 0 then 'pending' else 'none' end,
       verification_submitted_at = case when jsonb_array_length(documents) > 0 then submitted_at else null end
 where role = 'farmer' and status = 'pending';

select set_config('agriwatch.trusted_write', '', false);

update public.complaints c
   set reporter_verified = true
 where c.user_id is not null and not c.reporter_verified
   and exists (select 1 from public.website_signup_requests w
                where w.user_id = c.user_id and w.role = 'farmer'
                  and w.verification_status = 'verified');

-- Quick check: how many farmers are in each verification state
select verification_status, count(*) from public.website_signup_requests
 where role = 'farmer' group by 1 order by 1;
