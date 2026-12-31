import { Pencil, Power, PowerOff, Trash2, UserPlus } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import { Loaded, PageHeader } from '@/components/Page';
import MemberPicker from '@/components/MemberPicker';
import RecordForm from '@/components/RecordForm';
import RequireTemple from '@/components/RequireTemple';
import { Button, Card } from '@/components/ui';
import { ConfirmDialog, Modal } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api, errorKey } from '@/services/api';
import { todayIST } from '@/utils/date';
import { formatDate } from '@/utils/format';
import { committeeSchema, seatCreateSchema, seatSchema } from '@/validations/records';

const seatFields = [
  { name: 'position', label: 'committee.position', required: true },
  { name: 'responsibilities', label: 'committee.responsibilities' },
  { name: 'startDate', label: 'committee.start', type: 'date', required: true },
  { name: 'endDate', label: 'committee.end', type: 'date' },
];

const FREQUENCIES = ['MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY', 'AS_NEEDED'];

function SeatForm({ templeId, base, seat, committeeId, onDone }) {
  const { t } = usePreferences();
  const [member, setMember] = useState(null);
  const path = `${base}/${committeeId}/members`;
  const save = async (values) => {
    if (seat.id) await api.patch(`${path}/${seat.id}`, values);
    else await api.post(path, values);
    onDone(true);
  };
  if (!seat.id && !member) return <MemberPicker templeId={templeId} label="member.choose" onPick={setMember} />;
  return (
    <RecordForm
      fields={seat.id ? seatFields : [{ name: 'memberId', label: 'member.member', options: [[member.id, `${member.name} (${member.memberCode})`]], wide: true, required: true }, ...seatFields]}
      schema={seat.id ? seatSchema : seatCreateSchema}
      values={seat.id ? seat : { startDate: todayIST() }}
      onSubmit={save}
      onCancel={() => onDone(false)}
      submitLabel={seat.id ? 'common.save' : 'committee.addMember'}
    >
      <p className="text-sm text-muted">{seat.id ? seat.member.name : t('member.choose')}</p>
    </RecordForm>
  );
}

function List({ temple, manage }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}/committees`;
  const list = useFetch(base);
  const [committee, setCommittee] = useState(null);
  const [seat, setSeat] = useState(null); // { committeeId, seat }
  const [removing, setRemoving] = useState(null);

  const saveCommittee = async (values) => {
    await (committee.id ? api.patch(`${base}/${committee.id}`, values) : api.post(base, values));
    setCommittee(null);
    list.reload();
  };
  const remove = async () => {
    try {
      await api.delete(`${base}/${removing.committeeId}/members/${removing.id}`);
      setRemoving(null);
      list.reload();
    } catch (error) {
      setRemoving({ ...removing, error: t(errorKey(error)) });
    }
  };
  const kinds = ['TRUSTEE_BOARD', 'COMMITTEE'].map((k) => [k, t(`committee.${k}`)]);

  return (
    <>
      <PageHeader title={t('nav.committees')}>{manage && <Button onClick={() => setCommittee({ formedOn: todayIST(), meetingFrequency: 'MONTHLY' })}>{t('committee.add')}</Button>}</PageHeader>
      <Loaded state={list}>
        {(rows) => rows.length === 0 ? <p className="text-sm text-muted">{t('common.noRecords')}</p> : rows.map((c) => (
          <Card key={c.id} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold">{c.name}{c.nameTa && ` · ${c.nameTa}`}{!c.isActive && ` (${t('common.inactive')})`}</h2>
                <p className="text-sm text-muted">{t(`committee.${c.kind}`)}{c.description && ` · ${c.description}`}</p>
                <p className="text-sm text-muted">
                  {[
                    c.formedOn && `${t('committee.formed')}: ${formatDate(c.formedOn)}`,
                    c.termEndsOn && `${t('committee.termEnds')}: ${formatDate(c.termEndsOn)}`,
                    `${t('committee.meets')}: ${t(`meet.${c.meetingFrequency}`)}`,
                    c.resolutionNumber && `${t('committee.resolution')}: ${c.resolutionNumber}`,
                    `${t('committee.members')}: ${c.members.length}`,
                  ].filter(Boolean).join(' · ')}
                </p>
              </div>
              {manage && (
                <div className="flex flex-wrap gap-1">
                  <RowAction icon={UserPlus} label={t('committee.addMember')} onClick={() => setSeat({ committeeId: c.id, seat: {} })} />
                  <RowAction icon={Pencil} label={t('common.edit')} onClick={() => setCommittee(c)} />
                  <RowAction icon={c.isActive ? PowerOff : Power} label={t(c.isActive ? 'common.deactivate' : 'common.activate')} onClick={() => api.patch(`${base}/${c.id}`, { isActive: !c.isActive }).then(list.reload)} />
                </div>
              )}
            </div>
            <ul className="divide-y divide-line text-sm">
              {c.members.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <strong>{s.member.name}</strong> · {s.position}
                    <span className="block text-muted">
                      {[s.responsibilities, s.startDate && [s.startDate, s.endDate].filter(Boolean).map(formatDate).join(' – ')].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  {manage && (
                    <span className="flex flex-wrap gap-1">
                      <RowAction icon={Pencil} label={t('common.edit')} onClick={() => setSeat({ committeeId: c.id, seat: s })} />
                      <RowAction icon={Trash2} label={t('common.remove')} danger onClick={() => setRemoving({ committeeId: c.id, id: s.id })} />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </Loaded>
      {committee && (
        <Modal title={t(committee.id ? 'committee.edit' : 'committee.add')} onClose={() => setCommittee(null)}>
          <RecordForm
            fields={[
              { name: 'name', label: 'committee.name', required: true },
              { name: 'nameTa', label: 'temple.nameTa' },
              { name: 'kind', label: 'committee.kind', options: kinds, required: true },
              { name: 'meetingFrequency', label: 'committee.meets', options: FREQUENCIES.map((x) => [x, t(`meet.${x}`)]), required: true },
              { name: 'formedOn', label: 'committee.formed', type: 'date', required: true },
              { name: 'termEndsOn', label: 'committee.termEnds', type: 'date' },
              { name: 'resolutionNumber', label: 'committee.resolution' },
              { name: 'description', label: 'committee.description', multiline: true },
            ]}
            schema={committeeSchema} values={committee} onSubmit={saveCommittee} onCancel={() => setCommittee(null)}
          />
        </Modal>
      )}
      {seat && (
        <Modal title={t(seat.seat.id ? 'committee.editMember' : 'committee.addMember')} onClose={() => setSeat(null)}>
          <SeatForm templeId={temple.id} base={base} {...seat} onDone={(changed) => { setSeat(null); if (changed) list.reload(); }} />
        </Modal>
      )}
      {removing && <ConfirmDialog title={t('common.remove')} message={t('committee.removeConfirm')} error={removing.error} onConfirm={remove} onClose={() => setRemoving(null)} />}
    </>
  );
}

export default function Committees() {
  return <RequireTemple permission="committee:read">{(temple, can) => <List temple={temple} manage={can('committee:manage')} />}</RequireTemple>;
}
