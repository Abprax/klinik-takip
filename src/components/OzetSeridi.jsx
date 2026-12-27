import { useMemo } from 'react';
import { AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { buildBorcHesaplari } from '../lib/borcTakip';
import { formatTL } from '../lib/utils';

export function TutarGozu({ gizli, onToggle, className = '' }) {
  const label = gizli ? 'Tutarları göster' : 'Tutarları gizle';
  const Icon = gizli ? EyeOff : Eye;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={gizli}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center shrink-0 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition ${className}`}
    >
      <Icon className="w-4 h-4" />
    </button>
  );
}

const AYRAC =
  "sm:relative sm:pl-4 lg:pl-6 sm:before:content-[''] sm:before:absolute sm:before:left-0 sm:before:top-1/2 sm:before:-translate-y-1/2 sm:before:h-7 sm:before:w-px sm:before:bg-slate-200";
const ETIKET = 'block text-xs font-medium text-slate-500 whitespace-nowrap';
const RAKAM = 'text-lg leading-tight font-semibold text-slate-900 tabular-nums whitespace-nowrap';

/** Yönetici ana sayfası: günün ve ayın rakamları ile borçlar, tek ince şeritte */
export default function OzetSeridi({ bugun, ay, ayAdi, hastalar, todayIso, tutar, gizli, onToggle, onOpenBorclar }) {
  const hesaplar = useMemo(() => buildBorcHesaplari({ patients: hastalar, todayIso }), [hastalar, todayIso]);
  const sozGecen = hesaplar.filter((h) => h.soz?.gecti).length;
  const ogeler = [
    ['Bugünkü işlem', bugun.recordsCount],
    ['Bugünkü tahsilat', tutar(bugun.collected)],
    [`${ayAdi} tahsilatı`, tutar(ay.monthlyCollected)],
    [`${ayAdi} primi`, tutar(ay.totalPrim)],
  ];
  return (
    <div className="relative border-y border-slate-200 py-2.5 sm:py-2 sm:pr-10 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-x-4 lg:gap-x-6 sm:gap-y-2">
      {ogeler.map(([etiket, deger], i) => (
        <div key={etiket} className={`${i > 0 ? AYRAC : ''} ${i === 1 ? 'pr-11 sm:pr-0' : ''}`}>
          <span className={ETIKET}>{etiket}</span>
          <span className={RAKAM}>{deger}</span>
        </div>
      ))}
      {hesaplar.length > 0 && (
        <button
          type="button"
          onClick={onOpenBorclar}
          className={`group col-span-2 text-left border-t border-slate-200 pt-2.5 sm:border-0 sm:pt-0 ${AYRAC}`}
        >
          <span className={`${ETIKET} group-hover:text-teal-700 group-hover:underline`}>Borçlar · {hesaplar.length} hesap →</span>
          <span className="flex items-center gap-2">
            <span className={RAKAM}>{tutar(hesaplar.reduce((t, h) => t + h.kalan, 0))}</span>
            {sozGecen > 0 && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 whitespace-nowrap">
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                {sozGecen} söz geçti
              </span>
            )}
          </span>
        </button>
      )}
      <TutarGozu gizli={gizli} onToggle={onToggle} className="absolute right-0 top-1 w-11 h-11 sm:top-1/2 sm:-translate-y-1/2 sm:w-8 sm:h-8" />
    </div>
  );
}

export const tutarYaz = (gizli) => (n) => (gizli ? '•••• ₺' : formatTL(n));
