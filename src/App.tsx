import { useEffect, useState, type ReactNode } from 'react'
import { Home, HandCoins, Landmark, BookOpen, Users, FileText, Settings as Cog, LogOut, Languages, Menu } from 'lucide-react'
import { api, type AuthEvent } from './api'
import { errorText, getLang, setLang, t, type Key } from './i18n'
import { StoreProvider, useStore } from './store'
import { Field, Form } from './ui'
import { HomePage } from './pages/Home'
import { CollectPage } from './pages/Collect'
import { LoansPage } from './pages/Loans'
import { CashPage } from './pages/Cash'
import { MembersPage } from './pages/Members'
import { ReportsPage } from './pages/Reports'
import { SettingsPage } from './pages/Settings'

const nav: [string, Key, Key, typeof Home, () => ReactNode][] = [
  ['', 'home', 'home', Home, HomePage], ['collect', 'collect', 'collectShort', HandCoins, CollectPage], ['loans', 'loans', 'loans', Landmark, LoansPage],
  ['cash', 'cash', 'cashShort', BookOpen, CashPage], ['members', 'members', 'members', Users, MembersPage], ['reports', 'reports', 'reports', FileText, ReportsPage], ['settings', 'settings', 'settings', Cog, SettingsPage]]
const read = () => location.hash.replace(/^#\/?/, '')
const Logo = () => <img src="/icon.svg" alt="" className="logo" />

export function App() {
  const [auth, setAuth] = useState<AuthEvent>(), [recover, setRecover] = useState(false), [, redraw] = useState(0)
  useEffect(() => api.onAuth(a => { if (a.recovery) setRecover(true); setAuth(old => old && old.email === a.email ? old : a) }), [])
  const flip = () => { setLang(getLang() ? 0 : 1); redraw(n => n + 1) }
  if (!auth) return <div className="center"><Logo /></div>
  if (recover) return <Login flip={flip} recover={() => setRecover(false)} />
  if (!auth.email) return <Login flip={flip} />
  return <StoreProvider key={auth.email} email={auth.email}
    fallback={(err, retry) => <div className="center"><Logo />{err && <><h2>{t('loadFail')}</h2><p>{err}</p><button className="primary" onClick={retry}>{t('retry')}</button><button onClick={() => api.signOut()}>{t('signOut')}</button></>}</div>}
    denied={<div className="center"><Logo /><h2>{t('noAccess')}</h2><p>{t('noAccessHelp')}<br /><b>{auth.email}</b></p><button className="primary" onClick={() => location.reload()}>{t('retry')}</button><button onClick={() => api.signOut()}>{t('signOut')}</button></div>}>
    <Shell flip={flip} /></StoreProvider>
}
function Shell({ flip }: { flip: () => void }) {
  const { d, admin } = useStore(), [page, setPage] = useState(read), [more, setMore] = useState(false), [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const go = () => { setPage(read()); setMore(false); scrollTo(0, 0) }, net = () => setOnline(navigator.onLine)
    addEventListener('hashchange', go); addEventListener('online', net); addEventListener('offline', net)
    return () => { removeEventListener('hashchange', go); removeEventListener('online', net); removeEventListener('offline', net) }
  }, [])
  const items = nav.filter(n => admin || n[0] !== 'settings'), cur = items.find(n => n[0] === page) ?? items[0], Page = cur[4]
  const link = ([to, long, short, Icon]: typeof nav[number], small?: boolean) => <a key={to} href={'#/' + to} aria-current={cur[0] === to ? 'page' : undefined}><Icon /><span>{t(small ? short : long)}</span></a>
  const tools = <><button onClick={flip}><Languages /><span>{getLang() ? 'English' : 'தமிழ்'}</span></button><button onClick={() => api.signOut()}><LogOut /><span>{t('signOut')}</span></button></>
  return <div className="shell">
    <aside><div className="brand"><Logo /><b>{d.settings[0].fund_name}</b></div><nav>{items.map(n => link(n))}</nav><div className="tools">{tools}</div></aside>
    <main>{!online && <p className="offline" role="alert">{t('offline')}</p>}<h1>{t(cur[1])}</h1><Page /></main>
    {more && <div className="more" onClick={() => setMore(false)}><nav>{items.slice(4).map(n => link(n))}{tools}</nav></div>}
    <nav className="tabs">{items.slice(0, 4).map(n => link(n, true))}<button aria-expanded={more} className={items.indexOf(cur) > 3 ? 'on' : ''} onClick={() => setMore(!more)}><Menu /><span>{t('more')}</span></button></nav>
  </div>
}
function Login({ flip, recover }: { flip: () => void; recover?: () => void }) {
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [create, setCreate] = useState(false), [msg, setMsg] = useState<{ m: string; bad?: boolean }>()
  const go = async (fn: () => Promise<string | void>) => { setMsg(undefined); try { const m = await fn(); if (m) setMsg({ m }) } catch (e) { setMsg({ m: errorText(e), bad: true }) } }
  return <div className="login"><div className="hero"><Logo /><h1>அணையான்</h1><p>{t('tagline')}</p></div><div className="card">
    <Form label={t(recover ? 'save' : create ? 'signUp' : 'signIn')} onSubmit={() => go(async () => {
      if (recover) { await api.setPassword(pw); recover(); return }
      if (create) return await api.signUp(email.trim(), pw) ? undefined : t('checkMail')
      await api.signIn(email.trim(), pw)
    })}>
      {recover ? <h2>{t('newPassword')}</h2> : <Field label={t('email')}><input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></Field>}
      <Field label={t('password')}><input type="password" autoComplete={create || recover ? 'new-password' : 'current-password'} minLength={create || recover ? 8 : undefined} required value={pw} onChange={e => setPw(e.target.value)} /></Field>
      {msg && <p className={msg.bad ? 'note bad' : 'note'} role="status">{msg.m}</p>}
    </Form>
    {!recover && <div className="links"><button onClick={() => { setCreate(!create); setMsg(undefined) }}>{t(create ? 'signIn' : 'signUp')}</button>
      {!create && <button onClick={() => go(async () => { if (!email) return t('needEmail'); await api.sendReset(email.trim()); return t('checkMail') })}>{t('forgot')}</button>}</div>}
    <button className="lang" onClick={flip}>{getLang() ? 'English' : 'தமிழ்'}</button></div></div>
}
