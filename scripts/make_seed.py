"""Usage: python -X utf8 scripts/make_seed.py <workbook.xlsx> <admin mobile>
Writes private/seed.sql (data), setup.sql (new project), load-data.sql (data only, if missing) and update-logins.sql (project set up with email logins). All hold personal data: never commit."""
import sys, pathlib, openpyxl
root = pathlib.Path(__file__).resolve().parent.parent
wb = openpyxl.load_workbook(sys.argv[1], data_only=True)
admin = sys.argv[2].strip()
assert admin.isdigit() and len(admin) == 10
def rows(n):
    it = wb[n].iter_rows(values_only=True); h = next(it)
    return [dict(zip(h, r)) for r in it if any(c not in (None, '') for c in r)]
def q(v):
    if v is None or v == '': return 'null'
    if isinstance(v, bool): return str(v).lower()
    if hasattr(v, 'strftime'): return f"'{v:%Y-%m-%d}'"
    if isinstance(v, (int, float)): return str(int(v)) if v == int(v) else repr(v)
    return "'" + str(v).strip().replace("'", "''") + "'"
def phone(v): return str(int(v)) if isinstance(v, (int, float)) else v
out = []
def ins(t, cols, vals):
    out.append(f"insert into public.{t} ({cols}) values\n" + ",\n".join("(" + ", ".join(map(q, v)) + ")" for v in vals) + ";")
mem = rows('Main_Data'); mid = {m['Ref_Number']: i for i, m in enumerate(mem, 1)}
guest = {m['Ref_Number']: m['Name'] for m in mem if m['Ref_Number'].startswith('Other')}  # stand-ins for outside givers: their entries are donations
mem = [m for m in mem if m['Ref_Number'] not in guest]
ins('members', 'id, code, name, name_en, mobile', [(mid[m['Ref_Number']], m['Ref_Number'], m['Name'], m['Ref_Name'], phone(m['Mobile_No'])) for m in mem])
tax, loans, cash = rows('Tax'), rows('Interest'), rows('Summary')
info = {m['Month']: m for m in rows('Month')}
dates, order = {}, []
for r in tax + loans + cash:
    dates.setdefault(r['Month'], []).append(r['Date'])
order = sorted(dates, key=lambda k: max(set(dates[k]), key=dates[k].count)); eid = {m: i for i, m in enumerate(order, 1)}
msg = rows('Message')[0]['Message']
used = {}
for l in loans:
    if l['Tax_Paid_Month']: used[l['Tax_Paid_Month']] = l['No_Month']
ins('events', 'id, title, event_date, tax_amount, interest_months, message, closed, legacy', [
    (eid[m], m, max(set(dates[m]), key=dates[m].count), 1000 if m in ('Dec-23', 'Dec-24') else 500, used.get(m) or 0,
     msg if m == order[-1] else None, True, True) for m in order])
paid = [t for t in tax if t['Amount'] is not None and t['Ref_Number'] not in guest]; given = [t for t in tax if t['Amount'] and t['Ref_Number'] in guest]
ins('tax_payments', 'event_id, member_id, amount, paid_on', [(eid[t['Month']], mid[t['Ref_Number']], t['Amount'], t['Date']) for t in paid])
# Everyone paid the Dec-25 tax, but the workbook has only one entry for it
out.append("""insert into public.tax_payments (event_id, member_id, amount, paid_on)
  select e.id, m.id, e.tax_amount, e.event_date from public.events e cross join public.members m where e.title = 'Dec-25' and m.active and m.kind = 'member'
  on conflict (event_id, member_id) do nothing;""")
had = {t['Ref_Number'] for t in paid if t['Month'] == 'Dec-25'}; extra = sum(m['Ref_Number'] not in had for m in mem) if 'Dec-25' in eid else 0
if given:  # past events are locked
    out.append('alter table public.donations disable trigger guard_donation;')
    ins('donations', 'event_id, donor, amount, donated_on', [(eid[t['Month']], guest[t['Ref_Number']], t['Amount'], t['Date']) for t in given])
    out.append('alter table public.donations enable trigger guard_donation;')
SYSTEM = {'குல வரி', 'ஒரம்பறை வரி', 'வரி', 'வட்டி', 'Old_Balance', 'Fund_பெற்றது', 'Fund_கொடுத்தது'}
ins('categories', 'name, kind, system', [(c['Category'], c['Type'].lower(), c['Category'] in SYSTEM) for c in rows('Category')])
ins('cash_entries', 'event_id, entry_date, category, receipt, payment, remarks, legacy_attachment', [
    (eid[c['Month']], c['Date'], c['Category'], c['Receipt'] or 0, c['Payment'] or 0, c['Remarks'], c['Attachment']) for c in cash])
