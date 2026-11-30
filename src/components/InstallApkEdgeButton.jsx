import { useCallback, useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import { focusRing } from '../theme/theme';

const DISMISSED_KEY = 'kosakata_install_apk_dismissed';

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
  apkUrl = import.meta.env?.VITE_APK_DOWNLOAD_URL || '/downloads/kosakata-yuk.apk',
}) {
  const [hidden, setHidden] = useState(() => isStandalone() || readFlag(DISMISSED_KEY));

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const media = window.matchMedia?.('(display-mode: standalone)');
    const syncVisibility = () => {
      if (isStandalone()) setHidden(true);
      else if (!readFlag(DISMISSED_KEY)) setHidden(false);
    };
    const onInstalled = () => setHidden(true);

    syncVisibility();
    if (media?.addEventListener) media.addEventListener('change', syncVisibility);
    else media?.addListener?.(syncVisibility);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      if (media?.removeEventListener) media.removeEventListener('change', syncVisibility);
      else media?.removeListener?.(syncVisibility);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const downloadApk = useCallback(() => {
    const link = document.createElement('a');
    link.href = apkUrl;
    link.download = 'kosakata-yuk.apk';
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
  }, [apkUrl]);

  const hideForSession = () => {
    writeFlag(DISMISSED_KEY, true);
    setHidden(true);
  };

  if (hidden) return null;

  const edgeClass = side === 'left' ? 'left-3 md:left-5' : 'right-3 md:right-5';
  const primary = theme?.btnPrimary || 'bg-gradient-to-r from-[#4f7265] to-[#3f6255] text-white shadow-[0_8px_20px_rgba(63,98,85,0.25)]';

  return (
    <div
      className={`fixed z-40 bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] md:bottom-6 ${edgeClass} anim-fade-in`}
    >
      <div className={`flex items-center gap-1 h-10 pl-3.5 pr-1.5 rounded-full border backdrop-blur-sm ${primary}`}>
        <button
          type="button"
          onClick={downloadApk}
          aria-label="Unduh APK Kosakata Yuk"
          className={`flex items-center gap-2 h-full ${focusRing}`}
        >
          <Download className="w-4 h-4" strokeWidth={1.9} />
          <span className="text-xs font-semibold whitespace-nowrap">Install APK</span>
        </button>
        <button
          type="button"
          onClick={hideForSession}
          aria-label="Sembunyikan tombol instal untuk sesi ini"
          className={`w-7 h-7 rounded-full flex items-center justify-center text-white/75 hover:text-white hover:bg-white/15 transition ${focusRing}`}
        >
          <X className="w-3.5 h-3.5" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
