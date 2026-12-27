// Ana sayfa kartlarının ortak parçaları
export const DUGME =
  'inline-flex items-center justify-center gap-1 min-h-11 sm:min-h-0 px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap transition';
export const DUGME_SADE = `${DUGME} border-slate-200 bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-700`;
export const DUGME_YESIL = `${DUGME} border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800`;
export const DUGME_TEAL = `${DUGME} border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800`;
export const DUGME_SARI = `${DUGME} border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900`;
export const DUGME_IKON = 'w-11 sm:w-8 px-0!';
export const BAGLANTI = 'inline-flex items-center min-h-11 sm:min-h-0 text-sm font-semibold text-teal-700 hover:underline whitespace-nowrap';
/** Kartın boydan boya tıklanan satırı (katlanan randevular, yarın) */
export const SERIT =
  'w-full min-h-11 px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3 bg-slate-50 text-left text-sm font-semibold text-slate-600 hover:text-slate-900 transition';

const CIP = 'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md align-middle text-xs font-semibold whitespace-nowrap tabular-nums';
const CIP_RENK = {
  kirmizi: 'bg-rose-50 text-rose-700',
  sari: 'bg-amber-50 text-amber-800',
  sade: 'bg-slate-100 text-slate-600',
};
export const Cip = ({ renk = 'sade', children }) => <span className={`${CIP} ${CIP_RENK[renk]}`}>{children}</span>;

export const Kart = ({ children }) => (
  <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">{children}</section>
);

export function KartBasligi({ Icon, baslik, sayi = null, children }) {
  return (
    <div className="px-4 sm:px-5 py-1 sm:py-3 flex items-center justify-between gap-2 border-b border-slate-100">
      <h3 className="min-w-0 text-[0.9375rem] sm:text-base whitespace-nowrap font-bold text-slate-900 flex items-center gap-2">
        {Icon && <Icon className="w-[1.125rem] h-[1.125rem] shrink-0 text-teal-600" aria-hidden="true" />}
        <span>
          {baslik}
          {sayi !== null && <span className="ml-1.5 font-medium text-slate-500 tabular-nums">{sayi}</span>}
        </span>
      </h3>
      <div className="flex items-center gap-2 text-slate-400">{children}</div>
    </div>
  );
}

export function HastaAdi({ hasta, onOpenPatient, className = 'text-[0.9375rem] font-semibold text-slate-900' }) {
  return (
    <button type="button" onClick={() => onOpenPatient?.(hasta)} className={`text-left hover:text-teal-700 transition ${className}`}>
      {hasta}
    </button>
  );
}
