import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Loaded, PageHeader } from '@/components/Page';
import RequireTemple from '@/components/RequireTemple';
import { Alert, Button, Card, Field } from '@/components/ui';
import { Modal } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import MemberForm from '@/modules/members/MemberForm';
import MemberPayments from '@/modules/collections/MemberPayments';
import { useTemples } from '@/context/TempleContext';
import { api, errorKey } from '@/services/api';
import { formatDate, formatDateTime } from '@/utils/format';

function Photo({ url, member, manage, onChanged }) {
  const { t } = usePreferences();
  const [src, setSrc] = useState(null);
  const [error, setError] = useState(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!member.hasPhoto) return undefined;
    let object;
    let current = true;
    api.get(`${url}/photo`, { responseType: 'blob' })
      .then((res) => { if (current) setSrc((object = URL.createObjectURL(res.data))); })
      .catch(() => current && setError('error.generic'));
    return () => { current = false; if (object) URL.revokeObjectURL(object); };
  }, [url, member.hasPhoto, version]);

  const upload = async (file) => {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    setError(null);
    try {
      await api.put(`${url}/photo`, form);
      setVersion((v) => v + 1);
      onChanged();
    } catch (e) {
      setError(errorKey(e));
    }
  };

  return (
    <div className="space-y-2">
      {src && <img src={src} alt={member.name} className="h-40 w-40 rounded-lg object-cover" />}
      {error && <Alert>{t(error)}</Alert>}
      {manage && <Field label={t('member.photo')} type="file" accept="image/jpeg,image/png" onChange={(e) => upload(e.target.files[0])} />}
    </div>
  );
}

function Detail({ temple, manage }) {
  const { t } = usePreferences();
  const { id } = useParams();
  const url = `/temples/${temple.id}/members/${id}`;
  const member = useFetch(url);
  const history = useFetch(`${url}/history`);
  const [editing, setEditing] = useState(false);
  const { can } = useTemples();
  const changed = () => { member.reload(); history.reload(); };

  const save = async (values) => {
    await api.patch(url, values);
    setEditing(false);
    changed();
  };

  const show = (field, value) => {
    if (value === null || value === undefined || value === '') return '—';
    if (field === 'status') return t(`status.${value}`);
    if (field === 'gender') return t(`gender.${value}`);
    if (field === 'maritalStatus') return t(`marital.${value}`);
    if (field === 'nakshatram') return t(`star.${value}`);
    if (field === 'rasi') return t(`rasi.${value}`);
    if (field === 'dateOfBirth' || field === 'joinedOn' || field === 'weddingDate') return formatDate(value);
    return String(value);
  };

  return (
    <Loaded state={member}>
      {(m) => (
        <>
          <PageHeader title={m.name}>
            <Link to="/members" className="inline-flex h-10 items-center px-2 text-sm underline">{t('nav.members')}</Link>
            {manage && <Button onClick={() => setEditing(true)}>{t('common.edit')}</Button>}
          </PageHeader>
          <Card className="space-y-4">
            <Photo url={url} member={m} manage={manage} onChanged={changed} />
            <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              {[
                ['member.id', m.memberCode], ['member.nameTa', m.nameTa], ['common.status', t(`status.${m.status}`)],
                ['member.gender', show('gender', m.gender)], ['member.dob', show('dateOfBirth', m.dateOfBirth)], ['member.joined', show('joinedOn', m.joinedOn)],
                ['member.guardian', m.guardianName], ['member.marital', show('maritalStatus', m.maritalStatus)], ['member.wedding', show('weddingDate', m.weddingDate)],
                ['member.occupation', m.occupation], ['member.blood', m.bloodGroup], ['member.gothram', m.gothram],
                ['member.star', show('nakshatram', m.nakshatram)], ['member.rasi', show('rasi', m.rasi)],
                ['field.phone', m.phone], ['member.altPhone', m.alternatePhone], ['field.email', m.email],
                ['field.address', [m.address, m.city, m.district, m.state, m.pincode].filter(Boolean).join(', ')],
                ['member.family', m.family && `${m.family.name} (${m.family.familyCode})${m.family.isHead ? ` · ${t('family.head')}` : ''}`],
                ['member.notes', m.notes],
              ].map(([label, value]) => (
                <div key={label}><dt className="text-muted">{t(label)}</dt><dd>{value || '—'}</dd></div>
              ))}
            </dl>
          </Card>
          {can('collection:read') && <MemberPayments templeId={temple.id} memberId={id} />}
          <Card>
            <h2 className="mb-2 font-semibold">{t('member.history')}</h2>
            <Loaded state={history}>
              {(rows) => (
                <ul className="divide-y divide-line text-sm">
                  {rows.map((h) => (
                    <li key={h.id} className="py-2">
                      {formatDateTime(h.at)} · {t(`action.${h.action}`)}{h.by && ` · ${h.by}`}
                      {h.changes.filter((c) => typeof c.to !== 'object' || c.to === null).map((c) => (
                        <span key={c.field} className="block text-muted">{c.field}: {show(c.field, c.from)} → {show(c.field, c.to)}</span>
                      ))}
                    </li>
                  ))}
                </ul>
              )}
            </Loaded>
          </Card>
          {editing && (
            <Modal title={t('member.edit')} onClose={() => setEditing(false)}>
              <MemberForm member={m} onSubmit={save} onCancel={() => setEditing(false)} />
            </Modal>
          )}
        </>
      )}
    </Loaded>
  );
}

export default function MemberDetail() {
  return <RequireTemple permission="member:read">{(temple, can) => <Detail temple={temple} manage={can('member:manage')} />}</RequireTemple>;
}
