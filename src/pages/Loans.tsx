import { useState } from 'react'
import { Check, MessageCircle, Pencil, Plus, Send } from 'lucide-react'
import { api } from '../api'
import { activeLoans, dueMonths, interestFor, loanBook, loansInOrder, openEvent, outstanding, pendingInterest, round2 } from '../calc'
import { day, inr, t } from '../i18n'
import { useStore } from '../store'
import type { Borrower, Data, Ev, Loan } from '../types'
import { OrderButton } from './Order'
import { ShareIcon, ShareSheet, type SendKind } from './Share'
import { Counts, loanTiles, Summary, Tiles } from './Summary'
import { Avatar, Chips, Confirm, Empty, Field, Form, hit, Money, SearchBox, Sheet, usePerson } from '../ui'
type Mode = 'interest' | 'part' | 'renew' | 'full'
let usual: Mode = 'interest'   // at a big event everyone returns and takes again, so the last choice is offered first
/** The entry of the open event behind this loan that can still be changed: the payment that made it, or the new loan itself. */
function editable(d: Data, ev: Ev | undefined, l: Loan) {
  const e = !l.settled && l.event_id === ev?.id && l.parent_id ? d.loan_terms.find(x => x.id === l.parent_id)! : l
  return ev && (e.settled ? e.settled_event_id === ev.id && !d.loan_terms.some(x => x.parent_id === e.id && x.settled) : e.event_id === ev.id && !e.parent_id) ? e : undefined
}
/** Changing an entry removes it and records it again, so every amount after it is worked out fresh. If that fails the old entry is put back. */
async function replace(old: Loan | undefined, save: () => Promise<any>, restore: () => Promise<any>) {
  if (old) await api.rpc('undo_loan', { p_term: old.id })
  try { await save() } catch (e) { if (old) await restore(); throw e }
}
const Delete = ({ loan: l, onDone }: { loan: Loan; onDone: () => void }) => { const { act } = useStore(); return <Confirm label={t(l.settled ? 'deletePay' : 'deleteLoan')} sure={t('confirmRemove')} onYes={async () => { if (await act(() => api.rpc('undo_loan', { p_term: l.id }), t('deleted'))) onDone() }} /> }
export function LoansPage() {
  const { d, admin } = useStore(), ev = openEvent(d), [q, setQ] = useState(''), [show, setShow] = useState<'all' | 'pending' | 'done'>('all'), [pay, setPay] = useState<Loan>(), [who, setWho] = useState<number>(), [send, setSend] = useState<Borrower>(), [add, setAdd] = useState(false), [again, setAgain] = useState<Loan>(), [fix, setFix] = useState<Loan>()
  const person = (l: Loan) => d.borrowers.find(b => b.id === l.borrower_id)!, rate = d.settings[0].monthly_rate
  const pend = ev ? pendingInterest(d, ev) : undefined, done = ev ? loansInOrder(d, d.loan_terms.filter(l => l.settled_event_id === ev.id)) : []
  const people = [...new Set(loansInOrder(d, [...activeLoans(d), ...done]).map(l => l.borrower_id))].map(id => ({ id, name: d.borrowers.find(b => b.id === id)!.name, note: activeLoans(d).filter(l => l.borrower_id === id).map(l => inr(l.principal)).join(' + ') }))
  const book = ev && loanBook(d, ev)
  // returned in full at this event and nothing given back yet
  const canGive = (l: Loan) => admin && ev && l.settled && l.settled_event_id === ev.id && l.principal_repaid === l.principal && !l.topup && !d.loan_terms.some(x => x.borrower_id === l.borrower_id && x.event_id === ev.id && !x.parent_id)
  const list = (show === 'done' ? done : show === 'pending' ? pend?.loans ?? [] : activeLoans(d)).filter(l => { const b = person(l), m = d.members.find(m => m.id === b.member_id); return hit(q, b.name, b.mobile, m?.name, m?.name_en, m?.code) })
  return <>
    {!book?.rows.length && <section className="card slim stats"><div><small>{t('onLoan')}</small><b>{inr(outstanding(d))}</b></div><div><small>{t('interestPending')}</small><b>{inr(pend?.amount ?? 0)}</b></div></section>}
    {book && book.rows.length > 0 && <Summary id="loans" title={`${t('loanSummary')} · ${ev!.title}`}><Tiles list={[...loanTiles(book, true), [t('interestPending'), inr(round2(pend!.amount)), 'due', `${pend!.loans.length} ${t('loans')}`]]} /><Counts book={book} /></Summary>}
    {admin && ev && <button className="primary wide" onClick={() => setAdd(true)}><Plus />{t('newLoan')}</button>}{!ev && <p className="note">{t('noEventHelp')}</p>}
    <SearchBox value={q} onChange={setQ} />
    <Chips value={show} onChange={setShow} options={[['all', `${t('all')} (${activeLoans(d).length})`], ['pending', `${t('pending')} (${pend?.loans.length ?? 0})`], ['done', `${t('thisEvent')} (${done.length})`]]} />
    <OrderButton field="loan_order" items={people} />
    <ul className="list loans">{list.map(l => { const b = person(l), m = ev ? dueMonths(d, l, ev) : 0, due = round2(l.arrears + interestFor(l.principal, m, rate)), waiting = ev && !l.settled && l.event_id !== ev.id
      return <li key={l.id}><button className="who" onClick={() => setWho(b.id)}><Avatar name={b.name} /><span><b>{b.name}</b><small>{inr(l.principal)} · {day(l.start_date)} {!l.settled && t('since')}{waiting ? ` · ${t('interest')} ${inr(due)}` : l.arrears ? ` · ${t('arrears')} ${inr(l.arrears)}` : ''}</small></span></button>{((ev && !l.settled) || b.mobile) && <ShareIcon name={b.name} onClick={() => setSend(b)} />}
        {l.settled ? <><span className="tag ok"><Check size={16} />{inr(round2(l.interest_paid + l.principal_repaid))}</span>{canGive(l) && <button className="primary small" onClick={() => setAgain(l)}>{t('giveAgain')}</button>}</> : waiting && admin ? <button className="primary small" onClick={() => setPay(l)}>{t('collectPay')}</button> : waiting ? <span className="tag">{t('pending')}</span> : null}
        {admin && editable(d, ev, l) && <button className="icon" title={t('edit')} aria-label={`${t('edit')} ${b.name}`} onClick={() => setFix(editable(d, ev, l))}><Pencil size={20} /></button>}</li> })}</ul>
    {!list.length && <Empty />}
    {pay && ev && <Settle loan={pay} who={person(pay)} ev={ev} onClose={() => setPay(undefined)} />}
    {who && <BorrowerSheet b={d.borrowers.find(b => b.id === who)!} onEdit={l => { setWho(undefined); setFix(l) }} onClose={() => setWho(undefined)} />}
    {send && <ShareSheet ev={activeLoans(d).some(l => l.borrower_id === send.id) ? ev : undefined} who={send} borrowerId={send.id} onClose={() => setSend(undefined)} />}
    {add && ev && <NewLoan ev={ev} onClose={() => setAdd(false)} />}
    {fix && ev && (fix.settled ? <Settle loan={fix} edit who={person(fix)} ev={ev} onClose={() => setFix(undefined)} /> : <NewLoan ev={ev} edit={fix} onClose={() => setFix(undefined)} />)}
    {again && ev && <NewLoan ev={ev} from={again} onClose={() => setAgain(undefined)} />}
  </>
}
function Settle({ loan: l, edit, who, ev, onClose }: { loan: Loan; edit?: boolean; who: Borrower; ev: Ev; onClose: () => void }) {
  const { d, act } = useStore(), rate = d.settings[0].monthly_rate, first = edit ? l.months ?? 0 : dueMonths(d, l, ev), whole = l.principal_repaid === l.principal, dueFor = (m: number) => round2(l.arrears + interestFor(l.principal, m, rate))
  const [mode, setMode] = useState<Mode>(!edit ? usual : whole ? l.topup ? 'renew' : 'full' : l.principal_repaid ? 'part' : 'interest'), [months, setMonths] = useState(String(first)), [paid, setPaid] = useState(String(edit ? l.interest_paid : dueFor(first))), [part, setPart] = useState(edit && !whole && l.principal_repaid ? String(l.principal_repaid) : ''), [top, setTop] = useState(edit && !whole && l.topup ? String(l.topup) : ''), [next, setNext] = useState(String(edit && whole && l.topup || l.principal)), [on, setOn] = useState(edit ? l.paid_on ?? ev.event_date : ev.event_date), by = usePerson(edit ? { by: l.paid_by, mobile: l.paid_mobile } : undefined)
  // paid in full and lent again as a loan of its own: that loan is edited by itself
  const givenApart = edit && whole && !l.topup && d.loan_terms.some(x => x.borrower_id === l.borrower_id && x.event_id === ev.id && !x.parent_id)
  const due = dueFor(+months), repaid = mode === 'full' || mode === 'renew' ? l.principal : mode === 'part' ? +part : 0, topup = mode === 'full' ? 0 : mode === 'renew' ? +next : +top
  const left = l.principal - repaid + topup, net = round2(+paid + repaid - topup), short = round2(due - +paid)
  return <Sheet title={who.name} onClose={onClose}><Form label={t('save')} extra={edit && <Delete loan={l} onDone={onClose} />} onSubmit={async () => {
    const settle = (p_months: number, p_interest_paid: number, p_repaid: number, p_topup: number, p_date: string, p: { by?: string | null; mobile?: string | null }) => api.rpc('settle_loan', { p_term: l.id, p_event: ev.id, p_months, p_interest_paid, p_repaid, p_topup, p_date, p_by: p.by ?? null, p_mobile: p.mobile ?? null })
    if (await act(async () => { const p = by.value(); return replace(edit ? l : undefined, () => settle(+months, +paid, repaid, topup, on, p), () => settle(l.months ?? 0, l.interest_paid, l.principal_repaid, l.topup, l.paid_on!, { by: l.paid_by, mobile: l.paid_mobile })) })) { if (!edit) usual = mode === 'renew' ? 'renew' : 'interest'; onClose() } }}>
    <p>{inr(l.principal)} × {rate}% × <input className="mini" aria-label={t('months')} type="number" min={0} step={1} required value={months} onChange={e => { setMonths(e.target.value); setPaid(String(dueFor(+e.target.value))) }} /> {t('months')} = <b>{inr(interestFor(l.principal, +months, rate))}</b>{l.arrears > 0 && <><br />+ {t('arrears')}: <b>{inr(l.arrears)}</b></>}</p>
    <Chips value={mode} onChange={setMode} options={[['interest', t('interestOnly')], ['part', t('partRepay')], ...(givenApart ? [] : [['renew', t('renew')] as [Mode, string]]), ['full', t('fullRepay')]]} />
    <div className="two"><Field label={t('interestNow')}><Money required max={due} value={paid} onChange={setPaid} /></Field><Field label={t('date')}><input type="date" required min={l.start_date} value={on} onChange={e => setOn(e.target.value)} /></Field></div>
    {mode === 'part' && <Field label={t('repayNow')}><Money required autoFocus max={l.principal} value={part} onChange={setPart} /></Field>}
    {mode === 'renew' && <Field label={t('loanAgain')}><Money required min={0.01} value={next} onChange={setNext} /></Field>}
    {(mode === 'interest' || mode === 'part') && <Field label={t('topup')}><Money value={top} onChange={setTop} /></Field>}
    {by.fields(t('receivedBy'))}
    <dl className="result">{mode === 'renew' && <><div><dt>{t('totalFromHim')}</dt><dd>{inr(round2(+paid + repaid))}</dd></div><div><dt>{t('loanAgain')}</dt><dd>{inr(topup)}</dd></div></>}<div className="main"><dt>{t(net < 0 ? 'cashOut' : 'cashIn')}</dt><dd>{inr(Math.abs(net))}</dd></div><div><dt>{t(mode === 'renew' ? 'loanNow' : 'newBalance')}</dt><dd>{left > 0 ? inr(left) : t('loanClosed')}</dd></div>{short > 0 && <div><dt>{t('carried')}</dt><dd>{inr(short)}</dd></div>}</dl>{edit && <small>{t('deletePayHelp')}</small>}
  </Form></Sheet>
}
function BorrowerSheet({ b, onEdit, onClose }: { b: Borrower; onEdit: (l: Loan) => void; onClose: () => void }) {
  const { d, admin, act } = useStore(), ev = openEvent(d), [send, setSend] = useState<SendKind>(), [edit, setEdit] = useState(false), [fix, setFix] = useState<number>(), [mobile, setMobile] = useState(b.mobile ?? ''), [name, setName] = useState(b.name), [mem, setMem] = useState(String(b.member_id ?? ''))
  const terms = d.loan_terms.filter(l => l.borrower_id === b.id).sort((x, y) => y.start_date.localeCompare(x.start_date) || y.id - x.id), running = terms.some(l => !l.settled), title = (id: number | null) => d.events.find(e => e.id === id)?.title
  return <Sheet title={b.name} onClose={onClose}>
    <div className="sends">{ev && running && <button className="wa" onClick={() => setSend('picture')}><MessageCircle />{t('share')}</button>}{b.mobile && <button className="wa" onClick={() => setSend('direct')}><Send />{t('directMessage')}</button>}</div>
    {send && <ShareSheet ev={running ? ev : undefined} who={b} borrowerId={b.id} start={send} onClose={() => setSend(undefined)} />}
    {edit ? <Form label={t('save')} onSubmit={async () => { if (await act(() => api.update('borrowers', { id: b.id }, { name: name.trim(), mobile: mobile.trim() || null, member_id: mem ? +mem : null }))) setEdit(false) }}>
      <Field label={t('name')}><input required value={name} onChange={e => setName(e.target.value)} /></Field><Field label={t('mobile')}><input type="tel" value={mobile} onChange={e => setMobile(e.target.value)} /></Field>
      <Field label={t('linkedMember')}><select value={mem} onChange={e => setMem(e.target.value)}><option value="">{t('none')}</option>{d.members.filter(m => m.kind === 'member').map(m => <option key={m.id} value={m.id}>{m.code} {m.name}</option>)}</select></Field></Form>
      : <div className="row"><span>{b.mobile ?? t('noMobile')}{b.member_id && ` · ${d.members.find(m => m.id === b.member_id)?.code}`}</span>{admin && <button onClick={() => setEdit(true)}>{t('edit')}</button>}</div>}
    <ol className="time">{terms.map(l => <li key={l.id} className={l.settled ? '' : 'now'}><b>{inr(l.principal)}</b> <small>{title(l.event_id)}{l.settled_event_id && ` → ${title(l.settled_event_id)}`}{l.given_by && ` · ${t('givenBy')}: ${l.given_by}`}</small>
      {l.settled && <p>{t('interest')} {inr(l.interest_paid)}{l.months != null && ` (${l.months} ${t('months')})`}{l.principal_repaid > 0 && ` · ${t('repaid')} ${inr(l.principal_repaid)}`}{l.topup > 0 && ` · ${t(l.principal_repaid === l.principal ? 'stRenewed' : 'topup')} ${inr(l.topup)}`}{l.paid_by && ` · ${t('receivedBy')}: ${l.paid_by}`}</p>}
      {admin && (editable(d, ev, l) ? !terms.some(x => x.parent_id === l.id) && <button onClick={() => onEdit(editable(d, ev, l)!)}><Pencil size={16} /> {t('editDelete')}</button>
        : !l.settled && (fix === l.id ? <EditPrincipal loan={l} onClose={() => setFix(undefined)} /> : <button onClick={() => setFix(l.id)}>{t('editPrincipal')}</button>))}</li>)}</ol>
  </Sheet>
}
function EditPrincipal({ loan: l, onClose }: { loan: Loan; onClose: () => void }) {
  const { act } = useStore(), [v, setV] = useState(String(l.principal))
  return <Form label={t('save')} extra={<button type="button" onClick={onClose}>{t('cancel')}</button>} onSubmit={async () => { if (await act(() => api.rpc('edit_loan', { p_term: l.id, p_principal: +v }))) onClose() }}>
    <Field label={t('principal')} help={t('principalHelp')}><Money required autoFocus min={0.01} value={v} onChange={setV} /></Field></Form>
}
function NewLoan({ ev, from: again, edit, onClose }: { ev: Ev; from?: Loan; edit?: Loan; onClose: () => void }) {
  const from = edit ?? again, { d, act } = useStore(), [who, setWho] = useState(String(from?.borrower_id ?? '')), [name, setName] = useState(''), [mobile, setMobile] = useState(''), [amount, setAmount] = useState(String(from?.principal ?? '')), [on, setOn] = useState(edit?.start_date ?? ev.event_date), by = usePerson(edit && { by: edit.given_by, mobile: edit.given_mobile })
  return <Sheet title={t(edit ? 'editLoan' : from ? 'loanAgain' : 'newLoan')} onClose={onClose}><Form label={t('save')} extra={edit && <Delete loan={edit} onDone={onClose} />} onSubmit={async () => { if (await act(async () => {
    const p = by.value()
    // if the loan step failed after the person was saved, reuse that person on retry
    const found = d.borrowers.find(b => b.name === name.trim()), id = who !== 'new' ? +who : (found ?? await api.insert('borrowers', { name: name.trim(), mobile: mobile.trim() || null })).id
    const give = (p_borrower: number, p_amount: number, p_date: string, p: { by?: string | null; mobile?: string | null }) => api.rpc('give_loan', { p_event: ev.id, p_borrower, p_amount, p_date, p_by: p.by ?? null, p_mobile: p.mobile ?? null })
    await replace(edit, () => give(id, +amount, on, p), () => give(edit!.borrower_id, edit!.principal, edit!.start_date, { by: edit!.given_by, mobile: edit!.given_mobile }))
  })) onClose() }}>
    <Field label={t('borrower')}><select required value={who} onChange={e => setWho(e.target.value)}><option value="" /><option value="new">＋ {t('newBorrower')}</option>{[...d.borrowers].sort((a, b) => a.name.localeCompare(b.name, 'ta')).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></Field>
    {who === 'new' && <div className="two"><Field label={t('name')}><input required value={name} onChange={e => setName(e.target.value)} /></Field><Field label={t('mobile')}><input type="tel" value={mobile} onChange={e => setMobile(e.target.value)} /></Field></div>}
    <div className="two"><Field label={t('loanAmount')}><Money required value={amount} onChange={setAmount} /></Field><Field label={t('date')}><input type="date" required value={on} onChange={e => setOn(e.target.value)} /></Field></div>
    {by.fields(t('givenBy'))}
  </Form></Sheet>
}
