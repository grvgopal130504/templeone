import { Pencil, Power, PowerOff } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import { CashCounts, Reconciliation, Years } from '@/modules/accounting/Banking';
import Vouchers from '@/modules/accounting/Vouchers';
import FormDialog from '@/components/FormDialog';
import { Alert, Button } from '@/components/ui';
import { api, errorKey } from '@/services/api';
import { accountEditSchema, accountSchema } from '@/validations/accounting';
import DataTable from '@/components/DataTable';
import { Loaded, PageHeader } from '@/components/Page';
import RequireTemple from '@/components/RequireTemple';
import Tabs from '@/components/Tabs';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { formatDate, formatINR } from '@/utils/format';

function Balances({ temple, can }) {
  const { t, lang } = usePreferences();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const list = useFetch(`/temples/${temple.id}/accounts`);
  const [error, setError] = useState(null);
  const toggle = (r) => api.patch(`/temples/${temple.id}/accounts/${r.id}`, { name: r.name, nameTa: r.nameTa ?? '', description: r.description ?? '', isActive: !r.isActive })
    .then(() => { setError(null); list.reload(); }).catch((e) => setError(errorKey(e)));
  return (
    <>
    {can('account:manage') && <div className="flex justify-end"><Button onClick={() => setAdding(true)}>{t('acc.add')}</Button></div>}
    {error && <Alert>{t(error)}</Alert>}
    <Loaded state={list}>
      {(rows) => (
        <DataTable rows={rows} columns={[
          ['acc.account', (r) => <>{r.code.includes('-') ? '' : `${r.code} · `}{lang === 'ta' && r.nameTa ? r.nameTa : r.name}{!r.isActive && ` (${t('common.inactive')})`}<span className="block text-muted">{r.description}</span></>],
          ['vch.type', (r) => <>{t(`atype.${r.type}`)}<span className="block text-muted">{t(r.isSystem ? 'acc.system' : 'acc.custom')}</span></>],
          ['acc.debit', (r) => formatINR(r.debit)],
          ['acc.credit', (r) => formatINR(r.credit)],
          ['acc.balance', (r) => <strong>{formatINR(r.balance)}</strong>],
          ...(can('account:manage') ? [['common.actions', (r) => (
            <div className="flex gap-1">
              <RowAction icon={Pencil} label={t('common.edit')} onClick={() => setEditing(r)} />
              {!r.isSystem && <RowAction icon={r.isActive ? PowerOff : Power} label={t(r.isActive ? 'acc.deactivate' : 'acc.activate')} onClick={() => toggle(r)} />}
            </div>
          )]] : []),
        ]} />
      )}
    </Loaded>
    {editing && (
      <FormDialog title="acc.edit" onClose={() => setEditing(null)} schema={accountEditSchema} values={{ name: editing.name, nameTa: editing.nameTa ?? '', description: editing.description ?? '' }}
        fields={[{ name: 'name', label: 'member.name', required: true }, { name: 'nameTa', label: 'temple.nameTa' }, { name: 'description', label: 'acc.description', wide: true }]}
        onSubmit={async (values) => { await api.patch(`/temples/${temple.id}/accounts/${editing.id}`, values); setEditing(null); list.reload(); }} />
    )}
    {adding && (
      <FormDialog title="acc.add" onClose={() => setAdding(false)} schema={accountSchema} values={{ type: 'EXPENSE' }}
        fields={[
          { name: 'code', label: 'acc.code', required: true },
          { name: 'type', label: 'vch.type', required: true, options: ['ASSET', 'LIABILITY', 'INCOME', 'EXPENSE', 'EQUITY'].map((v) => [v, t(`atype.${v}`)]) },
          { name: 'name', label: 'member.name', required: true },
          { name: 'nameTa', label: 'temple.nameTa' },
          { name: 'description', label: 'acc.description', wide: true },
        ]}
        onSubmit={async (values) => { await api.post(`/temples/${temple.id}/accounts`, values); setAdding(false); list.reload(); }} />
    )}
    </>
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

function Screen({ temple, can }) {
  const { t } = usePreferences();
  return (
    <>
      <PageHeader title={t('nav.accounts')} />
      <Tabs tabs={[['acc.balances', () => <Balances temple={temple} can={can} />],
        ['vch.title', () => <Vouchers temple={temple} can={can} />],
        ['acc.journal', () => <Journal temple={temple} />],
        ['rec.title', () => <Reconciliation temple={temple} can={can} />],
        ['rec.cash', () => <CashCounts temple={temple} can={can} />],
        ['year.title', () => <Years temple={temple} can={can} />],
      ]} />
    </>
  );
}

export default function Accounts() {
  return <RequireTemple permission="account:read">{(temple, can) => <Screen temple={temple} can={can} />}</RequireTemple>;
}
