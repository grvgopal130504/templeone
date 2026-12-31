import { useEffect, useState } from 'react';
import { usePreferences } from '@/context/PreferencesContext';
import { api } from '@/services/api';
import { cn } from '@/utils/cn';

const TONES = {
  checking: 'border-line text-muted',
  ok: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  down: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300',
};

/**
 * Healthy only when this page reaches the API and the API reaches the database:
 * GET /health runs a query before it answers. Checked again every 10 seconds.
 */
export default function HealthTag() {
  const { t } = usePreferences();
  const [state, setState] = useState('checking');

  useEffect(() => {
    let live = true;
    const check = async () => {
      let next = 'down';
      try {
        const res = await api.get('/health', { timeout: 5000 });
        if (res.data?.data?.status === 'ok') next = 'ok';
      } catch { /* no answer, or the database query failed */ }
      if (live) setState(next);
    };
    check();
    const timer = setInterval(check, 10_000);
    return () => { live = false; clearInterval(timer); };
  }, []);

  return (
    <p role="status" className="flex justify-center">
      <span data-testid="health" className={cn('inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold', TONES[state])}>
        <span aria-hidden className="h-2 w-2 rounded-full bg-current" />
        {t(`health.${state}`)}
      </span>
    </p>
  );
}
