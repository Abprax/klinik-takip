import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';

const isTauri = typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
const FIRST_CHECK_DELAY_MS = 5_000;
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

const formatMb = (bytes) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

export default function DesktopUpdater() {
  const [update, setUpdate] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [phase, setPhase] = useState('idle'); // idle | downloading | installing | error
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState('');
  const busyRef = useRef(false);

  const checkForUpdate = useCallback(async () => {
    if (!isTauri || busyRef.current) return;
    try {
      const { check } = await import('@tauri-apps/plugin-updater');
      const result = await check();
      if (result) {
        setUpdate(result);
        setDismissed(false);
      }
    } catch (err) {
      console.warn('Güncelleme kontrolü başarısız:', err);
    }
  }, []);

  useEffect(() => {
    if (!isTauri) return undefined;
    const first = setTimeout(checkForUpdate, FIRST_CHECK_DELAY_MS);
    const timer = setInterval(checkForUpdate, CHECK_INTERVAL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [checkForUpdate]);

  const handleInstall = async () => {
    if (!update || busyRef.current) return;
    busyRef.current = true;
    setError('');
    setPhase('downloading');
    setProgress({ done: 0, total: 0 });
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          setProgress({ done: 0, total: event.data?.contentLength || 0 });
        } else if (event.event === 'Progress') {
          setProgress((p) => ({ ...p, done: p.done + (event.data?.chunkLength || 0) }));
        } else if (event.event === 'Finished') {
          setPhase('installing');
        }
      });
      // Windows'ta kurulum programı uygulamayı kendisi kapatıp yeniden açar;
      // diğer platformlarda (veya kapanmadıysa) yeniden başlat.
      const { relaunch } = await import('@tauri-apps/plugin-process');
      await relaunch();
    } catch (err) {
      console.error('Güncelleme kurulamadı:', err);
      setError(String(err?.message || err || 'Bilinmeyen hata'));
      setPhase('error');
      busyRef.current = false;
    }
  };

  if (!isTauri || !update || dismissed) return null;

  const percent =
    progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : null;
  const busy = phase === 'downloading' || phase === 'installing';

  return (
    <div className="fixed bottom-4 left-4 z-[200] w-[min(22rem,calc(100vw-2rem))] bg-white border border-teal-200 rounded-2xl shadow-lg p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="shrink-0 w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
          <Download className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-800">Yeni sürüm hazır: v{update.version}</p>
          <p className="text-xs text-slate-500">
            Kullandığınız sürüm: v{update.currentVersion}
          </p>
        </div>
        {!busy && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
            aria-label="Sonra hatırlat"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {phase === 'downloading' && (
        <div className="space-y-1">
          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-teal-600 transition-all"
              style={{ width: `${percent ?? 15}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-500">
            İndiriliyor… {percent !== null ? `%${percent}` : formatMb(progress.done)}
          </p>
        </div>
      )}
      {phase === 'installing' && (
        <p className="text-xs text-slate-600">
          Kuruluyor… Uygulama birkaç saniye içinde kapanıp yeni sürümle açılacak.
        </p>
      )}
      {phase === 'error' && (
        <p className="text-xs text-rose-700 break-words">Güncelleme kurulamadı: {error}</p>
      )}

      {!busy && (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleInstall}
            className="flex-1 inline-flex items-center justify-center gap-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold py-2 rounded-xl transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {phase === 'error' ? 'Tekrar Dene' : 'Şimdi Güncelle'}
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
          >
            Sonra
          </button>
        </div>
      )}
    </div>
  );
}
