import { useState, type ReactNode } from 'react'
import { loanBook, type LoanStatus } from '../calc'
import { inr, t, type Key } from '../i18n'
/** A short summary at the top of a menu. It can be closed, and stays that way on this phone. */
export function Summary({ id, title, shut, children }: { id: string; title?: string; shut?: boolean; children: ReactNode }) {
  const key = 'sum-' + id, [open, setOpen] = useState(() => { try { return (localStorage.getItem(key) ?? (shut ? '0' : '1')) === '1' } catch { return !shut } })
  return <section className="card slim sumbox"><button className="sumhead" aria-expanded={open} onClick={() => { setOpen(!open); try { localStorage.setItem(key, open ? '0' : '1') } catch { /* only a convenience */ } }}><b>{title ?? t('summary')}</b><span aria-hidden>{open ? '−' : '+'}</span></button>{open && children}</section>
}
export type Tone = 'in' | 'out' | 'due' | 'main'
export const Tiles = ({ list }: { list: ([label: string, value: string, tone?: Tone, note?: string] | false | undefined)[] }) => <dl className="tiles">{list.filter(x => !!x).map(([label, value, tone, note]) => <div key={label} className={tone && 't-' + tone}><dt>{label}</dt><dd>{value}</dd>{note && <small>{note}</small>}</div>)}</dl>

type Book = ReturnType<typeof loanBook>
export const statusKey: Record<LoanStatus, Key> = { renewed: 'stRenewed', closed: 'stClosed', part: 'stPart', interest: 'stInterest', topup: 'stTopup', new: 'stNew', pending: 'stPending' }
export const loanLines = (b: Book, cur: boolean): [Key, number][] => [['loanStart', b.start], ['loanRepaid', b.returned], ['loanGiven', b.lent], ...(b.fixed ? [['loanFix', b.fixed] as [Key, number]] : []), [cur ? 'loanNow' : 'loanEnd', b.end], ['interestPaid', b.interest], ['loanNet', b.net]]
const loanTone: Partial<Record<Key, Tone>> = { loanRepaid: 'in', interestPaid: 'in', loanGiven: 'out', loanNow: 'main', loanEnd: 'main', loanNet: 'main' }
export const loanTiles = (b: Book, cur: boolean) => loanLines(b, cur).map(([k, n]): [string, string, Tone?] => [t(k), inr(n), loanTone[k]])
/** How many people took each choice at this event. */
export const Counts = ({ book: b }: { book: Book }) => <p className="counts">{(Object.keys(statusKey) as LoanStatus[]).map(s => [s, b.rows.filter(r => r.status === s).length] as const).filter(x => x[1]).map(([s, c]) => <span key={s} className={'st ' + s}>{t(statusKey[s])}: {c}</span>)}</p>
