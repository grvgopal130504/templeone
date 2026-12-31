import { KeyRound, Pencil, Power, PowerOff } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import DataTable from '@/components/DataTable';
import { Loaded, PageHeader } from '@/components/Page';
import RecordForm from '@/components/RecordForm';
import { Alert, Button } from '@/components/ui';
import { ConfirmDialog, Modal } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api, errorKey } from '@/services/api';
import { formatDateTime } from '@/utils/format';
import FormDialog from '@/components/FormDialog';
import { userEditSchema, userSchema } from '@/validations/records';

function Accounts({ user }) {
  const { t } = usePreferences();
  const list = useFetch('/users');
  const organisations = useFetch('/organisations');
  const [adding, setAdding] = useState(false);
  const [changing, setChanging] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [editing, setEditing] = useState(null);
  const superAdmin = user.roles.includes('SUPER_ADMIN');

  const create = async (values) => {
    await api.post('/users', values);
    setAdding(false);
    list.reload();
  };
  const toggle = async () => {
    try {
      await api.patch(`/users/${changing.id}`, { isActive: !changing.isActive });
      setChanging(null);
      list.reload();
    } catch (error) {
      setChanging({ ...changing, error: t(errorKey(error)) });
    }
  };
  const mayChange = (r) => r.id !== user.id && (superAdmin || !r.roles.some((x) => x === 'SUPER_ADMIN' || x === 'ORG_ADMIN'));

  return (
    <div className="space-y-4">
      <PageHeader title={t('nav.users')}>
        <Button disabled={!organisations.data?.length} onClick={() => setAdding(true)}>{t('user.add')}</Button>
      </PageHeader>
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ['user.fullName', (r) => <>{r.fullName}<span className="block text-muted">{[r.designation, ...r.roles.map((x) => t(`role.${x}`))].filter(Boolean).join(' · ')}</span></>],
            ['field.email', (r) => <>{r.email}<span className="block text-muted">{r.phone}</span></>],
            ['temple.organisation', (r) => r.organisation?.name],
            ['user.temples', (r) => r.temples.map((a) => <span key={`${a.name}${a.role}`} className="block">{a.name} <span className="text-muted">({t(`role.${a.role}`)})</span></span>)],
            ['user.lastLogin', (r) => (r.lastLoginAt ? formatDateTime(r.lastLoginAt) : '—')],
            ['common.status', (r) => <>{t(r.isActive ? 'common.active' : 'common.inactive')}<span className="block text-muted">{[r.locked && t('user.locked'), r.mustChangePassword && t('user.mustChange')].filter(Boolean).join(' · ')}</span></>],
            ['common.actions', (r) => mayChange(r) && (
              <div className="flex gap-1">
                <RowAction icon={Pencil} label={t('common.edit')} onClick={() => setEditing(r)} />
                <RowAction icon={r.isActive ? PowerOff : Power} label={t(r.isActive ? 'common.deactivate' : 'common.activate')} onClick={() => setChanging(r)} />
                <RowAction icon={KeyRound} label={t('user.resetPassword')} onClick={() => setResetting(r)} />
              </div>
            )],
          ]} />
        )}
      </Loaded>
      {adding && (
        <Modal title={t('user.add')} onClose={() => setAdding(false)}>
          <RecordForm
            fields={[
              { name: 'organisationId', label: 'temple.organisation', options: organisations.data.map((o) => [o.id, o.name]), wide: true, required: true },
              { name: 'fullName', label: 'user.fullName', required: true },
              { name: 'email', label: 'field.email', type: 'email', required: true },
              { name: 'password', label: 'user.tempPassword', type: 'password', required: true },
              { name: 'phone', label: 'field.phone', type: 'tel' },
              { name: 'designation', label: 'user.designation' },
              ...(superAdmin ? [{ name: 'orgAdmin', label: 'user.orgAdmin', type: 'checkbox' }] : []),
            ]}
            schema={userSchema} onSubmit={create} onCancel={() => setAdding(false)}
          />
        </Modal>
      )}
      {editing && (
        <FormDialog title="user.edit" onClose={() => setEditing(null)} schema={userEditSchema}
          values={{ fullName: editing.fullName, phone: editing.phone ?? '', designation: editing.designation ?? '' }}
          fields={[{ name: 'fullName', label: 'user.fullName', required: true, wide: true }, { name: 'phone', label: 'field.phone', type: 'tel' }, { name: 'designation', label: 'user.designation' }]}
          onSubmit={async (values) => { await api.patch(`/users/${editing.id}`, values); setEditing(null); list.reload(); }} />
      )}
      {resetting && (
        <FormDialog title="user.resetPassword" onClose={() => setResetting(null)} schema={userSchema.pick({ password: true })}
          fields={[{ name: 'password', label: 'user.tempPassword', type: 'password', wide: true }]}
          onSubmit={async (values) => { await api.post(`/users/${resetting.id}/password`, values); setResetting(null); }} />
      )}
      {changing && (
        <ConfirmDialog title={changing.fullName} message={t('user.statusConfirm')} error={changing.error} onConfirm={toggle} onClose={() => setChanging(null)} />
      )}
    </div>
  );
}

export default function Users() {
  const { user } = useAuth();
  const { t } = usePreferences();
  const allowed = user.roles.some((r) => r === 'SUPER_ADMIN' || r === 'ORG_ADMIN');
  return allowed ? <Accounts user={user} /> : <Alert>{t('common.noAccess')}</Alert>;
}
