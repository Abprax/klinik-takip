import { SIMAN_OPTIONS } from '../lib/constants';

// "Simante edildi mi?" sorusu (Hızlı Ekle'deki soru ile aynı akış): Evet/Hayır → Geçici/Daimi → siman adı
export const EMPTY_SIMAN = { answer: '', scope: '', material: '', custom: '' };
export const SIMANTE_EDILMEDI = 'Simante Edilmedi';

export function getSimanError(value) {
  const v = value || EMPTY_SIMAN;
  if (v.answer !== 'Evet' && v.answer !== 'Hayır') return 'Lütfen "Simante edildi mi?" sorusunu yanıtlayınız.';
  if (v.answer === 'Evet') {
    if (!v.scope) return 'Lütfen siman tipini (Geçici / Daimi) seçiniz.';
    if (!v.material) return 'Lütfen kullanılan simanı seçiniz.';
    if (v.material === 'Diğer' && !String(v.custom || '').trim()) return 'Lütfen siman adını yazınız.';
  }
  return '';
}

// Kayda yazılan metin: "Simante Edildi (Geçici - Cavex)" / "Simante Edilmedi"
export function buildSimanText(value) {
  const v = value || EMPTY_SIMAN;
  if (v.answer === 'Hayır') return SIMANTE_EDILMEDI;
  if (v.answer !== 'Evet') return '';
  const scopeVal = v.scope || 'Belirsiz';
  const matVal = v.material === 'Diğer' ? String(v.custom || '').trim() || 'Diğer' : v.material || 'Belirsiz';
  return `Simante Edildi (${scopeVal} - ${matVal})`;
}

export default function SimanChoice({ value, onChange, compact = false }) {
  const v = value || EMPTY_SIMAN;
  const btn = (active, strong = false) =>
    `py-2.5 px-3.5 rounded-xl border text-sm font-semibold transition ${
      active
        ? strong
          ? 'border-sky-700 bg-sky-700 text-white'
          : 'border-sky-600 bg-sky-600 text-white'
        : 'border-sky-200 bg-white text-slate-700 hover:border-sky-400'
    }`;
  return (
    <div className={`rounded-xl border border-sky-200 bg-sky-50/60 ${compact ? 'p-3' : 'p-4'} space-y-3`}>
      <span className="block text-sm font-bold text-sky-950">Simante edildi mi? *</span>
      <div className="grid grid-cols-2 gap-2.5">
        {['Evet', 'Hayır'].map((ans) => (
          <button
            key={ans}
            type="button"
            onClick={() => onChange(ans === 'Hayır' ? { ...EMPTY_SIMAN, answer: ans } : { ...v, answer: ans })}
            className={btn(v.answer === ans)}
          >
            {ans}
          </button>
        ))}
      </div>
      {v.answer === 'Evet' && (
        <div className="space-y-2.5 pt-1">
          <div className="grid grid-cols-2 gap-2.5">
            {['Geçici', 'Daimi'].map((sc) => (
              <button
                key={sc}
                type="button"
                onClick={() => onChange({ ...v, scope: sc, material: '', custom: '' })}
                className={btn(v.scope === sc)}
              >
                {sc} Siman
              </button>
            ))}
          </div>
          {v.scope && (
            <div className="flex flex-wrap gap-2">
              {(SIMAN_OPTIONS[v.scope] || []).map((mat) => (
                <button
                  key={mat}
                  type="button"
                  onClick={() => onChange({ ...v, material: mat, custom: mat === 'Diğer' ? v.custom : '' })}
                  className={btn(v.material === mat, true)}
                >
                  {mat}
                </button>
              ))}
            </div>
          )}
          {v.material === 'Diğer' && (
            <input
              type="text"
              value={v.custom}
              onChange={(e) => onChange({ ...v, custom: e.target.value })}
              placeholder="Siman adını yazınız..."
              className="w-full rounded-xl border border-sky-300 bg-white px-3.5 py-2.5 text-sm outline-none"
            />
          )}
        </div>
      )}
    </div>
  );
}
