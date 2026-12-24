import { useState } from 'react'
import { Download, Printer, Share2 } from 'lucide-react'
import { activeLoans, cashInHand, dueMonths, eventFlow, interestFor, openEvent, outstanding, round2, sortedEvents, taxRows } from '../calc'
import { day, inr, t } from '../i18n'
import { useStore } from '../store'
import { Chips, Empty } from '../ui'
const inApp = navigator.userAgent.includes('AnaiyanApp')   // Android's web view cannot print or save files
export function ReportsPage() {
  const { d } = useStore(), events = sortedEvents(d).reverse(), [id, setId] = useState((openEvent(d) ?? events[0])?.id), [kind, setKind] = useState<'summary' | 'tax' | 'loans'>('summary')
  const ev = d.events.find(e => e.id === id); if (!ev) return <Empty text={t('noEvent')} />
  const f = eventFlow(d, ev), cur = !ev.closed; let head: string[], rows: (string | number)[][], total: (string | number)[] | undefined
  if (kind === 'summary') {
    const by = new Map<string, [number, number]>(), add = (k: string, i: number, o: number) => { if (i || o) { const x = by.get(k) ?? [0, 0]; by.set(k, [x[0] + i, x[1] + o]) } }
    add(t('taxCollected'), f.tax, 0); add(t('interestPaid'), f.interest, 0); add(t('loanRepaid'), f.repaid, 0); d.cash_entries.filter(c => c.event_id === ev.id).forEach(c => add(c.category, c.receipt, c.payment)); add(t('loanGiven'), 0, f.lent)
    head = [t('category'), t('receipt'), t('payment')]; rows = [...by].map(([k, [i, o]]) => [k, i, o]); total = [t('total'), f.receipts, f.payments]
  } else if (kind === 'tax') { const r = taxRows(d, ev).filter(x => x.due > 0); head = [t('code'), t('name'), t('mobile'), t('pending')]; rows = r.map(x => [x.member.code, x.member.name, x.member.mobile ?? '', x.due]); total = [t('total'), '', '', r.reduce((a, x) => a + x.due, 0)] }
  else { const r = activeLoans(d).map(l => ({ l, b: d.borrowers.find(b => b.id === l.borrower_id)!, due: cur ? round2(l.arrears + interestFor(l.principal, dueMonths(d, l, ev), d.settings[0].monthly_rate)) : l.arrears })); head = [t('borrower'), t('mobile'), t('loanAmount'), t('interestDue')]; rows = r.map(x => [x.b.name, x.b.mobile ?? '', x.l.principal, x.due]); total = [t('total'), '', outstanding(d), r.reduce((a, x) => a + x.due, 0)] }
  const phoneCol = kind === 'tax' ? 2 : kind === 'loans' ? 1 : -1, cell = (v: string | number) => typeof v === 'number' ? inr(v) : v
  const text = [`*${d.settings[0].fund_name} · ${ev.title}*`, ...rows.map(r => r.filter((v, i) => i !== phoneCol && v !== '' && v !== 0).map(cell).join('  ')), total.filter(v => v !== '').map(cell).join('  '), ...(kind === 'summary' && !ev.legacy ? [`${t('cashInHand')}: ${inr(cashInHand(d))}`] : [])].join('\n')
  const csv = () => { const esc = (v: string | number) => typeof v === 'number' ? v : `"${(/^[=+\-@]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`, a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + [head, ...rows, total!].map(r => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `${ev.title}-${kind}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  return <><div className="noprint"><section className="card slim"><select aria-label={t('event')} value={ev.id} onChange={e => setId(+e.target.value)}>{events.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}</select></section>
    <Chips value={kind} onChange={setKind} options={[['summary', t('summary')], ['tax', t('pendingTax')], ['loans', t('loanList')]]} />
    <div className="btns"><a className="btn" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(text)}`}><Share2 size={18} />{t('share')}</a>{!inApp && <><button onClick={() => print()}><Printer size={18} />{t('print')}</button><button onClick={csv}><Download size={18} />{t('download')}</button></>}</div></div>
    <section className="card report"><h2>{d.settings[0].fund_name}</h2><p>{ev.title} · {day(ev.event_date)} · {t(kind === 'summary' ? 'summary' : kind === 'tax' ? 'pendingTax' : 'loanList')}</p>
      <div className="scroll"><table><thead><tr>{head.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className={typeof v === 'number' ? 'num' : ''}>{v === 0 ? '–' : cell(v)}</td>)}</tr>)}</tbody><tfoot><tr>{total.map((v, j) => <td key={j} className={typeof v === 'number' ? 'num' : ''}>{cell(v)}</td>)}</tr></tfoot></table></div>
      {kind === 'summary' && <p>{t('net')}: <b>{inr(f.net)}</b>{!ev.legacy && <> · {t('cashInHand')}: <b>{inr(cashInHand(d))}</b></>}</p>}</section></>
}
