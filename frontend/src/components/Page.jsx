import { usePreferences } from '@/context/PreferencesContext';
import Loader from './Loader';
import { Alert, Button } from './ui';

export function PageHeader({ title, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <div className="flex w-full flex-wrap gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">{children}</div>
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
  if (state.data === null) return <Loader />;
  return children(state.data, state.meta);
}
