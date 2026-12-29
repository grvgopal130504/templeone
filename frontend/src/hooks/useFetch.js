import { useCallback, useEffect, useState } from 'react';
import { api, errorKey } from '@/services/api';

/** GET `url`; a stale reply never overwrites a newer one. */
export function useFetch(url, params) {
  const [state, setState] = useState({ data: null, meta: null, error: null });
  const [version, setVersion] = useState(0);
  const query = JSON.stringify(params ?? {});

  useEffect(() => {
    if (!url) return undefined;
    let current = true;
    api.get(url, { params: JSON.parse(query) })
      .then((res) => current && setState({ data: res.data.data, meta: res.data.meta, error: null }))
      .catch((error) => current && setState({ data: null, meta: null, error: errorKey(error) }));
    return () => { current = false; };
  }, [url, query, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { ...state, reload };
}
