import { useState } from 'react';
import { PageHeader } from '@/components/Page';
import RecordForm from '@/components/RecordForm';
import { Alert, Card } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { changePasswordSchema } from '@/validations/records';

const fields = [
  { name: 'currentPassword', label: 'auth.currentPassword', type: 'password', wide: true },
  { name: 'password', label: 'auth.newPassword', type: 'password' },
  { name: 'confirm', label: 'auth.confirmPassword', type: 'password' },
];

export default function ChangePassword() {
  const { changePassword } = useAuth();
  const { t } = usePreferences();
  const [done, setDone] = useState(0);

  return (
    <div className="max-w-xl space-y-4">
      <PageHeader title={t('nav.password')} />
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
