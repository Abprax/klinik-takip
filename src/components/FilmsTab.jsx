import { useEffect, useMemo, useState } from 'react';
import { Bell, FileArchive, HardDrive, MessageSquare, Pencil, Search, X } from 'lucide-react';
import { getStorageProviderInfo } from '../lib/storageAdapter';
import { formatDateTimeTR } from '../lib/utils';
import DoctorSelect, { DoctorBadge } from './DoctorSelect';
import FilmUploadForm from './FilmUploadForm';

export function LightboxModal({ film, imageUrl, onClose, onEdit, onDelete }) {
  if (!film) return null;
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 text-white">
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-white/10">
        <div className="min-w-0">
          <div className="text-base sm:text-lg font-bold truncate">
            {film.hasta} — {film.filmTuru}
            {film.disNo ? ` (Diş: ${film.disNo})` : ''}
          </div>
          <div className="text-xs sm:text-sm text-slate-300 truncate">
            Film Tarihi: {formatDateTimeTR(film.filmTarihi, film.filmSaati)}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(film)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-semibold bg-white/15 hover:bg-white/25 text-white rounded-xl transition"
            >
              <Pencil className="w-4 h-4" />
              Düzenle
            </button>
          )}
          <button
            type="button"
            onClick={() => onDelete(film)}
            className="px-3 py-1.5 text-xs sm:text-sm font-semibold bg-rose-600/90 hover:bg-rose-600 text-white rounded-xl transition"
          >
            Sil
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition"
            aria-label="Kapat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div
        className="flex-1 flex items-center justify-center p-3 sm:p-6 overflow-auto"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt="Hasta Radyografisi"
            className="max-h-full max-w-full object-contain rounded-lg shadow-2xl"
          />
        ) : (
          <div className="text-sm text-slate-300">Görsel yükleniyor...</div>
        )}
      </div>

      {film.not && (
        <div className="px-4 py-2.5 text-xs sm:text-sm text-slate-300 text-center border-t border-white/10">
          {film.not}
        </div>
      )}
    </div>
  );
}

const PAGE_SIZE = 24;

