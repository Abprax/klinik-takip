import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ayAdi, ayKaydir } from '../lib/tahsilat';
import { DUGME_TEAL } from './BugunOrtak';

export const IKON_DUGME =
  'inline-flex items-center justify-center shrink-0 w-11 h-11 sm:w-8 sm:h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 transition';

/** Finans sayfalarının ay seçimi. sonAy: kaydı olan son ay; bu aydan ilerisine ancak kayıt varsa gidilir. */
export default function AyGezgini({ ay, buAy, sonAy, onAy }) {
  return (
    <div className="min-w-0 flex flex-wrap items-center gap-1">
      <button type="button" onClick={() => onAy(ayKaydir(ay, -1))} aria-label="Önceki ay" title="Önceki ay" className={IKON_DUGME}>
        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
      </button>
      <h2 aria-live="polite" className="min-w-[7.5rem] sm:min-w-[8.5rem] text-center text-base sm:text-lg font-bold text-slate-900 tabular-nums">
        {ayAdi(ay)}
      </h2>
      <button
        type="button"
        onClick={() => onAy(ayKaydir(ay, 1))}
        disabled={ay >= buAy && ay >= sonAy}
        aria-label="Sonraki ay"
        title="Sonraki ay"
        className={IKON_DUGME}
      >
        <ChevronRight className="w-4 h-4" aria-hidden="true" />
      </button>
      {ay !== buAy && (
        <button type="button" onClick={() => onAy(buAy)} className={DUGME_TEAL}>
          Bu Ay
        </button>
      )}
    </div>
  );
}
