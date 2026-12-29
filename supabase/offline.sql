-- Offline work for chosen logins. Entries made without internet are sent later through sync_op, each with its own key:
-- a key is accepted once, so a reply lost on a bad network can never record the same money twice.
-- Runs after schema.sql, logins.sql, late_tax.sql, donations.sql and edit_loan.sql; safe to run again, it never deletes anything.
-- Then switch it on for a login:  update public.app_users set offline = true where mobile = '<number>';
alter table public.app_users add column if not exists offline boolean not null default false;
create table if not exists public.sync_ops (
  key uuid primary key,
  user_id uuid not null,
  done_at timestamptz not null default now(),
  result jsonb
);
alter table public.sync_ops enable row level security;
revoke all on public.sync_ops from anon, authenticated;   -- only through the functions below

-- Takes the key, or returns what it did the first time. A second copy arriving together waits for the first to finish.
create or replace function public.sync_claim(p_key uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if not exists (select 1 from public.app_users where user_id = auth.uid() and offline and not must_change) then
    raise exception 'Offline work is not switched on for this login';
  end if;
  insert into public.sync_ops (key, user_id) values (p_key, auth.uid()) on conflict (key) do nothing;
  if found then return null; end if;
  select coalesce(result, '{}') into v from public.sync_ops where key = p_key and user_id = auth.uid();
  if v is null then raise exception 'Unknown key'; end if;
  return v;
end $$;
create or replace function public.sync_done(p_key uuid, p_result jsonb) returns void
language sql security definer set search_path = '' as
$$ update public.sync_ops set result = p_result where key = p_key and user_id = auth.uid() $$;

-- Runs as the signed-in person, so every table rule and closed-event lock applies as usual.
create or replace function public.sync_op(p_key uuid, p_kind text, p_name text, p_match jsonb, p_row jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare v jsonb; cols text; k text; n int;
begin
  v := public.sync_claim(p_key);
  if v is not null then return v; end if;
  if p_kind = 'rpc' then
    -- the forms with a name come from collector.sql
    if p_name = 'give_loan' and p_row ? 'p_by' then
      v := jsonb_build_object('id', public.give_loan((p_row->>'p_event')::bigint, (p_row->>'p_borrower')::bigint, (p_row->>'p_amount')::numeric, (p_row->>'p_date')::date, p_row->>'p_by', p_row->>'p_mobile'));
    elsif p_name = 'settle_loan' and p_row ? 'p_by' then
      perform public.settle_loan((p_row->>'p_term')::bigint, (p_row->>'p_event')::bigint, (p_row->>'p_months')::int, (p_row->>'p_interest_paid')::numeric, (p_row->>'p_repaid')::numeric, (p_row->>'p_topup')::numeric, (p_row->>'p_date')::date, p_row->>'p_by', p_row->>'p_mobile');
    elsif p_name = 'give_loan' then
      v := jsonb_build_object('id', public.give_loan((p_row->>'p_event')::bigint, (p_row->>'p_borrower')::bigint, (p_row->>'p_amount')::numeric, (p_row->>'p_date')::date));
    elsif p_name = 'settle_loan' then
      perform public.settle_loan((p_row->>'p_term')::bigint, (p_row->>'p_event')::bigint, (p_row->>'p_months')::int, (p_row->>'p_interest_paid')::numeric, (p_row->>'p_repaid')::numeric, (p_row->>'p_topup')::numeric, (p_row->>'p_date')::date);
    elsif p_name = 'undo_loan' then perform public.undo_loan((p_row->>'p_term')::bigint);
    elsif p_name = 'edit_loan' then perform public.edit_loan((p_row->>'p_term')::bigint, (p_row->>'p_principal')::numeric);
    else raise exception 'Unknown action'; end if;
  else
    if p_name not in ('settings','members','borrowers','events','tax_payments','categories','cash_entries','donations','late_tax') then raise exception 'Unknown table'; end if;
    select string_agg(format('%I', c), ',') into cols from jsonb_object_keys(p_row) c;
    if p_kind = 'insert' then
      execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1)', p_name, cols, cols, p_name) using p_row;
    else
      k := case when p_name = 'categories' then 'name' else 'id' end;
      if p_match->>k is null then raise exception 'Unknown entry'; end if;
      if p_kind = 'update' then
        execute format('update public.%I set (%s) = (select %s from jsonb_populate_record(null::public.%I, $1)) where %I::text = $2', p_name, cols, cols, p_name, k) using p_row, p_match->>k;
      elsif p_kind = 'remove' then
        execute format('delete from public.%I where %I::text = $1', p_name, k) using p_match->>k;
      else raise exception 'Unknown action'; end if;
      get diagnostics n = row_count;
      if n = 0 then raise exception 'This entry no longer exists'; end if;
    end if;
  end if;
  perform public.sync_done(p_key, coalesce(v, '{}'));
  return coalesce(v, '{}');
end $$;
revoke execute on function public.sync_claim(uuid), public.sync_done(uuid,jsonb), public.sync_op(uuid,text,text,jsonb,jsonb) from public, anon;
grant execute on function public.sync_claim(uuid), public.sync_done(uuid,jsonb), public.sync_op(uuid,text,text,jsonb,jsonb) to authenticated;
notify pgrst, 'reload schema';
