import { ChevronLeft, ChevronRight } from 'lucide-react';
import { gunEkle } from '../lib/orto';
import { haftaBasligi } from '../lib/uzmanHaftasi';
import { IKON_DUGME } from './AyGezgini';
import { DUGME_TEAL } from './BugunOrtak';

/** Haftanın seçimi; hafta: pazartesi günü. sonHafta: kaydı olan son hafta, bu haftadan ilerisine ancak kayıt varsa gidilir. */
export default function HaftaGezgini({ hafta, buHafta, sonHafta, onHafta }) {
  return (
    <div className="flex-1 min-w-0 flex flex-wrap items-center gap-1">
      <div className="w-full sm:w-auto flex items-center gap-1">
        <button type="button" onClick={() => onHafta(gunEkle(hafta, -7))} aria-label="Önceki hafta" title="Önceki hafta" className={IKON_DUGME}>
          <ChevronLeft className="w-4 h-4" aria-hidden="true" />
        </button>
        <h2 aria-live="polite" className="flex-1 sm:flex-none min-w-0 sm:min-w-[13rem] text-center text-base sm:text-lg leading-tight font-bold text-slate-900 tabular-nums">
          {haftaBasligi(hafta)}
        </h2>
        <button
          type="button"
          onClick={() => onHafta(gunEkle(hafta, 7))}
          disabled={hafta >= buHafta && hafta >= sonHafta}
          aria-label="Sonraki hafta"
          title="Sonraki hafta"
          className={IKON_DUGME}
        >
          <ChevronRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      {hafta !== buHafta && (
        <button type="button" onClick={() => onHafta(buHafta)} className={DUGME_TEAL}>
          Bu Hafta
        </button>
      )}
    </div>
  );
}
