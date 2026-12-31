import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BarChart3, BookOpen, CalendarDays, Gavel, PiggyBank, ReceiptText, Building2, Coins, Contact, HandCoins, Home, KeyRound, Landmark, LayoutDashboard, LogOut, Menu, Network,
  ChevronRight, ChevronsLeft, ChevronsRight, ScrollText, ShieldCheck, Store, Scale, HeartHandshake, CalendarClock, UserCog, Users, UsersRound, X,
} from 'lucide-react';
import Logo, { FlameMark } from '@/components/brand/Logo';
import PreferenceControls from '@/components/PreferenceControls';
import { TabPages, TabStrip, TABS_KEY, useWorkspaceTabs } from '@/components/WorkspaceTabs';
import { Alert, Button } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { useTemples } from '@/context/TempleContext';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useResponsiveTables } from '@/hooks/useResponsiveTables';
import { iconFor } from '@/modules/reports/config';
import { cn } from '@/utils/cn';

// Grouped by the modules in the specification. Add an entry only when its screen works.
// `permission` is checked for the selected temple; `roles` for the whole account.
// `tab` opens that tab of the page.
const NAV = [
  { items: [{ to: '/', key: 'nav.dashboard', icon: LayoutDashboard }] },
  { key: 'nav.group.temple', items: [
    { to: '/organisations', key: 'nav.organisations', icon: Network, roles: ['SUPER_ADMIN'] },
    { to: '/temples', key: 'nav.temples', icon: Landmark },
    { to: '/committees', key: 'nav.committees', icon: UsersRound, permission: 'committee:read' },
    { to: '/bank-accounts', key: 'nav.bank', icon: Building2, permission: 'bank:read' },
    { to: '/access', key: 'nav.access', icon: ShieldCheck, permission: 'user:read' },
  ] },
  { key: 'nav.group.members', items: [
    { to: '/members', key: 'nav.members', icon: Users, permission: 'member:read' },
    { to: '/families', key: 'nav.families', icon: Home, permission: 'member:read' },
  ] },
  { key: 'nav.group.collections', items: [
    { to: '/collections', key: 'nav.collections', icon: HandCoins, permission: 'collection:read' },
    { to: '/collections', tab: 'col.dues', key: 'nav.sandha', icon: CalendarClock, permission: 'collection:read' },
    { to: '/collections', tab: 'col.funds', key: 'nav.funds', icon: HeartHandshake, permission: 'collection:read_all' },
    { to: '/collections', tab: 'col.donors', key: 'col.donors', icon: Contact, permission: 'collection:read_all' },
    { to: '/hundi', key: 'nav.hundi', icon: Coins, permission: 'hundi:read' },
  ] },
  { key: 'nav.group.expenses', items: [
    { to: '/expenses', key: 'nav.expenses', icon: ReceiptText, permission: 'expense:read' },
    { to: '/expenses', tab: 'exp.vendors', key: 'nav.vendors', icon: Store, permission: 'expense:read' },
    { to: '/budgets', key: 'nav.budgets', icon: PiggyBank, permission: 'budget:read' },
  ] },
  { key: 'nav.group.programmes', items: [
    { to: '/chit', key: 'nav.chit', icon: Gavel, permission: 'chit:read' },
    { to: '/festivals', key: 'nav.festivals', icon: CalendarDays, permission: 'festival:read' },
  ] },
  { key: 'nav.group.accounting', items: [
    { to: '/accounts', key: 'nav.accounts', icon: BookOpen, permission: 'account:read' },
    { to: '/accounts', tab: 'vch.title', key: 'nav.vouchers', icon: ScrollText, permission: 'account:read' },
    { to: '/accounts', tab: 'rec.title', key: 'nav.reconciliation', icon: Scale, permission: 'account:read' },
    { to: '/reports', key: 'nav.reports', icon: BarChart3, permission: 'temple:read' },
  ] },
  { key: 'nav.group.settings', items: [
    { to: '/users', key: 'nav.users', icon: UserCog, roles: ['SUPER_ADMIN', 'ORG_ADMIN'] },
    { to: '/password', key: 'nav.password', icon: KeyRound },
  ] },
];

const ITEMS = NAV.flatMap((g) => g.items);

/** The menu entry a page belongs to. Entries that open a tab of one page are separate entries. */
function menuItem(pathname, search = '') {
  const tab = new URLSearchParams(search).get('tab');
  return ITEMS.find((n) => n.to === pathname && (n.tab ?? null) === tab)
    // A tab without its own entry belongs to the page's main entry; so does a detail page.
    ?? ITEMS.find((n) => !n.tab && (n.to === pathname || (n.to !== '/' && pathname.startsWith(`${n.to}/`))));
}

