// Local demo: the real schema and rules running on Postgres inside the browser. Nothing leaves this computer.
import { PGlite } from '@electric-sql/pglite'
import stub from '../supabase/local_stub.sql?raw'
import schema from '../supabase/schema.sql?raw'
import guards from '../supabase/guards.sql?raw'
import type { Api, AuthEvent } from './api'
export function demoApi(): Api {
  const ready = (async () => {
    const db = new PGlite()
    await db.exec(stub + schema)
    await db.exec(await (await fetch('/private/seed.sql')).text())
    await db.exec(`insert into public.app_users values ('viewer@demo.test','member');` + guards)
    return db
  })()
  let auth: AuthEvent = { email: null }, onAuth = (_: AuthEvent) => {}, changed = () => {}
  const files = new Map<string, string>()
  const run = async (sql: string, args: any[] = []) => {
    const db = await ready
    return db.transaction(async tx => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ email: auth.email })])
      await tx.exec('set local role authenticated')
      return (await tx.query<any>(sql, args)).rows
    })
  }
  const write = async (sql: string, args: any[]) => { const r = await run(sql, args); setTimeout(() => changed(), 50); return r }
  const where = (m: object, n = 0) => Object.keys(m).map((k, i) => `"${k}" = $${i + 1 + n}`).join(' and ')
  const some = (r: any[]) => { if (!r.length) throw new Error('Only an admin can do this') }
  return {
    onAuth(cb) { onAuth = cb; cb(auth); return () => {} },
    async signIn(email) { auth = { email }; onAuth(auth) },
    async signUp() { return false },
    async signOut() { auth = { email: null }; onAuth(auth) },
    async sendReset() {}, async setPassword() {},
    async list(t) { return (await run(`select coalesce(json_agg(t), '[]') j from (select * from public.${t} order by 1) t`))[0].j },
    async insert(t, row) { const k = Object.keys(row); return (await write(`insert into public.${t} (${k.join(',')}) values (${k.map((_, i) => `$${i + 1}`)}) returning *`, Object.values(row)))[0] },
    async update(t, m, row) { const k = Object.keys(row); some(await write(`update public.${t} set ${k.map((c, i) => `"${c}" = $${i + 1}`)} where ${where(m, k.length)} returning 1`, [...Object.values(row), ...Object.values(m)])) },
    async remove(t, m) { some(await write(`delete from public.${t} where ${where(m)} returning 1`, Object.values(m))) },
    async rpc(fn, a) { const k = Object.keys(a); return write(`select public.${fn}(${k.map((n, i) => `${n} => $${i + 1}`)})`, Object.values(a)) },
    async upload(b) { const p = crypto.randomUUID(); files.set(p, URL.createObjectURL(b)); return p },
    async fileUrl(p) { return files.get(p) ?? '' },
    subscribe(cb) { changed = cb; return () => {} },
  }
}
