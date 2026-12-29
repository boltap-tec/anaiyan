-- Who spent (or received) the money of a cash book entry. The phone number is the login the entry is counted under in the reports.
-- Runs after schema.sql; safe to run again, it never deletes anything. Earlier entries stay without a name.
alter table public.cash_entries add column if not exists spent_by text;
alter table public.cash_entries add column if not exists spent_mobile text;
notify pgrst, 'reload schema';
