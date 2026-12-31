import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, Tooltip, XAxis, YAxis } from 'recharts';
import { ACCENTS } from '@/context/accents';
import { usePreferences } from '@/context/PreferencesContext';
import ChartCard from '@/modules/dashboard/ChartCard';
import { formatDate, formatINR } from '@/utils/format';
import { CHARTS, summarise } from './config';

const short = (v) => {
  const [size, unit] = Math.abs(v) >= 1e7 ? [1e7, 'Cr'] : Math.abs(v) >= 1e5 ? [1e5, 'L'] : Math.abs(v) >= 1e3 ? [1e3, 'K'] : [1, ''];
  return `${+(v / size).toFixed(1)}${unit}`;
};

/** Charts of one report. Choosing a bar, slice or legend entry narrows the table below. */
export default function ReportCharts({ reportKey, columns, rows, onPick }) {
  const { t, lang, theme, accent } = usePreferences();
  const base = ACCENTS.find((a) => a.id === accent)?.chart ?? (theme === 'dark' ? ['#338ced', '#e76624'] : ['#257de0', '#f47230']);
  const colors = [...base, '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#64748b', '#14b8a6'];
  const color = (i) => colors[i % colors.length];
  const axis = { stroke: 'var(--muted)', fontSize: 11, tickLine: false, axisLine: false };

  const column = (key) => columns.find((c) => c.key === key);
  const label = (key) => (key === 'count' ? t('rep.count') : (lang === 'ta' ? column(key)?.labelTa : column(key)?.label) ?? key);
  const nameOf = (spec, name) => {
    if (spec.split) return label(name);
    if (spec.month && /^\d{4}-\d{2}$/.test(name)) return new Date(`${name}-01`).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { month: 'short', year: '2-digit' });
    return /^\d{4}-\d{2}-\d{2}$/.test(name) ? formatDate(name) : name;
  };

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {(CHARTS[reportKey] ?? []).map((spec, index) => {
        const keys = spec.values.length ? spec.values : ['count'];
        const data = summarise(spec, rows, t('rep.others')).map((d) => ({ ...d, label: nameOf(spec, d.name) }));
        const money = keys[0] !== 'count';
        const show = (v) => (money ? formatINR(v) : v);
        const measure = keys.map(label).join(' / ');
        const by = spec.month ? t('rep.month') : label(spec.x);
        const title = spec.split ? measure : lang === 'ta' ? `${by} ${t('rep.by')} ${measure}` : `${measure} ${t('rep.by')} ${by.toLowerCase()}`;
        const pick = (d) => {
          if (!d || d.rest || spec.split) return;
          onPick({ spec, name: d.name, label: d.label });
        };
        const tip = (
          <Tooltip formatter={show} cursor={{ fill: 'var(--line)', stroke: 'var(--line)', opacity: 0.4 }}
            contentStyle={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 12 }}
            itemStyle={{ color: 'var(--fg)' }} labelStyle={{ color: 'var(--fg)', fontWeight: 600 }} />
        );
        const frame = (
          <>
            <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 4" />
            <XAxis dataKey="label" {...axis} interval="preserveStartEnd" tickFormatter={(v) => (String(v).length > 14 ? `${String(v).slice(0, 12)}…` : v)} />
            <YAxis tickFormatter={short} {...axis} width={44} allowDecimals={money} />
            {tip}
          </>
        );
        const items = spec.type === 'pie'
          ? data.map((d, i) => ({ label: d.label, value: show(d[spec.split ? 'value' : keys[0]]), color: color(i), onClick: spec.split || d.rest ? undefined : () => pick(d) }))
          : keys.map((k, i) => ({ label: label(k), color: color(i) }));

        return (
          <ChartCard key={`${reportKey}-${index}`} title={title} empty={!data.length} items={items} wide={spec.type === 'bar'}>
            {spec.type === 'pie' ? (
              <PieChart>
                {tip}
                <Pie data={data} dataKey={spec.split ? 'value' : keys[0]} nameKey="label" innerRadius={index % 2 ? 0 : '55%'} outerRadius="90%"
                  paddingAngle={data.length > 1 ? 2 : 0} stroke="var(--card)" onClick={(_, i) => pick(data[i])}>
                  {data.map((d, i) => <Cell key={d.name} fill={color(i)} />)}
                </Pie>
              </PieChart>
            ) : spec.area ? (
              <AreaChart data={data}>
                {frame}
                <Area type="monotone" dataKey={keys[0]} name={label(keys[0])} stroke={color(0)} strokeWidth={2.5} fill={color(0)} fillOpacity={0.18} />
              </AreaChart>
            ) : (
              <BarChart data={data}>
                {frame}
                {keys.map((k, i) => (
                  <Bar key={k} dataKey={k} name={label(k)} fill={color(i)} stackId={spec.stack ? 'all' : undefined} maxBarSize={34}
                    radius={spec.stack ? 0 : [4, 4, 0, 0]} onClick={(_, at) => pick(data[at])} />
                ))}
              </BarChart>
            )}
          </ChartCard>
        );
      })}
    </div>
  );
}
