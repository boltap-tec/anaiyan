-- The order of the tax and loan lists, as arranged by an admin: member ids and borrower ids. Empty means the usual order.
-- Runs after schema.sql; safe to run again, it never deletes anything.
alter table public.settings add column if not exists tax_order jsonb not null default '[]';
alter table public.settings add column if not exists loan_order jsonb not null default '[]';
notify pgrst, 'reload schema';
