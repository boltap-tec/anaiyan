import test from 'node:test'
import assert from 'node:assert/strict'
import * as c from '../src/calc.ts'
const loan = o => ({ id: 1, borrower_id: 1, event_id: 1, parent_id: null, start_date: '2026-05-10', principal: 30000, arrears: 0, settled: false, settled_event_id: null, interest_paid: 0, principal_repaid: 0, topup: 0, ...o })
const base = () => ({
  settings: [{ monthly_rate: 1.5, opening_cash: 5000 }], members: [{ id: 1, code: 'A01', kind: 'member', active: true }, { id: 2, code: 'A02', kind: 'member', active: true }, { id: 3, code: 'Other', kind: 'other', active: true }],
  events: [{ id: 1, event_date: '2026-05-10', closed: true, legacy: true, interest_months: 3 }, { id: 2, event_date: '2026-12-27', closed: false, legacy: false, interest_months: 7, tax_amount: 500 }],
  tax_payments: [{ event_id: 2, member_id: 1, amount: 500 }, { event_id: 2, member_id: 2, amount: 200 }, { event_id: 1, member_id: 1, amount: 999 }],
  cash_entries: [{ event_id: 1, receipt: 100000, payment: 0 }, { event_id: 2, receipt: 0, payment: 1000 }], loan_terms: [], borrowers: [], categories: [], app_users: [] })
test('months', () => { assert.equal(c.monthsBetween('2026-01-25', '2026-05-10'), 3); assert.equal(c.monthsBetween('2024-12-29', '2025-05-11'), 4); assert.equal(c.monthsBetween('2026-05-10', '2026-05-01'), 0) })
test('due months and pending interest', () => {
  const d = base(); d.loan_terms = [loan({ arrears: 50 }), loan({ id: 2, event_id: 2 })]
  const p = c.pendingInterest(d, d.events[1]); assert.equal(p.loans.length, 1); assert.equal(p.amount, 3150 + 50)
})
test('cash flow: legacy excluded, carried loans not counted as new cash', () => {
  const d = base(); d.loan_terms = [loan({ settled: true, settled_event_id: 2, interest_paid: 3150, principal_repaid: 10000, topup: 2000 }), loan({ id: 2, event_id: 2, parent_id: 1, principal: 22000 }), loan({ id: 3, event_id: 2, principal: 4000 })]
  assert.equal(c.cashInHand(d), 5000 + 700 + 3150 + 10000 - 2000 - 4000 - 1000); assert.equal(c.outstanding(d), 26000)
})
test('tax status', () => { const d = base(); assert.deepEqual(c.taxRows(d, d.events[1]).map(r => [r.status, r.due]), [['paid', 0], ['part', 300], ['pending', 0]]) })
test('whatsapp number', () => assert.match(c.waLink('90000 00001', 'a b'), /wa\.me\/919000000001\?text=a%20b/))
test('mobile clean-up', () => { for (const v of ['9000000001', '+91 90000 00001', '09000000001']) assert.equal(c.cleanMobile(v), '9000000001'); assert.equal(c.cleanMobile('12345'), null); assert.equal(c.cleanMobile('9100000001'), '9100000001') })
