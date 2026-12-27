import { useEffect, useState, type ReactNode } from 'react'
import { Home, HandCoins, Landmark, BookOpen, Users, FileText, Settings as Cog, LogOut, Languages, Menu, KeyRound, Gift, Camera } from 'lucide-react'
import { api, type AuthEvent } from './api'
import { cleanMobile } from './calc'
import { day, errorText, getLang, inr, setLang, t, type Key } from './i18n'
import type { Op } from './replay'
import { StoreProvider, useStore, useSync } from './store'
import { Confirm, Field, Form, isMe, MemberPhoto, Sheet } from './ui'
import type { AppUser } from './types'
import { HomePage } from './pages/Home'
import { CollectPage } from './pages/Collect'
import { LoansPage } from './pages/Loans'
import { CashPage } from './pages/Cash'
import { DonationsPage } from './pages/Donations'
import { MembersPage } from './pages/Members'
import { ReportsPage } from './pages/Reports'
import { SettingsPage } from './pages/Settings'

const nav: [string, Key, Key, typeof Home, () => ReactNode][] = [
  ['', 'home', 'home', Home, HomePage], ['collect', 'collect', 'collectShort', HandCoins, CollectPage], ['loans', 'loans', 'loans', Landmark, LoansPage],
  ['cash', 'cash', 'cashShort', BookOpen, CashPage], ['donations', 'donations', 'donations', Gift, DonationsPage], ['members', 'members', 'members', Users, MembersPage], ['reports', 'reports', 'reports', FileText, ReportsPage], ['settings', 'settings', 'settings', Cog, SettingsPage]]
