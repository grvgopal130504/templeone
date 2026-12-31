import { useId } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Funnel, FunnelChart, LabelList, Line, LineChart, Pie, PieChart,
  PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, RadialBar, RadialBarChart, ResponsiveContainer, Scatter, ScatterChart,
  Tooltip, Treemap, XAxis, YAxis,
} from 'recharts';
import { EmptyState } from '@/components/ui';
import { ACCENTS } from '@/context/accents';
import { usePreferences } from '@/context/PreferencesContext';
import { cn } from '@/utils/cn';
import { formatDate, formatINR } from '@/utils/format';
import { bentoSpans, CHARTS, DATE_COLUMNS, summarise } from './config';

const short = (v) => {
  const [size, unit] = Math.abs(v) >= 1e7 ? [1e7, 'Cr'] : Math.abs(v) >= 1e5 ? [1e5, 'L'] : Math.abs(v) >= 1e3 ? [1e3, 'K'] : [1, ''];
  return `${+(v / size).toFixed(1)}${unit}`;
};
// Figures added up here are floating numbers; formatINR accepts two decimals at most.
const rupees = (v) => formatINR(Number(v).toFixed(2));
const clip = (v, max = 12) => (String(v).length > max ? `${String(v).slice(0, max - 1)}…` : v);

/** One tile of the grid: title, kind of chart, the chart, and a legend that drills down like the chart does. */
function Tile({ title, kind, empty, items, large, className, children }) {
  const { t } = usePreferences();
  const id = useId();
  return (
    <section aria-labelledby={`${id} ${id}-kind`} className={cn('neo flex min-w-0 flex-col gap-3 p-4 sm:p-5', className)}>
      <div className="flex items-start justify-between gap-2">
        <h2 id={id} className="text-sm font-semibold">{title}</h2>
        <span id={`${id}-kind`} className="neo-in shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-muted">{t(`rep.chart.${kind}`)}</span>
      </div>
      {empty ? (
        <div className="flex min-h-56 flex-1 items-center justify-center"><EmptyState title={t('dash.noData')} /></div>
      ) : (
        <>
          {/* The chart takes whatever height its row leaves, so tiles side by side line up. */}
          <div className={cn('relative w-full min-w-0 flex-1 text-xs', large ? 'min-h-72' : 'min-h-56')}>
            <div className="absolute inset-0"><ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer></div>
          </div>
          {items?.length > 0 && (
            <ul className="flex max-h-24 flex-wrap gap-x-3 gap-y-1 overflow-y-auto text-xs">
              {items.map((item) => (
                <li key={item.label}>
                  <button type="button" onClick={item.onClick} disabled={!item.onClick} className="flex cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 text-left enabled:hover:bg-fg/5 disabled:cursor-default pointer-coarse:py-1.5">
                    <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: item.color }} />
                    <span className="text-muted">{item.label}</span>
                    {item.value !== undefined && <span className="font-semibold tabular-nums">{item.value}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

/** A treemap block with its name, when there is room for it. */
function Block({ x, y, width, height, index, name, colors, onPick }) {
  if (index === undefined || width <= 0 || height <= 0) return null;
  return (
    <g onClick={() => onPick(index)}>
      <rect x={x} y={y} width={width} height={height} rx={8} fill={colors[index % colors.length]} stroke="var(--bg)" strokeWidth={3} />
      {width > 56 && height > 24 && <text x={x + 8} y={y + 17} fill="#fff" fontSize={11} fontWeight={600}>{clip(name, Math.floor((width - 12) / 7))}</text>}
    </g>
  );
}

/** Charts of one report, laid out as a bento grid. Choosing a part of a chart narrows the table below. */
export default function ReportCharts({ reportKey, columns, rows, onPick }) {
  const { t, lang, theme, accent } = usePreferences();
  const base = ACCENTS.find((a) => a.id === accent)?.chart ?? (theme === 'dark' ? ['#338ced', '#e76624'] : ['#257de0', '#f47230']);
  const colors = [...base, '#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#14b8a6', '#64748b'];
  const color = (i) => colors[i % colors.length];
  const axis = { stroke: 'var(--muted)', fontSize: 11, tickLine: false, axisLine: false };

  const column = (key) => columns.find((c) => c.key === key);
  const label = (key) => {
    if (key === 'count') return t('rep.count');
    return (lang === 'ta' ? column(key)?.labelTa : column(key)?.label) ?? key;
  };
  const nameOf = (spec, name) => {
    if (spec.split) return label(name);
    if (spec.month && /^\d{4}-\d{2}$/.test(name)) return new Date(`${name}-01`).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { month: 'short', year: '2-digit' });
    return /^\d{4}-\d{2}-\d{2}$/.test(name) ? formatDate(name) : name;
  };
  const titleOf = (spec, keys) => {
    if (spec.type === 'gauge') return `${spec.part.map(label).join(' + ')} / ${spec.whole.map(label).join(' + ')}`;
    const measure = [...keys, ...(spec.line ? [spec.line] : [])].map(label).join(' / ');
    if (spec.split) return measure;
    if (spec.type === 'scatter') return `${measure}: ${spec.x === 'date' ? t('rep.eachEntry') : label(spec.x)}`;
    const by = spec.month ? t('rep.month') : spec.day ? t('rep.day') : label(spec.x);
    const text = lang === 'ta' ? `${by} ${t('rep.by')} ${measure}` : `${measure} ${t('rep.by')} ${by.toLowerCase()}`;
    return spec.cumulative && spec.type !== 'composed' ? `${text} (${t('rep.running')})` : text;
  };

  const specs = CHARTS[reportKey] ?? [];
  const spans = bentoSpans(specs.length);

  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-4 @2xl:grid-cols-12 @2xl:gap-5">
        {specs.map((spec, index) => {
          const keys = spec.values.length ? spec.values : ['count'];
          const data = summarise(spec, rows, t('rep.others')).map((d) => ({ ...d, label: spec.type === 'scatter' || spec.type === 'gauge' ? d.name : nameOf(spec, d.name) }));
          const money = !['count', undefined].includes(keys[0]) && column(keys[0])?.money !== false;
          const show = (v) => (money ? rupees(v) : v);
          const valueKey = spec.split ? 'value' : keys[0];
          // A radar needs at least three corners; with fewer, the same figures are drawn as bars.
          const kind = spec.type === 'radar' && data.length < 3 ? 'bar' : spec.type;
          const pick = (d) => {
            if (!d || d.rest || spec.split || !spec.x) return;
            onPick({ spec, name: d.name, label: d.label });
          };
          const at = (i) => pick(data[i]);
          const tip = (more) => (
            <Tooltip formatter={show} cursor={{ fill: 'var(--line)', stroke: 'var(--line)', opacity: 0.4 }}
              contentStyle={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 12 }}
              itemStyle={{ color: 'var(--fg)' }} labelStyle={{ color: 'var(--fg)', fontWeight: 600 }} {...more} />
          );
          const frame = (
            <>
              <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 4" />
              <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={8} tickFormatter={(v) => clip(v)} />
              <YAxis tickFormatter={short} {...axis} width={40} allowDecimals={money} />
              {tip()}
            </>
          );
          // Shares of a whole name each part in the legend; the others name each measure.
          const parts = ['pie', 'donut', 'radial', 'treemap', 'funnel'].includes(kind);
          const measures = [...keys, ...(spec.line ? [spec.line] : [])];
          const items = parts
            ? data.map((d, i) => ({ label: d.label, value: show(d[valueKey]), color: color(i), onClick: spec.split || d.rest ? undefined : () => pick(d) }))
            : kind === 'gauge' && data.length
              ? [{ label: label(spec.part[0]), value: rupees(data[0].value), color: color(0) }, { label: spec.whole.map(label).join(' + '), value: rupees(data[0].whole), color: 'var(--line)' }]
              : kind === 'scatter'
                ? [{ label: label(keys[0]), color: color(0) }]
                : [...measures.map((k, i) => ({ label: label(k), color: color(i) })), ...(kind === 'composed' && spec.cumulative ? [{ label: t('rep.running'), color: color(measures.length) }] : [])];
          const percent = kind === 'gauge' && data.length ? Math.round((data[0].value / data[0].whole) * 100) : 0;

          let body;
          if (kind === 'pie' || kind === 'donut') {
            body = (
              <PieChart>
                {tip()}
                <Pie data={data} dataKey={valueKey} nameKey="label" innerRadius={kind === 'donut' ? '58%' : 0} outerRadius="92%"
                  paddingAngle={data.length > 1 ? 2 : 0} stroke="var(--bg)" onClick={(_, i) => at(i)}>
                  {data.map((d, i) => <Cell key={d.name} fill={color(i)} />)}
                </Pie>
              </PieChart>
            );
          } else if (kind === 'radial') {
            body = (
              <RadialBarChart data={data.map((d, i) => ({ ...d, fill: color(i) }))} innerRadius="24%" outerRadius="100%" startAngle={90} endAngle={-270}>
                <PolarAngleAxis type="number" domain={[0, 'dataMax']} tick={false} />
                <RadialBar dataKey={valueKey} name={label(keys[0])} background={{ fill: 'var(--line)', opacity: 0.35 }} cornerRadius={8} onClick={(_, i) => at(i)} />
                {tip({ labelFormatter: (i) => data[i]?.label })}
              </RadialBarChart>
            );
          } else if (kind === 'gauge') {
            body = (
              <RadialBarChart data={[{ name: label(spec.part[0]), value: Math.min(percent, 100), fill: color(0) }]} innerRadius="68%" outerRadius="100%" startAngle={220} endAngle={-40}>
                <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
                <RadialBar dataKey="value" background={{ fill: 'var(--line)', opacity: 0.45 }} cornerRadius={12} />
                <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle" fill="var(--fg)" fontSize={30} fontWeight={700}>{percent}%</text>
              </RadialBarChart>
            );
          } else if (kind === 'treemap') {
            body = (
              <Treemap data={data.map((d) => ({ name: d.label, size: d[valueKey] }))} dataKey="size" nameKey="name" isAnimationActive={false} content={<Block colors={colors} onPick={at} />}>
                {tip()}
              </Treemap>
            );
          } else if (kind === 'funnel') {
            body = (
              <FunnelChart>
                {tip()}
                <Funnel data={data.map((d, i) => ({ ...d, fill: color(i) }))} dataKey={valueKey} nameKey="label" stroke="var(--bg)" isAnimationActive={false} onClick={(_, i) => at(i)}>
                  <LabelList position="center" fill="#fff" stroke="none" fontSize={11} dataKey="label" formatter={(v) => clip(v, 14)} />
                </Funnel>
              </FunnelChart>
            );
          } else if (kind === 'radar') {
            body = (
              <RadarChart data={data} outerRadius="70%">
                <PolarGrid stroke="var(--line)" />
                <PolarAngleAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 10 }} tickFormatter={(v) => clip(v, 11)} />
                <PolarRadiusAxis tick={false} axisLine={false} />
                {keys.map((k, i) => <Radar key={k} dataKey={k} name={label(k)} stroke={color(i)} strokeWidth={2} fill={color(i)} fillOpacity={0.25} />)}
                {tip()}
              </RadarChart>
            );
          } else if (kind === 'scatter') {
            const dates = DATE_COLUMNS.includes(spec.x);
            const day = (v) => formatDate(new Date(v).toISOString().slice(0, 10));
            body = (
              <ScatterChart margin={{ left: 0, right: 8 }}>
                <CartesianGrid stroke="var(--line)" strokeDasharray="3 4" />
                <XAxis type="number" dataKey="x" name={dates ? t('rep.day') : label(spec.x)} {...axis} domain={['dataMin', 'dataMax']} padding={{ left: 12, right: 12 }} allowDecimals={false}
                  tickFormatter={dates ? (v) => day(v).slice(0, 5) : undefined} />
                <YAxis type="number" dataKey="y" name={label(keys[0])} tickFormatter={short} {...axis} width={40} padding={{ top: 8 }} />
                {tip({ formatter: (v, n) => (n === label(keys[0]) ? rupees(v) : dates ? day(v) : v) })}
                <Scatter data={data} fill={color(0)} />
              </ScatterChart>
            );
          } else if (kind === 'hbar') {
            body = (
              <BarChart data={data} layout="vertical" margin={{ left: 0, right: 12 }}>
                <CartesianGrid horizontal={false} stroke="var(--line)" strokeDasharray="3 4" />
                <XAxis type="number" tickFormatter={short} {...axis} allowDecimals={money} />
                <YAxis type="category" dataKey="label" {...axis} width={104} interval={0} tickFormatter={(v) => clip(v, 13)} />
                {tip()}
                {keys.map((k, i) => <Bar key={k} dataKey={k} name={label(k)} fill={color(i)} maxBarSize={22} radius={[0, 8, 8, 0]} onClick={(_, n) => at(n)} />)}
              </BarChart>
            );
          } else if (kind === 'line') {
            body = (
              <LineChart data={data}>
                {frame}
                {keys.map((k, i) => <Line key={k} type="monotone" dataKey={k} name={label(k)} stroke={color(i)} strokeWidth={2.5} dot={{ r: 3 }} />)}
              </LineChart>
            );
          } else if (kind === 'area') {
            body = (
              <AreaChart data={data}>
                {frame}
                {keys.map((k, i) => <Area key={k} type="monotone" dataKey={k} name={label(k)} stackId={spec.stack ? 'all' : undefined} stroke={color(i)} strokeWidth={2.5} fill={color(i)} fillOpacity={0.2} dot={data.length < 3} />)}
              </AreaChart>
            );
          } else if (kind === 'composed') {
            body = (
              <ComposedChart data={data}>
                {frame}
                {keys.map((k, i) => <Bar key={k} dataKey={k} name={label(k)} fill={color(i)} maxBarSize={32} radius={[6, 6, 0, 0]} onClick={(_, n) => at(n)} />)}
                {spec.line && <Line type="monotone" dataKey={spec.line} name={label(spec.line)} stroke={color(keys.length)} strokeWidth={3} dot={{ r: 3 }} />}
                {spec.cumulative && <Line type="monotone" dataKey={`${keys[0]}Total`} name={t('rep.running')} stroke={color(keys.length)} strokeWidth={3} dot={{ r: 3 }} />}
              </ComposedChart>
            );
          } else {
            body = (
              <BarChart data={data}>
                {frame}
                {keys.map((k, i) => (
                  <Bar key={k} dataKey={k} name={label(k)} fill={color(i)} stackId={spec.stack ? 'all' : undefined} maxBarSize={34}
                    radius={spec.stack ? 0 : [6, 6, 0, 0]} onClick={(_, n) => at(n)} />
                ))}
              </BarChart>
            );
          }

          return (
            <Tile key={`${reportKey}-${index}`} title={titleOf(spec, keys)} kind={kind} empty={!data.length} items={items} large={index === 0} className={spans[index]}>
              {body}
            </Tile>
          );
        })}
      </div>
    </div>
  );
}
