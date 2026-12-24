import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X, Camera, Search } from 'lucide-react'
import { api } from './api'
import { t } from './i18n'
import { useStore } from './store'

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { ref.current?.showModal() }, [])
  return <dialog ref={ref} className="sheet" onCancel={e => { e.preventDefault(); onClose() }} aria-label={title}>
    <header><h2>{title}</h2><button type="button" className="icon" onClick={onClose} aria-label={t('close')}><X /></button></header>
    <div className="body">{children}</div>
  </dialog>
}
export const Field = ({ label, help, children }: { label: string; help?: string; children: ReactNode }) => <label className="field"><span>{label}</span>{children}{help && <small>{help}</small>}</label>
export function Money({ value, onChange, ...rest }: { value: string; onChange: (v: string) => void; required?: boolean; autoFocus?: boolean; min?: number; max?: number }) {
  return <span className="money"><i>₹</i><input type="number" inputMode="decimal" min={0} step="0.01" value={value} onChange={e => onChange(e.target.value)} {...rest} /></span>
}
/** Form that blocks double submits: one tap must never record money twice. */
export function Form({ onSubmit, label, children, extra }: { onSubmit: () => Promise<any>; label: string; children: ReactNode; extra?: ReactNode }) {
  const [busy, setBusy] = useState(false)
  return <form onSubmit={async e => { e.preventDefault(); if (busy) return; setBusy(true); try { await onSubmit() } finally { setBusy(false) } }}>
    {children}<div className="actions">{extra}<button className="primary" disabled={busy}>{busy ? '…' : label}</button></div></form>
}
export function Confirm({ label, sure, onYes, className = 'danger' }: { label: string; sure: string; onYes: () => Promise<any>; className?: string }) {
  const [ask, setAsk] = useState(false), [busy, setBusy] = useState(false)
  useEffect(() => { if (!ask) return; const x = setTimeout(() => setAsk(false), 4000); return () => clearTimeout(x) }, [ask])
  return <button type="button" className={className} disabled={busy} onClick={async () => { if (!ask) return setAsk(true); setBusy(true); try { await onYes() } finally { setBusy(false); setAsk(false) } }}>{ask ? sure : label}</button>
}
export const SearchBox = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <label className="search"><Search size={18} /><input type="search" placeholder={t('search')} aria-label={t('search')} value={value} onChange={e => onChange(e.target.value)} /></label>
export const Chips = <T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) => <div className="chips">{options.map(([v, l]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{l}</button>)}</div>
export const Bar = ({ part, whole }: { part: number; whole: number }) => <div className="bar"><i style={{ width: `${whole ? Math.min(100, part / whole * 100) : 0}%` }} /></div>
export const Empty = ({ text }: { text?: string }) => <p className="empty">{text ?? t('empty')}</p>
export const hit = (q: string, ...v: (string | null | undefined)[]) => { const s = q.trim().toLowerCase(); return !s || v.some(x => x?.toLowerCase().includes(s)) }
export function useUrl(path: string | null) {
  const [url, setUrl] = useState<string>()
  useEffect(() => { let on = true; setUrl(undefined); if (path) api.fileUrl(path).then(u => { if (on) setUrl(u) }).catch(() => {}); return () => { on = false } }, [path])
  return url
}
export function Avatar({ name, path }: { name: string; path?: string | null }) {
  const url = useUrl(path ?? null), plain = name.replace(/^[A-Za-z]\s*\.\s*/, '')
  const first = [...new Intl.Segmenter('ta', { granularity: 'grapheme' }).segment(plain)][0]?.segment ?? '?'
  return url ? <img className="avatar" src={url} alt="" /> : <span className="avatar" aria-hidden>{first}</span>
}
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('Could not read this photo')), 'image/jpeg', .82))
}
export function PhotoInput({ label, path, onPath }: { label: string; path: string | null; onPath: (p: string) => void }) {
  const { act } = useStore(), url = useUrl(path), [busy, setBusy] = useState(false)
  return <div className="field"><span>{label}</span><label className="photo">{url ? <img src={url} alt={label} /> : <><Camera /> {busy ? '…' : t('add')}</>}
    <input type="file" accept="image/*" disabled={busy} onChange={async e => { const f = e.target.files?.[0]; if (!f) return; setBusy(true); await act(async () => onPath(await api.upload(await shrink(f)))); setBusy(false) }} /></label></div>
}
