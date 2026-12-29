import { useState } from 'react';
import DataTable from '@/components/DataTable';
import MemberPicker from '@/components/MemberPicker';
import RecordForm from '@/components/RecordForm';
import { Loaded } from '@/components/Page';
import { Button } from '@/components/ui';
import { Modal } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api } from '@/services/api';
import { todayIST } from '@/utils/date';
import { formatDate, formatINR } from '@/utils/format';
import { planSchema } from '@/validations/collections';
import PaymentDialog from './PaymentDialog';

function PlanDialog({ temple, onClose, onSaved }) {
  const { t } = usePreferences();
  const [payer, setPayer] = useState(null);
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
            { name: 'name', label: 'plan.name', wide: true },
            { name: 'kind', label: 'pay.kind', options: ['MONTHLY', 'YEARLY', 'FESTIVAL'].map((k) => [k, t(`kind.${k}`)]) },
            { name: 'amount', label: 'pay.amount' },
            { name: 'startDate', label: 'plan.start', type: 'date' },
            { name: 'endDate', label: 'plan.end', type: 'date' },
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

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={pendingOnly} onChange={(e) => setPendingOnly(e.target.checked)} /> {t('plan.pendingOnly')}
        </label>
        {can('subscription:manage') && <Button onClick={() => setAdding(true)}>{t('plan.add')}</Button>}
      </div>
      <Loaded state={list}>
        {(rows) => (
          <DataTable rows={rows} columns={[
            ['plan.payer', (r) => <>{r.payerName}<span className="block text-muted">{r.payerCode}</span></>],
            ['plan.name', (r) => <>{r.name}<span className="block text-muted">{t(`kind.${r.kind}`)} · {formatINR(r.amount)}</span></>],
            ['plan.start', (r) => <>{formatDate(r.startDate)}{r.endDate && <span className="block text-muted">– {formatDate(r.endDate)}</span>}</>],
            ['plan.paid', (r) => formatINR(r.paid)],
            ['plan.due', (r) => <strong>{formatINR(r.due)}</strong>],
            ['common.actions', (r) => (
              <div className="flex flex-wrap gap-2">
                {can('collection:create') && <Button variant="outline" onClick={() => setCollecting(r)}>{t('plan.collect')}</Button>}
                {can('subscription:manage') && (
                  <Button variant="ghost" onClick={() => api.patch(`${base}/${r.id}`, { isActive: !r.isActive }).then(list.reload)}>
                    {t(r.isActive ? 'plan.stop' : 'plan.resume')}
                  </Button>
                )}
              </div>
            )],
          ]} />
        )}
      </Loaded>
      {adding && <PlanDialog temple={temple} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); list.reload(); }} />}
      {collecting && <PaymentDialog templeId={temple.id} kind="sandha" plan={collecting} onClose={() => setCollecting(null)} onIssued={list.reload} />}
    </>
  );
}
