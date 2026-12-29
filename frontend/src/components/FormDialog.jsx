import { usePreferences } from '@/context/PreferencesContext';
import RecordForm from './RecordForm';
import { Modal } from './ui/dialog';

/** A RecordForm in a modal. */
export default function FormDialog({ title, onClose, children, ...form }) {
  const { t } = usePreferences();
  return (
    <Modal title={t(title)} onClose={onClose}>
      <RecordForm onCancel={onClose} {...form}>{children}</RecordForm>
    </Modal>
  );
}
