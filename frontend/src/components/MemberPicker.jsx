import { useState } from 'react';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { Button, Field } from './ui';

/** Server-side search, so it works however many members a temple has. */
export default function MemberPicker({ templeId, label, exclude = [], onPick, path = 'members' }) {
  const { t } = usePreferences();
  const [q, setQ] = useState('');
  const found = useFetch(q.trim().length >= 2 ? `/temples/${templeId}/${path}` : null, { q: q.trim(), pageSize: 8 });
  const options = q.trim().length >= 2 ? (found.data ?? []).filter((m) => !exclude.includes(m.id)) : [];

  return (
    <div className="space-y-1">
      <Field label={t(label)} placeholder={t('member.searchHint')} value={q} onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()} autoComplete="off" />
      {options.map((m) => (
        <Button key={m.id} variant="outline" className="mr-2" onClick={() => { setQ(''); onPick(m); }}>
          {m.name} <span className="text-muted">{m.memberCode ?? m.familyCode}</span>
        </Button>
      ))}
    </div>
  );
}
