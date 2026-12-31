import RecordForm from '@/components/RecordForm';
import { usePreferences } from '@/context/PreferencesContext';
import { contactFields } from '@/modules/fields';
import { memberSchema } from '@/validations/records';

export const MARITAL = ['SINGLE', 'MARRIED', 'WIDOWED', 'DIVORCED'];
export const NAKSHATRAMS = ['ASHWINI', 'BHARANI', 'KARTHIGAI', 'ROHINI', 'MIRUGASIRISHAM', 'THIRUVATHIRAI', 'PUNARPOOSAM', 'POOSAM', 'AYILYAM', 'MAGAM', 'POORAM', 'UTHIRAM', 'HASTHAM', 'CHITHIRAI', 'SWATHI', 'VISAKAM', 'ANUSHAM', 'KETTAI', 'MOOLAM', 'POORADAM', 'UTHIRADAM', 'THIRUVONAM', 'AVITTAM', 'SADHAYAM', 'POORATTATHI', 'UTHIRATTATHI', 'REVATHI'];
export const RASIS = ['MESHAM', 'RISHABAM', 'MITHUNAM', 'KADAGAM', 'SIMMAM', 'KANNI', 'THULAM', 'VIRUCHIGAM', 'DHANUSU', 'MAGARAM', 'KUMBAM', 'MEENAM'];
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export default function MemberForm({ member, onSubmit, onCancel }) {
  const { t } = usePreferences();
  const pick = (values, prefix) => [['', t('common.none')], ...values.map((v) => [v, prefix ? t(`${prefix}.${v}`) : v])];
  const fields = [
    { name: 'name', label: 'member.name', required: true },
    { name: 'nameTa', label: 'member.nameTa' },
    { name: 'gender', label: 'member.gender', options: pick(['MALE', 'FEMALE', 'OTHER'], 'gender'), required: true },
    { name: 'guardianName', label: 'member.guardian' },
    { name: 'dateOfBirth', label: 'member.dob', type: 'date' },
    { name: 'maritalStatus', label: 'member.marital', options: pick(MARITAL, 'marital') },
    { name: 'weddingDate', label: 'member.wedding', type: 'date' },
    { name: 'occupation', label: 'member.occupation' },
    { name: 'bloodGroup', label: 'member.blood', options: pick(BLOOD_GROUPS) },
    { name: 'nakshatram', label: 'member.star', options: pick(NAKSHATRAMS, 'star') },
    { name: 'rasi', label: 'member.rasi', options: pick(RASIS, 'rasi') },
    { name: 'gothram', label: 'member.gothram' },
    { name: 'alternatePhone', label: 'member.altPhone', type: 'tel' },
    ...contactFields,
    { name: 'status', label: 'common.status', options: ['ACTIVE', 'INACTIVE', 'TRANSFERRED', 'DECEASED'].map((s) => [s, t(`status.${s}`)]) },
    { name: 'joinedOn', label: 'member.joined', type: 'date' },
    { name: 'notes', label: 'member.notes', multiline: true },
  ];
  return <RecordForm fields={fields} schema={memberSchema} values={member} onSubmit={onSubmit} onCancel={onCancel} />;
}
