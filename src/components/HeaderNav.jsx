import {
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  ClipboardCheck,
  FlaskConical,
  Image as ImageIcon,
  MessageCircle,
  Moon,
  Pill,
  Plus,
  Settings,
  Stethoscope,
  StickyNote,
  Sun,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { readTheme, saveTheme } from '../lib/theme';
import { DEFAULT_UI_ZOOM } from '../lib/uiZoom';
import HesapMenusu from './HesapMenusu';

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

export default function HeaderNav({
  activeTab,
  onSwitchTab,
  gelenMesajSayisi = 0,
  onOpenGelenMesajlar,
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
  const tabs = TABS.filter((t) => !allowedTabs || allowedTabs.includes(t.id)).map((t) =>
    tabLabelOverrides?.[t.id] ? { ...t, ...tabLabelOverrides[t.id] } : t
  );

  return (
    <>
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm no-print">
        <div className="max-w-[2200px] mx-auto px-3 sm:px-5 xl:px-6 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight truncate">
                Klinik Hasta &amp; Hekim Takip
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {gelenMesajSayisi > 0 && (
              <button
                type="button"
                onClick={onOpenGelenMesajlar}
                aria-label={`WhatsApp mesajları (${gelenMesajSayisi} bekleyen)`}
                className="relative inline-flex items-center gap-1.5 min-h-11 sm:min-h-0 px-3 py-1.5 rounded-full border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs sm:text-sm font-semibold transition"
              >
                <MessageCircle className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                <span className="hidden lg:inline">Mesajlar</span>
                <span className="inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1 rounded-full bg-emerald-700 text-white text-xs font-bold tabular-nums">
                  {gelenMesajSayisi}
                </span>
              </button>
            )}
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
            <HesapMenusu
              roleLabel={roleLabel}
              uiZoom={uiZoom}
              onZoomIn={onZoomIn}
              onZoomOut={onZoomOut}
              onZoomReset={onZoomReset}
              onCheckUpdate={showUpdateButton ? onCheckUpdate : undefined}
              hasUpdateAvailable={showUpdateButton && hasUpdateAvailable}
              onOpenBackup={onOpenBackup}
              onOpenChangePassword={onOpenChangePassword}
              onSignOut={onSignOut}
            />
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
