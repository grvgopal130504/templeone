import { Activity, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Routes, useLocation, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Pin, Settings, X, XSquare } from 'lucide-react';
import { Button } from '@/components/ui';
import { Modal } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { pageRoutes } from '@/routes/pages';
import { cn } from '@/utils/cn';

// Browser-style tabs: every page opened stays open, with its filters and scroll position, until its tab is closed.
export const TABS_KEY = 'nexora.tabs';
const LIMIT_KEY = 'nexora.tabLimit';
const MAX = 10;
const HOME = { key: '/', path: '/' };

const readLimit = () => {
  const n = Number(localStorage.getItem(LIMIT_KEY));
  return Number.isInteger(n) && n >= 1 && n <= MAX ? n : MAX;
};
/** Open tabs survive a refresh, but never pass to another account. */
const readTabs = (userId) => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(TABS_KEY));
    if (saved?.userId === userId) return saved.tabs;
  } catch { /* start fresh */ }
  return [HOME];
};

/**
 * `entryFor(pathname, search)` gives the menu entry of a page as { key, label, icon }, or null
 * for an address that is not a page.
 */
export function useWorkspaceTabs(entryFor) {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [tabs, setTabs] = useState(() => readTabs(user.id));
  const [limit, setLimit] = useState(readLimit);
  const [full, setFull] = useState(false);
  const previous = useRef('/');

  const path = location.pathname + location.search;
  const activeKey = entryFor(location.pathname, location.search)?.key ?? null;
  const known = tabs.some((x) => x.key === activeKey);
  // The dashboard is pinned and does not count towards the limit.
  const blocked = Boolean(activeKey) && !known && tabs.length - 1 >= limit;

  useEffect(() => {
    if (!activeKey) return;
    if (blocked) {
      setFull(true);
      navigate(previous.current, { replace: true });
      return;
    }
    previous.current = path;
    setTabs((list) => (list.some((x) => x.key === activeKey)
      ? list.map((x) => (x.key === activeKey ? { key: activeKey, path } : x))
      : [...list, { key: activeKey, path }]));
  }, [activeKey, path, blocked, navigate]);

  useEffect(() => {
    try { sessionStorage.setItem(TABS_KEY, JSON.stringify({ userId: user.id, tabs })); } catch { /* not remembered */ }
  }, [tabs, user.id]);

  const close = (key) => {
    const index = tabs.findIndex((x) => x.key === key);
    const left = tabs.filter((x) => x.key !== key);
    setTabs(left);
    if (key === activeKey) {
      const next = left[index] ?? left[index - 1] ?? HOME;
      previous.current = next.path;
      navigate(next.path);
    }
  };
  const closeAll = () => {
    setTabs([HOME]);
    previous.current = '/';
    navigate('/');
  };
  const saveLimit = (n) => {
    setLimit(n);
    try { localStorage.setItem(LIMIT_KEY, String(n)); } catch { /* not remembered */ }
  };

  // The page on screen may not be in the list yet on the render that opens it.
  const pages = blocked || !activeKey || known ? tabs : [...tabs, { key: activeKey, path }];
  return { tabs, pages, activeKey, limit, full, setFull, close, closeAll, saveLimit };
}

/** One mounted copy of the pages per tab; all but the active one are hidden. */
export function TabPages({ pages, activeKey }) {
  const location = useLocation();
  // A restored tab is loaded only when it is first looked at.
  const seen = useRef(new Set());
  if (activeKey) seen.current.add(activeKey);
  // Redirects and unknown addresses have no tab of their own.
  if (!activeKey) return <Routes>{pageRoutes}</Routes>;
  return pages.filter((x) => seen.current.has(x.key)).map((x) => (
    <Activity key={x.key} mode={x.key === activeKey ? 'visible' : 'hidden'}>
      <div className="nx-rise">
        <Routes location={x.key === activeKey ? location : x.path}>{pageRoutes}</Routes>
      </div>
    </Activity>
  ));
}

const iconButton = 'inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center self-center rounded-lg text-muted hover:bg-fg/5 hover:text-fg disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent pointer-coarse:h-10 pointer-coarse:w-10';

