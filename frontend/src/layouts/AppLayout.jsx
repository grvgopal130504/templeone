import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3, BookOpen, CalendarDays, Gavel, PiggyBank, ReceiptText, Building2, Coins, Contact, HandCoins, Home, KeyRound, Landmark, LayoutDashboard, LogOut, Menu, Network,
  PanelLeftClose, PanelLeftOpen, ShieldCheck, UserCog, Users, UsersRound, X,
} from 'lucide-react';
import PreferenceControls from '@/components/PreferenceControls';
import { Alert, Button } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { useTemples } from '@/context/TempleContext';
import { cn } from '@/utils/cn';

// Add a module here only when its screen works.
// `permission` is checked for the selected temple; `roles` for the whole account.
const NAV = [
  { to: '/', key: 'nav.dashboard', icon: LayoutDashboard },
  { to: '/organisations', key: 'nav.organisations', icon: Network, roles: ['SUPER_ADMIN'] },
  { to: '/temples', key: 'nav.temples', icon: Landmark },
  { to: '/members', key: 'nav.members', icon: Users, permission: 'member:read' },
  { to: '/families', key: 'nav.families', icon: Home, permission: 'member:read' },
  { to: '/collections', key: 'nav.collections', icon: HandCoins, permission: 'collection:read' },
  { to: '/hundi', key: 'nav.hundi', icon: Coins, permission: 'hundi:read' },
  { to: '/expenses', key: 'nav.expenses', icon: ReceiptText, permission: 'expense:read' },
  { to: '/budgets', key: 'nav.budgets', icon: PiggyBank, permission: 'budget:read' },
  { to: '/chit', key: 'nav.chit', icon: Gavel, permission: 'chit:read' },
  { to: '/festivals', key: 'nav.festivals', icon: CalendarDays, permission: 'festival:read' },
  { to: '/reports', key: 'nav.reports', icon: BarChart3, permission: 'temple:read' },
  { to: '/accounts', key: 'nav.accounts', icon: BookOpen, permission: 'account:read' },
  { to: '/committees', key: 'nav.committees', icon: UsersRound, permission: 'committee:read' },
  { to: '/bank-accounts', key: 'nav.bank', icon: Building2, permission: 'bank:read' },
  { to: '/access', key: 'nav.access', icon: ShieldCheck, permission: 'user:read' },
  { to: '/users', key: 'nav.users', icon: UserCog, roles: ['SUPER_ADMIN', 'ORG_ADMIN'] },
  { to: '/password', key: 'nav.password', icon: KeyRound },
];

export default function AppLayout() {
  const { user, logout } = useAuth();
  const { t } = usePreferences();
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(false);
  const { temples, temple, select, can } = useTemples();
  const nav = NAV.filter((n) => (!n.roles || n.roles.some((r) => user.roles.includes(r))) && (!n.permission || can(n.permission)));
  const roleNames = [...new Set([...user.roles, ...(temple?.roles ?? [])])];

  return (
    <div className="flex min-h-screen">
      {open && <div className="fixed inset-0 z-20 bg-black/50 md:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-30 w-64 flex-col bg-navy text-white md:static md:flex',
          open ? 'flex' : 'hidden',
          collapsed && 'md:w-16',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <span className={cn('text-lg font-bold tracking-widest text-gold', collapsed && 'md:hidden')}>NEXORA</span>
          <Button variant="ghost" className="w-9 px-0 hover:bg-white/10 md:hidden" aria-label={t('nav.closeMenu')} onClick={() => setOpen(false)}>
            <X size={18} />
          </Button>
          <Button
            variant="ghost"
            className="hidden w-9 px-0 hover:bg-white/10 md:inline-flex"
            aria-label={t(collapsed ? 'nav.expand' : 'nav.collapse')}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </Button>
        </div>
        <nav className="space-y-1 p-2">
          {nav.map(({ to, key, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              title={t(key)}
              onClick={() => setOpen(false)}
              className={({ isActive }) => cn('flex items-center gap-3 rounded-md px-3 py-2.5 text-sm hover:bg-white/10', isActive && 'bg-white/10 text-gold')}
            >
              <Icon size={18} className="shrink-0" />
              <span className={cn(collapsed && 'md:sr-only')}>{t(key)}</span>
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex min-h-16 flex-wrap items-center justify-between gap-2 border-b border-line bg-card px-4 py-2">
          <Button variant="ghost" className="w-10 px-0 md:invisible" aria-label={t('nav.menu')} onClick={() => setOpen(true)}>
            <Menu size={20} />
          </Button>
          {temple && (
            <select aria-label={t('temple.current')} value={temple.id} onChange={(e) => select(e.target.value)}
              className="h-10 max-w-64 min-w-0 flex-1 rounded-md border border-line bg-card px-2 text-sm sm:flex-none">
              {temples.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          )}
          <div className="flex items-center gap-2">
            <div className="hidden text-right text-sm leading-tight sm:block">
              <p className="font-medium">{user.fullName}</p>
              <p className="text-muted">{roleNames.map((r) => t(`role.${r}`)).join(', ')}</p>
            </div>
            <PreferenceControls />
            <Button variant="outline" onClick={() => { setError(false); logout().catch(() => setError(true)); }}>
              <LogOut size={16} />
              <span className="sr-only sm:not-sr-only">{t('auth.signOut')}</span>
            </Button>
          </div>
        </header>
        <main className="p-4 md:p-6">
          {error && <Alert>{t('error.generic')}</Alert>}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
