// İmplant üstü 2. ölçü ve sonrasında sorulur: kesilmiş (kronu olmayan) diş de implantlarla birlikte ilerliyor mu?
// "Evet": nota "[Birlikte: 44]" etiketi yazılır; dişin kendi kaydı ayrıca açılır, vaka ve lab işi tek olur.
// value: seçilen dişler; null = henüz yanıtlanmadı, [] = "Hayır"
export const getBirlikteError = (value) =>
  Array.isArray(value) ? '' : 'Lütfen "Kesilmiş diş de dahil mi?" sorusunu yanıtlayınız.';

export default function BirlikteChoice({ value, onChange, disler = [], compact = false }) {
  if (disler.length === 0) return null;
  const evet = Array.isArray(value) && value.length > 0;
  const hayir = Array.isArray(value) && value.length === 0;
  const dugme = (aktif) =>
    `border text-sm font-semibold transition ${
      aktif ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-indigo-200 bg-white text-slate-700 hover:border-indigo-400'
    }`;
  return (
    <div className={`rounded-xl border border-indigo-200 bg-indigo-50/50 ${compact ? 'p-3' : 'p-4'} space-y-2.5`}>
      <div>
        <span className="block text-sm font-bold text-indigo-950">
          {disler.length === 1 ? `Kesilmiş ${disler[0]} numaralı diş de dahil mi? *` : 'Kesilmiş dişler de dahil mi? *'}
        </span>
        <span className="block text-xs text-slate-600">Evet derseniz implantlarla tek iş olarak ilerler, kaydı ayrıca açılır.</span>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <button type="button" aria-pressed={evet} onClick={() => onChange(disler)} className={`py-2.5 px-3.5 rounded-xl ${dugme(evet)}`}>
          Evet
        </button>
        <button type="button" aria-pressed={hayir} onClick={() => onChange([])} className={`py-2.5 px-3.5 rounded-xl ${dugme(hayir)}`}>
          Hayır
        </button>
      </div>
      {evet && disler.length > 1 && (
        <div role="group" aria-label="Birlikte ilerleyen kesilmiş dişler" className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-slate-600">Dahil olan dişler:</span>
          {disler.map((d) => {
            const secili = value.includes(d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={secili}
                onClick={() => onChange(secili ? value.filter((x) => x !== d) : [...value, d])}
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
