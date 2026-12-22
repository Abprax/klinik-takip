import { useEffect, useState } from 'react';
import { MONTHS_TR } from '../../lib/constants';
import { saveGorunum } from '../../lib/gorunum';
import { readTheme, saveTheme } from '../../lib/theme';
import { UI_ZOOM_MAX, UI_ZOOM_MIN } from '../../lib/uiZoom';

const GRUPLAR = [
  ['Günlük', [['bugun', 'Bugün'], ['randevu', 'Randevular'], ['ekle', 'İşlem ekle'], ['notlar', 'Notlar']]],
  [
    'Hastalar',
    [
      ['hastalar', 'Hasta listesi'],
      ['cerrahi', 'Cerrahi'],
      ['orto', 'Ortodonti'],
      ['lab', 'Laboratuvar'],
      ['filmler', 'Filmler'],
      ['recete', 'Reçete'],
    ],
  ],
  ['Finans', [['doktorlar', 'Hekim primleri'], ['rapor', 'Kayıtlar ve rapor']]],
  ['Ayarlar', [['tarife', 'Tarife']]],
];
const ALT_SEKMELER = ['bugun', 'randevu', 'hastalar'];

/** Yeni görünümün menüsü: masaüstünde solda, telefonda altta dört düğme + tam ekran menü */
export default function YanMenu({
  activeTab,
  onSwitchTab,
  year,
  month,
  allowedTabs = null,
  isDoctor = false,
  pendingFilmsCount = 0,
  onOpenPendingFilms,
  changeRequestCount = 0,
  onOpenChangeRequests,
  onOpenBackup,
  onOpenChangePassword,
  showUpdateButton = false,
  hasUpdateAvailable = false,
  onCheckUpdate,
  onSignOut,
  uiZoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
}) {
  const [hesapAcik, setHesapAcik] = useState(false);
  const [menuAcik, setMenuAcik] = useState(false);
  const [tema, setTema] = useState(readTheme);

  useEffect(() => {
    if (!menuAcik) return undefined;
    const kapat = (e) => e.key === 'Escape' && setMenuAcik(false);
    document.addEventListener('keydown', kapat);
    return () => document.removeEventListener('keydown', kapat);
  }, [menuAcik]);

  const gruplar = GRUPLAR.map(([ad, liste]) => [ad, liste.filter(([id]) => !allowedTabs || allowedTabs.includes(id))]).filter(
    ([, liste]) => liste.length > 0
  );
  const git = (id) => {
    setMenuAcik(false);
    onSwitchTab(id);
  };
  const ac = (islev) => () => {
    setMenuAcik(false);
    islev();
  };
  const temaDegistir = () => {
    const yeni = tema === 'dark' ? 'light' : 'dark';
    saveTheme(yeni);
    setTema(yeni);
  };

  const baglantilar = gruplar.map(([ad, liste]) => (
    <div key={ad}>
      <div className="df-yan-grup">{ad}</div>
      {liste.map(([id, etiket]) => (
        <button
          key={id}
          type="button"
          className="df-yan-link"
          aria-current={activeTab === id ? 'page' : undefined}
          onClick={() => git(id)}
        >
          {id === 'doktorlar' && isDoctor ? 'Hakedişim' : etiket}
        </button>
      ))}
    </div>
  ));

  const bildirimler = (
    <div>
      <div className="df-yan-grup">Onay bekleyen</div>
      {onOpenChangeRequests && (
        <button type="button" className="df-yan-link" onClick={ac(onOpenChangeRequests)}>
          Talepler {changeRequestCount > 0 && <span className="df-sayi">{changeRequestCount}</span>}
        </button>
      )}
      {onOpenPendingFilms && (
        <button type="button" className="df-yan-link" onClick={ac(onOpenPendingFilms)}>
          Gelen filmler {pendingFilmsCount > 0 && <span className="df-sayi">{pendingFilmsCount}</span>}
        </button>
      )}
    </div>
  );

  const hesap = (
    <>
      <div className="flex items-center justify-between px-3 min-h-11" role="group" aria-label="Yazı boyutu">
        <span className="text-[0.9375rem]">Yazı</span>
        <span className="inline-flex items-center">
          <button type="button" aria-label="Küçült" disabled={uiZoom <= UI_ZOOM_MIN} onClick={onZoomOut} className="w-8 h-9 text-lg disabled:opacity-30">
            −
          </button>
          <button type="button" aria-label="Varsayılan boyuta dön" onClick={onZoomReset} className="px-1 h-9 text-sm tabular-nums">
            %{uiZoom}
          </button>
          <button type="button" aria-label="Büyüt" disabled={uiZoom >= UI_ZOOM_MAX} onClick={onZoomIn} className="w-8 h-9 text-lg disabled:opacity-30">
            +
          </button>
        </span>
      </div>
      <button type="button" className="df-yan-link" onClick={temaDegistir}>
        {tema === 'dark' ? 'Gündüz modu' : 'Gece modu'}
      </button>
      {onOpenBackup && (
        <button type="button" className="df-yan-link" onClick={ac(onOpenBackup)}>
          Yedekleme
        </button>
      )}
      {onOpenChangePassword && (
        <button type="button" className="df-yan-link" onClick={ac(onOpenChangePassword)}>
          Şifre değiştir
        </button>
      )}
      {showUpdateButton && onCheckUpdate && (
        <button type="button" className="df-yan-link" onClick={ac(onCheckUpdate)}>
          Güncelle {hasUpdateAvailable && <span className="df-sayi">1</span>}
        </button>
      )}
      <button type="button" className="df-yan-link" onClick={() => saveGorunum('eski')}>
        Eski görünüme dön
      </button>
      <button type="button" className="df-yan-link df-red" onClick={onSignOut}>
        Çıkış yap
      </button>
    </>
  );

  const marka = (
    <div className="px-3">
      <div className="text-lg leading-tight font-bold">Klinik Takip</div>
      <div className="text-[0.8125rem] df-mut">
        {MONTHS_TR[month - 1]} {year}
      </div>
    </div>
  );

  return (
    <>
      <nav className="df-yan no-print" aria-label="Ana menü">
        {marka}
        {baglantilar}
        {bildirimler}
        <div className="mt-auto pt-2 border-t border-[var(--df-line)]">
          {hesapAcik && hesap}
          <button
            type="button"
            className="df-yan-link !min-h-11"
            aria-expanded={hesapAcik}
            onClick={(e) => {
              const menu = e.currentTarget.closest('nav');
              setHesapAcik((v) => !v);
              requestAnimationFrame(() => menu.scrollTo(0, menu.scrollHeight));
            }}
          >
            {isDoctor ? 'Hekim hesabı' : 'Yönetici hesabı'}
            <span aria-hidden="true" className="df-mut">{hesapAcik ? '−' : '+'}</span>
          </button>
        </div>
      </nav>

      <nav className="df-alt no-print" aria-label="Alt menü">
        {ALT_SEKMELER.map((id) => (
          <button key={id} type="button" aria-current={activeTab === id && !menuAcik ? 'page' : undefined} onClick={() => git(id)}>
            {{ bugun: 'Bugün', randevu: 'Randevular', hastalar: 'Hastalar' }[id]}
          </button>
        ))}
        <button
          type="button"
          aria-expanded={menuAcik}
          aria-current={menuAcik || !ALT_SEKMELER.includes(activeTab) ? 'page' : undefined}
          onClick={() => setMenuAcik((v) => !v)}
        >
          Menü{changeRequestCount + pendingFilmsCount > 0 ? ` (${changeRequestCount + pendingFilmsCount})` : ''}
        </button>
      </nav>

      {menuAcik && (
        <div className="df-tam-menu no-print" role="dialog" aria-label="Menü">
          {marka}
          {baglantilar}
          {bildirimler}
          <div className="pt-2 border-t border-[var(--df-line)]">{hesap}</div>
        </div>
      )}
    </>
  );
}
