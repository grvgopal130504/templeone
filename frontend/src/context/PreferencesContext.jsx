import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ACCENTS, DEFAULT_ACCENT } from './accents';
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

  // Saved only when someone picks a colour, so changing the default reaches everyone who never did.
  // The key is new because the old one (nexora.accent) stored the previous default on every visit.
  const [accent, setAccentState] = useState(() => { const saved = read('nexora.color', DEFAULT_ACCENT); return ACCENTS.some((a) => a.id === saved) ? saved : DEFAULT_ACCENT; });
  const setAccent = useCallback((id) => { setAccentState(id); write('nexora.color', id); }, []);

  useEffect(() => { document.documentElement.dataset.accent = accent; }, [accent]);
  useEffect(() => { document.documentElement.lang = lang; write('nexora.lang', lang); }, [lang]);
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark'); write('nexora.theme', theme); }, [theme]);

  const t = useCallback((key) => translations[key]?.[Math.max(LANGS.indexOf(lang), 0)] ?? key, [lang]);
  const value = useMemo(() => ({ lang, setLang, theme, setTheme, accent, setAccent, t }), [lang, theme, accent, setAccent, t]);
  return <Preferences.Provider value={value}>{children}</Preferences.Provider>;
}

export const usePreferences = () => useContext(Preferences);
