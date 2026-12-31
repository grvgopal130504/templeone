import DataTable from '@/components/DataTable';
import { Loaded } from '@/components/Page';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { formatDate, formatINR } from '@/utils/format';
import { ReceiptButtons } from './PaymentDialog';

export default function MemberPayments({ templeId, memberId }) {
  const { t } = usePreferences();
  const list = useFetch(`/temples/${templeId}/members/${memberId}/payments`);
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">{t('member.payments')}</h2>
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ['col.receiptNo', (r) => r.receiptNo],
            ['pay.date', (r) => formatDate(r.date)],
            ['pay.kind', (r) => r.donation?.fund.name ?? r.sandha?.subscription?.name ?? t(`kind.${r.category}`)],
            ['pay.amount', (r) => formatINR(r.amount)],
            ['common.status', (r) => t(r.status === 'ISSUED' ? 'col.issued' : 'col.cancelled')],
            ['common.actions', (r) => <div className="flex gap-1"><ReceiptButtons icons templeId={templeId} receipt={r} /></div>],
          ]} />
        )}
      </Loaded>
    </section>
  );
}
