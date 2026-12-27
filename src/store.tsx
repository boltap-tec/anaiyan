import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { api } from './api'
import { errorText, t } from './i18n'
import type { AppUser, Data, Table } from './types'
const tables: Table[] = ['members', 'borrowers', 'events', 'tax_payments', 'categories', 'cash_entries', 'loan_terms', 'settings', 'app_users', 'donations', 'late_tax']
type Store = { d: Data; admin: boolean; me: AppUser; act: (fn: () => Promise<any>, msg?: string) => Promise<boolean>; toast: (m: string, bad?: boolean) => void }
const Ctx = createContext<Store>(null!)
export const useStore = () => useContext(Ctx)
export function useSync() { const [, redraw] = useState(0); useEffect(() => api.sync.watch(() => redraw(n => n + 1)), []); return api.sync.state }
export function StoreProvider({ userId, children, fallback, denied, choosePin }: { userId: string; children: ReactNode; fallback: (err?: string, retry?: () => void) => ReactNode; denied: ReactNode; choosePin: (me: AppUser, done: () => void) => ReactNode }) {
  const [d, setD] = useState<Data>(), [err, setErr] = useState<string>(), [note, setNote] = useState<{ m: string; bad?: boolean }>()
  const seq = useRef(0), timer = useRef(0), noteTimer = useRef(0), box = useRef<HTMLDivElement>(null)
  // popover puts the message above any open dialog
  useEffect(() => { const el = box.current; if (!el) return; if (el.matches(':popover-open')) el.hidePopover(); if (note) el.showPopover() }, [note])
  const refresh = useCallback(async () => {
    const n = ++seq.current
    try {
      const all = await api.all!(tables)
      if (n === seq.current) { setD(all); setErr(undefined) }
    } catch (e) { if (n === seq.current) setErr(errorText(e)) }
  }, [])
  const toast = useCallback((m: string, bad?: boolean) => { setNote({ m, bad }); clearTimeout(noteTimer.current); noteTimer.current = window.setTimeout(() => setNote(undefined), bad ? 6000 : 2200) }, [])
  useEffect(() => {
    refresh()
    const soon = () => { clearTimeout(timer.current); timer.current = window.setTimeout(refresh, 300) }
    const seen = () => { if (!document.hidden) soon() }
    const off = api.subscribe(soon)
    document.addEventListener('visibilitychange', seen); window.addEventListener('online', soon)
    return () => { off(); document.removeEventListener('visibilitychange', seen); window.removeEventListener('online', soon); clearTimeout(timer.current) }
  }, [refresh])
  const act = useCallback(async (fn: () => Promise<any>, msg?: string) => {
    try { await fn(); await refresh(); toast(api.sync.state.pending ? t('savedPhone') : msg ?? t('saved')); return true } catch (e) { toast(errorText(e), true); await refresh(); return false }   // part of it may already be saved
  }, [refresh, toast])
  if (!d) return <>{fallback(err, refresh)}</>
  const me = d.app_users.find(u => u.user_id === userId)
  if (me?.must_change) return <>{choosePin(me, refresh)}</>
  if (!me || !d.settings.length) return <>{denied}</>
  return <Ctx.Provider value={{ d, admin: me.role === 'admin', me, act, toast }}>{children}
    <div ref={box} popover="manual" className={'toast' + (note?.bad ? ' bad' : '')} role="status">{note?.m}</div></Ctx.Provider>
}
