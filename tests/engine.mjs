import { after } from 'node:test'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
export const sql = f => readFileSync(new URL(`../supabase/${f}`, import.meta.url), 'utf8')
const dbs = []
export const engine = () => { const db = new PGlite({ extensions: { pgcrypto } }); dbs.push(db); return db }
after(() => Promise.all(dbs.map(db => db.close())))
export async function fresh() {
  const db = engine()
  for (const f of ['local_stub.sql', 'schema.sql', 'logins.sql', 'donations.sql', 'late_tax.sql', 'edit_loan.sql', 'photos.sql', 'offline.sql', 'list_order.sql', 'spender.sql', 'collector.sql', 'guards.sql']) await db.exec(sql(f))
  await db.exec(`select set_login('9000000001','Admin','admin','secret1'), set_login('9000000002','Viewer','member',null);
    insert into members(code,name) values ('A01','One'),('A02','Two');
    insert into borrowers(name) values ('B1');
    insert into categories values ('Food','payment',false);
    insert into events(title,event_date,interest_months) values ('E1','2026-01-01',3);`)
  const as = async mobile => { await db.exec('reset role'); const sub = (await db.query('select user_id from app_users where mobile=$1', [mobile])).rows[0]?.user_id ?? '00000000-0000-0000-0000-00000000dead'; await db.query(`select set_config('request.jwt.claims',$1,false)`, [JSON.stringify({ sub })]); await db.exec('set role authenticated') }
  const q = async (s, p) => (await db.query(s, p)).rows
  return { db, as, q }
}
