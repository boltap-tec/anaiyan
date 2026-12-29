// Local demo: the real schema and rules running on Postgres inside the browser. Nothing leaves this computer.
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import stub from '../supabase/local_stub.sql?raw'
import schema from '../supabase/schema.sql?raw'
import logins from '../supabase/logins.sql?raw'
import donations from '../supabase/donations.sql?raw'
import lateTax from '../supabase/late_tax.sql?raw'
import editLoan from '../supabase/edit_loan.sql?raw'
import photos from '../supabase/photos.sql?raw'
import offline from '../supabase/offline.sql?raw'
import listOrder from '../supabase/list_order.sql?raw'
import spender from '../supabase/spender.sql?raw'
import collector from '../supabase/collector.sql?raw'
import guards from '../supabase/guards.sql?raw'
import type { Api, AuthEvent } from './api'
export function demoApi(): Api {
  const ready = (async () => {
    const db = new PGlite({ extensions: { pgcrypto } })
    await db.exec(stub + schema + logins + donations + lateTax + editLoan + photos + offline + listOrder + spender + collector + `select public.set_login('9000000001', 'Demo admin', 'admin', 'demo123'), public.set_login('9000000002', 'Demo viewer', 'member', null);`)
    await db.exec(await (await fetch('/private/seed.sql')).text())
    await db.exec(guards)
    return db
  })()
  let auth: AuthEvent = { id: null }, onAuth = (_: AuthEvent) => {}, changed = () => {}
  const files = new Map<string, string>()
  const run = async (sql: string, args: any[] = []) => {
    const db = await ready
    return db.transaction(async tx => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: auth.id })])
      await tx.exec('set local role authenticated')
      return (await tx.query<any>(sql, args)).rows
    })
  }
  const write = async (sql: string, args: any[]) => { const r = await run(sql, args); setTimeout(() => changed(), 50); return r }
  const where = (m: object, n = 0) => Object.keys(m).map((k, i) => `"${k}" = $${i + 1 + n}`).join(' and ')
  const some = (r: any[]) => { if (!r.length) throw new Error('Only an admin can do this') }
  return {
    onAuth(cb) { onAuth = cb; cb(auth); return () => {} },
    async signIn(mobile, pw) {
      const u = (await (await ready).query<any>('select id from auth.users where email = $1 and encrypted_password = extensions.crypt($2, encrypted_password)', [mobile + '@mobile.invalid', pw])).rows[0]
      if (!u) throw new Error('Invalid login credentials')
      auth = { id: u.id }; onAuth(auth)
    },
    async signOut() { auth = { id: null }; onAuth(auth) },
    async list(t) { return (await run(`select coalesce(json_agg(t), '[]') j from (select * from public.${t} order by 1) t`))[0].j },
    async insert(t, row) { const k = Object.keys(row); return (await write(`insert into public.${t} (${k.join(',')}) values (${k.map((_, i) => `$${i + 1}`)}) returning *`, Object.values(row)))[0] },
    async update(t, m, row) { const k = Object.keys(row); some(await write(`update public.${t} set ${k.map((c, i) => `"${c}" = $${i + 1}`)} where ${where(m, k.length)} returning 1`, [...Object.values(row), ...Object.values(m)])) },
    async remove(t, m) { some(await write(`delete from public.${t} where ${where(m)} returning 1`, Object.values(m))) },
    async rpc(fn, a) { const k = Object.keys(a), r = await write(`select to_jsonb(public.${fn}(${k.map((n, i) => `${n} => $${i + 1}`)})) v`, Object.values(a)); return r[0]?.v },
    async upload(b, folder = '') { const p = folder + crypto.randomUUID(); files.set(p, URL.createObjectURL(b)); return p },
    async put(p, b) { files.set(p, URL.createObjectURL(b)) },
    async removeFile(p) { files.delete(p) },
    async fileUrl(p) { return files.get(p) ?? '' },
    subscribe(cb) { changed = cb; return () => {} },
  }
}
