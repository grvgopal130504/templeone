import { Ban, Check, Undo2 } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import DataTable from '@/components/DataTable';
import FormDialog from '@/components/FormDialog';
import { Loaded } from '@/components/Page';
import { Alert, Button, Field } from '@/components/ui';
import { Modal } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api, errorKey } from '@/services/api';
import { todayIST } from '@/utils/date';
import { formatDate, formatINR } from '@/utils/format';
import { reasonSchema } from '@/validations/accounting';

const TYPES = ['RECEIPT', 'PAYMENT', 'CONTRA', 'JOURNAL', 'OPENING'];
const blank = () => ({ accountId: '', debit: '', credit: '' });

function VoucherDialog({ base, onClose, onSaved }) {
  const { t, lang } = usePreferences();
  const accounts = useFetch(`${base}/accounts`);
  const [form, setForm] = useState({ type: 'RECEIPT', date: todayIST(), narration: '', partyName: '', referenceNo: '', referenceDate: '', lines: [blank(), blank()] });
  const [error, setError] = useState(null);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setLine = (i, patch) => set({ lines: form.lines.map((l, j) => (i === j ? { ...l, ...patch } : l)) });
  const options = [['', t('common.select')], ...(accounts.data ?? []).filter((a) => a.isActive).map((a) => [a.id, (lang === 'ta' && a.nameTa) || a.name])];

  const save = async (e) => {
    e.preventDefault();
    try {
      await api.post(`${base}/vouchers`, { ...form, lines: form.lines.filter((l) => l.accountId) });
      onSaved();
    } catch (err) {
      setError(errorKey(err));
    }
  };
  return (
    <Modal title={t('vch.add')} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('vch.type')} value={form.type} onChange={(e) => set({ type: e.target.value })} options={TYPES.map((v) => [v, t(`vtype.${v}`)])} />
          <Field label={t('pay.date')} type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} />
        </div>
        <Field label={t('acc.narration')} value={form.narration} onChange={(e) => set({ narration: e.target.value })} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={t('vch.party')} value={form.partyName} maxLength={150} onChange={(e) => set({ partyName: e.target.value })} />
          <Field label={t('vch.refNo')} value={form.referenceNo} maxLength={60} onChange={(e) => set({ referenceNo: e.target.value })} />
          <Field label={t('vch.refDate')} type="date" value={form.referenceDate} onChange={(e) => set({ referenceDate: e.target.value })} />
        </div>
        <p className="text-sm text-muted">{t(`vhint.${form.type}`)}</p>
        {form.lines.map((line, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[1fr_8rem_8rem]">
            <Field label={`${t('acc.account')} ${i + 1}`} value={line.accountId} onChange={(e) => setLine(i, { accountId: e.target.value })} options={options} />
            <Field label={`${t('acc.debit')} ${i + 1}`} inputMode="decimal" value={line.debit} onChange={(e) => setLine(i, { debit: e.target.value })} />
            <Field label={`${t('acc.credit')} ${i + 1}`} inputMode="decimal" value={line.credit} onChange={(e) => setLine(i, { credit: e.target.value })} />
          </div>
        ))}
        {error && <Alert>{t(error)}</Alert>}
        <div className="flex justify-between gap-2">
          <Button variant="ghost" onClick={() => set({ lines: [...form.lines, blank()] })}>{t('vch.addLine')}</Button>
          <Button type="submit">{t('common.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Vouchers({ temple, can }) {
  const { t, lang } = usePreferences();
  const base = `/temples/${temple.id}`;
  const [page, setPage] = useState(1);
  const list = useFetch(`${base}/vouchers`, { page });
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState(null);
  const done = () => { setDialog(null); setError(null); list.reload(); };
  const approve = (v) => api.post(`${base}/vouchers/${v.id}/approve`).then(done).catch((e) => setError(errorKey(e)));

  return (
    <>
      {can('voucher:create') && <div className="flex justify-end"><Button onClick={() => setDialog({ add: true })}>{t('vch.add')}</Button></div>}
      {error && <Alert>{t(error)}</Alert>}
      <Loaded state={list}>
        {(rows, meta) => (
          <DataTable rows={rows} meta={meta} onPage={setPage} columns={[
            ['acc.entry', (v) => v.voucherNo],
            ['pay.date', (v) => formatDate(v.date)],
            ['vch.type', (v) => t(`vtype.${v.type}`)],
            ['acc.narration', (v) => (
              <>
                {v.narration}
                <span className="block text-muted">{[v.partyName, v.referenceNo, v.referenceDate && formatDate(v.referenceDate)].filter(Boolean).join(' · ')}</span>
                {v.lines.map((l, i) => <span key={i} className="block text-muted">{(lang === 'ta' && l.nameTa) || l.name} · {l.debit ? `${t('acc.debit')} ${formatINR(l.debit)}` : `${t('acc.credit')} ${formatINR(l.credit)}`}</span>)}
              </>
            )],
            ['pay.amount', (v) => formatINR(v.amount)],
            ['common.status', (v) => (
              <>
                {t(`vstatus.${v.status}`)}
                {v.enteredBy && <span className="block text-muted">{t('vch.enteredBy')}: {v.enteredBy}</span>}
                {v.approvedByName && <span className="block text-muted">{t('vch.approvedBy')}: {v.approvedByName}</span>}
                {v.reason && <span className="block text-muted">{t('col.reason')}: {v.reason}</span>}
              </>
            )],
            ['common.actions', (v) => (
              <div className="flex gap-1">
                {v.status === 'DRAFT' && can('voucher:approve') && <RowAction icon={Check} label={t('exp.approve')} onClick={() => approve(v)} />}
                {v.status === 'DRAFT' && can('voucher:create') && <RowAction icon={Ban} label={t('common.cancel')} danger onClick={() => setDialog({ action: 'cancel', v })} />}
                {v.status === 'POSTED' && can('voucher:approve') && <RowAction icon={Undo2} label={t('vch.reverse')} onClick={() => setDialog({ action: 'reverse', v })} />}
              </div>
            )],
          ]} />
        )}
      </Loaded>
      {dialog?.add && <VoucherDialog base={base} onClose={() => setDialog(null)} onSaved={done} />}
      {dialog?.action && (
        <FormDialog title={dialog.action === 'cancel' ? 'common.cancel' : 'vch.reverse'} submitLabel="common.confirm" onClose={() => setDialog(null)} schema={reasonSchema}
          fields={[{ name: 'reason', label: 'col.reason', wide: true }]}
          onSubmit={async (values) => { await api.post(`${base}/vouchers/${dialog.v.id}/${dialog.action}`, values); done(); }} />
      )}
    </>
  );
}
