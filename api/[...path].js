import app from '../server.cjs';

const expressApp = app?.default || app;

export default function handler(req, res) {
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      let pathname = parsed.pathname;

      // Rewrite di vercel.json mengirim path asli lewat ?__path= agar tetap
      // terbaca walau Vercel mengganti req.url dengan path tujuan.
      const splat = parsed.searchParams.get('__path');
      if (splat) {
        pathname = '/api/' + splat.replace(/^\/+/, '');
        parsed.searchParams.delete('__path');
      }

      // Bersihkan kemungkinan multiple prefix /api/api...
      while (pathname.startsWith('/api/api')) {
        pathname = pathname.replace(/^\/api\/api/, '/api');
      }

      // Pastikan selalu diawali /api untuk Express routing
      if (!pathname.startsWith('/api')) {
        pathname = '/api' + (pathname.startsWith('/') ? '' : '/') + pathname;
      }

      const search = parsed.searchParams.toString();
      req.url = pathname + (search ? '?' + search : '');
    } catch {
      // Fallback jika parsing URL gagal
      if (!req.url.startsWith('/api')) {
        req.url = '/api' + (req.url.startsWith('/') ? '' : '/') + req.url;
      }
    }
  }

  return expressApp(req, res);
}
