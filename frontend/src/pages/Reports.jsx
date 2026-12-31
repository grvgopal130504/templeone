import { useState } from 'react';
import MemberPicker from '@/components/MemberPicker';
import { Loaded, PageHeader } from '@/components/Page';
import RequireTemple from '@/components/RequireTemple';
import { Alert, Button, Card, Field } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { download, errorKey } from '@/services/api';
import { useFetch } from '@/hooks/useFetch';
import { formatDate, formatINR } from '@/utils/format';

function Result({ base, reportKey, params }) {
  const { t, lang } = usePreferences();
  const state = useFetch(`${base}/reports/${reportKey}`, params);
  const show = (column, value) => {
    if (value === undefined || value === null || value === '') return '';
    if (column.money) return formatINR(value);
    return column.key === 'date' ? formatDate(value) : value;
  };
  return (
    <Loaded state={state}>
      {({ columns, rows, totals }) => (
        <Card className="overflow-x-auto">
          {rows.length === 0 ? (
            <p className="text-sm text-muted">{t('common.noRecords')}</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-muted">
                <tr>{columns.map((c) => <th key={c.key} className={`py-2 pr-4 font-medium ${c.money ? 'text-right' : ''}`}>{lang === 'ta' ? c.labelTa : c.label}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={i} className="border-t border-line align-top">
                    {columns.map((c) => <td key={c.key} className={`py-2 pr-4 ${c.money ? 'text-right' : ''}`}>{show(c, row[c.key])}</td>)}
                  </tr>
                ))}
                {Object.keys(totals).length > 0 && (
                  <tr className="border-t-2 border-line font-semibold">
                    {columns.map((c, i) => <td key={c.key} className={`py-2 pr-4 ${c.money ? 'text-right' : ''}`}>{i === 0 && totals[c.key] === undefined ? t('rep.total') : show(c, totals[c.key])}</td>)}
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </Card>
      )}
    </Loaded>
  );
}

const needs = { accountId: 'acc.account', bankAccountId: 'pay.bank', memberId: 'member.name', festivalId: 'fest.festival' };

function Screen({ temple }) {
  const { t, lang } = usePreferences();
  const base = `/temples/${temple.id}`;
  const list = useFetch(`${base}/reports`);
  const [key, setKey] = useState('');
  const [values, setValues] = useState({});
  const report = list.data?.find((r) => r.key === key);
  const wants = (p) => report?.params.includes(p);
  const accounts = useFetch(wants('accountId') ? `${base}/accounts` : null);
  const banks = useFetch(wants('bankAccountId') ? `${base}/bank-accounts` : null);
  const festivals = useFetch(wants('festivalId') ? `${base}/festivals` : null);
  const [member, setMember] = useState(null);
  const set = (name) => (e) => setValues({ ...values, [name]: e.target.value });
  const choices = {
    accountId: (accounts.data ?? []).map((a) => [a.id, (lang === 'ta' && a.nameTa) || a.name]),
    bankAccountId: (banks.data ?? []).filter((b) => !b.isChit).map((b) => [b.id, `${b.bankName} ${b.accountNumber}`]),
    festivalId: (festivals.data ?? []).map((f) => [f.id, f.name]),
  };
  const params = Object.fromEntries((report?.params ?? []).map((p) => [p, values[p] || undefined]));
  const [failed, setFailed] = useState(null);
  const save = (format) =>
    download(`${base}/reports/${key}`, `${key}.${format}`, { ...params, format }).then(() => setFailed(null)).catch((e) => setFailed(errorKey(e)));
  const missing = Object.keys(needs).filter((p) => wants(p) && !values[p]);

  return (
    <>
      <PageHeader title={t('nav.reports')} />
      <Loaded state={list}>
        {(reports) => (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t('rep.report')} value={key} onChange={(e) => setKey(e.target.value)}
              options={[['', t('common.select')], ...reports.map((r) => [r.key, lang === 'ta' ? r.titleTa : r.title])]} />
            {wants('memberId') && (
              <div>
                <MemberPicker templeId={temple.id} label="member.choose" onPick={(m) => { setMember(m); setValues({ ...values, memberId: m.id }); }} />
                {member && <p className="text-sm">{member.name} ({member.memberCode})</p>}
              </div>
            )}
            {Object.entries(needs).map(([p, label]) => p !== 'memberId' && wants(p) && (
              <Field key={p} label={t(label)} value={values[p] ?? ''} onChange={set(p)} options={[['', t('common.select')], ...choices[p]]} />
            ))}
            {wants('from') && <Field label={t('rep.from')} type="date" value={values.from ?? ''} onChange={set('from')} />}
            {wants('to') && <Field label={t('rep.to')} type="date" value={values.to ?? ''} onChange={set('to')} />}
          </div>
        )}
      </Loaded>
      {report && !missing.length && (
        <div className="flex flex-wrap gap-2">
          {['pdf', 'xlsx', 'csv'].map((f) => <Button key={f} variant="outline" onClick={() => save(f)}>{t(`rep.${f}`)}</Button>)}
        </div>
      )}
      {failed && <Alert>{t(failed)}</Alert>}
      {report && (missing.length ? <Alert tone="success">{t('rep.choose')}</Alert> : <Result key={key} base={base} reportKey={key} params={params} />)}
    </>
  );
}

export default function Reports() {
  return <RequireTemple permission="temple:read">{(temple) => <Screen temple={temple} />}</RequireTemple>;
}
