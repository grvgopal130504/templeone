import { Trash2 } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import DataTable from '@/components/DataTable';
import { Loaded, PageHeader } from '@/components/Page';
import RecordForm from '@/components/RecordForm';
import RequireTemple from '@/components/RequireTemple';
import { Button } from '@/components/ui';
import { ConfirmDialog, Modal } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api, errorKey } from '@/services/api';
import { formatDate } from '@/utils/format';
import { grantSchema } from '@/validations/records';

const TEMPLE_ROLES = ['TEMPLE_ADMIN', 'TRUSTEE', 'TREASURER', 'ACCOUNTANT', 'COLLECTION_AGENT', 'COMMITTEE_MEMBER', 'AUDITOR', 'MEMBER'];

function Access({ temple, manage }) {
  const { user } = useAuth();
  const { t } = usePreferences();
  const base = `/temples/${temple.id}/users`;
  const list = useFetch(base);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null);
  const isOrgAdmin = user.roles.some((r) => r === 'SUPER_ADMIN' || r === 'ORG_ADMIN');
  const roles = TEMPLE_ROLES.filter((r) => isOrgAdmin || r !== 'TEMPLE_ADMIN');
  const mayRemove = (r) => manage && r.userId !== user.id && (isOrgAdmin || r.role !== 'TEMPLE_ADMIN');

  const grant = async (values) => {
    await api.post(base, values);
    setAdding(false);
    list.reload();
  };
  const revoke = async () => {
    try {
      await api.delete(`${base}/${removing.userId}/roles/${removing.role}`);
      setRemoving(null);
      list.reload();
    } catch (error) {
      setRemoving({ ...removing, error: t(errorKey(error)) });
    }
  };

  return (
    <>
      <PageHeader title={t('nav.access')}>{manage && <Button onClick={() => setAdding(true)}>{t('access.add')}</Button>}</PageHeader>
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows.map((r) => ({ ...r, id: `${r.userId}-${r.role}` }))} columns={[
            ['user.fullName', (r) => r.fullName],
            ['field.email', (r) => <>{r.email}{r.phone && <span className="block text-muted">{r.phone}</span>}</>],
            ['access.role', (r) => <>{t(`role.${r.role}`)}{r.note && <span className="block text-muted">{r.note}</span>}</>],
            ['access.validUntil', (r) => (r.validUntil ? formatDate(r.validUntil) : t('access.noEnd'))],
            ['access.lastSignIn', (r) => (r.lastLoginAt ? formatDate(r.lastLoginAt.slice(0, 10)) : t('access.never'))],
            ['common.status', (r) => t(!r.isActive ? 'common.inactive' : r.expired ? 'access.expired' : 'common.active')],
            ['common.actions', (r) => mayRemove(r) && <RowAction icon={Trash2} label={t('common.remove')} danger onClick={() => setRemoving(r)} />],
          ]} />
        )}
      </Loaded>
      {adding && (
        <Modal title={t('access.add')} onClose={() => setAdding(false)}>
          <RecordForm
            fields={[
              { name: 'email', label: 'field.email', type: 'email', required: true },
              { name: 'role', label: 'access.role', options: roles.map((r) => [r, t(`role.${r}`)]), required: true },
              { name: 'fullName', label: 'user.fullName' },
              { name: 'password', label: 'user.tempPassword', type: 'password' },
              { name: 'phone', label: 'field.phone', type: 'tel' },
              { name: 'validUntil', label: 'access.validUntil', type: 'date' },
              { name: 'note', label: 'access.note', wide: true },
            ]}
            schema={grantSchema} values={{ role: 'TRUSTEE' }} onSubmit={grant} onCancel={() => setAdding(false)} submitLabel="access.add"
          >
            <p className="text-sm text-muted">{t('access.newHelp')}</p>
          </RecordForm>
        </Modal>
      )}
      {removing && <ConfirmDialog title={t('common.remove')} message={t('access.removeConfirm')} error={removing.error} onConfirm={revoke} onClose={() => setRemoving(null)} />}
    </>
  );
}

export default function TempleAccess() {
  return <RequireTemple permission="user:read">{(temple, can) => <Access temple={temple} manage={can('user:manage')} />}</RequireTemple>;
}
