import { useState } from 'react';
import { PageHeader } from '@/components/Page';
import RecordForm from '@/components/RecordForm';
import { Alert, Button, Card } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { formatDateTime } from '@/utils/format';
import { changePasswordSchema } from '@/validations/records';

const fields = [
  { name: 'currentPassword', label: 'auth.currentPassword', type: 'password', wide: true, required: true },
  { name: 'password', label: 'auth.newPassword', type: 'password', required: true },
  { name: 'confirm', label: 'auth.confirmPassword', type: 'password', required: true },
];

export default function ChangePassword({ forced }) {
  const { user, changePassword, logout } = useAuth();
  const { t } = usePreferences();
  const [done, setDone] = useState(0);
  const [show, setShow] = useState(false);
  const shown = show ? fields.map((f) => ({ ...f, type: 'text' })) : fields;
  const details = [
    ['user.fullName', user.fullName],
    ['field.email', user.email],
    ['account.role', [...new Set([...user.roles, ...(user.templeRoles ?? [])])].map((r) => t(`role.${r}`)).join(', ')],
    ['account.changed', user.passwordChangedAt ? formatDateTime(user.passwordChangedAt) : t('account.neverChanged')],
  ];

  return (
    <div className={forced ? 'mx-auto max-w-xl space-y-4 p-4' : 'max-w-xl space-y-4'}>
      <PageHeader title={t('nav.password')}>{forced && <Button variant="outline" onClick={logout}>{t('auth.signOut')}</Button>}</PageHeader>
      {forced && <Alert>{t('auth.mustChange')}</Alert>}
      {done > 0 && <Alert tone="success">{t('common.saved')}</Alert>}
      <Card>
        <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
          {details.map(([label, value]) => (
            <div key={label}><dt className="text-muted">{t(label)}</dt><dd className="font-medium break-words">{value || '—'}</dd></div>
          ))}
        </dl>
      </Card>
      <Card>
        <RecordForm key={done} fields={shown} schema={changePasswordSchema} onSubmit={async ({ currentPassword, password }) => {
          await changePassword({ currentPassword, password });
          setDone((n) => n + 1);
        }}>
          <p className="text-sm text-muted">{t('account.rules')}</p>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> {t('account.show')}
          </label>
        </RecordForm>
      </Card>
    </div>
  );
}
