import { Pencil, Power, PowerOff, Undo2 } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import DataTable from '@/components/DataTable';
import FormDialog from '@/components/FormDialog';
import { Loaded, PageHeader } from '@/components/Page';
import RequireTemple from '@/components/RequireTemple';
import Tabs from '@/components/Tabs';
import { Button, Field } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import OpenBoxDialog from '@/modules/hundi/OpenBoxDialog';
import { api } from '@/services/api';
import { todayIST } from '@/utils/date';
import { formatDate, formatINR } from '@/utils/format';
import { boxSchema, digitalSchema, reasonSchema } from '@/validations/collections';

function Counts({ temple, can }) {
  const { t } = usePreferences();
  const navigate = useNavigate();
  const base = `/temples/${temple.id}/hundi`;
  const [page, setPage] = useState(1);
  const list = useFetch(`${base}/collections`, { page });
  const boxes = useFetch(`${base}/boxes`);
  const [opening, setOpening] = useState(false);
  return (
    <>
      {can('hundi:count') && (
        <div className="flex justify-end"><Button disabled={!boxes.data?.some((b) => b.isActive)} onClick={() => setOpening(true)}>{t('hundi.open')}</Button></div>
      )}
      <Loaded state={list}>
        {(rows, meta) => (
          <DataTable rows={rows} meta={meta} onPage={setPage} columns={[
            ['hundi.ref', (r) => <Link className="underline" to={`/hundi/${r.id}`}>{r.refNo}</Link>],
            ['hundi.box', (r) => r.box.code],
            ['pay.date', (r) => formatDate(r.businessDate)],
            ['hundi.cash', (r) => formatINR(r.cashTotal)],
            ['common.status', (r) => t(`hstatus.${r.status}`)],
          ]} />
        )}
      </Loaded>
      {opening && <OpenBoxDialog temple={temple} boxes={boxes.data} onClose={() => setOpening(false)} onOpened={(id) => { setOpening(false); navigate(`/hundi/${id}`); }} />}
    </>
  );
}

function Boxes({ temple, can }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}/hundi/boxes`;
  const list = useFetch(base);
  const [editing, setEditing] = useState(null);
  const manage = can('hundi:manage');
  const save = async ({ code, sealNumber, ...values }) => {
    await (editing.id ? api.patch(`${base}/${editing.id}`, values) : api.post(base, { ...values, code, sealNumber }));
    setEditing(null);
    list.reload();
  };
  return (
    <>
      {manage && <div className="flex justify-end"><Button onClick={() => setEditing({})}>{t('hundi.addBox')}</Button></div>}
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ['hundi.code', (r) => r.code],
            ['hundi.location', (r) => <>{r.location}{r.remarks && <span className="block text-muted">{r.remarks}</span>}</>],
            ['hundi.purpose', (r) => (r.purpose ? t(`purpose.${r.purpose}`) : '—')],
            ['hundi.frequency', (r) => (r.openingFrequency ? t(`freq.${r.openingFrequency}`) : '—')],
            ['hundi.lastOpened', (r) => (r.lastOpened ? formatDate(r.lastOpened) : '—')],
            ['hundi.seal', (r) => r.sealNumber],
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
        <FormDialog title={editing.id ? 'hundi.editBox' : 'hundi.addBox'} onClose={() => setEditing(null)} schema={boxSchema} values={editing} onSubmit={save}
          fields={[
            // The code never changes, and the seal changes only by opening the box.
            { name: 'code', label: 'hundi.code', required: true, ...(editing.id && { showIf: () => false }) },
            { name: 'sealNumber', label: 'hundi.seal', required: true, ...(editing.id && { showIf: () => false }) },
            { name: 'location', label: 'hundi.location', wide: true, required: true },
            { name: 'purpose', label: 'hundi.purpose', options: [['', t('common.none')], ...['GENERAL', 'ANNADANAM', 'TIRUPPANI', 'SPECIAL'].map((k) => [k, t(`purpose.${k}`)])] },
            { name: 'openingFrequency', label: 'hundi.frequency', options: [['', t('common.none')], ...['WEEKLY', 'MONTHLY', 'QUARTERLY', 'FESTIVAL'].map((k) => [k, t(`freq.${k}`)])] },
            { name: 'installedOn', label: 'hundi.installed', type: 'date' },
            { name: 'remarks', label: 'pay.remarks', wide: true },
          ]}
        />
      )}
    </>
  );
}

function Digital({ temple, can }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}`;
  const list = useFetch(`${base}/hundi/digital`);
  const banks = useFetch(`${base}/bank-accounts`);
  const [adding, setAdding] = useState(false);
  const [reversing, setReversing] = useState(null);
  const post = can('hundi:post');
  const done = () => { setAdding(false); setReversing(null); list.reload(); };
  return (
    <>
      {post && <div className="flex justify-end"><Button onClick={() => setAdding(true)}>{t('hundi.addDigital')}</Button></div>}
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ['pay.date', (r) => formatDate(r.date)],
            ['pay.reference', (r) => r.reference],
            ['pay.amount', (r) => formatINR(r.amount)],
            ...(post
              ? [['common.actions', (r) => !r.reference.includes('(reversed') && <RowAction icon={Undo2} label={t('hundi.reverseEntry')} onClick={() => setReversing(r)} />]]
              : []),
          ]} />
        )}
      </Loaded>
      {adding && (
        <FormDialog title="hundi.addDigital" onClose={() => setAdding(false)} schema={digitalSchema} values={{ date: todayIST() }}
          onSubmit={async (values) => { await api.post(`${base}/hundi/digital`, values); done(); }}
          fields={[
            { name: 'bankAccountId', label: 'pay.bank', options: (banks.data ?? []).filter((b) => b.isActive && !b.isChit).map((b) => [b.id, `${b.bankName} ${b.accountNumber.slice(-4)}`]), wide: true },
            { name: 'date', label: 'pay.date', type: 'date' },
            { name: 'amount', label: 'pay.amount' },
            { name: 'reference', label: 'pay.reference' },
          ]}
        />
      )}
      {reversing && (
        <FormDialog title="hundi.reverseEntry" onClose={() => setReversing(null)} schema={reasonSchema} fields={[{ name: 'reason', label: 'col.reason', wide: true }]}
          onSubmit={async (values) => { await api.post(`${base}/hundi/digital/${reversing.id}/reverse`, values); done(); }} submitLabel="common.confirm" />
      )}
    </>
  );
}

