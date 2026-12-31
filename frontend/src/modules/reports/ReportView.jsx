import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, X } from 'lucide-react';
import MemberPicker from '@/components/MemberPicker';
import { Loaded, PageHeader } from '@/components/Page';
import { Alert, Button, Card, Field } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { download, errorKey } from '@/services/api';
import { todayIST } from '@/utils/date';
import { formatDate, formatINR } from '@/utils/format';
import { groupOf, isRecord } from './config';
import ReportCharts from './ReportCharts';

function Result({ base, reportKey, params }) {
  const { t, lang } = usePreferences();
  const state = useFetch(`${base}/reports/${reportKey}`, params);
  const [picked, setPicked] = useState(null);
  const show = (column, value) => {
    if (value === undefined || value === null || value === '') return '';
    if (column.money) return formatINR(value);
    return column.key === 'date' || column.isDate ? formatDate(value) : value;
  };
  return (
    <Loaded state={state}>
      {({ columns, rows, totals, subtitle }) => {
        // A choice made in a chart may not exist after the filters change.
        const matches = picked ? rows.filter((r) => groupOf(picked.spec, r) === picked.name && (!picked.spec.where || picked.spec.where(r))) : [];
        const shown = matches.length ? matches : rows;
        const headline = columns.filter((c) => c.money && c.key !== 'balance' && totals[c.key] !== undefined);
        return (
          <>
            {subtitle && <p className="font-semibold">{subtitle}</p>}
            {rows.length === 0 ? (
              <Card><p className="text-sm text-muted">{t('common.noRecords')}</p></Card>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <Card><p className="text-sm text-muted">{t('rep.count')}</p><p className="text-xl font-semibold tabular-nums">{rows.filter(isRecord).length}</p></Card>
                  {headline.map((c) => (
                    <Card key={c.key}><p className="text-sm text-muted">{lang === 'ta' ? c.labelTa : c.label}</p><p className="text-xl font-semibold tabular-nums">{formatINR(totals[c.key])}</p></Card>
                  ))}
                </div>
                <ReportCharts reportKey={reportKey} columns={columns} rows={rows} onPick={setPicked} />
                {matches.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span>{t('rep.showing')}: <strong>{picked.label}</strong> ({matches.length})</span>
                    <Button variant="outline" onClick={() => setPicked(null)}><X size={14} aria-hidden />{t('rep.clear')}</Button>
                  </div>
                )}
                <Card className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-muted">
                      <tr>{columns.map((c) => <th key={c.key} className={`py-2 pr-4 font-medium ${c.money ? 'text-right' : ''}`}>{lang === 'ta' ? c.labelTa : c.label}</th>)}</tr>
                    </thead>
                    <tbody>
                      {shown.map((row, i) => (
                        <tr key={i} className="border-t border-line align-top">
                          {columns.map((c) => <td key={c.key} className={`py-2 pr-4 ${c.money ? 'text-right' : ''}`}>{show(c, row[c.key])}</td>)}
                        </tr>
                      ))}
                      {/* Totals belong to the whole report, so they are left off a narrowed table. */}
                      {!matches.length && Object.keys(totals).length > 0 && (
                        <tr className="border-t-2 border-line font-semibold">
                          {columns.map((c, i) => <td key={c.key} className={`py-2 pr-4 ${c.money ? 'text-right' : ''}`}>{i === 0 && totals[c.key] === undefined ? t('rep.total') : show(c, totals[c.key])}</td>)}
                        </tr>
                      )}
                    </tbody>
                  </table>
                </Card>
              </>
            )}
          </>
        );
      }}
    </Loaded>
  );
}

/** Ready-made date ranges; the two date boxes stay editable. */
function periods(fyStartMonth) {
  const today = todayIST();
  const [year, month] = today.split('-').map(Number);
  const iso = (y, m, d) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10);
  const start = month >= fyStartMonth ? year : year - 1;
  return {
    thisMonth: { from: iso(year, month, 1), to: today },
    lastMonth: { from: iso(year, month - 1, 1), to: iso(year, month, 0) },
    thisYear: { from: iso(start, fyStartMonth, 1), to: today },
    lastYear: { from: iso(start - 1, fyStartMonth, 1), to: iso(start, fyStartMonth, 0) },
  };
}

