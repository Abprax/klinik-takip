import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { gunFarki } from '../lib/orto';
import { formatDateTR, formatDisNoFdi } from '../lib/utils';
import XrayViewer from './XrayViewer';

/** "2. Kontrol" / "Ameliyat" / "Ara film" / "Süre sonu" */
export const filmDurumEtiketi = (f) =>
  f.durum === 'kontrol' ? `${f.kontrolNo}. Kontrol` : { ameliyat: 'Ameliyat', sureSonu: 'Süre sonu' }[f.durum] || 'Ara film';

/** İki kontrol filmi yan yana (dar ekranda alt alta). secilen: açılışta gösterilecek iki filmin kimliği, eski olan önce. */
export default function FilmKarsilastirModal({ hasta, filmler, secilen, filmUrlCache, onEnsureFilmUrl, onClose }) {
  const [idler, setIdler] = useState(secilen);
  const cift = idler.map((id) => filmler.find((f) => f.id === id));
  const acik = cift.every(Boolean);

  useEffect(() => {
    filmler.filter((f) => idler.includes(f.id)).forEach((f) => onEnsureFilmUrl(f));
  }, [filmler, idler, onEnsureFilmUrl]);

  // Film bu sırada silindiyse pencere kapanır
  useEffect(() => {
    if (!acik) onClose();
  }, [acik, onClose]);

  // Görüntüleyicinin kendi tam ekranı Esc'i önce yakalar (capture); burada bilerek bubble dinlenir
  useEffect(() => {
    const kapat = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', kapat);
    return () => window.removeEventListener('keydown', kapat);
  }, [onClose]);

  if (!acik) return null;
  const fark = Math.abs(gunFarki(cift[0].filmTarihi, cift[1].filmTarihi));

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Film karşılaştırma"
      className="always-dark fixed inset-0 z-[60] h-dvh flex flex-col overflow-hidden bg-slate-950 text-white"
    >
      <header className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm sm:text-base font-bold truncate">{hasta} — Karşılaştırma</h2>
          <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-200 text-xs font-semibold tabular-nums whitespace-nowrap shrink-0">
            {fark === 0 ? 'Aynı gün' : `${fark} gün ara`}
          </span>
        </div>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          aria-label="Kapat"
          className="min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 inline-flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 transition shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      <div className="flex-1 min-h-0 grid grid-cols-1 grid-rows-2 lg:grid-cols-2 lg:grid-rows-1 divide-y lg:divide-y-0 lg:divide-x divide-slate-800">
        {cift.map((film, idx) => (
          <div key={idx} className="flex flex-col min-h-0 min-w-0 overflow-hidden">
            <div className="flex items-center gap-2 px-2.5 py-1.5 bg-slate-900 border-b border-slate-800 shrink-0">
              <span className="px-1.5 py-0.5 rounded bg-slate-800 text-teal-400 text-[11px] font-bold shrink-0">{idx + 1}</span>
              <select
                aria-label={idx === 0 ? 'İlk film' : 'İkinci film'}
                value={film.id}
                onChange={(e) => setIdler((s) => s.map((id, i) => (i === idx ? e.target.value : id)))}
                className="min-w-0 flex-1 min-h-11 sm:min-h-7 rounded-lg bg-slate-800 border border-slate-700 px-2 py-1 text-xs font-semibold text-white outline-none focus:border-teal-400"
              >
                {filmler.map((f) => (
                  <option key={f.id} value={f.id} disabled={f.id === idler[1 - idx]}>
                    {formatDateTR(f.filmTarihi)} · {filmDurumEtiketi(f)} · {f.filmTuru}
                    {f.disNo ? ` (${formatDisNoFdi(f.disNo)})` : ''}
                  </option>
                ))}
              </select>
              <span className="text-[11px] font-semibold text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                {film.gunSonra === 0 ? 'Ameliyat' : `+${film.gunSonra} gün`}
              </span>
            </div>
            <XrayViewer
              src={filmUrlCache[film.storagePath] || filmUrlCache[film.thumbPath] || ''}
              calibrationKey={film.storagePath || String(film.id)}
              filmType={film.filmTuru}
              film={film}
              onEnsureFilmUrl={onEnsureFilmUrl}
              compact
              className="flex-1 min-h-0"
            />
          </div>
        ))}
      </div>
    </div>,
    document.body
  );
}
