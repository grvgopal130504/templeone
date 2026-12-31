import { Pencil } from 'lucide-react';
import RowAction from '@/components/RowAction';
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

const TYPES = ['TRUST', 'SOCIETY', 'BOARD', 'PRIVATE'];

export default function Organisations() {
  const { user } = useAuth();
  const { t } = usePreferences();
  const list = useFetch('/organisations');
  const [editing, setEditing] = useState(null);
  if (!user.roles.includes('SUPER_ADMIN')) return <Alert>{t('common.noAccess')}</Alert>;

  const fields = [
    { name: 'name', label: 'org.name', required: true },
    { name: 'nameTa', label: 'temple.nameTa' },
    { name: 'type', label: 'org.type', required: true, options: TYPES.map((x) => [x, t(`orgtype.${x}`)]) },
    { name: 'registrationNumber', label: 'org.regNo' },
    { name: 'registrationDate', label: 'org.regDate', type: 'date' },
    { name: 'pan', label: 'org.pan' },
    { name: 'taxExemptionNumber', label: 'org.taxNo' },
    { name: 'contactPerson', label: 'org.contact', required: true },
    { name: 'phone', label: 'field.phone', type: 'tel', required: true },
    { name: 'email', label: 'field.email', type: 'email' },
    { name: 'address', label: 'field.address', multiline: true },
    { name: 'city', label: 'field.city', required: true },
    { name: 'district', label: 'field.district', required: true },
    { name: 'state', label: 'field.state', required: true },
    { name: 'pincode', label: 'field.pincode' },
  ];

  const save = async (values) => {
    await (editing.id ? api.patch(`/organisations/${editing.id}`, values) : api.post('/organisations', values));
    setEditing(null);
    list.reload();
  };

  return (
    <div className="space-y-4">
      <PageHeader title={t('nav.organisations')}>
        <Button onClick={() => setEditing({ state: 'Tamil Nadu' })}>{t('org.add')}</Button>
      </PageHeader>
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ['org.name', (r) => <>{r.name}{r.nameTa && <span className="block text-muted">{r.nameTa}</span>}</>],
            ['org.type', (r) => t(`orgtype.${r.type}`)],
            ['org.regNo', (r) => r.registrationNumber || '—'],
            ['org.contact', (r) => (r.contactPerson ? <>{r.contactPerson}<span className="block text-muted">{r.phone}</span></> : '—')],
            ['field.city', (r) => [r.city, r.district].filter(Boolean).join(', ') || '—'],
            ['nav.temples', (r) => r.templeCount],
            ['common.actions', (r) => <RowAction icon={Pencil} label={t('common.edit')} onClick={() => setEditing(r)} />],
          ]} />
        )}
      </Loaded>
      {editing && (
        <Modal title={t(editing.id ? 'org.edit' : 'org.add')} onClose={() => setEditing(null)}>
          <RecordForm fields={fields} schema={organisationSchema} values={editing} onSubmit={save} onCancel={() => setEditing(null)} />
        </Modal>
      )}
    </div>
  );
}
