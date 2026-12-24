import { useState } from 'react'
import { MessageCircle, Phone, Plus, Send } from 'lucide-react'
import { api } from '../api'
import { openEvent, sortedEvents, taxRows } from '../calc'
import { day, inr, t } from '../i18n'
import { useStore } from '../store'
import type { Member } from '../types'
import { ShareIcon, ShareSheet, type SendKind } from './Share'
import { Avatar, Chips, Empty, Field, Form, FACE, hit, MemberPhoto, PhotoInput, SearchBox, Sheet } from '../ui'
export function MembersPage() {
  const { d, admin } = useStore(), ev = openEvent(d), [send, setSend] = useState<Member>(), [q, setQ] = useState(''), [id, setId] = useState<number | 'new'>(), [show, setShow] = useState<'all' | 'yes' | 'no'>('all')
  const list = d.members.filter(m => (show === 'all' || (show === 'yes') === !!m.mobile) && hit(q, m.name, m.name_en, m.code, m.mobile)).sort((a, b) => +b.active - +a.active || a.kind.localeCompare(b.kind) || a.code.localeCompare(b.code))
  return <>{admin && <button className="primary wide" onClick={() => setId('new')}><Plus />{t('addMember')}</button>}<SearchBox value={q} onChange={setQ} />
    <Chips value={show} onChange={setShow} options={[['all', `${t('all')} (${d.members.length})`], ['yes', `${t('withNumber')} (${d.members.filter(m => m.mobile).length})`], ['no', `${t('noMobile')} (${d.members.filter(m => !m.mobile).length})`]]} />
    <ul className="list">{list.map(m => <li key={m.id}><button className="who" onClick={() => setId(m.id)}><Avatar name={m.name} path={m.photo_path} /><span><b>{m.name}</b><small>{m.code}{m.name_en && ` · ${m.name_en}`}</small><small className="phone">{m.mobile ?? t('noMobile')}</small></span></button>{!m.active && <span className="tag">{t('inactive')}</span>}{((ev && m.active) || m.mobile) && <ShareIcon name={m.name} onClick={() => setSend(m)} />}{m.mobile && <a className="icon" href={`tel:${m.mobile}`} aria-label={`${t('call')} ${m.name}`}><Phone size={20} /></a>}</li>)}</ul>{!list.length && <Empty />}
    {send && <ShareSheet ev={send.active ? ev : undefined} who={send} onClose={() => setSend(undefined)} />}
    {id && <MemberSheet key={id} m={id === 'new' ? undefined : d.members.find(m => m.id === id)} onClose={() => setId(undefined)} />}</>
}
function MemberSheet({ m, onClose }: { m?: Member; onClose: () => void }) {
  const { d, admin, act } = useStore(), ev = openEvent(d), [edit, setEdit] = useState(!m), [send, setSend] = useState<SendKind>()
  const next = 'A' + String(Math.max(0, ...d.members.map(x => +(x.code.match(/^A(\d+)$/)?.[1] ?? 0))) + 1).padStart(2, '0')
  const [f, setF] = useState({ code: m?.code ?? next, name: m?.name ?? '', name_en: m?.name_en ?? '', mobile: m?.mobile ?? '', photo_path: m?.photo_path ?? null, kind: m?.kind ?? 'member', active: m?.active ?? true }), set = (p: Partial<typeof f>) => setF(x => ({ ...x, ...p }))
  const loans = m ? d.loan_terms.filter(l => !l.settled && d.borrowers.some(b => b.id === l.borrower_id && b.member_id === m.id)) : []
  return <Sheet title={m ? `${m.name} · ${m.code}` : t('addMember')} onClose={onClose}>{edit ? <Form label={t('save')} onSubmit={async () => { const { photo_path, ...rest } = f, row = { ...rest, ...(!m && { photo_path }), code: f.code.trim(), name: f.name.trim(), name_en: f.name_en.trim() || null, mobile: f.mobile.trim() || null }; if (await act(() => m ? api.update('members', { id: m.id }, row) : api.insert('members', row))) m ? setEdit(false) : onClose() }}>
    <div className="two"><Field label={t('code')}><input required value={f.code} onChange={e => set({ code: e.target.value })} /></Field><Field label={t('mobile')}><input type="tel" value={f.mobile} onChange={e => set({ mobile: e.target.value })} /></Field></div>
    <Field label={t('name')}><input required value={f.name} onChange={e => set({ name: e.target.value })} /></Field><Field label={t('nameEn')}><input value={f.name_en} onChange={e => set({ name_en: e.target.value })} /></Field>
    {!m && <PhotoInput label={t('photo')} max={FACE} path={f.photo_path} onPath={photo_path => set({ photo_path })} />}
    <label className="check"><input type="checkbox" checked={f.active} onChange={e => set({ active: e.target.checked })} />{t('active')}</label><label className="check"><input type="checkbox" checked={f.kind === 'other'} onChange={e => set({ kind: e.target.checked ? 'other' : 'member' })} />{t('typeOther')}</label></Form>
    : m && <><MemberPhoto m={m} /><div className="row"><span>{m.mobile ?? t('noMobile')}</span>{admin && <button onClick={() => setEdit(true)}>{t('edit')}</button>}</div>
      <div className="sends">{ev && m.active && <button className="wa" onClick={() => setSend('picture')}><MessageCircle />{t('invite')}</button>}{m.mobile && <button className="wa" onClick={() => setSend('direct')}><Send />{t('directMessage')}</button>}</div>
      {send && <ShareSheet ev={m.active ? ev : undefined} who={m} start={send} onClose={() => setSend(undefined)} />}
      {loans.length > 0 && <p>{t('loans')}: <b>{inr(loans.reduce((a, l) => a + l.principal, 0))}</b></p>}
      <h3>{t('collectShort')}</h3><ol className="time">{sortedEvents(d).reverse().map(e => { const r = taxRows(d, e).find(x => x.member.id === m.id), p = r?.amount ? { amount: r.amount, paid_on: (r.late.at(-1) ?? r.pay)!.paid_on } : r?.pay; return <li key={e.id} className={p ? 'now' : ''}><b>{e.title}</b> <small>{p ? `${inr(p.amount)} · ${day(p.paid_on)}` : '–'}</small></li> })}</ol></>}</Sheet>
}