const needs = { accountId: 'acc.account', bankAccountId: 'rec.account', memberId: 'member.name', festivalId: 'fest.festival' };

export default function ReportView({ temple, report }) {
  const { t, lang } = usePreferences();
  const base = `/temples/${temple.id}`;
  const [values, setValues] = useState({});
  const wants = (p) => report.params.includes(p);
  const accounts = useFetch(wants('accountId') ? `${base}/accounts` : null);
  const banks = useFetch(wants('bankAccountId') ? `${base}/bank-accounts` : null);
  const festivals = useFetch(wants('festivalId') ? `${base}/festivals` : null);
  const [member, setMember] = useState(null);
  const set = (name) => (e) => setValues({ ...values, [name]: e.target.value });
  const ranges = periods(temple.fyStartMonth ?? 4);
  const period = Object.keys(ranges).find((p) => ranges[p].from === values.from && ranges[p].to === values.to) ?? '';
  const choices = {
    accountId: (accounts.data ?? []).map((a) => [a.id, (lang === 'ta' && a.nameTa) || a.name]),
    bankAccountId: (banks.data ?? []).filter((b) => !b.isChit).map((b) => [b.id, `${b.bankName} ${b.accountNumber}`]),
    festivalId: (festivals.data ?? []).map((f) => [f.id, f.name]),
  };
  const params = Object.fromEntries(report.params.map((p) => [p, values[p] || undefined]));
  const [failed, setFailed] = useState(null);
  const save = (format) =>
    download(`${base}/reports/${report.key}`, `${report.key}.${format}`, { ...params, format }).then(() => setFailed(null)).catch((e) => setFailed(errorKey(e)));
  const missing = Object.keys(needs).filter((p) => wants(p) && !values[p]);

  return (
    <>
      <PageHeader title={lang === 'ta' ? report.titleTa : report.title}>
        <Link to="/reports" className="inline-flex h-10 items-center justify-center gap-1.5 px-2 text-sm font-medium underline"><ArrowLeft size={15} aria-hidden />{t('rep.all')}</Link>
      </PageHeader>
      {report.params.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {wants('memberId') && (
            <div>
              <MemberPicker templeId={temple.id} label="member.choose" onPick={(m) => { setMember(m); setValues({ ...values, memberId: m.id }); }} />
              {member && <p className="text-sm">{member.name} ({member.memberCode})</p>}
            </div>
          )}
          {Object.entries(needs).map(([p, label]) => p !== 'memberId' && wants(p) && (
            <Field key={p} label={t(label)} value={values[p] ?? ''} onChange={set(p)} options={[['', t('common.select')], ...choices[p]]} />
          ))}
          {wants('from') && (
            <Field label={t('rep.period')} value={period} onChange={(e) => setValues({ ...values, ...(ranges[e.target.value] ?? { from: '', to: '' }) })}
              options={[['', t('common.select')], ...Object.keys(ranges).map((p) => [p, t(`rep.${p}`)])]} />
          )}
          {wants('from') && <Field label={t('rep.from')} type="date" value={values.from ?? ''} onChange={set('from')} />}
          {wants('to') && <Field label={t('rep.to')} type="date" value={values.to ?? ''} onChange={set('to')} />}
        </div>
      )}
      {!missing.length && (
        <div className="flex flex-wrap gap-2">
          {['pdf', 'xlsx', 'csv'].map((f) => <Button key={f} variant="outline" onClick={() => save(f)}>{t(`rep.${f}`)}</Button>)}
        </div>
      )}
      {failed && <Alert>{t(failed)}</Alert>}
      {missing.length ? <Alert tone="success">{t('rep.choose')}</Alert> : <Result base={base} reportKey={report.key} params={params} />}
    </>
  );
}
