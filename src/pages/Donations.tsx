import { useState } from 'react'
import { Plus } from 'lucide-react'
import { api } from '../api'
import { openEvent, sortedEvents } from '../calc'
import { day, inr, t } from '../i18n'
import { useStore } from '../store'
import type { Donation, Ev } from '../types'
import { Summary, Tiles } from './Summary'
import { Confirm, Empty, Field, Form, hit, Money, SearchBox, Sheet, collected, usePerson } from '../ui'
export function DonationsPage() {
  const { d, admin } = useStore(), events = sortedEvents(d).reverse(), [id, setId] = useState((openEvent(d) ?? events[0])?.id), [q, setQ] = useState(''), [edit, setEdit] = useState<Donation | 'new'>()
  const ev = d.events.find(e => e.id === id); if (!ev) return <Empty text={t('noEvent')} />
  const can = admin && !ev.closed, all = d.donations.filter(x => x.event_id === ev.id), sum = (r: Donation[]) => r.reduce((a, x) => a + x.amount, 0)
  const rows = all.filter(x => { const m = d.members.find(m => m.id === x.member_id); return hit(q, x.donor, x.mobile, x.remarks, m?.name, m?.name_en, m?.code) }).sort((a, b) => b.donated_on.localeCompare(a.donated_on) || b.id - a.id)
  return <>
    <section className="card slim"><div className="row"><select aria-label={t('event')} value={ev.id} onChange={e => setId(+e.target.value)}>{events.map(e => <option key={e.id} value={e.id}>{e.title} · {t(e.legacy ? 'history' : e.closed ? 'closed' : 'open')}</option>)}</select><strong className="big">{inr(sum(all))}</strong></div><small>{all.length} {t('donations')}</small></section>
    {all.length > 0 && <Summary id="donations"><Tiles list={[[t('total'), inr(sum(all)), 'main', `${all.length} ${t('people')}`], [t('fromMembers'), inr(sum(all.filter(x => x.member_id))), 'in', `${all.filter(x => x.member_id).length} ${t('people')}`], [t('fromOthers'), inr(sum(all.filter(x => !x.member_id))), 'in', `${all.filter(x => !x.member_id).length} ${t('people')}`]]} /></Summary>}
    {can ? <button className="primary wide" onClick={() => setEdit('new')}><Plus />{t('addDonation')}</button> : admin && <p className="note">{t('donationClosed')}</p>}
    {all.length > 0 && <SearchBox value={q} onChange={setQ} />}
    {rows.length ? <section className="card scroll"><table><thead><tr><th>{t('donor')}</th><th>{t('date')}</th><th className="right">{t('amount')}</th></tr></thead>
      <tbody>{rows.map(x => <tr key={x.id}><td>{can ? <button className="link" onClick={() => setEdit(x)}>{x.donor}</button> : <b>{x.donor}</b>}{x.mobile && <small className="line"><a href={`tel:${x.mobile}`}>{x.mobile}</a></small>}{x.remarks && <small className="line">{x.remarks}</small>}{x.collected_by && <small className="line">{t('receivedBy')}: {x.collected_by}</small>}</td><td>{day(x.donated_on)}</td><td className="num right">{inr(x.amount)}</td></tr>)}</tbody>
      <tfoot><tr><td colSpan={2}>{t('total')}</td><td className="num right">{inr(sum(rows))}</td></tr></tfoot></table></section> : <Empty />}
    {edit && <DonationSheet key={edit === 'new' ? 0 : edit.id} x={edit === 'new' ? undefined : edit} ev={ev} onClose={() => setEdit(undefined)} />}
  </>
}
function DonationSheet({ x, ev, onClose }: { x?: Donation; ev: Ev; onClose: () => void }) {
  const { d, act } = useStore(), [f, setF] = useState({ member: String(x?.member_id ?? ''), donor: x?.donor ?? '', mobile: x?.mobile ?? '', amount: x ? String(x.amount) : '', on: x?.donated_on ?? ev.event_date, remarks: x?.remarks ?? '' }), set = (p: Partial<typeof f>) => setF({ ...f, ...p }), who = usePerson(x && { by: x.collected_by, mobile: x.collected_mobile })
  const members = d.members.filter(m => m.kind === 'member' && (m.active || m.id === x?.member_id)).sort((a, b) => a.code.localeCompare(b.code))
  const pick = (v: string) => { const m = members.find(m => m.id === +v); set({ member: v, donor: m?.name ?? '', mobile: m?.mobile ?? '' }) }
  return <Sheet title={t(x ? 'editDonation' : 'addDonation')} onClose={onClose}><Form label={t('save')} extra={x && <Confirm label={t('remove')} sure={t('confirmRemove')} onYes={async () => { if (await act(() => api.remove('donations', { id: x.id }))) onClose() }} />}
    onSubmit={async () => { if (await act(async () => { const row = { event_id: ev.id, member_id: f.member ? +f.member : null, donor: f.donor.trim(), mobile: f.mobile.trim() || null, amount: +f.amount, donated_on: f.on, remarks: f.remarks.trim() || null, ...collected(who.value()) }; return x ? api.update('donations', { id: x.id }, row) : api.insert('donations', row) })) onClose() }}>
    <Field label={t('donorFrom')}><select value={f.member} onChange={e => pick(e.target.value)}><option value="">{t('notMember')}</option>{members.map(m => <option key={m.id} value={m.id}>{m.code} {m.name}</option>)}</select></Field>
    <div className="two"><Field label={t('name')}><input required pattern=".*\S.*" value={f.donor} onChange={e => set({ donor: e.target.value })} /></Field><Field label={t('mobile')}><input type="tel" value={f.mobile} onChange={e => set({ mobile: e.target.value })} /></Field></div>
    <div className="two"><Field label={t('amount')}><Money required min={0.01} value={f.amount} onChange={amount => set({ amount })} /></Field><Field label={t('date')}><input type="date" required value={f.on} onChange={e => set({ on: e.target.value })} /></Field></div>
    <Field label={t('remarks')}><input value={f.remarks} onChange={e => set({ remarks: e.target.value })} /></Field>{who.fields(t('receivedBy'))}</Form></Sheet>
}
