import { useState } from 'react'
import { CalendarPlus, Gift, HandCoins, Landmark, MessageCircle, ReceiptText } from 'lucide-react'
import { api } from '../api'
import { cashInHand, eventFlow, openEvent, outstanding, activeLoans, pendingInterest, taxRows } from '../calc'
import { day, inr, t } from '../i18n'
import { useStore } from '../store'
import { Bar, Confirm, Sheet } from '../ui'
import { ShareSheet } from './Share'
import { EventForm } from './EventForm'
export function HomePage() {
  const { d, admin, act } = useStore(), ev = openEvent(d), [dlg, setDlg] = useState<'new' | 'edit' | 'close' | 'share'>()
  const cash = cashInHand(d), lent = outstanding(d)
  const rows = ev ? taxRows(d, ev).filter(r => r.member.kind === 'member') : [], done = rows.filter(r => r.status === 'paid').length
  const pend = ev && pendingInterest(d, ev), flow = ev && eventFlow(d, ev)
  return <>
    <section className="fund"><div><span>{t('cashInHand')}</span><strong>{inr(cash)}</strong></div>
      <dl><div><dt>{t('onLoan')}</dt><dd>{inr(lent)}</dd><small>{activeLoans(d).length} {t('activeLoans')}</small></div><div><dt>{t('totalFund')}</dt><dd>{inr(cash + lent)}</dd></div></dl></section>
    {!ev ? <section className="card start"><CalendarPlus size={36} /><h2>{t('noEvent')}</h2><p>{t('noEventHelp')}</p>{admin && <button className="primary" onClick={() => setDlg('new')}>{t('startEvent')}</button>}</section> : <>
      <section className="card"><div className="row head"><div><h2>{ev.title}</h2><small>{day(ev.event_date)}</small></div>{admin && <span className="btns"><button onClick={() => setDlg('edit')}>{t('edit')}</button><button onClick={() => setDlg('close')}>{t('closeEvent')}</button></span>}</div>
        <a className="prog" href="#/collect"><span><HandCoins />{t('taxCollected')}</span><b>{inr(flow!.tax + flow!.late)}</b><Bar part={done} whole={rows.length} /><small>{done} / {rows.length} {t('paid')}{flow!.late > 0 && ` · ${t('lateTax')}: ${inr(flow!.late)}`}</small></a>
        <a className="prog" href="#/donations"><span><Gift />{t('donations')}</span><b>{inr(flow!.donated)}</b></a>
        <a className="prog" href="#/loans"><span><Landmark />{t('interestPaid')}</span><b>{inr(flow!.interest)}</b><Bar part={flow!.interest} whole={flow!.interest + pend!.amount} /><small>{t('interestPending')}: {inr(pend!.amount)} · {pend!.loans.length}</small></a>
        <a className="prog" href="#/cash"><span><ReceiptText />{t('expenses')}</span><b>{inr(flow!.manualOut)}</b></a>
        <button className="wa gap" onClick={() => setDlg('share')}><MessageCircle />{t('share')}</button></section>
      {ev.message && <section className="card"><h3>{t('message')}</h3><p className="msg">{ev.message}</p></section>}</>}
    {(dlg === 'new' || dlg === 'edit') && <EventForm ev={dlg === 'edit' ? ev : undefined} onClose={() => setDlg(undefined)} />}
    {dlg === 'share' && ev && <ShareSheet ev={ev} onClose={() => setDlg(undefined)} />}
    {dlg === 'close' && ev && <Sheet title={t('closeEvent')} onClose={() => setDlg(undefined)}><p>{t('closeCheck')}</p><p className="big">{inr(cash)}</p>
      <p>{t('pendingTax')}: <b>{rows.length - done}</b> · {t('interestPending')}: <b>{pend!.loans.length}</b></p>
      <div className="actions"><button onClick={() => setDlg(undefined)}>{t('cancel')}</button><Confirm className="primary" label={t('closeEvent')} sure={t('closeEvent') + '?'} onYes={async () => { if (await act(() => api.update('events', { id: ev.id }, { closed: true }))) setDlg(undefined) }} /></div></Sheet>}
  </>
}
