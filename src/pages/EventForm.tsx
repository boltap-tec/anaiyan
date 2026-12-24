import { useState } from 'react'
import { api } from '../api'
import { monthsBetween, pendingInterest, sortedEvents } from '../calc'
import { inr, t } from '../i18n'
import { useStore } from '../store'
import type { Ev } from '../types'
import { Field, Form, Money, Sheet } from '../ui'
export function EventForm({ ev, onClose }: { ev?: Ev; onClose: () => void }) {
  const { d, act } = useStore(), last = sortedEvents(d).at(-1)
  const label = (s: string) => new Date(s + 'T00:00').toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }).replace(' ', '-')
  const monthsAt = (s: string) => { const prev = sortedEvents(d).filter(e => e.id !== ev?.id && e.event_date <= s).at(-1); return String(prev ? monthsBetween(prev.event_date, s) : 1) }
  // name and months follow the date until they are typed by hand
  const [autoTitle, setAutoTitle] = useState(!ev || ev.title === label(ev.event_date)), [autoMonths, setAutoMonths] = useState(!ev || String(ev.interest_months) === monthsAt(ev.event_date))
  const [f, setF] = useState(() => ({ title: ev?.title ?? '', event_date: ev?.event_date ?? '', tax: String(ev?.tax_amount ?? last?.tax_amount ?? 500), months: String(ev?.interest_months ?? ''), message: ev?.message ?? '' }))
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p })
  // the same calculation the Loans page will use once this is saved
  const next: Ev = { closed: false, legacy: false, ...ev, id: ev?.id ?? Number.MAX_SAFE_INTEGER, title: f.title, event_date: f.event_date, tax_amount: +f.tax, interest_months: +f.months, message: null }
  const due = f.event_date ? pendingInterest({ ...d, events: [...d.events.filter(e => e.id !== next.id), next] }, next) : undefined
  return <Sheet title={t(ev ? 'editEvent' : 'startEvent')} onClose={onClose}><Form label={t('save')} onSubmit={async () => {
    const row = { title: f.title.trim(), event_date: f.event_date, tax_amount: +f.tax, interest_months: +f.months, message: f.message.trim() || null }
    if (await act(() => ev ? api.update('events', { id: ev.id }, row) : api.insert('events', row))) onClose()
  }}>
    <Field label={t('date')}><input type="date" required value={f.event_date} onChange={e => { const v = e.target.value; set({ event_date: v, ...(v && autoTitle && { title: label(v) }), ...(v && autoMonths && { months: monthsAt(v) }) }) }} /></Field>
    <Field label={t('eventName')}><input required value={f.title} onChange={e => { setAutoTitle(false); set({ title: e.target.value }) }} /></Field>
    <div className="two"><Field label={t('taxPerFamily')}><Money required value={f.tax} onChange={tax => set({ tax })} /></Field>
      <Field label={t('interestMonths')}><input type="number" min={0} step={1} required value={f.months} onChange={e => { setAutoMonths(false); set({ months: e.target.value }) }} /></Field></div>
    {due && due.loans.length > 0 && <dl className="result"><div><dt>{t('interestToCollect')} ({due.loans.length})</dt><dd>{inr(due.amount)}</dd></div></dl>}
    <Field label={t('message')} help={t('messageHelp')}><textarea rows={4} value={f.message} onChange={e => set({ message: e.target.value })} /></Field>
  </Form></Sheet>
}
/** Only the WhatsApp message, so past events can be changed without touching their dates or amounts. */
export function MessageForm({ ev, onClose }: { ev: Ev; onClose: () => void }) {
  const { act } = useStore(), [v, setV] = useState(ev.message ?? '')
  return <Sheet title={ev.title} onClose={onClose}><Form label={t('save')} onSubmit={async () => { if (await act(() => api.update('events', { id: ev.id }, { message: v.trim() || null }))) onClose() }}>
    <Field label={t('message')} help={t('messageHelp')}><textarea rows={8} autoFocus value={v} onChange={e => setV(e.target.value)} /></Field>
  </Form></Sheet>
}
