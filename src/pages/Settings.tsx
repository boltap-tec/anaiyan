import { useState } from 'react'
import { api } from '../api'
import { openEvent, sortedEvents } from '../calc'
import { day, t } from '../i18n'
import { useStore } from '../store'
import type { AppUser, Category } from '../types'
import { Confirm, Field, Form, Money } from '../ui'
import { EventForm } from './EventForm'
export function SettingsPage() {
  const { d, act, email } = useStore(), s = d.settings[0], [f, setF] = useState({ name: s.fund_name, rate: String(s.monthly_rate), cash: String(s.opening_cash) })
  const [cat, setCat] = useState(''), [kind, setKind] = useState<Category['kind']>('payment'), [mail, setMail] = useState(''), [role, setRole] = useState<AppUser['role']>('member'), [add, setAdd] = useState(false)
  return <>
    <section className="card"><h2>{t('fund')}</h2><Form label={t('save')} onSubmit={() => act(() => api.update('settings', { id: 1 }, { fund_name: f.name.trim(), monthly_rate: +f.rate, opening_cash: +f.cash }))}>
      <Field label={t('fundName')}><input required value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
      <div className="two"><Field label={t('openingCash')} help={t('openingHelp')}><Money required value={f.cash} onChange={cash => setF({ ...f, cash })} /></Field><Field label={t('rate')}><input type="number" min={0} step="0.001" required value={f.rate} onChange={e => setF({ ...f, rate: e.target.value })} /></Field></div></Form></section>
    <section className="card"><div className="row"><h2>{t('events')}</h2>{!openEvent(d) && <button onClick={() => setAdd(true)}>{t('startEvent')}</button>}</div><ul className="plain">{sortedEvents(d).reverse().map(e => <li key={e.id}><span><b>{e.title}</b> <small>{day(e.event_date)}</small></span>{e.legacy ? <span className="tag">{t('history')}</span> : e.closed ? <Confirm className="" label={t('reopen')} sure={t('reopen') + '?'} onYes={() => act(() => api.update('events', { id: e.id }, { closed: false }))} /> : <span className="tag ok">{t('open')}</span>}</li>)}</ul></section>
    <section className="card"><h2>{t('categories')}</h2><ul className="plain">{d.categories.map(c => <li key={c.name}><span><b>{c.name}</b> <small>{t(c.kind)}</small></span>{c.system ? <span className="tag">{t('auto')}</span> : <Confirm label={t('remove')} sure={t('confirmRemove')} onYes={() => act(() => api.remove('categories', { name: c.name }))} />}</li>)}</ul>
      <Form label={t('add')} onSubmit={async () => { if (await act(() => api.insert('categories', { name: cat.trim(), kind }))) setCat('') }}><div className="two"><Field label={t('category')}><input required value={cat} onChange={e => setCat(e.target.value)} /></Field><Field label={`${t('receipt')} / ${t('payment')}`}><select value={kind} onChange={e => setKind(e.target.value as any)}><option value="payment">{t('payment')}</option><option value="receipt">{t('receipt')}</option></select></Field></div></Form></section>
    <section className="card"><h2>{t('logins')}</h2><p>{t('loginsHelp')}</p><ul className="plain">{d.app_users.map(u => <li key={u.email}><span><b>{u.email}</b> <small>{t(u.role)}</small></span>{u.email !== email.toLowerCase() && <Confirm label={t('remove')} sure={t('confirmRemove')} onYes={() => act(() => api.remove('app_users', { email: u.email }))} />}</li>)}</ul>
      <Form label={t('add')} onSubmit={async () => { if (await act(() => api.insert('app_users', { email: mail.trim().toLowerCase(), role }))) setMail('') }}><div className="two"><Field label={t('email')}><input type="email" required value={mail} onChange={e => setMail(e.target.value)} /></Field><Field label={t('logins')}><select value={role} onChange={e => setRole(e.target.value as any)}><option value="member">{t('member')}</option><option value="admin">{t('admin')}</option></select></Field></div></Form></section>
    {add && <EventForm onClose={() => setAdd(false)} />}
  </>
}
