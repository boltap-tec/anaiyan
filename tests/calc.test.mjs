import test from 'node:test'
import assert from 'node:assert/strict'
import * as c from '../src/calc.ts'
const loan = o => ({ id: 1, borrower_id: 1, event_id: 1, parent_id: null, start_date: '2026-05-10', principal: 30000, arrears: 0, settled: false, settled_event_id: null, interest_paid: 0, principal_repaid: 0, topup: 0, ...o })
const base = () => ({
  settings: [{ monthly_rate: 1.5, opening_cash: 5000 }], members: [{ id: 1, code: 'A01', kind: 'member', active: true }, { id: 2, code: 'A02', kind: 'member', active: true }, { id: 3, code: 'Other', kind: 'other', active: true }],
  events: [{ id: 1, event_date: '2026-05-10', closed: true, legacy: true, interest_months: 3 }, { id: 2, event_date: '2026-12-27', closed: false, legacy: false, interest_months: 7, tax_amount: 500 }],
  tax_payments: [{ event_id: 2, member_id: 1, amount: 500 }, { event_id: 2, member_id: 2, amount: 200 }, { event_id: 1, member_id: 1, amount: 999 }],
  cash_entries: [{ event_id: 1, receipt: 100000, payment: 0 }, { event_id: 2, receipt: 0, payment: 1000 }], loan_terms: [], late_tax: [], donations: [], borrowers: [], categories: [], app_users: [] })
