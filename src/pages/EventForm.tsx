import { useState } from 'react'
import { api } from '../api'
import { monthsBetween, sortedEvents } from '../calc'
import { t, today } from '../i18n'
import { useStore } from '../store'
import type { Ev } from '../types'
import { Field, Form, Money, Sheet } from '../ui'
export function EventForm({ ev, onClose }: { ev?: Ev; onClose: () => void }) {
  const { d, act } = useStore(), last = sortedEvents(d).at(-1)
  const label = (s: string) => new Date(s + 'T00:00').toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }).replace(' ', '-')
  const [f, setF] = useState(() => ({ title: ev?.title ?? label(today()), event_date: ev?.event_date ?? today(), tax: String(ev?.tax_amount ?? last?.tax_amount ?? 500), months: String(ev?.interest_months ?? (last ? monthsBetween(last.event_date, today()) : 1)), message: ev?.message ?? '' }))
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p })
  return <Sheet title={t(ev ? 'editEvent' : 'startEvent')} onClose={onClose}><Form label={t('save')} onSubmit={async () => {
    const row = { title: f.title.trim(), event_date: f.event_date, tax_amount: +f.tax, interest_months: +f.months, message: f.message.trim() || null }
    if (await act(() => ev ? api.update('events', { id: ev.id }, row) : api.insert('events', row))) onClose()
  }}>
    <Field label={t('date')}><input type="date" required value={f.event_date} onChange={e => { const v = e.target.value; set(!ev && v ? { event_date: v, title: label(v), months: last ? String(monthsBetween(last.event_date, v)) : f.months } : { event_date: v }) }} /></Field>
    <Field label={t('eventName')}><input required value={f.title} onChange={e => set({ title: e.target.value })} /></Field>
    <div className="two"><Field label={t('taxPerFamily')}><Money required value={f.tax} onChange={tax => set({ tax })} /></Field>
      <Field label={t('interestMonths')}><input type="number" min={0} step={1} required value={f.months} onChange={e => set({ months: e.target.value })} /></Field></div>
    <Field label={t('message')}><textarea rows={4} value={f.message} onChange={e => set({ message: e.target.value })} /></Field>
  </Form></Sheet>
}
