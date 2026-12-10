import { FlaskConical } from 'lucide-react';
import { getLabAutomationForProcedure, REVIZYON_STEP_NAME } from '../lib/labFlows';

/**
 * Protez aşaması tamamlanırken "İş tamamlandı mı, RPT mi?" sorusu.
 * Yanıta göre laba gidecek iş otomatik oluşturulur (api.applyLabAutomation).
 * value: 'done' | 'rpt' | 'none'
 */
export default function LabActionChoice({ islem, value, onChange, compact = false }) {
  const info = getLabAutomationForProcedure(islem);
  if (!info) return null;

  const options = [
    {
      id: 'done',
      label: info.isDelivery ? 'Teslim Edildi' : 'İş Tamamlandı',
      hint: info.nextStep
        ? `Laba: ${info.nextStep}`
        : info.isDelivery
        ? 'Lab işi teslim edildi olarak kapanır'
        : 'Gelen iş kapanır, laba yeni iş gitmez',
    },
    ...(info.glazeStep
      ? [{ id: 'glaze', label: "Glaze'e Gönder", hint: `Laba: ${info.glazeStep}` }]
      : []),
    { id: 'rpt', label: 'RPT (Tekrar)', hint: `Laba: ${REVIZYON_STEP_NAME}` },
    { id: 'none', label: 'Laba İşleme', hint: 'Lab listesine dokunma' },
  ];

  return (
    <div className={`rounded-xl border border-violet-200 bg-violet-50/60 ${compact ? 'p-2.5' : 'p-3'} space-y-2`}>
      <div className="flex items-center gap-2 text-sm font-bold text-violet-900">
        <FlaskConical className="w-4 h-4 shrink-0" />
        <span>
          Lab: {info.protezTuru} — iş tamamlandı mı, RPT mi?
        </span>
      </div>
      <div className={`grid grid-cols-1 gap-1.5 ${options.length > 3 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
        {options.map((o) => {
          const on = value === o.id;
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => onChange(o.id)}
              className={`text-left rounded-lg border px-2.5 py-2 transition ${
                on
                  ? o.id === 'rpt' || o.id === 'glaze'
                    ? 'border-amber-500 bg-amber-500 text-white'
                    : o.id === 'none'
                    ? 'border-slate-600 bg-slate-600 text-white'
                    : 'border-violet-600 bg-violet-600 text-white'
                  : 'border-violet-200 bg-white text-slate-700 hover:border-violet-400'
              }`}
            >
              <span className="block text-sm font-bold leading-tight">{o.label}</span>
              <span className={`block text-[11px] leading-snug mt-0.5 ${on ? 'text-white/90' : 'text-slate-500'}`}>
                {o.hint}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function hasLabAutomation(islem) {
  return Boolean(getLabAutomationForProcedure(islem));
}
