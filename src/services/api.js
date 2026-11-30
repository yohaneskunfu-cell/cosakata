export const API_BASE = (() => {
  const envBase = String(import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');
  if (envBase) return envBase;
  if (typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()) {
    return 'http://10.0.2.2:5000';
  }
  return '';
})();

export const LS = {
  get(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
  },
  del(key) {
    try { localStorage.removeItem(key); } catch { /* ignore */ }
  },
};

export const apiUrl = (path) => API_BASE + path;
const PUBLIC_API_PATHS = ['/api/login', '/api/register', '/api/chat', '/api/asisten-kosakata'];
const invalidatedJwts = new Set();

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

const isCurrentJwt = (token) => {
  try { return LS.get('kosakata_session', null)?.jwt === token; } catch { return false; }
};

const dispatchUnauthorized = (jwt) => {
  if (!jwt) return;
  invalidatedJwts.add(jwt);
  if (!isCurrentJwt(jwt)) return;
  LS.del('kosakata_session');
  window.dispatchEvent(new CustomEvent('kosakata:unauthorized', { detail: { jwt } }));
};

export async function api(path, { method = 'GET', body, jwt, timeoutMs = 12000, suppressUnauthorized = false } = {}) {
  const publicPath = PUBLIC_API_PATHS.includes(path.split('?')[0]);
  if (!jwt && !publicPath) return null;
  if (jwt && invalidatedJwts.has(jwt)) return null;
  if (jwt && isJwtExpired(jwt)) {
    if (!suppressUnauthorized) dispatchUnauthorized(jwt);
    return null;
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
  const { password, passwordHash, ...safe } = user;
  void password;
  void passwordHash;
  return safe;
};
