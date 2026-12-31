import { Power, PowerOff } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import DataTable from '@/components/DataTable';
import FormDialog from '@/components/FormDialog';
import { Loaded, PageHeader } from '@/components/Page';
import RequireTemple from '@/components/RequireTemple';
import Tabs from '@/components/Tabs';
import { Alert, Button } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api } from '@/services/api';
import { todayIST } from '@/utils/date';
import { formatDate, formatINR } from '@/utils/format';
import { groupSchema, schemeSchema } from '@/validations/chit';
import { groupDetailFields } from '@/modules/chitFields';

function Groups({ temple, can }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}/chit`;
  const list = useFetch(`${base}/groups`);
  const schemes = useFetch(`${base}/schemes`);
  const [adding, setAdding] = useState(false);
  const active = (schemes.data ?? []).filter((s) => s.isActive);
  return (
    <>
      {can('chit:manage') && <div className="flex justify-end"><Button disabled={!active.length} onClick={() => setAdding(true)}>{t('chit.addGroup')}</Button></div>}
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ['chit.group', (r) => <><Link className="underline" to={`/chit/${r.id}`}>{r.code} - {r.name}</Link><span className="block text-muted">{[r.foremanName, r.registrationNumber].filter(Boolean).join(' · ')}</span></>],
            ['chit.value', (r) => formatINR(r.chitValue)],
            ['chit.filled', (r) => `${r.filled} / ${r.tickets}`],
            ['chit.months', (r) => `${r.monthsDone} / ${r.tickets}`],
            ['plan.start', (r) => formatDate(r.startDate)],
            ['common.status', (r) => t(`gstatus.${r.status}`)],
          ]} />
        )}
      </Loaded>
      {adding && (
        <FormDialog title="chit.addGroup" onClose={() => setAdding(false)} schema={groupSchema} values={{ startDate: todayIST() }}
          onSubmit={async (values) => { await api.post(`${base}/groups`, values); setAdding(false); list.reload(); }}
          fields={[
            { name: 'schemeId', label: 'chit.scheme', options: active.map((s) => [s.id, s.name]), wide: true, required: true },
            { name: 'code', label: 'chit.code', required: true },
            { name: 'name', label: 'chit.groupName', required: true },
            { name: 'startDate', label: 'plan.start', type: 'date', required: true },
            ...groupDetailFields,
          ]}
        />
      )}
    </>
  );
}

function Schemes({ temple, can }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}/chit/schemes`;
  const list = useFetch(base);
  const [adding, setAdding] = useState(false);
  return (
    <>
      {can('chit:manage') && <div className="flex justify-end"><Button onClick={() => setAdding(true)}>{t('chit.addScheme')}</Button></div>}
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ['chit.scheme', (r) => r.name],
            ['chit.value', (r) => formatINR(r.chitValue)],
            ['chit.tickets', (r) => r.tickets],
            ['chit.commission', (r) => `${r.commissionPercent}%`],
            ['chit.maxDiscount', (r) => `${r.maxDiscountPercent}%`],
            ['chit.dividend', (r) => t(`dividend.${r.dividendMethod}`)],
            ...(can('chit:manage')
              ? [['common.actions', (r) => (
                  <RowAction icon={r.isActive ? PowerOff : Power} label={t(r.isActive ? 'common.deactivate' : 'common.activate')} onClick={() => api.patch(`${base}/${r.id}`, { isActive: !r.isActive }).then(list.reload)} />
                )]]
              : []),
          ]} />
        )}
      </Loaded>
      {adding && (
        <FormDialog title="chit.addScheme" onClose={() => setAdding(false)} schema={schemeSchema}
          onSubmit={async (values) => { await api.post(base, values); setAdding(false); list.reload(); }}
          fields={[
            { name: 'name', label: 'chit.scheme', wide: true, required: true },
            { name: 'chitValue', label: 'chit.value', required: true },
            { name: 'tickets', label: 'chit.tickets', type: 'number', required: true },
            { name: 'commissionPercent', label: 'chit.commissionPercent', required: true },
            { name: 'maxDiscountPercent', label: 'chit.maxDiscountPercent', required: true },
            { name: 'dividendMethod', label: 'chit.dividend', options: ['CURRENT', 'NEXT', 'ACCUMULATE'].map((m) => [m, t(`dividend.${m}`)]) },
            { name: 'roundingUnit', label: 'chit.rounding', options: ['1', '10', '0.01'].map((u) => [u, `₹${u}`]) },
          ]}
        />
      )}
    </>
  );
}

function Books({ temple }) {
  const { lang } = usePreferences();
  const base = `/temples/${temple.id}/chit`;
  const accounts = useFetch(`${base}/accounts`);
  const [page, setPage] = useState(1);
  const journal = useFetch(`${base}/journal`, { page });
  const name = (a) => (lang === 'ta' && a.nameTa) || a.name;
  return (
    <>
      <Loaded state={accounts}>
        {(rows) => <DataTable rows={rows} columns={[['acc.account', name], ['acc.debit', (r) => formatINR(r.debit)], ['acc.credit', (r) => formatINR(r.credit)], ['acc.balance', (r) => formatINR(r.balance)]]} />}
      </Loaded>
      <Loaded state={journal}>
        {(rows, meta) => (
          <DataTable rows={rows} meta={meta} onPage={setPage} columns={[
            ['pay.date', (r) => formatDate(r.date)],
            ['acc.narration', (r) => r.narration],
            ['acc.debit', (r) => r.lines.filter((l) => l.debit !== '0').map((l, i) => <span key={i} className="block">{name(l.account)} {formatINR(l.debit)}</span>)],
            ['acc.credit', (r) => r.lines.filter((l) => l.credit !== '0').map((l, i) => <span key={i} className="block">{name(l.account)} {formatINR(l.credit)}</span>)],
          ]} />
        )}
      </Loaded>
    </>
  );
}

function Screen({ temple, can }) {
  const { t } = usePreferences();
  return (
    <>
      <PageHeader title={t('nav.chit')} />
      <Alert>{t('chit.legal')}</Alert>
      <Tabs tabs={[
        ['chit.groups', () => <Groups temple={temple} can={can} />],
        ['chit.schemes', () => <Schemes temple={temple} can={can} />],
        ['chit.books', () => <Books temple={temple} />],
      ]} />
    </>
  );
}

export default function Chit() {
  return <RequireTemple permission="chit:read">{(temple, can) => <Screen temple={temple} can={can} />}</RequireTemple>;
}
