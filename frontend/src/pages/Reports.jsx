import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Loaded, PageHeader } from '@/components/Page';
import RequireTemple from '@/components/RequireTemple';
import { usePreferences } from '@/context/PreferencesContext';
import { useFetch } from '@/hooks/useFetch';
import { GROUPS, iconFor } from '@/modules/reports/config';
import ReportView from '@/modules/reports/ReportView';

/** One card for each report this person may open, grouped like the main menu. */
function Menu({ reports }) {
  const { t, lang } = usePreferences();
  const grouped = new Set(GROUPS.flatMap((g) => Object.keys(g.reports)));
  const sections = [
    ...GROUPS.map((g) => [g.key, Object.keys(g.reports).map((k) => reports.find((r) => r.key === k)).filter(Boolean)]),
    ['rep.group.other', reports.filter((r) => !grouped.has(r.key))],
  ].filter(([, list]) => list.length);

  return sections.map(([key, list]) => (
    <section key={key} className="space-y-2">
      <h2 className="text-xs font-semibold tracking-wider text-muted uppercase">{t(key)}</h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {list.map((r) => {
          const Icon = iconFor(r.key);
          return (
            <li key={r.key}>
              <Link to={`/reports/${r.key}`} className="neo neo-btn group flex h-full items-start gap-3 p-4 focus-visible:outline-2 focus-visible:outline-brand-500 sm:p-5">
                  <span className="neo-in rounded-xl p-2.5 text-brand-700"><Icon size={20} aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{lang === 'ta' ? r.titleTa : r.title}</span>
                    <span className="block text-sm text-muted">{t(`rep.about.${r.key}`)}</span>
                  </span>
                  <ChevronRight size={16} aria-hidden className="shrink-0 self-center text-muted" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  ));
}

function Screen({ temple }) {
  const { t } = usePreferences();
  const list = useFetch(`/temples/${temple.id}/reports`);
  const { key } = useParams();
  const old = useSearchParams()[0].get('report'); // the address used before each report had its own
  if (old) return <Navigate to={`/reports/${old}`} replace />;
  return (
    <Loaded state={list}>
      {(reports) => {
        if (!key) {
          return (
            <>
              <PageHeader title={t('nav.reports')} />
              <Menu reports={reports} />
            </>
          );
        }
        const report = reports.find((r) => r.key === key);
        // Keyed, so the filters of one temple's report never carry into another's.
        return report ? <ReportView key={`${temple.id}-${report.key}`} temple={temple} report={report} /> : <Navigate to="/reports" replace />;
      }}
    </Loaded>
  );
}

export default function Reports() {
  return <RequireTemple permission="temple:read">{(temple) => <Screen temple={temple} />}</RequireTemple>;
}
