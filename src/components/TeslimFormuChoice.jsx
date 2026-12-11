// Protez teslim edildiğinde sorulur: "Hastaya teslim formu verildi mi?"
// Değer kayda not etiketi olarak yazılır: [Teslim Formu Verildi] / [Teslim Formu Verilmedi]
export const TESLIM_FORMU_VERILDI = 'Verildi';
export const TESLIM_FORMU_VERILMEDI = 'Verilmedi';

export function getTeslimFormuError(value) {
  return value === TESLIM_FORMU_VERILDI || value === TESLIM_FORMU_VERILMEDI
    ? ''
    : 'Lütfen "Hastaya teslim formu verildi mi?" sorusunu yanıtlayınız.';
}

export default function TeslimFormuChoice({ value, onChange, compact = false }) {
  const options = [
    { v: TESLIM_FORMU_VERILDI, label: 'Evet, verildi' },
    { v: TESLIM_FORMU_VERILMEDI, label: 'Hayır, verilmedi' },
  ];
  return (
    <div className={`rounded-xl border border-violet-200 bg-violet-50/60 ${compact ? 'p-3' : 'p-4'} space-y-2.5`}>
      <span className="block text-sm font-bold text-violet-950">Hastaya teslim formu verildi mi? *</span>
      <div className="grid grid-cols-2 gap-2.5">
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            onClick={() => onChange(o.v)}
            className={`py-2.5 px-3.5 rounded-xl border text-sm font-semibold transition ${
              value === o.v
                ? 'border-violet-600 bg-violet-600 text-white'
                : 'border-violet-200 bg-white text-slate-700 hover:border-violet-400'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

