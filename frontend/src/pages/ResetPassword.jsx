import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import AuthLayout from '@/layouts/AuthLayout';
import { Alert, Button, Field } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { api, errorKey } from '@/services/api';
import { resetSchema } from '@/validations/auth';

export default function ResetPassword() {
  const { t } = usePreferences();
  const token = new URLSearchParams(useLocation().hash.slice(1)).get('token');
  const [done, setDone] = useState(false);
  const [failure, setFailure] = useState(token ? null : 'error.INVALID_RESET_TOKEN');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(resetSchema) });

  const submit = async ({ password }) => {
    setFailure(null);
    try {
      await api.post('/auth/reset-password', { token, password });
      setDone(true);
    } catch (e) {
      setFailure(errorKey(e));
    }
  };

  return (
    <AuthLayout title={t('auth.setPassword')}>
      {done ? (
        <Alert tone="success">{t('auth.passwordChanged')}</Alert>
      ) : (
        <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
          {failure && <Alert>{t(failure)}</Alert>}
          <Field label={t('auth.newPassword')} type="password" autoComplete="new-password" error={errors.password && t(errors.password.message)} {...register('password')} />
          <Field label={t('auth.confirmPassword')} type="password" autoComplete="new-password" error={errors.confirm && t(errors.confirm.message)} {...register('confirm')} />
          <Button type="submit" className="w-full" disabled={isSubmitting || !token}>{t('auth.setPassword')}</Button>
        </form>
      )}
      {/* A full load so any old session in this tab is re-checked. */}
      <Link to="/login" reloadDocument className="text-sm underline">{t('auth.backToSignIn')}</Link>
    </AuthLayout>
  );
}
