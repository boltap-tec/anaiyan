import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, sql } from './engine.mjs'
const settle = (q, term, months, paid, repaid, topup) => q('select settle_loan($1,1,$2,$3,$4,$5,$6)', [term, months, paid, repaid, topup, '2026-04-01'])
const terms = q => q('select id, principal::float p, arrears::float a, settled s, interest::float i from loan_terms order by id')

test('loan lifecycle', async () => {
  const { as, q } = await fresh(); await as('9000000001')
  await q('select give_loan(1,1,30000,$1)', ['2026-01-01'])
  await assert.rejects(settle(q, 1, 3, 1351, 0, 0), /more than the interest due/)
  await assert.rejects(settle(q, 1, 3, 1000, 30000, 0), /Collect all the interest/)
  await assert.rejects(settle(q, 1, 3, 1350, 30001, 0), /more than the loan/)
  await settle(q, 1, 3, 1000, 10000, 5000)
  let r = await terms(q)
  assert.deepEqual(r[0], { id: 1, p: 30000, a: 0, s: true, i: 1350 })
  assert.deepEqual([r[1].p, r[1].a, r[1].s], [25000, 350, false])
  await assert.rejects(settle(q, 1, 3, 1350, 0, 0), /already settled/)
  await settle(q, r[1].id, 2, 1100, 25000, 0)           // 750 + 350 arrears
  assert.equal((await terms(q)).filter(x => !x.s).length, 0)
  await assert.rejects(q('select undo_loan(1)'), /later payment first/)
  await q('select undo_loan($1)', [r[1].id]); await q('select undo_loan(1)')
  r = await terms(q)
  assert.equal(r.length, 1); assert.equal(r[0].s, false)
  await q('select undo_loan(1)'); assert.equal((await terms(q)).length, 0)
})
test('closed event is locked, one open event', async () => {
  const { as, q } = await fresh(); await as('9000000001')
  await q('select give_loan(1,1,1000,$1)', ['2026-01-01'])
  await q(`insert into tax_payments(event_id,member_id,amount) values (1,1,500)`)
  await assert.rejects(q(`insert into tax_payments(event_id,member_id,amount) values (1,1,500)`), /duplicate key/)
  await assert.rejects(q(`insert into events(title,event_date) values ('E2','2026-05-01')`), /one_open_event/)
  await q('update events set closed=true')
  await assert.rejects(q(`delete from tax_payments`), /closed/)
  await assert.rejects(q(`insert into cash_entries(event_id,category,payment) values (1,'Food',5)`), /closed/)
  await assert.rejects(settle(q, 1, 3, 45, 0, 0), /closed/)
  await assert.rejects(q('select undo_loan(1)'), /closed/)
})
test('correct a principal: interest follows, closed accounts keep the cash given', async () => {
  const { as, q, db } = await fresh(); await as('9000000001')
  const edit = (id, p) => q('select edit_loan($1,$2)', [id, p]), row = async id => (await q('select principal::float p, lent::float l from loan_terms where id=$1', [id]))[0]
  await q('select give_loan(1,1,30000,$1)', ['2026-01-01'])
  await edit(1, 20000); assert.deepEqual(await row(1), { p: 20000, l: null })   // same event: the cash given is corrected too
  await assert.rejects(edit(1, 0), /more than zero/)
  await q('update events set closed=true'); await q(`insert into events(title,event_date,interest_months) values ('E2','2026-05-01',4)`)
  await edit(1, 25000); await edit(1, 10000); assert.deepEqual(await row(1), { p: 10000, l: 20000 })
  await q('select settle_loan(1,2,4,600,0,0,$1)', ['2026-05-01'])               // 10000 x 1.5% x 4, interest only
  const next = (await q('select id, principal::float p, arrears::float a from loan_terms where parent_id=1'))[0]
  assert.deepEqual([next.p, next.a], [10000, 0])
  await assert.rejects(edit(1, 5), /already settled/); await assert.rejects(edit(next.id, 5), /Undo the payment first/)
  await q('update events set closed=true'); await edit(next.id, 9000); assert.deepEqual(await row(next.id), { p: 9000, l: null })
  await as('9000000002'); await assert.rejects(edit(next.id, 5), /Only an admin/)
  await db.exec('reset role'); await db.exec(sql('edit_loan.sql')); assert.equal((await row(1)).l, 20000)   // safe to repeat
})
test('return everything and take a loan again, with unpaid interest carried forward', async () => {
  const { as, q } = await fresh(); await as('9000000001')
  await q('select give_loan(1,1,30000,$1)', ['2026-01-01'])
  await settle(q, 1, 8, 3600, 30000, 50000)
  let r = await terms(q); assert.deepEqual([r[1].p, r[1].a, r[1].s], [50000, 0, false])
  await q('select undo_loan(1)'); await settle(q, 1, 8, 3000, 30000, 20000)
  r = await terms(q); assert.equal(r.length, 2); assert.deepEqual([r[1].p, r[1].a], [20000, 600])
})
test('collector: kept with the loan, cleared when the payment is undone, refused for viewers', async () => {
  const { as, q } = await fresh(), pay = () => q(`select settle_loan(p_term => 1, p_event => 1, p_months => 0, p_interest_paid => 0, p_repaid => 0, p_topup => 0, p_date => '2026-01-02', p_by => 'One', p_mobile => '9000000001')`), give = () => q(`select give_loan(p_event => 1, p_borrower => 1, p_amount => 100, p_date => '2026-01-01', p_by => 'Two', p_mobile => null)`)
  await as('9000000002'); await assert.rejects(give(), /Only an admin/)
  await as('9000000001'); await give(); await pay(); const row = async () => (await q('select given_by, paid_by, paid_mobile from loan_terms where id = 1'))[0]
  assert.deepEqual(await row(), { given_by: 'Two', paid_by: 'One', paid_mobile: '9000000001' }); await q('select undo_loan(1)'); assert.deepEqual(await row(), { given_by: 'Two', paid_by: null, paid_mobile: null })
  await as('9000000002'); await assert.rejects(pay(), /Only an admin/)
})
