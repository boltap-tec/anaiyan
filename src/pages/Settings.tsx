import { useState } from 'react'
import { api } from '../api'
import { cleanMobile, openEvent, sortedEvents } from '../calc'
import { day, t } from '../i18n'
import { useStore } from '../store'
import type { AppUser, Category } from '../types'
import { Confirm, Field, Form, hit, Money, SearchBox, Sheet } from '../ui'
import { EventForm } from './EventForm'
export function SettingsPage() {
  const { d, act } = useStore(), s = d.settings[0], [f, setF] = useState({ name: s.fund_name, rate: String(s.monthly_rate), cash: String(s.opening_cash) })
  const [cat, setCat] = useState(''), [kind, setKind] = useState<Category['kind']>('payment'), [login, setLogin] = useState<AppUser | 'new'>(), [find, setFind] = useState(''), [add, setAdd] = useState(false)
  return <>
    <section className="card"><h2>{t('fund')}</h2><Form label={t('save')} onSubmit={() => act(() => api.update('settings', { id: 1 }, { fund_name: f.name.trim(), monthly_rate: +f.rate, opening_cash: +f.cash }))}>
      <Field label={t('fundName')}><input required value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
      <div className="two"><Field label={t('openingCash')} help={t('openingHelp')}><Money required value={f.cash} onChange={cash => setF({ ...f, cash })} /></Field><Field label={t('rate')}><input type="number" min={0} step="0.001" required value={f.rate} onChange={e => setF({ ...f, rate: e.target.value })} /></Field></div></Form></section>
    <section className="card"><div className="row"><h2>{t('events')}</h2>{!openEvent(d) && <button onClick={() => setAdd(true)}>{t('startEvent')}</button>}</div><ul className="plain">{sortedEvents(d).reverse().map(e => <li key={e.id}><span><b>{e.title}</b> <small>{day(e.event_date)}</small></span>{e.legacy ? <span className="tag">{t('history')}</span> : e.closed ? <Confirm className="" label={t('reopen')} sure={t('reopen') + '?'} onYes={() => act(() => api.update('events', { id: e.id }, { closed: false }))} /> : <span className="tag ok">{t('open')}</span>}</li>)}</ul></section>
    <section className="card"><h2>{t('categories')}</h2><ul className="plain">{d.categories.map(c => <li key={c.name}><span><b>{c.name}</b> <small>{t(c.kind)}</small></span>{c.system ? <span className="tag">{t('auto')}</span> : <Confirm label={t('remove')} sure={t('confirmRemove')} onYes={() => act(() => api.remove('categories', { name: c.name }))} />}</li>)}</ul>
      <Form label={t('add')} onSubmit={async () => { if (await act(() => api.insert('categories', { name: cat.trim(), kind }))) setCat('') }}><div className="two"><Field label={t('category')}><input required value={cat} onChange={e => setCat(e.target.value)} /></Field><Field label={`${t('receipt')} / ${t('payment')}`}><select value={kind} onChange={e => setKind(e.target.value as any)}><option value="payment">{t('payment')}</option><option value="receipt">{t('receipt')}</option></select></Field></div></Form></section>
    <section className="card"><div className="row"><h2>{t('logins')}</h2><button onClick={() => setLogin('new')}>{t('addLogin')}</button></div><p>{t('loginsHelp')}</p><br /><SearchBox value={find} onChange={setFind} />
      <ul className="plain">{[...d.app_users].sort((a, b) => a.role.localeCompare(b.role) || (a.name ?? '').localeCompare(b.name ?? '', 'ta')).filter(u => hit(find, u.name, u.mobile)).map(u => <li key={u.user_id}><span><b>{u.name ?? u.mobile}</b> <small>{u.mobile}</small></span><span className="row"><span className={u.role === 'admin' ? 'tag warn' : 'tag'}>{t(u.role)}</span><button onClick={() => setLogin(u)}>{t('edit')}</button></span></li>)}</ul></section>
    {login && <LoginSheet u={login === 'new' ? undefined : login} onClose={() => setLogin(undefined)} />}
    {add && <EventForm onClose={() => setAdd(false)} />}
  </>
}
function LoginSheet({ u, onClose }: { u?: AppUser; onClose: () => void }) {
  const { act, me, toast } = useStore(), mine = u?.user_id === me.user_id, [mobile, setMobile] = useState(u?.mobile ?? ''), [name, setName] = useState(u?.name ?? ''), [role, setRole] = useState<AppUser['role']>(u?.role ?? 'member'), [pw, setPw] = useState('')
  const needPw = role === 'admin' && u?.role !== 'admin'
  return <Sheet title={t(u ? 'edit' : 'addLogin')} onClose={onClose}><Form label={t('save')} extra={u && !mine && <Confirm label={t('remove')} sure={t('confirmRemove')} onYes={async () => { if (await act(() => api.rpc('remove_login', { p_mobile: u.mobile }))) onClose() }} />}
    onSubmit={async () => { const n = cleanMobile(mobile); if (!n) return toast(t('badMobile'), true); if (await act(() => api.rpc('save_login', { p_mobile: n, p_name: name.trim(), p_role: role, p_password: pw }))) onClose() }}>
    <Field label={t('mobile')}><input type="tel" inputMode="numeric" required disabled={!!u} value={mobile} onChange={e => setMobile(e.target.value)} /></Field>
    <Field label={t('name')}><input required value={name} onChange={e => setName(e.target.value)} /></Field>
    {!mine && <Field label={t('role')}><select value={role} onChange={e => setRole(e.target.value as AppUser['role'])}><option value="member">{t('member')}</option><option value="admin">{t('admin')}</option></select></Field>}
    {!mine && <Field label={t('newPassword')} help={needPw ? undefined : t(u && u.role === role ? 'pwKeep' : 'pwDefault')}><input type="password" autoComplete="new-password" minLength={6} maxLength={72} required={needPw} value={pw} onChange={e => setPw(e.target.value)} /></Field>}
  </Form></Sheet>
}
