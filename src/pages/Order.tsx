import { useEffect, useRef, useState } from 'react'
import { ArrowUpDown, GripVertical } from 'lucide-react'
import { api } from '../api'
import { mergeOrder, moveTo } from '../calc'
import { t } from '../i18n'
import { useStore } from '../store'
import { Confirm, Form, Sheet } from '../ui'
export type Item = { id: number; name: string; note?: string }
/** Opens the sheet where an admin arranges the tax or the loan list. The order is kept for everyone until it is changed again. */
export function OrderButton({ field, items }: { field: 'tax_order' | 'loan_order'; items: Item[] }) {
  const { admin } = useStore(), [open, setOpen] = useState(false)
  if (!admin || items.length < 2) return null
  return <><button className="wide" onClick={() => setOpen(true)}><ArrowUpDown size={18} />{t('changeOrder')}</button>{open && <OrderSheet field={field} items={items} onClose={() => setOpen(false)} />}</>
}
function OrderSheet({ field, items, onClose }: { field: 'tax_order' | 'loan_order'; items: Item[]; onClose: () => void }) {
  const { d, act } = useStore(), [list, setList] = useState(items), [held, setHeld] = useState<number>(), box = useRef<HTMLUListElement>(null), drag = useRef<{ at: number; y: number }>(undefined)
  const saved = d.settings[0][field] ?? [], save = async (ids: number[]) => { if (await act(() => api.update('settings', { id: 1 }, { [field]: ids }))) onClose() }
  const move = (from: number, to: number) => setList(l => moveTo(l, from, to))
  /** Puts the held row where the finger is. Rows keep their places on the page and only their contents move, so the finger never loses its row. */
  const follow = () => {
    const g = drag.current, ul = box.current; if (!g || !ul) return
    const r = ul.getBoundingClientRect(), to = Math.max(0, Math.min(list.length - 1, Math.floor((g.y - r.top) / (r.height / list.length))))
    if (to !== g.at) { move(g.at, to); g.at = to; setHeld(to) }
  }
  useEffect(() => {   // near the top or bottom edge the list keeps scrolling
    if (held == null) return
    const x = setInterval(() => { const g = drag.current, s = box.current?.closest('dialog'); if (!g || !s) return; const r = s.getBoundingClientRect(), by = g.y < r.top + 110 ? -9 : g.y > r.bottom - 120 ? 9 : 0; if (by) { s.scrollBy(0, by); follow() } }, 16)
    return () => clearInterval(x)
  }, [held == null])
  const drop = () => { drag.current = undefined; setHeld(undefined) }
  return <Sheet title={t('changeOrder')} onClose={onClose}><Form label={t('save')} extra={saved.length > 0 && <Confirm label={t('usualOrder')} sure={t('confirmUsual')} onYes={() => save([])} />} onSubmit={() => save(mergeOrder(saved, items.map(i => i.id), list.map(i => i.id)))}>
    <p><small>{t('orderHelp')}</small></p>
    <ul className="list order" ref={box} onPointerMove={e => { if (drag.current) { drag.current.y = e.clientY; follow() } }} onPointerUp={drop} onPointerCancel={drop} onLostPointerCapture={drop}>
      {list.map((x, i) => <li key={i} className={held === i ? 'held' : ''}>
        <input key={`${x.id}-${i}`} className="mini" type="number" inputMode="numeric" min={1} max={list.length} defaultValue={i + 1} aria-label={`${t('place')} ${x.name}`} onFocus={e => e.target.select()}
          onBlur={e => { const n = Math.round(+e.target.value); if (n >= 1) move(i, Math.min(n, list.length) - 1); e.target.value = String(i + 1) }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }} />
        <span><b>{x.name}</b>{x.note && <small>{x.note}</small>}</span>
        <button type="button" className="icon grip" title={t('dragMove')} aria-label={`${t('dragMove')} ${x.name}`}
          onPointerDown={e => { if (e.button) return; drag.current = { at: i, y: e.clientY }; setHeld(i); box.current?.setPointerCapture(e.pointerId) }}
          onKeyDown={e => { const to = i + (e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0); if (to === i) return; e.preventDefault(); if (to < 0 || to >= list.length) return; move(i, to); box.current?.children[to].querySelector<HTMLElement>('.grip')?.focus() }}><GripVertical /></button></li>)}</ul>
  </Form></Sheet>
}
