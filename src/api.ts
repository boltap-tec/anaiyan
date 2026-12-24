import { createClient } from '@supabase/supabase-js'
import type { Table } from './types'
export type AuthEvent = { email: string | null; recovery?: boolean }
export interface Api {
  onAuth(cb: (a: AuthEvent) => void): () => void
  signIn(email: string, password: string): Promise<void>
  signUp(email: string, password: string): Promise<boolean>
  signOut(): Promise<void>
  sendReset(email: string): Promise<void>
  setPassword(password: string): Promise<void>
  list(table: Table): Promise<any[]>
  insert(table: Table, row: object): Promise<any>
  update(table: Table, match: Record<string, any>, row: object): Promise<void>
  remove(table: Table, match: Record<string, any>): Promise<void>
  rpc(fn: string, args: object): Promise<any>
  upload(blob: Blob): Promise<string>
  fileUrl(path: string): Promise<string>
  subscribe(cb: () => void): () => void
}
function supabaseApi(): Api {
  const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY)
  const ok = (r: { data: any; error: any }) => { if (r.error) throw r.error; return r.data }
  const key: Partial<Record<Table, string>> = { categories: 'name', app_users: 'email' }
  return {
    onAuth(cb) {
      const { data } = sb.auth.onAuthStateChange((e, s) => cb({ email: s?.user.email ?? null, recovery: e === 'PASSWORD_RECOVERY' }))
      return () => data.subscription.unsubscribe()
    },
    async signIn(email, password) { ok(await sb.auth.signInWithPassword({ email, password })) },
    async signUp(email, password) { return !!(ok(await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } })) as any).session },
    async signOut() { const { error } = await sb.auth.signOut({ scope: 'local' }); if (error) throw error },
    async sendReset(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin })) },
    async setPassword(password) { ok(await sb.auth.updateUser({ password })) },
    async list(table) {
      const all: any[] = []
      for (let from = 0; ; from += 1000) {   // the API returns at most 1000 rows per request
        const page = ok(await sb.from(table).select('*').order(key[table] ?? 'id').range(from, from + 999)) as any[]
        all.push(...page); if (page.length < 1000) return all
      }
    },
    async insert(table, row) { return ok(await sb.from(table).insert(row).select().single()) },
    async update(table, match, row) { if (!ok(await sb.from(table).update(row).match(match).select())!.length) throw new Error('Only an admin can do this') },
    async remove(table, match) { if (!ok(await sb.from(table).delete().match(match).select())!.length) throw new Error('Only an admin can do this') },
    async rpc(fn, args) { return ok(await sb.rpc(fn, args)) },
    async upload(blob) { const path = `${crypto.randomUUID()}.jpg`; ok(await sb.storage.from('files').upload(path, blob, { contentType: 'image/jpeg' })); return path },
    async fileUrl(path) { return ok(await sb.storage.from('files').createSignedUrl(path, 3600))!.signedUrl },
    subscribe(cb) {
      const ch = sb.channel('db').on('postgres_changes', { event: '*', schema: 'public' }, cb).subscribe(s => { if (s === 'SUBSCRIBED') cb() })
      return () => { sb.removeChannel(ch) }
    },
  }
}
// The demo engine is a dev-only branch, dropped from production builds.
export const api: Api = import.meta.env.MODE === 'demo' && import.meta.env.DEV ? (await import('./demo')).demoApi() : supabaseApi()
