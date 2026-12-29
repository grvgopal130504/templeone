import { useState } from 'react';
import { Alert, Button, Field } from '@/components/ui';
import { Modal } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { api, errorKey } from '@/services/api';

const nowLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export default function OpenBoxDialog({ temple, boxes, onClose, onOpened }) {
  const { t } = usePreferences();
  const active = boxes.filter((b) => b.isActive);
  const [form, setForm] = useState({ boxId: active[0]?.id ?? '', openedAt: nowLocal(), sealFound: '', mismatchNote: '', newSealNumber: '', keyHolders: '' });
  const [witnesses, setWitnesses] = useState(Array.from({ length: temple.hundiMinWitnesses }, () => ''));
  const [state, setState] = useState({ error: null, tried: false, busy: false });
  const box = active.find((b) => b.id === form.boxId);
  const mismatch = form.sealFound.trim() !== '' && form.sealFound.trim() !== box?.sealNumber;

  const names = witnesses.map((w) => w.trim()).filter(Boolean);
  const missing = (v) => state.tried && !v.trim() && t('validation.required');
  const input = (name, label, props) => (
    <Field label={t(label)} value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} {...props} />
  );

  const submit = async (e) => {
    e.preventDefault();
    const complete = box && form.openedAt && form.sealFound.trim() && form.newSealNumber.trim() && form.keyHolders.trim()
      && (!mismatch || form.mismatchNote.trim()) && names.length >= temple.hundiMinWitnesses;
    if (!complete) return setState({ tried: true, error: 'error.VALIDATION_ERROR' });
    setState({ tried: true, busy: true });
    try {
      const { data } = await api.post(`/temples/${temple.id}/hundi/collections`, {
        ...form, openedAt: new Date(form.openedAt).toISOString(), witnesses: names.map((name) => ({ name })),
      });
      onOpened(data.data.id);
    } catch (error) {
      setState({ tried: true, error: errorKey(error) });
    }
    return undefined;
  };

  return (
    <Modal title={t('hundi.open')} onClose={onClose}>
      <form onSubmit={submit} noValidate className="space-y-3">
        {state.error && <Alert>{t(state.error)}</Alert>}
        {input('boxId', 'hundi.box', { options: active.map((b) => [b.id, `${b.code} - ${b.location}`]) })}
        {input('openedAt', 'hundi.openedAt', { type: 'datetime-local' })}
        {input('sealFound', 'hundi.sealFound', { error: missing(form.sealFound) })}
        {mismatch && input('mismatchNote', 'hundi.sealMismatch', { error: missing(form.mismatchNote) })}
        {input('newSealNumber', 'hundi.newSeal', { error: missing(form.newSealNumber) })}
        {input('keyHolders', 'hundi.keyHolders', { error: missing(form.keyHolders) })}
        {witnesses.map((value, i) => (
          <Field key={i} label={`${t('hundi.witness')} ${i + 1}`} value={value} error={i < temple.hundiMinWitnesses && missing(value)}
            onChange={(e) => setWitnesses(witnesses.map((w, j) => (j === i ? e.target.value : w)))} />
        ))}
        <Button variant="outline" onClick={() => setWitnesses([...witnesses, ''])}>{t('hundi.addWitness')}</Button>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" disabled={state.busy || !active.length}>{t('common.save')}</Button>
        </div>
      </form>
    </Modal>
  );
}
