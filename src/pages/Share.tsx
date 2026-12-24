import { useEffect, useRef, useState } from 'react'
import { Copy, Download, MessageCircle, Send, Users } from 'lucide-react'
import { activeLoans, borrowerDue, borrowerLoans, waLink } from '../calc'
import { drawCard, toBlob, type CardRow } from '../card'
import { day, inr, t, ta, tamilWords } from '../i18n'
import { useStore } from '../store'
import type { Data, Ev } from '../types'
import { Chips, Field, Sheet } from '../ui'
type Native = { send(base64: string, text: string, phone: string): void }
export type Person = { name: string; mobile: string | null }
/** The Android app hands the picture straight to WhatsApp. Its first versions could not. */
const native = () => (window as { AnaiyanShare?: Native }).AnaiyanShare
const inApp = navigator.userAgent.includes('AnaiyanApp'), phone = matchMedia('(pointer: coarse)').matches
/** Interest is worked out at an event, so with no open event only the principal and earlier unpaid interest are listed. */
function loanRows(d: Data, ev: Ev | undefined, borrowerId: number): CardRow[] {
  const loans = ev ? borrowerLoans(d, ev, borrowerId) : activeLoans(d).filter(l => l.borrower_id === borrowerId).map(l => ({ ...l, months: 0, waiting: true, interest: 0 })), due = ev ? borrowerDue(d, ev, borrowerId).interest : 0, one = loans.length === 1 ? loans[0] : undefined
  const months = (m: number) => `${ta('interest')} (${d.settings[0].monthly_rate}% × ${m} ${ta('months')})`
  return [...(one ? [{ label: ta('loanDate'), value: day(one.start_date, true) }, { label: ta('principal'), value: inr(one.principal) }] : loans.map(l => ({ label: `${ta('principal')} · ${day(l.start_date, true)}`, value: inr(l.principal) }))),
    ...loans.filter(l => l.interest > 0).map(l => ({ label: months(l.months), value: inr(l.interest) })),
    ...loans.filter(l => l.waiting && l.arrears > 0).map(l => ({ label: ta('arrears'), value: inr(l.arrears) })),
    ...(due > 0 ? [{ label: ta('interestDue'), value: inr(due), big: true }] : [])]
}
export type SendKind = 'picture' | 'direct'
/** Sends the event picture, or a typed message straight to one person. The picture needs an event, the message a number. */
export function ShareSheet({ ev, who, borrowerId, start = 'picture', onClose }: { ev?: Ev; who?: Person; borrowerId?: number; start?: SendKind; onClose: () => void }) {
  const { d } = useStore(), [kind, setKind] = useState<SendKind>(ev ? start : 'direct')
  const [text, setText] = useState(() => [`${ta('hello')}, ${who?.name ?? ''}`, ...(borrowerId ? loanRows(d, ev, borrowerId).map(r => `${r.label}: ${r.value}`) : [])].join('\n') + '\n')
  return <Sheet title={who?.name ?? ev?.title ?? t('share')} onClose={onClose}>
    {ev && who?.mobile && <Chips value={kind} onChange={setKind} options={[['picture', t('picture')], ['direct', t('directMessage')]]} />}
    {kind === 'picture' && ev ? <EventPicture ev={ev} who={who} borrowerId={borrowerId} /> : who?.mobile && <>
      <Field label={t('directMessage')} help={t('directHelp')}><textarea rows={7} value={text} onChange={e => setText(e.target.value)} /></Field>
      <div className="sends"><a className="wa" target="_blank" rel="noreferrer" href={waLink(who.mobile, text.trim())}><Send />{t('sendWa')}</a></div></>}
  </Sheet>
}
/** Picture and text for WhatsApp: event details for everyone, and the loan as well for a borrower. */
function EventPicture({ ev, who, borrowerId }: { ev: Ev; who?: Person; borrowerId?: number }) {
  const { d } = useStore(), fund = d.settings[0].fund_name, loan = borrowerId ? loanRows(d, ev, borrowerId) : []
  const when = new Date(ev.event_date + 'T00:00').toLocaleDateString('ta-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  // A title like "Dec-26" only repeats the date shown below it.
  const title = /^[a-z]{3,9}[-\s']*\d{2,4}$/i.test(ev.title.trim()) ? undefined : tamilWords(ev.title), message = ev.message ? tamilWords(ev.message) : undefined
  const card = { fund, heading: ta('invitation'), title, date: when, hello: who && `${ta('hello')}, ${who.name}`, message, facts: ev.tax_amount > 0 ? [{ label: ta('taxPerFamily'), value: inr(ev.tax_amount) }] : [], loanTitle: ta('loanDetails'), loan, closing: ta('allWelcome') }
  const text = [message || [fund, title, when].filter(Boolean).join('\n'), loan.length ? `${who?.name}\n${loan.map(r => `${r.label}: ${r.value}`).join('\n')}` : ''].filter(Boolean).join('\n\n')
  return <Picture text={text} id={JSON.stringify(card)} draw={() => drawCard(card)} mobile={who?.mobile} />
}
type Pic = { text: string; id: string; draw: () => Promise<HTMLCanvasElement>; mobile?: string | null }
export const PictureSheet = ({ title, onClose, ...pic }: Pic & { title: string; onClose: () => void }) => <Sheet title={title} onClose={onClose}><Picture {...pic} /></Sheet>
/** Shows a picture and sends it to WhatsApp the best way this device can. The picture is drawn again when `id` changes. */
function Picture({ text, id, draw, mobile }: Pic) {
  const { toast } = useStore(), latest = useRef(draw), [pic, setPic] = useState<{ jpg: Blob; cv: HTMLCanvasElement; url: string }>()
  latest.current = draw
  useEffect(() => {
    let on = true, url = ''
    latest.current().then(async cv => { const jpg = await toBlob(cv, 'image/jpeg'); if (on) setPic({ jpg, cv, url: url = URL.createObjectURL(jpg) }) }).catch(e => { if (on) toast(String(e?.message ?? e), true) })
    return () => { on = false; URL.revokeObjectURL(url) }
  }, [id, toast])
  const file = pic && new File([pic.jpg], 'anaiyan.jpg', { type: 'image/jpeg' }), app = native(), canShare = !app && phone && !!file && !!navigator.canShare?.({ files: [file] })
  const digits = mobile ? new URL(waLink(mobile, '')).pathname.slice(1) : '', chat = digits ? waLink(mobile!, text) : `https://wa.me/?text=${encodeURIComponent(text)}`
  const viaApp = async (to: string) => { const bytes = new Uint8Array(await pic!.jpg.arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); app!.send(btoa(s), text, to) }
  const share = async () => { try { await navigator.share({ files: [file!], text }) } catch (e: any) { if (e?.name !== 'AbortError') toast(String(e?.message ?? e), true) } }
  const copy = async (url: string) => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': toBlob(pic!.cv, 'image/png') })]); open(url, '_blank', 'noopener') } catch { toast(t('copyFail'), true) } }
  return <>
    {pic ? <img className="cardpic" src={pic.url} alt={text} /> : <div className="cardpic wait">…</div>}
    <div className="sends">
      {app ? <>{digits && <button className="wa" disabled={!pic} onClick={() => viaApp(digits)}><Send />{t('sendPerson')}</button>}<button className={digits ? '' : 'wa'} disabled={!pic} onClick={() => viaApp('')}><Users />{t('sendGroup')}</button></>
        : canShare ? <><button className="wa" onClick={share}><Send />{t('sendPicture')}</button><small>{t('pickHelp')}</small></>
        : inApp ? <small>{t('oldApp')}</small>
        : <>{digits && <button className="wa" disabled={!pic} onClick={() => copy(chat)}><Copy />{t('sendPerson')}</button>}<button className={digits ? '' : 'wa'} disabled={!pic} onClick={() => copy('https://web.whatsapp.com/')}><Users />{t('sendGroup')}</button><small>{t('pasteHelp')}</small>
          {pic && <a className="btn" href={pic.url} download="anaiyan.jpg"><Download size={18} />{t('savePicture')}</a>}</>}
      <a className="btn" target="_blank" rel="noreferrer" href={chat}><MessageCircle size={18} />{t('textOnly')}</a>
    </div>
  </>
}
export const ShareIcon = ({ name, onClick }: { name: string; onClick: () => void }) => <button type="button" className="icon waicon" onClick={onClick} aria-label={`${t('share')} ${name}`} title={t('share')}><MessageCircle size={22} /></button>
