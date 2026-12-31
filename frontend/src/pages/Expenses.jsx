import { Pencil, Power, PowerOff } from 'lucide-react';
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
import ExpenseDialog from '@/modules/expenses/ExpenseDialog';
import { api } from '@/services/api';
import { todayIST } from '@/utils/date';
import { formatDate, formatINR } from '@/utils/format';
import { categorySchema, vendorSchema } from '@/validations/expenses';

const STATUSES = ['DRAFT', 'SUBMITTED', 'APPROVED', 'PAID', 'REJECTED', 'CANCELLED'];

const lastFour = (value) => `••••${value.slice(-4)}`;

function List({ temple }) {
  const { t, lang } = usePreferences();
  const [filter, setFilter] = useState({ q: '', status: '', from: '', to: '', page: 1 });
  const list = useFetch(`/temples/${temple.id}/expenses`, {
    q: filter.q.trim() || undefined, status: filter.status || undefined, from: filter.from || undefined, to: filter.to || undefined, page: filter.page,
  });
  const set = (key) => (e) => setFilter({ ...filter, [key]: e.target.value, page: 1 });
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label={t('common.search')} value={filter.q} onChange={set('q')} />
        <Field label={t('common.status')} value={filter.status} onChange={set('status')} options={[['', t('exp.all')], ...STATUSES.map((s) => [s, t(`estatus.${s}`)])]} />
        <Field label={t('col.from')} type="date" value={filter.from} onChange={set('from')} />
        <Field label={t('col.to')} type="date" value={filter.to} onChange={set('to')} />
      </div>
      <Loaded state={list}>
        {(rows, meta) => (
          <>
            <p className="text-sm">
              {t('exp.totalApproved')}: <strong>{formatINR(meta.sum)}</strong> · {t('exp.outstanding')}: <strong>{formatINR(meta.outstanding)}</strong>
            </p>
            <DataTable rows={rows} meta={meta} onPage={(page) => setFilter({ ...filter, page })} columns={[
              ['hundi.ref', (r) => <Link className="underline" to={`/expenses/${r.id}`}>{r.refNo}</Link>],
              ['pay.date', (r) => <>{formatDate(r.date)}{r.billNumber && <span className="block text-muted">{r.billNumber}</span>}</>],
              ['exp.payee', (r) => <>{r.payeeName}<span className="block text-muted">{r.description}</span></>],
              ['exp.category', (r) => (lang === 'ta' && r.category.nameTa) || r.category.name],
              ['pay.amount', (r) => formatINR(r.amount)],
              ['exp.dueDate', (r) => (
                <>
                  {r.dueDate ? formatDate(r.dueDate) : '—'}
                  {r.status === 'APPROVED' && r.dueDate && r.dueDate < todayIST() && <span className="block font-semibold text-red-600">{t('exp.overdue')}</span>}
                </>
              )],
              ['exp.owed', (r) => formatINR(r.balance)],
              ['common.status', (r) => <>{t(`estatus.${r.status}`)}{r.priority === 'URGENT' && ['DRAFT', 'SUBMITTED', 'APPROVED'].includes(r.status) && <span className="block font-semibold text-red-600">{t('priority.URGENT')}</span>}</>],
            ]} />
          </>
        )}
      </Loaded>
    </>
  );
}

