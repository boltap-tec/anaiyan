import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { fresh, sql } from './engine.mjs'
import { replay } from '../src/replay.ts'
const tables = ['members', 'borrowers', 'events', 'tax_payments', 'categories', 'cash_entries', 'loan_terms', 'settings', 'donations', 'late_tax']
const start = async () => {
  const x = await fresh(), { q, db } = x
  await db.exec(`update app_users set offline = true where mobile = '9000000001'; update events set closed = true;
    insert into events(title,event_date,interest_months) values ('E2','2026-05-01',4); insert into borrowers(name) values ('B2');
    alter table loan_terms disable trigger all; insert into loan_terms(borrower_id,event_id,start_date,principal) values (1,1,'2026-01-01',30000),(2,1,'2026-01-01',10000); alter table loan_terms enable trigger all`)
  const load = async () => { const d = {}; for (const t of tables) d[t] = (await q(`select coalesce(json_agg(t),'[]') j from (select * from ${t} order by 1) t`))[0].j; return d }
  let id = 9e14
  const op = (kind, name, row = {}, match = {}) => ({ key: randomUUID(), kind, name, row: kind === 'insert' && name !== 'categories' ? { id: ++id, ...row } : row, match: kind === 'rpc' ? { id: ++id } : match, at: 0 })
  const send = async o => (await q('select sync_op($1,$2,$3,$4,$5) v', [o.key, o.kind, o.name, o.match, o.row]))[0].v
  return { ...x, load, op, send }
}
// ids of loans are given by the server, and the database fills some dates itself
const plain = d => Object.fromEntries(tables.map(t => [t, d[t].map(r => { const { id, parent_id, ...x } = r; return JSON.stringify(Object.fromEntries(Object.entries(t === 'loan_terms' ? { ...x, child: !!parent_id } : r).sort()), (k, v) => typeof v === 'number' ? +v.toFixed(2) : v) }).sort()]))

