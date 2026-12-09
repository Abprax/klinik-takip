import {
  BarChart3,
  Bell,
  Building2,
  CalendarDays,
  DownloadCloud,
  FlaskConical,
  HardDriveDownload,
  Image as ImageIcon,
  KeyRound,
  LogOut,
  Pill,
  Plus,
  Settings,
  Stethoscope,
  StickyNote,
  Sun,
  Users,
} from 'lucide-react';
import { MONTHS_TR } from '../lib/constants';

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
}) {
  const periodLabel = `${MONTHS_TR[month - 1]} ${year}`;

  return (
    <>
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm no-print">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight truncate">
                Klinik Hasta &amp; Hekim Takip
              </h1>
              <p className="text-xs text-slate-500 truncate">
                Hekim Performansı, Hasta Cari, Randevu &amp; Radyografi
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="text-xs sm:text-sm font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-full">
              {periodLabel}
            </div>
            {onOpenPendingFilms && (
              <button
                type="button"
                onClick={onOpenPendingFilms}
                title="WhatsApp Onay Bekleyen Filmler"
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition ${
                  pendingFilmsCount > 0
                    ? 'border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900'
                    : 'border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-200 hover:text-teal-700 text-slate-600'
                }`}
              >
                <Bell className={`w-3.5 h-3.5 ${pendingFilmsCount > 0 ? 'text-amber-600 animate-pulse' : ''}`} />
                <span className="hidden md:inline">Gelen Filmler</span>
                {pendingFilmsCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                    {pendingFilmsCount}
                  </span>
                )}
              </button>
            )}
            {showUpdateButton && onCheckUpdate && (
              <button
                type="button"
                onClick={onCheckUpdate}
                title="Güncellemeleri Denetle"
                className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition ${
                  hasUpdateAvailable
                    ? 'border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800'
                    : 'border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-200 hover:text-teal-700 text-slate-600'
                }`}
              >
                <DownloadCloud className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Güncelle</span>
                {hasUpdateAvailable && (
                  <span className="w-2 h-2 rounded-full bg-teal-600 animate-pulse" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenBackup}
              title="Lokal & Google Drive Yedekleme"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-200 hover:text-teal-700 text-xs font-semibold text-slate-600 transition"
            >
              <HardDriveDownload className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Yedekleme</span>
            </button>
            {onOpenChangePassword && (
              <button
                type="button"
                onClick={onOpenChangePassword}
                title="Şifre Değiştir"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 bg-slate-50 hover:bg-teal-50 hover:border-teal-200 hover:text-teal-700 text-xs font-semibold text-slate-600 transition"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Şifre</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              title="Çıkış Yap"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700 text-xs font-semibold text-slate-600 transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Çıkış Yap</span>
            </button>
          </div>
        </div>

        <nav className="hidden sm:block border-t border-slate-100 bg-white">
          <div className="max-w-6xl mx-auto px-4 flex gap-1 overflow-x-auto">
            {TABS.map(({ id, desktopLabel, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSwitchTab(id)}
                  className={`px-3 py-2.5 text-xs lg:text-sm font-semibold transition flex items-center gap-1.5 rounded-t-lg whitespace-nowrap ${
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
        {TABS.map(({ id, mobileLabel, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSwitchTab(id)}
              className={`flex-none min-w-[62px] py-2 px-1.5 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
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
