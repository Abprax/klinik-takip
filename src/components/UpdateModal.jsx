import { useEffect, useState } from 'react';
import { DownloadCloud, RefreshCw, ShieldAlert, Sparkles, X } from 'lucide-react';
import {
  canInstallPackages,
  downloadAndInstallApk,
  installDesktopUpdate,
  openInstallPermissionSettings,
} from '../lib/updater';

function formatBytesMB(bytes) {
  const b = Number(bytes) || 0;
  if (b <= 0) return '';
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

export default function UpdateModal({ open, updateInfo, onClose, showToast }) {
  const [downloading, setDownloading] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [permissionNeeded, setPermissionNeeded] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setDownloading(false);
    setInstalling(false);
    setProgress(0);
    setDownloadedBytes(0);
    setTotalBytes(0);
    setPermissionNeeded(false);
    setErrorMsg('');
  }, [open, updateInfo]);

  if (!open || !updateInfo?.latest) return null;

  const { currentVersion, latest, platform } = updateInfo;
  const isDesktop = platform === 'desktop';
  const isAndroid = platform === 'android';
  const busy = downloading || installing;

  const handleProgress = (ev) => {
    setProgress(Number(ev?.progress) || 0);
    setDownloadedBytes(Number(ev?.downloadedBytes) || 0);
    setTotalBytes(Number(ev?.totalBytes) || 0);
  };

  const startUpdate = async () => {
    setErrorMsg('');
    setProgress(0);
    setDownloadedBytes(0);
    setTotalBytes(0);

    if (isDesktop) {
      if (!updateInfo?.tauriUpdate) {
        setErrorMsg('Masaüstü güncelleme bilgisi bulunamadı.');
        return;
      }
      setDownloading(true);
      setInstalling(false);
      try {
        await installDesktopUpdate(updateInfo.tauriUpdate, {
          onProgress: handleProgress,
          onInstalling: () => {
            setDownloading(false);
            setInstalling(true);
          },
        });
      } catch (err) {
        setErrorMsg(String(err?.message || err || 'Güncelleme kurulamadı.'));
      } finally {
        setDownloading(false);
        setInstalling(false);
      }
      return;
    }

    if (isAndroid) {
      if (!latest?.apkUrl) {
        setErrorMsg('İndirme bağlantısı bulunamadı.');
        return;
      }
      setDownloading(true);
      try {
        const allowed = await canInstallPackages();
        if (!allowed) {
          setPermissionNeeded(true);
          setDownloading(false);
          return;
        }
        setPermissionNeeded(false);

        const safeFileName = `Klinik-Takip-v${latest.version || 'update'}.apk`;
        await downloadAndInstallApk({
          url: latest.apkUrl,
          fileName: safeFileName,
          sha256: latest.sha256 || '',
          onProgress: handleProgress,
        });
        showToast?.('Güncelleme indirildi. Kurulum ekranını onaylayın.', 'success');
        onClose?.();
      } catch (err) {
        const msg = String(err?.message || err || '');
        if (msg.includes('INSTALL_PERMISSION_REQUIRED')) {
          setPermissionNeeded(true);
        } else {
          setErrorMsg(msg || 'Güncelleme indirilirken hata oluştu.');
        }
      } finally {
        setDownloading(false);
      }
    }
  };

  const handleOpenPermission = async () => {
    try {
      await openInstallPermissionSettings();
    } catch (err) {
      setErrorMsg(err?.message || 'İzin ayarları açılamadı.');
    }
  };

  const handlePermissionRetry = async () => {
    const allowed = await canInstallPackages();
    if (!allowed) {
      setErrorMsg('Lütfen "Bu kaynaktan yüklemeye izin ver" seçeneğini aktif edip tekrar deneyin.');
      return;
    }
    setPermissionNeeded(false);
    setErrorMsg('');
    await startUpdate();
  };

  const platformLabel = isDesktop
    ? 'Windows Masaüstü (EXE)'
    : isAndroid
    ? 'Android Uygulaması (APK)'
    : '';

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/55 px-4 py-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-5 border border-slate-100 space-y-4 my-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
              <DownloadCloud className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900">Yeni Güncelleme Hazır</h3>
              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                <span className="text-xs font-semibold text-teal-700">
                  v{currentVersion} → v{latest.version}
                </span>
                {platformLabel && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {platformLabel}
                  </span>
                )}
              </div>
            </div>
          </div>
          {!busy && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="space-y-3">
          {latest.notes ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                Sürüm Notları
              </div>
              <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                {latest.notes}
              </p>
            </div>
          ) : (
            <p className="text-xs sm:text-sm text-slate-600">
              Uygulamanın yeni sürümü hazır. Tarayıcıya gitmeden doğrudan uygulama içinden
              indirip kurabilirsiniz.
            </p>
          )}

          {isAndroid && permissionNeeded && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-amber-900">
                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Android güvenlik gereği ilk kurulumda{' '}
                  <strong>&quot;Bu kaynaktan yüklemeye izin ver&quot;</strong> ayarını açmanız
                  gerekiyor.
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleOpenPermission}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition"
                >
                  Kurulum İznini Aç
                </button>
                <button
                  type="button"
                  onClick={handlePermissionRetry}
                  className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 text-xs font-semibold transition"
                >
                  İzni Verdim, Devam Et
                </button>
              </div>
            </div>
          )}

          {downloading && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-teal-900">
                <span>Güncelleme indiriliyor... (Uygulamadan çıkmanıza gerek yok)</span>
                <span>%{progress}</span>
              </div>
              <div className="w-full h-2.5 bg-teal-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-600 rounded-full transition-all duration-150"
                  style={{ width: `${Math.max(4, progress)}%` }}
                />
              </div>
              {(downloadedBytes > 0 || totalBytes > 0) && (
                <div className="text-[11px] font-medium text-teal-800 text-right">
                  {formatBytesMB(downloadedBytes)}
                  {totalBytes > 0 ? ` / ${formatBytesMB(totalBytes)}` : ''}
                </div>
              )}
            </div>
          )}

          {installing && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3 text-xs font-medium text-teal-900">
              Kuruluyor… Uygulama birkaç saniye içinde kapanıp yeni sürümle açılacak.
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800 break-words">
              {errorMsg}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className={`px-4 py-2 text-sm font-medium rounded-xl transition ${
              busy
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                : 'text-slate-700 bg-slate-100 hover:bg-slate-200'
            }`}
          >
            Sonra
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={startUpdate}
            className={`px-5 py-2 text-sm font-semibold text-white rounded-xl transition inline-flex items-center gap-1.5 ${
              busy
                ? 'bg-teal-400 cursor-wait'
                : 'bg-teal-600 hover:bg-teal-700 shadow-sm'
            }`}
          >
            {downloading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                İndiriliyor...
              </>
            ) : installing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                Kuruluyor...
              </>
            ) : (
              <>
                <DownloadCloud className="w-4 h-4" />
                {errorMsg ? 'Tekrar Dene' : 'Güncelle'}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