export default function FilmsTab({
  isActive,
  patients = [],
  doctors = [],
  films = [],
  filmUrlCache = {},
  pendingFilmsCount = 0,
  onOpenPendingFilms,
  onOpenZipImport,
  onHydrateVisibleFilms,
  onFilmUploaded,
  onOpenLightbox,
  onEditFilm,
  onDeleteFilm,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('ALL');
  const [sortMode, setSortMode] = useState('date_desc');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const storageInfo = getStorageProviderInfo();

  const filteredFilms = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    const list = (films || []).filter((f) => {
      if (doctorFilter !== 'ALL' && f.doktorId !== doctorFilter) return false;
      if (q && !f.hasta.toLocaleLowerCase('tr-TR').includes(q)) return false;
      return true;
    });

    return list.sort((a, b) => {
      if (sortMode === 'alpha_asc') {
        const cmp = a.hasta.localeCompare(b.hasta, 'tr-TR');
        if (cmp !== 0) return cmp;
        if (a.filmTarihi !== b.filmTarihi) return (b.filmTarihi || '').localeCompare(a.filmTarihi || '');
        return (b.filmSaati || '').localeCompare(a.filmSaati || '');
      }
      if (sortMode === 'alpha_desc') {
        const cmp = b.hasta.localeCompare(a.hasta, 'tr-TR');
        if (cmp !== 0) return cmp;
        if (a.filmTarihi !== b.filmTarihi) return (b.filmTarihi || '').localeCompare(a.filmTarihi || '');
        return (b.filmSaati || '').localeCompare(a.filmSaati || '');
      }
      if (sortMode === 'date_asc') {
        if (a.filmTarihi !== b.filmTarihi) return (a.filmTarihi || '') < (b.filmTarihi || '') ? -1 : 1;
        if ((a.filmSaati || '') !== (b.filmSaati || '')) return (a.filmSaati || '') < (b.filmSaati || '') ? -1 : 1;
        return (a.yuklemeZamani || '') < (b.yuklemeZamani || '') ? -1 : 1;
      }
      if (a.filmTarihi !== b.filmTarihi) return (a.filmTarihi || '') > (b.filmTarihi || '') ? -1 : 1;
      if ((a.filmSaati || '') !== (b.filmSaati || '')) return (a.filmSaati || '') > (b.filmSaati || '') ? -1 : 1;
      return (a.yuklemeZamani || '') > (b.yuklemeZamani || '') ? -1 : 1;
    });
  }, [films, searchQuery, doctorFilter, sortMode]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [searchQuery, doctorFilter, sortMode]);

  const visibleFilms = useMemo(
    () => filteredFilms.slice(0, visibleCount),
    [filteredFilms, visibleCount]
  );

  useEffect(() => {
    if (isActive && visibleFilms.length > 0) {
      onHydrateVisibleFilms?.(visibleFilms);
    }
  }, [isActive, visibleFilms, onHydrateVisibleFilms]);

  const sortButtons = [
    { id: 'date_desc', label: 'Tarih: Yeniden Eskiye' },
    { id: 'date_asc', label: 'Tarih: Eskiden Yeniye' },
    { id: 'alpha_asc', label: 'A-Z' },
    { id: 'alpha_desc', label: 'Z-A' },
  ];

  return (
    <section className="space-y-3">
      {onOpenPendingFilms && (
        <div
          className={`rounded-2xl border px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm ${
            pendingFilmsCount > 0
              ? 'border-amber-300 bg-amber-50/90'
              : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                pendingFilmsCount > 0 ? 'bg-amber-600 text-white' : 'bg-teal-50 text-teal-700'
              }`}
            >
              {pendingFilmsCount > 0 ? <Bell className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
            </div>
            <div>
              <div className="text-sm sm:text-base font-bold text-slate-900">
                {pendingFilmsCount > 0
                  ? `WhatsApp'tan Gelen ${pendingFilmsCount} Film Onay Bekliyor`
                  : 'WhatsApp Canlı Film Gelen Kutusu Hazır'}
              </div>
              <p className="text-xs sm:text-sm text-slate-600">
                {pendingFilmsCount > 0
                  ? 'Yeni hasta veya benzer isimli filmleri inceleyip hastaya bağlayın.'
                  : 'Panoramik PC WhatsApp köprüsünden gelen yeni hastalar burada anında bildirilir.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenZipImport && (
              <button
                type="button"
                onClick={onOpenZipImport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-sm font-semibold transition"
              >
                <FileArchive className="w-4 h-4" />
                WhatsApp ZIP İçe Aktar
              </button>
            )}
            <button
              type="button"
              onClick={onOpenPendingFilms}
              className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition ${
                pendingFilmsCount > 0
                  ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs'
                  : 'border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
              }`}
            >
              {pendingFilmsCount > 0
                ? `Onay Bekleyenleri İncele (${pendingFilmsCount})`
                : 'Gelen Kutusunu Aç'}
            </button>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3.5 shadow-sm space-y-3">
        <div className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              Hasta Filmi (Radyografi) Yükle
            </h2>
            <p className="text-sm text-slate-500">
              Dosya seçebilir veya panodaki resmi doğrudan <strong>Ctrl+V</strong> ile yapıştırabilirsiniz.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 shrink-0">
            <HardDrive className="w-4 h-4 text-teal-600" />
            {storageInfo.label}
          </span>
        </div>

        <FilmUploadForm
          isActive={isActive}
          patients={patients}
          doctors={doctors}
          onUploaded={onFilmUploaded}
          showLoading={showLoading}
          hideLoading={hideLoading}
          showToast={showToast}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3.5 shadow-sm space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-2.5 border-b border-slate-100">
          <div className="min-w-0 xl:shrink-0">
            <div className="flex items-center gap-2">
              <h3 className="text-lg sm:text-xl font-bold text-slate-900">Radyografi Arşivi</h3>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold tabular-nums">
                {filteredFilms.length} film
              </span>
            </div>
            <p className="text-sm text-slate-500">
              Hasta adı veya hekime göre filtreleyin; tam ekran görüntülemek için karta tıklayın.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
            <div className="w-full sm:w-52">
              <DoctorSelect
                id="filmsDocFilter"
                label=""
                value={doctorFilter}
                onChange={setDoctorFilter}
                doctors={doctors}
                includeAllOption
                allLabel="Tüm Hekimler"
                onlyActive={false}
              />
            </div>
            <div className="relative sm:w-64">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Hasta adı ara..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-500 outline-none"
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-400 mr-0.5">Sırala:</span>
              {sortButtons.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSortMode(b.id)}
                  className={`px-2.5 py-1 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                    sortMode === b.id
                      ? 'border-teal-600 bg-teal-600 text-white'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5">
          {filteredFilms.length === 0 ? (
            <div className="col-span-full py-8 text-center text-sm text-slate-400">
              Kayıtlı film bulunamadı.
            </div>
          ) : (
            visibleFilms.map((f) => {
              const url = filmUrlCache[f.thumbPath || f.storagePath] || filmUrlCache[f.storagePath];
              return (
                <div
                  key={f.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden hover:shadow-md transition flex flex-col"
                >
                  <div
                    onClick={() => onOpenLightbox(f)}
                    className="relative h-44 bg-slate-900 flex items-center justify-center overflow-hidden cursor-pointer"
                  >
                    {url ? (
                      <img
                        src={url}
                        alt={f.filmTuru}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="text-xs text-slate-300">Yükleniyor...</div>
                    )}
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-900/75 text-white">
                      {f.filmTuru}
                      {f.disNo ? ` • ${f.disNo}` : ''}
                    </span>
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md text-xs font-semibold bg-teal-600/90 text-white tabular-nums">
                      {formatDateTimeTR(f.filmTarihi, f.filmSaati)}
                    </span>
                  </div>
                  <div className="p-3 bg-white flex-1 flex flex-col justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 truncate">
                        {f.hasta}
                      </div>
                      {f.doktorId && (
                        <DoctorBadge doktorId={f.doktorId} doctors={doctors} size="md" />
                      )}
                      {f.not && (
                        <div className="text-xs sm:text-sm text-slate-600 truncate">{f.not}</div>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => onOpenLightbox(f)}
                        className="text-xs sm:text-sm font-semibold text-teal-700 hover:underline"
                      >
                        Tam Ekran
                      </button>
                      <div className="flex items-center gap-3">
                        {onEditFilm && (
                          <button
                            type="button"
                            onClick={() => onEditFilm(f)}
                            className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-indigo-700 hover:underline"
                          >
                            <Pencil className="w-4 h-4" />
                            Düzenle
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDeleteFilm(f)}
                          className="text-xs sm:text-sm font-semibold text-rose-600 hover:underline"
                        >
                          Sil
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {visibleCount < filteredFilms.length && (
          <div className="pt-2.5 flex flex-col sm:flex-row items-center justify-between gap-2 border-t border-slate-100">
            <span className="text-xs sm:text-sm text-slate-500 tabular-nums">
              Gösterilen: <strong>{visibleFilms.length}</strong> / {filteredFilms.length} film
            </span>
            <button
              type="button"
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              className="px-4 py-2 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-sm font-semibold transition"
            >
              Daha Fazla Göster (+{Math.min(PAGE_SIZE, filteredFilms.length - visibleCount)})
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