const read = () => location.hash.replace(/^#\/?/, '')
const Logo = () => <img src="/icon.svg" alt="" className="logo" />

export function App() {
  const [auth, setAuth] = useState<AuthEvent>(), [, redraw] = useState(0)
  useEffect(() => api.onAuth(a => { setAuth(old => old && old.id === a.id ? old : a) }), [])
  const flip = () => { setLang(getLang() ? 0 : 1); redraw(n => n + 1) }
  if (!auth) return <div className="center"><Logo /></div>
  if (!auth.id) return <Login flip={flip} />
  return <StoreProvider key={auth.id} userId={auth.id}
    fallback={(err, retry) => <div className="center"><Logo />{err && <><h2>{t('loadFail')}</h2><p>{err}</p><button className="primary" onClick={retry}>{t('retry')}</button><button onClick={() => api.signOut()}>{t('signOut')}</button></>}</div>}
    choosePin={(me, done) => <div className="login"><div className="hero"><Logo /><h1>{t('choosePin')}</h1><p>{t('choosePinHelp')}</p></div><div className="card"><PinForm me={me} onDone={done} /><button className="lang" onClick={() => api.signOut()}>{t('signOut')}</button></div></div>}
    denied={<div className="center"><Logo /><h2>{t('noAccess')}</h2><p>{t('noAccessHelp')}</p><button className="primary" onClick={() => location.reload()}>{t('retry')}</button><button onClick={() => api.signOut()}>{t('signOut')}</button></div>}>
    <Shell flip={flip} /></StoreProvider>
}
function Shell({ flip }: { flip: () => void }) {
  const { d, admin, me, toast } = useStore(), sync = useSync(), [page, setPage] = useState(read), [more, setMore] = useState(false), [online, setOnline] = useState(navigator.onLine), [pw, setPw] = useState(false), [photo, setPhoto] = useState(false), mine = d.members.filter(m => isMe(me, m))
  useEffect(() => {
    const go = () => { setPage(read()); setMore(false); scrollTo(0, 0) }, net = () => setOnline(navigator.onLine)
    addEventListener('hashchange', go); addEventListener('online', net); addEventListener('offline', net)
    return () => { removeEventListener('hashchange', go); removeEventListener('online', net); removeEventListener('offline', net) }
  }, [])
  const items = nav.filter(n => admin || n[0] !== 'settings'), cur = items.find(n => n[0] === page) ?? items[0], Page = cur[4]
  const link = ([to, long, short, Icon]: typeof nav[number], small?: boolean) => <a key={to} href={'#/' + to} aria-current={cur[0] === to ? 'page' : undefined}><Icon /><span>{t(small ? short : long)}</span></a>
  const tools = <>{mine.length > 0 && <button onClick={() => setPhoto(true)}><Camera /><span>{t('myPhoto')}</span></button>}<button onClick={() => setPw(true)}><KeyRound /><span>{t('changePw')}</span></button><button onClick={flip}><Languages /><span>{getLang() ? 'English' : 'தமிழ்'}</span></button><button onClick={() => api.signOut().catch(e => toast(e.message === 'pending' ? t('sendFirst') : errorText(e), true))}><LogOut /><span>{t('signOut')}</span></button></>
  return <div className="shell">
    <aside><div className="brand"><Logo /><b>{d.settings[0].fund_name}</b></div><nav>{items.map(n => link(n))}</nav><div className="tools">{tools}</div></aside>
    <main>{sync.on ? <SyncBar /> : !online && <p className="offline" role="alert">{t('offline')}</p>}<h1>{t(cur[1])}</h1><Page /></main>
    {more && <div className="more" onClick={() => setMore(false)}><nav>{items.slice(4).map(n => link(n))}{tools}</nav></div>}
    {photo && <Sheet title={t('myPhoto')} onClose={() => setPhoto(false)}>{mine.map(m => <div key={m.id}><MemberPhoto m={m} /><p className="who-name">{m.name} · {m.code}</p></div>)}</Sheet>}
    {pw && <PasswordSheet onClose={() => setPw(false)} />}
    <nav className="tabs">{items.slice(0, 4).map(n => link(n, true))}<button aria-expanded={more} className={items.indexOf(cur) > 3 ? 'on' : ''} onClick={() => setMore(!more)}><Menu /><span>{t('more')}</span></button></nav>
  </div>
}
/** Only for a login that works offline: what is waiting on this phone, and anything the server refused. */
function SyncBar() {
  const s = useSync(), [busy, setBusy] = useState(false), [list, setList] = useState(false)
  if (s.up && !s.pending && !s.failed.length) return null
  return <>{(!s.up || s.pending > 0) && <div className="syncbar" role="status"><span>{!s.up && <b>{t('offlineOn')} </b>}{s.pending > 0 ? `${t('waitingSend')}: ${s.pending}` : ''}</span>{s.pending > 0 && <button disabled={busy} onClick={async () => { setBusy(true); try { await api.sync.send() } finally { setBusy(false) } }}>{busy ? '…' : t('sendNow')}</button>}</div>}
    {s.failed.length > 0 && <div className="syncbar bad" role="alert"><span>{t('notAccepted')}: {s.failed.length}</span><button onClick={() => setList(true)}>{t('see')}</button></div>}
    {list && <Sheet title={t('notAccepted')} onClose={() => setList(false)}><p>{t('notAcceptedHelp')}</p>{s.failed.map(o => <FailedOp key={o.key} o={o} />)}{!s.failed.length && <p className="empty">{t('empty')}</p>}</Sheet>}</>
}
function FailedOp({ o }: { o: Op }) {
  const { d } = useStore(), r = o.row, term = d.loan_terms.find(l => l.id === r.p_term), who = d.members.find(m => m.id === (r.member_id ?? NaN))?.name ?? d.borrowers.find(b => b.id === (r.p_borrower ?? term?.borrower_id))?.name ?? r.donor ?? r.name ?? r.category ?? r.title ?? ''
  const what: Record<string, Key> = { tax_payments: 'collect', late_tax: 'oldTax', donations: 'donations', cash_entries: 'cash', borrowers: 'borrower', members: 'members', events: 'event', categories: 'category', settings: 'settings', give_loan: 'newLoan', settle_loan: 'collectPay', undo_loan: 'deletePay', edit_loan: 'editPrincipal' }
  const sums = [r.amount, r.receipt, r.payment, r.p_amount, r.p_interest_paid, r.p_repaid, r.p_topup, r.p_principal].filter(n => +n > 0).map(n => inr(+n)).join(' + ')
  return <div className="card slim"><b>{t(o.kind === 'upload' ? 'photo' : what[o.name] ?? 'editEntry')}{o.kind === 'remove' && ` · ${t('remove')}`}{who && ` · ${who}`}{sums && ` · ${sums}`}</b><p><small>{day(new Date(o.at - new Date(o.at).getTimezoneOffset() * 60000).toISOString().slice(0, 10))}{r.remarks && ` · ${r.remarks}`}</small></p><p className="note bad">{errorText({ message: o.error })}</p>
    <div className="actions"><Confirm label={t('dropIt')} sure={t('confirmRemove')} onYes={() => api.sync.drop(o.key)} /><button onClick={() => api.sync.retry(o.key)}>{t('retry')}</button></div></div>
}
function PinForm({ me, onDone }: { me: AppUser; onDone: () => void }) {
  const [pin, setPin] = useState(''), [again, setAgain] = useState(''), [err, setErr] = useState<string>(), min = me.role === 'admin' ? 6 : 4
  return <Form label={t('save')} onSubmit={async () => {
    setErr(undefined)
    if (pin !== again) return setErr(t('pwDiffer'))
    try { await api.rpc('change_pin', { p_pin: pin }); onDone() } catch (e) { setErr(errorText(e)) }
  }}><Field label={t('newPassword')} help={t(min === 6 ? 'pinMin6' : 'pinMin4')}><input type="password" autoComplete="new-password" minLength={min} maxLength={72} required value={pin} onChange={e => setPin(e.target.value)} /></Field>
    <Field label={t('pwAgain')}><input type="password" autoComplete="new-password" required value={again} onChange={e => setAgain(e.target.value)} /></Field>
    {err && <p className="note bad" role="alert">{err}</p>}</Form>
}
function PasswordSheet({ onClose }: { onClose: () => void }) {
  const { me, toast } = useStore()
  return <Sheet title={t('changePw')} onClose={onClose}><PinForm me={me} onDone={() => { toast(t('saved')); onClose() }} /></Sheet>
}
function Login({ flip }: { flip: () => void }) {
  const [mobile, setMobile] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState<string>()
  return <div className="login"><div className="hero"><Logo /><h1>அணையான்</h1><p>{t('tagline')}</p></div><div className="card">
    <Form label={t('signIn')} onSubmit={async () => {
      setErr(undefined)
      const n = cleanMobile(mobile); if (!n) return setErr(t('badMobile'))
      try { await api.signIn(n, pw) } catch (e) { setErr(errorText(e)) }
    }}>
      <Field label={t('mobile')}><input type="tel" inputMode="numeric" autoComplete="username" required value={mobile} onChange={e => setMobile(e.target.value)} /></Field>
      <Field label={t('password')}><input type="password" autoComplete="current-password" required value={pw} onChange={e => setPw(e.target.value)} /></Field>
      {err && <p className="note bad" role="alert">{err}</p>}
    </Form><p className="hint"><small>{t('forgotHelp')}</small></p>
    <button className="lang" onClick={flip}>{getLang() ? 'English' : 'தமிழ்'}</button></div></div>
}
