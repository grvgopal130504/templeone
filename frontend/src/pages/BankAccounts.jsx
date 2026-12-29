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
import { bankSchema } from '@/validations/records';

const fields = ['bankName', 'branch', 'accountName', 'accountNumber', 'ifsc'].map((name) => ({ name, label: `bank.${name}` }));

function Accounts({ temple, manage }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}/bank-accounts`;
  const list = useFetch(base);
  const [editing, setEditing] = useState(null);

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
            ['bank.accountName', (r) => r.accountName],
            ['bank.accountNumber', (r) => r.accountNumber],
            ['bank.ifsc', (r) => r.ifsc],
            ['common.status', (r) => t(r.isActive ? 'common.active' : 'common.inactive')],
            ...(manage
              ? [['common.actions', (r) => (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => setEditing(r)}>{t('common.edit')}</Button>
                    <Button variant="ghost" onClick={() => api.patch(`${base}/${r.id}`, { isActive: !r.isActive }).then(list.reload)}>
                      {t(r.isActive ? 'common.deactivate' : 'common.activate')}
                    </Button>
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
