import type { Data, Ev, Loan } from './types.ts'
const sum = (n: number[]) => n.reduce((a, b) => a + b, 0)
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

/** Puts a list in the order an admin arranged. Anything not arranged yet keeps its usual order, after the rest. */
export function inOrder<T>(list: T[], order: number[] | undefined, id: (x: T) => number): T[] {
  if (!order?.length) return list
  const at = new Map(order.map((x, i) => [x, i])), nth = (x: T) => at.get(id(x)) ?? order.length
  return [...list].sort((a, b) => nth(a) - nth(b))
}
export function moveTo<T>(list: T[], from: number, to: number): T[] { const l = [...list]; l.splice(to, 0, ...l.splice(from, 1)); return l }
/** The new order to keep. Ids not on screen (a closed loan, an inactive member) stay in their old places. */
export function mergeOrder(saved: number[], before: number[], after: number[]) {
  const shown = new Set(after), next = [...after]
  return [...saved, ...before.filter(x => !saved.includes(x))].map(x => shown.has(x) ? next.shift()! : x)
}
/** Whole months between two yyyy-mm-dd dates. */
export function monthsBetween(from: string, to: string) {
  const [y1, m1, d1] = from.split('-').map(Number), [y2, m2, d2] = to.split('-').map(Number)
  return Math.max(0, (y2 - y1) * 12 + m2 - m1 - (d2 < d1 ? 1 : 0))
}
export const sortedEvents = (d: Data) => [...d.events].sort((a, b) => a.event_date.localeCompare(b.event_date) || a.id - b.id)
export const openEvent = (d: Data) => d.events.find(e => !e.closed)

