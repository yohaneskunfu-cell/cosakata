export const API_BASE = (() => {
  const envBase = String(import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');
  if (envBase) return envBase;
  if (typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()) {
    return 'http://10.0.2.2:5000';
  }
  return '';
})();

const hashApiBase = (value) => {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) hash = ((hash * 31) + value.charCodeAt(i)) | 0;
  return (hash >>> 0).toString(36);
};
const STORAGE_PREFIX = API_BASE ? `api_${hashApiBase(API_BASE)}:` : '';
export const storageKey = (key) => STORAGE_PREFIX + key;
export const storageKeyName = (key) => typeof key === 'string' && key.startsWith(STORAGE_PREFIX)
  ? key.slice(STORAGE_PREFIX.length)
  : null;

export const LS = {
  get(key, fallback) {
    try {
      const value = localStorage.getItem(storageKey(key));
      return value ? JSON.parse(value) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try { localStorage.setItem(storageKey(key), JSON.stringify(value)); } catch { /* ignore */ }
  },
  del(key) {
    try { localStorage.removeItem(storageKey(key)); } catch { /* ignore */ }
  },
};

export const apiUrl = (path) => API_BASE + path;
const PUBLIC_API_PATHS = ['/api/login', '/api/register'];
const invalidatedJwts = new Set();
const unauthorizedResult = () => ({ ok: false, status: 401, data: { error: 'Sesi berakhir. Silakan masuk lagi.', code: 'AUTH_REQUIRED' } });

export const isAuthFailure = (result) => result?.status === 401;
export const isRetryableStatus = (status) => status === 0 || status === 503 || (status >= 500 && status <= 599);
export const clearInvalidatedJwt = (jwt) => {
  if (jwt) invalidatedJwts.delete(jwt);
};

const getJwtPayload = (token) => {
  try {
    const raw = String(token).split('.')[1] || '';
    const base64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4)));
  } catch {
    return null;
  }
};

export const isJwtExpired = (token) => {
  const payload = getJwtPayload(token);
  return !payload || (typeof payload.exp === 'number' && Date.now() >= payload.exp * 1000);
};

export const isLegacyJwt = (token) => {
  const payload = getJwtPayload(token);
  return !payload || typeof payload.jti !== 'string' || typeof payload.ver !== 'number';
};

const dispatchUnauthorized = (jwt) => {
  if (!jwt) return;
  invalidatedJwts.add(jwt);
  window.dispatchEvent(new CustomEvent('kosakata:unauthorized', { detail: { jwt } }));
};

export async function api(path, { method = 'GET', body, jwt, timeoutMs = 12000, suppressUnauthorized = false, allowInvalidated = false } = {}) {
  const publicPath = PUBLIC_API_PATHS.includes(path.split('?')[0]);
  if (!jwt && !publicPath) return null;
  if (jwt && !allowInvalidated && invalidatedJwts.has(jwt)) return unauthorizedResult();
  if (jwt && isJwtExpired(jwt)) {
    if (!suppressUnauthorized) dispatchUnauthorized(jwt);
    return unauthorizedResult();
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(apiUrl(path), {
      method,
      headers: { 'Content-Type': 'application/json', ...(jwt ? { Authorization: 'Bearer ' + jwt } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const data = (res.headers.get('content-type') || '').includes('application/json')
      ? await res.json().catch(() => null)
      : null;
    if (res.status === 401 && jwt) {
      invalidatedJwts.add(jwt);
      if (!suppressUnauthorized) dispatchUnauthorized(jwt);
    }
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    return { ok: false, status: 0, data: null, error: err?.name || 'network_error' };
  } finally {
    clearTimeout(timer);
  }
}

export const stripSecret = (user) => {
  if (!user || typeof user !== 'object') return user;
  const { password, passwordHash, token, ...safe } = user;
  void password;
  void passwordHash;
  void token;
  return safe;
};