function Report({ temple }) {
  const { t } = usePreferences();
  const [range, setRange] = useState({ from: `${todayIST().slice(0, 4)}-01-01`, to: todayIST() });
  const state = useFetch(`/temples/${temple.id}/hundi/report`, { from: range.from || undefined, to: range.to || undefined });
  const section = (title, rows, columns) => (
    <section className="space-y-2">
      <h2 className="font-semibold">{t(title)}</h2>
      <DataTable rows={rows.map((r, i) => ({ id: i, ...r }))} columns={columns} />
    </section>
  );
  const money = (key) => (r) => formatINR(r[key]);
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        {['from', 'to'].map((k) => <Field key={k} label={t(`col.${k}`)} type="date" value={range[k]} onChange={(e) => setRange({ ...range, [k]: e.target.value })} />)}
      </div>
      <Loaded state={state}>
        {(r) => (
          <>
            <p className="text-lg">{t('hundi.total')}: <strong>{formatINR(r.total)}</strong></p>
            {section('report.byBox', r.byBox, [['hundi.box', (x) => `${x.box} - ${x.location}`], ['col.count', (x) => x.count], ['pay.amount', money('total')]])}
            {section('report.byDate', r.byDate, [['pay.date', (x) => formatDate(x.date)], ['col.count', (x) => x.count], ['pay.amount', money('total')]])}
            {section('report.denominations', r.denominations, [['pay.kind', (x) => `${t(x.kind === 'NOTE' ? 'hundi.note' : 'hundi.coin')} ₹${x.denomination}`], ['hundi.quantity', (x) => x.quantity], ['pay.amount', money('amount')]])}
            {section('report.pending', r.pendingDeposits, [['hundi.ref', (x) => x.refNo], ['pay.date', (x) => formatDate(x.date)], ['pay.amount', money('counted')]])}
            {section('report.differences', r.differences, [['hundi.ref', (x) => x.refNo], ['hundi.cash', money('counted')], ['hundi.deposited', money('deposited')], ['hundi.difference', money('difference')], ['col.reason', (x) => x.reason]])}
            {section('hundi.valuables', r.valuables, [['hundi.ref', (x) => x.refNo], ['hundi.description', (x) => `${t(`metal.${x.kind}`)}: ${x.description}`], ['hundi.weight', (x) => x.weightGrams], ['hundi.custody', (x) => x.custody]])}
          </>
        )}
      </Loaded>
    </>
  );
}

function Screen({ temple, can }) {
  const { t } = usePreferences();
  return (
    <>
      <PageHeader title={t('nav.hundi')} />
      <Tabs tabs={[
        ['hundi.counts', () => <Counts temple={temple} can={can} />],
        ['hundi.boxes', () => <Boxes temple={temple} can={can} />],
        ...(can('collection:read') ? [['hundi.digital', () => <Digital temple={temple} can={can} />]] : []),
        ['hundi.report', () => <Report temple={temple} />],
      ]} />
    </>
  );
}

export default function Hundi() {
  return <RequireTemple permission="hundi:read">{(temple, can) => <Screen temple={temple} can={can} />}</RequireTemple>;
}
