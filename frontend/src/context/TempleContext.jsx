import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '@/services/api';

const Temples = createContext(null);
const KEY = 'nexora.temple';

export function TempleProvider({ children }) {
  const [state, setState] = useState({ temples: [], loading: true, failed: false });
  const [selected, setSelected] = useState(() => { try { return localStorage.getItem(KEY); } catch { return null; } });

  const reload = useCallback(
    () => api.get('/temples')
      .then((res) => setState({ temples: res.data.data, loading: false, failed: false }))
      .catch(() => setState((s) => ({ ...s, loading: false, failed: true }))),
    [],
  );
  useEffect(() => { reload(); }, [reload]);

  const select = useCallback((id) => {
    setSelected(id);
    try { localStorage.setItem(KEY, id); } catch { /* not remembered */ }
  }, []);

  const value = useMemo(() => {
    const temple = state.temples.find((x) => x.id === selected) ?? state.temples[0] ?? null;
    // UI hint only: the server enforces every permission.
    return { ...state, temple, select, reload, can: (p) => Boolean(temple?.permissions.includes(p)) };
  }, [state, selected, select, reload]);

  return <Temples.Provider value={value}>{children}</Temples.Provider>;
}

export const useTemples = () => useContext(Temples);
