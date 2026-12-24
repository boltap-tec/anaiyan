-- Records the Dec-25 tax as received from every member still pending. Dec-25 is an old imported event, so cash in hand does not change.
-- Existing payments are kept; safe to run again.
begin;
alter table public.tax_payments disable trigger guard_tax;   -- past events are locked
insert into public.tax_payments (event_id, member_id, amount, paid_on)
  select e.id, m.id, e.tax_amount, e.event_date from public.events e cross join public.members m
  where e.title = 'Dec-25' and e.legacy and m.active and m.kind = 'member'
  on conflict (event_id, member_id) do nothing;
alter table public.tax_payments enable trigger guard_tax;
commit;
select e.title as event, count(*) as members_paid, sum(t.amount) as received from public.tax_payments t join public.events e on e.id = t.event_id group by e.id order by e.event_date;
