import { useState } from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown, Download, Printer, ReceiptText, Share2 } from 'lucide-react'
import { activeLoans, cashInHand, dueMonths, eventBook, eventFlow, interestFor, loanBook, openEvent, outstanding, pendingInterest, pendingTaxByEvent, round2, sortedEvents, taxRows, type Group, type LoanStatus } from '../calc'
import { day, inr, t, type Key } from '../i18n'
import { useStore } from '../store'
import type { Ev } from '../types'
import { drawSummary, type Summary } from '../card'
import { LateTaxSheet } from './LateTax'
import { PictureSheet } from './Share'
import { Bar, Chips, Empty, PhotoSheet } from '../ui'
type Cell = string | number
type Kind = 'summary' | 'events' | 'donations' | 'tax' | 'taxAll' | 'loans' | 'phones'
const titles: Record<Kind, Key> = { summary: 'summary', events: 'eventWise', donations: 'donations', tax: 'pendingTax', taxAll: 'pendingTaxAll', loans: 'loanList', phones: 'phoneList' }
const inApp = navigator.userAgent.includes('AnaiyanApp')   // Android's web view cannot print or save files
const statusKey: Record<LoanStatus, Key> = { renewed: 'stRenewed', closed: 'stClosed', part: 'stPart', interest: 'stInterest', topup: 'stTopup', new: 'stNew', pending: 'stPending' }
const label = (g: Group) => g.auto ? t(g.auto) : g.name
export function ReportsPage() {
  const { d, admin } = useStore(), events = sortedEvents(d).reverse(), [id, setId] = useState((openEvent(d) ?? events[0])?.id), [kind, setKind] = useState<Kind>('summary'), [open, setOpen] = useState<string[]>([]), [late, setLate] = useState<{ ev: Ev; id: number }>(), [send, setSend] = useState(false)
  const ev = d.events.find(e => e.id === id); if (!ev) return <Empty text={t('noEvent')} />
  const book = eventBook(d, ev), lb = ev.legacy ? undefined : loanBook(d, ev), cur = !ev.closed, owed = pendingTaxByEvent(d), keys = [...book.income.map(g => 'in' + g.name), ...book.expense.map(g => 'out' + g.name), ...(lb?.rows.length ? ['loans'] : [])]
  const sum = (n: number[]) => round2(n.reduce((a, b) => a + b, 0)), cell = (v: Cell) => typeof v === 'number' ? inr(v) : v
  // Imported events have no known cash at start, so only income minus expense can be shown for them.
  const left = book.closing ?? book.net, inHand = round2((book.opening ?? 0) + book.receipts), netLabel: Key = book.closing == null ? 'net' : cur && book.closing === cashInHand(d) ? 'cashInHand' : 'closingCash', working = `${inr(inHand)} − ${inr(book.payments)}`
  let head: string[], rows: Cell[][], total: Cell[] | undefined, phoneCol = -1
  if (kind === 'summary') {
    const flat = (g: Group, side: 0 | 1): Cell[][] => g.lines.map(l => [t(side ? 'payment' : 'receipt'), label(g), [l.name, l.note].filter(Boolean).join(' · '), l.date, side ? 0 : l.amount, side ? l.amount : 0])
    head = [t('type'), t('category'), t('details'), t('date'), t('receipt'), t('payment')]; rows = [...book.income.flatMap(g => flat(g, 0)), ...book.expense.flatMap(g => flat(g, 1))]; total = [t('total'), '', '', '', book.receipts, book.payments]
  } else if (kind === 'events') { head = [t('event'), t('receipt'), t('payment'), t('net'), t('closingCash')]; rows = events.map(e => { const b = eventBook(d, e); return [e.title, b.receipts, b.payments, b.net, b.closing ?? ''] }) }
  else if (kind === 'donations') { const r = d.donations.filter(x => x.event_id === ev.id).sort((a, b) => a.donated_on.localeCompare(b.donated_on) || a.id - b.id); phoneCol = 1; head = [t('donor'), t('mobile'), t('date'), t('remarks'), t('amount')]; rows = r.map(x => [x.donor, x.mobile ?? '', day(x.donated_on), x.remarks ?? '', x.amount]); total = [t('total'), '', '', '', sum(r.map(x => x.amount))] }
  else if (kind === 'tax') { const r = taxRows(d, ev).filter(x => x.due > 0); phoneCol = 2; head = [t('code'), t('name'), t('mobile'), t('pending')]; rows = r.map(x => [x.member.code, x.member.name, x.member.mobile ?? '', x.due]); total = [t('total'), '', '', sum(r.map(x => x.due))] }
  else if (kind === 'taxAll') { head = [t('event'), t('code'), t('name'), t('mobile'), t('pending')]; rows = owed.flatMap(g => g.rows.map(x => [g.ev.title, x.member.code, x.member.name, x.member.mobile ?? '', x.due])); total = [t('total'), '', '', '', sum(owed.map(g => g.total))] }
  else if (kind === 'phones') { head = [t('code'), t('name'), t('mobile')]; rows = d.members.filter(m => m.active && m.kind === 'member').sort((a, b) => a.code.localeCompare(b.code)).map(m => [m.code, m.name, m.mobile ?? t('noMobile')]) }
  else { const r = activeLoans(d).map(l => ({ l, b: d.borrowers.find(b => b.id === l.borrower_id)!, due: cur ? round2(l.arrears + interestFor(l.principal, dueMonths(d, l, ev), d.settings[0].monthly_rate)) : l.arrears })); phoneCol = 1; head = [t('borrower'), t('mobile'), t('loanAmount'), t('interestDue')]; rows = r.map(x => [x.b.name, x.b.mobile ?? '', x.l.principal, x.due]); total = [t('total'), '', outstanding(d), sum(r.map(x => x.due))] }
  const byEvent = kind !== 'events' && kind !== 'phones' && kind !== 'taxAll', name = byEvent ? `${ev.title}-${kind}` : kind
  const brief = (title: Key, gs: Group[], n: number) => ['', `*${t(title)}: ${inr(n)}*`, ...gs.map(g => `${label(g)}: ${inr(g.total)}`)]
  const text = [`*${d.settings[0].fund_name} · ${byEvent ? ev.title : t(titles[kind])}*`, ...(kind === 'summary'
    ? [...(book.opening != null ? [`${t('openingBalance')}: ${inr(book.opening)}`] : []), ...brief('receipt', book.income, book.receipts), ...brief('payment', book.expense, book.payments), '', `${t('net')}: ${inr(book.net)}`, ...(book.closing != null ? [`*${t(netLabel)}: ${inr(book.closing)}*`] : []), ...(lb?.rows.length ? ['', `*${t('loanSummary')}*`, ...loanLines(lb, cur).map(([k, n]) => `${t(k)}: ${inr(n)}`)] : [])]
    : kind === 'events' ? rows.map(r => `${r[0]}: ${t('receipt')} ${cell(r[1])}, ${t('payment')} ${cell(r[2])}, ${t('net')} ${cell(r[3])}`)
    : kind === 'taxAll' ? [...owed.flatMap(g => ['', `*${g.ev.title} (${g.rows.length}): ${inr(g.total)}*`, ...g.rows.map(x => `${x.member.code}  ${x.member.name}  ${inr(x.due)}`)]), '', `*${t('total')}: ${inr(sum(owed.map(g => g.total)))}*`]
    : [...rows, ...(total ? [total] : [])].map(r => r.filter((v, i) => i !== phoneCol && v !== '' && v !== 0).map(cell).join('  ')))].join('\n')
  const side = (title: Key, gs: Group[], sum: number, start?: number) => ({ title: t(title), rows: [...(start != null ? [{ label: t('openingBalance'), value: inr(start) }] : []), ...gs.map(g => ({ label: label(g), value: inr(g.total), part: g.total / sum }))], total: inr(round2(sum + (start ?? 0))) })
  const sheet = (): Summary => ({ fund: d.settings[0].fund_name, title: `${ev.title} · ${day(ev.event_date)}`, totalLabel: t('total'), income: side('receipt', book.income, book.receipts, book.opening), expense: side('payment', book.expense, book.payments), netLabel: t(netLabel), working, net: inr(left) })
  const csv = () => { const esc = (v: Cell) => typeof v === 'number' ? v : `"${(/^[=+\-@]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`, a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + [head, ...rows, ...(total ? [total] : [])].map(r => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `${name}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  const paper = () => { if (kind === 'summary') flushSync(() => setOpen(keys)); print() }   // closed sections would be missing on paper
  const allOpen = keys.every(k => open.includes(k)), flip = (k: string) => setOpen(o => o.includes(k) ? o.filter(x => x !== k) : [...o, k])
  return <><div className="noprint">{byEvent && <section className="card slim"><select aria-label={t('event')} value={ev.id} onChange={e => setId(+e.target.value)}>{events.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}</select></section>}
    <Chips value={kind} onChange={setKind} options={(Object.keys(titles) as Kind[]).map(k => [k, t(titles[k])])} />
    <div className="btns">{kind === 'summary' ? <button onClick={() => setSend(true)}><Share2 size={18} />{t('share')}</button> : <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(text)}`}><Share2 size={18} />{t('share')}</a>}{!inApp && <><button onClick={paper}><Printer size={18} />{t('print')}</button><button onClick={csv}><Download size={18} />{t('download')}</button></>}</div></div>
    <section className="card report"><header className="rephead"><img src="/icon.svg" alt="" /><div><h2>{d.settings[0].fund_name}</h2><p>{byEvent && `${ev.title} · ${day(ev.event_date)} · `}{t(titles[kind])}</p></div></header>
      {kind === 'summary' ? <>
        {ev.legacy && <p className="note">{t('oldNote')}</p>}
        <div className="ledger"><Side title="receipt" id="in" groups={book.income} sum={book.receipts} opening={book.opening} open={open} flip={flip} /><Side title="payment" id="out" groups={book.expense} sum={book.payments} open={open} flip={flip} />
          <div className="left"><span><b>{t(netLabel)}</b><small>{working}</small></span><strong>{inr(left)}</strong></div></div>
        {keys.length > 0 && <button className="noprint wide gap" onClick={() => setOpen(allOpen ? [] : keys)}>{t(allOpen ? 'hideDetails' : 'showDetails')}</button>}
        {lb && lb.rows.length > 0 && <LoanSummary book={lb} cur={cur} on={open.includes('loans')} flip={() => flip('loans')} />}
        {!ev.legacy && <Extra ev={ev} />}</>
      : !rows.length ? <Empty /> : kind === 'taxAll' ? <>
        <dl className="result">{owed.map(g => <div key={g.ev.id}><dt>{g.ev.title} ({g.rows.length})</dt><dd>{inr(g.total)}</dd></div>)}<div className="main"><dt>{t('total')}</dt><dd>{inr(sum(owed.map(g => g.total)))}</dd></div></dl>
        {owed.map(g => <section key={g.ev.id} className="side"><div className="row"><h2>{g.ev.title} <small>{day(g.ev.event_date)}</small></h2><b>{inr(g.total)}</b></div>
          <div className="scroll"><table><thead><tr><th>{t('name')}</th><th className="right">{t('pending')}</th>{admin && g.ev.closed && <th className="noprint" />}</tr></thead><tbody>{g.rows.map(x => <tr key={x.member.id}><td>{x.member.name}<small className="line">{x.member.code} · {x.member.mobile ?? t('noMobile')}</small></td><td className="num right">{inr(x.due)}</td>{admin && g.ev.closed && <td className="noprint right"><button className="primary small" aria-label={`${t('collectOld')} ${x.member.name} ${g.ev.title}`} onClick={() => setLate({ ev: g.ev, id: x.member.id })}>{t('collectOld')}</button></td>}</tr>)}</tbody></table></div></section>)}</>
      : <div className="scroll"><table><thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={typeof v === 'number' ? 'num' : ''}>{v === 0 || v === '' ? '–' : cell(v)}</td>)}</tr>)}</tbody>{total && <tfoot><tr>{total.map((v, j) => <td key={j} className={typeof v === 'number' ? 'num' : ''}>{cell(v)}</td>)}</tr></tfoot>}</table></div>}</section>
    {send && <PictureSheet title={`${t('summary')} · ${ev.title}`} text={text} id={JSON.stringify(sheet())} draw={() => drawSummary(sheet())} onClose={() => setSend(false)} />}
    {late && <LateTaxSheet key={`${late.ev.id}-${late.id}`} ev={late.ev} memberId={late.id} onClose={() => setLate(undefined)} />}</>
}
/** One side of the sheet. Cash at start belongs to the money-in side, so its total is everything there was to spend. */
function Side({ title, id, groups, sum, opening, open, flip }: { title: 'receipt' | 'payment'; id: 'in' | 'out'; groups: Group[]; sum: number; opening?: number; open: string[]; flip: (k: string) => void }) {
  const [bill, setBill] = useState<{ path: string; title: string }>()
  return <section className={'col ' + id}>{bill && <PhotoSheet {...bill} onClose={() => setBill(undefined)} />}<h2>{t(title)}</h2><div className="items">{opening != null && <div className="first"><b>{t('openingBalance')}</b><b>{inr(opening)}</b></div>}{!groups.length && opening == null && <Empty />}
    {groups.map(g => { const k = id + g.name, on = open.includes(k); return <div key={k} className="group"><button className="ghead" aria-expanded={on} onClick={() => flip(k)}><span><b>{label(g)}</b><small> {g.lines.length} · {Math.round(g.total / sum * 100)}%</small></span><b>{inr(g.total)}</b><ChevronDown size={16} className="noprint" /></button><Bar part={g.total} whole={sum} />
      {on && <ul>{g.lines.map((l, i) => <li key={i}><span>{l.name || label(g)}<small className="line">{[l.note, day(l.date)].filter(Boolean).join(' · ')}</small></span>{l.bill && <button className="icon noprint" title={t('viewBill')} aria-label={`${t('viewBill')} ${l.name || label(g)}`} onClick={() => setBill({ path: l.bill!, title: `${label(g)} · ${inr(l.amount)}` })}><ReceiptText size={18} /></button>}<span className="num">{inr(l.amount)}</span></li>)}</ul>}</div> })}</div>
    <div className="sum"><b>{t('total')}</b><b className={id}>{inr(round2(sum + (opening ?? 0)))}</b></div></section>
}
const loanLines = (b: ReturnType<typeof loanBook>, cur: boolean): [Key, number][] => [['loanStart', b.start], ['loanRepaid', b.returned], ['loanGiven', b.lent], ...(b.fixed ? [['loanFix', b.fixed] as [Key, number]] : []), [cur ? 'loanNow' : 'loanEnd', b.end], ['interestPaid', b.interest], ['loanNet', b.net]]
/** Loans collected and given at this event: totals, how many took which choice, and each person. */
function LoanSummary({ book: b, cur, on, flip }: { book: ReturnType<typeof loanBook>; cur: boolean; on: boolean; flip: () => void }) {
  const counts = (Object.keys(statusKey) as LoanStatus[]).map(s => [s, b.rows.filter(r => r.status === s).length] as const).filter(x => x[1]), n = (v: number) => v ? inr(v) : '–'
  return <section className="side loansum"><h2>{t('loanSummary')}</h2><dl className="result">{loanLines(b, cur).map(([k, v]) => <div key={k} className={`${k}${k === 'loanNow' || k === 'loanEnd' || k === 'loanNet' ? ' main' : ''}`}><dt>{t(k)}</dt><dd>{inr(v)}</dd></div>)}</dl>
    <p className="counts">{counts.map(([s, c]) => <span key={s} className={'st ' + s}>{t(statusKey[s])}: {c}</span>)}</p>
    <button className="noprint wide" aria-expanded={on} onClick={flip}>{t(on ? 'hideDetails' : 'showDetails')}</button>
    {on && <div className="scroll"><table><thead><tr>{([ 'name', 'loanStart', 'interest', 'repaid', 'loanGiven', cur ? 'loanNow' : 'loanEnd'] as Key[]).map((k, i) => <th key={k} className={i ? 'right' : ''}>{t(k)}</th>)}</tr></thead>
      <tbody>{b.rows.map(r => <tr key={r.id}><td>{r.name}<span className={'st ' + r.status}>{t(statusKey[r.status])}</span></td>{[r.start, r.interest, r.returned, r.lent, r.end].map((v, i) => <td key={i} className="num right">{n(v)}</td>)}</tr>)}</tbody>
      <tfoot><tr><td>{t('total')}</td>{[b.start, b.interest, b.returned, b.lent, b.end].map((v, i) => <td key={i} className="num right">{n(v)}</td>)}</tr></tfoot></table></div>}</section>
}
function Extra({ ev }: { ev: Ev }) {
  const { d } = useStore(), due = taxRows(d, ev).filter(r => r.due > 0), int = ev.closed ? undefined : pendingInterest(d, ev), f = eventFlow(d, ev), cash = cashInHand(d), lent = outstanding(d)
  return <section className="side fundnow"><h2>{t('stillToCome')}</h2><dl className="result"><div><dt>{t('pendingTax')} ({due.length})</dt><dd>{inr(due.reduce((a, r) => a + r.due, 0))}</dd></div>{int && <div><dt>{t('interestPending')} ({int.loans.length})</dt><dd>{inr(int.amount)}</dd></div>}</dl>
    <h2>{t('fundNow')}</h2><dl className="result"><div><dt>{t('withoutLoans')}</dt><dd>{inr(round2(f.net - f.repaid + f.lent))}</dd></div><div><dt>{t('cashInHand')}</dt><dd>{inr(cash)}</dd></div><div><dt>{t('onLoan')}</dt><dd>{inr(lent)}</dd></div><div className="main"><dt>{t('totalFund')}</dt><dd>{inr(cash + lent)}</dd></div></dl></section>
}
