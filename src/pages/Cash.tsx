import { useState } from 'react'
import { Plus, Paperclip, Pencil, ReceiptText } from 'lucide-react'
import { api } from '../api'
import { cashInHand, cleanMobile, eventBook, eventFlow, openEvent, openingCashFor, round2, sortedEvents } from '../calc'
import { day, inr, t } from '../i18n'
import { useStore } from '../store'
import type { Cash, Ev } from '../types'
import { Summary, Tiles } from './Summary'
import { Bar, Chips, Confirm, Empty, Field, Form, Money, PhotoInput, PhotoSheet, Sheet, isMe } from '../ui'
export function CashPage() {
  const { d, admin } = useStore(), events = sortedEvents(d).reverse(), [id, setId] = useState((openEvent(d) ?? events[0])?.id), [edit, setEdit] = useState<Cash | 'new'>(), [fix, setFix] = useState(false), [bill, setBill] = useState<Cash>()
  const ev = d.events.find(e => e.id === id); if (!ev) return <Empty text={t('noEvent')} />
  const f = eventFlow(d, ev), book = eventBook(d, ev), start = book.opening, can = admin && !ev.closed, rows = d.cash_entries.filter(c => c.event_id === ev.id).sort((a, b) => b.entry_date.localeCompare(a.entry_date) || b.id - a.id)
  const auto = ([['taxCollected', f.tax], ['donations', f.donated], ['interestPaid', f.interest], ['loanRepaid', f.repaid], ['loanGiven', -f.lent]] as const).filter(x => x[1])
  return <>
    <section className="card slim"><div className="row"><select aria-label={t('event')} value={ev.id} onChange={e => setId(+e.target.value)}>{events.map(e => <option key={e.id} value={e.id}>{e.title} · {t(e.legacy ? 'history' : e.closed ? 'closed' : 'open')}</option>)}</select><span><small>{t('cashInHand')}</small> <b>{inr(cashInHand(d))}</b></span></div>
      <div className="stats three"><div><small>{t('receipt')}</small><b className="in">{inr(f.receipts)}</b></div><div><small>{t('payment')}</small><b className="out">{inr(f.payments)}</b></div><div><small>{t('net')}</small><b>{inr(f.net)}</b></div></div>
      {start != null && <div className="row"><span><small>{t('openingBalance')}</small> <b>{inr(start)}</b></span>{can && <button onClick={() => setFix(true)}>{t('fixOpening')}</button>}</div>}</section>
    {book.income.length + book.expense.length > 0 && <Summary id="cash" title={t('byCategory')} shut>
      {rows.length > 0 && <Tiles list={[[t('billsKept'), `${rows.filter(c => c.attachment_path || c.legacy_attachment).length} / ${rows.length}`, undefined, t('entries')]]} />}
      {([['payment', 'out', book.expense, book.payments], ['receipt', 'in', book.income, book.receipts]] as const).map(([k, tone, groups, sum]) => groups.length > 0 && <div key={k} className={'cats ' + tone}><h3 className={tone}>{t(k)} · {inr(sum)}</h3>{groups.map(g => <div key={g.name}><div className="row"><span>{g.auto ? t(g.auto) : g.name} <small>{g.lines.length}</small></span><b>{inr(g.total)}</b></div><Bar part={g.total} whole={sum} /></div>)}</div>)}</Summary>}
    {ev.legacy && <p className="note">{t('oldNote')}</p>}{can && <button className="primary wide" onClick={() => setEdit('new')}><Plus />{t('addEntry')}</button>}
    <ul className="list">{auto.map(([k, v]) => <li key={k}><span className="who"><span><b>{t(k)}</b><small>{t('auto')}</small></span></span><b className={v > 0 ? 'in' : 'out'}>{inr(v)}</b></li>)}
      {rows.map(c => <li key={c.id}><button className="who" onClick={() => setEdit(c)}><span><b>{c.category}</b><small>{day(c.entry_date)}{c.remarks && ` · ${c.remarks}`}{c.spent_by && ` · ${c.spent_by}`}</small></span></button>{c.attachment_path ? <button className="small billbtn" onClick={() => setBill(c)} aria-label={`${t('viewBill')} ${c.category}`}><ReceiptText size={18} />{t('bill')}</button> : c.legacy_attachment && <span title={t('oldBill')}><Paperclip size={16} aria-label={t('oldBill')} /></span>}<b className={c.receipt ? 'in' : 'out'}>{inr(c.receipt - c.payment)}</b>{can && <button className="icon" title={t('editDelete')} aria-label={`${t('editDelete')} ${c.category}`} onClick={() => setEdit(c)}><Pencil size={18} /></button>}</li>)}</ul>
    {!rows.length && !auto.length && <Empty />}
    {edit && <EntrySheet key={edit === 'new' ? 0 : edit.id} c={edit === 'new' ? undefined : edit} ev={ev} can={can} onClose={() => setEdit(undefined)} />}
    {bill && <PhotoSheet title={`${bill.category} · ${inr(bill.receipt || bill.payment)}`} path={bill.attachment_path!} onClose={() => setBill(undefined)} />}
    {fix && start != null && <OpeningSheet ev={ev} start={start} onClose={() => setFix(false)} />}
  </>
}
function OpeningSheet({ ev, start, onClose }: { ev: Ev; start: number; onClose: () => void }) {
  const { d, act } = useStore(), [v, setV] = useState(String(start)), diff = round2(+v - start)
  return <Sheet title={t('fixOpening')} onClose={onClose}><Form label={t('save')} extra={<button type="button" onClick={onClose}>{t('cancel')}</button>} onSubmit={async () => { if (await act(() => api.update('settings', { id: 1 }, { opening_cash: openingCashFor(d, ev, +v) }))) onClose() }}>
    <Field label={`${t('openingBalance')} · ${ev.title}`} help={t('fixOpeningHelp')}><Money required autoFocus value={v} onChange={setV} /></Field>
    <dl className="result"><div><dt>{t('difference')}</dt><dd>{inr(diff)}</dd></div><div className="main"><dt>{t('cashInHand')}</dt><dd>{inr(round2(cashInHand(d) + diff))}</dd></div></dl></Form></Sheet>
}
const OWN = '__own__'   // the "type your own" choice in the category list
function EntrySheet({ c, ev, can, onClose }: { c?: Cash; ev: Ev; can: boolean; onClose: () => void }) {
  const { d, act, me } = useStore(), [kind, setKind] = useState<'payment' | 'receipt'>(c?.receipt ? 'receipt' : 'payment'), [cat, setCat] = useState(c?.category ?? ''), [own, setOwn] = useState(''), [amt, setAmt] = useState(c ? String(c.receipt || c.payment) : ''), [on, setOn] = useState(c?.entry_date ?? ev.event_date), [rem, setRem] = useState(c?.remarks ?? ''), [bill, setBill] = useState(c?.attachment_path ?? null), [big, setBig] = useState(false)
  // a new entry starts with the person signed in; an earlier entry without a name is never given one by itself
  const [by, setBy] = useState(c ? c.spent_by ?? '' : me.name ?? d.members.find(m => isMe(me, m))?.name ?? ''), [phone, setPhone] = useState(c ? c.spent_mobile ?? '' : me.mobile)
  const typeName = (v: string) => { setBy(v); const m = d.members.filter(m => m.active && m.name === v.trim()), n = m.length === 1 && cleanMobile(m[0].mobile ?? ''); if (n) setPhone(n) }
  if (!can && c) return <Sheet title={c.category} onClose={onClose}><p className="big">{inr(c.receipt - c.payment)}</p><p>{day(c.entry_date)}</p>{c.remarks && <p>{c.remarks}</p>}{(c.spent_by || c.spent_mobile) && <p>{t(c.receipt ? 'receivedBy' : 'spentBy')}: {[c.spent_by, c.spent_mobile].filter(Boolean).join(' · ')}</p>}{c.legacy_attachment && <p className="note">{t('oldBill')}</p>}{bill && <button className="primary wide" onClick={() => setBig(true)}><ReceiptText size={18} />{t('viewBill')}</button>}{big && bill && <PhotoSheet title={t('bill')} path={bill} onClose={() => setBig(false)} />}</Sheet>
  // a bill added to an entry that already exists is stored at once: closing the sheet without Save must not lose it
  // A typed name is saved as a category first, so it is in the list next time. A name that already exists is reused.
  const category = async () => {
    if (cat !== OWN) return cat
    const name = own.trim().replace(/\s+/g, ' '), old = d.categories.find(x => x.name.toLowerCase() === name.toLowerCase())
    if (old?.system) throw new Error('duplicate key')
    if (old) return old.name
    try { await api.insert('categories', { name, kind }) } catch (e: any) { if (e?.code !== '23505') throw e }   // already added by an earlier try or another admin
    return name
  }
  return <Sheet title={t(c ? 'editEntry' : 'addEntry')} onClose={onClose}><Form label={t('save')} extra={c && <Confirm label={t('remove')} sure={t('confirmRemove')} onYes={async () => { if (await act(() => api.remove('cash_entries', { id: c.id }))) onClose() }} />}
    onSubmit={async () => { const save = async () => { const spent_mobile = phone.trim() ? cleanMobile(phone) : null; if (phone.trim() && !spent_mobile) throw new Error(t('badMobile')); const row = { event_id: ev.id, category: await category(), entry_date: on, receipt: kind === 'receipt' ? +amt : 0, payment: kind === 'payment' ? +amt : 0, remarks: rem.trim() || null, attachment_path: bill, spent_by: by.trim() || null, spent_mobile }; return c ? api.update('cash_entries', { id: c.id }, row) : api.insert('cash_entries', row) }; if (await act(save)) onClose() }}>
    <Chips value={kind} onChange={k => { setKind(k); setCat('') }} options={[['payment', t('payment')], ['receipt', t('receipt')]]} />
    <Field label={t('category')}><select required value={cat} onChange={e => setCat(e.target.value)}><option value="" />{d.categories.filter(x => (x.kind === kind && !x.system) || x.name === cat).map(x => <option key={x.name}>{x.name}</option>)}<option value={OWN}>{t('ownCategory')}</option></select></Field>
    {cat === OWN && <Field label={t('newCategory')}><input required autoFocus maxLength={60} pattern=".*\S.*" value={own} onChange={e => setOwn(e.target.value)} /></Field>}
    <div className="two"><Field label={t('amount')}><Money required value={amt} onChange={setAmt} /></Field><Field label={t('date')}><input type="date" required value={on} onChange={e => setOn(e.target.value)} /></Field></div>
    <Field label={t('remarks')}><input value={rem} onChange={e => setRem(e.target.value)} /></Field><PhotoInput label={t('bill')} path={bill} saves={!!c} onPath={async p => { if (c) await api.update('cash_entries', { id: c.id }, { attachment_path: p }); setBill(p) }} />
    <div className="two"><Field label={t(kind === 'receipt' ? 'receivedBy' : 'spentBy')}><input required={!c} pattern=".*\S.*" maxLength={80} list="people" value={by} onChange={e => typeName(e.target.value)} /></Field><Field label={t('mobile')} help={t('spenderHelp')}><input type="tel" value={phone} onChange={e => setPhone(e.target.value)} /></Field></div>
    <datalist id="people">{[...new Set(d.members.filter(m => m.active && m.kind === 'member').map(m => m.name))].map(n => <option key={n} value={n} />)}</datalist></Form></Sheet>
}
