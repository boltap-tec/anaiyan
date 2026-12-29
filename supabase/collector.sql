-- Who collected each tax, donation and loan payment, and who gave each loan. The phone number is the login it is counted under in the reports.
-- Runs after schema.sql, logins.sql, donations.sql, late_tax.sql and edit_loan.sql; safe to run again, it never deletes anything.
-- Run offline.sql again after it, so entries made without internet keep the name too. Earlier entries stay without a name.
alter table public.tax_payments add column if not exists collected_by text, add column if not exists collected_mobile text;
alter table public.late_tax add column if not exists collected_by text, add column if not exists collected_mobile text;
alter table public.donations add column if not exists collected_by text, add column if not exists collected_mobile text;
-- one loan entry can be given by one person and collected by another
alter table public.loan_terms add column if not exists given_by text, add column if not exists given_mobile text,
  add column if not exists paid_by text, add column if not exists paid_mobile text;

-- The same steps as before, with the name kept beside them. The older forms without a name keep working.
create or replace function public.give_loan(p_event bigint, p_borrower bigint, p_amount numeric, p_date date, p_by text, p_mobile text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  v_id := public.give_loan(p_event, p_borrower, p_amount, p_date);
  update public.loan_terms set given_by = p_by, given_mobile = p_mobile where id = v_id;
  return v_id;
end $$;
create or replace function public.settle_loan(p_term bigint, p_event bigint, p_months int, p_interest_paid numeric, p_repaid numeric, p_topup numeric, p_date date, p_by text, p_mobile text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.settle_loan(p_term, p_event, p_months, p_interest_paid, p_repaid, p_topup, p_date);
  update public.loan_terms set paid_by = p_by, paid_mobile = p_mobile where id = p_term;
end $$;
-- A payment that is taken back takes its collector with it.
create or replace function public.clear_collector() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.paid_by := null; new.paid_mobile := null; return new;
end $$;
drop trigger if exists clear_collector on public.loan_terms;
create trigger clear_collector before update on public.loan_terms for each row
  when (old.settled and not new.settled) execute function public.clear_collector();
revoke execute on function public.clear_collector() from public, anon, authenticated;
revoke execute on function public.give_loan(bigint,bigint,numeric,date,text,text), public.settle_loan(bigint,bigint,int,numeric,numeric,numeric,date,text,text) from public, anon;
grant execute on function public.give_loan(bigint,bigint,numeric,date,text,text), public.settle_loan(bigint,bigint,int,numeric,numeric,numeric,date,text,text) to authenticated;
notify pgrst, 'reload schema';
