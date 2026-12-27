import { createClient } from '@supabase/supabase-js'
import { withOffline } from './offline'
import type { Data, Table } from './types'
export type AuthEvent = { id: string | null }
export interface Api {
  onAuth(cb: (a: AuthEvent) => void): () => void
  signIn(mobile: string, password: string): Promise<void>
  signOut(): Promise<void>
  /** False when the session cannot be renewed just now. */
  signedIn?(): Promise<boolean>
  list(table: Table): Promise<any[]>
  /** Every table together; the offline copy is used when there is no internet. */
  all?(tables: Table[]): Promise<Data>
  insert(table: Table, row: object): Promise<any>
  update(table: Table, match: Record<string, any>, row: object): Promise<void>
  remove(table: Table, match: Record<string, any>): Promise<void>
  rpc(fn: string, args: object): Promise<any>
  upload(blob: Blob, folder?: string): Promise<string>
  /** Stores a file under a name chosen before; sending it twice is fine. */
  put(path: string, blob: Blob): Promise<void>
  removeFile(path: string): Promise<void>
  fileUrl(path: string): Promise<string>
  subscribe(cb: () => void): () => void
}
function supabaseApi(): Api {
  const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY)
  const ok = (r: { data: any; error: any }) => { if (r.error) throw r.error; return r.data }
  const key: Partial<Record<Table, string>> = { categories: 'name', app_users: 'user_id' }
  return {
    onAuth(cb) {
      const { data } = sb.auth.onAuthStateChange((_, s) => cb({ id: s?.user.id ?? null }))
      return () => data.subscription.unsubscribe()
    },
    async signIn(mobile, password) { ok(await sb.auth.signInWithPassword({ email: `${mobile}@mobile.invalid`, password })) },
    async signOut() { const { error } = await sb.auth.signOut({ scope: 'local' }); if (error) throw error },
    async signedIn() { return !!(await sb.auth.getSession()).data.session },
    async list(table) {
      const missing = (e: any) => (table === 'donations' || table === 'late_tax') && (e?.code === 'PGRST205' || e?.code === '42P01')   // its file in supabase/ not run yet
      const all: any[] = []
      for (let from = 0; ; from += 1000) {   // the API returns at most 1000 rows per request
        const r = await sb.from(table).select('*').order(key[table] ?? 'id').range(from, from + 999); if (missing(r.error)) return []
        const page = ok(r) as any[]
        all.push(...page); if (page.length < 1000) return all
      }
    },
    async insert(table, row) { return ok(await sb.from(table).insert(row).select().single()) },
    async update(table, match, row) { if (!ok(await sb.from(table).update(row).match(match).select())!.length) throw new Error('Only an admin can do this') },
    async remove(table, match) { if (!ok(await sb.from(table).delete().match(match).select())!.length) throw new Error('Only an admin can do this') },
    async rpc(fn, args) { return ok(await sb.rpc(fn, args)) },
    async upload(blob, folder = '') { const path = `${folder}${crypto.randomUUID()}.jpg`; ok(await sb.storage.from('files').upload(path, blob, { contentType: 'image/jpeg' })); return path },
    async put(path, blob) { const { error } = await sb.storage.from('files').upload(path, blob, { contentType: 'image/jpeg' }); if (error && !/already exists/i.test(error.message)) throw error },
    async removeFile(path) { ok(await sb.storage.from('files').remove([path])) },
    async fileUrl(path) { return ok(await sb.storage.from('files').createSignedUrl(path, 3600))!.signedUrl },
    subscribe(cb) {
      const ch = sb.channel('db').on('postgres_changes', { event: '*', schema: 'public' }, cb).subscribe(s => { if (s === 'SUBSCRIBED') cb() })
      return () => { sb.removeChannel(ch) }
    },
  }
}
// The demo engine is a dev-only branch, dropped from production builds.
export const api = withOffline(import.meta.env.MODE === 'demo' && import.meta.env.DEV ? (await import('./demo')).demoApi() : supabaseApi())
