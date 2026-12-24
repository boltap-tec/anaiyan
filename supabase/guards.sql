-- Lock closed events. Run last, because the import fills events that are already closed.
create trigger guard_tax before insert or update or delete on public.tax_payments
  for each row execute function public.guard_closed_event();
create trigger guard_cash before insert or update or delete on public.cash_entries
  for each row execute function public.guard_closed_event();
