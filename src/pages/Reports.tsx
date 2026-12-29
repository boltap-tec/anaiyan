import { Fragment, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown, Download, FileText, Printer, ReceiptText, Share2 } from 'lucide-react'
import { activeLoans, bookParts, cashInHand, dueMonths, eventBook, eventFlow, interestFor, loanBook, openEvent, outstanding, pendingInterest, pendingTaxByEvent, round2, sortedEvents, spendBook, taxRows, type Group } from '../calc'
import { day, inr, t, type Key } from '../i18n'
import { useStore } from '../store'
import type { Ev } from '../types'
import { drawSummary, type Summary } from '../card'
import { LateTaxSheet } from './LateTax'
import { PdfSheet, PictureSheet } from './Share'
import { Counts, loanLines, statusKey } from './Summary'
import { Bar, Chips, Empty, PhotoSheet } from '../ui'
type Cell = string | number
type Kind = 'summary' | 'events' | 'spend' | 'spendAll' | 'donations' | 'tax' | 'taxAll' | 'loans' | 'phones'
const titles: Record<Kind, Key> = { summary: 'summary', events: 'eventWise', spend: 'spend', spendAll: 'spendAll', donations: 'donations', tax: 'pendingTax', taxAll: 'pendingTaxAll', loans: 'loanList', phones: 'phoneList' }
const inApp = navigator.userAgent.includes('AnaiyanApp')   // Android's web view cannot print or save files
const label = (g: Group) => g.auto ? t(g.auto) : g.name
export function ReportsPage() {
  const { d, admin } = useStore(), events = sortedEvents(d).reverse(), [id, setId] = useState((openEvent(d) ?? events[0])?.id), [kind, setKind] = useState<Kind>('summary'), [open, setOpen] = useState<string[]>([]), [late, setLate] = useState<{ ev: Ev; id: number }>(), [send, setSend] = useState(false), [pdf, setPdf] = useState(false), [every, setEvery] = useState(true), sheetRef = useRef<HTMLElement>(null)
  const ev = d.events.find(e => e.id === id); if (!ev) return <Empty text={t('noEvent')} />
  const book = eventBook(d, ev), p = bookParts(book), lb = ev.legacy ? undefined : loanBook(d, ev), cur = !ev.closed, owed = pendingTaxByEvent(d), keys = [...book.income.map(g => 'in' + g.name), ...book.expense.map(g => 'out' + g.name), ...(lb?.rows.length ? ['loans'] : [])]
  const sum = (n: number[]) => round2(n.reduce((a, b) => a + b, 0)), cell = (v: Cell) => typeof v === 'number' ? inr(v) : v
  // Imported events have no known cash at start, so only income minus expense can be shown for them.
  const left = book.closing ?? book.net, inHand = round2((book.opening ?? 0) + p.receipts), netLabel: Key = book.closing == null ? 'net' : cur && book.closing === cashInHand(d) ? 'cashInHand' : 'closingCash', working = `${inr(inHand)} − ${inr(p.payments)}`, loanIn = p.repaid?.total ?? 0, loanOut = p.lent?.total ?? 0, loanWorking = `${inr(p.left)} + ${inr(loanIn)} − ${inr(loanOut)}`
  const spending = kind === 'spend' || kind === 'spendAll', spent = spendBook(d, !spending ? [] : kind === 'spend' ? [ev] : events.filter(e => !e.legacy)), title = (id: number) => d.events.find(e => e.id === id)?.title ?? ''
  const what = (g: { auto?: Group['auto']; kind: string }) => g.auto ? t(g.auto) : g.kind
  let head: string[], rows: Cell[][], total: Cell[] | undefined, phoneCol = -1
  if (kind === 'summary') {
    const flat = (g: Group, side: 0 | 1): Cell[][] => g.lines.map(l => [t(side ? 'payment' : 'receipt'), label(g), [l.name, l.note].filter(Boolean).join(' · '), l.date, side ? 0 : l.amount, side ? l.amount : 0])
    head = [t('type'), t('category'), t('details'), t('date'), t('receipt'), t('payment')]; rows = [...p.income.flatMap(g => flat(g, 0)), ...p.expense.flatMap(g => flat(g, 1))]; total = [t('total'), '', '', '', p.receipts, p.payments]
    if (p.loans) { const loan = (g: Group | undefined, side: 0 | 1) => g ? flat(g, side).map(r => [t('loans'), ...r.slice(1)]) : []; rows = [...rows, total, ...loan(p.repaid, 0), ...loan(p.lent, 1)]; total = [`${t('total')} · ${t('loans')}`, '', '', '', loanIn, loanOut] }
  } else if (kind === 'events') { head = [t('event'), t('receipt'), t('payment'), t('net'), t('loanRepaid'), t('loanGiven'), t('closingCash')]; rows = events.map(e => { const b = eventBook(d, e), q = bookParts(b); return [e.title, q.receipts, q.payments, q.net, q.repaid?.total ?? 0, q.lent?.total ?? 0, b.closing ?? ''] }) }
  else if (spending) { head = [t('name'), t('mobile'), t('event'), t('date'), t('category'), t('details'), t('entered'), t('receipt'), t('payment')]; rows = spent.people.flatMap(p => p.groups.flatMap(g => g.lines.map(l => [p.name || t('noSpender'), p.mobile ?? '', title(l.event_id), day(l.date), what(g), [l.name, l.note].filter(Boolean).join(' · '), l.by ?? '', l.receipt, l.payment]))); total = [t('total'), '', '', '', '', '', '', spent.receipts, spent.payments] }
  else if (kind === 'donations') { const r = d.donations.filter(x => x.event_id === ev.id).sort((a, b) => a.donated_on.localeCompare(b.donated_on) || a.id - b.id); phoneCol = 1; head = [t('donor'), t('mobile'), t('date'), t('remarks'), t('amount')]; rows = r.map(x => [x.donor, x.mobile ?? '', day(x.donated_on), x.remarks ?? '', x.amount]); total = [t('total'), '', '', '', sum(r.map(x => x.amount))] }
  else if (kind === 'tax') { const r = taxRows(d, ev).filter(x => x.due > 0); phoneCol = 2; head = [t('code'), t('name'), t('mobile'), t('pending')]; rows = r.map(x => [x.member.code, x.member.name, x.member.mobile ?? '', x.due]); total = [t('total'), '', '', sum(r.map(x => x.due))] }
  else if (kind === 'taxAll') { head = [t('event'), t('code'), t('name'), t('mobile'), t('pending')]; rows = owed.flatMap(g => g.rows.map(x => [g.ev.title, x.member.code, x.member.name, x.member.mobile ?? '', x.due])); total = [t('total'), '', '', '', sum(owed.map(g => g.total))] }
  else if (kind === 'phones') { head = [t('code'), t('name'), t('mobile')]; rows = d.members.filter(m => m.active && m.kind === 'member').sort((a, b) => a.code.localeCompare(b.code)).map(m => [m.code, m.name, m.mobile ?? t('noMobile')]) }
  else { const r = activeLoans(d).map(l => ({ l, b: d.borrowers.find(b => b.id === l.borrower_id)!, due: cur ? round2(l.arrears + interestFor(l.principal, dueMonths(d, l, ev), d.settings[0].monthly_rate)) : l.arrears })); phoneCol = 1; head = [t('borrower'), t('mobile'), t('loanAmount'), t('interestDue')]; rows = r.map(x => [x.b.name, x.b.mobile ?? '', x.l.principal, x.due]); total = [t('total'), '', outstanding(d), sum(r.map(x => x.due))] }
  const byEvent = kind !== 'events' && kind !== 'phones' && kind !== 'taxAll' && kind !== 'spendAll', name = byEvent ? `${ev.title}-${kind}` : kind
  const brief = (title: Key, gs: Group[], n: number) => ['', `*${t(title)}: ${inr(n)}*`, ...gs.map(g => `${label(g)}: ${inr(g.total)}`)]
  const inOut = (x: { receipts: number; payments: number }) => [x.receipts && `${t('receipt')} ${inr(x.receipts)}`, (x.payments || !x.receipts) && `${t('payment')} ${inr(x.payments)}`].filter(Boolean).join(', '), dash = (n: number) => n ? inr(n) : '–'
  const text = [`*${d.settings[0].fund_name} · ${byEvent ? ev.title : t(titles[kind])}*`, ...(kind === 'summary'
    ? [...(book.opening != null ? [`${t('openingBalance')}: ${inr(book.opening)}`] : []), ...brief('receipt', p.income, p.receipts), ...brief('payment', p.expense, p.payments), '', `${t('net')}: ${inr(p.net)}`, ...(p.loans ? [`*${t('beforeLoans')}: ${inr(p.left)}*`, '', `*${t('loans')}*`, `${t('loanRepaid')}: ${inr(loanIn)}`, `${t('loanGiven')}: ${inr(loanOut)}`] : []), ...(book.closing != null ? [`*${t(netLabel)}: ${inr(book.closing)}*`] : []), ...(lb?.rows.length ? ['', `*${t('loanSummary')}*`, ...loanLines(lb, cur).map(([k, n]) => `${t(k)}: ${inr(n)}`)] : [])]
    : kind === 'events' ? rows.map(r => `${r[0]}: ${t('receipt')} ${cell(r[1])}, ${t('payment')} ${cell(r[2])}, ${t('net')} ${cell(r[3])}${r[4] || r[5] ? `, ${t('loanRepaid')} ${cell(r[4])}, ${t('loanGiven')} ${cell(r[5])}` : ''}`)
    : spending ? [`*${t('consolidated')}*`, ...spent.people.map(p => `${p.name || t('noSpender')}: ${inOut(p)}`), `*${t('total')}: ${inOut(spent)}*`, ...spent.people.flatMap(p => ['', `*${p.name || t('noSpender')}: ${inOut(p)}*`, ...p.groups.map(g => `${what(g)}: ${inOut(g)}`)])]
    : kind === 'taxAll' ? [...owed.flatMap(g => ['', `*${g.ev.title} (${g.rows.length}): ${inr(g.total)}*`, ...g.rows.map(x => `${x.member.code}  ${x.member.name}  ${inr(x.due)}`)]), '', `*${t('total')}: ${inr(sum(owed.map(g => g.total)))}*`]
    : [...rows, ...(total ? [total] : [])].map(r => r.filter((v, i) => i !== phoneCol && v !== '' && v !== 0).map(cell).join('  ')))].join('\n')
  const side = (title: Key, gs: Group[], sum: number, start?: number) => ({ title: t(title), rows: [...(start != null ? [{ label: t('openingBalance'), value: inr(start) }] : []), ...gs.map(g => ({ label: label(g), value: inr(g.total), part: g.total / sum }))], total: inr(round2(sum + (start ?? 0))) })
  const sheet = (): Summary => ({ fund: d.settings[0].fund_name, title: `${ev.title} · ${day(ev.event_date)}`, totalLabel: t('total'), parts: [
    { income: side('receipt', p.income, p.receipts, book.opening), expense: side('payment', p.expense, p.payments), netLabel: t(p.loans ? 'beforeLoans' : netLabel), working, net: inr(p.loans ? p.left : left) },
    ...(p.loans ? [{ heading: t('loans'), slim: true, income: side('loanRepaid', [], loanIn), expense: side('loanGiven', [], loanOut), netLabel: t(netLabel), working: loanWorking, net: inr(left) }] : [])] })
  const csv = () => { const esc = (v: Cell) => typeof v === 'number' ? v : `"${(/^[=+\-@]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`, a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + [head, ...rows, ...(total ? [total] : [])].map(r => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `${name}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  const showAll = () => { if (kind === 'summary') flushSync(() => setOpen(keys)) }
  const paper = () => { showAll(); print() }   // closed sections would be missing on paper
  const allOpen = keys.every(k => open.includes(k)), flip = (k: string) => setOpen(o => o.includes(k) ? o.filter(x => x !== k) : [...o, k])
  return <><div className="noprint">{byEvent && <section className="card slim"><select aria-label={t('event')} value={ev.id} onChange={e => setId(+e.target.value)}>{events.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}</select></section>}
    <Chips value={kind} onChange={setKind} options={(Object.keys(titles) as Kind[]).map(k => [k, t(titles[k])])} />
    <div className="btns">{kind === 'summary' ? <button onClick={() => setSend(true)}><Share2 size={18} />{t('share')}</button> : <a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(text)}`}><Share2 size={18} />{t('share')}</a>}<button onClick={() => { showAll(); setPdf(true) }}><FileText size={18} />{t('sharePdf')}</button>{!inApp && <><button onClick={paper}><Printer size={18} />{t('print')}</button><button onClick={csv}><Download size={18} />{t('download')}</button></>}</div></div>
    <section className="card report" ref={sheetRef}><header className="rephead"><img src="/icon.svg" alt="" /><div><h2>{d.settings[0].fund_name}</h2><p>{byEvent && `${ev.title} · ${day(ev.event_date)} · `}{t(titles[kind])}</p></div></header>
      {kind === 'summary' ? <>
        {ev.legacy && <p className="note">{t('oldNote')}</p>}
        <div className="ledger"><Side title="receipt" id="in" groups={p.income} sum={p.receipts} opening={book.opening} open={open} flip={flip} /><Side title="payment" id="out" groups={p.expense} sum={p.payments} open={open} flip={flip} />
          <div className="left"><span><b>{t(p.loans ? 'beforeLoans' : netLabel)}</b><small>{working}</small></span><strong>{inr(p.loans ? p.left : left)}</strong></div></div>
        {p.loans && <section className="side loanpart"><h2>{t('loans')}</h2><div className="ledger"><Side title="loanRepaid" id="in" groups={p.repaid ? [p.repaid] : []} sum={loanIn} open={open} flip={flip} /><Side title="loanGiven" id="out" groups={p.lent ? [p.lent] : []} sum={loanOut} open={open} flip={flip} />
          <div className="left"><span><b>{t(netLabel)}</b><small>{loanWorking}</small></span><strong>{inr(left)}</strong></div></div></section>}
        {keys.length > 0 && <button className="noprint wide gap" onClick={() => setOpen(allOpen ? [] : keys)}>{t(allOpen ? 'hideDetails' : 'showDetails')}</button>}
        {lb && lb.rows.length > 0 && <LoanSummary book={lb} cur={cur} on={open.includes('loans')} flip={() => flip('loans')} />}
        {!ev.legacy && <Extra ev={ev} />}</>
      : !rows.length ? <Empty /> : spending ? <>
        <section className="side"><h2>{t('consolidated')}</h2><div className="scroll"><table><thead><tr><th>{t('name')}</th><th className="right">{t('receipt')}</th><th className="right">{t('payment')}</th></tr></thead>
          <tbody>{spent.people.map(p => <tr key={p.key}><td>{p.name || t('noSpender')}<small className="line">{[p.mobile, `${p.count} ${t('entries')}`].filter(Boolean).join(' · ')}</small></td><td className="num right">{dash(p.receipts)}</td><td className="num right">{dash(p.payments)}</td></tr>)}</tbody>
          <tfoot><tr><td>{t('total')}</td><td className="num right">{dash(spent.receipts)}</td><td className="num right">{dash(spent.payments)}</td></tr></tfoot></table></div></section>
        <button className="noprint wide gap" onClick={() => setEvery(!every)}>{t(every ? 'hideDetails' : 'showDetails')}</button>
        {spent.people.map(p => <section key={p.key} className="side"><h2>{p.name || t('noSpender')} <small>{p.mobile}</small></h2>
          <div className="scroll"><table><thead><tr><th>{t('details')}</th><th className="right">{t('receipt')}</th><th className="right">{t('payment')}</th></tr></thead>
            <tbody>{p.groups.map(g => <Fragment key={g.key}><tr className="kind"><td><b>{what(g)}</b> <small>{g.lines.length}</small></td><td className="num right"><b>{dash(g.receipts)}</b></td><td className="num right"><b>{dash(g.payments)}</b></td></tr>
              {every && g.lines.map((l, i) => <tr key={i}><td>{l.name || what(g)}<small className="line">{[l.note, day(l.date), kind === 'spendAll' && title(l.event_id), l.by !== p.name && l.by].filter(Boolean).join(' · ')}</small></td><td className="num right">{dash(l.receipt)}</td><td className="num right">{dash(l.payment)}</td></tr>)}</Fragment>)}</tbody>
            <tfoot><tr><td>{t('total')}</td><td className="num right">{dash(p.receipts)}</td><td className="num right">{dash(p.payments)}</td></tr></tfoot></table></div></section>)}</>
      : kind === 'taxAll' ? <>
        <dl className="result">{owed.map(g => <div key={g.ev.id}><dt>{g.ev.title} ({g.rows.length})</dt><dd>{inr(g.total)}</dd></div>)}<div className="main"><dt>{t('total')}</dt><dd>{inr(sum(owed.map(g => g.total)))}</dd></div></dl>
        {owed.map(g => <section key={g.ev.id} className="side"><div className="row"><h2>{g.ev.title} <small>{day(g.ev.event_date)}</small></h2><b>{inr(g.total)}</b></div>
          <div className="scroll"><table><thead><tr><th>{t('name')}</th><th className="right">{t('pending')}</th>{admin && g.ev.closed && <th className="noprint" />}</tr></thead><tbody>{g.rows.map(x => <tr key={x.member.id}><td>{x.member.name}<small className="line">{x.member.code} · {x.member.mobile ?? t('noMobile')}</small></td><td className="num right">{inr(x.due)}</td>{admin && g.ev.closed && <td className="noprint right"><button className="primary small" aria-label={`${t('collectOld')} ${x.member.name} ${g.ev.title}`} onClick={() => setLate({ ev: g.ev, id: x.member.id })}>{t('collectOld')}</button></td>}</tr>)}</tbody></table></div></section>)}</>
      : <div className="scroll"><table><thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={typeof v === 'number' ? 'num' : ''}>{v === 0 || v === '' ? '–' : cell(v)}</td>)}</tr>)}</tbody>{total && <tfoot><tr>{total.map((v, j) => <td key={j} className={typeof v === 'number' ? 'num' : ''}>{cell(v)}</td>)}</tr></tfoot>}</table></div>}</section>
    {pdf && <PdfSheet file={name} name={byEvent ? `${ev.title} ${t(titles[kind])}` : t(titles[kind])} report={() => sheetRef.current} onClose={() => setPdf(false)} />}
    {send && <PictureSheet title={`${t('summary')} · ${ev.title}`} text={text} id={JSON.stringify(sheet())} draw={() => drawSummary(sheet())} onClose={() => setSend(false)} />}
    {late && <LateTaxSheet key={`${late.ev.id}-${late.id}`} ev={late.ev} memberId={late.id} onClose={() => setLate(undefined)} />}</>
}
/** One side of the sheet. Cash at start belongs to the money-in side, so its total is everything there was to spend. */
function Side({ title, id, groups, sum, opening, open, flip }: { title: 'receipt' | 'payment' | 'loanRepaid' | 'loanGiven'; id: 'in' | 'out'; groups: Group[]; sum: number; opening?: number; open: string[]; flip: (k: string) => void }) {
  const [bill, setBill] = useState<{ path: string; title: string }>(), loan = title === 'loanRepaid' || title === 'loanGiven'   // a loan column has one group, already named by its heading
  return <section className={'col ' + id}>{bill && <PhotoSheet {...bill} onClose={() => setBill(undefined)} />}<h2>{t(title)}</h2><div className="items">{opening != null && <div className="first"><b>{t('openingBalance')}</b><b>{inr(opening)}</b></div>}{!groups.length && opening == null && <Empty />}
    {groups.map(g => { const k = id + g.name, on = open.includes(k); return <div key={k} className="group"><button className="ghead" aria-expanded={on} onClick={() => flip(k)}><span><b>{loan ? t('details') : label(g)}</b><small> {g.lines.length}{!loan && ` · ${Math.round(g.total / sum * 100)}%`}</small></span><b>{inr(g.total)}</b><ChevronDown size={16} className="noprint" /></button>{!loan && <Bar part={g.total} whole={sum} />}
      {on && <ul>{g.lines.map((l, i) => <li key={i}><span>{l.name || label(g)}<small className="line">{[l.note, day(l.date)].filter(Boolean).join(' · ')}</small></span>{l.bill && <button className="icon noprint" title={t('viewBill')} aria-label={`${t('viewBill')} ${l.name || label(g)}`} onClick={() => setBill({ path: l.bill!, title: `${label(g)} · ${inr(l.amount)}` })}><ReceiptText size={18} /></button>}<span className="num">{inr(l.amount)}</span></li>)}</ul>}</div> })}</div>
    <div className="sum"><b>{t('total')}</b><b className={id}>{inr(round2(sum + (opening ?? 0)))}</b></div></section>
}
/** Loans collected and given at this event: totals, how many took which choice, and each person. */
function LoanSummary({ book: b, cur, on, flip }: { book: ReturnType<typeof loanBook>; cur: boolean; on: boolean; flip: () => void }) {
  const n = (v: number) => v ? inr(v) : '–'
  return <section className="side loansum"><h2>{t('loanSummary')}</h2><dl className="result">{loanLines(b, cur).map(([k, v]) => <div key={k} className={`${k}${k === 'loanNow' || k === 'loanEnd' || k === 'loanNet' ? ' main' : ''}`}><dt>{t(k)}</dt><dd>{inr(v)}</dd></div>)}</dl>
    <Counts book={b} />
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
