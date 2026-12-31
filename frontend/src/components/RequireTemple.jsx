import Loader from '@/components/Loader';
import { usePreferences } from '@/context/PreferencesContext';
import { useTemples } from '@/context/TempleContext';
import { Alert } from './ui';

/** Renders the page for the selected temple if the user holds `permission` there. */
export default function RequireTemple({ permission, children }) {
  const { temple, loading, failed, can } = useTemples();
  const { t } = usePreferences();
  if (loading) return <Loader />;
  if (failed) return <Alert>{t('error.generic')}</Alert>;
  if (!temple) return <p>{t('temple.choose')}</p>;
  if (!can(permission)) return <Alert>{t('common.noAccess')}</Alert>;
  // Keyed so that switching temple discards everything loaded for the previous one.
  return <div key={temple.id} className="space-y-4">{children(temple, can)}</div>;
}
