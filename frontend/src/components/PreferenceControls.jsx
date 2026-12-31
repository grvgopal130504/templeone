import { useEffect, useRef, useState } from 'react';
import { Moon, Palette, Sun } from 'lucide-react';
import { ACCENTS } from '@/context/accents';
import { usePreferences } from '@/context/PreferencesContext';
import { cn } from '@/utils/cn';

const iconButton = 'inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted hover:bg-fg/5 hover:text-fg';

function ThemePicker({ up }) {
  const { t, accent, setAccent } = usePreferences();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button type="button" className={cn(iconButton, open && 'bg-fg/5')} aria-label={t('theme.choose')} title={t('theme.choose')} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Palette size={18} className="text-brand-700" />
      </button>
      {open && (
        <div role="menu" aria-label={t('theme.choose')} className={cn('nx-pop absolute z-40 max-h-80 w-56 max-w-[80vw] overflow-y-auto rounded-2xl border border-line bg-card p-1.5 text-fg shadow-pop', up ? '-right-12 bottom-full mb-2' : 'right-0 mt-2')}>
          {ACCENTS.map((a) => (
            <button
              key={a.id}
              type="button"
              role="menuitemradio"
              aria-checked={accent === a.id}
              onClick={() => { setAccent(a.id); setOpen(false); }}
              className={cn('flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left text-[13px]', accent === a.id ? 'bg-brand-100 font-medium' : 'hover:bg-fg/5')}
            >
              <span aria-hidden className="h-4 w-4 shrink-0 rounded-full" style={{ background: a.swatch }} />
              <span className="truncate">{t(`theme.${a.id}`)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function PreferenceControls({ up }) {
  const { lang, setLang, theme, setTheme, t } = usePreferences();
  const dark = theme === 'dark';
  return (
    <div className="flex items-center gap-1">
      <select
        aria-label={t('common.language')}
        value={lang}
        onChange={(e) => setLang(e.target.value)}
        className="h-9 rounded-xl border border-line bg-card px-2 text-sm text-fg"
      >
        <option value="en">English</option>
        <option value="ta">தமிழ்</option>
      </select>
      <button type="button" className={iconButton} aria-label={t(dark ? 'common.lightMode' : 'common.darkMode')} onClick={() => setTheme(dark ? 'light' : 'dark')}>
        {dark ? <Sun size={18} className="fill-current" /> : <Moon size={18} className="fill-current" />}
      </button>
      <ThemePicker up={up} />
    </div>
  );
}