/** The report a `/reports/:key` address shows. */
const reportOf = (pathname) => /^\/reports\/([^/]+)/.exec(pathname)?.[1];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const { t } = usePreferences();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const { temples, temple, select, can } = useTemples();
  // With no temple yet, every module is listed and its page asks for a temple first.
  const allowed = (n) => (!n.roles || n.roles.some((r) => user.roles.includes(r))) && (!n.permission || !temple || can(n.permission));
  const groups = NAV.map((g) => ({ ...g, items: g.items.filter(allowed) })).filter((g) => g.items.length);
  const { pathname, search } = useLocation();
  const item = menuItem(pathname, search);
  const isActive = (n) => n === item;
  const entryFor = (path, query) => {
    const n = menuItem(path, query);
    if (!n) return null;
    const report = reportOf(path);
    if (report) return { key: path, label: t(`rep.name.${report}`), icon: iconFor(report) };
    if (n.to !== path) return { key: path, label: `${t(n.key)} · ${t('tabs.detail')}`, icon: n.icon };
    return { key: n.tab ? `${path}?tab=${n.tab}` : path, label: t(n.key), icon: n.icon };
  };
  const workspace = useWorkspaceTabs(entryFor);
  const roleNames = [...new Set([...user.roles, ...(temple?.roles ?? [])])];
  const roleLabel = roleNames.map((r) => t(`role.${r}`)).join(', ');
  const initials = user.fullName.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  // Breadcrumb: menu group, the menu entry (a link back when a page sits under it), then that page.
  const group = item && NAV.find((g) => g.items.includes(item));
  const under = item && item.to !== pathname ? (reportOf(pathname) ? t(`rep.name.${reportOf(pathname)}`) : t('nav.details')) : null;
  const crumbs = item ? [
    group.key && t(group.key) !== t(item.key) && { label: t(group.key) },
    { label: t(item.key), to: under && item.to },
    under && { label: under },
  ].filter(Boolean) : [];
  const main = useRef(null);
  // Each tab comes back where it was left.
  const scrolls = useRef({});
  useLayoutEffect(() => { if (main.current) main.current.scrollTop = scrolls.current[workspace.activeKey] ?? 0; }, [workspace.activeKey]);
  useResponsiveTables(main);
  // On phones the preferences and sign out move from the header into the menu.
  const phone = useMediaQuery('(max-width: 639px)');
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const sideButton = 'h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--side-line)] text-[var(--side-fg)] cursor-pointer hover:bg-[var(--side-hover)]';
  const avatar = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[image:var(--side-grad)] text-[11px] font-bold text-[var(--side-on)] shadow-md';

  const account = (
    <>
      <PreferenceControls up={phone} />
      <span aria-hidden className="mx-1 hidden h-6 w-px bg-line sm:block" />
      <Button variant="outline" className="h-9 px-3" onClick={() => { setError(false); logout().then(() => sessionStorage.removeItem(TABS_KEY)).catch(() => setError(true)); }}>
        <LogOut size={16} />
        <span className="sr-only lg:not-sr-only">{t('auth.signOut')}</span>
      </Button>
    </>
  );

  return (
    <div className="flex h-dvh overflow-hidden bg-bg">
      {open && <div className="fixed inset-0 z-30 bg-black/50 backdrop-blur-xs lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-72 max-w-[85vw] flex-col border-r pb-[env(safe-area-inset-bottom)] lg:w-64 border-[var(--side-line)] bg-[var(--side-bg)] text-[var(--side-fg)] transition-[width,translate,visibility] duration-250 lg:visible lg:static lg:shrink-0 lg:translate-x-0',
          open ? 'visible translate-x-0 shadow-pop' : 'invisible -translate-x-full',
          collapsed && 'lg:w-[74px]',
        )}
      >
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-12 -left-12 h-40 w-40 rounded-full bg-brand-500/20 blur-3xl" />
        </div>
        <div className={cn('relative flex h-16 shrink-0 items-center justify-between gap-2 border-b border-[var(--side-line)] px-3.5', collapsed && 'lg:justify-center lg:px-2')}>
          <Logo size={26} className={cn('text-[var(--side-strong)]', collapsed && 'lg:hidden')} />
          <button type="button" className={cn(sideButton, 'inline-flex lg:hidden')} aria-label={t('nav.closeMenu')} onClick={() => setOpen(false)}>
            <X size={16} />
          </button>
          <button type="button" className={cn(sideButton, 'hidden lg:inline-flex')} aria-label={t(collapsed ? 'nav.expand' : 'nav.collapse')} onClick={() => setCollapsed(!collapsed)}>
            {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
          </button>
        </div>
        <nav className="no-scrollbar relative flex-1 space-y-2.5 overflow-x-hidden overflow-y-auto px-2.5 py-2.5">
          {groups.map((g) => (
            <div key={g.key ?? 'main'} className="space-y-0.5">
              {g.key && <p className={cn('mb-1 px-2.5 pt-1 text-[10px] font-semibold tracking-[0.12em] text-[var(--side-muted)] uppercase', collapsed && 'lg:hidden')}>{t(g.key)}</p>}
              {g.items.map((n) => {
                const active = isActive(n);
                return (
                  <Link
                    key={n.key}
                    to={n.tab ? `${n.to}?tab=${n.tab}` : n.to}
                    title={t(n.key)}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => setOpen(false)}
                    className={cn(
                      'sidebar-nav-item group flex items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-[13px] font-medium pointer-coarse:py-2.5',
                      collapsed && 'is-collapsed lg:justify-center lg:px-2 lg:py-2',
                      active ? 'is-active bg-[image:var(--side-grad)] text-[var(--side-on)] shadow-md' : 'hover:bg-[var(--side-hover)] hover:text-[var(--side-strong)]',
                    )}
                  >
                    <span className={cn('sidebar-nav-icon flex h-6 w-6 shrink-0 items-center justify-center rounded-lg', active ? 'bg-white/20' : 'group-hover:text-brand-500')}>
                      <n.icon size={15} />
                    </span>
                    <span className={cn('min-w-0 flex-1 truncate', collapsed && 'lg:sr-only')}>{t(n.key)}</span>
                    {!active && <ChevronRight size={14} aria-hidden className={cn('shrink-0 -translate-x-2 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100', collapsed && 'lg:hidden')} />}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        {phone && <div className="relative flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[var(--side-line)] bg-card px-3 py-2 text-fg">{account}</div>}
        <div className={cn('relative shrink-0 overflow-hidden border-t border-[var(--side-line)] p-3', collapsed && 'lg:px-2')}>
          <svg aria-hidden viewBox="0 0 260 72" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 bottom-0 h-14 w-full">
            <path d="M0 44 C55 24, 110 66, 175 34 C215 14, 240 24, 260 12 V72 H0 Z" fill="rgb(var(--c-brand-500))" opacity=".16" />
            <path d="M0 54 C60 66, 120 30, 190 48 C225 56, 245 40, 260 32 V72 H0 Z" fill="rgb(var(--c-brand-500))" opacity=".12" />
          </svg>
          <div className={cn('relative flex items-center gap-2.5', collapsed && 'lg:justify-center')}>
            <span className={avatar} aria-hidden>{initials}</span>
            <span className={cn('min-w-0 flex-1 leading-tight', collapsed && 'lg:hidden')}>
              <span className="block truncate text-[12.5px] font-semibold text-[var(--side-strong)]">{user.fullName}</span>
              <span className="block truncate text-[10.5px] text-[var(--side-muted)]">{roleLabel}</span>
            </span>
          </div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="z-20 flex min-h-16 shrink-0 flex-wrap items-center gap-2 border-b border-line bg-card/85 px-4 py-2 backdrop-blur-xl">
          <button type="button" className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl hover:bg-fg/5 lg:hidden" aria-label={t('nav.menu')} onClick={() => setOpen(true)}>
            <Menu size={20} />
          </button>
          <FlameMark size={22} className="hidden text-[#FF6A03] sm:block lg:hidden" />
          {temple && (
            <select aria-label={t('temple.current')} value={temple.id} onChange={(e) => select(e.target.value)}
              className="h-9 max-w-full min-w-0 flex-1 rounded-xl border border-line bg-card px-2 text-sm sm:flex-none">
              {temples.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          )}
          {!phone && <div className="ml-auto flex items-center gap-2">{account}</div>}
        </header>
        <TabStrip workspace={workspace} entryFor={entryFor} />
        <main ref={main} onScroll={(e) => { scrolls.current[workspace.activeKey] = e.currentTarget.scrollTop; }} className="flex-1 overflow-x-hidden overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] lg:p-6">
          {crumbs.length > 0 && (
            <nav aria-label={t('nav.breadcrumb')} className="mb-2">
              <ol className="flex flex-wrap items-center gap-1 text-xs text-muted">
                {crumbs.map((c, i) => (
                  <li key={c.label} className="flex items-center gap-1">
                    {i > 0 && <ChevronRight size={12} aria-hidden />}
                    {c.to
                      ? <Link to={c.to} className="rounded underline-offset-2 hover:text-brand-700 hover:underline pointer-coarse:py-1.5">{c.label}</Link>
                      : <span aria-current={i === crumbs.length - 1 ? 'page' : undefined} className={i === crumbs.length - 1 ? 'font-medium text-fg' : undefined}>{c.label}</span>}
                  </li>
                ))}
              </ol>
            </nav>
          )}
          {error && <Alert>{t('error.generic')}</Alert>}
          <TabPages pages={workspace.pages} activeKey={workspace.activeKey} />
        </main>
      </div>
    </div>
  );
}
