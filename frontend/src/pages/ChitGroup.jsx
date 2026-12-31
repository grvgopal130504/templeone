import { Download, Gavel, HandCoins, Lock, Trash2, Trophy, Undo2, UserCheck } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import DataTable from '@/components/DataTable';
import FormDialog from '@/components/FormDialog';
import MemberPicker from '@/components/MemberPicker';
import { Loaded, PageHeader } from '@/components/Page';
import RequireTemple from '@/components/RequireTemple';
import { Alert, Button, Card } from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api, download, errorKey } from '@/services/api';
import { todayIST } from '@/utils/date';
import { formatDate, formatINR } from '@/utils/format';
import { groupDetailFields } from '@/modules/chitFields';
import { groupEditSchema, nomineeSchema, bidSchema, closeSchema, collectSchema, dateSchema, prizeSchema, reasonSchema, settleSchema } from '@/validations/chit';

function Detail({ temple, can }) {
  const { t } = usePreferences();
  const { id } = useParams();
  const base = `/temples/${temple.id}/chit`;
  const state = useFetch(`${base}/groups/${id}`);
  const banks = useFetch(`${base}/banks`);
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState(null);

  const done = () => { setDialog(null); setError(null); state.reload(); };
  const run = (work) => { setError(null); work().then(done).catch((e) => setError(errorKey(e))); };
  const form = (title, path, schema, fields, values, note, method) => setDialog({ form: { title, path, schema, fields, values, note, method } });

  /** Fields shared by every movement of money. */
  const money = [
    { name: 'date', label: 'pay.date', type: 'date' },
    { name: 'method', label: 'pay.method', options: ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'ONLINE'].map((m) => [m, t(`method.${m}`)]) },
    { name: 'bankAccountId', label: 'chit.bank', options: [['', t('common.none')], ...(banks.data ?? []).map((b) => [b.id, b.label])], showIf: (v) => v.method !== 'CASH' },
    { name: 'reference', label: 'exp.reference', showIf: (v) => v.method !== 'CASH' },
  ];
  const paying = { date: todayIST(), method: 'CASH', bankAccountId: '' };
  const reverse = (path, note) => form('hundi.reverseEntry', path, reasonSchema, [{ name: 'reason', label: 'col.reason', wide: true }], {}, note);

  return (
    <Loaded state={state}>
      {(g) => {
        const latest = g.auctions.at(-1);
        const waiting = g.members.filter((m) => !m.wonMonth);
        const option = (m) => [m.id, `${m.ticketNo} - ${m.name}`];
        return (
          <>
            <PageHeader title={`${g.code} - ${g.name} · ${t(`gstatus.${g.status}`)}`}>
              <Link to="/chit" className="inline-flex h-10 items-center px-2 text-sm underline">{t('nav.chit')}</Link>
              {g.status !== 'CANCELLED' && can('chit:manage') && (
                <Button variant="outline" onClick={() => form('chit.editGroup', `groups/${id}`, groupEditSchema,
                  [{ name: 'name', label: 'chit.groupName', wide: true, required: true }, ...groupDetailFields],
                  Object.fromEntries(['name', ...groupDetailFields.map((f) => f.name)].map((k) => [k, String(g[k] ?? '')])), undefined, 'patch')}>{t('chit.editGroup')}</Button>
              )}
              {g.status === 'FORMING' && can('chit:manage') && (
                <>
                  <Button disabled={g.members.length !== g.tickets} onClick={() => setDialog({ confirm: 'chit.start', path: `groups/${id}/activate` })}>{t('chit.start')}</Button>
                  <Button variant="ghost" onClick={() => setDialog({ confirm: 'chit.cancelGroup', path: `groups/${id}/cancel` })}>{t('chit.cancelGroup')}</Button>
                </>
              )}
              {g.status === 'ACTIVE' && can('chit:auction') && latest?.status !== 'OPEN' && g.auctions.length < g.tickets && (
                <Button onClick={() => form('chit.openAuction', `groups/${id}/auctions`, dateSchema, [{ name: 'date', label: 'pay.date', type: 'date' }], { date: todayIST() })}>{t('chit.openAuction')}</Button>
              )}
              {g.status === 'ACTIVE' && can('chit:payout') && latest?.status === 'CLOSED' && g.auctions.length === g.tickets && (
                <Button onClick={() => form('chit.settle', `groups/${id}/settle`, settleSchema, money, paying)}>{t('chit.settle')}</Button>
              )}
            </PageHeader>
            {error && <Alert>{t(error)}</Alert>}
            <p className="text-sm">
              {t('chit.value')} {formatINR(g.chitValue)} · {t('chit.instalment')} {formatINR(g.instalment)} · {t('chit.commission')} {formatINR(g.commission)} · {t('chit.maxDiscount')} {formatINR(g.maxDiscount)} · {t(`dividend.${g.dividendMethod}`)}
            </p>

            <p className="text-sm text-muted">
              {[
                g.foremanName && `${t('chit.foreman')}: ${g.foremanName}`,
                g.auctionDay && `${t('chit.auctionDay')}: ${g.auctionDay}`,
                g.auctionPlace,
                g.registrationNumber && `${t('chit.regNumber')}: ${g.registrationNumber}`,
                g.registrationDate && formatDate(g.registrationDate),
                g.remarks,
              ].filter(Boolean).join(' · ')}
            </p>

            {g.status === 'FORMING' && can('chit:manage') && g.members.length < g.tickets && (
              <Card><MemberPicker templeId={temple.id} label="chit.addTicket" onPick={(m) => run(() => api.post(`${base}/groups/${id}/tickets`, { memberId: m.id }))} /></Card>
            )}

            <section className="space-y-2">
              <h2 className="font-semibold">{t('chit.tickets')} ({g.members.length}/{g.tickets})</h2>
              <DataTable rows={g.members} columns={[
                ['chit.ticketNo', (m) => m.ticketNo],
                ['member.name', (m) => <>{m.name}<span className="block text-muted">{m.memberCode}</span>{m.nomineeName && <span className="block text-muted">{t('chit.nominee')}: {[m.nomineeName, m.nomineeRelation, m.nomineePhone].filter(Boolean).join(' · ')}</span>}</>],
                ['chit.wonMonth', (m) => m.wonMonth],
                ['chit.dividends', (m) => formatINR(m.dividends)],
                ['plan.paid', (m) => formatINR(m.paid)],
                ['exp.owed', (m) => formatINR(m.outstanding)],
                ['common.actions', (m) => (
                  <div className="flex gap-1">
                    {can('chit:collect') && m.outstanding !== '0' && (
                      <RowAction icon={HandCoins} label={t('plan.collect')} onClick={() => form('chit.collect', `tickets/${m.id}/payments`, collectSchema,
                        [{ name: 'amount', label: 'pay.amount' }, ...money], { ...paying, amount: m.outstanding, key: crypto.randomUUID() }, `${m.ticketNo} - ${m.name}`)} />
                    )}
                    {g.status !== 'CANCELLED' && can('chit:manage') && (
                      <RowAction icon={UserCheck} label={t('chit.nominee')} onClick={() => form('chit.nominee', `tickets/${m.id}`, nomineeSchema,
                        [{ name: 'nomineeName', label: 'chit.nomineeName' }, { name: 'nomineeRelation', label: 'chit.relation' }, { name: 'nomineePhone', label: 'field.phone', type: 'tel' }],
                        { nomineeName: m.nomineeName ?? '', nomineeRelation: m.nomineeRelation ?? '', nomineePhone: m.nomineePhone ?? '' }, `${m.ticketNo} - ${m.name}`, 'patch')} />
                    )}
                    {g.status === 'FORMING' && can('chit:manage') && <RowAction icon={Trash2} label={t('common.remove')} danger onClick={() => run(() => api.delete(`${base}/tickets/${m.id}`))} />}
                  </div>
                )],
              ]} />
            </section>

            <section className="space-y-2">
              <h2 className="font-semibold">{t('chit.auctions')}</h2>
              <DataTable rows={g.auctions} columns={[
                ['chit.month', (a) => a.month],
                ['pay.date', (a) => formatDate(a.date)],
                ['chit.bids', (a) => a.bids.map((b) => <span key={b.ticketId} className="block">{b.ticketNo}: {formatINR(b.discount)}</span>)],
                ['chit.winner', (a) => (a.winnerTicketNo ? `${a.winnerTicketNo} (${t(`winby.${a.method}`)})` : t('chit.open'))],
                ['chit.discount', (a) => a.discount && formatINR(a.discount)],
                ['chit.prize', (a) => a.prize && <>{formatINR(a.prize)}<span className="block text-muted">{a.prizePaid ? t('estatus.PAID') : ''}</span></>],
                ['common.actions', (a) => (
                  <div className="flex gap-1">
                    {a.status === 'OPEN' && can('chit:auction') && (
                      <>
                        <RowAction icon={Gavel} label={t('chit.bid')} onClick={() => form('chit.bid', `auctions/${a.id}/bids`, bidSchema,
                          [{ name: 'ticketId', label: 'chit.ticketNo', options: waiting.map(option) }, { name: 'discount', label: 'chit.discount' }])} />
                        <RowAction icon={Lock} label={t('chit.close')} onClick={() => form('chit.close', `auctions/${a.id}/close`, closeSchema,
                          [{ name: 'ticketId', label: 'chit.tieWinner', options: [['', t('common.none')], ...waiting.map(option)], wide: true }])} />
                      </>
                    )}
                    {a.status === 'CLOSED' && !a.prizePaid && can('chit:payout') && (
                      <RowAction icon={Trophy} label={t('chit.payPrize')} onClick={() => form('chit.payPrize', `auctions/${a.id}/payout`, prizeSchema,
                        [...money, { name: 'guarantor', label: 'chit.guarantor', wide: true }], paying, formatINR(a.prize))} />
                    )}
                    {a.status === 'CLOSED' && a.id === latest.id && can('chit:reverse') && <RowAction icon={Undo2} label={t('hundi.reverseEntry')} onClick={() => reverse(`auctions/${a.id}/reverse`)} />}
                  </div>
                )],
              ]} />
            </section>

            {[['chit.instalments', g.payments, 'payments'], ['chit.payouts', g.payouts, 'payouts']].map(([title, rows, kind]) => rows.length > 0 && (
              <section key={kind} className="space-y-2">
                <h2 className="font-semibold">{t(title)}</h2>
                <DataTable rows={rows} columns={[
                  ['exp.voucher', (p) => p.receiptNo ?? p.voucherNo],
                  ['pay.date', (p) => formatDate(p.date)],
                  ['member.name', (p) => `${p.ticketNo} - ${p.name}`],
                  ['pay.amount', (p) => formatINR(p.amount)],
                  ['common.status', (p) => (p.status === 'PAID' ? t('estatus.PAID') : `${t('exp.reversed')}: ${p.reverseReason}`)],
                  ['common.actions', (p) => (
                    <div className="flex gap-1">
                      {kind === 'payments' && (
                        <RowAction icon={Download} label={t('col.download')} onClick={() => download(`${base}/payments/${p.id}/receipt`, `${p.receiptNo.replaceAll('/', '-')}.pdf`).catch((e) => setError(errorKey(e)))} />
                      )}
                      {p.status === 'PAID' && can('chit:reverse') && <RowAction icon={Undo2} label={t('hundi.reverseEntry')} onClick={() => reverse(`${kind}/${p.id}/reverse`, p.receiptNo ?? p.voucherNo)} />}
                    </div>
                  )],
                ]} />
              </section>
            ))}

            {dialog?.confirm && (
              <ConfirmDialog title={t(dialog.confirm)} message={t('hundi.confirm')} onClose={() => setDialog(null)} onConfirm={() => { setDialog(null); run(() => api.post(`${base}/${dialog.path}`)); }} />
            )}
            {dialog?.form && (
              <FormDialog title={dialog.form.title} onClose={() => setDialog(null)} schema={dialog.form.schema} fields={dialog.form.fields} values={dialog.form.values}
                onSubmit={async (values) => {
                  const key = dialog.form.values?.key;
                  await api[dialog.form.method ?? 'post'](`${base}/${dialog.form.path}`, key ? { ...values, idempotencyKey: key } : values);
                  done();
                }}>
                {dialog.form.note && <p className="text-sm">{dialog.form.note}</p>}
              </FormDialog>
            )}
          </>
        );
      }}
    </Loaded>
  );
}

export default function ChitGroup() {
  return <RequireTemple permission="chit:read">{(temple, can) => <Detail temple={temple} can={can} />}</RequireTemple>;
}
