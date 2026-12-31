import { Ban } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import DataTable from '@/components/DataTable';
import FormDialog from '@/components/FormDialog';
import { Loaded } from '@/components/Page';
import { Field } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api } from '@/services/api';
import { formatDate, formatINR } from '@/utils/format';
import { reasonSchema } from '@/validations/collections';
import { ReceiptButtons } from './PaymentDialog';

export default function Receipts({ temple, can }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}/receipts`;
  const [filter, setFilter] = useState({ q: '', from: '', to: '', page: 1 });
  const list = useFetch(base, { q: filter.q.trim() || undefined, from: filter.from || undefined, to: filter.to || undefined, page: filter.page });
  const [cancelling, setCancelling] = useState(null);
  const set = (key) => (e) => setFilter({ ...filter, [key]: e.target.value, page: 1 });

  const cancel = async (values) => {
    await api.post(`${base}/${cancelling.id}/cancel`, values);
    setCancelling(null);
    list.reload();
  };

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr]">
        <Field label={t('common.search')} value={filter.q} onChange={set('q')} />
        <Field label={t('col.from')} type="date" value={filter.from} onChange={set('from')} />
        <Field label={t('col.to')} type="date" value={filter.to} onChange={set('to')} />
      </div>
      <Loaded state={list}>
        {(rows, meta) => (
          <>
            <p className="text-sm">{t('col.total')}: <strong>{formatINR(meta.sum)}</strong></p>
            <DataTable rows={rows} meta={meta} onPage={(page) => setFilter({ ...filter, page })} columns={[
              ['col.receiptNo', (r) => r.receiptNo],
              ['pay.date', (r) => formatDate(r.date)],
              ['pay.payer', (r) => <>{r.payerName}<span className="block text-muted">{[r.payerPhone ?? r.donation?.donorPhone, r.inNameOf && `${t('pay.inName')}: ${r.inNameOf}`, r.remarks].filter(Boolean).join(' · ')}</span></>],
              ['pay.kind', (r) => r.donation?.fund.name ?? r.sandha?.subscription?.name ?? t(`kind.${r.category}`)],
              ['pay.amount', (r) => formatINR(r.amount)],
              ['pay.method', (r) => t(`method.${r.method}`)],
              ['common.status', (r) => (r.status === 'ISSUED' ? t('col.issued') : <>{t('col.cancelled')}<span className="block text-muted">{r.cancelReason}</span></>)],
              ['common.actions', (r) => (
                <div className="flex gap-1">
                  <ReceiptButtons icons templeId={temple.id} receipt={r} />
                  {can('collection:cancel') && r.status === 'ISSUED' && <RowAction icon={Ban} label={t('col.cancelReceipt')} danger onClick={() => setCancelling(r)} />}
                </div>
              )],
            ]} />
          </>
        )}
      </Loaded>
      {cancelling && (
        <FormDialog title="col.cancelReceipt" onClose={() => setCancelling(null)} fields={[{ name: 'reason', label: 'col.reason', wide: true }]}
          schema={reasonSchema} onSubmit={cancel} submitLabel="common.confirm">
          <p className="text-sm">{cancelling.receiptNo} · {formatINR(cancelling.amount)}</p>
        </FormDialog>
      )}
    </>
  );
}
