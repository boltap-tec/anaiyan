import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
const sql = f => readFileSync(new URL(`../supabase/${f}`, import.meta.url), 'utf8')
const dbs = []
const engine = () => { const db = new PGlite(); dbs.push(db); return db }
after(() => Promise.all(dbs.map(db => db.close())))
async function fresh() {
  const db = engine()
  for (const f of ['local_stub.sql', 'schema.sql', 'guards.sql']) await db.exec(sql(f))
  await db.exec(`insert into app_users values ('admin@x.in','admin'),('view@x.in','member');
    insert into members(code,name) values ('A01','One'),('A02','Two');
    insert into borrowers(name) values ('B1');
    insert into categories values ('Food','payment',false);
    insert into events(title,event_date,interest_months) values ('E1','2026-01-01',3);`)
  const as = async email => { await db.exec('reset role'); await db.query(`select set_config('request.jwt.claims',$1,false)`, [JSON.stringify(email ? { email } : {})]); await db.exec('set role authenticated') }
  const q = async (s, p) => (await db.query(s, p)).rows
  return { db, as, q }
}
const settle = (q, term, months, paid, repaid, topup) => q('select settle_loan($1,1,$2,$3,$4,$5,$6)', [term, months, paid, repaid, topup, '2026-04-01'])
const terms = q => q('select id, principal::float p, arrears::float a, settled s, interest::float i from loan_terms order by id')

test('access by role', async () => {
  const { as, q, db } = await fresh()
  await as('stranger@x.in')
  for (const t of ['members', 'loan_terms', 'app_users', 'cash_entries', 'settings']) assert.equal((await q(`select * from ${t}`)).length, 0, t)
  await assert.rejects(q('select give_loan(1,1,100,$1)', ['2026-01-01']), /Only an admin/)
  await as('view@x.in')
  assert.equal((await q('select * from members')).length, 2)
  assert.equal((await q('select * from app_users')).length, 1)
  await assert.rejects(q(`insert into tax_payments(event_id,member_id,amount) values (1,1,500)`), /row-level security/)
  await assert.rejects(q('select give_loan(1,1,100,$1)', ['2026-01-01']), /Only an admin/)
  await q(`update app_users set role='admin'`)
  await as('admin@x.in')
  assert.equal((await q(`select role from app_users where email='view@x.in'`))[0].role, 'member')
  await assert.rejects(q(`insert into loan_terms(borrower_id,event_id,start_date,principal) values (1,1,'2026-01-01',5)`), /permission denied/)
  await assert.rejects(q(`delete from app_users where role='admin'`), /At least one admin/)
  await db.exec('reset role; set role anon')
  await assert.rejects(q('select * from members'), /permission denied/)
})
test('loan lifecycle', async () => {
  const { as, q } = await fresh(); await as('admin@x.in')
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
  const { as, q } = await fresh(); await as('admin@x.in')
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
test('imported workbook totals', async t => {
  let seed; try { seed = readFileSync(new URL('../private/seed.sql', import.meta.url), 'utf8') } catch { return t.skip('no private seed') }
  const db = engine()
  await db.exec(sql('local_stub.sql') + sql('schema.sql')); await db.exec(seed); await db.exec(sql('guards.sql'))
  const one = async s => Object.values((await db.query(s)).rows[0])[0]
  assert.equal(await one('select sum(principal)::int from loan_terms where not settled'), 750000)
  assert.equal(await one('select count(*)::int from loan_terms where not settled'), 26)
  assert.equal(await one('select sum(amount)::int from tax_payments'), 135675)
  assert.equal(await one('select sum(receipt-payment)::int from cash_entries'), -50863)
  assert.equal(await one("select sum(interest_paid)::int from loan_terms t join events e on e.id=t.event_id where title='May-25'"), 95850)
})
