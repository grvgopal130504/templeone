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

  const { categories, vendors, festivals } = options.data;
  const save = async (values) => {
    const { data } = await (expense ? api.patch(`${base}/expenses/${expense.id}`, values) : api.post(`${base}/expenses`, values));
    onSaved(data.data);
  };
  return (
    <FormDialog title={title} onClose={onClose} schema={expenseSchema} onSubmit={save}
      values={expense ? { ...expense, vendorId: expense.vendorId ?? '', festivalId: expense.festivalId ?? '', billNumber: expense.billNumber ?? '' } : { date: todayIST(), vendorId: '', festivalId: '' }}
      fields={[
        { name: 'categoryId', label: 'exp.category', options: categories.map((c) => [c.id, (lang === 'ta' && c.nameTa) || c.name]) },
        { name: 'vendorId', label: 'exp.vendor', options: [['', t('common.none')], ...vendors.map((v) => [v.id, v.name])] },
        { name: 'payeeName', label: 'exp.payee', showIf: (v) => !v.vendorId },
        { name: 'amount', label: 'pay.amount' },
        { name: 'date', label: 'exp.billDate', type: 'date' },
        { name: 'billNumber', label: 'exp.billNumber' },
        ...(festivals.length ? [{ name: 'festivalId', label: 'fest.festival', options: [['', t('common.none')], ...festivals.map((f) => [f.id, f.name])] }] : []),
        { name: 'description', label: 'hundi.description', wide: true },
      ]}
    />
  );
}
