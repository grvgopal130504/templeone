import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import DataTable from '@/components/DataTable';
import { Loaded, PageHeader } from '@/components/Page';
import RequireTemple from '@/components/RequireTemple';
import { Alert, Button, Field } from '@/components/ui';
import { Modal } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import MemberForm from '@/modules/members/MemberForm';
import MemberImport from '@/modules/members/MemberImport';
import { api, download, errorKey } from '@/services/api';

function List({ temple, can }) {
  const { t } = usePreferences();
  const navigate = useNavigate();
  const base = `/temples/${temple.id}/members`;
  const [filter, setFilter] = useState({ q: '', status: '', page: 1 });
  const params = { q: filter.q.trim() || undefined, status: filter.status || undefined, page: filter.page };
  const list = useFetch(base, params);
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState(null);

  const create = async (values) => {
    const { data } = await api.post(base, values);
    setDialog(null);
    navigate(`/members/${data.data.id}`);
  };

  return (
    <>
      <PageHeader title={t('nav.members')}>
        {can('member:import') && <Button variant="outline" onClick={() => setDialog('import')}>{t('member.import')}</Button>}
        {can('member:export') && (
          <Button variant="outline" onClick={() => { setError(null); download(`${base}/export`, `${temple.code}-members.xlsx`, { ...params, page: undefined }).catch((e) => setError(errorKey(e))); }}>
            {t('member.export')}
          </Button>
        )}
        {can('member:manage') && <Button onClick={() => setDialog('add')}>{t('member.add')}</Button>}
      </PageHeader>
      {error && <Alert>{t(error)}</Alert>}
      <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
        <Field label={t('common.search')} placeholder={t('member.searchHint')} value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value, page: 1 })} />
        <Field label={t('common.status')} value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value, page: 1 })}
          options={[['', t('common.all')], ...['ACTIVE', 'INACTIVE', 'TRANSFERRED', 'DECEASED'].map((s) => [s, t(`status.${s}`)])]} />
      </div>
      <Loaded state={list}>
        {(rows, meta) => (
          <DataTable rows={rows} meta={meta} onPage={(page) => setFilter({ ...filter, page })} columns={[
            ['member.id', (r) => <Link className="underline" to={`/members/${r.id}`}>{r.memberCode}</Link>],
            ['member.name', (r) => <>{r.name}{r.nameTa && <span className="block text-muted">{r.nameTa}</span>}</>],
            ['field.phone', (r) => r.phone],
            ['member.family', (r) => r.family?.name],
            ['common.status', (r) => t(`status.${r.status}`)],
          ]} />
        )}
      </Loaded>
      {dialog === 'add' && (
        <Modal title={t('member.add')} onClose={() => setDialog(null)}>
          <MemberForm onSubmit={create} onCancel={() => setDialog(null)} />
        </Modal>
      )}
      {dialog === 'import' && (
        <Modal title={t('member.import')} onClose={() => setDialog(null)}>
          <MemberImport base={base} onImported={list.reload} />
        </Modal>
      )}
    </>
  );
}

export default function Members() {
  return <RequireTemple permission="member:read">{(temple, can) => <List temple={temple} can={can} />}</RequireTemple>;
}
