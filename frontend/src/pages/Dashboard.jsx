import { lazy, Suspense } from 'react';
import { UserCheck, Users } from 'lucide-react';
import Loader from '@/components/Loader';
import { Alert, Button, Card, StatCard } from '@/components/ui';
import { useTemples } from '@/context/TempleContext';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { formatDateTime } from '@/utils/format';

// The charts are large, so they load only for people who see them.
const Finance = lazy(() => import('@/modules/dashboard/Finance'));

export default function Dashboard() {
  const { user } = useAuth();
  const { t } = usePreferences();
  const { temple, can } = useTemples();
  const books = temple && can('account:read');
  const { data, error: failed, reload } = useFetch('/dashboard/summary');

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">{t('dash.welcome')}, {user.fullName}</h1>
      {failed && (
        <div className="flex flex-wrap items-center gap-3">
          <Alert>{t('error.generic')}</Alert>
          <Button variant="outline" onClick={reload}>{t('common.retry')}</Button>
        </div>
      )}
      {!data && !failed && <Loader />}
      {data && (
        <>
          {data.members && !books && (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {[['totalMembers', data.members.total, Users], ['activeMembers', data.members.active, UserCheck]].map(([key, value, icon]) => (
                <StatCard key={key} label={t(`dash.${key}`)} value={value} icon={icon} />
              ))}
            </div>
          )}
          {books && <Suspense fallback={<Loader />}><Finance key={temple.id} temple={temple} /></Suspense>}
          <Card className="overflow-x-auto">
            <h2 className="mb-3 font-semibold">{t('dash.activity')}</h2>
            {data.activity.length === 0 ? (
              <p className="text-sm text-muted">{t('dash.noActivity')}</p>
            ) : (
              <table className="w-full min-w-md text-left text-sm">
                <thead>
                  <tr>{['when', 'action', 'ip'].map((k) => <th key={k} className="font-semibold">{t(`dash.${k}`)}</th>)}</tr>
                </thead>
                <tbody>
                  {data.activity.map((row) => (
                    <tr key={row.id} className="border-t border-line">
                      <td className="whitespace-nowrap">{formatDateTime(row.createdAt)}</td>
                      <td>{t(`action.${row.action}`)}</td>
                      <td>{row.ipAddress}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
