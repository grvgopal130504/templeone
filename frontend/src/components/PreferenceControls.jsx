import { Moon, Sun } from 'lucide-react';
import { usePreferences } from '@/context/PreferencesContext';
import { Button } from './ui';

export default function PreferenceControls() {
  const { lang, setLang, theme, setTheme, t } = usePreferences();
  const dark = theme === 'dark';
  return (
    <div className="flex items-center gap-2">
      <select
        aria-label={t('common.language')}
        value={lang}
        onChange={(e) => setLang(e.target.value)}
        className="h-10 rounded-md border border-line bg-card px-2 text-sm"
      >
        <option value="en">English</option>
        <option value="ta">தமிழ்</option>
      </select>
      <Button variant="outline" className="w-10 px-0" aria-label={t(dark ? 'common.lightMode' : 'common.darkMode')} onClick={() => setTheme(dark ? 'light' : 'dark')}>
        {dark ? <Sun size={18} /> : <Moon size={18} />}
      </Button>
    </div>
  );
}
