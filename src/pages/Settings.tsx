import { useState } from 'react'
import { api } from '../api'
import { cleanMobile, openEvent, sortedEvents } from '../calc'
import { day, t } from '../i18n'
import { useStore } from '../store'
import type { AppUser, Category, Ev } from '../types'
import { Confirm, Field, Form, hit, Money, SearchBox, Sheet } from '../ui'
import { EventForm, MessageForm } from './EventForm'
export function SettingsPage() {
  const { d, act, me } = useStore(), s = d.settings[0], [f, setF] = useState({ name: s.fund_name, rate: String(s.monthly_rate), cash: String(s.opening_cash) })
  const [cat, setCat] = useState(''), [kind, setKind] = useState<Category['kind']>('payment'), [login, setLogin] = useState<AppUser | 'new' | 'admin'>(), [find, setFind] = useState(''), [add, setAdd] = useState(false), [msg, setMsg] = useState<Ev>()
  const people = [...d.app_users].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'ta'))
  return <>
    <section className="card"><div className="row"><h2>{t('admins')}</h2><button className="primary" onClick={() => setLogin('admin')}>{t('addAdmin')}</button></div><p>{t('adminsHelp')}</p>
      <ul className="plain">{people.filter(u => u.role === 'admin').map(u => <li key={u.user_id}><span><b>{u.name ?? u.mobile}</b> <small>{u.mobile}</small></span><span className="row">{u.user_id === me.user_id && <span className="tag">{t('you')}</span>}<button onClick={() => setLogin(u)}>{t('edit')}</button></span></li>)}</ul></section>
    <section className="card"><h2>{t('fund')}</h2><Form label={t('save')} onSubmit={() => act(() => api.update('settings', { id: 1 }, { fund_name: f.name.trim(), monthly_rate: +f.rate, opening_cash: +f.cash }))}>
      <Field label={t('fundName')}><input required value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field>
      <div className="two"><Field label={t('openingCash')} help={t('openingHelp')}><Money required value={f.cash} onChange={cash => setF({ ...f, cash })} /></Field><Field label={t('rate')}><input type="number" min={0} step="0.001" required value={f.rate} onChange={e => setF({ ...f, rate: e.target.value })} /></Field></div></Form></section>
    <section className="card"><div className="row"><h2>{t('events')}</h2>{!openEvent(d) && <button onClick={() => setAdd(true)}>{t('startEvent')}</button>}</div><ul className="plain evs">{sortedEvents(d).reverse().map(e => <li key={e.id}><span><b>{e.title}</b> <small>{day(e.event_date)}</small></span><span className="row"><button onClick={() => setMsg(e)}>{t('editMessage')}</button>{e.legacy ? <span className="tag">{t('history')}</span> : e.closed ? <Confirm className="" label={t('reopen')} sure={t('reopen') + '?'} onYes={() => act(() => api.update('events', { id: e.id }, { closed: false }))} /> : <span className="tag ok">{t('open')}</span>}</span></li>)}</ul></section>
    <section className="card"><h2>{t('categories')}</h2><ul className="plain">{d.categories.map(c => <li key={c.name}><span><b>{c.name}</b> <small>{t(c.kind)}</small></span>{c.system ? <span className="tag">{t('auto')}</span> : <Confirm label={t('remove')} sure={t('confirmRemove')} onYes={() => act(() => api.remove('categories', { name: c.name }))} />}</li>)}</ul>
      <Form label={t('add')} onSubmit={async () => { if (await act(() => api.insert('categories', { name: cat.trim(), kind }))) setCat('') }}><div className="two"><Field label={t('category')}><input required value={cat} onChange={e => setCat(e.target.value)} /></Field><Field label={`${t('receipt')} / ${t('payment')}`}><select value={kind} onChange={e => setKind(e.target.value as any)}><option value="payment">{t('payment')}</option><option value="receipt">{t('receipt')}</option></select></Field></div></Form></section>
    <section className="card"><div className="row"><h2>{t('logins')}</h2><button onClick={() => setLogin('new')}>{t('addLogin')}</button></div><p>{t('loginsHelp')}</p><br /><SearchBox value={find} onChange={setFind} />
      <ul className="plain">{people.filter(u => u.role === 'member' && hit(find, u.name, u.mobile)).map(u => <li key={u.user_id}><span><b>{u.name ?? u.mobile}</b> <small>{u.mobile}</small></span><span className="row"><span className="tag">{t(u.role)}</span><button onClick={() => setLogin(u)}>{t('edit')}</button></span></li>)}</ul></section>
    {login && <LoginSheet key={typeof login === 'string' ? login : login.user_id} u={typeof login === 'string' ? undefined : login} asAdmin={login === 'admin'} onClose={() => setLogin(undefined)} />}
    {msg && <MessageForm ev={msg} onClose={() => setMsg(undefined)} />}
    {add && <EventForm onClose={() => setAdd(false)} />}
  </>
}
function LoginSheet({ u, asAdmin, onClose }: { u?: AppUser; asAdmin?: boolean; onClose: () => void }) {
  const { d, act, me, toast } = useStore(), mine = u?.user_id === me.user_id, [mobile, setMobile] = useState(u?.mobile ?? ''), [name, setName] = useState(u?.name ?? ''), [role, setRole] = useState<AppUser['role']>(u?.role ?? (asAdmin ? 'admin' : 'member')), [pw, setPw] = useState('')
  const members = d.members.filter(m => m.active && m.kind === 'member' && cleanMobile(m.mobile ?? '') && d.app_users.find(x => x.mobile === cleanMobile(m.mobile!))?.role !== 'admin').sort((a, b) => a.code.localeCompare(b.code))
  return <Sheet title={t(u ? 'edit' : asAdmin ? 'addAdmin' : 'addLogin')} onClose={onClose}><Form label={t('save')} extra={u && !mine && <Confirm label={t('remove')} sure={t('confirmRemove')} onYes={async () => { if (await act(() => api.rpc('remove_login', { p_mobile: u.mobile }))) onClose() }} />}
    onSubmit={async () => { const n = cleanMobile(mobile); if (!n) return toast(t('badMobile'), true); if (await act(() => api.rpc('save_login', { p_mobile: n, p_name: name.trim(), p_role: role, p_password: pw }))) onClose() }}>
    {asAdmin && <Field label={t('pickMember')}><select defaultValue="" onChange={e => { const m = members.find(m => m.id === +e.target.value); setName(m?.name ?? ''); setMobile(cleanMobile(m?.mobile ?? '') ?? '') }}><option value="">{t('typeMyself')}</option>{members.map(m => <option key={m.id} value={m.id}>{m.code} {m.name} · {m.mobile}</option>)}</select></Field>}
    <Field label={t('mobile')}><input type="tel" inputMode="numeric" required disabled={!!u} value={mobile} onChange={e => setMobile(e.target.value)} /></Field>
    <Field label={t('name')}><input required value={name} onChange={e => setName(e.target.value)} /></Field>
    {!mine && !asAdmin && <Field label={t('role')}><select value={role} onChange={e => setRole(e.target.value as AppUser['role'])}><option value="member">{t('member')}</option><option value="admin">{t('admin')}</option></select></Field>}
    {!mine && <Field label={t('newPassword')} help={t(u && u.role === role ? 'pwKeep' : 'pwDefault')}><input type="password" autoComplete="new-password" minLength={4} maxLength={72} value={pw} onChange={e => setPw(e.target.value)} /></Field>}
  </Form></Sheet>
}
