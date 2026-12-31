import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { usePreferences } from '@/context/PreferencesContext';
import { cn } from '@/utils/cn';

/** `tabs` are [translation key, render function] pairs. The open tab is kept in `?tab=`. */
export default function Tabs({ tabs }) {
  const { t } = usePreferences();
  const [params, setParams] = useSearchParams();
  const current = tabs.find(([key]) => key === params.get('tab')) ?? tabs[0];
  const list = useRef(null);
  // Keep the open tab in view where the bar scrolls sideways.
  useEffect(() => { list.current?.querySelector('[aria-selected=true]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); }, [current[0]]);
  return (
    <>
      <div ref={list} role="tablist" className="no-scrollbar flex w-fit max-w-full shrink-0 gap-1 overflow-x-auto rounded-2xl border border-line bg-card p-1.5 shadow-card">
        {tabs.map(([key]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={key === current[0]}
            onClick={() => setParams({ tab: key }, { replace: true })}
            className={cn('shrink-0 cursor-pointer whitespace-nowrap rounded-xl px-3.5 py-1.5 text-xs font-medium pointer-coarse:py-2.5',
              key === current[0] ? 'bg-[image:var(--brand-grad)] font-semibold text-on-brand shadow-sm' : 'text-muted hover:bg-fg/5 hover:text-fg')}
          >
            {t(key)}
          </button>
        ))}
      </div>
      <div role="tabpanel" key={current[0]} className="nx-rise space-y-4">{current[1]()}</div>
    </>
  );
}
