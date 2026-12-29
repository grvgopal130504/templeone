import { useState } from 'react';
import DataTable from '@/components/DataTable';
import { Loaded, PageHeader } from '@/components/Page';
import RequireTemple from '@/components/RequireTemple';
import Tabs from '@/components/Tabs';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { formatDate, formatINR } from '@/utils/format';

function Balances({ temple }) {
  const { lang } = usePreferences();
  const list = useFetch(`/temples/${temple.id}/accounts`);
  return (
    <Loaded state={list}>
      {(rows) => (
        <DataTable rows={rows} columns={[
          ['acc.account', (r) => <>{r.code.includes('-') ? '' : `${r.code} · `}{lang === 'ta' && r.nameTa ? r.nameTa : r.name}</>],
          ['acc.debit', (r) => formatINR(r.debit)],
          ['acc.credit', (r) => formatINR(r.credit)],
          ['acc.balance', (r) => <strong>{formatINR(r.balance)}</strong>],
        ]} />
      )}
    </Loaded>
  );
}

function Journal({ temple }) {
  const { lang } = usePreferences();
  const [page, setPage] = useState(1);
  const list = useFetch(`/temples/${temple.id}/journal`, { page });
  return (
    <Loaded state={list}>
      {(rows, meta) => (
        <DataTable rows={rows} meta={meta} onPage={setPage} columns={[
          ['acc.entry', (r) => r.entryNo],
          ['pay.date', (r) => formatDate(r.date)],
          ['acc.narration', (r) => r.narration],
          ['acc.debit', (r) => r.lines.filter((l) => l.debit !== '0').map((l, i) => <span key={i} className="block">{(lang === 'ta' && l.account.nameTa) || l.account.name} {formatINR(l.debit)}</span>)],
          ['acc.credit', (r) => r.lines.filter((l) => l.credit !== '0').map((l, i) => <span key={i} className="block">{(lang === 'ta' && l.account.nameTa) || l.account.name} {formatINR(l.credit)}</span>)],
        ]} />
      )}
    </Loaded>
  );
}

function Screen({ temple }) {
  const { t } = usePreferences();
  return (
    <>
      <PageHeader title={t('nav.accounts')} />
      <Tabs tabs={[['acc.balances', () => <Balances temple={temple} />], ['acc.journal', () => <Journal temple={temple} />]]} />
    </>
  );
}

export default function Accounts() {
  return <RequireTemple permission="account:read">{(temple) => <Screen temple={temple} />}</RequireTemple>;
}