/** Vendors and categories share this: a list, an edit form and activate/deactivate. */
function Lookup({ temple, can, path, addKey, schema, fields, columns }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}/${path}`;
  const list = useFetch(base);
  const [editing, setEditing] = useState(null);
  const manage = can('expense:configure');
  const save = async (values) => {
    await (editing.id ? api.patch(`${base}/${editing.id}`, values) : api.post(base, values));
    setEditing(null);
    list.reload();
  };
  const blankNulls = (record) => Object.fromEntries(Object.entries(record).map(([k, v]) => [k, v ?? '']));
  return (
    <>
      {manage && <div className="flex justify-end"><Button onClick={() => setEditing({})}>{t(addKey)}</Button></div>}
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ...columns,
            ['common.status', (r) => t(r.isActive ? 'common.active' : 'common.inactive')],
            ...(manage
              ? [['common.actions', (r) => (
                  <div className="flex gap-1">
                    <RowAction icon={Pencil} label={t('common.edit')} onClick={() => setEditing(blankNulls(r))} />
                    <RowAction icon={r.isActive ? PowerOff : Power} label={t(r.isActive ? 'common.deactivate' : 'common.activate')} onClick={() => api.patch(`${base}/${r.id}`, { isActive: !r.isActive }).then(list.reload)} />
                  </div>
                )]]
              : []),
          ]} />
        )}
      </Loaded>
      {editing && <FormDialog title={addKey} onClose={() => setEditing(null)} schema={schema} values={editing} onSubmit={save} fields={fields} />}
    </>
  );
}

function Screen({ temple, can }) {
  const { t } = usePreferences();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHeader title={t('nav.expenses')}>
        {can('expense:create') && <Button onClick={() => setAdding(true)}>{t('exp.add')}</Button>}
      </PageHeader>
      <Tabs tabs={[
        ['nav.expenses', () => <List temple={temple} />],
        ['exp.vendors', () => (
          <Lookup key="vendors" temple={temple} can={can} path="vendors" addKey="exp.addVendor" schema={vendorSchema}
            columns={[
              ['exp.vendor', (r) => <>{r.name}<span className="block text-muted">{[r.serviceType, r.address].filter(Boolean).join(' · ')}</span></>],
              ['pay.kind', (r) => t(`payee.${r.kind}`)],
              ['org.contact', (r) => <>{r.contactPerson || '—'}<span className="block text-muted">{[r.phone, r.email].filter(Boolean).join(' · ')}</span></>],
              ['exp.gstin', (r) => <>{r.gstin || '—'}{r.pan && <span className="block text-muted">PAN {lastFour(r.pan)}</span>}</>],
              ['vendor.payTo', (r) => <>{r.accountNumber ? [r.bankName, lastFour(r.accountNumber), r.ifsc].filter(Boolean).join(' · ') : '—'}<span className="block text-muted">{r.upiId}</span></>],
              ['exp.outstanding', (r) => formatINR(r.outstanding)],
            ]}
            fields={[
              { name: 'name', label: 'exp.vendor', required: true },
              { name: 'kind', label: 'pay.kind', required: true, options: ['SUPPLIER', 'PRIEST', 'EMPLOYEE'].map((k) => [k, t(`payee.${k}`)]) },
              { name: 'serviceType', label: 'vendor.service' },
              { name: 'contactPerson', label: 'org.contact' },
              { name: 'phone', label: 'field.phone', type: 'tel' },
              { name: 'email', label: 'field.email', type: 'email' },
              { name: 'gstin', label: 'exp.gstin' },
              { name: 'pan', label: 'vendor.pan' },
              { name: 'bankName', label: 'vendor.bank' },
              { name: 'accountNumber', label: 'vendor.account' },
              { name: 'ifsc', label: 'bank.ifsc' },
              { name: 'upiId', label: 'bank.upiId' },
              { name: 'address', label: 'field.address', wide: true },
            ]}
          />
        )],
        ['exp.categories', () => (
          <Lookup key="categories" temple={temple} can={can} path="expense-categories" addKey="exp.addCategory" schema={categorySchema}
            columns={[['exp.category', (r) => <>{r.name}<span className="block text-muted">{r.nameTa}</span></>]]}
            fields={[{ name: 'name', label: 'exp.category' }, { name: 'nameTa', label: 'temple.nameTa' }]}
          />
        )],
      ]} />
      {adding && <ExpenseDialog templeId={temple.id} onClose={() => setAdding(false)} onSaved={(e) => { setAdding(false); navigate(`/expenses/${e.id}`); }} />}
    </>
  );
}

export default function Expenses() {
  return <RequireTemple permission="expense:read">{(temple, can) => <Screen temple={temple} can={can} />}</RequireTemple>;
}
