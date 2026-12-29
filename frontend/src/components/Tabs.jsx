import { useState } from 'react';
import { usePreferences } from '@/context/PreferencesContext';
import { Button } from './ui';

/** `tabs` are [translation key, render function] pairs. */
export default function Tabs({ tabs }) {
  const { t } = usePreferences();
  const [active, setActive] = useState(tabs[0][0]);
  const current = tabs.find(([key]) => key === active) ?? tabs[0];
  return (
    <>
      <div role="tablist" className="flex flex-wrap gap-2 border-b border-line pb-2">
        {tabs.map(([key]) => (
          <Button key={key} role="tab" aria-selected={key === current[0]} variant={key === current[0] ? 'primary' : 'ghost'} onClick={() => setActive(key)}>
            {t(key)}
          </Button>
        ))}
      </div>
      <div role="tabpanel" className="space-y-4">{current[1]()}</div>
    </>
  );
}