test('the phone and the server reach the same accounts from the same changes', async () => {
  const { as, load, op, send } = await start(); await as('9000000001'); let d = await load()
  const both = async (o, says) => {
    if (says) { assert.throws(() => replay(d, o), says); await assert.rejects(send(o), says); return }
    d = replay(d, o); const r = await send(o)
    if (o.name === 'give_loan') d = { ...d, loan_terms: d.loan_terms.map(l => l.id === o.match.id ? { ...l, id: r.id } : l) }
  }
  const settle = (p_term, p_interest_paid, p_repaid, p_topup, p_months = 4) => op('rpc', 'settle_loan', { p_term, p_event: 2, p_months, p_interest_paid, p_repaid, p_topup, p_date: '2026-05-01', p_by: 'One', p_mobile: '9000000001' })
  await both(op('insert', 'tax_payments', { event_id: 2, member_id: 1, amount: 500, paid_on: '2026-05-01' }))
  await both(op('insert', 'tax_payments', { event_id: 2, member_id: 1, amount: 500, paid_on: '2026-05-01' }), /duplicate key/)
  await both(op('insert', 'tax_payments', { event_id: 1, member_id: 1, amount: 500, paid_on: '2026-05-01' }), /closed/)
  await both(op('insert', 'late_tax', { tax_event_id: 1, member_id: 2, event_id: 2, amount: 300, paid_on: '2026-05-01' }))
  await both(op('insert', 'late_tax', { tax_event_id: 1, member_id: 2, event_id: 2, amount: 300, paid_on: '2026-05-01' }), /more than the pending/)
  await both(op('insert', 'categories', { name: 'Flowers', kind: 'payment' }))
  const bill = op('insert', 'cash_entries', { event_id: 2, entry_date: '2026-05-01', category: 'Flowers', receipt: 0, payment: 250.5, remarks: null, attachment_path: null }); await both(bill)
  await both(op('update', 'cash_entries', { payment: 300, remarks: 'x', spent_by: 'One', spent_mobile: '9000000001' }, { id: bill.row.id })); await both(op('remove', 'categories', {}, { name: 'Flowers' }), /foreign key/)
  await both(op('insert', 'donations', { event_id: 2, donor: 'D', mobile: null, member_id: null, amount: 100, donated_on: '2026-05-01', remarks: null, collected_by: 'One', collected_mobile: '9000000001' }))
  await both(op('update', 'cash_entries', { payment: 1 }, { id: 5 }), /no longer exists/)
  await both(settle(1, 1800, 30000, 50000)); await both(settle(1, 1800, 0, 0), /already settled/)
  await both(op('rpc', 'undo_loan', { p_term: 1 })); await both(settle(1, 1801, 0, 0), /more than the interest due/); await both(settle(1, 1000, 30000, 0), /Collect all/); await both(settle(1, 1000, 10000, 0))
  await both(settle(2, 600, 10000, 0)); const give = op('rpc', 'give_loan', { p_event: 2, p_borrower: 2, p_amount: 25000, p_date: '2026-05-01', p_by: 'Two', p_mobile: null }); await both(give)
  const mine = d.loan_terms.find(l => l.principal === 25000).id
  await both(op('rpc', 'edit_loan', { p_term: mine, p_principal: 20000 })); await both(op('rpc', 'undo_loan', { p_term: mine })); await both(op('rpc', 'give_loan', { p_event: 2, p_borrower: 2, p_amount: 7000, p_date: '2026-05-02' }))
  await both(op('insert', 'borrowers', { name: 'B3', mobile: null })); await both(op('update', 'settings', { opening_cash: 77 }, { id: 1 })); await both(op('update', 'settings', { loan_order: [2, 1] }, { id: 1 })); await both(op('update', 'settings', { tax_order: [2, 1] }, { id: 1 })); await both(op('update', 'settings', { tax_order: [] }, { id: 1 }))
  await both(op('insert', 'events', { title: 'E3', event_date: '2026-06-01', tax_amount: 500, interest_months: 1, message: null }), /one_open_event/)
  await both(op('update', 'events', { closed: true }, { id: 2 })); await both(op('remove', 'cash_entries', {}, { id: bill.row.id }), /closed/)
  assert.deepEqual([d.loan_terms.find(l => l.id === 1).paid_by, d.loan_terms.find(l => l.id === 1).paid_mobile], ['One', '9000000001'])
  assert.deepEqual(plain(d), plain(await load()))
})
test('a change sent twice counts once, and only for the chosen login', async () => {
  const { as, q, db, op, send } = await start(); await as('9000000001')
  const give = op('rpc', 'give_loan', { p_event: 2, p_borrower: 1, p_amount: 5000, p_date: '2026-05-01' }), one = await send(give)
  assert.deepEqual(await send(give), one); assert.equal((await q('select * from loan_terms where principal=5000')).length, 1)
  const cash = op('insert', 'cash_entries', { event_id: 2, category: 'Food', payment: 90, receipt: 0 }); await send(cash); await send(cash)
  assert.equal((await q('select * from cash_entries')).length, 1)
  const bad = op('insert', 'cash_entries', { event_id: 1, category: 'Food', payment: 90, receipt: 0 }); await assert.rejects(send(bad), /closed/); await assert.rejects(send(bad), /closed/)   // a refused key may be tried again
  await assert.rejects(q('select * from sync_ops'), /permission denied/); await assert.rejects(send(op('insert', 'app_users', { role: 'admin' })), /Unknown table/); await assert.rejects(send(op('rpc', 'set_login')), /Unknown action/)
  await as('9000000002'); await assert.rejects(send(op('insert', 'borrowers', { name: 'Z' })), /not switched on/)
  await db.exec(`reset role; update app_users set offline = true where mobile = '9000000002'`); await as('9000000002')
  await assert.rejects(send(op('insert', 'borrowers', { name: 'Z' })), /row-level security/); await assert.rejects(send(give), /Unknown key/)   // view-only stays view-only
  await db.exec('reset role'); await db.exec(sql('offline.sql')); assert.equal((await q(`select count(*)::int n from app_users where offline`))[0].n, 2)
})
