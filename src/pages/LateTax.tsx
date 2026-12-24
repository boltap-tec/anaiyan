import { useState } from 'react'
import { MessageCircle } from 'lucide-react'
import { api } from '../api'
import { openEvent, taxRows, waLink } from '../calc'
import { day, inr, t } from '../i18n'
import { useStore } from '../store'
import type { Ev } from '../types'
import { Confirm, Field, Form, Money, Sheet } from '../ui'
/** Collect tax still owed for a closed event. The cash goes into the event that is open now. */
export function LateTaxSheet({ ev, memberId, onClose }: { ev: Ev; memberId: number; onClose: () => void }) {
  const { d, act } = useStore(), now = openEvent(d), row = taxRows(d, ev).find(r => r.member.id === memberId)
  const [amount, setAmount] = useState(String(row?.due ?? '')), [on, setOn] = useState(now?.event_date ?? '')
  if (!row) return null
  const { member: m, due, pay } = row, title = (id: number) => d.events.find(e => e.id === id)
  return <Sheet title={`${m.name} · ${m.code}`} onClose={onClose}>
    <div className="row"><span>{ev.title} · {t(due ? 'pendingTax' : 'paid')}</span><b className="big">{inr(due || row.amount)}</b></div>
    {m.mobile && due > 0 && <a className="wa" target="_blank" rel="noreferrer" href={waLink(m.mobile, `${d.settings[0].fund_name}\n${ev.title} ${t('pendingTax')}: ${inr(due)}`)}><MessageCircle />{t('remind')}</a>}
    {(pay || row.late.length > 0) && <ul className="plain">{pay && <li><span>{inr(pay.amount)} <small>{day(pay.paid_on)}</small></span></li>}
      {row.late.map(l => { const into = title(l.event_id); return <li key={l.id}><span>{inr(l.amount)} <small>{day(l.paid_on)} · {into?.title}</small></span>{into && !into.closed && <Confirm label={t('remove')} sure={t('confirmRemove')} onYes={async () => { if (await act(() => api.remove('late_tax', { id: l.id }))) onClose() }} />}</li> })}</ul>}
    {due > 0 && (now ? <Form label={t('collectOld')} onSubmit={async () => { if (await act(() => api.insert('late_tax', { tax_event_id: ev.id, member_id: m.id, event_id: now.id, amount: +amount, paid_on: on }))) onClose() }}>
      <div className="two"><Field label={t('amount')}><Money required min={0.01} max={due} value={amount} onChange={setAmount} /></Field><Field label={t('date')}><input type="date" required value={on} onChange={e => setOn(e.target.value)} /></Field></div>
      <p className="note">{t('lateInto')}: <b>{now.title}</b></p></Form> : <p className="note">{t('lateNoEvent')}</p>)}
  </Sheet>
}
