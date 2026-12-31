import { Pencil, Trash2 } from 'lucide-react';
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
import { api } from '@/services/api';
import { todayIST } from '@/utils/date';
import { formatDate, formatINR } from '@/utils/format';
import { festivalFields } from '@/modules/festivalFields';
import { eventSchema, festivalSchema } from '@/validations/festivals';

function List({ temple }) {
  const { t } = usePreferences();
  const list = useFetch(`/temples/${temple.id}/festivals`);
  return (
    <Loaded state={list}>
      {(rows) => (
        <DataTable rows={rows} columns={[
          ['fest.festival', (r) => <Link className="underline" to={`/festivals/${r.id}`}>{r.name}</Link>],
          ['fest.venue', (r) => <>{r.venue || '—'}<span className="block text-muted">{r.coordinatorName}</span></>],
          ['plan.start', (r) => `${formatDate(r.startDate)} – ${formatDate(r.endDate)}`],
          ['fest.income', (r) => formatINR(r.income)],
          ['fest.expense', (r) => formatINR(r.expense)],
          ['acc.balance', (r) => formatINR(r.balance)],
          ['common.status', (r) => t(`fstatus.${r.status}`)],
        ]} />
      )}
    </Loaded>
  );
}

function Calendar({ temple, can }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}`;
  const [month, setMonth] = useState(todayIST().slice(0, 7));
  const state = useFetch(`${base}/calendar`, { month });
  const [editing, setEditing] = useState(null);
  const manage = can('festival:manage');
  const festivals = useFetch(`${base}/festivals`);
  const save = async (values) => {
    await (editing.id ? api.patch(`${base}/events/${editing.id}`, values) : api.post(`${base}/events`, values));
    setEditing(null);
    state.reload();
  };
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Field label={t('fest.month')} type="month" value={month} onChange={(e) => setMonth(e.target.value || todayIST().slice(0, 7))} />
        {manage && <Button onClick={() => setEditing({ date: todayIST() })}>{t('fest.addEvent')}</Button>}
      </div>
      <Loaded state={state}>
        {({ festivals, events }) => (
          <>
            {festivals.map((f) => (
              <p key={f.id} className="text-sm">
                <Link className="font-medium underline" to={`/festivals/${f.id}`}>{f.name}</Link> · {formatDate(f.startDate)} – {formatDate(f.endDate)}
              </p>
            ))}
            <DataTable rows={events} columns={[
              ['pay.date', (e) => formatDate(e.date)],
              ['fest.time', (e) => e.startTime],
              ['fest.event', (e) => e.name],
              ['fest.venue', (e) => e.venue],
              ['fest.inCharge', (e) => e.inCharge],
              ...(manage
                ? [['common.actions', (e) => (
                    <div className="flex gap-1">
                      <RowAction icon={Pencil} label={t('common.edit')} onClick={() => setEditing(Object.fromEntries(Object.entries(e).map(([k, v]) => [k, v ?? ''])))} />
                      <RowAction icon={Trash2} label={t('common.remove')} danger onClick={() => api.delete(`${base}/events/${e.id}`).then(state.reload)} />
                    </div>
                  )]]
                : []),
            ]} />
          </>
        )}
      </Loaded>
      {editing && (
        <FormDialog title={editing.id ? 'fest.editEvent' : 'fest.addEvent'} onClose={() => setEditing(null)} schema={eventSchema} values={editing} onSubmit={save}
          fields={[
            { name: 'name', label: 'fest.event', wide: true, required: true },
            { name: 'festivalId', label: 'fest.festival', options: [['', t('common.none')], ...(festivals.data ?? []).map((f) => [f.id, f.name])], wide: true },
            { name: 'date', label: 'pay.date', type: 'date', required: true },
            { name: 'startTime', label: 'fest.time', type: 'time' },
            { name: 'venue', label: 'fest.venue' },
            { name: 'inCharge', label: 'fest.inCharge' },
            { name: 'notes', label: 'fest.notes', wide: true },
          ]}
        />
      )}
    </>
  );
}

function Screen({ temple, can }) {
  const { t } = usePreferences();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <PageHeader title={t('nav.festivals')}>
        {can('festival:manage') && <Button onClick={() => setAdding(true)}>{t('fest.add')}</Button>}
      </PageHeader>
      <Tabs tabs={[['nav.festivals', () => <List temple={temple} />], ['fest.calendar', () => <Calendar temple={temple} can={can} />]]} />
      {adding && (
        <FormDialog title="fest.add" onClose={() => setAdding(false)} schema={festivalSchema} values={{ startDate: todayIST(), endDate: todayIST() }}
          onSubmit={async (values) => {
            const { data } = await api.post(`/temples/${temple.id}/festivals`, values);
            setAdding(false);
            navigate(`/festivals/${data.data.id}`);
          }}
          fields={festivalFields}
        />
      )}
    </>
  );
}

export default function Festivals() {
  return <RequireTemple permission="festival:read">{(temple, can) => <Screen temple={temple} can={can} />}</RequireTemple>;
}
