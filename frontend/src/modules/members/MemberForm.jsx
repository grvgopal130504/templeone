import RecordForm from '@/components/RecordForm';
import { usePreferences } from '@/context/PreferencesContext';
import { contactFields } from '@/modules/fields';
import { memberSchema } from '@/validations/records';

export default function MemberForm({ member, onSubmit, onCancel }) {
  const { t } = usePreferences();
  const fields = [
    { name: 'name', label: 'member.name' },
    { name: 'nameTa', label: 'member.nameTa' },
    { name: 'gender', label: 'member.gender', options: [['', t('common.none')], ...['MALE', 'FEMALE', 'OTHER'].map((g) => [g, t(`gender.${g}`)])] },
    { name: 'dateOfBirth', label: 'member.dob', type: 'date' },
    ...contactFields,
    { name: 'status', label: 'common.status', options: ['ACTIVE', 'INACTIVE', 'TRANSFERRED', 'DECEASED'].map((s) => [s, t(`status.${s}`)]) },
    { name: 'joinedOn', label: 'member.joined', type: 'date' },
    { name: 'notes', label: 'member.notes', multiline: true },
  ];
  return <RecordForm fields={fields} schema={memberSchema} values={member} onSubmit={onSubmit} onCancel={onCancel} />;
}
