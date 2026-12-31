import { Trash2 } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import DataTable from '@/components/DataTable';
import FormDialog from '@/components/FormDialog';
import { Loaded, PageHeader } from '@/components/Page';
import RequireTemple from '@/components/RequireTemple';
import { Alert, Button, Card } from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api, errorKey } from '@/services/api';
import { formatDate, formatINR } from '@/utils/format';
import { festivalFields } from '@/modules/festivalFields';
import { festivalSchema, reasonSchema, sponsorSchema, volunteerSchema } from '@/validations/festivals';

function Budget({ base, festival, manage, onSaved }) {
  const { t, lang } = usePreferences();
  const [values, setValues] = useState(null);
  const [error, setError] = useState(null);
  const edit = () => setValues(Object.fromEntries(festival.budget.map((l) => [l.categoryId, l.budgeted === '0' ? '' : l.budgeted])));
  const save = async (e) => {
    e.preventDefault();
    const lines = Object.entries(values).filter(([, v]) => /[1-9]/.test(v)).map(([categoryId, amount]) => ({ categoryId, amount: amount.trim() }));
    try {
      await api.put(`${base}/budget`, { lines });
      setValues(null);
      setError(null);
      onSaved();
    } catch (err) {
      setError(errorKey(err));
    }
  };
  return (
    <form onSubmit={save} className="space-y-2">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{t('exp.budget')}</h2>
        {manage && !values && <Button variant="outline" onClick={edit}>{t('budget.edit')}</Button>}
        {values && <Button type="submit">{t('common.save')}</Button>}
      </div>
      {error && <Alert>{t(error)}</Alert>}
      <DataTable rows={festival.budget.map((l) => ({ id: l.categoryId, ...l }))} columns={[
        ['exp.category', (l) => (lang === 'ta' && l.nameTa) || l.name],
        ['exp.budget', (l) => (values
          ? <input aria-label={`${t('exp.budget')} ${l.name}`} inputMode="decimal" value={values[l.categoryId] ?? ''} onChange={(e) => setValues({ ...values, [l.categoryId]: e.target.value })}
              className="h-9 w-32 rounded-xl border border-line bg-card px-2 text-right" />
          : formatINR(l.budgeted))],
        ['budget.actual', (l) => formatINR(l.actual)],
      ]} />
    </form>
  );
}

