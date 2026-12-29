import { usePreferences } from '@/context/PreferencesContext';
import { Alert, Button } from './ui';

export function PageHeader({ title, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** Loading and error states for a useFetch result. */
export function Loaded({ state, children }) {
  const { t } = usePreferences();
  if (state.error) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Alert>{t(state.error)}</Alert>
        <Button variant="outline" onClick={state.reload}>{t('common.retry')}</Button>
      </div>
    );
  }
  if (state.data === null) return <p role="status">{t('common.loading')}</p>;
  return children(state.data, state.meta);
}
