-- Supabase-only parts (file storage and live sync): run after schema.sql
begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('files', 'files', false, 5242880, array['image/jpeg','image/png','image/webp']);
create policy files_read on storage.objects for select to authenticated
  using (bucket_id = 'files' and (select public.app_role()) is not null);
create policy files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'files' and (select public.app_role()) = 'admin');
create policy files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'files' and (select public.app_role()) = 'admin');
alter publication supabase_realtime add table public.settings, public.members, public.borrowers, public.events,
  public.tax_payments, public.categories, public.cash_entries, public.loan_terms;
commit;