/** The event's own month count for loans from the event before it; by date for anything older. */
export function dueMonths(d: Data, loan: Loan, ev: Ev) {
  if (loan.event_id === ev.id) return 0
  const list = sortedEvents(d), prev = list[list.findIndex(e => e.id === ev.id) - 1]
  return prev?.id === loan.event_id ? ev.interest_months : Math.max(ev.interest_months, monthsBetween(loan.start_date, ev.event_date))
}
export const interestFor = (principal: number, months: number, rate: number) => round2(principal * rate * months / 100)
/** Cash handed over for a new loan; differs from the principal only when that was corrected after the event closed. */
const given = (l: Loan) => l.lent ?? l.principal
/** Loans in the arranged order. It goes by borrower, because every payment starts a new loan entry. */
export const loansInOrder = (d: Data, loans: Loan[]) => inOrder(loans, d.settings[0].loan_order, l => l.borrower_id)
export const activeLoans = (d: Data) => loansInOrder(d, d.loan_terms.filter(l => !l.settled))
export const outstanding = (d: Data) => sum(activeLoans(d).map(l => l.principal))
export function pendingInterest(d: Data, ev: Ev) {
  const loans = activeLoans(d).filter(l => l.event_id !== ev.id)
  return { loans, amount: sum(loans.map(l => l.arrears + interestFor(l.principal, dueMonths(d, l, ev), d.settings[0].monthly_rate))) }
}
/** What one borrower owes at an event: principal of the loans waiting for payment, and their interest with earlier unpaid interest. */
export function borrowerDue(d: Data, ev: Ev, borrowerId: number) {
  const p = pendingInterest({ ...d, loan_terms: d.loan_terms.filter(l => l.borrower_id === borrowerId) }, ev)
  return { principal: round2(sum(p.loans.map(l => l.principal))), interest: round2(p.amount) }
}
/** Every running loan of one borrower with its interest at this event; a loan given at this event is not waiting for payment yet. */
export const borrowerLoans = (d: Data, ev: Ev, borrowerId: number) => activeLoans(d).filter(l => l.borrower_id === borrowerId).map(l => { const months = dueMonths(d, l, ev); return { start_date: l.start_date, principal: l.principal, arrears: l.arrears, months, waiting: l.event_id !== ev.id, interest: interestFor(l.principal, months, d.settings[0].monthly_rate) } })
/** Imported events carry their totals as typed cash entries; new ones are worked out from the source records. */
export function eventFlow(d: Data, ev: Ev) {
  const cash = d.cash_entries.filter(c => c.event_id === ev.id)
  const manualIn = sum(cash.map(c => c.receipt)), manualOut = sum(cash.map(c => c.payment))
  const paid = ev.legacy ? [] : d.loan_terms.filter(l => l.settled_event_id === ev.id)
  const tax = ev.legacy ? 0 : sum(d.tax_payments.filter(t => t.event_id === ev.id).map(t => t.amount))
  const late = ev.legacy ? 0 : sum(d.late_tax.filter(x => x.event_id === ev.id).map(x => x.amount))
  const donated = ev.legacy ? 0 : sum(d.donations.filter(x => x.event_id === ev.id).map(x => x.amount))
  const interest = sum(paid.map(l => l.interest_paid)), repaid = sum(paid.map(l => l.principal_repaid))
  const lent = ev.legacy ? 0 : sum(paid.map(l => l.topup)) + sum(d.loan_terms.filter(l => l.event_id === ev.id && !l.parent_id).map(given))
  const receipts = manualIn + tax + late + donated + interest + repaid, payments = manualOut + lent
  return { manualIn, manualOut, tax, late, donated, interest, repaid, lent, receipts, payments, net: receipts - payments }
}
export const cashInHand = (d: Data) => round2(d.settings[0].opening_cash + sum(d.events.filter(e => !e.legacy).map(e => eventFlow(d, e).net)))
export type LoanStatus = 'renewed' | 'closed' | 'part' | 'interest' | 'topup' | 'new' | 'pending'
/** Loan money of one event, person by person: owed at the start, returned, given (again), and owed at the end. */
export function loanBook(d: Data, ev: Ev) {
  const order = new Map(sortedEvents(d).map((e, i) => [e.id, i])), at = order.get(ev.id)!, nth = (id: number) => order.get(id) ?? -1
  // a term is owed from the event that opened it until the event that settled it
  const before = (l: Loan) => nth(l.event_id) < at && (!l.settled || nth(l.settled_event_id!) >= at)
  const after = (l: Loan) => nth(l.event_id) <= at && (!l.settled || nth(l.settled_event_id!) > at)
  const rows = inOrder(d.borrowers, d.settings[0].loan_order, b => b.id).map(b => {
    const own = d.loan_terms.filter(l => l.borrower_id === b.id), paid = own.filter(l => l.settled && l.settled_event_id === ev.id)
    const start = round2(sum(own.filter(before).map(l => l.principal))), end = round2(sum(own.filter(after).map(l => l.principal)))
    const interest = round2(sum(paid.map(l => l.interest_paid))), returned = round2(sum(paid.map(l => l.principal_repaid)))
    const lent = round2(sum(paid.map(l => l.topup)) + sum(own.filter(l => l.event_id === ev.id && !l.parent_id).map(given)))
    const status: LoanStatus = own.some(l => before(l) && after(l)) ? 'pending' : !start ? 'new' : returned >= start ? (lent ? 'renewed' : 'closed') : returned ? 'part' : lent ? 'topup' : 'interest'
    return { id: b.id, name: b.name, start, interest, returned, lent, end, status }
  }).filter(r => r.start || r.end || r.returned || r.lent)
  const all = (k: 'start' | 'interest' | 'returned' | 'lent' | 'end') => round2(sum(rows.map(r => r[k]))), start = all('start'), returned = all('returned'), lent = all('lent'), end = all('end'), interest = all('interest')
  // fixed: principals corrected after the event closed, where the cash that moved stayed as it was
  return { rows, start, interest, returned, lent, end, fixed: round2(end - (start - returned + lent)), net: round2(interest + returned - lent) }
}
export type Line = { name: string; note?: string | null; date: string; amount: number; bill?: string }
export type Group = { auto?: 'taxCollected' | 'lateTax' | 'donations' | 'interestPaid' | 'loanRepaid' | 'loanGiven'; name: string; total: number; lines: Line[] }
/** Every rupee of an event, grouped by where it came from or went. Group totals always add up to eventFlow. */
export function eventBook(d: Data, ev: Ev) {
  const f = eventFlow(d, ev), who = (l: Loan) => d.borrowers.find(b => b.id === l.borrower_id)?.name ?? ''
  const group = (name: string, lines: Line[], auto?: Group['auto']): Group => { const r = lines.filter(l => l.amount).sort((a, b) => a.date.localeCompare(b.date)); return { auto, name, lines: r, total: round2(sum(r.map(l => l.amount))) } }
  const typed = (side: 'receipt' | 'payment') => { const rows = d.cash_entries.filter(c => c.event_id === ev.id && c[side]); return [...new Set(rows.map(c => c.category))].map(k => group(k, rows.filter(c => c.category === k).map(c => ({ name: c.remarks ?? '', date: c.entry_date, amount: c[side], ...(c.attachment_path ? { bill: c.attachment_path } : {}) })))) }
  const tidy = (gs: Group[]) => gs.filter(g => g.lines.length).sort((a, b) => b.total - a.total)
  const auto = !ev.legacy, paid = auto ? d.loan_terms.filter(l => l.settled_event_id === ev.id) : [], on = (l: Loan) => l.paid_on ?? ev.event_date
  const income = tidy([...(auto ? [
    group('#tax', d.tax_payments.filter(x => x.event_id === ev.id).map(x => { const m = d.members.find(m => m.id === x.member_id); return { name: m?.name ?? '', note: m?.code, date: x.paid_on, amount: x.amount } }), 'taxCollected'),
    group('#late', d.late_tax.filter(x => x.event_id === ev.id).map(x => { const m = d.members.find(m => m.id === x.member_id); return { name: m?.name ?? '', note: [m?.code, d.events.find(e => e.id === x.tax_event_id)?.title].filter(Boolean).join(' · '), date: x.paid_on, amount: x.amount } }), 'lateTax'),
    group('#donations', d.donations.filter(x => x.event_id === ev.id).map(x => ({ name: x.donor, note: x.remarks, date: x.donated_on, amount: x.amount })), 'donations'),
    group('#interest', paid.map(l => ({ name: who(l), date: on(l), amount: l.interest_paid })), 'interestPaid'),
    group('#repaid', paid.map(l => ({ name: who(l), date: on(l), amount: l.principal_repaid })), 'loanRepaid')] : []), ...typed('receipt')])
  const expense = tidy([...(auto ? [group('#lent', [...d.loan_terms.filter(l => l.event_id === ev.id && !l.parent_id).map(l => ({ name: who(l), date: l.start_date, amount: given(l) })), ...paid.map(l => ({ name: who(l), date: on(l), amount: l.topup }))], 'loanGiven')] : []), ...typed('payment')])
  const list = sortedEvents(d), before = list.slice(0, list.findIndex(e => e.id === ev.id)).filter(e => !e.legacy)
  const opening = auto ? round2(d.settings[0].opening_cash + sum(before.map(e => eventFlow(d, e).net))) : undefined
  return { income, expense, receipts: round2(f.receipts), payments: round2(f.payments), net: round2(f.net), opening, closing: opening == null ? undefined : round2(opening + f.net) }
}
/** The book in two parts: income and expense without loan money, then loans repaid and given. Both together end at the same closing cash. */
export function bookParts(b: ReturnType<typeof eventBook>) {
  const repaid = b.income.find(g => g.auto === 'loanRepaid'), lent = b.expense.find(g => g.auto === 'loanGiven')
  const receipts = round2(b.receipts - (repaid?.total ?? 0)), payments = round2(b.payments - (lent?.total ?? 0)), net = round2(receipts - payments)
  return { income: b.income.filter(g => g !== repaid), expense: b.expense.filter(g => g !== lent), receipts, payments, net, left: round2((b.opening ?? 0) + net), repaid, lent, loans: !!(repaid || lent) }
}
export type SpendLine = { event_id: number; date: string; auto?: Group['auto']; kind: string; name: string; note?: string | null; by?: string | null; mobile?: string | null; receipt: number; payment: number }
export type SpendGroup = { key: string; auto?: Group['auto']; kind: string; lines: SpendLine[]; receipts: number; payments: number }
export type Spender = { key: string; name: string; mobile: string | null; count: number; groups: SpendGroup[]; receipts: number; payments: number }
/** Every rupee taken or given at these events, person by person and by what it was for; the totals are those of eventFlow. One phone number is one login, whatever name was typed with it; entries without a name or number come last. */
export function spendBook(d: Data, evs: Ev[]) {
  const at = new Set(evs.map(e => e.id)), live = new Map(evs.filter(e => !e.legacy).map(e => [e.id, e])), lines: SpendLine[] = [], all = new Map<string, SpendLine[]>()
  const member = (id: number) => d.members.find(m => m.id === id), borrower = (l: Loan) => d.borrowers.find(b => b.id === l.borrower_id)?.name ?? ''
  const put = (auto: Group['auto'], receipt: number, payment: number, x: Omit<SpendLine, 'auto' | 'kind' | 'receipt' | 'payment'>) => { if (receipt || payment) lines.push({ ...x, auto, kind: '', receipt, payment }) }
  const taken = (x: { collected_by?: string | null; collected_mobile?: string | null }) => ({ by: x.collected_by, mobile: x.collected_mobile })
  for (const x of d.tax_payments) if (live.has(x.event_id)) put('taxCollected', x.amount, 0, { event_id: x.event_id, date: x.paid_on, name: member(x.member_id)?.name ?? '', note: member(x.member_id)?.code, ...taken(x) })
  for (const x of d.late_tax) if (live.has(x.event_id)) put('lateTax', x.amount, 0, { event_id: x.event_id, date: x.paid_on, name: member(x.member_id)?.name ?? '', note: d.events.find(e => e.id === x.tax_event_id)?.title, ...taken(x) })
  for (const x of d.donations) if (live.has(x.event_id)) put('donations', x.amount, 0, { event_id: x.event_id, date: x.donated_on, name: x.donor, note: x.remarks, ...taken(x) })
  for (const l of d.loan_terms) {
    const ev = l.settled_event_id != null && live.get(l.settled_event_id)
    if (ev) { const x = { event_id: ev.id, date: l.paid_on ?? ev.event_date, name: borrower(l), by: l.paid_by, mobile: l.paid_mobile }; put('interestPaid', l.interest_paid, 0, x); put('loanRepaid', l.principal_repaid, 0, x); put('loanGiven', 0, l.topup, x) }
    if (!l.parent_id && live.has(l.event_id)) put('loanGiven', 0, given(l), { event_id: l.event_id, date: l.start_date, name: borrower(l), by: l.given_by, mobile: l.given_mobile })
  }
  for (const c of d.cash_entries) if (at.has(c.event_id)) lines.push({ event_id: c.event_id, date: c.entry_date, kind: c.category, name: c.remarks ?? '', by: c.spent_by, mobile: c.spent_mobile, receipt: c.receipt, payment: c.payment })
  for (const l of lines.sort((a, b) => a.date.localeCompare(b.date))) { const key = cleanMobile(l.mobile ?? '') ?? (l.by?.trim().toLowerCase() || ''); all.set(key, [...(all.get(key) ?? []), l]) }
  const totals = (r: { receipt: number; payment: number }[]) => ({ receipts: round2(sum(r.map(l => l.receipt))), payments: round2(sum(r.map(l => l.payment))) })
  const order: SpendLine['auto'][] = ['taxCollected', 'lateTax', 'donations', 'interestPaid', 'loanRepaid', 'loanGiven']
  const people = [...all].map(([key, own]): Spender => {
    const mobile = cleanMobile(key), typed = [...own].reverse().find(l => l.by)?.by ?? ''
    const known = mobile && (d.app_users.find(u => u.mobile === mobile)?.name || d.members.find(m => cleanMobile(m.mobile ?? '') === mobile)?.name)
    const nth = (l: SpendLine) => l.auto ? order.indexOf(l.auto) : l.receipt ? 6 : 7, id = (l: SpendLine) => `${nth(l)}${l.kind}`
    const groups = [...new Set(own.map(id))].sort().map((k): SpendGroup => { const r = own.filter(l => id(l) === k); return { key: k, auto: r[0].auto, kind: r[0].kind, lines: r, ...totals(r) } })
    return { key, name: known || typed, mobile, count: own.length, groups, ...totals(own) }
  }).sort((a, b) => +!a.key - +!b.key || b.receipts + b.payments - a.receipts - a.payments || a.name.localeCompare(b.name))
  return { people, ...totals(lines) }
}
/** The fund's opening cash that makes this event start with the money really in hand. Every event moves by the same difference. */
export const openingCashFor = (d: Data, ev: Ev, actual: number) => round2(d.settings[0].opening_cash + actual - (eventBook(d, ev).opening ?? actual))
/** What each member paid for an event, including tax collected after it closed. */
export function taxRows(d: Data, ev: Ev) {
  const paid = new Map(d.tax_payments.filter(t => t.event_id === ev.id).map(t => [t.member_id, t]))
  const lateFor = (id: number) => d.late_tax.filter(x => x.tax_event_id === ev.id && x.member_id === id)
  const rows = d.members.filter(m => paid.has(m.id) || lateFor(m.id).length || (m.active && !ev.closed) || (m.active && m.kind === 'member')).map(member => {
    const pay = paid.get(member.id), late = lateFor(member.id), amount = round2((pay?.amount ?? 0) + sum(late.map(x => x.amount)))
    const status: 'paid' | 'part' | 'pending' = member.kind === 'other' ? (pay ? 'paid' : 'pending') : !pay && !late.length ? 'pending' : amount < ev.tax_amount ? 'part' : 'paid'
    return { member, pay, late, amount, status, due: member.kind === 'other' ? 0 : round2(Math.max(0, ev.tax_amount - amount)) }
  }).sort((a, b) => a.member.kind.localeCompare(b.member.kind) || a.member.code.localeCompare(b.member.code))
  return inOrder(rows, d.settings[0].tax_order, r => r.member.id)
}
/** Tax still owed for every event, newest first; events with nothing owed are left out. */
export const pendingTaxByEvent = (d: Data) => sortedEvents(d).reverse().map(ev => { const rows = taxRows(d, ev).filter(r => r.due > 0); return { ev, rows, total: round2(sum(rows.map(r => r.due))) } }).filter(g => g.rows.length)
export type OldDue = { ev: Ev; due: number }
/** Tax each member still owes for closed events before this one, oldest first. */
export function oldTaxDue(d: Data, ev: Ev) {
  const list = sortedEvents(d), owed = new Map<number, OldDue[]>()
  for (const old of list.slice(0, list.findIndex(e => e.id === ev.id)).filter(e => e.closed))
    for (const r of taxRows(d, old)) if (r.due > 0) owed.set(r.member.id, [...(owed.get(r.member.id) ?? []), { ev: old, due: r.due }])
  return owed
}
/** Tax money that came in during an event: its own tax plus old tax collected then. Old tax collected later belongs to the later event. */
export function taxReceived(d: Data, ev: Ev) {
  const own = sum(d.tax_payments.filter(x => x.event_id === ev.id).map(x => x.amount)), late = sum(d.late_tax.filter(x => x.event_id === ev.id).map(x => x.amount))
  return { own: round2(own), late: round2(late), total: round2(own + late) }
}
export function waLink(mobile: string | null, text: string) {
  const n = (mobile ?? '').replace(/\D/g, '')
  return `https://wa.me/${n.length === 10 ? '91' + n : n}?text=${encodeURIComponent(text)}`
}
/** Ten digits, accepting spaces and a leading 0 or +91. */
export function cleanMobile(v: string) {
  const n = v.replace(/\D/g, '').replace(/^(?:0|91)(?=\d{10}$)/, '')
  return /^[6-9]\d{9}$/.test(n) ? n : null
}
