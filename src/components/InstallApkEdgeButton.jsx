import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Minimize2, Smartphone, X } from 'lucide-react';
import { focusRing } from '../theme/theme';

const DISMISSED_KEY = 'kosakata_install_apk_dismissed';
const MINIMIZED_KEY = 'kosakata_install_apk_minimized';

const readFlag = (key) => {
  try { return sessionStorage.getItem(key) === '1'; } catch { return false; }
};

const writeFlag = (key, value) => {
  try { sessionStorage.setItem(key, value ? '1' : '0'); } catch { return; }
};

const isStandalone = () => {
  if (typeof window === 'undefined') return true;
  if (window.Capacitor?.isNativePlatform?.()) return true;
  if (window.navigator?.standalone) return true;
  return Boolean(window.matchMedia?.('(display-mode: standalone)')?.matches);
};

export default function InstallApkEdgeButton({
  side = 'right',
  theme,
  inactive = false,
  apkUrl = import.meta.env?.VITE_APK_DOWNLOAD_URL || '/downloads/kosakata-yuk.apk',
}) {
  const [hidden, setHidden] = useState(() => isStandalone() || readFlag(DISMISSED_KEY));
  const [minimized, setMinimized] = useState(() => readFlag(MINIMIZED_KEY));
  const [open, setOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const rootRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const media = window.matchMedia?.('(display-mode: standalone)');
    const syncVisibility = () => {
      if (isStandalone()) {
        setHidden(true);
        setOpen(false);
      } else if (!readFlag(DISMISSED_KEY)) {
        setHidden(false);
      }
    };
    const onInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setHidden(true);
      setOpen(false);
    };

    syncVisibility();
    if (media?.addEventListener) media.addEventListener('change', syncVisibility);
    else media?.addListener?.(syncVisibility);
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      if (media?.removeEventListener) media.removeEventListener('change', syncVisibility);
      else media?.removeListener?.(syncVisibility);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const downloadApk = useCallback(() => {
    const link = document.createElement('a');
    link.href = apkUrl;
    link.download = 'kosakata-yuk.apk';
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setOpen(false);
  }, [apkUrl]);

  const installPwa = async () => {
    if (!installPrompt) return;
    const prompt = installPrompt;
    setInstallPrompt(null);
    setOpen(false);
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch { return; }
  };

  const toggleMinimized = () => {
    const next = !minimized;
    setMinimized(next);
    writeFlag(MINIMIZED_KEY, next);
  };

  const hideForSession = () => {
    writeFlag(DISMISSED_KEY, true);
    setHidden(true);
    setOpen(false);
  };

  if (hidden || inactive) return null;

  const edgeClass = side === 'left' ? 'left-3 md:left-5' : 'right-3 md:right-5';
  const popoverAlign = side === 'left' ? 'left-0' : 'right-0';
  const panel = theme?.cardStatic || 'bg-white/90 border-[#e0e8e3] shadow-[0_8px_30px_rgba(52,76,67,0.08)]';
  const secondary = theme?.btnSecondary || 'bg-white/90 hover:bg-[#f2f6f4] text-[#3c4944] border-[#dfe7e2] shadow-sm';
  const primary = theme?.btnPrimary || 'bg-gradient-to-r from-[#4f7265] to-[#3f6255] text-white shadow-[0_8px_20px_rgba(63,98,85,0.25)]';

  return (
    <div
      ref={rootRef}
      className={`fixed z-40 bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] md:bottom-6 ${edgeClass} anim-fade-in`}
    >
      {open && (
        <div
          id="install-apk-popover"
          role="dialog"
          aria-label="Opsi pemasangan Kosakata Yuk"
          className={`absolute bottom-[calc(100%+0.6rem)] w-[min(19rem,calc(100vw-1.5rem))] p-3.5 rounded-2xl border backdrop-blur-sm anim-scale-in ${popoverAlign} ${panel}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`w-8 h-8 rounded-xl flex items-center justify-center ${theme?.chip || 'bg-[#e7efeb] text-[#3f6255]'}`}>
                <Smartphone className="w-4 h-4" strokeWidth={1.7} />
              </span>
              <div>
                <p className={`text-sm font-semibold ${theme?.titleText || 'text-[#1f2b27]'}`}>Pasang Kosakata Yuk</p>
                <p className={`text-[11px] ${theme?.subText || 'text-[#697972]'}`}>Versi Android atau aplikasi web.</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup"
              className={`p-1 rounded-lg ${theme?.subText || 'text-[#697972]'} hover:bg-black/5 ${focusRing}`}
            >
              <X className="w-4 h-4" strokeWidth={1.8} />
            </button>
          </div>

          <button
            type="button"
            onClick={downloadApk}
            className={`mt-3 w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 ${primary} ${focusRing}`}
          >
            <Download className="w-4 h-4" strokeWidth={1.8} />
            Unduh APK
          </button>

          {installPrompt && (
            <button
              type="button"
              onClick={installPwa}
              className={`mt-2 w-full px-3 py-2 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 ${secondary} ${focusRing}`}
            >
              <Smartphone className="w-4 h-4" strokeWidth={1.7} />
              Install aplikasi web
            </button>
          )}

          <ol className={`mt-3 space-y-1 text-[11px] leading-relaxed ${theme?.subText || 'text-[#697972]'}`}>
            <li>1. Unduh file APK lalu buka dari folder Downloads.</li>
            <li>2. Jika diminta, izinkan instal dari browser/files.</li>
            <li>3. Tekan pasang dan buka aplikasinya.</li>
          </ol>

          <div className={`mt-3 pt-2.5 border-t flex items-center justify-between gap-2 ${theme?.line || 'border-[#e5ece7]'}`}>
            <button type="button" onClick={toggleMinimized} className={`flex items-center gap-1 text-[11px] font-medium ${theme?.accentText || 'text-[#3f6557]'} ${focusRing}`}>
              <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.8} />
              {minimized ? 'Tampilkan label' : 'Perkecil'}
            </button>
            <button type="button" onClick={hideForSession} className={`text-[11px] font-medium ${theme?.subText || 'text-[#697972]'} ${focusRing}`}>
              Sembunyikan sesi ini
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Buka opsi pemasangan Kosakata Yuk"
        aria-expanded={open}
        aria-controls="install-apk-popover"
        className={`flex items-center justify-center gap-2 border backdrop-blur-sm transition-all duration-200 ${minimized ? 'w-11 h-11 rounded-full' : 'h-10 px-3.5 rounded-full'} ${primary} ${focusRing}`}
      >
        <Download className="w-4 h-4" strokeWidth={1.9} />
        {!minimized && <span className="text-xs font-semibold whitespace-nowrap">Install APK</span>}
      </button>
    </div>
  );
}