function Detail({ temple, can }) {
  const { t } = usePreferences();
  const { id } = useParams();
  const root = `/temples/${temple.id}`;
  const base = `${root}/festivals/${id}`;
  const state = useFetch(base);
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState(null);
  const done = () => { setDialog(null); setError(null); state.reload(); };
  const run = (work) => work().then(done).catch((e) => { setDialog(null); setError(errorKey(e)); });

  return (
    <Loaded state={state}>
      {(f) => {
        const open = f.status === 'PLANNED';
        const manage = open && can('festival:manage');
        const people = (title, addKey, rows, path, columns) => (
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">{t(title)}</h2>
              {manage && <Button variant="outline" onClick={() => setDialog({ add: path })}>{t(addKey)}</Button>}
            </div>
            <DataTable rows={rows} columns={[
              ...columns,
              ...(manage ? [['common.actions', (r) => <RowAction icon={Trash2} label={t('common.remove')} danger onClick={() => run(() => api.delete(`${root}/${path}/${r.id}`))} />]] : []),
            ]} />
          </section>
        );
        return (
          <>
            <PageHeader title={`${f.name} · ${t(`fstatus.${f.status}`)}`}>
              <Link to="/festivals" className="inline-flex h-10 items-center px-2 text-sm underline">{t('nav.festivals')}</Link>
              {open && can('festival:settle') && <Button onClick={() => setDialog({ settle: true })}>{t('fest.settle')}</Button>}
              {f.status === 'SETTLED' && can('festival:settle') && <Button variant="outline" onClick={() => setDialog({ reason: 'reopen', title: 'fest.reopen' })}>{t('fest.reopen')}</Button>}
              {manage && <Button variant="outline" onClick={() => setDialog({ edit: true })}>{t('common.edit')}</Button>}
              {manage && <Button variant="ghost" onClick={() => setDialog({ reason: 'cancel', title: 'fest.cancel' })}>{t('fest.cancel')}</Button>}
            </PageHeader>
            {error && <Alert>{t(error)}</Alert>}
            <p className="text-sm text-muted">{formatDate(f.startDate)} – {formatDate(f.endDate)}{f.notes && ` · ${f.notes}`}</p>
            <p className="text-sm">
              {[
                f.venue && `${t('fest.venue')}: ${f.venue}`,
                f.coordinatorName && `${t('fest.coordinator')}: ${f.coordinatorName}`,
                f.coordinatorPhone,
                f.expectedDevotees && `${t('fest.devotees')}: ${f.expectedDevotees}`,
                f.permissionNumber && `${t('fest.permission')}: ${f.permissionNumber}`,
              ].filter(Boolean).join(' · ')}
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              {[['fest.income', f.income], ['fest.expense', f.expense], ['acc.balance', f.balance]].map(([label, value]) => (
                <Card key={label}><p className="text-sm text-muted">{t(label)}</p><p className="text-xl font-semibold">{formatINR(value)}</p></Card>
              ))}
            </div>
            {dialog?.edit && (
              <FormDialog title="fest.edit" onClose={() => setDialog(null)} schema={festivalSchema}
                values={Object.fromEntries(festivalFields.map(({ name }) => [name, String(f[name] ?? '')]))}
                fields={festivalFields}
                onSubmit={async (values) => { await api.patch(base, values); done(); }} />
            )}
            <Budget base={base} festival={f} manage={manage} onSaved={state.reload} />
            {people('fest.sponsors', 'fest.addSponsor', f.sponsors, 'sponsors', [
              ['member.name', (s) => <>{s.name}<span className="block text-muted">{[s.item, s.notes].filter(Boolean).join(' · ')}</span></>],
              ['field.phone', (s) => s.phone],
              ['fest.pledged', (s) => formatINR(s.pledged)],
              ['fund.received', (s) => formatINR(s.received)],
            ])}
            {people('fest.volunteers', 'fest.addVolunteer', f.volunteers, 'volunteers', [
              ['member.name', (v) => v.name],
              ['field.phone', (v) => v.phone],
              ['fest.duty', (v) => v.duty],
              ['fest.shift', (v) => v.shift],
            ])}
            <section className="space-y-2">
              <h2 className="font-semibold">{t('fest.events')}</h2>
              <DataTable rows={f.events} columns={[['pay.date', (e) => formatDate(e.date)], ['fest.time', (e) => e.startTime], ['fest.event', (e) => e.name], ['fest.venue', (e) => e.venue], ['fest.inCharge', (e) => e.inCharge]]} />
            </section>
            <section className="space-y-2">
              <h2 className="font-semibold">{t('col.receipts')}</h2>
              <DataTable rows={f.receipts} columns={[['col.receiptNo', (r) => r.receiptNo], ['pay.date', (r) => formatDate(r.date)], ['pay.payer', (r) => r.payerName], ['pay.amount', (r) => formatINR(r.amount)]]} />
              <h2 className="font-semibold">{t('nav.expenses')}</h2>
              <DataTable rows={f.expenses} columns={[['hundi.ref', (e) => <Link className="underline" to={`/expenses/${e.id}`}>{e.refNo}</Link>], ['exp.payee', (e) => e.payeeName], ['pay.amount', (e) => formatINR(e.amount)], ['common.status', (e) => t(`estatus.${e.status}`)]]} />
            </section>

            {dialog?.add && (
              <FormDialog title={dialog.add === 'sponsors' ? 'fest.addSponsor' : 'fest.addVolunteer'} onClose={() => setDialog(null)}
                schema={dialog.add === 'sponsors' ? sponsorSchema : volunteerSchema}
                onSubmit={async (values) => { await api.post(`${base}/${dialog.add}`, values); done(); }}
                fields={[
                  { name: 'name', label: 'member.name', required: true },
                  { name: 'phone', label: 'field.phone' },
                  ...(dialog.add === 'sponsors'
                    ? [{ name: 'pledged', label: 'fest.pledged', required: true }, { name: 'item', label: 'fest.item' }, { name: 'notes', label: 'fest.notes' }]
                    : [{ name: 'duty', label: 'fest.duty', required: true }, { name: 'shift', label: 'fest.shift' }]),
                ]}
              />
            )}
            {dialog?.settle && <ConfirmDialog title={t('fest.settle')} message={t('hundi.confirm')} onClose={() => setDialog(null)} onConfirm={() => run(() => api.post(`${base}/settle`))} />}
            {dialog?.reason && (
              <FormDialog title={dialog.title} onClose={() => setDialog(null)} schema={reasonSchema} submitLabel="common.confirm"
                fields={[{ name: 'reason', label: 'col.reason', wide: true }]}
                onSubmit={async (values) => { await api.post(`${base}/${dialog.reason}`, values); done(); }} />
            )}
          </>
        );
      }}
    </Loaded>
  );
}

export default function FestivalDetail() {
  return <RequireTemple permission="festival:read">{(temple, can) => <Detail temple={temple} can={can} />}</RequireTemple>;
}