export function TabStrip({ workspace, entryFor }) {
  const { t } = usePreferences();
  const navigate = useNavigate();
  const { tabs, activeKey, limit, full, setFull, close, closeAll, saveLimit } = workspace;
  const list = useRef(null);
  const [more, setMore] = useState({ left: false, right: false });
  const [draft, setDraft] = useState(null);

  const measure = () => {
    const el = list.current;
    if (el) setMore({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
  };
  useLayoutEffect(() => {
    list.current?.querySelector('[aria-current=page]')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [tabs.length, activeKey]);

  const scroll = (by) => list.current?.scrollBy({ left: by, behavior: 'smooth' });

  return (
    <nav aria-label={t('tabs.open')} className="flex shrink-0 items-stretch gap-1 border-b border-line bg-card px-2">
      <button type="button" className={cn(iconButton, 'max-sm:hidden')} aria-label={t('tabs.left')} disabled={!more.left} onClick={() => scroll(-200)}><ChevronLeft size={16} /></button>
      <ul ref={list} onScroll={measure} className="no-scrollbar flex min-w-0 flex-1 items-end gap-1 overflow-x-auto pt-1.5">
        {tabs.map((tab) => {
          const entry = entryFor(...tab.path.split(/(?=\?)/));
          if (!entry) return null;
          const active = tab.key === activeKey;
          const pinned = tab.key === '/';
          const Icon = entry.icon;
          return (
            <li key={tab.key}
              onAuxClick={(e) => { if (e.button === 1 && !pinned) close(tab.key); }}
              className={cn('relative flex shrink-0 items-center rounded-t-xl border border-b-0 text-xs transition-colors',
                active ? 'border-line bg-bg font-semibold text-brand-700 shadow-[inset_0_3px_0_rgb(var(--c-brand-500))]' : 'border-transparent bg-fg/5 text-muted hover:bg-fg/10 hover:text-fg')}>
              <button type="button" aria-current={active ? 'page' : undefined} onClick={() => navigate(tab.path)}
                className={cn('flex cursor-pointer items-center gap-1.5 py-2 pl-3 pointer-coarse:py-2.5', pinned ? 'pr-3' : 'pr-1.5')}>
                <Icon size={14} aria-hidden />
                {pinned && <Pin size={11} aria-hidden className="rotate-45" />}
                <span id={`tab-name-${tab.key}`} className="max-w-40 truncate whitespace-nowrap">{entry.label}</span>
              </button>
              {!pinned && (
                <button type="button" aria-label={t('tabs.close')} aria-describedby={`tab-name-${tab.key}`} onClick={() => close(tab.key)}
                  className="mr-1.5 inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full hover:bg-fg/10 pointer-coarse:h-8 pointer-coarse:w-8">
                  <X size={12} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <button type="button" className={cn(iconButton, 'max-sm:hidden')} aria-label={t('tabs.right')} disabled={!more.right} onClick={() => scroll(200)}><ChevronRight size={16} /></button>
      <span aria-hidden className="mx-1 h-5 w-px self-center bg-line" />
      <button type="button" className={iconButton} aria-label={t('tabs.closeAll')} title={t('tabs.closeAll')} disabled={tabs.length < 2} onClick={closeAll}><XSquare size={16} /></button>
      <button type="button" className={iconButton} aria-label={t('tabs.settings')} title={t('tabs.settings')} onClick={() => setDraft(limit)}><Settings size={16} /></button>

      {draft !== null && (
        <Modal title={t('tabs.settings')} onClose={() => setDraft(null)}>
          <p className="text-sm text-muted">{t('tabs.help')}</p>
          <label className="block text-sm font-medium">
            <span className="flex items-center justify-between">{t('tabs.max')}<output className="rounded-full bg-brand-50 px-3 py-0.5 font-bold text-brand-700">{draft}</output></span>
            <input type="range" min={1} max={MAX} step={1} value={draft} onChange={(e) => setDraft(Number(e.target.value))}
              className="mt-3 w-full accent-[rgb(var(--c-brand-600))]" />
          </label>
          <div aria-hidden className="flex justify-between px-1 text-xs text-muted">
            {Array.from({ length: MAX }, (_, i) => <span key={i}>{i + 1}</span>)}
          </div>
          <p className="text-xs text-muted">{t('tabs.openNow')}: {tabs.length - 1} · {t('tabs.saved')}: {limit}</p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDraft(null)}>{t('common.cancel')}</Button>
            <Button disabled={draft === limit} onClick={() => { saveLimit(draft); setDraft(null); }}>{t('common.save')}</Button>
          </div>
        </Modal>
      )}
      {full && (
        <Modal title={t('tabs.limitTitle')} onClose={() => setFull(false)}>
          <p className="text-sm">{t('tabs.limitText')} ({limit})</p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => { setFull(false); setDraft(limit); }}>{t('tabs.settings')}</Button>
            <Button data-autofocus onClick={() => setFull(false)}>{t('common.close')}</Button>
          </div>
        </Modal>
      )}
    </nav>
  );
}
