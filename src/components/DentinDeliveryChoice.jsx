import { FlaskConical, PackageCheck } from 'lucide-react';
import { getRptStage, getRptStageError, isRptAction, REVIZYON_STEP_NAME } from '../lib/labFlows';
import { RptStagePicker } from './LabActionChoice';

export const TESLIM_EDILDI = 'Teslim Edildi';
export const TESLIM_EDILMEDI = 'Teslim Edilmedi (Beklemede)';

/**
 * Dentin provası tamamlanırken sorulan sorular:
 *  1) Protez hastaya teslim edildi mi?
 *     - Evet  → teslim aşaması kaydı dentin provasından hemen sonra otomatik eklenir (labAction: 'done')
 *     - Hayır → 2) İş laba gidecek mi?
 *          - Evet → Glaze mi, RPT mi? (labAction: 'glaze' | 'rpt' → lab listesine otomatik işlenir)
 *          - Hayır → iş yarım kaldı; dentin provası "Teslim Edilmedi" olarak kalır (labAction: 'none')
 *
 * value: { teslim: '' | TESLIM_EDILDI | TESLIM_EDILMEDI, labAction: '' | 'done' | 'lab' | 'glaze' | 'rpt' | 'none' }
 * ('lab' = laba gidecek dendi, glaze/RPT henüz seçilmedi)
 */
// hideLab: geçmiş arşiv kaydında lab sorusu sorulmaz, labAction her zaman 'none' gider
export default function DentinDeliveryChoice({ value, onChange, followUpIslem = '', compact = false, hideLab = false }) {
  const teslim = value?.teslim || '';
  const labAction = value?.labAction || '';
  const followUpLabel = String(followUpIslem || '').split(' — ')[1] || 'Teslim';
  const isRpt = isRptAction(labAction);
  const goesToLab = labAction === 'lab' || labAction === 'glaze' || isRpt;

  const set = (next) => onChange?.({ teslim, labAction, ...next });
  const pad = compact ? 'p-2.5' : 'p-3.5';

  const optBtn = (active, tone = 'teal') =>
    `py-2 px-3 rounded-xl border text-sm font-semibold transition text-left ${
      active
        ? tone === 'amber'
          ? 'border-amber-500 bg-amber-500 text-white'
          : tone === 'slate'
          ? 'border-slate-600 bg-slate-600 text-white'
          : 'border-teal-600 bg-teal-600 text-white'
        : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400'
    }`;

  return (
    <div className={`rounded-xl border border-teal-200 bg-teal-50/60 ${pad} space-y-2.5`}>
      <div className="flex items-center gap-2 text-sm font-bold text-teal-950">
        <PackageCheck className="w-4 h-4 shrink-0" />
        <span>Protez hastaya teslim edildi mi? *</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => set({ teslim: TESLIM_EDILDI, labAction: hideLab ? 'none' : 'done' })}
          className={optBtn(teslim === TESLIM_EDILDI)}
        >
          Teslim Edildi
        </button>
        <button
          type="button"
          onClick={() =>
            set({
              teslim: TESLIM_EDILMEDI,
              labAction: hideLab ? 'none' : teslim === TESLIM_EDILMEDI ? labAction : '',
            })
          }
          className={optBtn(teslim === TESLIM_EDILMEDI)}
        >
          Teslim Edilmedi
        </button>
      </div>

      {teslim && hideLab && (
        <p className="text-xs text-amber-800 leading-snug">
          Geçmiş arşiv kaydı: lab listesine işlenmez
          {teslim === TESLIM_EDILDI ? `, "${followUpLabel}" kaydı primsiz ve saatsiz eklenir.` : '.'}
        </p>
      )}

      {teslim === TESLIM_EDILDI && !hideLab && (
        <p className="text-xs text-teal-800 leading-snug">
          Dentin provasından hemen sonra <b>"{followUpLabel}"</b> kaydı otomatik eklenir; teslim primi ve
          ücret o kayıtta görünür. Laba gelen iş teslim edildi olarak kapanır.
        </p>
      )}

      {teslim === TESLIM_EDILMEDI && !hideLab && (
        <div className="space-y-2 rounded-lg border border-violet-200 bg-violet-50/70 p-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-violet-900">
            <FlaskConical className="w-4 h-4 shrink-0" />
            <span>İş laba gidecek mi? *</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => set({ labAction: goesToLab ? labAction : 'lab' })}
              className={optBtn(goesToLab)}
            >
              Evet, laba gidecek
            </button>
            <button
              type="button"
              onClick={() => set({ labAction: 'none' })}
              className={optBtn(labAction === 'none', 'slate')}
            >
              Hayır
            </button>
          </div>

          {goesToLab && (
            <>
              <div className="text-xs font-semibold text-violet-900">Glaze mi, RPT mi? *</div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => set({ labAction: 'glaze' })}
                  className={optBtn(labAction === 'glaze', 'amber')}
                >
                  <span className="block">Glaze'e Gönder</span>
                  <span className={`block text-[11px] font-normal ${labAction === 'glaze' ? 'text-white/90' : 'text-slate-500'}`}>
                    Laba: Glaze'e Gönderim
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => set({ labAction: isRpt ? labAction : 'rpt' })}
                  className={optBtn(isRpt, 'amber')}
                >
                  <span className="block">RPT (Tekrar)</span>
                  <span className={`block text-[11px] font-normal ${isRpt ? 'text-white/90' : 'text-slate-500'}`}>
                    {getRptStage(labAction) ? `Tekrar gelecek: ${getRptStage(labAction)}` : `Laba: ${REVIZYON_STEP_NAME}`}
                  </span>
                </button>
              </div>
              <RptStagePicker
                islem={followUpIslem}
                value={labAction}
                onChange={(v) => set({ labAction: v })}
              />
            </>
          )}

          {labAction === 'none' && (
            <p className="text-xs text-slate-600 leading-snug">
              Laba iş gönderilmez. Dentin provası primsiz ve <b>"Teslim Edilmedi"</b> olarak kaydedilir.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Seçim tamamlanmadıysa kullanıcıya gösterilecek hata mesajı; tamamsa '' */
export function getDentinDeliveryError(value, followUpIslem = '') {
  const teslim = value?.teslim || '';
  const labAction = value?.labAction || '';
  if (!teslim) return 'Lütfen "Protez hastaya teslim edildi mi?" sorusunu yanıtlayınız.';
  if (teslim === TESLIM_EDILMEDI) {
    if (!labAction) return 'Lütfen "İş laba gidecek mi?" sorusunu yanıtlayınız.';
    if (labAction === 'lab') return "Lütfen işin laba Glaze'e mi yoksa RPT için mi gideceğini seçiniz.";
    if (followUpIslem) return getRptStageError(followUpIslem, labAction);
  }
  return '';
}

/** API'ye gidecek lab yanıtı ('lab' ara durumu gönderilmez) */
export function resolveDentinLabAction(value) {
  const teslim = value?.teslim || '';
  const labAction = value?.labAction || '';
  if (teslim === TESLIM_EDILDI) return 'done';
  if (labAction === 'glaze' || isRptAction(labAction) || labAction === 'none') return labAction;
  return '';
}
