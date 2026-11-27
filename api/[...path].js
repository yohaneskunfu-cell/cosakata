import app from '../server.cjs';

export default function handler(req, res) {
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      let pathname = parsed.pathname;

      // Bersihkan kemungkinan multiple prefix /api/api...
      while (pathname.startsWith('/api/api')) {
        pathname = pathname.replace(/^\/api\/api/, '/api');
      }

      // Pastikan selalu diawali /api untuk Express routing
      if (!pathname.startsWith('/api')) {
        pathname = '/api' + (pathname.startsWith('/') ? '' : '/') + pathname;
      }

      req.url = pathname + parsed.search;
    } catch {
      // Fallback jika parsing URL gagal
      if (!req.url.startsWith('/api')) {
        req.url = '/api' + (req.url.startsWith('/') ? '' : '/') + req.url;
      }
    }
  }

  const expressApp = app?.default || app;
  return expressApp(req, res);
}
