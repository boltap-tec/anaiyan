import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { X, Camera, Images, Search } from 'lucide-react'
import { api } from './api'
import { cleanMobile } from './calc'
import { t } from './i18n'
import { useStore } from './store'
import type { AppUser, Data, Member } from './types'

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
export { hit } from './search'
// Links last an hour. Reusing them lets the browser keep the pictures instead of downloading them on every page.
const links = new Map<string, { at: number; url: Promise<string> }>()
function fileUrl(path: string) {
  const old = links.get(path); if (old && Date.now() - old.at < 45 * 60000) return old.url
  const url = api.fileUrl(path); links.set(path, { at: Date.now(), url }); url.catch(() => links.delete(path))
  return url
}
export function useUrl(path: string | null) {
  const [url, setUrl] = useState<string>()
  useEffect(() => { let on = true; setUrl(undefined); if (path) fileUrl(path).then(u => { if (on) setUrl(u) }).catch(() => {}); return () => { on = false } }, [path])
  return url
}
/** One stored photo in full size. A photo that cannot be opened says so instead of leaving an empty space. */
export function PhotoSheet({ title, path, onClose }: { title: string; path: string; onClose: () => void }) {
  const [url, setUrl] = useState<string>(), [bad, setBad] = useState(false), [n, setN] = useState(0)
  useEffect(() => { let on = true; setBad(false); setUrl(undefined); fileUrl(path).then(u => { if (on) setUrl(u) }).catch(() => { if (on) setBad(true) }); return () => { on = false } }, [path, n])
  return <Sheet title={title} onClose={onClose}>{bad ? <><p className="note">{t('photoFail')}</p><button type="button" onClick={() => { links.delete(path); setN(n + 1) }}>{t('retry')}</button></>
    : url ? <a href={url} target="_blank" rel="noreferrer"><img className="bill" src={url} alt={title} onError={() => setBad(true)} /></a> : <p>…</p>}</Sheet>
}
export function Avatar({ name, path }: { name: string; path?: string | null }) {
  const url = useUrl(path ?? null), plain = name.replace(/^[A-Za-z]\s*\.\s*/, '')
  const first = [...new Intl.Segmenter('ta', { granularity: 'grapheme' }).segment(plain)][0]?.segment ?? '?'
  return url ? <img className="avatar" src={url} alt="" /> : <span className="avatar" aria-hidden>{first}</span>
}
async function shrink(file: File, max: number): Promise<Blob> {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('Could not read this photo') }), k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('Could not read this photo')), 'image/jpeg', .82))
}
/** Camera and gallery buttons. Computers have no capture camera, so both open the file picker there. */
function PhotoButtons({ onPick, max = 1600, front, done }: { onPick: (b: Blob) => Promise<any>; max?: number; front?: boolean; done?: string }) {
  const { act } = useStore(), [busy, setBusy] = useState(false)
  const pick = (label: string, icon: ReactNode, capture?: 'user' | 'environment') => <label className={'btn' + (busy ? ' busy' : '')}>{icon}{busy ? '…' : label}<input type="file" accept="image/*" capture={capture} disabled={busy} onChange={async e => {
    const f = e.target.files?.[0]; if (!f) return
    setBusy(true); await act(async () => onPick(await shrink(f, max)), done); setBusy(false)
  }} onClick={e => { e.currentTarget.value = '' }} /></label>
  return <div className="pick">{pick(t('takePhoto'), <Camera size={20} />, front ? 'user' : 'environment')}{pick(t('fromGallery'), <Images size={20} />)}</div>
}
/** `saves` means onPath stores the photo at once; otherwise the form around it still has to be saved, and the message says so. */
export function PhotoInput({ label, path, onPath, max, saves }: { label: string; path: string | null; onPath: (p: string) => void | Promise<any>; max?: number; saves?: boolean }) {
  const url = useUrl(path), [big, setBig] = useState(false)
  return <div className="field"><span>{label}</span>{path && <button type="button" className="shotbtn" onClick={() => setBig(true)}>{url && <img className="shot" src={url} alt={label} />}<small>{t('tapLarge')}</small></button>}{big && path && <PhotoSheet title={label} path={path} onClose={() => setBig(false)} />}<PhotoButtons max={max} done={saves ? undefined : t('photoAdded')} onPick={async b => onPath(await api.upload(b))} /></div>
}
export const FACE = 640   // longest side of a member photo: sharp in the app, light on mobile data
export const isMe = (me: AppUser, m: Member) => cleanMobile(m.mobile ?? '') === me.mobile
/** The person signed in, as kept beside the money they take or give. */
export const signedIn = (d: Data, me: AppUser) => ({ by: me.name ?? d.members.find(m => isMe(me, m))?.name ?? null, mobile: me.mobile as string | null })
/** Name and phone of whoever handled the money. A new entry, or an earlier one opened without a name, starts with the person signed in; it is kept only when the form is saved. */
export function usePerson(old?: { by?: string | null; mobile?: string | null }) {
  const { d, me } = useStore(), list = useId(), first = old?.by || old?.mobile ? old : signedIn(d, me), [by, setBy] = useState(first.by ?? ''), [phone, setPhone] = useState(first.mobile ?? '')
  const typeName = (v: string) => { setBy(v); const m = d.members.filter(m => m.active && m.name === v.trim()), n = m.length === 1 && cleanMobile(m[0].mobile ?? ''); if (n) setPhone(n) }
  return {
    value() { const mobile = phone.trim() ? cleanMobile(phone) : null; if (phone.trim() && !mobile) throw new Error(t('badMobile')); return { by: by.trim() || null, mobile } },
    fields: (label: string) => <><div className="two"><Field label={label}><input required={!old} pattern=".*\S.*" maxLength={80} list={list} value={by} onChange={e => typeName(e.target.value)} /></Field><Field label={t('mobile')} help={t('spenderHelp')}><input type="tel" value={phone} onChange={e => setPhone(e.target.value)} /></Field></div>
      <datalist id={list}>{[...new Set(d.members.filter(m => m.active && m.kind === 'member').map(m => m.name))].map(n => <option key={n} value={n} />)}</datalist></>,
  }
}
/** The same person in the column names of tax, old tax and donations. */
export const collected = (p: { by: string | null; mobile: string | null }) => ({ collected_by: p.by, collected_mobile: p.mobile })
/** A member's photo, saved at once: admins change anyone's, members only their own. */
export function MemberPhoto({ m }: { m: Member }) {
  const { admin, me, act } = useStore(), mine = isMe(me, m)
  const save = async (path: string | null) => {
    await (admin ? api.update('members', { id: m.id }, { photo_path: path }) : api.rpc('set_my_photo', { p_member: m.id, p_path: path }))
    if (m.photo_path) api.removeFile(m.photo_path).catch(() => {})   // only tidying up: the new photo is already saved
  }
  return <div className="face"><Avatar name={m.name} path={m.photo_path} />{(admin || mine) && <>
    <PhotoButtons front={mine} max={FACE} onPick={async b => save(await api.upload(b, `photos/${me.user_id}/`))} />
    {m.photo_path && <Confirm label={t('removePhoto')} sure={t('confirmRemove')} onYes={() => act(() => save(null))} />}</>}</div>
}
