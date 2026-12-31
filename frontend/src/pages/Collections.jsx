import { Pencil, Power, PowerOff } from 'lucide-react';
import RowAction from '@/components/RowAction';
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
import { formatDate, formatINR } from '@/utils/format';
import { fundSchema } from '@/validations/collections';

function Target({ fund }) {
  const { t } = usePreferences();
  if (!fund.targetAmount) return '—';
  // Display only, so floating point is fine here.
  const percent = Math.max(0, Math.round((Number(fund.received) / Number(fund.targetAmount)) * 100));
  return (
    <>
      {formatINR(fund.targetAmount)}
      <progress className="block h-2 w-32 accent-brand-500" max="100" value={Math.min(percent, 100)} aria-label={t('fund.target')} />
      <span className="block text-muted">{percent}%</span>
    </>
  );
}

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
            ['fund.name', (r) => <>{r.name}<span className="block text-muted">{r.nameTa}</span>{r.description && <span className="block text-muted">{r.description}</span>}</>],
            ['pay.kind', (r) => <>{t(`kind.${r.kind}`)}{r.isRestricted && <span className="block text-muted">{t('fund.restricted')}</span>}</>],
            ['fund.received', (r) => formatINR(r.received)],
            ['fund.target', (r) => <Target fund={r} />],
            ['fund.period', (r) => (r.startDate || r.endDate ? `${r.startDate ? formatDate(r.startDate) : '…'} – ${r.endDate ? formatDate(r.endDate) : '…'}` : '—')],
            ['common.status', (r) => t(r.isActive ? 'common.active' : 'common.inactive')],
            ...(manage
              ? [['common.actions', (r) => (
                  <div className="flex gap-1">
                    <RowAction icon={Pencil} label={t('common.edit')} onClick={() => setEditing(r)} />
                    <RowAction icon={r.isActive ? PowerOff : Power} label={t(r.isActive ? 'common.deactivate' : 'common.activate')} onClick={() => api.patch(`${base}/${r.id}`, { isActive: !r.isActive }).then(list.reload)} />
                  </div>
                )]]
              : []),
          ]} />
        )}
      </Loaded>
      {editing && (
        <FormDialog title={editing.id ? 'fund.edit' : 'fund.add'} onClose={() => setEditing(null)} schema={fundSchema} values={editing} onSubmit={save}
          fields={[
            { name: 'name', label: 'fund.name', required: true },
            { name: 'nameTa', label: 'temple.nameTa' },
            // The kind fixes the income account, so it is chosen once.
            { name: 'kind', label: 'pay.kind', required: true, options: (editing.id ? [editing.kind] : ['SPECIAL', 'GENERAL', 'FESTIVAL', 'ANNADANAM', 'BUILDING']).map((k) => [k, t(`kind.${k}`)]) },
            { name: 'targetAmount', label: 'fund.target' },
            { name: 'startDate', label: 'plan.start', type: 'date' },
            { name: 'endDate', label: 'plan.end', type: 'date' },
            { name: 'description', label: 'fund.purpose', wide: true },
            { name: 'isRestricted', label: 'fund.restricted', type: 'checkbox' },
          ]}
        />
      )}
    </>
  );
}

function Donors({ temple }) {
  const { t, lang } = usePreferences();
  const list = useFetch(`/temples/${temple.id}/donors`);
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const matches = (r) => !q || [r.name, r.phone, r.email, r.memberCode].some((v) => v?.toLowerCase().includes(q));
  return (
    <>
      <Field label={t('common.search')} value={search} onChange={(e) => setSearch(e.target.value)} />
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows.filter(matches)} columns={[
            ['donor.name', (r) => <>{r.name}<span className="block text-muted">{[r.memberCode, r.address].filter(Boolean).join(' · ')}</span></>],
            ['field.phone', (r) => <>{r.phone || '—'}<span className="block text-muted">{r.email}</span></>],
            ['pay.pan', (r) => r.pan || '—'],
            ['donor.funds', (r) => r.funds.map((f) => (lang === 'ta' && f.nameTa ? f.nameTa : f.name)).join(', ')],
            ['donor.gifts', (r) => r.count],
            ['donor.first', (r) => formatDate(r.first)],
            ['donor.last', (r) => formatDate(r.last)],
            ['fund.received', (r) => formatINR(r.amount)],
          ]} />
        )}
      </Loaded>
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
        ...(can('collection:read_all') ? [['col.funds', () => <Funds temple={temple} can={can} />], ['col.donors', () => <Donors temple={temple} />]] : []),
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
