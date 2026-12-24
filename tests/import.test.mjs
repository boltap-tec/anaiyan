import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { engine, sql } from './engine.mjs'

test('imported workbook totals', async t => {
  let seed; try { seed = readFileSync(new URL('../private/seed.sql', import.meta.url), 'utf8') } catch { return t.skip('no private seed') }
  const db = engine()
  await db.exec(sql('local_stub.sql') + sql('schema.sql') + sql('logins.sql') + sql('donations.sql')); await db.exec(`select set_login('9000000001','Admin','admin','secret1')`); await db.exec(seed); await db.exec(sql('guards.sql'))
  const one = async s => Object.values((await db.query(s)).rows[0])[0]
  assert.equal(await one('select sum(principal)::int from loan_terms where not settled'), 750000)
  assert.equal(await one('select count(*)::int from loan_terms where not settled'), 26)
  assert.equal(await one('select sum(amount)::int from tax_payments'), 132000)
  assert.equal(await one('select sum(amount)::int from donations'), 20175)
  assert.equal(await one("select sum(amount)::int from donations d join events e on e.id=d.event_id where title='May-26'"), 5275)
  assert.equal(await one("select count(*)::int from members where kind='other'"), 0)
  assert.equal(await one('select sum(receipt-payment)::int from cash_entries'), -50863)
  assert.equal(await one("select sum(interest_paid)::int from loan_terms t join events e on e.id=t.event_id where title='May-25'"), 95850)
})