names = {}
for l in loans: names[l['Name'].strip()] = phone(l['Phone_No']) or names.get(l['Name'].strip())
bid = {n: i for i, n in enumerate(names, 1)}; exact = {m['Name'].strip(): mid[m['Ref_Number']] for m in mem}
ins('borrowers', 'id, name, mobile, member_id', [(bid[n], n, p, exact.get(n)) for n, p in names.items()])
last = order[-1]
ins('loan_terms', 'id, borrower_id, event_id, start_date, principal, settled, settled_event_id, paid_on, months, interest, interest_paid', [
    (int(l['ID']), bid[l['Name'].strip()], eid[l['Month']], l['Date'], l['Amount'], l['Month'] != last, eid.get(l['Tax_Paid_Month']), l['Paid_Date'],
     l['No_Month'], l['Interest'] if l['Month'] != last else None, (l['Interest'] or 0) if l['Int_Rec'] else 0) for l in loans])
for t in ('members', 'events', 'borrowers', 'loan_terms'):
    out.append(f"select setval(pg_get_serial_sequence('public.{t}', 'id'), (select max(id) from public.{t}));")
seed = "begin;\n" + "\n".join(out) + "\ncommit;\n"
(root / 'private').mkdir(exist_ok=True)
(root / 'private/seed.sql').write_text(seed, encoding='utf-8')
sql = lambda n: (root / 'supabase' / n).read_text('utf-8')
strip = lambda x: x.replace("begin;\n", "", 1).replace("\ncommit;\n", "\n") if "begin;\n" in x else x
HEAD = "-- Paste everything and press Run. Nothing needs to be edited.\nbegin;\n"
ADMIN = f"select public.set_login('{admin}', null, 'admin', null);\n"
BACKFILL = """select public.set_login(mobile, name, 'member', null) from public.members m
where active and kind = 'member' and mobile ~ '^[6-9][0-9]{9}$' and not exists (select 1 from public.app_users u where u.mobile = m.mobile);
update public.app_users u set name = m.name from public.members m where m.mobile = u.mobile and u.name is null;
"""
write = lambda n, x: (root / 'private' / n).write_text(x, encoding='utf-8')
write('setup.sql', HEAD + strip(sql('schema.sql')) + strip(sql('platform.sql')) + sql('logins.sql') + sql('donations.sql') + sql('late_tax.sql') + sql('edit_loan.sql') + sql('photos.sql') + sql('list_order.sql') + sql('spender.sql') + sql('collector.sql') + ADMIN + strip(seed) + BACKFILL + sql('guards.sql') + "commit;\n")
write('move-to-donations.sql', sql('donations.sql') + sql('move_others.sql'))
write('update-logins.sql', HEAD + sql('logins.sql') + ADMIN + BACKFILL + "commit;\n")
LOAD = """-- Run donations.sql first. Loads the old Excel data if the database is empty, then shows the counts. It never duplicates or overwrites anything.
do $seed$ begin
if exists (select 1 from public.members) or exists (select 1 from public.events) or exists (select 1 from public.loan_terms) or exists (select 1 from public.cash_entries)
  or exists (select 1 from public.tax_payments) or exists (select 1 from public.borrowers) then return; end if;
delete from public.categories;
alter table public.tax_payments disable trigger guard_tax;
alter table public.cash_entries disable trigger guard_cash;
"""
counts = [('Members', 'members', len(mem)), ('Events', 'events', len(order)), ('Tax payments', 'tax_payments', len(paid) + extra), ('Donations', 'donations', len(given)),
          ('Borrowers', 'borrowers', len(names)), ('Loan entries', 'loan_terms', len(loans)), ('Cash book entries', 'cash_entries', len(cash)), ('Categories', 'categories', len(rows('Category')))]
write('load-data.sql', LOAD + "\n".join(out).replace('select setval(', 'perform setval(') + """
alter table public.tax_payments enable trigger guard_tax;
alter table public.cash_entries enable trigger guard_cash;
end $seed$;
""" + "\nunion all ".join(f"select '{l}' as data, {n} as in_excel, (select count(*) from public.{t}) as in_database" for l, t, n in counts) + ";\n")
print('events', order, '| members', len(mem), '| tax', len(paid), '| donations', len(given), '| loans', len(loans), '| cash', len(cash), '| borrowers', len(names))
