-- Mobile-number logins, starting PIN 1234. Runs after schema.sql; safe to run again (that resets every PIN to 1234).
-- Supabase stores each login under the internal address <mobile>@mobile.invalid; no SMS or email is ever sent.
drop trigger if exists member_login_new on public.members;
drop trigger if exists member_login_change on public.members;
drop function if exists public.sync_member_login(), public.save_login(text,text,text,text), public.remove_login(text),
  public.set_login(text,text,text,text), public.change_pin(text);
drop table public.app_users;
create table public.app_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  mobile text not null unique check (mobile ~ '^[6-9][0-9]{9}$'),
  name text,
  role text not null check (role in ('admin','member')),
  must_change boolean not null default false  -- an admin on the starting PIN has no access until they choose their own
);
create trigger last_admin after update or delete on public.app_users
  for each statement execute function public.guard_last_admin();
alter table public.app_users enable row level security;
revoke all on public.app_users from anon, authenticated;
grant select on public.app_users to authenticated;  -- changes only through the functions below

create or replace function public.app_role() returns text
language sql stable security definer set search_path = '' as
$$ select role from public.app_users where user_id = auth.uid() and not must_change $$;
create policy read_own on public.app_users for select to authenticated using (user_id = (select auth.uid()));
create policy admin_read on public.app_users for select to authenticated using ((select public.app_role()) = 'admin');

-- Internal: creates or updates a login. Never callable from the app.
create function public.set_login(p_mobile text, p_name text, p_role text, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_old text; v_email text := p_mobile || '@mobile.invalid'; v_pass text := nullif(p_password, '');
begin
  if p_mobile is null or p_mobile !~ '^[6-9][0-9]{9}$' then raise exception 'Enter a 10-digit mobile number'; end if;
  if p_role is null or p_role not in ('admin','member') then raise exception 'Unknown role'; end if;
  select user_id, role into v_id, v_old from public.app_users where mobile = p_mobile;
  if v_pass is null and v_old is distinct from p_role then v_pass := '1234'; end if;  -- new login or changed role
  if length(v_pass) < 4 then raise exception 'PIN needs at least 4 characters'; end if;
  if p_role = 'admin' and v_pass <> '1234' and length(v_pass) < 6 then raise exception 'An admin PIN needs at least 6 characters'; end if;
  if length(v_pass) > 72 then raise exception 'PIN is too long'; end if;
  if p_role = 'admin' and v_pass = p_mobile then raise exception 'An admin PIN cannot be the mobile number'; end if;
  if v_id is null then select id into v_id from auth.users where email = v_email; end if;
  if v_id is null then
    v_id := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
    values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email, extensions.crypt(v_pass, extensions.gen_salt('bf', 10)), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
    insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true), 'email', now(), now(), now());
  elsif v_pass is not null then
    update auth.users set encrypted_password = extensions.crypt(v_pass, extensions.gen_salt('bf', 10)), email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now() where id = v_id;
    delete from auth.sessions where user_id = v_id;  -- a new PIN signs out every device
  end if;
  insert into public.app_users as u (user_id, mobile, name, role, must_change) values (v_id, p_mobile, nullif(trim(p_name), ''), p_role, p_role = 'admin' and v_pass is not distinct from '1234')
  on conflict (user_id) do update set role = excluded.role, name = coalesce(excluded.name, u.name),
    must_change = case when v_pass is null then u.must_change else excluded.must_change end;
end $$;

create function public.change_pin(p_pin text) returns void
language plpgsql security definer set search_path = '' as $$
declare u public.app_users;
begin
  select * into u from public.app_users where user_id = auth.uid();
  if u.user_id is null then raise exception 'This account has no access'; end if;
  if p_pin is null or p_pin = '1234' then raise exception 'Choose a PIN other than 1234'; end if;
  if length(p_pin) < 4 then raise exception 'PIN needs at least 4 characters'; end if;
  if length(p_pin) > 72 then raise exception 'PIN is too long'; end if;
  if u.role = 'admin' and length(p_pin) < 6 then raise exception 'An admin PIN needs at least 6 characters'; end if;
  if u.role = 'admin' and p_pin = u.mobile then raise exception 'An admin PIN cannot be the mobile number'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_pin, extensions.gen_salt('bf', 10)), updated_at = now() where id = u.user_id;
  update public.app_users set must_change = false where user_id = u.user_id;
  delete from auth.sessions where user_id = u.user_id and id::text is distinct from auth.jwt() ->> 'session_id';  -- sign out other devices
end $$;

create function public.save_login(p_mobile text, p_name text, p_role text, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.app_role() is distinct from 'admin' then raise exception 'Only an admin can do this'; end if;
  if p_role is distinct from 'admin' and exists (select 1 from public.app_users where mobile = p_mobile and user_id = auth.uid()) then
    raise exception 'You cannot remove your own admin access';
  end if;
  perform public.set_login(p_mobile, p_name, p_role, p_password);
end $$;
create function public.remove_login(p_mobile text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.app_role() is distinct from 'admin' then raise exception 'Only an admin can do this'; end if;
  if exists (select 1 from public.app_users where mobile = p_mobile and user_id = auth.uid()) then raise exception 'You cannot remove your own admin access'; end if;
  delete from auth.users where id = (select user_id from public.app_users where mobile = p_mobile);
end $$;

-- Members get a view-only login automatically; it follows their number and stops when they are made inactive.
create function public.sync_member_login() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.mobile is not null and (new.mobile is distinct from old.mobile or not new.active)
     and not exists (select 1 from public.members where mobile = old.mobile and active) then
    delete from auth.users where id = (select user_id from public.app_users where mobile = old.mobile and role = 'member');
  end if;
  if new.active and new.kind = 'member' and new.mobile ~ '^[6-9][0-9]{9}$'
     and not exists (select 1 from public.app_users where mobile = new.mobile) then
    perform public.set_login(new.mobile, new.name, 'member', null);
  end if;
  return null;
end $$;
create trigger member_login_new after insert on public.members for each row execute function public.sync_member_login();
create trigger member_login_change after update on public.members for each row
  when (old.mobile is distinct from new.mobile or old.active is distinct from new.active) execute function public.sync_member_login();

revoke execute on function public.set_login(text,text,text,text), public.save_login(text,text,text,text), public.remove_login(text),
  public.sync_member_login(), public.change_pin(text) from public, anon, authenticated;
grant execute on function public.save_login(text,text,text,text), public.remove_login(text), public.change_pin(text) to authenticated;
