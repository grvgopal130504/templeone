import { useState } from 'react';
import RecordForm from '@/components/RecordForm';
import { Alert, Field } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { api, errorKey } from '@/services/api';
import { z } from 'zod';

const list = z.string().trim().refine((v) => v === '' || /^\d{1,5}(\s*,\s*\d{1,5})*$/.test(v), 'validation.required');
const schema = z.object({ hundiMinWitnesses: z.coerce.number().int().min(2, 'validation.required').max(10), notes: list, coins: list });
const DEFAULTS = { notes: '500,200,100,50,20,10', coins: '20,10,5,2,1' };

export default function TempleSettings({ temple, onSaved }) {
  const { t } = usePreferences();
  const [logo, setLogo] = useState(null);
  const current = (kind) => temple.denominations?.filter((d) => d.kind === kind).map((d) => d.value).join(',');

  const upload = async (file) => {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      await api.put(`/temples/${temple.id}/logo`, form);
      setLogo({ tone: 'success', key: 'common.saved' });
    } catch (error) {
      setLogo({ tone: 'error', key: errorKey(error) });
    }
  };
  const save = async ({ hundiMinWitnesses, notes, coins }) => {
    const parse = (text, kind) => text.split(',').filter((x) => x.trim()).map((x) => ({ kind, value: Number(x) }));
    await api.patch(`/temples/${temple.id}`, { hundiMinWitnesses, denominations: [...parse(notes, 'NOTE'), ...parse(coins, 'COIN')] });
    await onSaved();
  };

  return (
    <>
      <Field label={t('temple.logo')} type="file" accept="image/jpeg,image/png" onChange={(e) => upload(e.target.files[0])} />
      {logo && <Alert tone={logo.tone}>{t(logo.key)}</Alert>}
      <RecordForm
        fields={[
          { name: 'hundiMinWitnesses', label: 'temple.witnesses', type: 'number', wide: true },
          { name: 'notes', label: 'temple.notes', wide: true },
          { name: 'coins', label: 'temple.coins', wide: true },
        ]}
        schema={schema}
        values={{ hundiMinWitnesses: temple.hundiMinWitnesses, notes: current('NOTE') ?? DEFAULTS.notes, coins: current('COIN') ?? DEFAULTS.coins }}
        onSubmit={save}
      />
    </>
  );
}
