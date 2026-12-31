import axios from 'axios';

export const api = axios.create({ baseURL: '/api/v1', withCredentials: true });

let accessToken = null; // memory only, never in browser storage
let onSessionEnd = () => {};
export const setSessionEndHandler = (fn) => { onSessionEnd = fn; };
export const setAccessToken = (token) => { accessToken = token; };

let pending = null;
// The refresh token rotates, so only one refresh may run at a time, across tabs too.
export function refreshSession() {
  const run = async () => {
    const { data } = await api.post('/auth/refresh');
    accessToken = data.data.accessToken;
    return data.data.user;
  };
  pending ??= (navigator.locks ? navigator.locks.request('nexora-refresh', run) : run()).finally(() => { pending = null; });
  return pending;
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(undefined, async (error) => {
  const { config, response } = error;
  if (response?.status !== 401 || config.retried || /^\/auth\/(login|refresh|logout)/.test(config.url)) throw error;
  try {
    await refreshSession();
  } catch {
    accessToken = null;
    onSessionEnd();
    throw error;
  }
  return api({ ...config, retried: true });
});

const KNOWN = [
  'INVALID_CREDENTIALS', 'RATE_LIMITED', 'INVALID_RESET_TOKEN', 'FORBIDDEN', 'NOT_FOUND', 'DUPLICATE',
  'VALIDATION_ERROR', 'WRONG_PASSWORD', 'EMAIL_UNAVAILABLE', 'BAD_UPLOAD', 'IMPORT_INVALID', 'TEMPLE_INACTIVE',
  'IDEMPOTENCY_CONFLICT', 'DUPLICATE_REFERENCE', 'YEAR_CLOSED', 'INVALID_STATE', 'SAME_PERSON', 'SEAL_USED', 'SESSION_OPEN', 'SLIP_REQUIRED', 'PDF_UNAVAILABLE', 'PASSWORD_CHANGE_REQUIRED', 'NOT_RECONCILED', 'YEAR_PENDING', 'YEAR_CLOSED', 'SAME_PERSON', 'FESTIVAL_CLOSED', 'EXPENSES_PENDING', 'ACCOUNT_HAS_BALANCE', 'ACCOUNT_IN_DRAFT', 'TIE', 'DUES_PENDING', 'OVERPAYMENT', 'DUPLICATE_BILL', 'CONFLICT',
];
export const errorKey = (error) => {
  const code = error.response?.data?.error?.code;
  return KNOWN.includes(code) ? `error.${code}` : 'error.generic';
};
export const errorDetails = (error) => error.response?.data?.error?.details ?? [];

/** Saves a protected file: a plain link could not send the access token. */
export async function download(url, name, params) {
  const { data } = await api.get(url, { responseType: 'blob', params });
  const href = URL.createObjectURL(data);
  const link = Object.assign(document.createElement('a'), { href, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

/** Opens the browser's print dialog for a protected PDF. */
export async function printPdf(url) {
  const { data } = await api.get(url, { responseType: 'blob' });
  const frame = Object.assign(document.createElement('iframe'), { src: URL.createObjectURL(data) });
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.onload = () => frame.contentWindow.print();
  document.body.append(frame);
  setTimeout(() => { URL.revokeObjectURL(frame.src); frame.remove(); }, 120_000);
}
