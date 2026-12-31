import { Pencil, Trash2 } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import DataTable from '@/components/DataTable';
import MemberPicker from '@/components/MemberPicker';
import { Loaded, PageHeader } from '@/components/Page';
import RequireTemple from '@/components/RequireTemple';
import { Alert, Button, Field } from '@/components/ui';
import { ConfirmDialog, Modal } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api, errorKey } from '@/services/api';

const DETAILS = [
  ['nameTa', 'temple.nameTa'], ['kulaDeivam', 'family.kulaDeivam'], ['gothram', 'member.gothram'], ['nativePlace', 'family.native'],
  ['phone', 'field.phone', 'tel'], ['city', 'field.city'], ['address', 'field.address'],
];

function FamilyForm({ templeId, family, onSaved, onCancel }) {
  const { t } = usePreferences();
  const [name, setName] = useState(family.name ?? '');
  const [more, setMore] = useState(() => Object.fromEntries(DETAILS.map(([key]) => [key, family[key] ?? ''])));
  const [head, setHead] = useState(family.headMemberId ?? '');
  const [people, setPeople] = useState(family.members ?? []);
  const [error, setError] = useState(null);
  const [invalid, setInvalid] = useState(false);
  const badPhone = more.phone.trim() !== '' && !/^\+?[0-9][0-9 -]{6,18}$/.test(more.phone.trim());

  const submit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !head || badPhone) return setInvalid(true);
    const body = {
      name,
      ...more,
      headMemberId: head,
      members: people.map((p) => ({ memberId: p.memberId, relationship: p.relationship ?? '' })),
    };
    const base = `/temples/${templeId}/families`;
    try {
      await (family.id ? api.patch(`${base}/${family.id}`, body) : api.post(base, body));
      onSaved();
    } catch (err) {
      // The server's message names the member already in another family.
      setError(err.response?.data?.error?.details?.[0]?.message ?? t(errorKey(err)));
    }
    return undefined;
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      {error && <Alert>{error}</Alert>}
      <Field label={t('family.name')} required value={name} onChange={(e) => setName(e.target.value)} error={invalid && !name.trim() && t('validation.required')} />
      <div className="grid gap-3 sm:grid-cols-2">
        {DETAILS.map(([key, label, type]) => (
          <Field key={key} label={t(label)} type={type} value={more[key]} onChange={(e) => setMore({ ...more, [key]: e.target.value })}
            className={key === 'address' ? 'sm:col-span-2' : undefined} error={key === 'phone' && invalid && badPhone && t('validation.phone')} />
        ))}
      </div>
      <MemberPicker templeId={templeId} label="family.addMember" exclude={people.map((p) => p.memberId)}
        onPick={(m) => setPeople([...people, { memberId: m.id, name: m.name, memberCode: m.memberCode, relationship: '' }])} />
      <ul className="space-y-2">
        {people.map((p) => (
          <li key={p.memberId} className="flex flex-wrap items-end gap-2">
            <span className="min-w-40 pb-2 text-sm">{p.name} <span className="text-muted">{p.memberCode}</span></span>
            <Field label={t('family.relationship')} value={p.relationship ?? ''}
              onChange={(e) => setPeople(people.map((x) => (x.memberId === p.memberId ? { ...x, relationship: e.target.value } : x)))} />
            <Button variant="ghost" onClick={() => { setPeople(people.filter((x) => x.memberId !== p.memberId)); if (head === p.memberId) setHead(''); }}>
              {t('common.remove')}
            </Button>
          </li>
        ))}
      </ul>
      <Field label={t('family.head')} required error={invalid && !head && t('validation.required')} value={head} onChange={(e) => setHead(e.target.value)} options={[['', t('common.none')], ...people.map((p) => [p.memberId, p.name])]} />
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>{t('common.cancel')}</Button>
        <Button type="submit">{t('common.save')}</Button>
      </div>
    </form>
  );
}

function List({ temple, manage }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}/families`;
  const [filter, setFilter] = useState({ q: '', page: 1 });
  const list = useFetch(base, { q: filter.q.trim() || undefined, page: filter.page });
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);

  const remove = async () => {
    try {
      await api.delete(`${base}/${removing.id}`);
      setRemoving(null);
      list.reload();
    } catch (error) {
      setRemoving({ ...removing, error: t(errorKey(error)) });
    }
  };

  return (
    <>
      <PageHeader title={t('nav.families')}>{manage && <Button onClick={() => setEditing({})}>{t('family.add')}</Button>}</PageHeader>
      <Field label={t('common.search')} value={filter.q} onChange={(e) => setFilter({ q: e.target.value, page: 1 })} />
      <Loaded state={list}>
        {(rows, meta) => (
          <DataTable rows={rows} meta={meta} onPage={(page) => setFilter({ ...filter, page })} columns={[
            ['family.id', (r) => r.familyCode],
            ['family.name', (r) => <>{r.name}{r.nameTa && ` · ${r.nameTa}`}<span className="block text-muted">{[r.address, r.city, r.phone].filter(Boolean).join(' · ')}</span></>],
            ['family.kulaDeivam', (r) => <>{r.kulaDeivam || '—'}<span className="block text-muted">{[r.gothram, r.nativePlace].filter(Boolean).join(' · ')}</span></>],
            ['family.members', (r) => r.members.map((m) => (
              <span key={m.memberId} className="block">{m.name}{m.isHead ? ` · ${t('family.head')}` : m.relationship ? ` · ${m.relationship}` : ''}</span>
            ))],
            ...(manage
              ? [['common.actions', (r) => (
                  <div className="flex gap-1">
                    <RowAction icon={Pencil} label={t('common.edit')} onClick={() => setEditing(r)} />
                    <RowAction icon={Trash2} label={t('common.remove')} danger onClick={() => setRemoving(r)} />
                  </div>
                )]]
              : []),
          ]} />
        )}
      </Loaded>
      {editing && (
        <Modal title={t(editing.id ? 'family.edit' : 'family.add')} onClose={() => setEditing(null)}>
          <FamilyForm templeId={temple.id} family={editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); }} />
        </Modal>
      )}
      {removing && <ConfirmDialog title={t('common.remove')} message={t('family.removeConfirm')} error={removing.error} onConfirm={remove} onClose={() => setRemoving(null)} />}
    </>
  );
}

export default function Families() {
  return <RequireTemple permission="member:read">{(temple, can) => <List temple={temple} manage={can('member:manage')} />}</RequireTemple>;
}
