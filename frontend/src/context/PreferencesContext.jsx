import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import translations from './translations.json';

const LANGS = ['en', 'ta'];
const Preferences = createContext(null);

const read = (key, fallback) => {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
};
const write = (key, value) => {
  try { localStorage.setItem(key, value); } catch { /* preference is not remembered */ }
};

export function PreferencesProvider({ children }) {
  const [lang, setLang] = useState(() => read('nexora.lang', 'en'));
  const [theme, setTheme] = useState(() => read('nexora.theme', window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

  useEffect(() => { document.documentElement.lang = lang; write('nexora.lang', lang); }, [lang]);
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark'); write('nexora.theme', theme); }, [theme]);

  const t = useCallback((key) => translations[key]?.[Math.max(LANGS.indexOf(lang), 0)] ?? key, [lang]);
  const value = useMemo(() => ({ lang, setLang, theme, setTheme, t }), [lang, theme, t]);
  return <Preferences.Provider value={value}>{children}</Preferences.Provider>;
}

export const usePreferences = () => useContext(Preferences);
