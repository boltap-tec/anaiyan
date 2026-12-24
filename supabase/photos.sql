-- Members add their own photo. Runs after schema.sql, platform.sql and logins.sql; safe to run again, it never deletes anything.
-- A login owns every member entry with its mobile number (a family may share one phone). It can change the photo and nothing else.
create or replace function public.set_my_photo(p_member bigint, p_path text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.app_role() is null then raise exception 'This account has no access'; end if;
  if p_path is not null and p_path not like 'photos/' || auth.uid() || '/%' then raise exception 'Could not save this photo'; end if;
  update public.members m set photo_path = p_path from public.app_users u
  where m.id = p_member and u.user_id = auth.uid() and right(regexp_replace(m.mobile, '\D', '', 'g'), 10) = u.mobile;
  if not found then raise exception 'You can change only your own photo'; end if;
end $$;
revoke execute on function public.set_my_photo(bigint,text) from public, anon;
grant execute on function public.set_my_photo(bigint,text) to authenticated;

-- Each login may add and delete files only in its own folder: photos/<user id>/
drop policy if exists own_photo_add on storage.objects;
create policy own_photo_add on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and (select public.app_role()) is not null and (storage.foldername(name))[1] = 'photos' and (storage.foldername(name))[2] = (select auth.uid())::text);
drop policy if exists own_photo_delete on storage.objects;
create policy own_photo_delete on storage.objects for delete to authenticated
  using (bucket_id = 'files' and (select public.app_role()) is not null and (storage.foldername(name))[1] = 'photos' and (storage.foldername(name))[2] = (select auth.uid())::text);
notify pgrst, 'reload schema';
