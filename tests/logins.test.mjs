import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh } from './engine.mjs'

test('access by role', async () => {
  const { as, q, db } = await fresh()
  await as('9000000009')
  for (const t of ['members', 'loan_terms', 'app_users', 'cash_entries', 'settings']) assert.equal((await q(`select * from ${t}`)).length, 0, t)
  await assert.rejects(q('select give_loan(1,1,100,$1)', ['2026-01-01']), /Only an admin/)
  await as('9000000002')
  assert.equal((await q('select * from members')).length, 2)
  assert.equal((await q('select * from app_users')).length, 1)
  await assert.rejects(q(`insert into tax_payments(event_id,member_id,amount) values (1,1,500)`), /row-level security/)
  await assert.rejects(q('select give_loan(1,1,100,$1)', ['2026-01-01']), /Only an admin/)
  await assert.rejects(q(`update app_users set role='admin'`), /permission denied/)
  await assert.rejects(q(`select save_login('9000000002','x','admin','secret2')`), /Only an admin/)
  await assert.rejects(q(`select remove_login('9000000001')`), /Only an admin/)
  await assert.rejects(q(`select set_login('9000000002','x','admin','secret2')`), /permission denied/)
  await as('9000000001')
  assert.equal((await q(`select role from app_users where mobile='9000000002'`))[0].role, 'member')
  await assert.rejects(q(`insert into loan_terms(borrower_id,event_id,start_date,principal) values (1,1,'2026-01-01',5)`), /permission denied/)
  await db.exec('reset role; set role anon')
  await assert.rejects(q('select * from members'), /permission denied/)
})
test('mobile logins', async () => {
  const { as, q, db } = await fresh()
  const ok = async (m, p) => { await db.exec('reset role'); return (await q('select count(*)::int n from auth.users where email=$1 and encrypted_password = extensions.crypt($2, encrypted_password)', [m + '@mobile.invalid', p]))[0].n === 1 }
  assert.ok(await ok('9000000001', 'secret1')); assert.ok(await ok('9000000002', '9000000002')); assert.ok(!await ok('9000000001', '9000000001'))
  await as('9000000001')
  await assert.rejects(q(`select save_login('9000000003','C','admin',null)`), /own password/)
  await assert.rejects(q(`select save_login('9000000003','C','admin','9000000003')`), /cannot be the mobile/)
  await assert.rejects(q(`select save_login('12345','C','member',null)`), /10-digit/)
  await assert.rejects(q(`select save_login('9000000001','A','member',null)`), /own admin access/)
  await assert.rejects(q(`select remove_login('9000000001')`), /own admin access/)
  await q(`select save_login('9000000003','C','admin','secret3')`)                 // an admin creates an admin
  await as('9000000003'); await q(`update members set name='Edited' where id=1`)
  await q(`select save_login('9000000003','C','admin','')`); assert.ok(await ok('9000000003', 'secret3'))
  await as('9000000001'); await q(`select save_login('9000000003','C','member',null)`); assert.ok(await ok('9000000003', '9000000003'))
  await as('9000000001')
  await q(`insert into members(code,name,mobile) values ('A03','Three','9000000004')`); assert.ok(await ok('9000000004', '9000000004'))
  await as('9000000001'); await q(`update members set mobile='9000000005' where code='A03'`)
  assert.ok(!await ok('9000000004', '9000000004')); assert.ok(await ok('9000000005', '9000000005'))
  await as('9000000001'); await q(`update members set active=false where code='A03'`); assert.ok(!await ok('9000000005', '9000000005'))
  await as('9000000001'); await q(`update members set mobile='9000000001' where code='A01'`); await q(`update members set mobile=null where code='A01'`)
  assert.ok(await ok('9000000001', 'secret1'))                                        // a member edit never touches an admin login
  await as('9000000001'); await q(`select remove_login('9000000002')`); assert.ok(!await ok('9000000002', '9000000002'))
})
