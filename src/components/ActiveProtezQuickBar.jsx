import { useMemo } from 'react';
import { Sparkles, Zap } from 'lucide-react';
import { getActiveProtezQuickPresets } from '../lib/protezVakalari';

/**
 * Hastanın açık (teslim edilmemiş) implant üstü / diş destekli sabit protez vakaları için tek tıkla
 * "sıradaki adım" ve diş grubu seçimi. Açık vaka yoksa hiçbir şey çizmez.
 * onApply({ islem, teeth }): islem boşsa yalnız dişler seçilir.
 */
export default function ActiveProtezQuickBar({ records = [], onApply, disabled = false }) {
  const presets = useMemo(() => getActiveProtezQuickPresets(records), [records]);
  if (!presets.length || !onApply) return null;

  return (
    <div className="rounded-xl border border-indigo-200 bg-gradient-to-r from-indigo-50/80 via-white to-white p-2.5 sm:p-3 space-y-2">
      <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-indigo-900">
        <Sparkles className="w-4 h-4 text-indigo-600" />
        Aktif Protez Vakası — Tek Tıkla Seçim
      </div>
      {presets.map((p) => (
        <div
          key={p.id}
          className="rounded-lg border border-indigo-100 bg-white/90 px-2.5 py-2 flex flex-col lg:flex-row lg:items-center gap-2"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white text-[11px] font-bold leading-none">
                {p.aileLabel}
              </span>
              <span className="text-sm font-bold text-slate-900 truncate">{p.title}</span>
            </div>
            <div className="text-xs text-slate-600 mt-0.5">
              {p.sonAsamaLabel && (
                <>
                  Son: <strong className="font-semibold text-slate-800">{p.sonAsamaLabel}</strong>
                </>
              )}
              {p.siradakiAsama && (
                <>
                  {p.sonAsamaLabel ? ' · ' : ''}Sıradaki:{' '}
                  <strong className="font-semibold text-indigo-800">{p.siradakiAsama}</strong>
                </>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {p.siradakiDisler.length > 0 && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => onApply({ islem: p.siradakiIslem, teeth: p.siradakiDisler })}
                title={`${p.siradakiIslem || 'Dişleri seç'} — ${p.siradakiDisler.join(', ')}`}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Zap className="w-3.5 h-3.5" />
                {p.siradakiIslem ? 'Sıradaki Adımı Doldur' : 'Dişleri Seç'}
                <span className="font-normal opacity-90">({p.siradakiDisler.length} diş)</span>
              </button>
            )}
            {p.toothGroups.map((g) => (
              <button
                key={g.id}
                type="button"
                disabled={disabled}
                onClick={() => onApply({ islem: '', teeth: g.teeth })}
                title={g.teeth.join(', ')}
                className="px-2 py-1 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 hover:border-indigo-400 text-indigo-800 text-xs font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