test('months', () => { assert.equal(c.monthsBetween('2026-01-25', '2026-05-10'), 3); assert.equal(c.monthsBetween('2024-12-29', '2025-05-11'), 4); assert.equal(c.monthsBetween('2026-05-10', '2026-05-01'), 0) })
test('due months and pending interest', () => {
  const d = base(); d.loan_terms = [loan({ arrears: 50 }), loan({ id: 2, event_id: 2 })]
  const p = c.pendingInterest(d, d.events[1]); assert.equal(p.loans.length, 1); assert.equal(p.amount, 3150 + 50)
})
test('one borrower: principal and interest for the loan message', () => {
  const d = base(); d.loan_terms = [loan({ arrears: 50 }), loan({ id: 2, principal: 10000 }), loan({ id: 3, borrower_id: 2 }), loan({ id: 4, event_id: 2 }), loan({ id: 5, settled: true })]
  assert.deepEqual(c.borrowerLoans(d, d.events[1], 1).map(l => [l.principal, l.months, l.interest, l.arrears, l.waiting]), [[30000, 7, 3150, 50, true], [10000, 7, 1050, 0, true], [30000, 0, 0, 0, false]])
  assert.deepEqual(c.borrowerDue(d, d.events[1], 1), { principal: 40000, interest: 3150 + 1050 + 50 }); assert.deepEqual(c.borrowerDue(d, d.events[1], 9), { principal: 0, interest: 0 })
})
test('cash flow: legacy excluded, carried loans not counted as new cash', () => {
  const d = base(); d.loan_terms = [loan({ settled: true, settled_event_id: 2, interest_paid: 3150, principal_repaid: 10000, topup: 2000 }), loan({ id: 2, event_id: 2, parent_id: 1, principal: 22000 }), loan({ id: 3, event_id: 2, principal: 4000 })]
  assert.equal(c.cashInHand(d), 5000 + 700 + 3150 + 10000 - 2000 - 4000 - 1000); assert.equal(c.outstanding(d), 26000)
})
test('tax status', () => { const d = base(); assert.deepEqual(c.taxRows(d, d.events[1]).map(r => [r.status, r.due]), [['paid', 0], ['part', 300], ['pending', 0]]) })
test('pending tax event by event', () => {
  const d = base(); d.events[0].tax_amount = 1000
  assert.deepEqual(c.pendingTaxByEvent(d).map(g => [g.ev.id, g.rows.map(r => [r.member.id, r.due]), g.total]), [[2, [[2, 300]], 300], [1, [[1, 1], [2, 1000]], 1001]])
  d.tax_payments.find(x => x.event_id === 2 && x.member_id === 2).amount = 500; assert.deepEqual(c.pendingTaxByEvent(d).map(g => g.ev.id), [1])
})
test('old tax collected later: clears the old due, cash counts in the event that received it', () => {
  const d = base(); d.events[0].tax_amount = 1000; const cash = c.cashInHand(d), old = c.eventBook(d, d.events[0]).receipts
  d.late_tax = [{ id: 1, tax_event_id: 1, member_id: 2, event_id: 2, amount: 400, paid_on: '2026-12-27' }]
  assert.deepEqual(d.events.map(e => c.taxReceived(d, e)), [{ own: 999, late: 0, total: 999 }, { own: 700, late: 400, total: 1100 }])
  const row = () => c.taxRows(d, d.events[0]).find(r => r.member.id === 2)
  assert.deepEqual([row().status, row().due], ['part', 600]); assert.equal(c.cashInHand(d), cash + 400); assert.equal(c.eventBook(d, d.events[0]).receipts, old)
  d.tax_payments.forEach(x => { x.paid_on = '2026-12-27' }); d.cash_entries.forEach(x => { x.entry_date = '2026-12-27' })
  const b = c.eventBook(d, d.events[1]); assert.equal(b.income.find(g => g.auto === 'lateTax').total, 400); assert.equal(b.income.reduce((a, g) => a + g.total, 0), b.receipts)
  d.late_tax.push({ id: 2, tax_event_id: 1, member_id: 2, event_id: 2, amount: 600, paid_on: '2026-12-28' }); assert.deepEqual([row().status, row().due], ['paid', 0])
})
test('old tax due per member: closed earlier events only, oldest first', () => {
  const d = base(); d.events[0].tax_amount = 1000; d.events.unshift({ id: 9, event_date: '2025-12-28', closed: true, legacy: true, tax_amount: 300 })
  const open = d.events.find(e => e.id === 2), due = () => [...c.oldTaxDue(d, open)].map(([id, o]) => [id, o.map(x => [x.ev.id, x.due])])
  assert.deepEqual(due(), [[1, [[9, 300], [1, 1]]], [2, [[9, 300], [1, 1000]]]])
  d.late_tax = [{ id: 1, tax_event_id: 9, member_id: 2, event_id: 2, amount: 300, paid_on: '2026-12-27' }]
  assert.deepEqual(due()[1], [2, [[1, 1000]]]); assert.equal(c.oldTaxDue(d, d.events[0]).size, 0)
})
test('whatsapp number', () => assert.match(c.waLink('90000 00001', 'a b'), /wa\.me\/919000000001\?text=a%20b/))
test('mobile clean-up', () => { for (const v of ['9000000001', '+91 90000 00001', '09000000001']) assert.equal(c.cleanMobile(v), '9000000001'); assert.equal(c.cleanMobile('12345'), null); assert.equal(c.cleanMobile('9100000001'), '9100000001') })
test('event book: groups add up to the totals, cash carries over between events', () => {
  const d = base(); d.borrowers = [{ id: 1, name: 'B' }]
  d.events.push({ id: 3, event_date: '2027-05-10', closed: false, legacy: false, interest_months: 5, tax_amount: 500 }); d.events[1].closed = true
  d.cash_entries.push({ event_id: 2, category: 'Food', entry_date: '2026-12-27', receipt: 0, payment: 250.5, remarks: 'Rice' }); d.cash_entries.forEach(x => { x.category ??= 'Misc'; x.entry_date ??= '2026-12-27' }); d.tax_payments.forEach(x => { x.paid_on = '2026-12-27' })
  d.donations = [{ event_id: 2, donor: 'X', amount: 1001, donated_on: '2026-12-26' }, { event_id: 3, donor: 'Y', amount: 50, donated_on: '2027-05-10' }]
  d.loan_terms = [loan({ settled: true, settled_event_id: 2, paid_on: '2026-12-27', interest_paid: 3150, principal_repaid: 10000, topup: 2000 }), loan({ id: 2, event_id: 2, parent_id: 1, principal: 22000 }), loan({ id: 3, event_id: 2, principal: 4000 })]
  const total = gs => gs.reduce((a, g) => a + g.total, 0)
  for (const e of d.events) { const b = c.eventBook(d, e); assert.equal(total(b.income), b.receipts); assert.equal(total(b.expense), b.payments) }
  const [old, a, b] = d.events.map(e => c.eventBook(d, e))
  assert.equal(old.opening, undefined); assert.equal(a.opening, 5000); assert.equal(a.receipts, 700 + 1001 + 3150 + 10000); assert.equal(a.payments, 1000 + 250.5 + 2000 + 4000)
  assert.equal(b.opening, a.closing); assert.equal(b.closing, c.cashInHand(d))
  const p = c.bookParts(a)   // loan money stands apart, and both parts end at the same cash
  assert.deepEqual([p.receipts, p.payments, p.repaid.total, p.lent.total], [700 + 1001 + 3150, 1250.5, 10000, 6000]); assert.equal(total(p.income), p.receipts); assert.equal(total(p.expense), p.payments)
  assert.equal(p.left + p.repaid.total - p.lent.total, a.closing); assert.equal(c.bookParts(b).loans, false); assert.equal(c.bookParts(b).left, b.closing)
})
test('cash at start corrected: that event opens with the typed cash and cash in hand moves by the difference', () => {
  const d = base(); d.tax_payments.forEach(x => { x.paid_on = '2026-12-27' }); d.cash_entries.forEach(x => { x.entry_date = '2026-12-27' })
  const ev = d.events.find(e => !e.closed), cash = c.cashInHand(d), was = c.eventBook(d, ev)
  d.settings[0].opening_cash = c.openingCashFor(d, ev, was.opening + 750.5)
  const now = c.eventBook(d, ev); assert.equal(now.opening, was.opening + 750.5); assert.equal(now.closing, was.closing + 750.5); assert.equal(now.net, was.net); assert.equal(c.cashInHand(d), cash + 750.5)
  const last = { ...ev, id: 9, event_date: '2027-06-01' }; d.events.push(last)   // a later event starts from what came before it
  d.settings[0].opening_cash = c.openingCashFor(d, last, 100); assert.equal(c.eventBook(d, last).opening, 100); assert.equal(c.cashInHand(d), 100)
})
test('principal corrected after its event closed: owed changes, cash does not', () => {
  const d = base(); d.loan_terms = [loan({ event_id: 2, principal: 30000 })]; const cash = c.cashInHand(d)
  Object.assign(d.loan_terms[0], { principal: 3000, lent: 30000 }); assert.equal(c.cashInHand(d), cash); assert.equal(c.outstanding(d), 3000)
})
test('loan summary: interest only, taken again (same, more, less), closed, given later the same day, pending', () => {
  const d = base(), ev = d.events[1]; d.borrowers = [1, 2, 3, 4, 5, 6, 7, 8].map(id => ({ id, name: 'B' + id }))
  const paid = (id, repaid, topup) => { d.loan_terms.push(loan({ id, borrower_id: id, settled: true, settled_event_id: 2, interest_paid: 3600, principal_repaid: repaid, topup })); const left = 30000 - repaid + topup; if (left) d.loan_terms.push(loan({ id: id + 100, borrower_id: id, event_id: 2, parent_id: id, principal: left })) }
  paid(1, 0, 0); paid(2, 30000, 30000); paid(3, 30000, 50000); paid(4, 30000, 20000); paid(5, 30000, 0); paid(6, 30000, 0)
  d.loan_terms.push(loan({ id: 206, borrower_id: 6, event_id: 2, principal: 40000 }), loan({ id: 7, borrower_id: 7 }), loan({ id: 8, borrower_id: 8, event_id: 2, principal: 10000 }))
  const b = c.loanBook(d, ev), f = c.eventFlow(d, ev)
  assert.deepEqual(b.rows.map(r => r.status), ['interest', 'renewed', 'renewed', 'renewed', 'closed', 'renewed', 'pending', 'new'])
  assert.deepEqual(b.rows.map(r => r.end), [30000, 30000, 50000, 20000, 0, 40000, 30000, 10000])
  assert.deepEqual([b.start, b.returned, b.lent, b.end, b.interest, b.fixed], [210000, 150000, 150000, 210000, 21600, 0])
  assert.equal(b.end, c.outstanding(d)); assert.equal(b.net, 21600); assert.deepEqual([b.interest, b.returned, b.lent], [f.interest, f.repaid, f.lent])   // the same money as the cash sheet
  ev.closed = true; d.events.push({ id: 3, event_date: '2027-05-01', closed: false, legacy: false, interest_months: 4 })
  Object.assign(d.loan_terms.find(l => l.id === 103), { settled: true, settled_event_id: 3, interest_paid: 3000, principal_repaid: 50000 })
  assert.deepEqual(c.loanBook(d, ev), b); assert.equal(c.loanBook(d, d.events[2]).start, 210000)   // later events leave it unchanged
})
test('arranged order: kept through renewals, new people come last, hidden ones keep their place', () => {
  const d = base(), ev = d.events[1]; d.settings[0].tax_order = [3, 2]; assert.deepEqual(c.taxRows(d, ev).map(r => r.member.id), [3, 2, 1])
  d.borrowers = [1, 2, 3].map(id => ({ id, name: 'B' + id })); d.loan_terms = [1, 2, 3].map(id => loan({ id, borrower_id: id })); d.settings[0].loan_order = [3, 1]
  assert.deepEqual(c.activeLoans(d).map(l => l.borrower_id), [3, 1, 2]); assert.deepEqual(c.loanBook(d, ev).rows.map(r => r.id), [3, 1, 2])
  Object.assign(d.loan_terms[2], { settled: true, settled_event_id: 2, principal_repaid: 0 }); d.loan_terms.push(loan({ id: 9, borrower_id: 3, event_id: 2, parent_id: 3 })); assert.deepEqual(c.activeLoans(d).map(l => l.id), [9, 1, 2])
  assert.deepEqual(c.moveTo([1, 2, 3, 4], 3, 0), [4, 1, 2, 3]); assert.deepEqual(c.moveTo([1, 2, 3, 4], 0, 2), [2, 3, 1, 4])
  assert.deepEqual(c.mergeOrder([5, 1, 7, 2], [1, 2, 8], [8, 2, 1]), [5, 8, 7, 2, 1]); assert.deepEqual(c.mergeOrder([], [1, 2], [2, 1]), [2, 1])
})
test('by login: one number is one person, unnamed last, and tax, donations, interest and loans add up to the event', () => {
  const d = base(), ev = d.events[1], e = (id, spent_by, spent_mobile, payment, receipt = 0, event_id = 2) => ({ id, event_id, entry_date: '2026-12-27', category: 'Food', receipt, payment, spent_by, spent_mobile }), one = { collected_by: 'One', collected_mobile: '9000000001' }
  d.members[0].name = 'One'; d.members[0].mobile = '+91 90000 00001'; d.borrowers = [{ id: 1, name: 'B1' }]
  d.cash_entries = [e(1, null, null, 999), e(2, 'One', '9000000001', 100.1), e(3, 'Helper', '9000000001', 200.2), e(4, 'Two', null, 50), e(5, ' two', null, 0, 30), e(6, 'One', '9000000001', 7, 0, 1)]
  d.tax_payments.forEach(x => { x.paid_on = '2026-12-27' })
  let b = c.spendBook(d, [ev])
  const cash = p => p.groups.filter(g => !g.auto).map(g => [g.kind, g.lines.length, g.receipts, g.payments]), who = k => b.people.find(p => p.key === k)
  assert.deepEqual(cash(who('9000000001')), [['Food', 2, 0, 300.3]]); assert.deepEqual(cash(who('two')), [['Food', 1, 30, 0], ['Food', 1, 0, 50]]); assert.equal(b.people.at(-1).key, '')
  Object.assign(d.tax_payments[0], one)
  d.late_tax = [{ id: 1, tax_event_id: 1, member_id: 2, event_id: 2, amount: 300, paid_on: '2026-12-27', ...one }]; d.donations = [{ id: 1, event_id: 2, donor: 'D', amount: 1001, donated_on: '2026-12-27', ...one }]
  d.loan_terms = [loan({ settled: true, settled_event_id: 2, interest_paid: 3150, principal_repaid: 30000, topup: 20000, paid_on: '2026-12-27', given_by: 'Two', given_mobile: '9000000002', paid_by: 'One', paid_mobile: '9000000001' }), loan({ id: 2, event_id: 2, parent_id: 1, principal: 20000 }), loan({ id: 3, event_id: 2, principal: 5000, given_by: 'Two', given_mobile: '9000000002' })]
  b = c.spendBook(d, [ev]); const f = c.eventFlow(d, ev), p = who('9000000001')
  assert.deepEqual(p.groups.filter(g => g.auto).map(g => [g.auto, g.receipts, g.payments]), [['taxCollected', 500, 0], ['lateTax', 300, 0], ['donations', 1001, 0], ['interestPaid', 3150, 0], ['loanRepaid', 30000, 0], ['loanGiven', 0, 20000]])
  assert.equal(p.name, 'One'); assert.deepEqual([who('9000000002').receipts, who('9000000002').payments], [0, 5000])   // the old loan was given at an earlier event
  assert.deepEqual([b.receipts, b.payments], [c.round2(f.receipts), c.round2(f.payments)]); const all = c.spendBook(d, d.events); assert.equal(all.payments, c.round2(f.payments + 7))
})
