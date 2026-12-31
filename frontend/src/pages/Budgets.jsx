import { useState } from 'react';
import { Loaded, PageHeader } from '@/components/Page';
import RequireTemple from '@/components/RequireTemple';
import { Alert, Button, Field } from '@/components/ui';
import FormDialog from '@/components/FormDialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api, errorKey } from '@/services/api';
import { todayIST } from '@/utils/date';
import { formatDate, formatINR } from '@/utils/format';
import { budgetApprovalSchema } from '@/validations/expenses';

/** One table for planning and for budget against actual. */
function Sheet({ view, editing, onSave, onCancel }) {
  const { t, lang } = usePreferences();
  const [values, setValues] = useState(() => Object.fromEntries(view.lines.map((l) => [l.categoryId, l.budgeted === '0' ? '' : l.budgeted])));
  const [notes, setNotes] = useState(() => Object.fromEntries(view.lines.map((l) => [l.categoryId, l.note ?? ''])));
  const [remarks, setRemarks] = useState(view.budget?.remarks ?? '');
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    const lines = Object.entries(values).filter(([, v]) => v.trim() && /[1-9]/.test(v)).map(([categoryId, amount]) => ({ categoryId, amount: amount.trim(), note: notes[categoryId]?.trim() ?? '' }));
    if (lines.some((l) => !/^\d{1,13}(\.\d{1,2})?$/.test(l.amount))) return setError('validation.amount');
    try {
      await onSave({ lines, remarks: remarks.trim() });
    } catch (err) {
      setError(errorKey(err));
    }
    return undefined;
  };
  const cell = 'py-2 pr-4 text-right tabular-nums';
  const figures = (l) => (
    <>
      <td className={cell}>
        {formatINR(l.actual)}
        {Number(l.budgeted) > 0 && <span className="block text-muted">{Math.round((Number(l.actual) / Number(l.budgeted)) * 100)}% {t('budget.used')}</span>}
      </td>
      <td className={cell}>{formatINR(l.pending)}</td>
      <td className={`${cell} ${Number(l.remaining) < 0 ? 'font-semibold text-red-600' : ''}`}>{formatINR(l.remaining)}</td>
    </>
  );
  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      {error && <Alert>{t(error)}</Alert>}
      <div className="overflow-x-auto rounded-xl border border-line bg-card p-3">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line">
              <th className="py-2 pr-4 text-left">{t('exp.category')}</th>
              {['budget.lastYear', 'exp.budget', 'budget.actual', 'budget.pending', 'budget.remaining'].map((k) => <th key={k} className={cell}>{t(k)}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {view.lines.map((l) => {
              const name = (lang === 'ta' && l.nameTa) || l.name;
              return (
                <tr key={l.categoryId}>
                  <th scope="row" className="py-2 pr-4 text-left font-normal">
                    {name}
                    {editing ? (
                      <input aria-label={`${t('budget.note')} ${name}`} placeholder={t('budget.note')} maxLength={200} value={notes[l.categoryId] ?? ''}
                        onChange={(e) => setNotes({ ...notes, [l.categoryId]: e.target.value })}
                        className="mt-1 block h-9 w-56 rounded-xl border border-line bg-card px-2" />
                    ) : l.note && <span className="block text-muted">{l.note}</span>}
                  </th>
                  <td className={cell}>{formatINR(l.lastYear)}</td>
                  <td className={cell}>
                    {editing ? (
                      <input aria-label={`${t('exp.budget')} ${name}`} inputMode="decimal" value={values[l.categoryId] ?? ''}
                        onChange={(e) => setValues({ ...values, [l.categoryId]: e.target.value })}
                        className="h-9 w-32 rounded-xl border border-line bg-card px-2 text-right" />
                    ) : formatINR(l.budgeted)}
                  </td>
                  {figures(l)}
                </tr>
              );
            })}
            <tr className="font-semibold">
              <th scope="row" className="py-2 pr-4 text-left">{t('hundi.total')}</th>
              <td className={cell}>{formatINR(view.totals.lastYear)}</td>
              <td className={cell}>{formatINR(view.totals.budgeted)}</td>
              {figures(view.totals)}
            </tr>
          </tbody>
        </table>
      </div>
      {editing && <Field label={t('pay.remarks')} maxLength={300} value={remarks} onChange={(e) => setRemarks(e.target.value)} />}
      {editing && (
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
          <Button type="submit">{t('common.save')}</Button>
        </div>
      )}
    </form>
  );
}

function Screen({ temple, can }) {
  const { t } = usePreferences();
  const [date, setDate] = useState(todayIST());
  const state = useFetch(`/temples/${temple.id}/budgets`, { date });
  const [editing, setEditing] = useState(false);
  const [approving, setApproving] = useState(null);

  return (
    <>
      <PageHeader title={t('nav.budgets')} />
      <div className="max-w-xs">
        <Field label={t('budget.yearOf')} type="date" value={date} onChange={(e) => { setDate(e.target.value || todayIST()); setEditing(false); }} />
      </div>
      <Loaded state={state}>
        {(view) => (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <p className="mr-auto text-sm">
                <strong>{view.year.label}</strong> ({formatDate(view.year.startDate)} – {formatDate(view.year.endDate)}) ·{' '}
                {t(view.budget ? `bstatus.${view.budget.status}` : 'budget.none')}
              </p>
              {(view.budget?.resolutionNumber || view.budget?.remarks) && (
                <p className="order-last w-full text-sm text-muted">
                  {[view.budget.resolutionNumber && `${t('budget.resolution')}: ${view.budget.resolutionNumber}`, view.budget.resolutionDate && formatDate(view.budget.resolutionDate), view.budget.remarks].filter(Boolean).join(' · ')}
                </p>
              )}
              {can('budget:manage') && !editing && <Button variant="outline" onClick={() => setEditing(true)}>{t('budget.edit')}</Button>}
              {can('budget:approve') && view.budget?.status === 'DRAFT' && !editing && (
                <Button onClick={() => setApproving({ id: view.budget.id })}>{t('budget.approve')}</Button>
              )}
            </div>
            <Sheet key={`${view.year.label}-${editing}`} view={view} editing={editing} onCancel={() => setEditing(false)}
              onSave={async (values) => {
                await api.put(`/temples/${temple.id}/budgets`, { date, ...values });
                setEditing(false);
                state.reload();
              }} />
          </>
        )}
      </Loaded>
      {approving && (
        <FormDialog title="budget.approve" onClose={() => setApproving(null)} schema={budgetApprovalSchema} submitLabel="common.confirm"
          fields={[{ name: 'resolutionNumber', label: 'budget.resolution' }, { name: 'resolutionDate', label: 'budget.resolutionDate', type: 'date' }]}
          onSubmit={async (values) => { await api.post(`/temples/${temple.id}/budgets/${approving.id}/approve`, values); setApproving(null); state.reload(); }}>
          <p className="text-sm">{t('hundi.confirm')}</p>
        </FormDialog>
      )}
    </>
  );
}

export default function Budgets() {
  return <RequireTemple permission="budget:read">{(temple, can) => <Screen temple={temple} can={can} />}</RequireTemple>;
}
