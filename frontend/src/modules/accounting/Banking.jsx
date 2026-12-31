import { Lock } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import DataTable from '@/components/DataTable';
import FormDialog from '@/components/FormDialog';
import { Loaded } from '@/components/Page';
import { Alert, Button, Card, Field } from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api, errorKey } from '@/services/api';
import { todayIST } from '@/utils/date';
import { formatDate, formatINR } from '@/utils/format';
import { cashSchema, statementSchema } from '@/validations/accounting';

export function Reconciliation({ temple, can }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}`;
  const banks = useFetch(`${base}/bank-accounts`);
  const [bankId, setBankId] = useState('');
  const [date, setDate] = useState(todayIST());
  const state = useFetch(bankId ? `${base}/reconciliation` : null, { bankAccountId: bankId, date });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const manage = can('bank:reconcile');
  const clear = (line, clearedOn) =>
    api.put(`${base}/reconciliation/lines/${line.id}`, { clearedOn }).then(() => { setError(null); state.reload(); }).catch((e) => setError(errorKey(e)));

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('rec.account')} value={bankId} onChange={(e) => setBankId(e.target.value)}
          options={[['', t('common.select')], ...(banks.data ?? []).filter((b) => !b.isChit).map((b) => [b.id, `${b.bankName} ${b.accountNumber}`])]} />
        <Field label={t('rec.statementDate')} type="date" value={date} onChange={(e) => setDate(e.target.value || todayIST())} />
      </div>
      {error && <Alert>{t(error)}</Alert>}
      {bankId && (
        <Loaded state={state}>
          {(r) => (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                {[['rec.book', r.book], ['rec.notCredited', r.notCredited], ['rec.notPresented', r.notPresented], ['rec.expected', r.expected]].map(([label, value]) => (
                  <Card key={label}><p className="text-sm text-muted">{t(label)}</p><p className="text-lg font-semibold">{formatINR(value)}</p></Card>
                ))}
              </div>
              <DataTable rows={r.lines} columns={[
                ['pay.date', (l) => formatDate(l.date)],
                ['acc.narration', (l) => l.narration],
                ['vch.refNo', (l) => l.reference],
                ['acc.debit', (l) => formatINR(l.debit)],
                ['acc.credit', (l) => formatINR(l.credit)],
                ['rec.cleared', (l) => (manage
                  ? <input type="date" aria-label={`${t('rec.cleared')} ${l.narration}`} value={l.clearedOn ?? ''} min={l.date} max={todayIST()} onChange={(e) => clear(l, e.target.value)}
                      className="h-9 rounded-xl border border-line bg-card px-2" />
                  : formatDate(l.clearedOn))],
              ]} />
              {manage && <Button onClick={() => setSaving(true)}>{t('rec.save')}</Button>}
              <h2 className="font-semibold">{t('rec.history')}</h2>
              <DataTable rows={r.history} columns={[
                ['rec.statementDate', (h) => <>{formatDate(h.statementDate)}<span className="block text-muted">{[h.statementRef, h.remarks].filter(Boolean).join(' · ')}</span></>],
                ['rec.statement', (h) => formatINR(h.statementBalance)],
                ['rec.book', (h) => formatINR(h.bookBalance)],
                ['rec.notCredited', (h) => (h.notCredited === null ? '—' : formatINR(h.notCredited))],
                ['rec.notPresented', (h) => (h.notPresented === null ? '—' : formatINR(h.notPresented))],
                ['rec.by', (h) => h.reconciledBy],
              ]} />
            </>
          )}
        </Loaded>
      )}
      {saving && (
        <FormDialog title="rec.save" onClose={() => setSaving(false)} schema={statementSchema} fields={[{ name: 'statementBalance', label: 'rec.statement', required: true }, { name: 'statementRef', label: 'rec.statementRef' }, { name: 'remarks', label: 'pay.remarks', wide: true }]}
          onSubmit={async (values) => { await api.post(`${base}/reconciliation`, { ...values, bankAccountId: bankId, date }); setSaving(false); state.reload(); }} />
      )}
    </>
  );
}

export function CashCounts({ temple, can }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}/cash-counts`;
  const list = useFetch(base);
  const [adding, setAdding] = useState(false);
  return (
    <>
      {can('bank:reconcile') && <div className="flex justify-end"><Button onClick={() => setAdding(true)}>{t('rec.countCash')}</Button></div>}
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ['pay.date', (c) => formatDate(c.date)],
            ['rec.counted', (c) => formatINR(c.counted)],
            ['rec.book', (c) => formatINR(c.bookBalance)],
            ['rec.difference', (c) => formatINR(c.difference)],
            ['fest.notes', (c) => c.note],
          ]} />
        )}
      </Loaded>
      {adding && (
        <FormDialog title="rec.countCash" onClose={() => setAdding(false)} schema={cashSchema} values={{ date: todayIST() }}
          fields={[{ name: 'date', label: 'pay.date', type: 'date' }, { name: 'counted', label: 'rec.counted' }, { name: 'note', label: 'fest.notes', wide: true }]}
          onSubmit={async (values) => { await api.post(base, values); setAdding(false); list.reload(); }} />
      )}
    </>
  );
}

export function Years({ temple, can }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}/financial-years`;
  const list = useFetch(base);
  const [closing, setClosing] = useState(null);
  const [error, setError] = useState(null);
  const close = () =>
    api.post(`${base}/${closing.id}/close`).then(() => { setError(null); list.reload(); }).catch((e) => setError(errorKey(e))).finally(() => setClosing(null));
  return (
    <>
      {error && <Alert>{t(error)}</Alert>}
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ['year.label', (y) => y.label],
            ['plan.start', (y) => formatDate(y.startDate)],
            ['plan.end', (y) => formatDate(y.endDate)],
            ['common.status', (y) => t(`ystatus.${y.status}`)],
            ['common.actions', (y) => y.status === 'OPEN' && y.endDate < todayIST() && can('year:close') && <RowAction icon={Lock} label={t('year.close')} onClick={() => setClosing(y)} />],
          ]} />
        )}
      </Loaded>
      {closing && <ConfirmDialog title={`${t('year.close')} ${closing.label}`} message={t('year.warning')} onClose={() => setClosing(null)} onConfirm={close} />}
    </>
  );
}
