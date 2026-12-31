import { HandCoins, Pause, Pencil, Play } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import DataTable from '@/components/DataTable';
import MemberPicker from '@/components/MemberPicker';
import RecordForm from '@/components/RecordForm';
import { Loaded } from '@/components/Page';
import FormDialog from '@/components/FormDialog';
import { Alert, Button } from '@/components/ui';
import { Modal } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api, errorKey } from '@/services/api';
import { todayIST } from '@/utils/date';
import { formatDate, formatINR } from '@/utils/format';
import { planEditSchema, planSchema } from '@/validations/collections';
import PaymentDialog from './PaymentDialog';

function useFollowUpFields(templeId) {
  const { t } = usePreferences();
  const collectors = useFetch(`/temples/${templeId}/subscription-collectors`);
  const fields = [
    { name: 'collectorId', label: 'plan.collector', options: [['', t('common.none')], ...(collectors.data ?? []).map((u) => [u.id, u.fullName])] },
    { name: 'collectionDay', label: 'plan.day', type: 'number' },
    { name: 'remarks', label: 'pay.remarks', wide: true },
  ];
  return { fields, loading: !collectors.data && !collectors.error };
}

function EditPlan({ templeId, plan, onClose, onSaved }) {
  const { t } = usePreferences();
  const followUp = useFollowUpFields(templeId);
  // The form reads its values once, so the collector list must be there first.
  if (followUp.loading) return <Modal title={t('plan.edit')} onClose={onClose}><p role="status">{t('common.loading')}</p></Modal>;
  return (
    <FormDialog title="plan.edit" onClose={onClose} schema={planEditSchema}
      values={{ name: plan.name, endDate: plan.endDate ?? '', collectorId: plan.collectorId ?? '', collectionDay: String(plan.collectionDay ?? ''), remarks: plan.remarks ?? '' }}
      fields={[{ name: 'name', label: 'plan.name', wide: true, required: true }, { name: 'endDate', label: 'plan.end', type: 'date' }, ...followUp.fields]}
      onSubmit={async (values) => { await api.patch(`/temples/${templeId}/subscriptions/${plan.id}`, values); onSaved(); }} />
  );
}

function PlanDialog({ temple, onClose, onSaved }) {
  const { t } = usePreferences();
  const [payer, setPayer] = useState(null);
  const followUp = useFollowUpFields(temple.id);
  const save = async (values) => {
    await api.post(`/temples/${temple.id}/subscriptions`, { ...values, [payer.familyCode ? 'familyId' : 'memberId']: payer.id });
    onSaved();
  };
  return (
    <Modal title={t('plan.add')} onClose={onClose}>
      {!payer ? (
        <>
          <MemberPicker templeId={temple.id} label="member.choose" onPick={setPayer} />
          <MemberPicker templeId={temple.id} label="plan.forFamily" path="families" onPick={setPayer} />
        </>
      ) : (
        <RecordForm
          fields={[
            { name: 'name', label: 'plan.name', wide: true, required: true },
            { name: 'kind', label: 'pay.kind', required: true, options: ['MONTHLY', 'YEARLY', 'FESTIVAL'].map((k) => [k, t(`kind.${k}`)]) },
            { name: 'amount', label: 'pay.amount', required: true },
            { name: 'startDate', label: 'plan.start', type: 'date', required: true },
            { name: 'endDate', label: 'plan.end', type: 'date' },
            ...followUp.fields,
          ]}
          schema={planSchema} values={{ startDate: todayIST() }} onSubmit={save} onCancel={onClose}
        >
          <p className="text-sm">{payer.name} ({payer.memberCode ?? payer.familyCode})</p>
        </RecordForm>
      )}
    </Modal>
  );
}

export default function Dues({ temple, can }) {
  const { t } = usePreferences();
  const base = `/temples/${temple.id}/subscriptions`;
  const [pendingOnly, setPendingOnly] = useState(false);
  const list = useFetch(base, { pendingOnly });
  const [adding, setAdding] = useState(false);
  const [collecting, setCollecting] = useState(null);
  const [editing, setEditing] = useState(null);
  const [failed, setFailed] = useState(null);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={pendingOnly} onChange={(e) => setPendingOnly(e.target.checked)} /> {t('plan.pendingOnly')}
        </label>
        {can('subscription:manage') && <Button onClick={() => setAdding(true)}>{t('plan.add')}</Button>}
      </div>
      {failed && <Alert>{t(failed)}</Alert>}
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ['plan.payer', (r) => <>{r.payerName}<span className="block text-muted">{[r.payerCode, r.payerPhone].filter(Boolean).join(' · ')}</span></>],
            ['plan.name', (r) => <>{r.name}<span className="block text-muted">{t(`kind.${r.kind}`)} · {formatINR(r.amount)}</span>{r.remarks && <span className="block text-muted">{r.remarks}</span>}</>],
            ['plan.collector', (r) => <>{r.collectorName || '—'}{r.collectionDay && <span className="block text-muted">{t('plan.day')}: {r.collectionDay}</span>}</>],
            ['plan.start', (r) => <>{formatDate(r.startDate)}{r.endDate && <span className="block text-muted">– {formatDate(r.endDate)}</span>}</>],
            ['plan.paid', (r) => formatINR(r.paid)],
            ['plan.due', (r) => <strong>{formatINR(r.due)}</strong>],
            ['common.actions', (r) => (
              <div className="flex gap-1">
                {can('collection:create') && <RowAction icon={HandCoins} label={t('plan.collect')} onClick={() => setCollecting(r)} />}
                {can('subscription:manage') && <RowAction icon={Pencil} label={t('common.edit')} onClick={() => setEditing(r)} />}
                {can('subscription:manage') && (
                  <RowAction icon={r.isActive ? Pause : Play} label={t(r.isActive ? 'plan.stop' : 'plan.resume')} onClick={() => { setFailed(null); api.patch(`${base}/${r.id}`, { isActive: !r.isActive }).then(list.reload).catch((e) => setFailed(errorKey(e))); }} />
                )}
              </div>
            )],
          ]} />
        )}
      </Loaded>
      {editing && <EditPlan templeId={temple.id} plan={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); list.reload(); }} />}
      {adding && <PlanDialog temple={temple} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); list.reload(); }} />}
      {collecting && <PaymentDialog templeId={temple.id} kind="sandha" plan={collecting} onClose={() => setCollecting(null)} onIssued={list.reload} />}
    </>
  );
}
