import FormDialog from '@/components/FormDialog';
import { Modal } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api } from '@/services/api';
import { todayIST } from '@/utils/date';
import { expenseSchema } from '@/validations/expenses';

/** Create an expense, or edit a draft or rejected one. */
export default function ExpenseDialog({ templeId, expense, onClose, onSaved }) {
  const { t, lang } = usePreferences();
  const base = `/temples/${templeId}`;
  const options = useFetch(`${base}/expense-options`);
  const title = expense ? 'exp.edit' : 'exp.add';
  if (!options.data) return <Modal title={t(title)} onClose={onClose}><p role="status">{t(options.error ?? 'common.loading')}</p></Modal>;

  const { categories, vendors } = options.data;
  // Keep the expense's own festival listed, or saving would silently unlink it.
  const festivals = expense?.festivalId && !options.data.festivals.some((f) => f.id === expense.festivalId)
    ? [...options.data.festivals, { id: expense.festivalId, name: t('fest.closed') }]
    : options.data.festivals;
  const save = async (values) => {
    const { data } = await (expense ? api.patch(`${base}/expenses/${expense.id}`, values) : api.post(`${base}/expenses`, values));
    onSaved(data.data);
  };
  return (
    <FormDialog title={title} onClose={onClose} schema={expenseSchema} onSubmit={save}
      values={expense ? { ...expense, vendorId: expense.vendorId ?? '', festivalId: expense.festivalId ?? '', billNumber: expense.billNumber ?? '' } : { date: todayIST(), vendorId: '', festivalId: '', priority: 'NORMAL' }}
      fields={[
        { name: 'categoryId', label: 'exp.category', required: true, options: categories.map((c) => [c.id, (lang === 'ta' && c.nameTa) || c.name]) },
        { name: 'vendorId', label: 'exp.vendor', options: [['', t('common.none')], ...vendors.map((v) => [v.id, v.name])] },
        { name: 'payeeName', label: 'exp.payee', required: true, showIf: (v) => !v.vendorId },
        { name: 'amount', label: 'pay.amount', required: true },
        { name: 'date', label: 'exp.billDate', type: 'date', required: true },
        { name: 'billNumber', label: 'exp.billNumber' },
        { name: 'dueDate', label: 'exp.dueDate', type: 'date' },
        { name: 'priority', label: 'exp.priority', options: ['NORMAL', 'URGENT'].map((p) => [p, t(`priority.${p}`)]) },
        { name: 'requestedBy', label: 'exp.requestedBy' },
        ...(festivals.length ? [{ name: 'festivalId', label: 'fest.festival', options: [['', t('common.none')], ...festivals.map((f) => [f.id, f.name])] }] : []),
        { name: 'description', label: 'hundi.description', wide: true, required: true },
        { name: 'remarks', label: 'pay.remarks', wide: true },
      ]}
    />
  );
}
