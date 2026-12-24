import { useState } from 'react'
import { Check, MessageCircle } from 'lucide-react'
import { api } from '../api'
import { openEvent, sortedEvents, taxReceived, taxRows, waLink } from '../calc'
import { day, inr, t } from '../i18n'
import { useStore } from '../store'
import { LateTaxSheet } from './LateTax'
import { Avatar, Bar, Chips, Confirm, Empty, Field, Form, hit, Money, SearchBox, Sheet } from '../ui'
export function CollectPage() {
  const { d, admin, act } = useStore(), events = sortedEvents(d).reverse()
  const [evId, setEv] = useState((openEvent(d) ?? events[0])?.id), [q, setQ] = useState(''), [show, setShow] = useState<'all' | 'pending' | 'paid'>('all'), [pick, setPick] = useState<number>(), [busy, setBusy] = useState<number>()
  const ev = d.events.find(e => e.id === evId); if (!ev) return <Empty text={t('noEvent')} />
  const rows = taxRows(d, ev), fam = rows.filter(r => r.member.kind === 'member'), paid = fam.filter(r => r.status === 'paid').length, got = taxReceived(d, ev), can = admin && !ev.closed, old = admin && ev.closed
  const list = rows.filter(r => hit(q, r.member.name, r.member.name_en, r.member.code, r.member.mobile) && (show === 'all' || (show === 'paid') === (r.status === 'paid')))
  const sel = rows.find(r => r.member.id === pick)
  const quick = async (id: number, amount: number) => { if (busy) return; setBusy(id); await act(() => api.insert('tax_payments', { event_id: ev.id, member_id: id, amount, paid_on: ev.event_date })); setBusy(undefined) }
  return <>
    <section className="card slim"><div className="row"><select aria-label={t('event')} value={ev.id} onChange={e => setEv(+e.target.value)}>{events.map(e => <option key={e.id} value={e.id}>{e.title} · {t(e.closed ? 'closed' : 'open')}</option>)}</select><strong className="big">{inr(got.total)}</strong></div>
      <Bar part={paid} whole={fam.length} /><small>{paid} / {fam.length} {t('paid')}{got.late > 0 && ` · ${t('lateTax')}: ${inr(got.late)}`}</small></section>
    <SearchBox value={q} onChange={setQ} />
    <Chips value={show} onChange={setShow} options={[['all', t('all')], ['pending', `${t('pending')} (${fam.length - paid})`], ['paid', `${t('paid')} (${paid})`]]} />
    <ul className="list">{list.map(r => <li key={r.member.id}>
      <button className="who" onClick={() => setPick(r.member.id)}><Avatar name={r.member.name} path={r.member.photo_path} /><span><b>{r.member.name}</b><small>{r.member.code}{r.amount > 0 && ` · ${inr(r.amount)} · ${day((r.late.at(-1) ?? r.pay)!.paid_on)}`}</small></span></button>
      {r.status === 'paid' ? <span className="tag ok"><Check size={16} /><span>{t('paid')}</span></span> : old && r.due > 0 ? <button className="primary small" onClick={() => setPick(r.member.id)}>{t('collectOld')} · {inr(r.due)}</button> : r.status === 'part' ? <span className="tag warn">{t('part')} · {inr(r.due)}</span>
        : can ? <button className="primary small" disabled={busy === r.member.id} onClick={() => r.member.kind === 'other' ? setPick(r.member.id) : quick(r.member.id, r.due)}>{t('markPaid')}</button> : <span className="tag">{t('pending')}</span>}
    </li>)}</ul>{!list.length && <Empty />}
    {sel && old && sel.member.kind === 'member' ? <LateTaxSheet key={sel.member.id} ev={ev} memberId={sel.member.id} onClose={() => setPick(undefined)} /> : sel && <TaxForm key={sel.member.id} row={sel} ev={ev} can={can} onClose={() => setPick(undefined)} />}
  </>
}
function TaxForm({ row, ev, can, onClose }: { row: ReturnType<typeof taxRows>[number]; ev: NonNullable<ReturnType<typeof openEvent>>; can: boolean; onClose: () => void }) {
  const { act } = useStore(), { member: m, pay } = row
  const [amount, setAmount] = useState(String(pay?.amount ?? (m.kind === 'other' ? '' : row.due))), [on, setOn] = useState(pay?.paid_on ?? ev.event_date)
  const text = [ev.message, row.due ? `${t('pendingTax')}: ${inr(row.due)}` : ''].filter(Boolean).join('\n\n')
  return <Sheet title={`${m.name} · ${m.code}`} onClose={onClose}>
    {m.mobile && row.status !== 'paid' && <a className="wa" target="_blank" rel="noreferrer" href={waLink(m.mobile, text)}><MessageCircle />{t('remind')}</a>}
    {can ? <Form label={t('save')} extra={pay && <Confirm label={t('remove')} sure={t('confirmRemove')} onYes={async () => { if (await act(() => api.remove('tax_payments', { id: pay.id }))) onClose() }} />}
      onSubmit={async () => { const v = { amount: +amount, paid_on: on }; if (await act(() => pay ? api.update('tax_payments', { id: pay.id }, v) : api.insert('tax_payments', { ...v, event_id: ev.id, member_id: m.id }))) onClose() }}>
      <div className="two"><Field label={t('amount')}><Money required value={amount} onChange={setAmount} /></Field><Field label={t('date')}><input type="date" required value={on} onChange={e => setOn(e.target.value)} /></Field></div></Form>
      : <p className="big">{row.amount ? inr(row.amount) : t('pending')}</p>}
  </Sheet>
}
