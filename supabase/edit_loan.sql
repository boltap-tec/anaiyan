-- Correct a wrongly entered loan principal. Runs after schema.sql and logins.sql; safe to run again, it never deletes anything.
-- The cash given in a closed event stays as it was; only what the borrower owes (and so future interest) changes.
alter table public.loan_terms add column if not exists lent numeric(12,2);  -- cash given when it differs from the corrected principal
create or replace function public.edit_loan(p_term bigint, p_principal numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare t public.loan_terms; v_open boolean;
begin
  if public.app_role() is distinct from 'admin' then raise exception 'Only an admin can do this'; end if;
  if p_principal is null or p_principal <= 0 then raise exception 'Principal must be more than zero'; end if;
  select * into t from public.loan_terms where id = p_term for update;
  if t.id is null then raise exception 'Loan not found'; end if;
  if t.settled then raise exception 'This loan is already settled'; end if;
  select not closed into v_open from public.events where id = t.event_id for share;
  -- its interest was already collected on the old figure: undo, correct, collect again
  if v_open and t.parent_id is not null then raise exception 'Undo the payment first, then correct the principal'; end if;
  update public.loan_terms set principal = p_principal,
    lent = case when v_open or t.parent_id is not null then null else coalesce(t.lent, t.principal) end
  where id = p_term;
end $$;
revoke execute on function public.edit_loan(bigint,numeric) from public, anon;
grant execute on function public.edit_loan(bigint,numeric) to authenticated;
notify pgrst, 'reload schema';
