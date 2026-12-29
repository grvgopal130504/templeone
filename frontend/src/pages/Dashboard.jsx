import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card } from '@/components/ui';
import { useTemples } from '@/context/TempleContext';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { api } from '@/services/api';
import { formatDateTime } from '@/utils/format';

// The charts are large, so they load only for people who see them.
const Finance = lazy(() => import('@/modules/dashboard/Finance'));

export default function Dashboard() {
  const { user } = useAuth();
  const { t } = usePreferences();
  const { temple, can } = useTemples();
  const books = temple && can('account:read');
  const [state, setState] = useState({ data: null, failed: false });

  const load = useCallback(() => {
    setState({ data: null, failed: false });
    api.get('/dashboard/summary')
      .then((res) => setState({ data: res.data.data, failed: false }))
      .catch(() => setState({ data: null, failed: true }));
  }, []);
  useEffect(load, [load]);

  const { data, failed } = state;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t('dash.welcome')}, {user.fullName}</h1>
      {failed && (
        <div className="flex flex-wrap items-center gap-3">
          <Alert>{t('error.generic')}</Alert>
          <Button variant="outline" onClick={load}>{t('common.retry')}</Button>
        </div>
      )}
      {!data && !failed && <p role="status">{t('common.loading')}</p>}
      {data && (
        <>
          {data.system && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {['activeUsers', 'activeSessions'].map((key) => (
                <Card key={key} className="border-t-4 border-t-gold">
                  <p className="text-sm text-muted">{t(`dash.${key}`)}</p>
                  <p className="text-3xl font-semibold">{data.system[key]}</p>
                </Card>
              ))}
            </div>
          )}
          {data.members && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[['totalMembers', data.members.total], ['activeMembers', data.members.active]].map(([key, value]) => (
                <Card key={key} className="border-t-4 border-t-saffron">
                  <p className="text-sm text-muted">{t(`dash.${key}`)}</p>
                  <p className="text-3xl font-semibold">{value}</p>
                </Card>
              ))}
            </div>
          )}
          {books && <Suspense fallback={<p role="status">{t('common.loading')}</p>}><Finance key={temple.id} temple={temple} /></Suspense>}
          <Card className="overflow-x-auto">
            <h2 className="mb-3 font-semibold">{t('dash.activity')}</h2>
            {data.activity.length === 0 ? (
              <p className="text-sm text-muted">{t('dash.noActivity')}</p>
            ) : (
              <table className="w-full min-w-md text-left text-sm">
                <thead className="text-muted">
                  <tr>{['when', 'action', 'ip'].map((k) => <th key={k} className="py-2 pr-4 font-medium">{t(`dash.${k}`)}</th>)}</tr>
                </thead>
                <tbody>
                  {data.activity.map((row) => (
                    <tr key={row.id} className="border-t border-line">
                      <td className="py-2 pr-4 whitespace-nowrap">{formatDateTime(row.createdAt)}</td>
                      <td className="py-2 pr-4">{t(`action.${row.action}`)}</td>
                      <td className="py-2 pr-4">{row.ipAddress}</td>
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
