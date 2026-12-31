import { useState } from 'react';
import { HandCoins, IndianRupee, Landmark, PiggyBank, Receipt, Users, Clock, Wallet } from 'lucide-react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, PolarAngleAxis, PolarGrid,
  PolarRadiusAxis, Radar, RadarChart, RadialBar, RadialBarChart, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Loaded } from '@/components/Page';
import { StatCard } from '@/components/ui';
import { ACCENTS } from '@/context/accents';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { formatINR } from '@/utils/format';
import ChartCard from './ChartCard';
import DrillDialog from './DrillDialog';

const short = (v) => {
  const [size, unit] = Math.abs(v) >= 1e7 ? [1e7, 'Cr'] : Math.abs(v) >= 1e5 ? [1e5, 'L'] : Math.abs(v) >= 1e3 ? [1e3, 'K'] : [1, ''];
  return `${+(v / size).toFixed(1)}${unit}`;
};
const add = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0);
const SERIES = { SDH: 'series.SDH', DON: 'series.DON', SPN: 'series.SPN' };

export default function Finance({ temple }) {
  const { t, lang, theme, accent } = usePreferences();
  const state = useFetch(`/temples/${temple.id}/dashboard`);
  const [drill, setDrill] = useState(null);

  const base = ACCENTS.find((a) => a.id === accent)?.chart ?? (theme === 'dark' ? ['#338ced', '#e76624'] : ['#257de0', '#f47230']);
  const colors = [...base, '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#64748b', '#14b8a6'];
  const color = (i) => colors[i % colors.length];
  const axis = { stroke: 'var(--muted)', fontSize: 11, tickLine: false, axisLine: false };
  const grid = <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 4" />;
  const tip = (
    <Tooltip formatter={(v) => formatINR(v)} cursor={{ fill: 'var(--line)', stroke: 'var(--line)', opacity: 0.4 }}
      contentStyle={{ background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 12 }}
      itemStyle={{ color: 'var(--fg)' }} labelStyle={{ color: 'var(--fg)', fontWeight: 600 }} />
  );
  const month = (m) => new Date(`${m}-01`).toLocaleDateString(lang === 'ta' ? 'ta-IN' : 'en-IN', { month: 'short', year: '2-digit' });
  const named = (x) => (lang === 'ta' && x.nameTa) || x.name;
  const method = (m) => t(`method.${m}`);
  const open = (title, params, to) => setDrill({ title, params, to });

  return (
    <Loaded state={state}>
      {({ year, figures, members, months, incomeHeads, categories, methods, budget, festivals }) => {
        const series = [...new Set(months.flatMap((m) => Object.keys(m.byType)))].sort();
        const seriesName = (s) => (SERIES[s] ? t(SERIES[s]) : s);
        let running = 0;
        const trend = months.map((m) => {
          const surplus = Number(m.income) - Number(m.expense);
          running += surplus;
          return {
            month: m.month, label: month(m.month), income: Number(m.income), expense: Number(m.expense), surplus, running,
            ...Object.fromEntries(series.map((s) => [s, Number(m.byType[s] ?? 0)])),
          };
        });
        const heads = incomeHeads.map((h) => ({ id: h.id, name: named(h), value: Number(h.amount) }));
        const spend = categories.map((c) => ({ id: c.id, name: named(c), value: Number(c.amount) }));
        const paid = methods.map((m) => ({ id: m.method, name: method(m.method), value: Number(m.amount) }));
        const plan = budget.map((b) => ({ id: b.id, name: named(b), budgeted: Number(b.budgeted), actual: Number(b.actual) }))
          .filter((b) => b.budgeted || b.actual);
        const owed = [
          { id: 'sandha', name: t('nav.sandha'), value: Number(figures.sandhaDue), to: '/collections?tab=col.dues' },
          { id: 'chit', name: t('nav.chit'), value: Number(figures.chitOutstanding), to: '/chit' },
        ];
        const fests = festivals.map((f) => ({ id: f.id, name: f.name, income: Number(f.income), expense: Number(f.expense) }));

        const accounts = '/accounts';
        const cards = [
          { key: 'income', icon: IndianRupee, tone: 'brand', to: accounts },
          { key: 'expense', icon: Receipt, tone: 'danger', to: '/expenses' },
          { key: 'surplus', icon: PiggyBank, tone: 'emerald', to: '/reports' },
          { key: 'cash', icon: Wallet, tone: 'emerald', to: accounts },
          { key: 'bank', icon: Landmark, tone: 'emerald', to: '/bank-accounts' },
          { key: 'donations', icon: HandCoins, tone: 'brand', to: '/collections?tab=col.donors' },
          { key: 'sandhaDue', icon: Clock, tone: 'amber', to: '/collections?tab=col.dues', kind: 'sandha' },
        ];

        const byMonth = (kind, title, to) => (i) => {
          const row = trend[Number(i)];
          if (row) open(`${title} · ${row.label}`, { kind, month: row.month }, to);
        };
        const onPoint = (go) => (chart) => { if (chart?.activeTooltipIndex != null) go(chart.activeTooltipIndex); };
        const slice = (kind, rows, title, to) => (i) => open(`${title} · ${rows[i].name}`, { kind, key: rows[i].id }, to);
        const legend = (rows, key, go) => rows.map((r, i) => ({ label: r.name, value: formatINR(r[key]), color: color(i), onClick: go && (() => go(i)) }));

        const pie = (rows, go, inner) => (
          <PieChart>
            {tip}
            <Pie data={rows} dataKey="value" nameKey="name" innerRadius={inner} outerRadius="90%" paddingAngle={rows.length > 1 ? 2 : 0} stroke="var(--card)" onClick={(_, i) => go(i)}>
              {rows.map((r, i) => <Cell key={r.id} fill={color(i)} />)}
            </Pie>
          </PieChart>
        );

        const goHead = slice('income', heads, t('dash.incomeHeads'), accounts);
        const goMethod = slice('method', paid, t('dash.methods'), '/collections');
        const goSpend = slice('expense', spend, t('dash.categories'), '/expenses');
        const goBudget = slice('category', plan, t('dash.budget'), '/budgets');
        const goOwed = (i) => open(`${t('dash.outstanding')} · ${owed[i].name}`, { kind: owed[i].id }, owed[i].to);
        const goFest = slice('festival', fests, t('dash.festivals'), '/festivals');

        return (
          <section className="space-y-4">
            <h2 className="font-semibold">{temple.name} · {year}</h2>

            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              {cards.map((c) => {
                const label = t(`fig.${c.key}`);
                return (
                  <StatCard key={c.key} data-testid={`figure-${c.key}`} label={label} value={formatINR(figures[c.key])} icon={c.icon} tone={c.tone}
                    onClick={() => open(label, { kind: c.kind ?? c.key }, c.to)} />
                );
              })}
              <StatCard label={t('dash.activeMembers')} value={`${members.active} / ${members.total}`} icon={Users} tone="slate" to="/members" />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
              <ChartCard wide title={t('dash.monthly')} total={formatINR(figures.surplus)} empty={!add(trend, 'income') && !add(trend, 'expense')}
                onViewAll={() => open(t('dash.monthly'), { kind: 'surplus' }, '/reports')}
                items={[{ label: t('fest.income'), color: color(0) }, { label: t('fest.expense'), color: color(1) }]}>
                <AreaChart data={trend} onClick={onPoint(byMonth('surplus', t('dash.monthly'), '/reports'))}>
                  <defs>
                    {[0, 1].map((i) => (
                      <linearGradient key={i} id={`fill${i}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={color(i)} stopOpacity={0.35} />
                        <stop offset="100%" stopColor={color(i)} stopOpacity={0} />
                      </linearGradient>
                    ))}
                  </defs>
                  {grid}
                  <XAxis dataKey="label" {...axis} padding={{ left: 12, right: 12 }} />
                  <YAxis tickFormatter={short} {...axis} width={44} />
                  {tip}
                  <Area type="monotone" dataKey="income" name={t('fest.income')} stroke={color(0)} strokeWidth={2.5} fill="url(#fill0)" />
                  <Area type="monotone" dataKey="expense" name={t('fest.expense')} stroke={color(1)} strokeWidth={2.5} fill="url(#fill1)" />
                </AreaChart>
              </ChartCard>

              <ChartCard title={t('dash.byType')} empty={!series.length}
                onViewAll={() => open(t('dash.byType'), { kind: 'collections' }, '/collections')}
                items={series.map((s, i) => ({ label: seriesName(s), value: formatINR(add(trend, s)), color: color(i), onClick: () => open(`${t('dash.byType')} · ${seriesName(s)}`, { kind: 'collections', key: s }, '/collections') }))}>
                <BarChart data={trend}>
                  {grid}
                  <XAxis dataKey="label" {...axis} />
                  <YAxis tickFormatter={short} {...axis} width={44} />
                  {tip}
                  {series.map((s, i) => (
                    <Bar key={s} dataKey={s} name={seriesName(s)} stackId="type" fill={color(i)} maxBarSize={32}
                      onClick={(data, index) => open(`${seriesName(s)} · ${trend[index].label}`, { kind: 'collections', key: s, month: trend[index].month }, '/collections')} />
                  ))}
                </BarChart>
              </ChartCard>

              <ChartCard title={t('dash.surplus')} total={formatINR(figures.surplus)} empty={!add(trend, 'income') && !add(trend, 'expense')}
                onViewAll={() => open(t('dash.surplus'), { kind: 'surplus' }, '/reports')}
                items={[{ label: t('dash.inMonth'), color: color(2) }, { label: t('dash.running'), color: color(4) }]}>
                <ComposedChart data={trend} onClick={onPoint(byMonth('surplus', t('dash.surplus'), '/reports'))}>
                  {grid}
                  <XAxis dataKey="label" {...axis} />
                  <YAxis tickFormatter={short} {...axis} width={44} />
                  {tip}
                  <Bar dataKey="surplus" name={t('dash.inMonth')} fill={color(2)} radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Line type="monotone" dataKey="running" name={t('dash.running')} stroke={color(4)} strokeWidth={2.5} dot={{ r: 3 }} />
                </ComposedChart>
              </ChartCard>

              <ChartCard title={t('dash.incomeHeads')} total={formatINR(figures.income)} empty={!heads.some((h) => h.value > 0)}
                onViewAll={() => open(t('dash.incomeHeads'), { kind: 'income' }, accounts)} items={legend(heads, 'value', goHead)}>
                {pie(heads, goHead, '58%')}
              </ChartCard>

              <ChartCard title={t('dash.methods')} empty={!paid.length}
                onViewAll={() => open(t('dash.methods'), { kind: 'collections' }, '/collections')} items={legend(paid, 'value', goMethod)}>
                {pie(paid, goMethod, 0)}
              </ChartCard>

              <ChartCard title={t('dash.categories')} total={formatINR(figures.expense)} empty={!spend.length}
                onViewAll={() => open(t('dash.categories'), { kind: 'expense' }, '/expenses')} items={legend(spend, 'value', goSpend)}>
                <BarChart data={spend} layout="vertical">
                  <XAxis type="number" tickFormatter={short} {...axis} />
                  <YAxis type="category" dataKey="name" width={110} {...axis} />
                  {tip}
                  <Bar dataKey="value" name={t('pay.amount')} radius={[0, 6, 6, 0]} maxBarSize={26} onClick={(_, i) => goSpend(i)}>
                    {spend.map((r, i) => <Cell key={r.id} fill={color(i)} />)}
                  </Bar>
                </BarChart>
              </ChartCard>

              <ChartCard title={t('dash.budget')} empty={!plan.length}
                items={[{ label: t('dash.budgeted'), color: color(0) }, { label: t('dash.spent'), color: color(1) }]}>
                {/* A radar needs at least three spokes to read as a shape. */}
                {plan.length > 2 ? (
                  <RadarChart data={plan} outerRadius="70%" onClick={onPoint((i) => goBudget(Number(i)))}>
                    <PolarGrid stroke="var(--line)" />
                    <PolarAngleAxis dataKey="name" tick={{ fontSize: 10, fill: 'var(--muted)' }} />
                    <PolarRadiusAxis tick={false} axisLine={false} />
                    {tip}
                    <Radar dataKey="budgeted" name={t('dash.budgeted')} stroke={color(0)} fill={color(0)} fillOpacity={0.15} />
                    <Radar dataKey="actual" name={t('dash.spent')} stroke={color(1)} fill={color(1)} fillOpacity={0.35} />
                  </RadarChart>
                ) : (
                  <BarChart data={plan}>
                    {grid}
                    <XAxis dataKey="name" {...axis} />
                    <YAxis tickFormatter={short} {...axis} width={44} />
                    {tip}
                    <Bar dataKey="budgeted" name={t('dash.budgeted')} fill={color(0)} radius={[6, 6, 0, 0]} maxBarSize={36} onClick={(_, i) => goBudget(i)} />
                    <Bar dataKey="actual" name={t('dash.spent')} fill={color(1)} radius={[6, 6, 0, 0]} maxBarSize={36} onClick={(_, i) => goBudget(i)} />
                  </BarChart>
                )}
              </ChartCard>

              <ChartCard title={t('dash.outstanding')} total={formatINR(add(owed, 'value'))} empty={!add(owed, 'value')} items={legend(owed, 'value', goOwed)}>
                <RadialBarChart data={owed.map((o, i) => ({ ...o, fill: color(i) }))} innerRadius="35%" outerRadius="95%" startAngle={90} endAngle={-270}>
                  <PolarAngleAxis type="number" domain={[0, Math.max(...owed.map((o) => o.value))]} tick={false} />
                  {tip}
                  <RadialBar dataKey="value" name={t('pay.amount')} background={{ fill: 'var(--line)' }} cornerRadius={8} onClick={(_, i) => goOwed(i)} />
                </RadialBarChart>
              </ChartCard>

              <ChartCard title={t('dash.festivals')} empty={!fests.some((f) => f.income || f.expense)}
                items={[
                  { label: t('fest.income'), color: color(0) }, { label: t('fest.expense'), color: color(1) },
                  ...fests.map((f, i) => ({ label: f.name, value: formatINR(f.income - f.expense), color: color(6), onClick: () => goFest(i) })),
                ]}>
                <BarChart data={fests}>
                  {grid}
                  <XAxis dataKey="name" {...axis} />
                  <YAxis tickFormatter={short} {...axis} width={44} />
                  {tip}
                  <Bar dataKey="income" name={t('fest.income')} fill={color(0)} radius={[6, 6, 0, 0]} maxBarSize={36} onClick={(_, i) => goFest(i)} />
                  <Bar dataKey="expense" name={t('fest.expense')} fill={color(1)} radius={[6, 6, 0, 0]} maxBarSize={36} onClick={(_, i) => goFest(i)} />
                </BarChart>
              </ChartCard>
            </div>

            {drill && <DrillDialog templeId={temple.id} drill={drill} onClose={() => setDrill(null)} />}
          </section>
        );
      }}
    </Loaded>
  );
}
