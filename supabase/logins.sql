-- Mobile-number logins. Runs after schema.sql, and safely on a project that is already in use.
-- Supabase stores each login under the internal address <mobile>@mobile.invalid; no SMS or email is ever sent.
drop table public.app_users;
create table public.app_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  mobile text not null unique check (mobile ~ '^[6-9][0-9]{9}$'),
  name text,
  role text not null check (role in ('admin','member'))
);
create trigger last_admin after update or delete on public.app_users
  for each statement execute function public.guard_last_admin();
alter table public.app_users enable row level security;
revoke all on public.app_users from anon, authenticated;
grant select on public.app_users to authenticated;  -- changes only through the functions below

create or replace function public.app_role() returns text
language sql stable security definer set search_path = '' as
$$ select role from public.app_users where user_id = auth.uid() $$;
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
  if v_pass is null and p_role = 'admin' and v_old is distinct from 'admin' then raise exception 'An admin needs their own password'; end if;
  if v_pass is null and v_id is null then v_pass := p_mobile; end if;
  if v_pass is null and v_old = 'admin' and p_role = 'member' then v_pass := p_mobile; end if;
  if length(v_pass) < 6 then raise exception 'Password needs at least 6 characters'; end if;
  if length(v_pass) > 72 then raise exception 'Password is too long'; end if;
  if p_role = 'admin' and v_pass = p_mobile then raise exception 'An admin password cannot be the mobile number'; end if;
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
    delete from auth.sessions where user_id = v_id;  -- a new password signs out every device
  end if;
  insert into public.app_users (user_id, mobile, name, role) values (v_id, p_mobile, nullif(trim(p_name), ''), p_role)
  on conflict (user_id) do update set role = excluded.role, name = coalesce(excluded.name, public.app_users.name);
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
  public.sync_member_login() from public, anon, authenticated;
grant execute on function public.save_login(text,text,text,text), public.remove_login(text) to authenticated;
