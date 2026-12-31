import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import HealthTag from '@/components/HealthTag';
import AuthLayout from '@/layouts/AuthLayout';
import { Alert, Button, Field } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { errorKey } from '@/services/api';
import { loginSchema } from '@/validations/auth';

// The sample sign-in is filled in for development only: a public site must not hand out a password.
const PREFILL = import.meta.env.DEV || import.meta.env.VITE_PREFILL_LOGIN === 'true';

export default function Login() {
  const { login } = useAuth();
  const { t } = usePreferences();
  const [failure, setFailure] = useState(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: PREFILL ? { email: 'admin@nexora.com', password: 'Admin@123' } : { email: '', password: '' },
  });

  const submit = async (values) => {
    setFailure(null);
    try { await login(values); } catch (e) { setFailure(errorKey(e)); }
  };

  return (
    <AuthLayout title={t('auth.signIn')}>
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
        {failure && <Alert>{t(failure)}</Alert>}
        <Field label={t('auth.email')} type="email" autoComplete="username" error={errors.email && t(errors.email.message)} {...register('email')} />
        <Field label={t('auth.password')} type="password" autoComplete="current-password" error={errors.password && t(errors.password.message)} {...register('password')} />
        <Button type="submit" className="w-full" disabled={isSubmitting}>{t(isSubmitting ? 'common.loading' : 'auth.signIn')}</Button>
      </form>
      <Link to="/forgot-password" className="text-sm underline">{t('auth.forgot')}</Link>
      <HealthTag />
    </AuthLayout>
  );
}
