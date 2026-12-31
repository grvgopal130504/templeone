import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { usePreferences } from '@/context/PreferencesContext';
import { errorDetails, errorKey } from '@/services/api';
import { Alert, Button, Field } from './ui';

const blank = (field) => (field.type === 'checkbox' ? false : (field.options?.[0]?.[0] ?? ''));

/** A validated form built from a field list. `onSubmit` sends the values to the API. */
export default function RecordForm({ fields, schema, values, onSubmit, onCancel, submitLabel, children }) {
  const { t } = usePreferences();
  const [failure, setFailure] = useState(null);
  const defaultValues = Object.fromEntries(fields.map((f) => [f.name, values?.[f.name] ?? blank(f)]));
  const { register, handleSubmit, setError, watch, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues });

  // Watched only when a field depends on another.
  const current = fields.some((f) => f.showIf) ? watch() : {};

  const submit = async (data) => {
    setFailure(null);
    try {
      await onSubmit(data);
    } catch (error) {
      for (const d of errorDetails(error)) {
        if (fields.some((f) => f.name === d.field)) setError(d.field, { message: 'error.VALIDATION_ERROR' });
      }
      setFailure(errorKey(error));
    }
  };

  return (
    <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4">
      {failure && <Alert>{t(failure)}</Alert>}
      {children}
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.filter((f) => !f.showIf || f.showIf(current)).map(({ name, label, type, options, multiline, wide, required }) =>
          type === 'checkbox' ? (
            <label key={name} className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" {...register(name)} /> {t(label)}
            </label>
          ) : (
            <Field
              key={name}
              label={t(label)}
              required={required}
              type={type}
              options={options}
              multiline={multiline}
              className={wide || multiline ? 'sm:col-span-2' : undefined}
              error={errors[name] && t(errors[name].message)}
              {...register(name)}
            />
          ),
        )}
      </div>
      <div className="flex justify-end gap-2">
        {onCancel && <Button variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>}
        <Button type="submit" disabled={isSubmitting}>{t(submitLabel ?? 'common.save')}</Button>
      </div>
    </form>
  );
}
