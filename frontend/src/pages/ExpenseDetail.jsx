import { Download, Printer, Undo2 } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import DataTable from '@/components/DataTable';
import FormDialog from '@/components/FormDialog';
import { Loaded, PageHeader } from '@/components/Page';
import RequireTemple from '@/components/RequireTemple';
import { Alert, Button, Card, Field } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import ExpenseDialog from '@/modules/expenses/ExpenseDialog';
import PaymentDialog from '@/modules/expenses/PaymentDialog';
import { api, download, errorKey, printPdf } from '@/services/api';
import { formatDate, formatDateTime, formatINR } from '@/utils/format';
import { commentSchema, reasonSchema } from '@/validations/expenses';

function Detail({ temple, can }) {
  const { t, lang } = usePreferences();
  const { id } = useParams();
  const base = `/temples/${temple.id}`;
  const url = `${base}/expenses/${id}`;
  const state = useFetch(url);
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState(null);

  const done = () => { setDialog(null); setError(null); state.reload(); };
  const run = (work) => { setError(null); work().catch((e) => setError(errorKey(e))); };
  const upload = (file) => {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    run(() => api.post(`${url}/attachments`, form).then(done));
  };

  return (
    <Loaded state={state}>
      {(e) => {
        const editable = ['DRAFT', 'REJECTED'].includes(e.status) && can('expense:create');
        const deciding = e.status === 'SUBMITTED' && can('expense:approve');
        const unpaid = e.payments.every((p) => p.status === 'REVERSED');
        const cancellable = e.status === 'APPROVED' ? can('expense:approve') && unpaid : ['DRAFT', 'SUBMITTED', 'REJECTED'].includes(e.status) && can('expense:create');
        const over = e.budget && Number(e.amount) > Number(e.budget.remaining) && e.status === 'SUBMITTED';
        // Steps that ask for a remark: [title, endpoint, schema, field name, field label]
        const ask = (title, path, schema, name, label) => setDialog({ step: { title, path, schema, name, label } });
        return (
          <>
            <PageHeader title={`${e.refNo} · ${t(`estatus.${e.status}`)}`}>
              <Link to="/expenses" className="inline-flex h-10 items-center px-2 text-sm underline">{t('nav.expenses')}</Link>
              {editable && <Button variant="outline" onClick={() => setDialog({ edit: true })}>{t('common.edit')}</Button>}
              {e.status === 'DRAFT' && can('expense:create') && <Button onClick={() => ask('exp.submit', 'submit', commentSchema, 'comment', 'exp.comment')}>{t('exp.submit')}</Button>}
              {deciding && !e.ownWork && <Button onClick={() => ask('exp.approve', 'approve', commentSchema, 'comment', 'exp.comment')}>{t('exp.approve')}</Button>}
              {deciding && <Button variant="outline" onClick={() => ask('exp.reject', 'reject', reasonSchema, 'reason', 'col.reason')}>{t('exp.reject')}</Button>}
              {e.status === 'APPROVED' && can('expense:pay') && !e.approvedByMe && <Button onClick={() => setDialog({ pay: true })}>{t('exp.pay')}</Button>}
              {cancellable && <Button variant="ghost" onClick={() => ask('exp.cancel', 'cancel', reasonSchema, 'reason', 'col.reason')}>{t('exp.cancel')}</Button>}
            </PageHeader>
            {error && <Alert>{t(error)}</Alert>}
            {deciding && e.ownWork && <Alert tone="success">{t('exp.ownWork')}</Alert>}
            {e.status === 'APPROVED' && can('expense:pay') && e.approvedByMe && <Alert tone="success">{t('exp.youApproved')}</Alert>}
            {over && <Alert>{t('exp.overBudget')} {formatINR(e.budget.remaining)}</Alert>}

            <Card>
              <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ['exp.payee', e.payeeName],
                  ['exp.category', (lang === 'ta' && e.category.nameTa) || e.category.name],
                  ['pay.amount', formatINR(e.amount)],
                  ['exp.owed', formatINR(e.balance)],
                  ['exp.billDate', formatDate(e.date)],
                  ['exp.billNumber', e.billNumber],
                  ['hundi.description', e.description],
                  ['exp.dueDate', e.dueDate && formatDate(e.dueDate)],
                  ['exp.priority', t(`priority.${e.priority}`)],
                  ['exp.requestedBy', e.requestedBy],
                  ['pay.remarks', e.remarks],
                  ['exp.enteredBy', e.names[e.createdBy]],
                  ['exp.approvedBy', e.names[e.approvedBy]],
                  ...(e.budget ? [['exp.budget', `${formatINR(e.budget.budgeted)} · ${t('budget.actual')} ${formatINR(e.budget.actual)}`]] : []),
                ].map(([label, value]) => <div key={label}><dt className="text-muted">{t(label)}</dt><dd>{value || '—'}</dd></div>)}
              </dl>
            </Card>

            <Card className="space-y-3">
              <h2 className="font-semibold">{t('exp.bills')}</h2>
              <div className="flex flex-wrap gap-2">
                {e.attachments.map((a) => (
                  <Button key={a.id} variant="outline" onClick={() => run(() => download(`${base}/attachments/${a.id}`, a.originalName))}>{a.originalName}</Button>
                ))}
              </div>
              {e.status !== 'CANCELLED' && (can('expense:create') || can('expense:pay')) && (
                <Field label={t('exp.addBill')} type="file" accept="image/jpeg,image/png,application/pdf" onChange={(ev) => upload(ev.target.files[0])} />
              )}
            </Card>

            {e.payments.length > 0 && (
              <section className="space-y-2">
                <h2 className="font-semibold">{t('exp.payments')}</h2>
                <DataTable rows={e.payments} columns={[
                  ['exp.voucher', (p) => p.voucherNo],
                  ['pay.date', (p) => formatDate(p.date)],
                  ['pay.amount', (p) => formatINR(p.amount)],
                  ['pay.method', (p) => <>{t(`method.${p.method}`)}<span className="block text-muted">{p.reference}</span></>],
                  ['common.status', (p) => (p.status === 'PAID' ? t('estatus.PAID') : <>{t('exp.reversed')}<span className="block text-muted">{p.reverseReason}</span></>)],
                  ['common.actions', (p) => {
                    const voucher = `${base}/payments/${p.id}/voucher`;
                    return (
                      <div className="flex gap-1">
                        <RowAction icon={Download} label={t('col.download')} onClick={() => run(() => download(voucher, `${p.voucherNo.replaceAll('/', '-')}.pdf`))} />
                        <RowAction icon={Printer} label={t('col.print')} onClick={() => run(() => printPdf(voucher))} />
                        {p.status === 'PAID' && can('expense:approve') && <RowAction icon={Undo2} label={t('hundi.reverseEntry')} onClick={() => setDialog({ reverse: p })} />}
                      </div>
                    );
                  }],
                ]} />
              </section>
            )}

            {e.approvals.length > 0 && (
              <Card>
                <h2 className="mb-2 font-semibold">{t('member.history')}</h2>
                {e.approvals.map((a) => (
                  <p key={a.id} className="text-sm">
                    {formatDateTime(a.createdAt)} · {t(`decision.${a.action}`)} · {e.names[a.userId]}{a.comment && ` · ${a.comment}`}
                  </p>
                ))}
              </Card>
            )}

            {dialog?.edit && <ExpenseDialog templeId={temple.id} expense={e} onClose={() => setDialog(null)} onSaved={done} />}
            {dialog?.pay && <PaymentDialog templeId={temple.id} expense={e} onClose={() => setDialog(null)} onPaid={done} />}
            {dialog?.step && (
              <FormDialog title={dialog.step.title} onClose={() => setDialog(null)} schema={dialog.step.schema} submitLabel="common.confirm"
                fields={[{ name: dialog.step.name, label: dialog.step.label, wide: true }]}
                onSubmit={async (values) => { await api.post(`${url}/${dialog.step.path}`, values); done(); }}>
                <p className="text-sm">{e.payeeName} · {formatINR(e.amount)}</p>
              </FormDialog>
            )}
            {dialog?.reverse && (
              <FormDialog title="hundi.reverseEntry" onClose={() => setDialog(null)} schema={reasonSchema} submitLabel="common.confirm"
                fields={[{ name: 'reason', label: 'col.reason', wide: true }]}
                onSubmit={async (values) => { await api.post(`${base}/payments/${dialog.reverse.id}/reverse`, values); done(); }}>
                <p className="text-sm">{dialog.reverse.voucherNo} · {formatINR(dialog.reverse.amount)}</p>
              </FormDialog>
            )}
          </>
        );
      }}
    </Loaded>
  );
}

export default function ExpenseDetail() {
  return <RequireTemple permission="expense:read">{(temple, can) => <Detail temple={temple} can={can} />}</RequireTemple>;
}
