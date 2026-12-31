import { useState } from 'react';
import { Alert, Button, Card, Field } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { api, errorKey } from '@/services/api';
import { formatINR } from '@/utils/format';

const EXCEPTIONS = ['DAMAGED', 'SUSPECT', 'FOREIGN', 'CHEQUE', 'UNIDENTIFIED'];
const key = (d) => `${d.kind}:${d.value}`;

/** Works on a phone: one large number box per denomination. */
export default function CountSheet({ url, collection, onSaved }) {
  const { t } = usePreferences();
  const [quantities, setQuantities] = useState({});
  const [exceptions, setExceptions] = useState(collection.exceptions.map(({ kind, description }) => ({ kind, description })));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // A preview only: whole numbers, and the server recalculates everything.
  const total = collection.denominations.reduce((sum, d) => sum + d.value * Number(quantities[key(d)] || 0), 0);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.put(`${url}/count`, {
        lines: collection.denominations.map((d) => ({ kind: d.kind, denomination: d.value, quantity: Number(quantities[key(d)] || 0) })),
        exceptions: exceptions.filter((x) => x.description.trim()),
      });
      onSaved();
    } catch (err) {
      setError(errorKey(err));
      setBusy(false);
    }
  };
  const change = (i, patch) => setExceptions(exceptions.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4">
        <h2 className="font-semibold">{t('hundi.sheet')} · {t('hundi.attempt')} {collection.attempt}</h2>
        {error && <Alert>{t(error)}</Alert>}
        <ul className="divide-y divide-line">
          {collection.denominations.map((d) => (
            <li key={key(d)} className="flex items-center gap-3 py-1.5">
              <label htmlFor={key(d)} className="w-28 text-sm">{t(d.kind === 'NOTE' ? 'hundi.note' : 'hundi.coin')} ₹{d.value}</label>
              <input id={key(d)} inputMode="numeric" pattern="[0-9]*" value={quantities[key(d)] ?? ''} autoComplete="off"
                onChange={(e) => setQuantities({ ...quantities, [key(d)]: e.target.value.replace(/\D/g, '').slice(0, 7) })}
                className="h-11 w-28 rounded-xl border border-line bg-card px-3 text-right text-base" />
              <span className="ml-auto text-sm tabular-nums">{formatINR(d.value * Number(quantities[key(d)] || 0))}</span>
            </li>
          ))}
        </ul>
        <p className="text-right text-lg font-semibold">{t('hundi.total')}: {formatINR(total)}</p>

        <h3 className="font-medium">{t('hundi.exceptions')}</h3>
        {exceptions.map((x, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto] sm:items-end">
            <Field label={t('pay.kind')} value={x.kind} onChange={(e) => change(i, { kind: e.target.value })} options={EXCEPTIONS.map((k) => [k, t(`hex.${k}`)])} />
            <Field label={t('hundi.description')} value={x.description} onChange={(e) => change(i, { description: e.target.value })} />
            <Button variant="ghost" onClick={() => setExceptions(exceptions.filter((_, j) => j !== i))}>{t('common.remove')}</Button>
          </div>
        ))}
        <Button variant="outline" onClick={() => setExceptions([...exceptions, { kind: 'DAMAGED', description: '' }])}>{t('hundi.addException')}</Button>
        <div className="flex justify-end"><Button type="submit" disabled={busy}>{t('hundi.submit')}</Button></div>
      </form>
    </Card>
  );
}
