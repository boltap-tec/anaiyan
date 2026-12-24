import type { Data, Ev, Loan } from './types.ts'
const sum = (n: number[]) => n.reduce((a, b) => a + b, 0)
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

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
export const activeLoans = (d: Data) => d.loan_terms.filter(l => !l.settled)
export const outstanding = (d: Data) => sum(activeLoans(d).map(l => l.principal))
export function pendingInterest(d: Data, ev: Ev) {
  const loans = activeLoans(d).filter(l => l.event_id !== ev.id)
  return { loans, amount: sum(loans.map(l => l.arrears + interestFor(l.principal, dueMonths(d, l, ev), d.settings[0].monthly_rate))) }
}
/** Imported events carry their totals as typed cash entries; new ones are worked out from the source records. */
export function eventFlow(d: Data, ev: Ev) {
  const cash = d.cash_entries.filter(c => c.event_id === ev.id)
  const manualIn = sum(cash.map(c => c.receipt)), manualOut = sum(cash.map(c => c.payment))
  const paid = ev.legacy ? [] : d.loan_terms.filter(l => l.settled_event_id === ev.id)
  const tax = ev.legacy ? 0 : sum(d.tax_payments.filter(t => t.event_id === ev.id).map(t => t.amount))
  const interest = sum(paid.map(l => l.interest_paid)), repaid = sum(paid.map(l => l.principal_repaid))
  const lent = ev.legacy ? 0 : sum(paid.map(l => l.topup)) + sum(d.loan_terms.filter(l => l.event_id === ev.id && !l.parent_id).map(l => l.principal))
  const receipts = manualIn + tax + interest + repaid, payments = manualOut + lent
  return { manualIn, manualOut, tax, interest, repaid, lent, receipts, payments, net: receipts - payments }
}
export const cashInHand = (d: Data) => round2(d.settings[0].opening_cash + sum(d.events.filter(e => !e.legacy).map(e => eventFlow(d, e).net)))
export function taxRows(d: Data, ev: Ev) {
  const paid = new Map(d.tax_payments.filter(t => t.event_id === ev.id).map(t => [t.member_id, t]))
  return d.members.filter(m => paid.has(m.id) || (m.active && !ev.closed) || (m.active && m.kind === 'member')).map(member => {
    const pay = paid.get(member.id), amount = pay?.amount ?? 0
    const status: 'paid' | 'part' | 'pending' = member.kind === 'other' ? (pay ? 'paid' : 'pending') : !pay ? 'pending' : amount < ev.tax_amount ? 'part' : 'paid'
    return { member, pay, amount, status, due: member.kind === 'other' ? 0 : Math.max(0, ev.tax_amount - amount) }
  }).sort((a, b) => a.member.kind.localeCompare(b.member.kind) || a.member.code.localeCompare(b.member.code))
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
