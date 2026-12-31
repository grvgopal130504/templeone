import { useId } from 'react';
import { ResponsiveContainer } from 'recharts';
import { Card, EmptyState } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { cn } from '@/utils/cn';

/**
 * A titled chart with its total, a "view all" drill-down and a legend of values.
 * `items` are { label, value, color, onClick }: the same drill-downs as the chart, reachable by keyboard.
 */
export default function ChartCard({ title, total, onViewAll, empty, items, wide, height = 'h-64', children }) {
  const { t } = usePreferences();
  const id = useId();
  return (
    <Card role="region" aria-labelledby={id} className={cn('flex min-w-0 flex-col gap-3', wide && 'xl:col-span-2')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={id} className="text-sm font-semibold">{title}</h2>
        <div className="flex items-center gap-2">
          {total && !empty && <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700 tabular-nums">{total}</span>}
          {onViewAll && !empty && (
            <button type="button" onClick={onViewAll} className="cursor-pointer rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold text-muted hover:text-brand-700">
              {t('drill.viewAll')}
            </button>
          )}
        </div>
      </div>
      {empty ? (
        <div className={cn('flex items-center justify-center', height)}><EmptyState title={t('dash.noData')} /></div>
      ) : (
        <>
          <div className={cn('min-w-0 cursor-pointer text-xs', height)}><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>
          {items?.length > 0 && (
            <ul className="flex max-h-28 flex-wrap gap-x-4 gap-y-1 overflow-y-auto text-xs">
              {items.map((item) => (
                <li key={item.label}>
                  <button type="button" onClick={item.onClick} disabled={!item.onClick} className="flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 enabled:hover:bg-fg/5 disabled:cursor-default">
                    <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: item.color }} />
                    <span className="text-muted">{item.label}</span>
                    {item.value !== undefined && <span className="font-semibold tabular-nums">{item.value}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Card>
  );
}
