import type { Data, Loan, Table } from './types.ts'
/** One change made on this phone. `key` lets the server accept it exactly once. */
export type Op = { key: string; kind: 'insert' | 'update' | 'remove' | 'rpc' | 'upload'; name: string; match: Record<string, any>; row: Record<string, any>; at: number; error?: string }
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
const fail = (message: string, code = 'P0001'): never => { throw Object.assign(new Error(message), { code }) }
const locked: Table[] = ['tax_payments', 'cash_entries', 'donations', 'late_tax']
const unique: Partial<Record<Table, string[]>> = { tax_payments: ['event_id', 'member_id'], events: ['title'], categories: ['name'], borrowers: ['name'], members: ['code'] }
const defaults: Partial<Record<Table, object>> = {
  members: { name_en: null, mobile: null, photo_path: null, kind: 'member', active: true }, borrowers: { mobile: null, member_id: null }, events: { message: null, closed: false, legacy: false },
  categories: { system: false }, cash_entries: { receipt: 0, payment: 0, remarks: null, attachment_path: null, legacy_attachment: null, spent_by: null, spent_mobile: null }, donations: { member_id: null, mobile: null, remarks: null, collected_by: null, collected_mobile: null },
  tax_payments: { collected_by: null, collected_mobile: null }, late_tax: { collected_by: null, collected_mobile: null } }
const isClosed = (d: Data, id: number) => d.events.find(e => e.id === id)?.closed
const mustBeOpen = (d: Data, id: number) => { if (isClosed(d, id) !== false) fail('This event is closed') }
/** The database's own rules in small: gives the data as it will be after the change, or the same refusal the server would give. */
export function replay(d: Data, op: Op): Data {
  if (op.kind === 'upload') return d
  if (op.kind === 'rpc') return { ...d, loan_terms: loans(d, op) }
  const table = op.name as Table, rows = d[table] as any[], key = table === 'categories' ? 'name' : 'id'
  const lock = (r: any) => { if (locked.includes(table) && isClosed(d, r.event_id)) fail('This event is closed') }
  const same = (r: any, x: any) => !!unique[table]?.every(k => r[k] === x[k])
  const check = (r: any, others: any[]) => {
    lock(r)
    if (others.some(x => same(r, x))) fail('duplicate key', '23505')
    if (table === 'events' && !r.closed && others.some(x => !x.closed)) fail('one_open_event', '23505')
    if (table === 'late_tax') {
      if (!isClosed(d, r.tax_event_id)) fail('Collect this from the open event itself')
      const got = [...d.tax_payments.filter(x => x.event_id === r.tax_event_id && x.member_id === r.member_id), ...others.filter(x => x.tax_event_id === r.tax_event_id && x.member_id === r.member_id)].reduce((a, x) => a + x.amount, 0)
      if (r2(got + r.amount) > d.events.find(e => e.id === r.tax_event_id)!.tax_amount) fail('This is more than the pending tax')
    }
  }
  if (op.kind === 'insert') {
    const row = { ...defaults[table], ...op.row }
    if (rows.some(x => x[key] === (row as any)[key])) return key === 'id' ? d : fail('duplicate key', '23505')   // already in the data from the server
    check(row, rows); return { ...d, [table]: [...rows, row] }
  }
  const old = rows.find(x => x[key] === op.match[key]); if (!old) return fail('This entry no longer exists')
  lock(old); const others = rows.filter(x => x !== old)
  if (op.kind === 'update') { const row = { ...old, ...op.row }; check(row, others); return { ...d, [table]: rows.map(x => x === old ? row : x) } }
  if (table === 'categories' && d.cash_entries.some(c => c.category === old.name)) fail('foreign key', '23503')
  return { ...d, [table]: others }
}
function loans(d: Data, op: Op): Loan[] {
  const a = op.row, all = d.loan_terms, blank = { arrears: 0, settled: false, settled_event_id: null, paid_on: null, months: null, interest: null, interest_paid: 0, principal_repaid: 0, topup: 0, paid_by: null, paid_mobile: null }
  if (op.name === 'give_loan') {
    mustBeOpen(d, a.p_event); if (!(a.p_amount > 0)) fail('Principal must be more than zero')
    return [...all, { ...blank, id: op.match.id, borrower_id: a.p_borrower, event_id: a.p_event, parent_id: null, start_date: a.p_date, principal: a.p_amount, lent: null, given_by: a.p_by ?? null, given_mobile: a.p_mobile ?? null }]
  }
  const l = all.find(x => x.id === a.p_term); if (!l) return fail('Loan not found')
  const swap = (x: Loan) => all.map(o => o === l ? x : o)
  if (op.name === 'settle_loan') {
    mustBeOpen(d, a.p_event); if (l.settled) fail('This loan is already settled')
    if (a.p_repaid > l.principal || a.p_repaid < 0) fail('Repayment is more than the loan')
    if (a.p_date < l.start_date) fail('Payment date is before the loan date')
    const interest = r2(l.principal * d.settings[0].monthly_rate * a.p_months / 100), short = r2(l.arrears + interest - a.p_interest_paid), left = r2(l.principal - a.p_repaid + a.p_topup)
    if (short < 0) fail('Interest paid is more than the interest due')
    if (!left && short > 0) fail('Collect all the interest before closing the loan')
    const paid = swap({ ...l, settled: true, settled_event_id: a.p_event, paid_on: a.p_date, months: a.p_months, interest, interest_paid: a.p_interest_paid, principal_repaid: a.p_repaid, topup: a.p_topup, paid_by: a.p_by ?? null, paid_mobile: a.p_mobile ?? null })
    return left ? [...paid, { ...blank, id: op.match.id, borrower_id: l.borrower_id, event_id: a.p_event, parent_id: l.id, start_date: a.p_date, principal: left, arrears: short, lent: null, given_by: null, given_mobile: null }] : paid
  }
  if (op.name === 'undo_loan') {
    if (l.settled) {
      mustBeOpen(d, l.settled_event_id!); if (all.some(x => x.parent_id === l.id && x.settled)) fail('Undo the later payment first')
      return swap({ ...l, ...blank, arrears: l.arrears }).filter(x => x.parent_id !== l.id)
    }
    mustBeOpen(d, l.event_id); if (l.parent_id) fail('Undo the payment instead')
    return all.filter(x => x !== l)
  }
  if (op.name === 'edit_loan') {
    if (!(a.p_principal > 0)) fail('Principal must be more than zero')
    if (l.settled) fail('This loan is already settled')
    const open = !isClosed(d, l.event_id); if (open && l.parent_id) fail('Undo the payment first, then correct the principal')
    return swap({ ...l, principal: a.p_principal, lent: open || l.parent_id ? null : l.lent ?? l.principal })
  }
  return fail('Unknown action')
}
