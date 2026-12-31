import { Pencil, Power, PowerOff } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import DataTable from '@/components/DataTable';
import { Loaded, PageHeader } from '@/components/Page';
import RecordForm from '@/components/RecordForm';
import RequireTemple from '@/components/RequireTemple';
import { Button } from '@/components/ui';
import { Modal } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api } from '@/services/api';
import { formatDate } from '@/utils/format';
import { bankSchema } from '@/validations/records';

const TYPES = ['SAVINGS', 'CURRENT', 'FIXED_DEPOSIT', 'RECURRING'];

function Accounts({ temple, manage }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}/bank-accounts`;
  const list = useFetch(base);
  const [editing, setEditing] = useState(null);
  const required = (name, more) => ({ name, label: `bank.${name}`, required: true, ...more });
  const fields = [
    required('bankName'), required('branch'), required('accountName'),
    required('accountType', { options: TYPES.map((x) => [x, t(`atype.${x}`)]) }),
    required('accountNumber'), required('ifsc'),
    required('signatories', { wide: true }),
    { name: 'openedOn', label: 'bank.openedOn', type: 'date' },
    { name: 'upiId', label: 'bank.upiId' },
  ];

  const save = async ({ isChit, ...values }) => {
    // The chit marking is set once, when the account is added.
    await (editing.id ? api.patch(`${base}/${editing.id}`, values) : api.post(base, { ...values, isChit }));
    setEditing(null);
    list.reload();
  };

  return (
    <>
      <PageHeader title={t('nav.bank')}>{manage && <Button onClick={() => setEditing({})}>{t('bank.add')}</Button>}</PageHeader>
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ['bank.bankName', (r) => <>{r.bankName}<span className="block text-muted">{r.branch}{r.isChit && ` · ${t('bank.chitTag')}`}</span></>],
            ['bank.accountName', (r) => <>{r.accountName}<span className="block text-muted">{t(`atype.${r.accountType}`)}{r.openedOn && ` · ${formatDate(r.openedOn)}`}</span></>],
            ['bank.accountNumber', (r) => r.accountNumber],
            ['bank.signatories', (r) => r.signatories || '—'],
            ['bank.ifsc', (r) => <>{r.ifsc}{r.upiId && <span className="block text-muted">{r.upiId}</span>}</>],
            ['common.status', (r) => t(r.isActive ? 'common.active' : 'common.inactive')],
            ...(manage
              ? [['common.actions', (r) => (
                  <div className="flex gap-1">
                    <RowAction icon={Pencil} label={t('common.edit')} onClick={() => setEditing(r)} />
                    <RowAction icon={r.isActive ? PowerOff : Power} label={t(r.isActive ? 'common.deactivate' : 'common.activate')} onClick={() => api.patch(`${base}/${r.id}`, { isActive: !r.isActive }).then(list.reload)} />
                  </div>
                )]]
              : []),
          ]} />
        )}
      </Loaded>
      {editing && (
        <Modal title={t(editing.id ? 'bank.edit' : 'bank.add')} onClose={() => setEditing(null)}>
          <RecordForm fields={editing.id ? fields : [...fields, { name: 'isChit', label: 'bank.isChit', type: 'checkbox' }]} schema={bankSchema} values={editing} onSubmit={save} onCancel={() => setEditing(null)} />
        </Modal>
      )}
    </>
  );
}

export default function BankAccounts() {
  return <RequireTemple permission="bank:read">{(temple, can) => <Accounts temple={temple} manage={can('bank:manage')} />}</RequireTemple>;
}
