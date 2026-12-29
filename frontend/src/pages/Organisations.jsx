import { useState } from 'react';
import DataTable from '@/components/DataTable';
import { Loaded, PageHeader } from '@/components/Page';
import RecordForm from '@/components/RecordForm';
import { Alert, Button } from '@/components/ui';
import { Modal } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api } from '@/services/api';
import { organisationSchema } from '@/validations/records';

export default function Organisations() {
  const { user } = useAuth();
  const { t } = usePreferences();
  const list = useFetch('/organisations');
  const [editing, setEditing] = useState(null);
  if (!user.roles.includes('SUPER_ADMIN')) return <Alert>{t('common.noAccess')}</Alert>;

  const save = async (values) => {
    await (editing.id ? api.patch(`/organisations/${editing.id}`, values) : api.post('/organisations', values));
    setEditing(null);
    list.reload();
  };

  return (
    <div className="space-y-4">
      <PageHeader title={t('nav.organisations')}>
        <Button onClick={() => setEditing({})}>{t('org.add')}</Button>
      </PageHeader>
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ['org.name', (r) => r.name],
            ['common.actions', (r) => <Button variant="outline" onClick={() => setEditing(r)}>{t('common.edit')}</Button>],
          ]} />
        )}
      </Loaded>
      {editing && (
        <Modal title={t(editing.id ? 'org.edit' : 'org.add')} onClose={() => setEditing(null)}>
          <RecordForm fields={[{ name: 'name', label: 'org.name', wide: true }]} schema={organisationSchema} values={editing} onSubmit={save} onCancel={() => setEditing(null)} />
        </Modal>
      )}
    </div>
  );
}
