import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { usePreferences } from '@/context/PreferencesContext';
import { Alert, Button, Card } from '.';

export function Modal({ title, onClose, children }) {
  const { t } = usePreferences();
  const id = useId();
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const previous = document.activeElement;
    ref.current.querySelector('input, select, textarea, [data-autofocus]')?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab') return;
      // Keep keyboard focus inside the dialog.
      const items = [...ref.current.querySelectorAll('button, input, select, textarea, a[href]')].filter((x) => !x.disabled);
      const edge = e.shiftKey ? items[0] : items.at(-1);
      if (document.activeElement === edge || !ref.current.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? items.at(-1) : items[0])?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-start sm:overflow-y-auto sm:p-4">
      <Card ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} className="nx-pop max-h-[92dvh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-b-none pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-pop sm:my-auto sm:max-h-none sm:overflow-visible sm:rounded-b-2xl sm:pb-5">
        <div className="sticky -top-5 z-10 -mx-5 -mt-5 flex items-center justify-between gap-2 border-b border-line bg-card px-5 pt-4 pb-3 sm:static">
          <h2 id={id} className="text-lg font-semibold">{title}</h2>
          <Button variant="ghost" className="w-9 px-0" aria-label={t('common.close')} onClick={onClose}><X size={18} /></Button>
        </div>
        {children}
      </Card>
    </div>
  );
}

export function ConfirmDialog({ title, message, error, onConfirm, onClose }) {
  const { t } = usePreferences();
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-sm">{message}</p>
      {error && <Alert>{error}</Alert>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" data-autofocus onClick={onClose}>{t('common.cancel')}</Button>
        <Button onClick={onConfirm}>{t('common.confirm')}</Button>
      </div>
    </Modal>
  );
}
