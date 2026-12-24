import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, sql } from './engine.mjs'
test('old tax: only admins, only what is owed, only into the open event', async () => {
  const { as, q, db } = await fresh(), add = (amount, owed = 1, into = 2) => q('insert into late_tax(tax_event_id,member_id,event_id,amount) values ($1,1,$2,$3)', [owed, into, amount])
  await as('9000000001')
  await q(`insert into tax_payments(event_id,member_id,amount) values (1,1,200)`); await q('update events set closed=true')
  await q(`insert into events(title,event_date) values ('E2','2026-05-01')`)
  await assert.rejects(add(301), /more than the pending/); await add(100); await assert.rejects(add(201), /more than the pending/); await add(200)
  await assert.rejects(add(1), /more than the pending/); await assert.rejects(add(1, 2, 1), /open event itself/)
  await assert.rejects(q('update late_tax set amount=1'), /permission denied/)
  await as('9000000002'); assert.equal((await q('select * from late_tax')).length, 2); assert.equal((await q('delete from late_tax returning 1')).length, 0)
  await assert.rejects(q('insert into late_tax(tax_event_id,member_id,event_id,amount) values (1,2,2,500)'), /row-level security/)
  await db.exec('reset role'); await db.exec(sql('late_tax.sql'))   // safe to repeat, keeps the data
  await as('9000000001'); assert.equal((await q('delete from late_tax where amount=200 returning 1')).length, 1)
  await q('update events set closed=true'); await assert.rejects(q('delete from late_tax'), /closed/); await assert.rejects(add(100), /closed/)
})
