import { useState } from 'react';
import DataTable from '@/components/DataTable';
import FormDialog from '@/components/FormDialog';
import { Loaded, PageHeader } from '@/components/Page';
import RequireTemple from '@/components/RequireTemple';
import Tabs from '@/components/Tabs';
import { Button, Field } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import Dues from '@/modules/collections/Dues';
import PaymentDialog from '@/modules/collections/PaymentDialog';
import Receipts from '@/modules/collections/Receipts';
import { api } from '@/services/api';
import { todayIST } from '@/utils/date';
import { formatINR } from '@/utils/format';
import { fundSchema } from '@/validations/collections';

function Funds({ temple, can }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}/funds`;
  const list = useFetch(base);
  const [editing, setEditing] = useState(null);
  const manage = can('fund:manage');

  const save = async ({ kind, ...values }) => {
    await (editing.id ? api.patch(`${base}/${editing.id}`, values) : api.post(base, { ...values, kind }));
    setEditing(null);
    list.reload();
  };

  return (
    <>
      {manage && <div className="flex justify-end"><Button onClick={() => setEditing({ kind: 'SPECIAL' })}>{t('fund.add')}</Button></div>}
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ['fund.name', (r) => <>{r.name}<span className="block text-muted">{r.nameTa}</span></>],
            ['pay.kind', (r) => <>{t(`kind.${r.kind}`)}{r.isRestricted && <span className="block text-muted">{t('fund.restricted')}</span>}</>],
            ['fund.received', (r) => formatINR(r.received)],
            ['common.status', (r) => t(r.isActive ? 'common.active' : 'common.inactive')],
            ...(manage
              ? [['common.actions', (r) => (
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setEditing(r)}>{t('common.edit')}</Button>
                    <Button variant="ghost" onClick={() => api.patch(`${base}/${r.id}`, { isActive: !r.isActive }).then(list.reload)}>
                      {t(r.isActive ? 'common.deactivate' : 'common.activate')}
                    </Button>
                  </div>
                )]]
              : []),
          ]} />
        )}
      </Loaded>
      {editing && (
        <FormDialog title="fund.add" onClose={() => setEditing(null)} schema={fundSchema} values={editing} onSubmit={save}
          fields={[
            { name: 'name', label: 'fund.name' },
            { name: 'nameTa', label: 'temple.nameTa' },
            // The kind fixes the income account, so it is chosen once.
            { name: 'kind', label: 'pay.kind', options: (editing.id ? [editing.kind] : ['SPECIAL', 'GENERAL', 'FESTIVAL', 'ANNADANAM', 'BUILDING']).map((k) => [k, t(`kind.${k}`)]) },
            { name: 'isRestricted', label: 'fund.restricted', type: 'checkbox' },
          ]}
        />
      )}
    </>
  );
}

function Collectors({ temple }) {
  const { t } = usePreferences();
  const [range, setRange] = useState({ from: todayIST(), to: todayIST() });
  const list = useFetch(`/temples/${temple.id}/collectors`, { from: range.from || undefined, to: range.to || undefined });
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        {['from', 'to'].map((k) => <Field key={k} label={t(`col.${k}`)} type="date" value={range[k]} onChange={(e) => setRange({ ...range, [k]: e.target.value })} />)}
      </div>
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ['col.collector', (r) => r.collector],
            ['pay.method', (r) => t(`method.${r.method}`)],
            ['col.count', (r) => r.count],
            ['pay.amount', (r) => formatINR(r.amount)],
          ]} />
        )}
      </Loaded>
    </>
  );
}

function Screen({ temple, can }) {
  const { t } = usePreferences();
  const [paying, setPaying] = useState(null);
  const [version, setVersion] = useState(0);
  return (
    <>
      <PageHeader title={t('nav.collections')}>
        {can('collection:create') && (
          <>
            <Button onClick={() => setPaying('sandha')}>{t('pay.sandha')}</Button>
            <Button onClick={() => setPaying('donation')}>{t('pay.donation')}</Button>
          </>
        )}
      </PageHeader>
      <Tabs key={version} tabs={[
        ['col.receipts', () => <Receipts temple={temple} can={can} />],
        ['col.dues', () => <Dues temple={temple} can={can} />],
        ...(can('collection:read_all') ? [['col.funds', () => <Funds temple={temple} can={can} />]] : []),
        ['col.collectors', () => <Collectors temple={temple} />],
      ]} />
      {/* The list refreshes when the dialog closes. */}
      {paying && <PaymentDialog templeId={temple.id} kind={paying} onIssued={() => {}} onClose={() => { setPaying(null); setVersion((v) => v + 1); }} />}
    </>
  );
}

export default function Collections() {
  return <RequireTemple permission="collection:read">{(temple, can) => <Screen temple={temple} can={can} />}</RequireTemple>;
}
