import {
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  ClipboardCheck,
  DownloadCloud,
  FlaskConical,
  HardDriveDownload,
  Image as ImageIcon,
  KeyRound,
  LogOut,
  Moon,
  Pill,
  Plus,
  Settings,
  Stethoscope,
  StickyNote,
  Sun,
  Users,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useState } from 'react';
import { MONTHS_TR } from '../lib/constants';
import { saveGorunum } from '../lib/gorunum';
import { readTheme, saveTheme } from '../lib/theme';
import { DEFAULT_UI_ZOOM, UI_ZOOM_MAX, UI_ZOOM_MIN } from '../lib/uiZoom';

const TABS = [
  { id: 'bugun', desktopLabel: 'Bugün', mobileLabel: 'Bugün', Icon: Sun },
  { id: 'ekle', desktopLabel: 'Hızlı İşlem', mobileLabel: 'Ekle', Icon: Plus },
  { id: 'doktorlar', desktopLabel: 'Doktor Takip', mobileLabel: 'Doktorlar', Icon: Stethoscope },
  { id: 'hastalar', desktopLabel: 'Hastalar', mobileLabel: 'Hastalar', Icon: Users },
  { id: 'randevu', desktopLabel: 'Randevu & Vardiya', mobileLabel: 'Randevu', Icon: CalendarDays },
  { id: 'rapor', desktopLabel: 'Kayıtlar & Rapor', mobileLabel: 'Rapor', Icon: BarChart3 },
  { id: 'filmler', desktopLabel: 'Filmler', mobileLabel: 'Filmler', Icon: ImageIcon },
  { id: 'lab', desktopLabel: 'Laboratuvar', mobileLabel: 'Lab', Icon: FlaskConical },
  { id: 'recete', desktopLabel: 'Reçete', mobileLabel: 'Reçete', Icon: Pill },
  { id: 'notlar', desktopLabel: 'Notlar', mobileLabel: 'Notlar', Icon: StickyNote },
  { id: 'tarife', desktopLabel: 'Tarife', mobileLabel: 'Tarife', Icon: Settings },
];

const PILL_BTN =
  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-200 hover:text-teal-700 text-xs sm:text-sm font-semibold text-slate-600 transition';

