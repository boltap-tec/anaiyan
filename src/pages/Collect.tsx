import { useState } from 'react'
import { Check, MessageCircle } from 'lucide-react'
import { api } from '../api'
import { oldTaxDue, openEvent, round2, sortedEvents, taxReceived, taxRows, waLink, type OldDue } from '../calc'
import { day, inr, t } from '../i18n'
import { useStore } from '../store'
import type { Ev } from '../types'
import { LateTaxSheet } from './LateTax'
import { OrderButton } from './Order'
import { Summary, Tiles } from './Summary'
import { Avatar, Bar, Chips, Confirm, Empty, Field, Form, hit, Money, SearchBox, Sheet, collected, signedIn, usePerson } from '../ui'
const owes = (old: OldDue[]) => round2(old.reduce((a, o) => a + o.due, 0))
export function CollectPage() {
  const { d, admin, act, me } = useStore(), events = sortedEvents(d).reverse()
  const [evId, setEv] = useState((openEvent(d) ?? events[0])?.id), [q, setQ] = useState(''), [show, setShow] = useState<'all' | 'pending' | 'paid' | 'old'>('all'), [pick, setPick] = useState<number>(), [busy, setBusy] = useState<number>()
  const ev = d.events.find(e => e.id === evId); if (!ev) return <Empty text={t('noEvent')} />
  const rows = taxRows(d, ev), fam = rows.filter(r => r.member.kind === 'member'), paid = fam.filter(r => r.status === 'paid').length, got = taxReceived(d, ev), can = admin && !ev.closed, old = admin && ev.closed
  const owed = ev.closed ? new Map<number, OldDue[]>() : oldTaxDue(d, ev), oldOf = (id: number) => owed.get(id) ?? [], owing = rows.filter(r => owed.has(r.member.id)), oldSum = round2(owing.reduce((a, r) => a + owes(oldOf(r.member.id)), 0))
  const list = rows.filter(r => hit(q, r.member.name, r.member.name_en, r.member.code, r.member.mobile) && (show === 'all' || (show === 'old' ? owed.has(r.member.id) : (show === 'paid') === (r.status === 'paid'))))
  // this event's own tax, whenever it was paid; old tax received at this event is shown by itself
  const own = round2(rows.reduce((a, r) => a + r.amount, 0)), due = round2(rows.reduce((a, r) => a + r.due, 0)), unpaid = rows.filter(r => r.due > 0).length, count = (n: number) => `${n} ${t('people')}`, lateN = new Set(d.late_tax.filter(x => x.event_id === ev.id).map(x => x.member_id)).size
  const sel = rows.find(r => r.member.id === pick)
  const quick = async (id: number, amount: number) => { if (busy) return; setBusy(id); await act(() => api.insert('tax_payments', { event_id: ev.id, member_id: id, amount, paid_on: ev.event_date, ...collected(signedIn(d, me)) })); setBusy(undefined) }
  return <>
    <section className="card slim"><div className="row"><select aria-label={t('event')} value={ev.id} onChange={e => setEv(+e.target.value)}>{events.map(e => <option key={e.id} value={e.id}>{e.title} · {t(e.closed ? 'closed' : 'open')}</option>)}</select><strong className="big">{inr(got.total)}</strong></div>
      <Bar part={paid} whole={fam.length} /><small>{paid} / {fam.length} {t('paid')}{got.late > 0 && ` · ${t('lateTax')}: ${inr(got.late)}`}{oldSum > 0 && ` · ${t('oldTaxPending')}: ${inr(oldSum)}`}</small></section>
    <Summary id="tax"><Tiles list={[[t('taxTotal'), inr(round2(own + due)), undefined, count(fam.length)], [t('taxCollected'), inr(own), 'in', count(rows.filter(r => r.amount > 0).length)], [t('pendingTax'), inr(due), 'due', count(unpaid)],
      got.late > 0 && [t('lateTax'), inr(got.late), 'in', count(lateN)], oldSum > 0 && [t('oldTaxPending'), inr(oldSum), 'due', count(owing.length)], got.late > 0 && [t('taxReceived'), inr(got.total), 'main']]} /></Summary>
    <SearchBox value={q} onChange={setQ} />
    <Chips value={show} onChange={setShow} options={[['all', t('all')], ['pending', `${t('pending')} (${fam.length - paid})`], ['paid', `${t('paid')} (${paid})`], ...(owing.length || show === 'old' ? [['old', `${t('oldTax')} (${owing.length})`] as ['old', string]] : [])]} />
    <OrderButton field="tax_order" items={rows.map(r => ({ id: r.member.id, name: r.member.name, note: r.member.code }))} />
    <ul className="list">{list.map(r => { const due = oldOf(r.member.id), collect = can && due.length > 0; return <li key={r.member.id}>
      <button className="who" onClick={() => setPick(r.member.id)}><Avatar name={r.member.name} path={r.member.photo_path} /><span><b>{r.member.name}</b><small>{r.member.code}{r.amount > 0 && ` · ${inr(r.amount)} · ${day((r.late.at(-1) ?? r.pay)!.paid_on)}`}</small>{due.length > 0 && <small className="owed">{t('oldTax')}: {inr(owes(due))} · {due.map(o => o.ev.title).join(', ')}</small>}</span></button>
      {(!collect || r.status === 'paid') && (r.status === 'paid' ? <span className="tag ok"><Check size={16} /><span>{t('paid')}</span></span> : old && r.due > 0 ? <button className="primary small" onClick={() => setPick(r.member.id)}>{t('collectOld')} · {inr(r.due)}</button> : r.status === 'part' ? <span className="tag warn">{t('part')} · {inr(r.due)}</span>
        : can ? <button className="primary small" disabled={busy === r.member.id} onClick={() => r.member.kind === 'other' ? setPick(r.member.id) : quick(r.member.id, r.due)}>{t('markPaid')}</button> : <span className="tag">{t('pending')}</span>)}
      {collect && <button className="primary small" onClick={() => setPick(r.member.id)}>{t('collectOld')} · {inr(round2(r.due + owes(due)))}</button>}
    </li> })}</ul>{!list.length && <Empty />}
    {sel && old && sel.member.kind === 'member' ? <LateTaxSheet key={sel.member.id} ev={ev} memberId={sel.member.id} onClose={() => setPick(undefined)} /> : sel && <TaxForm key={sel.member.id} row={sel} ev={ev} old={oldOf(sel.member.id)} can={can} onClose={() => setPick(undefined)} />}
  </>
}
type Mode = 'both' | 'new' | 'old'
function TaxForm({ row, ev, old, can, onClose }: { row: ReturnType<typeof taxRows>[number]; ev: Ev; old: OldDue[]; can: boolean; onClose: () => void }) {
  const { d, act, toast } = useStore(), { member: m, pay } = row
  const [amount, setAmount] = useState(String(pay?.amount ?? (m.kind === 'other' ? '' : row.due))), [on, setOn] = useState(pay?.paid_on ?? ev.event_date), [lateOn, setLateOn] = useState(ev.event_date)
  const [pick, setPick] = useState<Mode>(row.status === 'paid' ? 'old' : 'both'), [typed, setTyped] = useState<Record<number, string>>({})
  const who = usePerson(pay && { by: pay.collected_by, mobile: pay.collected_mobile }), whoOld = usePerson()   // old tax collected now is a new entry, whoever took this event's tax
  const modes: [Mode, string][] = !old.length ? [['new', t('newOnly')]] : [...(row.due > 0 ? [['both', t('oldAndNew')] as [Mode, string]] : []), ['new', pay ? ev.title : t('newOnly')], ['old', t('oldOnly')]]
  const mode = modes.some(([k]) => k === pick) ? pick : modes[0][0]
  const lines = [...old, ...(mode === 'both' ? [{ ev, due: row.due }] : [])], value = (l: OldDue) => typed[l.ev.id] ?? String(l.due), total = round2(lines.reduce((a, l) => a + +value(l), 0))
  const got = d.late_tax.filter(x => x.event_id === ev.id && x.member_id === m.id)
  const text = [ev.message, [row.due ? `${ev.title} ${t('pendingTax')}: ${inr(row.due)}` : '', ...old.map(o => `${o.ev.title} ${t('pendingTax')}: ${inr(o.due)}`)].filter(Boolean).join('\n')].filter(Boolean).join('\n\n')
  const collect = async () => {
    if (total <= 0) return toast(t('enterAmount'), true)
    if (await act(async () => {
      const by = collected(whoOld.value())
      for (const l of lines) {
        const n = +value(l); if (!n) continue
        if (l.ev.id !== ev.id) await api.insert('late_tax', { tax_event_id: l.ev.id, member_id: m.id, event_id: ev.id, amount: n, paid_on: lateOn, ...by })
        else if (pay) await api.update('tax_payments', { id: pay.id }, { amount: round2(pay.amount + n), paid_on: lateOn, ...by })
        else await api.insert('tax_payments', { event_id: ev.id, member_id: m.id, amount: n, paid_on: lateOn, ...by })
        setTyped(v => ({ ...v, [l.ev.id]: '' }))   // if a later line fails, trying again must not record this one twice
      }
    })) onClose()
  }
  return <Sheet title={`${m.name} · ${m.code}`} onClose={onClose}>
    {m.mobile && (row.status !== 'paid' || old.length > 0) && <a className="wa" target="_blank" rel="noreferrer" href={waLink(m.mobile, text)}><MessageCircle />{t('remind')}</a>}
    {old.length > 0 && <dl className="result">{row.due > 0 && <div><dt>{ev.title}</dt><dd>{inr(row.due)}</dd></div>}{old.map(o => <div key={o.ev.id}><dt>{o.ev.title} · {t('oldTax')}</dt><dd>{inr(o.due)}</dd></div>)}<div className="main"><dt>{t('pending')}</dt><dd>{inr(round2(row.due + owes(old)))}</dd></div></dl>}
    {can && modes.length > 1 && <Chips value={mode} onChange={setPick} options={modes} />}
    {!can ? <p className="big">{row.amount ? inr(row.amount) : t('pending')}</p> : mode === 'new' ? <Form label={t('save')} extra={pay && <Confirm label={t('remove')} sure={t('confirmRemove')} onYes={async () => { if (await act(() => api.remove('tax_payments', { id: pay.id }))) onClose() }} />}
      onSubmit={async () => { if (await act(async () => { const v = { amount: +amount, paid_on: on, ...collected(who.value()) }; return pay ? api.update('tax_payments', { id: pay.id }, v) : api.insert('tax_payments', { ...v, event_id: ev.id, member_id: m.id }) })) onClose() }}>
      <div className="two"><Field label={t('amount')}><Money required value={amount} onChange={setAmount} /></Field><Field label={t('date')}><input type="date" required value={on} onChange={e => setOn(e.target.value)} /></Field></div>{who.fields(t('receivedBy'))}</Form>
      : <Form label={`${t('collectOld')} · ${inr(total)}`} onSubmit={collect}>
        <div className="two">{lines.map(l => <Field key={l.ev.id} label={l.ev.id === ev.id ? l.ev.title : `${l.ev.title} · ${t('oldTax')}`}><Money max={l.due} value={value(l)} onChange={v => setTyped(x => ({ ...x, [l.ev.id]: v }))} /></Field>)}
          <Field label={t('date')}><input type="date" required value={lateOn} onChange={e => setLateOn(e.target.value)} /></Field></div>
        {whoOld.fields(t('receivedBy'))}
        <p className="note">{t('lateInto')}: <b>{ev.title}</b></p></Form>}
    {got.length > 0 && <div><h3>{t('lateTax')}</h3><ul className="plain">{got.map(l => <li key={l.id}><span>{inr(l.amount)} <small>{d.events.find(e => e.id === l.tax_event_id)?.title} · {day(l.paid_on)}{l.collected_by && ` · ${l.collected_by}`}</small></span>{can && <Confirm label={t('remove')} sure={t('confirmRemove')} onYes={() => act(() => api.remove('late_tax', { id: l.id }))} />}</li>)}</ul></div>}
  </Sheet>
}
