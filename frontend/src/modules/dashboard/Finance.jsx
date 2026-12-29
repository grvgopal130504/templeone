import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Loaded } from '@/components/Page';
import { Card } from '@/components/ui';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { formatINR } from '@/utils/format';

const FIGURES = ['income', 'expense', 'surplus', 'cash', 'bank', 'sandhaDue', 'donations', 'festivalCollections', 'chitOutstanding'];
const short = (v) => (v >= 1e7 ? `${v / 1e7}Cr` : v >= 1e5 ? `${v / 1e5}L` : v >= 1e3 ? `${v / 1e3}K` : String(v));

function Chart({ title, height = 260, children, table }) {
  const { t } = usePreferences();
  return (
    <Card>
      <h2 className="mb-2 font-semibold">{title}</h2>
      <div style={{ height }}><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-muted">{t('dash.table')}</summary>
        {table}
      </details>
    </Card>
  );
}

const Table = ({ head, rows }) => (
  <table className="w-full text-left">
    <thead className="text-muted"><tr>{head.map((h) => <th key={h} className="py-1 pr-4 font-medium">{h}</th>)}</tr></thead>
    <tbody>{rows.map((r) => <tr key={r[0]} className="border-t border-line">{r.map((c, i) => <td key={i} className="py-1 pr-4">{c}</td>)}</tr>)}</tbody>
  </table>
);

export default function Finance({ temple }) {
  const { t, lang, theme } = usePreferences();
  const state = useFetch(`/temples/${temple.id}/dashboard`);
  // Validated against the light and dark card surfaces.
  const [first, second] = theme === 'dark' ? ['#338ced', '#e76624'] : ['#257de0', '#f47230'];
  const axis = { stroke: 'var(--muted)', fontSize: 12, tickLine: false };
  const tip = { formatter: (v) => formatINR(v), contentStyle: { background: 'var(--card)', border: '1px solid var(--line)' }, labelStyle: { color: 'var(--fg)' } };
  const month = (m) => new Date(`${m}-01`).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { month: 'short', year: '2-digit' });

  return (
    <Loaded state={state}>
      {({ year, figures, months, categories }) => {
        const series = months.map((m) => ({ label: month(m.month), income: Number(m.income), expense: Number(m.expense), collections: Number(m.collections) }));
        const spend = categories.map((c) => ({ name: c.name, amount: Number(c.amount) }));
        return (
          <section className="space-y-4">
            <h2 className="font-semibold">{temple.name} · {year}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {FIGURES.map((key) => (
                <Card key={key} data-testid={`figure-${key}`}>
                  <p className="text-sm text-muted">{t(`fig.${key}`)}</p>
                  <p className="text-2xl font-semibold">{formatINR(figures[key])}</p>
                </Card>
              ))}
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <Chart title={t('dash.monthly')} table={<Table head={[t('fest.month'), t('fest.income'), t('fest.expense')]} rows={series.map((m) => [m.label, formatINR(m.income), formatINR(m.expense)])} />}>
                <BarChart data={series} barGap={2}>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="label" {...axis} />
                  <YAxis tickFormatter={short} {...axis} axisLine={false} />
                  <Tooltip {...tip} cursor={{ fill: 'var(--line)', opacity: 0.4 }} />
                  <Legend formatter={(v) => <span className="text-fg">{v}</span>} />
                  <Bar dataKey="income" name={t('fest.income')} fill={first} radius={[4, 4, 0, 0]} maxBarSize={24} />
                  <Bar dataKey="expense" name={t('fest.expense')} fill={second} radius={[4, 4, 0, 0]} maxBarSize={24} />
                </BarChart>
              </Chart>
              <Chart title={t('dash.trend')} table={<Table head={[t('fest.month'), t('dash.collected')]} rows={series.map((m) => [m.label, formatINR(m.collections)])} />}>
                <LineChart data={series}>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="label" {...axis} padding={{ left: 16, right: 16 }} />
                  <YAxis tickFormatter={short} {...axis} axisLine={false} />
                  <Tooltip {...tip} />
                  <Line dataKey="collections" name={t('dash.collected')} stroke={first} strokeWidth={2} dot={{ r: 4, fill: first }} />
                </LineChart>
              </Chart>
              {spend.length > 0 && (
                <Chart title={t('dash.categories')} height={Math.max(160, spend.length * 36)} table={<Table head={[t('exp.category'), t('pay.amount')]} rows={spend.map((c) => [c.name, formatINR(c.amount)])} />}>
                  <BarChart data={spend} layout="vertical">
                    <XAxis type="number" tickFormatter={short} {...axis} />
                    <YAxis type="category" dataKey="name" width={130} {...axis} />
                    <Tooltip {...tip} cursor={{ fill: 'var(--line)', opacity: 0.4 }} />
                    <Bar dataKey="amount" name={t('pay.amount')} fill={first} radius={[0, 4, 4, 0]} maxBarSize={24} />
                  </BarChart>
                </Chart>
              )}
            </div>
          </section>
        );
      }}
    </Loaded>
  );
}
