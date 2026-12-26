import { implantDisleri } from '../lib/cerrahi';

// İmplant yerleştirilirken sorulur: "İyileşme başlığı takıldı mı?" Yanıt implant satırına (implantlar.iyilesme_basligi)
// diş diş yazılır; ayrı işlem, ücret ya da prim oluşturmaz. haric: "Evet" denip başlık takılmayan dişler
export const EMPTY_BASLIK = { answer: '', haric: [] };

export function getBaslikError(value, disNo) {
  if (value?.answer !== 'Evet' && value?.answer !== 'Hayır') return 'Lütfen "İyileşme başlığı takıldı mı?" sorusunu yanıtlayınız.';
  if (value.answer === 'Evet' && implantDisleri(disNo).every((d) => value.haric.includes(d))) {
    return 'Lütfen iyileşme başlığı takılan dişi seçiniz.';
  }
  return '';
}

export default function BaslikChoice({ value, onChange, disNo = '', compact = false }) {
  const v = value || EMPTY_BASLIK;
  const disler = implantDisleri(disNo);
  const dugme = (aktif) =>
    `border text-sm font-semibold transition ${
      aktif ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-indigo-200 bg-white text-slate-700 hover:border-indigo-400'
    }`;
  return (
    <div className={`rounded-xl border border-indigo-200 bg-indigo-50/50 ${compact ? 'p-3' : 'p-4'} space-y-2.5`}>
      <span className="block text-sm font-bold text-indigo-950">İyileşme başlığı takıldı mı? *</span>
      <div className="grid grid-cols-2 gap-2.5">
        {['Evet', 'Hayır'].map((ans) => (
          <button
            key={ans}
            type="button"
            aria-pressed={v.answer === ans}
            onClick={() => onChange({ ...EMPTY_BASLIK, answer: ans })}
            className={`py-2.5 px-3.5 rounded-xl ${dugme(v.answer === ans)}`}
          >
            {ans}
          </button>
        ))}
      </div>
      {v.answer === 'Evet' && disler.length > 1 && (
        <div role="group" aria-label="İyileşme başlığı takılan dişler" className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-600">Takılan dişler:</span>
          {disler.map((d) => {
            const secili = !v.haric.includes(d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={secili}
                onClick={() => onChange({ ...v, haric: secili ? [...v.haric, d] : v.haric.filter((x) => x !== d) })}
                className={`min-w-[2.75rem] px-2 py-1 rounded-lg tabular-nums ${dugme(secili)}`}
              >
                {d}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
