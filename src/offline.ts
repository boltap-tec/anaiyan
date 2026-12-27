import type { Api, AuthEvent } from './api'
import { replay, type Op } from './replay'
import type { Data } from './types'
export type SyncState = { on: boolean; up: boolean; pending: number; failed: Op[] }
/** What the screens need to know about saving on this phone. */
export interface Sync { state: SyncState; watch(cb: () => void): () => void; send(): Promise<void>; retry(key: string): Promise<void>; drop(key: string): Promise<void> }

// ---- a small box in the browser's own database: 'kv' (copy of the data), 'ops' (waiting, in order), 'failed', 'files' (photos not sent yet)
let box: Promise<IDBDatabase> | undefined
const open = () => box ??= new Promise((ok, no) => { const r = indexedDB.open('anaiyan', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('ops', { autoIncrement: true }); r.result.createObjectStore('failed'); r.result.createObjectStore('files') }; r.onsuccess = () => ok(r.result); r.onerror = () => { box = undefined; no(r.error) } })
async function tx<T>(stores: string[], mode: IDBTransactionMode, fn: (s: (n: string) => IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const db = await open()
  return new Promise((ok, no) => { const t = db.transaction(stores, mode), r = fn(n => t.objectStore(n)); t.oncomplete = () => ok(r ? r.result : undefined as T); t.onerror = t.onabort = () => no(t.error) })
}
type Row = { at: IDBValidKey; op: Op & { user: string } }
async function waiting(user: string): Promise<Row[]> {
  const db = await open()
  return new Promise((ok, no) => { const out: Row[] = [], r = db.transaction('ops').objectStore('ops').openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return ok(out); if (c.value.user === user) out.push({ at: c.key, op: c.value }); c.continue() }; r.onerror = () => no(r.error) })
}
const failures = async (user: string) => (await tx<any[]>(['failed'], 'readonly', s => s('failed').getAll())).filter(o => o.user === user) as Op[]

/** True only when the server looked at the change and refused it. Anything else may just be the network, so the change is kept. */
export const refused = (e: any) => /^(P0001|22...|23...|42501)$/.test(String(e?.code ?? '')) || (e?.name === 'StorageApiError' && [400, 403, 404, 413, 415, 422].includes(+(e.status ?? 0)))
const late = <T>(p: Promise<T>, ms: number) => { let x = 0; p.catch(() => {}); return Promise.race([p, new Promise<never>((_, no) => { x = window.setTimeout(() => no(new TypeError('Failed to fetch')), ms) })]).finally(() => clearTimeout(x)) }
let last = 0
const newId = () => last = Math.max(last + 1, Date.now() * 1000)   // far above the server's own numbers, still exact in JavaScript
const RPC = ['give_loan', 'settle_loan', 'undo_loan', 'edit_loan'], ME = 'offline-user'

