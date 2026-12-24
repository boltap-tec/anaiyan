-- Moves the tax entries of the stand-in members "Other" and "Other1" to the donation list of the same event,
-- then removes those two from the member list. Runs after donations.sql; safe to run again.
begin;
alter table public.tax_payments disable trigger user;   -- past events are locked
alter table public.donations disable trigger user;
insert into public.donations (event_id, donor, amount, donated_on)
  select t.event_id, m.name, t.amount, t.paid_on from public.tax_payments t join public.members m on m.id = t.member_id
  where m.kind = 'other' and m.code in ('Other', 'Other1') and t.amount > 0 order by t.event_id, m.code;
delete from public.tax_payments t using public.members m where m.id = t.member_id and m.kind = 'other' and m.code in ('Other', 'Other1');
update public.donations d set member_id = null from public.members m where m.id = d.member_id and m.kind = 'other' and m.code in ('Other', 'Other1');
update public.borrowers b set member_id = null from public.members m where m.id = b.member_id and m.kind = 'other' and m.code in ('Other', 'Other1');
delete from public.members where kind = 'other' and code in ('Other', 'Other1');
alter table public.tax_payments enable trigger user;
alter table public.donations enable trigger user;
commit;
select e.title as event, d.donor, d.amount, d.donated_on from public.donations d join public.events e on e.id = d.event_id order by d.donated_on, d.id;
