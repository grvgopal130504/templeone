import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { restartLoader } from '@/components/Loader';
import { api, refreshSession, setAccessToken, setSessionEndHandler } from '@/services/api';

const Auth = createContext(null);

export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, loading: true });

  useEffect(() => {
    setSessionEndHandler(() => setState({ user: null, loading: false }));
    refreshSession()
      .then((user) => setState({ user, loading: false }))
      .catch(() => setState({ user: null, loading: false }));
  }, []);

  const value = useMemo(
    () => ({
      ...state,
      async login(credentials) {
        const { data } = await api.post('/auth/login', credentials);
        setAccessToken(data.data.accessToken);
        restartLoader();
        setState({ user: data.data.user, loading: false });
      },
      async changePassword(values) {
        const { data } = await api.post('/auth/change-password', values);
        setAccessToken(data.data.accessToken);
        setState({ user: data.data.user, loading: false });
      },
      async logout() {
        // Stay signed in on screen if the server could not end the session.
        await api.post('/auth/logout');
        setAccessToken(null);
        setState({ user: null, loading: false });
      },
    }),
    [state],
  );
  return <Auth.Provider value={value}>{children}</Auth.Provider>;
}

export const useAuth = () => useContext(Auth);
