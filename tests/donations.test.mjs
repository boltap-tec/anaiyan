import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh, sql } from './engine.mjs'
test('donations: admins write, members read, closed events locked', async () => {
  const { as, q, db } = await fresh(), add = `insert into donations(event_id,donor,amount) values (1,'Donor',501)`
  await as('9000000001'); await q(add)
  await assert.rejects(q(`insert into donations(event_id,donor,amount) values (1,'X',0)`), /check constraint/)
  await as('9000000002'); assert.equal((await q('select * from donations')).length, 1)
  await assert.rejects(q(add), /row-level security/)
  assert.equal((await q('delete from donations returning 1')).length, 0)
  await as('9000000009'); assert.equal((await q('select * from donations')).length, 0)
  await db.exec('reset role; create publication supabase_realtime')
  await db.exec(sql('donations.sql')); await db.exec(sql('donations.sql'))              // safe to repeat, keeps the data
  assert.equal((await q('select * from pg_publication_tables')).length, 1)
  await as('9000000001'); assert.equal((await q('select * from donations')).length, 1)
  await q('update events set closed=true')
  await assert.rejects(q(add), /closed/); await assert.rejects(q('delete from donations'), /closed/)
})
test('stand-in members move to donations of the same event', async () => {
  const { q, db } = await fresh()
  await db.exec(`insert into members(code,name,kind) values ('Other','Guests','other'),('Other1','Other','other');
    insert into tax_payments(event_id,member_id,amount,paid_on) select 1, id, case code when 'Other' then 4775 when 'Other1' then 500 else 300 end, '2026-01-02' from members;
    update events set closed=true`)
  for (let i = 0; i < 2; i++) await db.exec(sql('move_others.sql'))   // safe to repeat
  assert.deepEqual((await q('select event_id, donor, amount::int, donated_on::text from donations order by id')), [{ event_id: 1, donor: 'Guests', amount: 4775, donated_on: '2026-01-02' }, { event_id: 1, donor: 'Other', amount: 500, donated_on: '2026-01-02' }])
  assert.equal((await q('select * from tax_payments')).length, 2); assert.equal((await q('select * from members')).length, 2)
  await assert.rejects(q('delete from donations'), /closed/); await assert.rejects(q('delete from tax_payments'), /closed/)   // locks are back on
})
