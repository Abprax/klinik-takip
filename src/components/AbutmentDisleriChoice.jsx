import { parseRecordTeeth, sortTeethFdi } from '../lib/utils';

// İmplant üstü 1. ölçüde, başlığı çıkarılıp abutmentı hemen takılan dişler (ör. Macros). İsteğe bağlıdır; nota
// "[Abutment: 14]" etiketiyle yazılır: diş şemada abutment görünür, labdan abutment beklenmez.
export default function AbutmentDisleriChoice({ value = [], onChange, disNo = '', compact = false }) {
  const disler = sortTeethFdi(parseRecordTeeth(disNo));
  if (disler.length === 0) return null;
  return (
    <div className={`rounded-xl border border-indigo-200 bg-indigo-50/50 ${compact ? 'p-3' : 'p-4'} space-y-2`}>
      <div>
        <span className="block text-sm font-bold text-indigo-950">Abutmentı takılan diş var mı?</span>
        <span className="block text-xs text-slate-600">Varsa seçin. Seçilen diş için labdan abutment beklenmez.</span>
      </div>
      <div role="group" aria-label="Abutmentı takılan dişler" className="flex flex-wrap gap-1.5">
        {disler.map((d) => {
          const secili = value.includes(d);
          return (
            <button
              key={d}
              type="button"
              aria-pressed={secili}
              onClick={() => onChange(secili ? value.filter((x) => x !== d) : [...value, d])}
              className={`min-w-[2.75rem] px-2 py-1 rounded-lg tabular-nums border text-sm font-semibold transition ${
                secili
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-indigo-200 bg-white text-slate-700 hover:border-indigo-400'
              }`}
            >
              {d}
            </button>
          );
        })}
      </div>
    </div>
  );
}
