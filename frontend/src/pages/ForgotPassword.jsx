import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import AuthLayout from '@/layouts/AuthLayout';
import { Alert, Button, Field } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { api, errorKey } from '@/services/api';
import { forgotSchema } from '@/validations/auth';

export default function ForgotPassword() {
  const { t } = usePreferences();
  const [result, setResult] = useState(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(forgotSchema) });

  const submit = async (values) => {
    setResult(null);
    try {
      await api.post('/auth/forgot-password', values);
      setResult({ tone: 'success', key: 'auth.linkSent' });
    } catch (e) {
      setResult({ tone: 'error', key: errorKey(e) });
    }
  };

  return (
    <AuthLayout title={t('auth.forgotTitle')}>
      <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
        {result && <Alert tone={result.tone}>{t(result.key)}</Alert>}
        <Field label={t('auth.email')} type="email" autoComplete="username" error={errors.email && t(errors.email.message)} {...register('email')} />
        <Button type="submit" className="w-full" disabled={isSubmitting}>{t('auth.sendLink')}</Button>
      </form>
      {import.meta.env.DEV && <p className="text-sm text-muted">{t('auth.sandbox')}</p>}
      <Link to="/login" className="text-sm underline">{t('auth.backToSignIn')}</Link>
    </AuthLayout>
  );
}
