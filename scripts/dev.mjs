import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';

// Deteksi port terpakai lewat percobaan koneksi. Di Windows, bind() bisa
// berhasil walau port sudah dipakai (SO_REUSEADDR), jadi connect lebih andal.
function isPortFree(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    let settled = false;
    const finish = (free) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(free);
    };
    socket.setTimeout(800);
    socket.once('connect', () => finish(false));
    socket.once('timeout', () => finish(true));
    socket.once('error', () => finish(true));
  });
}

// Cari port backend yang bebas mulai dari PORT (default 5000) agar dev tidak
// gagal hanya karena ada server lama masih berjalan.
async function pickBackendPort(startPort, attempts = 20) {
  for (let i = 0; i < attempts; i += 1) {
    const candidate = startPort + i;
    if (await isPortFree(candidate)) return candidate;
    console.warn(`[dev] Port ${candidate} sedang dipakai, mencoba port berikutnya...`);
  }
  return null;
}

const basePort = Number(process.env.PORT) || 5000;
const backendPort = await pickBackendPort(basePort);

if (!backendPort) {
  console.error(`[dev] Tidak ada port bebas di rentang ${basePort}-${basePort + 19}. Tutup aplikasi lain lalu coba lagi.`);
  process.exit(1);
}
if (backendPort !== basePort) {
  console.warn(`[dev] Backend memakai port ${backendPort} (port ${basePort} sudah dipakai).`);
}

// 1. Backend: jalankan langsung dengan binary node yang aktif (process.execPath)
const serverScript = path.resolve(projectRoot, 'server.cjs');
const server = spawn(process.execPath, [serverScript], {
  stdio: 'inherit',
  cwd: projectRoot,
  shell: false,
  env: { ...process.env, PORT: String(backendPort), DEV_BACKEND_PORT: String(backendPort) },
});

server.on('error', (err) => {
  console.error('[dev] Gagal menjalankan server backend:', err.message);
});

// 2. Frontend: jalankan Vite lewat binary node yang aktif (aman untuk path dengan spasi)
//    PORT diteruskan supaya proxy /api di vite.config.js menunjuk backend yang sama.
const viteScript = path.resolve(projectRoot, 'node_modules', 'vite', 'bin', 'vite.js');
const vite = spawn(process.execPath, [viteScript], {
  stdio: 'inherit',
  cwd: projectRoot,
  shell: false,
  env: { ...process.env, PORT: String(backendPort), DEV_BACKEND_PORT: String(backendPort) },
});

vite.on('error', (err) => {
  console.error('[dev] Gagal menjalankan Vite:', err.message);
});

let exiting = false;
function shutdown(code = 0) {
  if (exiting) return;
  exiting = true;

  const killChild = (child) => {
    if (!child || child.killed || !child.pid) return;
    try {
      if (isWin) {
        spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { shell: false });
      } else {
        child.kill('SIGTERM');
      }
    } catch {}
  };

  killChild(server);
  killChild(vite);
  setTimeout(() => process.exit(code), 300);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

server.on('exit', (code) => {
  if (!exiting && code !== null && code !== 0) {
    console.error(`[dev] backend exited with code ${code}`);
    shutdown(code);
  }
});

vite.on('exit', (code) => {
  if (!exiting && code !== null && code !== 0) {
    console.error(`[dev] vite exited with code ${code}`);
    shutdown(code);
  }
});
