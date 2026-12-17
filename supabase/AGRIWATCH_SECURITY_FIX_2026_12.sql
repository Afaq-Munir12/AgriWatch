-- =====================================================================
-- AgriWatch security fix (December 2026 testing)
-- Run once in Supabase -> SQL Editor. Safe to run again.
--
-- Fixes found in security testing:
--  1. CRITICAL: any signed-in user could make themselves an AgriWatch admin by
--     inserting their own admin request with status 'approved' (the insert trigger
--     copied it straight into public.admins). Now:
--       - a user can only create their OWN admin request, as 'pending';
--       - only an existing admin (or you in the SQL editor) can grant or remove admin rights.
--  2. Three internal helper functions could be called by anyone over the API
--     (even signed out) and write to farmers / public_users / pdma_officers.
--     They are now callable only by the database's own triggers.
--  3. handle_admin_request_approved gets a fixed search_path.
--
-- Does NOT touch: the Firebase phone bridge, aw_* tables, mobile tables,
-- the normal sign-up / approval / verification flows.
-- =====================================================================

-- 1a. Only the strict insert rule stays: own request, role 'admin', status 'pending'.
drop policy if exists "user can create own admin request" on public.admin_access_requests;

-- 1b. Admin rights are granted or removed only by an admin (or SQL editor / service role).
create or replace function public.sync_admin_membership_from_request()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_agriwatch_admin(auth.uid()) then
    return new;   -- ordinary users can ask, never grant
  end if;
  if new.status = 'approved' then
    insert into public.admins (user_id, email) values (new.user_id, new.email)
    on conflict (user_id) do update set email = excluded.email;
  elsif new.status = 'rejected' then
    delete from public.admins where user_id = new.user_id;
  end if;
  return new;
end $$;

create or replace function public.handle_admin_request_approved()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_agriwatch_admin(auth.uid()) then
    return new;
  end if;
  if new.status = 'approved' and (old.status is distinct from 'approved') then
    insert into public.admins (user_id, email) values (new.user_id, new.email)
    on conflict (user_id) do nothing;
  end if;
  return new;
end $$;

-- 2. Internal helpers: no direct calls over the API (triggers keep working).
revoke execute on function public.add_agriwatch_role_membership(uuid, text, timestamptz) from public, anon, authenticated;
revoke execute on function public.remove_agriwatch_role_membership(uuid, text) from public, anon, authenticated;
revoke execute on function public.sync_agriwatch_role_profile(uuid, text, text, text, text, text, text, text, text, text, timestamptz) from public, anon, authenticated;

-- 4. Upload limits enforced by the server, not only the browser (5 MB; photos, plus PDF for proof).
update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif']
 where id = 'complaint-photos';
update storage.buckets
   set file_size_limit = 5242880,
       allowed_mime_types = array['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf']
 where id = 'verification-documents';
