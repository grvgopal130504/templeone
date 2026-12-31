import { Download, Printer } from 'lucide-react';
import RowAction from '@/components/RowAction';
import { useState } from 'react';
import MemberPicker from '@/components/MemberPicker';
import RecordForm from '@/components/RecordForm';
import { Alert, Button } from '@/components/ui';
import { Modal } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { api, download, printPdf } from '@/services/api';
import { donationSchema, sandhaSchema } from '@/validations/collections';
import { formatINR } from '@/utils/format';
import { todayIST } from '@/utils/date';

export function ReceiptButtons({ templeId, receipt, icons }) {
  const { t } = usePreferences();
  const url = `/temples/${templeId}/receipts/${receipt.id}/pdf`;
  const [failed, setFailed] = useState(false);
  const run = (work) => { setFailed(false); work().catch(() => setFailed(true)); };
  return (
    <>
      {[['col.download', Download, () => download(url, `${receipt.receiptNo.replaceAll('/', '-')}.pdf`)], ['col.print', Printer, () => printPdf(url)]].map(([key, icon, work]) => (icons
        ? <RowAction key={key} icon={icon} label={t(key)} onClick={() => run(work)} />
        : <Button key={key} variant="outline" onClick={() => run(work)}>{t(key)}</Button>))}
      {failed && <Alert>{t('error.generic')}</Alert>}
    </>
  );
}

/** `kind` is "sandha" or "donation"; `plan` preselects a Sandha plan from the dues list. */
export default function PaymentDialog({ templeId, kind, plan, onClose, onIssued }) {
  const { t, lang } = usePreferences();
  const base = `/temples/${templeId}`;
  const options = useFetch(`${base}/collection-options`);
  const [member, setMember] = useState(null);
  const [issued, setIssued] = useState(null);
  // One key per form, so a retry after a lost reply cannot charge twice.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const sandha = kind === 'sandha';
  const title = t(sandha ? 'pay.sandha' : 'pay.donation');

  if (issued) {
    return (
      <Modal title={title} onClose={onClose}>
        <Alert tone="success">{t('pay.done')} <strong>{issued.receiptNo}</strong> · {formatINR(issued.amount)}</Alert>
        <div className="flex flex-wrap justify-end gap-2">
          <ReceiptButtons templeId={templeId} receipt={issued} />
          <Button onClick={onClose}>{t('common.close')}</Button>
        </div>
      </Modal>
    );
  }
  if (!options.data) return <Modal title={title} onClose={onClose}><p role="status">{t(options.error ?? 'common.loading')}</p></Modal>;

  const { banks, funds, festivals } = options.data;
  const sponsorsOf = (id) => festivals.find((f) => f.id === id)?.sponsors ?? [];
  const allSponsors = festivals.flatMap((f) => f.sponsors.map((s) => [s.id, `${s.name} (${f.name})`]));
  const paidByBank = (v) => v.method !== 'CASH';
  const fields = [
    ...(sandha
      ? plan
        ? []
        : [
            { name: 'kind', label: 'pay.kind', options: ['VOLUNTARY', 'FESTIVAL', 'MONTHLY', 'YEARLY'].map((k) => [k, t(`kind.${k}`)]) },
            ...(member ? [] : [{ name: 'payerName', label: 'pay.payer', required: true }, { name: 'payerPhone', label: 'field.phone', type: 'tel' }]),
          ]
      : [
          { name: 'fundId', label: 'pay.fund', required: true, options: funds.map((f) => [f.id, lang === 'ta' && f.nameTa ? f.nameTa : f.name]) },
          { name: 'anonymous', label: 'pay.anonymous', type: 'checkbox' },
          ...(member ? [] : [{ name: 'donorName', label: 'pay.donor', required: true, showIf: (v) => !v.anonymous }]),
          { name: 'donorPhone', label: 'field.phone', showIf: (v) => !v.anonymous },
          { name: 'donorEmail', label: 'field.email', type: 'email', showIf: (v) => !v.anonymous },
          { name: 'donorAddress', label: 'field.address', showIf: (v) => !v.anonymous },
          { name: 'donorPan', label: 'pay.pan', showIf: (v) => !v.anonymous },
        ]),
    ...(festivals.length ? [{ name: 'festivalId', label: 'fest.festival', options: [['', t('common.none')], ...festivals.map((f) => [f.id, f.name])] }] : []),
    ...(!sandha && allSponsors.length
      ? [{ name: 'sponsorId', label: 'fest.sponsor', options: [['', t('common.none')], ...allSponsors], showIf: (v) => sponsorsOf(v.festivalId).length > 0 }]
      : []),
    { name: 'amount', label: 'pay.amount', type: 'text', required: true },
    { name: 'date', label: 'pay.date', type: 'date', required: true },
    { name: 'method', label: 'pay.method', required: true, options: ['CASH', 'UPI', 'BANK_TRANSFER', 'ONLINE'].map((m) => [m, t(`method.${m}`)]) },
    { name: 'bankAccountId', label: 'pay.bank', options: [['', t('common.none')], ...banks.map((b) => [b.id, b.label])], showIf: paidByBank },
    { name: 'reference', label: 'pay.reference', showIf: paidByBank, required: true },
    { name: 'inNameOf', label: 'pay.inName', ...(!sandha && { showIf: (v) => !v.anonymous }) },
    { name: 'remarks', label: 'pay.remarks', wide: true },
  ];

  const submit = async (values) => {
    const body = { ...values, idempotencyKey, memberId: member?.id ?? '' };
    // The sponsor box is hidden for a festival without sponsors, so send nothing then.
    if (!sponsorsOf(values.festivalId).length) delete body.sponsorId;
    if (sandha && plan) Object.assign(body, { subscriptionId: plan.id, memberId: '' });
    if (values.anonymous) Object.assign(body, { memberId: '', donorName: '', donorPhone: '', donorAddress: '', donorEmail: '', donorPan: '', inNameOf: '' });
    const { data } = await api.post(`${base}/${sandha ? 'sandha' : 'donations'}`, body);
    setIssued(data.data);
    onIssued();
  };

  return (
    <Modal title={title} onClose={onClose}>
      {plan ? (
        <p className="text-sm">{plan.payerName} · {plan.name}</p>
      ) : member ? (
        <p className="flex items-center gap-2 text-sm">
          {member.name} ({member.memberCode})
          <Button variant="ghost" onClick={() => setMember(null)}>{t('common.remove')}</Button>
        </p>
      ) : (
        <MemberPicker templeId={templeId} label="pay.member" onPick={setMember} />
      )}
      <RecordForm
        // Remounting would lose typed values, so only the field list changes with the member.
        fields={fields}
        schema={sandha ? sandhaSchema : donationSchema}
        values={{ date: todayIST(), method: 'CASH', amount: plan && plan.due !== '0' ? plan.due : '', kind: 'VOLUNTARY' }}
        onSubmit={submit}
        onCancel={onClose}
      />
    </Modal>
  );
}