export function ThemeToggle({ className = PILL_BTN }) {
  const [theme, setTheme] = useState(readTheme);
  const isDark = theme === 'dark';
  const toggle = () => {
    const next = isDark ? 'light' : 'dark';
    saveTheme(next);
    setTheme(next);
  };
  const label = isDark ? 'Gündüz moduna geç' : 'Gece moduna geç';
  return (
    <button type="button" onClick={toggle} title={label} aria-label={label} className={className}>
      {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      <span className="hidden xl:inline">{isDark ? 'Gündüz' : 'Gece'}</span>
    </button>
  );
}

function ZoomControl({ uiZoom, onZoomIn, onZoomOut, onZoomReset }) {
  if (!onZoomIn || !onZoomOut) return null;
  const atMin = uiZoom <= UI_ZOOM_MIN;
  const atMax = uiZoom >= UI_ZOOM_MAX;
  return (
    <div
      className="inline-flex items-stretch rounded-full border border-slate-200 bg-slate-50 overflow-hidden shrink-0"
      role="group"
      aria-label="Ekran yazı boyutu"
    >
      <button
        type="button"
        onClick={onZoomOut}
        disabled={atMin}
        title="Küçült"
        aria-label="Küçült"
        className="px-2 sm:px-2.5 py-1.5 text-slate-600 hover:bg-teal-50 hover:text-teal-700 disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-600 transition"
      >
        <ZoomOut className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={onZoomReset}
        title={`Varsayılan boyuta (%${DEFAULT_UI_ZOOM}) sıfırla`}
        aria-label={`Yazı boyutu %${uiZoom}. Varsayılan boyuta sıfırla`}
        className={`min-w-[3.25rem] px-1.5 border-x border-slate-200 text-xs sm:text-sm font-bold tabular-nums transition hover:bg-teal-50 ${
          uiZoom === DEFAULT_UI_ZOOM ? 'text-slate-600' : 'text-teal-700 bg-teal-50/60'
        }`}
      >
        %{uiZoom}
      </button>
      <button
        type="button"
        onClick={onZoomIn}
        disabled={atMax}
        title="Büyüt"
        aria-label="Büyüt"
        className="px-2 sm:px-2.5 py-1.5 text-slate-600 hover:bg-teal-50 hover:text-teal-700 disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-slate-600 transition"
      >
        <ZoomIn className="w-4 h-4" />
      </button>
    </div>
  );
}

export default function HeaderNav({
  activeTab,
  onSwitchTab,
  year,
  month,
  pendingFilmsCount = 0,
  onOpenPendingFilms,
  onOpenBackup,
  onOpenChangePassword,
  showUpdateButton = false,
  hasUpdateAvailable = false,
  onCheckUpdate,
  onSignOut,
  uiZoom = DEFAULT_UI_ZOOM,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  allowedTabs = null,
  tabLabelOverrides = null,
  roleLabel = '',
  changeRequestCount = 0,
  onOpenChangeRequests,
}) {
  const periodLabel = `${MONTHS_TR[month - 1]} ${year}`;
  const tabs = TABS.filter((t) => !allowedTabs || allowedTabs.includes(t.id)).map((t) =>
    tabLabelOverrides?.[t.id] ? { ...t, ...tabLabelOverrides[t.id] } : t
  );

  return (
    <>
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm no-print">
        <div className="max-w-[2200px] mx-auto px-3 sm:px-5 xl:px-6 py-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex items-center gap-2.5 min-w-0 max-w-full">
            <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight truncate">
                Klinik Hasta &amp; Hekim Takip
              </h1>
              <p className="hidden sm:block text-xs lg:text-sm text-slate-500 truncate">
                Hekim Performansı, Hasta Cari, Randevu &amp; Radyografi
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2 min-w-0 ml-auto">
            <ZoomControl
              uiZoom={uiZoom}
              onZoomIn={onZoomIn}
              onZoomOut={onZoomOut}
              onZoomReset={onZoomReset}
            />
            <ThemeToggle />
            <button type="button" onClick={() => saveGorunum('defter')} title="Yeni görünümü dene" className={PILL_BTN}>
              Yeni görünüm
            </button>
            <div className="hidden md:block text-sm font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-full">
              {periodLabel}
            </div>
            {onOpenPendingFilms && (
              <button
                type="button"
                onClick={onOpenPendingFilms}
                title="WhatsApp Onay Bekleyen Filmler"
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs sm:text-sm font-semibold transition ${
                  pendingFilmsCount > 0
                    ? 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900'
                    : 'border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-200 hover:text-teal-700 text-slate-600'
                }`}
              >
                <Bell className={`w-4 h-4 ${pendingFilmsCount > 0 ? 'text-amber-600 animate-pulse' : ''}`} />
                <span className="hidden lg:inline">Gelen Filmler</span>
                {pendingFilmsCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1 rounded-full bg-rose-600 text-white text-xs font-bold">
                    {pendingFilmsCount}
                  </span>
                )}
              </button>
            )}
            {roleLabel && (
              <div className="hidden md:block text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-3 py-1.5 rounded-full">
                {roleLabel}
              </div>
            )}
            {onOpenChangeRequests && (
              <button
                type="button"
                onClick={onOpenChangeRequests}
                title="Geçmiş kayıt değişiklik talepleri"
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs sm:text-sm font-semibold transition ${
                  changeRequestCount > 0
                    ? 'border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900'
                    : 'border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-200 hover:text-teal-700 text-slate-600'
                }`}
              >
                <ClipboardCheck className="w-4 h-4" />
                <span className="hidden lg:inline">Talepler</span>
                {changeRequestCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1 rounded-full bg-indigo-600 text-white text-xs font-bold">
                    {changeRequestCount}
                  </span>
                )}
              </button>
            )}
            {showUpdateButton && onCheckUpdate && (
              <button
                type="button"
                onClick={onCheckUpdate}
                title="Güncellemeleri Denetle"
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs sm:text-sm font-semibold transition ${
                  hasUpdateAvailable
                    ? 'border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800'
                    : 'border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-200 hover:text-teal-700 text-slate-600'
                }`}
              >
                <DownloadCloud className="w-4 h-4" />
                <span className="hidden lg:inline">Güncelle</span>
                {hasUpdateAvailable && (
                  <span className="w-2 h-2 rounded-full bg-teal-600 animate-pulse" />
                )}
              </button>
            )}
            {onOpenBackup && (
              <button
                type="button"
                onClick={onOpenBackup}
                title="Lokal & Google Drive Yedekleme"
                className={PILL_BTN}
              >
                <HardDriveDownload className="w-4 h-4" />
                <span className="hidden lg:inline">Yedekleme</span>
              </button>
            )}
            {onOpenChangePassword && (
              <button
                type="button"
                onClick={onOpenChangePassword}
                title="Şifre Değiştir"
                className={PILL_BTN}
              >
                <KeyRound className="w-4 h-4" />
                <span className="hidden xl:inline">Şifre</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              title="Çıkış Yap"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-xs sm:text-sm font-semibold text-slate-600 transition"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden lg:inline">Çıkış Yap</span>
            </button>
          </div>
        </div>

        <nav className="hidden sm:block border-t border-slate-100 bg-white">
          <div className="max-w-[2200px] mx-auto px-3 sm:px-5 xl:px-6 flex gap-1 overflow-x-auto">
            {tabs.map(({ id, desktopLabel, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSwitchTab(id)}
                  className={`px-3 lg:px-3.5 py-2 text-sm font-semibold transition flex items-center gap-1.5 rounded-t-lg whitespace-nowrap ${
                    active ? 'tab-active' : 'text-slate-600 hover:text-teal-700'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {desktopLabel}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      <nav className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 flex overflow-x-auto shadow-[0_-2px_10px_rgba(0,0,0,0.04)] no-print">
        {tabs.map(({ id, mobileLabel, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSwitchTab(id)}
              className={`flex-none min-w-[4rem] py-2 px-1.5 flex flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
                active ? 'text-teal-600 bg-teal-50/40' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              {mobileLabel}
            </button>
          );
        })}
      </nav>
    </>
  );
}
