import { Eye, Pencil, Power, PowerOff, Settings } from 'lucide-react';
import RowAction from '@/components/RowAction';
import Loader from '@/components/Loader';
import { useState } from 'react';
import DataTable from '@/components/DataTable';
import { PageHeader } from '@/components/Page';
import RecordForm from '@/components/RecordForm';
import { Alert, Button } from '@/components/ui';
import { ConfirmDialog, Modal } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { useTemples } from '@/context/TempleContext';
import { useFetch } from '@/hooks/useFetch';
import { contactFields } from '@/modules/fields';
import { api, errorKey } from '@/services/api';
import { templeCreateSchema, templeSchema } from '@/validations/records';
import TempleSettings from '@/modules/TempleSettings';

const CATEGORIES = ['SHIVA', 'VISHNU', 'AMMAN', 'MURUGAN', 'VINAYAGAR', 'VILLAGE', 'OTHER'];

export default function Temples() {
  const { user } = useAuth();
  const { t, lang } = usePreferences();
  const { temples, loading, failed, select, temple: current, reload } = useTemples();
  const [editing, setEditing] = useState(null); // {} for a new temple
  const [changing, setChanging] = useState(null);
  const [settings, setSettings] = useState(null);
  const canCreate = user.roles.some((r) => r === 'SUPER_ADMIN' || r === 'ORG_ADMIN');
  const organisations = useFetch(canCreate ? '/organisations' : null);

  const months = Array.from({ length: 12 }, (_, i) => [i + 1, new Intl.DateTimeFormat(lang === 'ta' ? 'ta-IN' : 'en-IN', { month: 'long' }).format(new Date(2026, i, 1))]);
  const isNew = editing && !editing.id;
  const fields = [
    ...(isNew
      ? [
          { name: 'organisationId', label: 'temple.organisation', options: (organisations.data ?? []).map((o) => [o.id, o.name]), required: true },
          { name: 'code', label: 'temple.code', required: true },
        ]
      : []),
    { name: 'name', label: 'temple.name', required: true },
    { name: 'nameTa', label: 'temple.nameTa' },
    { name: 'fyStartMonth', label: 'temple.fy', options: months },
    { name: 'category', label: 'temple.category', options: [['', '—'], ...CATEGORIES.map((x) => [x, t(`tcat.${x}`)])], required: true },
    { name: 'mainDeity', label: 'temple.deity', required: true },
    { name: 'hrceNumber', label: 'temple.hrce' },
    { name: 'establishedYear', label: 'temple.year' },
    { name: 'darshanHours', label: 'temple.hours' },
    { name: 'contactPerson', label: 'org.contact', required: true },
    // A temple cannot be saved without these.
    ...contactFields.map((f) => ({ ...f, required: ['phone', 'city', 'district', 'state'].includes(f.name) })),
  ];

  const save = async (values) => {
    if (isNew) {
      const { data } = await api.post('/temples', values);
      select(data.data.id);
    } else {
      await api.patch(`/temples/${editing.id}`, values);
    }
    await reload();
    setEditing(null);
  };

  const toggle = async () => {
    try {
      await api.patch(`/temples/${changing.id}`, { isActive: !changing.isActive });
      await reload();
      setChanging(null);
    } catch (error) {
      setChanging({ ...changing, error: t(errorKey(error)) });
    }
  };

  if (loading) return <Loader />;
  return (
    <div className="space-y-4">
      <PageHeader title={t('nav.temples')}>
        {canCreate && <Button onClick={() => setEditing({ fyStartMonth: 4, state: 'Tamil Nadu' })}>{t('temple.add')}</Button>}
      </PageHeader>
      {failed && <Alert>{t('error.generic')}</Alert>}
      <DataTable
        rows={temples}
        columns={[
          ['temple.code', (r) => r.code],
          ['temple.name', (r) => <>{r.name}{r.nameTa && <span className="block text-muted">{r.nameTa}</span>}</>],
          ['temple.organisation', (r) => r.organisation.name],
          ['temple.deity', (r) => <>{r.mainDeity || '—'}<span className="block text-muted">{t(`tcat.${r.category}`)}</span></>],
          ['field.city', (r) => [r.city, r.district].filter(Boolean).join(', ') || '—'],
          ['org.contact', (r) => (r.contactPerson ? <>{r.contactPerson}<span className="block text-muted">{r.phone}</span></> : '—')],
          ['common.status', (r) => t(r.isActive ? 'common.active' : 'common.inactive')],
          ['common.actions', (r) => (
            <div className="flex gap-1">
              <RowAction icon={Eye} label={t('common.view')} aria-pressed={current?.id === r.id} onClick={() => select(r.id)} />
              {r.permissions.includes('temple:update') && (
                <>
                  <RowAction icon={Pencil} label={t('common.edit')} onClick={() => setEditing(r)} />
                  <RowAction icon={Settings} label={t('temple.settings')} onClick={() => setSettings(r)} />
                  <RowAction icon={r.isActive ? PowerOff : Power} label={t(r.isActive ? 'common.deactivate' : 'common.activate')} onClick={() => setChanging(r)} />
                </>
              )}
            </div>
          )],
        ]}
      />
      {changing && <ConfirmDialog title={changing.name} message={t('temple.statusConfirm')} error={changing.error} onConfirm={toggle} onClose={() => setChanging(null)} />}
      {settings && (
        <Modal title={t('temple.settings')} onClose={() => setSettings(null)}>
          <TempleSettings temple={settings} onSaved={async () => { await reload(); setSettings(null); }} />
        </Modal>
      )}
      {editing && (!isNew || organisations.data) && (
        <Modal title={t(isNew ? 'temple.add' : 'temple.edit')} onClose={() => setEditing(null)}>
          <RecordForm fields={fields} schema={isNew ? templeCreateSchema : templeSchema} values={editing} onSubmit={save} onCancel={() => setEditing(null)} />
        </Modal>
      )}
    </div>
  );
}
