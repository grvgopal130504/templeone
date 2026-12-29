import { useState } from 'react';
import { PageHeader } from '@/components/Page';
import RecordForm from '@/components/RecordForm';
import { Alert, Button, Card } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { changePasswordSchema } from '@/validations/records';

const fields = [
  { name: 'currentPassword', label: 'auth.currentPassword', type: 'password', wide: true },
  { name: 'password', label: 'auth.newPassword', type: 'password' },
  { name: 'confirm', label: 'auth.confirmPassword', type: 'password' },
];

export default function ChangePassword({ forced }) {
  const { changePassword, logout } = useAuth();
  const { t } = usePreferences();
  const [done, setDone] = useState(0);

  return (
    <div className={forced ? 'mx-auto max-w-xl space-y-4 p-4' : 'max-w-xl space-y-4'}>
      <PageHeader title={t('nav.password')}>{forced && <Button variant="outline" onClick={logout}>{t('auth.signOut')}</Button>}</PageHeader>
      {forced && <Alert>{t('auth.mustChange')}</Alert>}
      {done > 0 && <Alert tone="success">{t('common.saved')}</Alert>}
      <Card>
        <RecordForm key={done} fields={fields} schema={changePasswordSchema} onSubmit={async ({ currentPassword, password }) => {
          await changePassword({ currentPassword, password });
          setDone((n) => n + 1);
        }} />
      </Card>
    </div>
  );
}
