export const API_BASE = (() => {
  const envBase = String(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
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
const PUBLIC_API_PATHS = ['/api/login', '/api/register'];

const jwtExpired = (token) => {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' && Date.now() >= payload.exp * 1000;
  } catch {
    return true;
  }
};

export async function api(path, { method = 'GET', body, jwt, timeoutMs = 12000 } = {}) {
  if (!jwt && !PUBLIC_API_PATHS.includes(path)) return null;
  if (jwt && jwtExpired(jwt)) {
    LS.del('kosakata_session');
    window.dispatchEvent(new CustomEvent('kosakata:unauthorized'));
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
      LS.del('kosakata_session');
      window.dispatchEvent(new CustomEvent('kosakata:unauthorized'));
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
