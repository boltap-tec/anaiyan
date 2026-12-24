import { useState } from 'react'
import { Check, MessageCircle, Plus, Send } from 'lucide-react'
import { api } from '../api'
import { activeLoans, dueMonths, interestFor, openEvent, outstanding, pendingInterest, round2 } from '../calc'
import { day, inr, t } from '../i18n'
import { useStore } from '../store'
import type { Borrower, Ev, Loan } from '../types'
import { ShareIcon, ShareSheet, type SendKind } from './Share'
import { Avatar, Chips, Confirm, Empty, Field, Form, hit, Money, SearchBox, Sheet } from '../ui'
export function LoansPage() {
  const { d, admin } = useStore(), ev = openEvent(d), [q, setQ] = useState(''), [show, setShow] = useState<'all' | 'pending' | 'done'>('all'), [pay, setPay] = useState<Loan>(), [who, setWho] = useState<number>(), [send, setSend] = useState<Borrower>(), [add, setAdd] = useState(false)
  const person = (l: Loan) => d.borrowers.find(b => b.id === l.borrower_id)!, rate = d.settings[0].monthly_rate
  const pend = ev ? pendingInterest(d, ev) : undefined, done = ev ? d.loan_terms.filter(l => l.settled_event_id === ev.id) : []
  const list = (show === 'done' ? done : show === 'pending' ? pend?.loans ?? [] : activeLoans(d)).filter(l => hit(q, person(l).name, person(l).mobile))
  return <>
    <section className="card slim stats"><div><small>{t('onLoan')}</small><b>{inr(outstanding(d))}</b></div><div><small>{t('interestPending')}</small><b>{inr(pend?.amount ?? 0)}</b></div></section>
    {admin && ev && <button className="primary wide" onClick={() => setAdd(true)}><Plus />{t('newLoan')}</button>}{!ev && <p className="note">{t('noEventHelp')}</p>}
    <SearchBox value={q} onChange={setQ} />
    <Chips value={show} onChange={setShow} options={[['all', `${t('all')} (${activeLoans(d).length})`], ['pending', `${t('pending')} (${pend?.loans.length ?? 0})`], ['done', `${t('thisEvent')} (${done.length})`]]} />
    <ul className="list loans">{list.map(l => { const b = person(l), m = ev ? dueMonths(d, l, ev) : 0, due = round2(l.arrears + interestFor(l.principal, m, rate)), waiting = ev && !l.settled && l.event_id !== ev.id
      return <li key={l.id}><button className="who" onClick={() => setWho(b.id)}><Avatar name={b.name} /><span><b>{b.name}</b><small>{inr(l.principal)} · {day(l.start_date)} {!l.settled && t('since')}{waiting ? ` · ${t('interest')} ${inr(due)}` : l.arrears ? ` · ${t('arrears')} ${inr(l.arrears)}` : ''}</small></span></button>{((ev && !l.settled) || b.mobile) && <ShareIcon name={b.name} onClick={() => setSend(b)} />}
        {l.settled ? <span className="tag ok"><Check size={16} />{inr(l.interest_paid + l.principal_repaid)}</span> : waiting && admin ? <button className="primary small" onClick={() => setPay(l)}>{t('collectPay')}</button> : waiting ? <span className="tag">{t('pending')}</span> : null}</li> })}</ul>
    {!list.length && <Empty />}
    {pay && ev && <Settle loan={pay} who={person(pay)} ev={ev} onClose={() => setPay(undefined)} />}
    {who && <BorrowerSheet b={d.borrowers.find(b => b.id === who)!} onClose={() => setWho(undefined)} />}
    {send && <ShareSheet ev={activeLoans(d).some(l => l.borrower_id === send.id) ? ev : undefined} who={send} borrowerId={send.id} onClose={() => setSend(undefined)} />}
    {add && ev && <NewLoan ev={ev} onClose={() => setAdd(false)} />}
  </>
}
function Settle({ loan: l, who, ev, onClose }: { loan: Loan; who: Borrower; ev: Ev; onClose: () => void }) {
  const { d, act } = useStore(), rate = d.settings[0].monthly_rate, first = dueMonths(d, l, ev), dueFor = (m: number) => round2(l.arrears + interestFor(l.principal, m, rate))
  const [mode, setMode] = useState<'interest' | 'part' | 'full'>('interest'), [months, setMonths] = useState(String(first)), [paid, setPaid] = useState(String(dueFor(first))), [part, setPart] = useState(''), [top, setTop] = useState(''), [on, setOn] = useState(ev.event_date)
  const due = dueFor(+months), repaid = mode === 'full' ? l.principal : mode === 'part' ? +part : 0, topup = mode === 'full' ? 0 : +top
  const left = l.principal - repaid + topup, net = round2(+paid + repaid - topup), short = round2(due - +paid)
  return <Sheet title={who.name} onClose={onClose}><Form label={t('save')} onSubmit={async () => { if (await act(() => api.rpc('settle_loan', { p_term: l.id, p_event: ev.id, p_months: +months, p_interest_paid: +paid, p_repaid: repaid, p_topup: topup, p_date: on }))) onClose() }}>
    <p>{inr(l.principal)} × {rate}% × <input className="mini" aria-label={t('months')} type="number" min={0} step={1} required value={months} onChange={e => { setMonths(e.target.value); setPaid(String(dueFor(+e.target.value))) }} /> {t('months')} = <b>{inr(interestFor(l.principal, +months, rate))}</b>{l.arrears > 0 && <><br />+ {t('arrears')}: <b>{inr(l.arrears)}</b></>}</p>
    <Chips value={mode} onChange={setMode} options={[['interest', t('interestOnly')], ['part', t('partRepay')], ['full', t('fullRepay')]]} />
    <div className="two"><Field label={t('interestNow')}><Money required max={due} value={paid} onChange={setPaid} /></Field><Field label={t('date')}><input type="date" required min={l.start_date} value={on} onChange={e => setOn(e.target.value)} /></Field></div>
    {mode === 'part' && <Field label={t('repayNow')}><Money required autoFocus max={l.principal} value={part} onChange={setPart} /></Field>}
    {mode !== 'full' && <Field label={t('topup')}><Money value={top} onChange={setTop} /></Field>}
    <dl className="result"><div className="main"><dt>{t(net < 0 ? 'cashOut' : 'cashIn')}</dt><dd>{inr(Math.abs(net))}</dd></div><div><dt>{t('newBalance')}</dt><dd>{left > 0 ? inr(left) : t('loanClosed')}</dd></div>{short > 0 && <div><dt>{t('carried')}</dt><dd>{inr(short)}</dd></div>}</dl>
  </Form></Sheet>
}
function BorrowerSheet({ b, onClose }: { b: Borrower; onClose: () => void }) {
  const { d, admin, act } = useStore(), ev = openEvent(d), [send, setSend] = useState<SendKind>(), [edit, setEdit] = useState(false), [fix, setFix] = useState<number>(), [mobile, setMobile] = useState(b.mobile ?? ''), [name, setName] = useState(b.name), [mem, setMem] = useState(String(b.member_id ?? ''))
  const terms = d.loan_terms.filter(l => l.borrower_id === b.id).sort((x, y) => y.start_date.localeCompare(x.start_date) || y.id - x.id), running = terms.some(l => !l.settled), title = (id: number | null) => d.events.find(e => e.id === id)?.title
  const canUndo = (l: Loan) => admin && ev && (l.settled ? l.settled_event_id === ev.id && !d.loan_terms.some(x => x.parent_id === l.id && x.settled) : l.event_id === ev.id && !l.parent_id)
  // a payment taken in the open event was worked out on the old principal, so that must be undone first
  const mustUndo = (l: Loan) => !!l.parent_id && l.event_id === ev?.id
  return <Sheet title={b.name} onClose={onClose}>
    <div className="sends">{ev && running && <button className="wa" onClick={() => setSend('picture')}><MessageCircle />{t('share')}</button>}{b.mobile && <button className="wa" onClick={() => setSend('direct')}><Send />{t('directMessage')}</button>}</div>
    {send && <ShareSheet ev={running ? ev : undefined} who={b} borrowerId={b.id} start={send} onClose={() => setSend(undefined)} />}
    {edit ? <Form label={t('save')} onSubmit={async () => { if (await act(() => api.update('borrowers', { id: b.id }, { name: name.trim(), mobile: mobile.trim() || null, member_id: mem ? +mem : null }))) setEdit(false) }}>
      <Field label={t('name')}><input required value={name} onChange={e => setName(e.target.value)} /></Field><Field label={t('mobile')}><input type="tel" value={mobile} onChange={e => setMobile(e.target.value)} /></Field>
      <Field label={t('linkedMember')}><select value={mem} onChange={e => setMem(e.target.value)}><option value="">{t('none')}</option>{d.members.filter(m => m.kind === 'member').map(m => <option key={m.id} value={m.id}>{m.code} {m.name}</option>)}</select></Field></Form>
      : <div className="row"><span>{b.mobile ?? t('noMobile')}{b.member_id && ` · ${d.members.find(m => m.id === b.member_id)?.code}`}</span>{admin && <button onClick={() => setEdit(true)}>{t('edit')}</button>}</div>}
    <ol className="time">{terms.map(l => <li key={l.id} className={l.settled ? '' : 'now'}><b>{inr(l.principal)}</b> <small>{title(l.event_id)}{l.settled_event_id && ` → ${title(l.settled_event_id)}`}</small>
      {l.settled && <p>{t('interest')} {inr(l.interest_paid)}{l.months != null && ` (${l.months} ${t('months')})`}{l.principal_repaid > 0 && ` · ${t('repaid')} ${inr(l.principal_repaid)}`}{l.topup > 0 && ` · ${t('topup')} ${inr(l.topup)}`}</p>}
      {admin && !l.settled && (mustUndo(l) ? <p><small>{t('principalUndo')}</small></p> : fix === l.id ? <EditPrincipal loan={l} onClose={() => setFix(undefined)} /> : <button onClick={() => setFix(l.id)}>{t('editPrincipal')}</button>)}
      {canUndo(l) && <Confirm label={t('undo')} sure={t('confirmUndo')} onYes={() => act(() => api.rpc('undo_loan', { p_term: l.id }))} />}</li>)}</ol>
  </Sheet>
}
function EditPrincipal({ loan: l, onClose }: { loan: Loan; onClose: () => void }) {
  const { act } = useStore(), [v, setV] = useState(String(l.principal))
  return <Form label={t('save')} extra={<button type="button" onClick={onClose}>{t('cancel')}</button>} onSubmit={async () => { if (await act(() => api.rpc('edit_loan', { p_term: l.id, p_principal: +v }))) onClose() }}>
    <Field label={t('principal')} help={t('principalHelp')}><Money required autoFocus min={0.01} value={v} onChange={setV} /></Field></Form>
}
function NewLoan({ ev, onClose }: { ev: Ev; onClose: () => void }) {
  const { d, act } = useStore(), [who, setWho] = useState(''), [name, setName] = useState(''), [mobile, setMobile] = useState(''), [amount, setAmount] = useState(''), [on, setOn] = useState(ev.event_date)
  return <Sheet title={t('newLoan')} onClose={onClose}><Form label={t('save')} onSubmit={async () => { if (await act(async () => {
    // if the loan step failed after the person was saved, reuse that person on retry
    const found = d.borrowers.find(b => b.name === name.trim()), id = who !== 'new' ? +who : (found ?? await api.insert('borrowers', { name: name.trim(), mobile: mobile.trim() || null })).id
    await api.rpc('give_loan', { p_event: ev.id, p_borrower: id, p_amount: +amount, p_date: on })
  })) onClose() }}>
    <Field label={t('borrower')}><select required value={who} onChange={e => setWho(e.target.value)}><option value="" /><option value="new">＋ {t('newBorrower')}</option>{[...d.borrowers].sort((a, b) => a.name.localeCompare(b.name, 'ta')).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
    {who === 'new' && <div className="two"><Field label={t('name')}><input required value={name} onChange={e => setName(e.target.value)} /></Field><Field label={t('mobile')}><input type="tel" value={mobile} onChange={e => setMobile(e.target.value)} /></Field></div>}
    <div className="two"><Field label={t('loanAmount')}><Money required value={amount} onChange={setAmount} /></Field><Field label={t('date')}><input type="date" required value={on} onChange={e => setOn(e.target.value)} /></Field></div>
  </Form></Sheet>
}
