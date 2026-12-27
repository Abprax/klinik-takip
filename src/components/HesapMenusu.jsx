import { useEffect, useRef, useState } from 'react';
import { ChevronDown, DownloadCloud, HardDriveDownload, KeyRound, LogOut, Moon, Sun, UserRound, ZoomIn, ZoomOut } from 'lucide-react';
import { readTheme, saveTheme } from '../lib/theme';
import { DEFAULT_UI_ZOOM, UI_ZOOM_MAX, UI_ZOOM_MIN } from '../lib/uiZoom';

const SATIR =
  'w-full flex items-center gap-2.5 px-3 py-2 min-h-11 sm:min-h-0 rounded-lg text-left text-sm font-medium text-slate-700 hover:bg-slate-100 transition';
const ZOOM_BTN =
  'inline-flex items-center justify-center w-11 h-11 sm:w-8 sm:h-8 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 disabled:cursor-not-allowed transition';

/** Üst bardaki "Hesap" menüsü: yazı boyutu, gece modu, güncelleme, yedekleme, şifre, çıkış */
export default function HesapMenusu({
  roleLabel,
  uiZoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onCheckUpdate,
  hasUpdateAvailable,
  onOpenBackup,
  onOpenChangePassword,
  onSignOut,
}) {
  const [acik, setAcik] = useState(false);
  const [theme, setTheme] = useState(readTheme);
  const kutuRef = useRef(null);
  const dugmeRef = useRef(null);

  useEffect(() => {
    if (!acik) return undefined;
    const disari = (e) => !kutuRef.current?.contains(e.target) && setAcik(false);
    const tus = (e) => {
      if (e.key !== 'Escape') return;
      setAcik(false);
      dugmeRef.current?.focus();
    };
    document.addEventListener('pointerdown', disari);
    document.addEventListener('keydown', tus);
    return () => {
      document.removeEventListener('pointerdown', disari);
      document.removeEventListener('keydown', tus);
    };
  }, [acik]);

  const isDark = theme === 'dark';
  const temaDegistir = () => {
    const next = isDark ? 'light' : 'dark';
    saveTheme(next);
    setTheme(next);
  };
  const satir = (Icon, label, onClick, ek = '') => (
    <button
      type="button"
      onClick={() => {
        setAcik(false);
        onClick();
      }}
      className={`${SATIR} ${ek}`}
    >
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      {label}
    </button>
  );

  return (
    <div ref={kutuRef} className="relative">
      <button
        ref={dugmeRef}
        type="button"
        onClick={() => setAcik((v) => !v)}
        aria-expanded={acik}
        aria-label={hasUpdateAvailable ? 'Hesap menüsü, yeni sürüm var' : 'Hesap menüsü'}
        className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-200 hover:text-teal-700 text-xs sm:text-sm font-semibold text-slate-600 transition"
      >
        <UserRound className="w-4 h-4" aria-hidden="true" />
        <span className="hidden sm:inline">Hesap</span>
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${acik ? 'rotate-180' : ''}`} aria-hidden="true" />
        {hasUpdateAvailable && <span className="absolute top-0 right-1 w-2.5 h-2.5 rounded-full bg-teal-600" />}
      </button>
      {acik && (
        <div className="absolute right-0 top-full mt-2 w-72 max-w-[calc(100vw-1.5rem)] p-1.5 rounded-xl border border-slate-200 bg-white shadow-lg z-40">
          {roleLabel && <div className="px-3 pt-1.5 pb-2 text-xs font-semibold text-slate-500">{roleLabel}</div>}
          <div className="flex items-center justify-between gap-2 px-3 py-1.5" role="group" aria-label="Ekran yazı boyutu">
            <span className="text-sm font-medium text-slate-700 whitespace-nowrap">Yazı boyutu</span>
            <span className="flex items-center gap-1">
              <button type="button" onClick={onZoomOut} disabled={uiZoom <= UI_ZOOM_MIN} aria-label="Küçült" title="Küçült" className={ZOOM_BTN}>
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onZoomReset}
                title={`Varsayılan boyuta (%${DEFAULT_UI_ZOOM}) sıfırla`}
                aria-label={`Yazı boyutu %${uiZoom}. Varsayılan boyuta sıfırla`}
                className="min-w-11 min-h-11 sm:min-h-8 text-sm font-semibold text-slate-700 tabular-nums rounded-lg hover:bg-slate-100 transition"
              >
                %{uiZoom}
              </button>
              <button type="button" onClick={onZoomIn} disabled={uiZoom >= UI_ZOOM_MAX} aria-label="Büyüt" title="Büyüt" className={ZOOM_BTN}>
                <ZoomIn className="w-4 h-4" />
              </button>
            </span>
          </div>
          <button type="button" onClick={temaDegistir} className={SATIR}>
            {isDark ? <Sun className="w-4 h-4 shrink-0" aria-hidden="true" /> : <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />}
            {isDark ? 'Gündüz moduna geç' : 'Gece moduna geç'}
          </button>
          <div className="my-1 border-t border-slate-100" />
          {onCheckUpdate &&
            satir(DownloadCloud, hasUpdateAvailable ? 'Yeni sürümü yükle' : 'Güncellemeleri denetle', onCheckUpdate, hasUpdateAvailable ? 'text-teal-700' : '')}
          {onOpenBackup && satir(HardDriveDownload, 'Yedekleme', onOpenBackup)}
          {onOpenChangePassword && satir(KeyRound, 'Şifre değiştir', onOpenChangePassword)}
          {satir(LogOut, 'Çıkış yap', onSignOut, 'hover:bg-rose-50 hover:text-rose-700')}
        </div>
      )}
    </div>
  );
}
