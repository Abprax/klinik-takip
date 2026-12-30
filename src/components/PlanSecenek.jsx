import { PLAN_SECENEKLERI, secenekEtiketi } from '../lib/teklifTakip';

/** Plan gruplarının renkleri: '' = ortak kalemler. Renk tek başına anlam taşımaz, her yerde adıyla yazılır. */
export const SECENEK_RENK = {
  '': {
    sade: 'border-slate-300 bg-slate-100 text-slate-800',
    aktif: 'border-slate-800 bg-slate-800 text-white',
    rozet: 'bg-slate-200 text-slate-800',
    kenar: 'border-slate-200',
    baslik: 'bg-slate-50 border-slate-200',
    sema: 'border-slate-300 bg-slate-50/70',
  },
  A: {
    sade: 'border-indigo-200 bg-indigo-50 text-indigo-900',
    aktif: 'border-indigo-600 bg-indigo-600 text-white',
    rozet: 'bg-indigo-600 text-white',
    kenar: 'border-indigo-200',
    baslik: 'bg-indigo-50/70 border-indigo-200',
    sema: 'border-indigo-300 bg-indigo-50/40',
  },
  B: {
    sade: 'border-teal-200 bg-teal-50 text-teal-900',
    aktif: 'border-teal-700 bg-teal-700 text-white',
    rozet: 'bg-teal-700 text-white',
    kenar: 'border-teal-200',
    baslik: 'bg-teal-50/70 border-teal-200',
    sema: 'border-teal-300 bg-teal-50/40',
  },
};

export const PLAN_GRUPLARI = ['', ...PLAN_SECENEKLERI];

export function SecenekRozeti({ kod, notr = false }) {
  return (
    <span className={`shrink-0 px-2 py-0.5 rounded-md text-xs font-bold ${notr ? 'bg-slate-600 text-white' : SECENEK_RENK[kod].rozet}`}>
      {secenekEtiketi(kod)}
    </span>
  );
}

/** Ortak / Seçenek A / Seçenek B düğmeleri. sayilar verilirse kalem sayısı yazılır. */
export function PlanGrubuSecici({ value, onChange, sayilar = null, etiket = 'Plan grubu' }) {
  return (
    <div
      role="group"
      aria-label={etiket}
      className="grid grid-cols-3 sm:inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 gap-1 w-full sm:w-auto"
    >
      {PLAN_GRUPLARI.map((kod) => (
        <button
          key={kod || 'ortak'}
          type="button"
          aria-pressed={value === kod}
          onClick={() => onChange(kod)}
          className={`min-h-10 px-2 sm:px-3 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold inline-flex items-center justify-center ${
            value === kod ? SECENEK_RENK[kod].aktif : 'border-transparent text-slate-700 hover:bg-white'
          }`}
        >
          {secenekEtiketi(kod)}
          {sayilar && ` (${sayilar[kod] || 0})`}
        </button>
      ))}
    </div>
  );
}