export function withOffline(base: Api): Api & { sync: Sync } {
  let user = '', shown = '', chosen = localStorage.getItem(ME) ?? '', busy: Promise<any> = Promise.resolve(), changed = () => {}
  const state: SyncState = { on: false, up: navigator.onLine, pending: 0, failed: [] }, watchers = new Set<() => void>()
  const on = () => !!user && chosen === user
  const tell = async () => { state.on = on(); if (state.on) { state.pending = (await waiting(user)).length; state.failed = await failures(user) } else { state.pending = 0; state.failed = [] } watchers.forEach(w => w()) }
  const setUp = (v: boolean) => { if (state.up !== v) { state.up = v; watchers.forEach(w => w()) } }
  /** One job at a time, across tabs too: the copy of the data is never taken while a change is on its way. */
  const alone = <T>(job: () => Promise<T>): Promise<T> => { const run = () => navigator.locks ? navigator.locks.request('anaiyan-sync', job) as Promise<T> : job(), p = busy.then(run, run); busy = p.catch(() => {}); return p }
  const view = async (): Promise<Data | undefined> => {
    let d = await tx<Data | undefined>(['kv'], 'readonly', s => s('kv').get('data:' + user)); if (!d) return
    for (const { op } of await waiting(user)) try { d = replay(d, op) } catch { /* the server will decide */ }
    return d
  }
  async function sendAll(): Promise<void> {
    for (let next; next = (await waiting(user))[0];) {   // read again each time: a sent loan gives its real number to the changes after it
      const { at, op } = next
      try {
        if (base.signedIn && !await late(base.signedIn(), 8000)) throw new TypeError('Failed to fetch')   // without a valid session every change would be refused
        if (op.kind === 'upload') {
          const blob = await tx<Blob | undefined>(['files'], 'readonly', s => s('files').get(op.name))
          if (blob) await late(base.put(op.name, blob), 60000)
          await tx(['ops', 'files'], 'readwrite', s => { s('ops').delete(at); s('files').delete(op.name) })
        } else {
          const r = await late(base.rpc('sync_op', { p_key: op.key, p_kind: op.kind, p_name: op.name, p_match: op.match, p_row: op.row }), 20000)
          // the kept copy takes the change in the same step as it leaves the list: it must stay visible even if the internet goes before the next full load
          await tx(['ops', 'kv'], 'readwrite', s => { const g = s('kv').get('data:' + user); g.onsuccess = () => { let d = g.result as Data | undefined; if (d) { try { d = replay(d, r?.id ? { ...op, match: { id: r.id } } : op) } catch { /* the next full load settles it */ } s('kv').put(d, 'data:' + user) } s('ops').delete(at) } })
          if (op.name === 'give_loan' && r?.id) await rename(op.match.id, r.id)
        }
        setUp(true)
      } catch (e: any) {
        if (!refused(e)) { setUp(false); return }
        setUp(true)
        await tx(['ops', 'failed'], 'readwrite', s => { s('ops').delete(at); s('failed').put({ ...op, error: String(e.message ?? e), code: e.code }, op.key) })
      }
    }
  }
  /** The server numbers a new loan itself, so later changes to that loan must use the real number. */
  async function rename(temp: number, real: number) {
    await tx(['kv'], 'readwrite', s => { s('kv').put(real, 'id:' + temp) })
    for (const { at, op } of await waiting(user)) if (op.kind === 'rpc' && op.row.p_term === temp) await tx(['ops'], 'readwrite', s => { s('ops').put({ ...op, row: { ...op.row, p_term: real } }, at) })
  }
  const flush = () => alone(sendAll).finally(tell)
  async function write(kind: Op['kind'], name: string, match: Record<string, any>, row: Record<string, any>, blob?: Blob) {
    if (kind === 'rpc' && row.p_term) row = { ...row, p_term: await tx<number | undefined>(['kv'], 'readonly', s => s('kv').get('id:' + row.p_term)) ?? row.p_term }
    const op = { key: crypto.randomUUID(), kind, name, match, row, at: Date.now(), user }
    if (!navigator.onLine) setUp(false)
    if (!state.up) { const d = await view(); if (d) replay(d, op) }   // refuse now what the server would refuse later
    await tx(['ops', 'files'], 'readwrite', s => { s('ops').add(op); if (blob) s('files').put(blob, name) })
    await tell()
    if (!state.up) return
    await late(flush(), 6000).catch(() => setUp(false))
    const bad: any = (await failures(user)).find(o => o.key === op.key)
    if (bad) { await tx(['failed'], 'readwrite', s => { s('failed').delete(op.key) }); await tell(); throw Object.assign(new Error(bad.error), { code: bad.code }) }   // the person is still here: show it at once
  }
  const forget = async () => { chosen = ''; localStorage.removeItem(ME); await tx(['kv'], 'readwrite', s => { s('kv').clear() }).catch(() => {}); shell(false) }
  const api: Api & { sync: Sync } = {
    ...base,
    onAuth(cb) {
      const kept = () => !!chosen && Object.keys(localStorage).some(k => /^sb-.*-auth-token$/.test(k)), say = (a: AuthEvent) => { user = a.id ?? ''; if (user && chosen && user !== chosen) forget(); cb(a); tell() }   // another person signed in: remove the earlier copy
      if (kept()) say({ id: chosen })   // without internet the session check can take half a minute
      return base.onAuth(a => { if (a.id || !kept()) say(a) })
    },
    async signOut() { if (on()) { if (state.pending && state.up) await flush(); if (state.pending) throw new Error('pending'); await forget() } await base.signOut() },
    async all(tables) {
      const fetchAll = async () => Object.fromEntries((await Promise.all(tables.map(x => base.list(x)))).map((r, i) => [tables[i], r])) as Data
      if (!on()) {
        const d = await fetchAll(), me = d.app_users.find(u => u.user_id === user)
        if (!me?.offline || me.must_change) { if (!me?.offline) shell(false); return d }
        chosen = shown = user; localStorage.setItem(ME, user); await tx(['kv'], 'readwrite', s => { s('kv').put(d, 'data:' + user) }); navigator.storage?.persist?.().catch(() => {}); shell(true); tell()
        return d
      }
      const had = await view()
      if (!navigator.onLine) setUp(false)
      if (had && shown !== user) { shown = user; setTimeout(() => changed()); return had }   // open at once with the kept copy, then look for anything newer
      if (had && !state.up) return had
      const fresh = alone(async () => {
        await sendAll(); if (had && !state.up) throw new TypeError('Failed to fetch')
        const d = await late(fetchAll(), 15000)
        await tx(['kv'], 'readwrite', s => { s('kv').put(d, 'data:' + user) }); setUp(true); return d
      })
      try {
        const d = await (had ? late(fresh, 7000) : fresh); await tell()
        if (d.app_users.find(u => u.user_id === user)?.offline === false && !state.pending) await forget()
        else shell(true)
        return (await view()) ?? d
      } catch (e: any) { if (!had) throw e; if (e?.code && refused(e)) throw e; setUp(false); tell(); fresh.then(() => changed(), () => {})   // slow, not gone: show it when it arrives
        return (await view()) ?? had }
    },
    async insert(table, row) { if (!on()) return base.insert(table, row); const r = table === 'categories' ? row : { id: newId(), ...row }; await write('insert', table, {}, r); return r },
    async update(table, match, row) { if (!on()) return base.update(table, match, row); await write('update', table, match, row) },
    async remove(table, match) { if (!on()) return base.remove(table, match); await write('remove', table, match, {}) },
    async rpc(fn, args) { if (!on() || !RPC.includes(fn)) return base.rpc(fn, args); await write('rpc', fn, { id: newId() }, args as any) },
    async upload(blob, folder = '') { if (!on()) return base.upload(blob, folder); const path = `${folder}${crypto.randomUUID()}.jpg`; await write('upload', path, {}, {}, blob); return path },
    async fileUrl(path) { const b = on() && await tx<Blob | undefined>(['files'], 'readonly', s => s('files').get(path)); return b ? URL.createObjectURL(b) : base.fileUrl(path) },
    subscribe(cb) {
      changed = cb
      const probe = async () => { if (!on() || !navigator.onLine) return; if (state.pending) { await flush(); if (state.up) cb() } else if (!state.up) { try { await late(base.list('settings'), 8000); setUp(true); cb() } catch { /* still away */ } } }
      const gone = () => { if (on()) setUp(false) }, x = setInterval(() => { if (!document.hidden && (state.pending || !state.up)) probe() }, 15000)
      addEventListener('online', probe); addEventListener('offline', gone)
      const off = base.subscribe(cb)
      return () => { clearInterval(x); removeEventListener('online', probe); removeEventListener('offline', gone); off() }
    },
    sync: {
      state, watch(cb) { watchers.add(cb); return () => { watchers.delete(cb) } },
      async send() { await flush(); changed() },
      async retry(key) { await tx(['ops', 'failed'], 'readwrite', s => { const r = s('failed').get(key); r.onsuccess = () => { const { error, code, ...op } = r.result; s('ops').add(op); s('failed').delete(key) } }); await flush(); changed() },
      async drop(key) { const op = state.failed.find(o => o.key === key); await tx(['failed', 'files'], 'readwrite', s => { s('failed').delete(key); if (op?.kind === 'upload') s('files').delete(op.name) }); await tell() },
    },
  }
  return api
}
/** Keeps the app itself on the phone, so it opens without internet. Only for logins that work offline. */
let kept: boolean | undefined
function shell(keep: boolean) {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || kept === keep) return
  kept = keep
  if (keep) navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then(r => r.active?.postMessage('keep')).catch(() => { kept = undefined })
  else navigator.serviceWorker.getRegistrations().then(rs => { if (rs.length) { rs.forEach(r => r.unregister()); caches.delete('anaiyan') } }).catch(() => {})
}
