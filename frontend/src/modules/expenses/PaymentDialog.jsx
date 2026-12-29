import { useState } from 'react';
import FormDialog from '@/components/FormDialog';
import { Modal } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api } from '@/services/api';
import { todayIST } from '@/utils/date';
import { formatINR } from '@/utils/format';
import { paymentSchema } from '@/validations/expenses';

export default function PaymentDialog({ templeId, expense, onClose, onPaid }) {
  const { t } = usePreferences();
  const options = useFetch(`/temples/${templeId}/expense-options`);
  // One key per form, so a retry after a lost reply cannot pay twice.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  if (!options.data) return <Modal title={t('exp.pay')} onClose={onClose}><p role="status">{t(options.error ?? 'common.loading')}</p></Modal>;

  const paidByBank = (v) => v.method !== 'CASH';
  return (
    <FormDialog title="exp.pay" onClose={onClose} schema={paymentSchema} values={{ date: todayIST(), method: 'CASH', amount: expense.balance, bankAccountId: '' }}
      onSubmit={async (values) => {
        await api.post(`/temples/${templeId}/expenses/${expense.id}/payments`, { ...values, idempotencyKey });
        onPaid();
      }}
      fields={[
        { name: 'amount', label: 'pay.amount' },
        { name: 'date', label: 'pay.date', type: 'date' },
        { name: 'method', label: 'pay.method', options: ['CASH', 'UPI', 'BANK_TRANSFER', 'CHEQUE', 'ONLINE'].map((m) => [m, t(`method.${m}`)]) },
        { name: 'bankAccountId', label: 'exp.paidFrom', options: [['', t('common.none')], ...options.data.banks.map((b) => [b.id, b.label])], showIf: paidByBank },
        { name: 'reference', label: 'exp.reference', showIf: paidByBank },
      ]}
    >
      <p className="text-sm">{expense.payeeName} · {t('exp.owed')}: {formatINR(expense.balance)}</p>
    </FormDialog>
  );
}
