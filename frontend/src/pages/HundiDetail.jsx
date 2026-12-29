import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import FormDialog from '@/components/FormDialog';
import { Loaded, PageHeader } from '@/components/Page';
import RequireTemple from '@/components/RequireTemple';
import { Alert, Button, Card, Field } from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/dialog';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import CountSheet from '@/modules/hundi/CountSheet';
import { api, download, errorKey } from '@/services/api';
import { todayIST } from '@/utils/date';
import { formatDate, formatDateTime, formatINR } from '@/utils/format';
import { depositSchema, reasonSchema, valuableSchema } from '@/validations/collections';

function Detail({ temple, can }) {
  const { t } = usePreferences();
  const { id } = useParams();
  const base = `/temples/${temple.id}`;
  const url = `${base}/hundi/collections/${id}`;
  const state = useFetch(url);
  const options = useFetch(can('collection:create') || can('hundi:deposit') ? `${base}/bank-accounts` : null);
  const [dialog, setDialog] = useState(null);
  const [error, setError] = useState(null);

  const done = () => { setDialog(null); setError(null); state.reload(); };
  const step = async (name, body) => {
    await api.post(`${url}/${name}`, body);
    done();
  };
  const upload = async (file, query) => {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      await api.post(`${url}/attachments?${query}`, form);
      done();
    } catch (e) {
      setError(errorKey(e));
    }
  };
  const openFile = (a) => download(`${base}/attachments/${a.id}`, a.originalName).catch((e) => setError(errorKey(e)));
  const FilePick = ({ label, query }) => (
    <Field label={t(label)} type="file" accept="image/jpeg,image/png,application/pdf" onChange={(e) => upload(e.target.files[0], query)} />
  );

  return (
    <Loaded state={state}>
      {(c) => {
        const open = ['DRAFT', 'COUNTED'].includes(c.status);
        // [button label, permission, status test, what it opens]
        const actions = [
          ['hundi.verify', 'hundi:verify', c.status === 'COUNTED', { confirm: 'verify' }],
          ['hundi.post', 'hundi:post', c.status === 'VERIFIED', { confirm: 'post' }],
          ['hundi.reject', 'hundi:verify', ['COUNTED', 'VERIFIED'].includes(c.status), { reason: 'reject' }],
          ['hundi.cancel', 'hundi:verify', c.status === 'DRAFT', { reason: 'cancel' }],
          ['hundi.deposit', 'hundi:deposit', c.status === 'POSTED' && !c.awaitingApproval && c.cashTotal !== '0', { deposit: true }],
          ['hundi.approve', 'hundi:approve', c.awaitingApproval, { confirm: 'approve-difference' }],
          ['hundi.rejectDeposit', 'hundi:approve', c.awaitingApproval, { reason: 'reject-difference' }],
          ['hundi.reverse', 'hundi:approve', ['POSTED', 'DEPOSITED'].includes(c.status), { reason: 'reverse' }],
        ].filter(([, permission, allowed]) => allowed && can(permission));
        const actionLabel = actions.find(([, , , d]) => d.confirm === dialog?.confirm && d.reason === dialog?.reason)?.[0];

        return (
          <>
            <PageHeader title={`${c.refNo} · ${t(`hstatus.${c.status}`)}`}>
              <Link to="/hundi" className="inline-flex h-10 items-center px-2 text-sm underline">{t('nav.hundi')}</Link>
              <Button variant="outline" onClick={() => download(`${url}/statement`, `${c.refNo}.pdf`).catch((e) => setError(errorKey(e)))}>{t('hundi.statement')}</Button>
              {actions.map(([label, , , opens]) => <Button key={label} onClick={() => setDialog(opens)}>{t(label)}</Button>)}
            </PageHeader>
            {error && <Alert>{t(error)}</Alert>}
            {c.awaitingApproval && <Alert>{t('hundi.awaiting')}</Alert>}

            <Card>
              <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ['hundi.box', `${c.box.code} - ${c.box.location}`],
                  ['hundi.openedAt', formatDateTime(c.openedAt)],
                  ['hundi.sealFound', c.sealMismatch ? `${c.sealFound} ⚠ ${c.mismatchNote}` : c.sealFound],
                  ['hundi.newSeal', c.newSealNumber],
                  ['hundi.keyHolders', c.keyHolders],
                  ['hundi.witnesses', c.witnesses.map((w) => w.name).join(', ')],
                  ['hundi.cash', formatINR(c.cashTotal)],
                  ['hundi.countedBy', c.names[c.countedBy]],
                  ['hundi.verifiedBy', c.names[c.verifiedBy]],
                  ...(c.depositedAmount
                    ? [['hundi.deposited', `${formatINR(c.depositedAmount)} · ${c.slipNumber} · ${formatDate(c.depositDate)}`],
                       ['hundi.difference', c.difference === '0' ? formatINR('0') : `${formatINR(c.difference)} · ${c.differenceReason}`]]
                    : []),
                ].map(([label, value]) => <div key={label}><dt className="text-muted">{t(label)}</dt><dd>{value || '—'}</dd></div>)}
              </dl>
            </Card>

            {c.status === 'DRAFT' && can('hundi:count') && <CountSheet key={c.attempt} url={url} collection={c} onSaved={done} />}
            {c.lines.length > 0 && (
              <Card>
                <h2 className="mb-2 font-semibold">{t('hundi.sheet')}</h2>
                <ul className="divide-y divide-line text-sm">
                  {[...c.lines].sort((a, b) => b.denomination - a.denomination).map((l) => (
                    <li key={l.id} className="flex justify-between py-1">
                      <span>{t(l.kind === 'NOTE' ? 'hundi.note' : 'hundi.coin')} ₹{l.denomination} × {l.quantity}</span>
                      <span>{formatINR(l.amount)}</span>
                    </li>
                  ))}
                </ul>
                {c.exceptions.length > 0 && (
                  <>
                    <h3 className="mt-3 font-medium">{t('hundi.exceptions')}</h3>
                    {c.exceptions.map((x) => <p key={x.id} className="text-sm">{t(`hex.${x.kind}`)}: {x.description}</p>)}
                  </>
                )}
              </Card>
            )}

            <Card className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">{t('hundi.valuables')}</h2>
                {open && can('hundi:count') && <Button variant="outline" onClick={() => setDialog({ valuable: true })}>{t('hundi.addValuable')}</Button>}
              </div>
              {c.valuables.map((v) => (
                <div key={v.id} className="flex flex-wrap items-end gap-2 border-t border-line pt-2 text-sm">
                  <span className="mr-auto">{t(`metal.${v.kind}`)}: {v.description}{v.weightGrams && ` · ${v.weightGrams} g`} · {v.custody}</span>
                  {c.attachments.filter((a) => a.recordId === v.id).map((a) => <Button key={a.id} variant="ghost" onClick={() => openFile(a)}>{a.originalName}</Button>)}
                  {can('hundi:count') && <FilePick label="hundi.photo" query={`entity=VALUABLE&valuableId=${v.id}`} />}
                  {c.status === 'DRAFT' && can('hundi:count') && (
                    <Button variant="ghost" onClick={() => api.delete(`${url}/valuables/${v.id}`).then(done).catch((e) => setError(errorKey(e)))}>{t('common.remove')}</Button>
                  )}
                </div>
              ))}
            </Card>

            <Card className="space-y-3">
              <h2 className="font-semibold">{t('hundi.photos')}</h2>
              <div className="flex flex-wrap gap-2">
                {c.attachments.filter((a) => a.recordId === c.id).map((a) => <Button key={a.id} variant="outline" onClick={() => openFile(a)}>{a.originalName}</Button>)}
              </div>
              {can('hundi:count') && <FilePick label="hundi.addPhoto" query="entity=OPENING" />}
              {c.status === 'POSTED' && can('hundi:deposit') && <FilePick label="hundi.slip" query="entity=DEPOSIT_SLIP" />}
            </Card>

            {c.attempts.length > 0 && (
              <Card>
                <h2 className="mb-2 font-semibold">{t('hundi.previous')}</h2>
                {c.attempts.map((a) => (
                  <p key={a.id} className="text-sm">
                    {t('hundi.attempt')} {a.attempt}: {formatINR(a.total)} · {c.names[a.countedBy]} → {c.names[a.rejectedBy]} · {a.reason}
                  </p>
                ))}
              </Card>
            )}

            {dialog?.confirm && (
              <ConfirmDialog title={t(actionLabel)} message={t('hundi.confirm')} error={dialog.error} onClose={() => setDialog(null)}
                onConfirm={() => step(dialog.confirm).catch((e) => setDialog({ ...dialog, error: t(errorKey(e)) }))} />
            )}
            {dialog?.reason && (
              <FormDialog title={actionLabel} onClose={() => setDialog(null)} fields={[{ name: 'reason', label: 'col.reason', wide: true }]}
                schema={reasonSchema} onSubmit={(values) => step(dialog.reason, values)} submitLabel="common.confirm" />
            )}
            {dialog?.deposit && (
              <FormDialog title="hundi.deposit" onClose={() => setDialog(null)} schema={depositSchema} values={{ date: todayIST(), amount: c.cashTotal }}
                onSubmit={(values) => step('deposit', values)}
                fields={[
                  { name: 'bankAccountId', label: 'pay.bank', options: (options.data ?? []).filter((b) => b.isActive && !b.isChit).map((b) => [b.id, `${b.bankName} ${b.accountNumber.slice(-4)}`]), wide: true },
                  { name: 'amount', label: 'pay.amount' },
                  { name: 'date', label: 'pay.date', type: 'date' },
                  { name: 'slipNumber', label: 'hundi.slipNumber' },
                  { name: 'differenceReason', label: 'hundi.differenceReason', wide: true },
                ]}
              />
            )}
            {dialog?.valuable && (
              <FormDialog title="hundi.addValuable" onClose={() => setDialog(null)} schema={valuableSchema}
                onSubmit={async (values) => { await api.post(`${url}/valuables`, values); done(); }}
                fields={[
                  { name: 'kind', label: 'pay.kind', options: ['GOLD', 'SILVER', 'OTHER'].map((k) => [k, t(`metal.${k}`)]) },
                  { name: 'weightGrams', label: 'hundi.weight' },
                  { name: 'description', label: 'hundi.description', wide: true },
                  { name: 'custody', label: 'hundi.custody', wide: true },
                ]}
              />
            )}
          </>
        );
      }}
    </Loaded>
  );
}

export default function HundiDetail() {
  return <RequireTemple permission="hundi:read">{(temple, can) => <Detail temple={temple} can={can} />}</RequireTemple>;
}
