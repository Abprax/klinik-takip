import { FlaskConical, RotateCcw } from 'lucide-react';
import {
  buildRptAction,
  getAutoLabAction,
  getLabAutomationForProcedure,
  getRptStage,
  getRptStageOptions,
  isRptAction,
  LAB_KARARI_ITEM,
  REVIZYON_STEP_NAME,
  YUKSEKLIK_LAB_ACTIONS,
} from '../lib/labFlows';

/**
 * RPT seçildiğinde "hangi aşama labdan tekrar gelecek?" sorusu.
 * value: 'rpt' | 'rpt:<aşama>' — seçim yapılınca 'rpt:<aşama>' döner.
 */
export function RptStagePicker({ islem, value, onChange }) {
  const options = getRptStageOptions(islem);
  if (!isRptAction(value) || options.length === 0) return null;
  const selected = getRptStage(value);
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 space-y-1.5">
      <div className="flex items-center gap-1.5 text-sm font-bold text-amber-900">
        <RotateCcw className="w-4 h-4 shrink-0" />
        <span>RPT — hangi aşama labdan tekrar gelecek? *</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {options.map((st) => {
          const on = selected === st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => onChange(buildRptAction(st))}
              className={`text-left rounded-lg border px-2.5 py-1.5 text-sm font-semibold transition ${
                on
                  ? 'border-amber-500 bg-amber-500 text-white'
                  : 'border-amber-200 bg-white text-slate-700 hover:border-amber-400'
              }`}
            >
              {st}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onChange(buildRptAction(LAB_KARARI_ITEM))}
          className={`text-left rounded-lg border border-dashed px-2.5 py-1.5 text-sm font-semibold transition sm:col-span-2 ${
            selected === LAB_KARARI_ITEM
              ? 'border-amber-500 bg-amber-500 text-white'
              : 'border-amber-300 bg-white text-slate-700 hover:border-amber-400'
          }`}
        >
          Lab karar verecek
          <span className={`block text-[11px] font-normal ${selected === LAB_KARARI_ITEM ? 'text-white/90' : 'text-slate-500'}`}>
            Hangi aşamanın geldiği, iş labdan gelince seçilir
          </span>
        </button>
      </div>
    </div>
  );
}

/**
 * Protez aşaması tamamlanırken "İş tamamlandı mı, RPT mi?" sorusu.
 * Yanıta göre laba gidecek iş otomatik oluşturulur (api.applyLabAutomation).
 * value: 'done' | 'glaze' | 'rpt' | 'rpt:<aşama>' | 'none'
 */
export default function LabActionChoice({ islem, value, onChange, compact = false }) {
  const info = getLabAutomationForProcedure(islem);
  if (!info) return null;

  // Yükseklik kontrolünde varsayılan "ağız içinde bitti": boş / geçersiz değer 'none' seçili görünür
  const effectiveValue = info.isYukseklikKontrolu && !YUKSEKLIK_LAB_ACTIONS[value] ? 'none' : value;

  const options = info.isYukseklikKontrolu
    ? [
        { id: 'none', label: 'Hayır, ağız içinde bitti', hint: 'Laba gitmez' },
        { id: 'yukseklik_tamir', label: 'Porselen Yığma / Tamir', hint: 'Osman Abi: metal açığa çıktıysa' },
        { id: 'yukseklik_glaze', label: 'Yeniden Glaze', hint: 'Osman Abi: aşındırılan yer parlatılacaksa' },
      ]
    : info.isTamir
    ? [
        { id: 'none', label: 'Ağız İçinde Tamir', hint: 'Dolguyla kapatıldı, laba gitmez' },
        { id: 'tamir_sabit', label: 'Laba — Sabit Protez', hint: 'Osman Abi: porselen yığma vb.' },
        { id: 'tamir_hareketli', label: 'Laba — Hareketli Protez', hint: 'Hacı Abi: kaide kırığı, diş ekleme vb.' },
      ]
    : info.isDesimante
    ? [
        { id: 'done', label: 'Laba Gönder', hint: `Laba: ${info.nextStep}` },
        { id: 'none', label: 'Laba İşleme', hint: 'Lab listesine dokunma' },
      ]
    : [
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
          {info.isYukseklikKontrolu
            ? 'Protez laba gidecek mi?'
            : info.isTamir
            ? 'Protez nerede tamir edildi? *'
            : info.isDesimante
            ? 'Lab: Protez ve abutment ayrılmak üzere laba gidecek mi?'
            : `Lab: ${info.protezTuru} — iş tamamlandı mı, RPT mi?`}
        </span>
      </div>
      <div className={`grid grid-cols-1 gap-1.5 ${options.length > 3 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
        {options.map((o) => {
          const on = o.id === 'rpt' ? isRptAction(value) : effectiveValue === o.id;
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => {
                // RPT'ye tekrar basmak seçilmiş aşamayı silmesin
                if (o.id === 'rpt' && isRptAction(value)) return;
                onChange(o.id);
              }}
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
                {o.id === 'rpt' && getRptStage(value) ? `Tekrar gelecek: ${getRptStage(value)}` : o.hint}
              </span>
            </button>
          );
        })}
      </div>
      <RptStagePicker islem={islem} value={value} onChange={onChange} />
    </div>
  );
}

/** Laba gidecek mi sorusu sorulacak mı? Otomatik giden işlemler (desimante) sorulmaz. */
export function hasLabAutomation(islem) {
  return Boolean(getLabAutomationForProcedure(islem)) && !getAutoLabAction(islem);
}
