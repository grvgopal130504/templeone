import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Alert, EmptyState } from '@/components/ui';
import { Modal } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { api, errorKey } from '@/services/api';
import { formatINR } from '@/utils/format';

/** The records behind a clicked figure, bar or slice. `drill` is { title, params, to }. */
export default function DrillDialog({ templeId, drill, onClose }) {
  const { t } = usePreferences();
  const [state, setState] = useState({ data: null, error: null });

  useEffect(() => {
    let live = true;
    api.get(`/temples/${templeId}/dashboard/drill`, { params: drill.params })
      .then((res) => live && setState({ data: res.data.data, error: null }))
      .catch((error) => live && setState({ data: null, error: errorKey(error) }));
    return () => { live = false; };
  }, [templeId, drill]);

  const { data, error } = state;
  const amount = (value) => <span className={Number(value) < 0 ? 'text-red-600 dark:text-red-400' : undefined}>{formatINR(value)}</span>;

  return (
    <Modal title={drill.title} onClose={onClose}>
      {error && <Alert>{t(error)}</Alert>}
      {!data && !error && <p role="status" className="py-6 text-center text-sm text-muted">{t('common.loading')}</p>}
      {data && (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-xl bg-brand-50 px-4 py-3">
            <span className="text-xs font-medium text-muted">{t('drill.records')}: {data.count}</span>
            <span className="text-xl font-bold tabular-nums">{amount(data.total)}</span>
          </div>
          {data.rows.length === 0 ? <EmptyState title={t('common.noRecords')} /> : (
            <ul className="max-h-[45dvh] divide-y divide-line overflow-y-auto">
              {data.rows.map((row, i) => (
                <li key={i} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{row.title}</p>
                    <p className="truncate text-xs text-muted">{row.sub}</p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{amount(row.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          {data.count > data.rows.length && <p className="text-xs text-muted">{t('drill.capped')} {data.rows.length}</p>}
        </>
      )}
      <Link to={drill.to} className="flex items-center justify-end gap-1 text-sm font-semibold text-brand-700">
        {t('drill.open')} <ArrowRight size={14} aria-hidden />
      </Link>
    </Modal>
  );
}
