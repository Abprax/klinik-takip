import { AlertCircle, CheckCircle2, Info, Pencil, Trash2 } from 'lucide-react';
import { formatDateTR, formatTL, getTeslimFormuDurumu, parseNoteMetadata, sortTeethFdi } from '../lib/utils';
import DisSemasi from './DisSemasi';
import { DoctorBadge } from './DoctorSelect';

export function SvgDefs() {
  return (
    // display: none olmamalı: tarayıcı o zaman url(#grad...) dolgularını boyamıyor
    <svg width="0" height="0" className="fixed w-0 h-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <defs>
        <linearGradient id="gradRoot" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#DFD3BE" />
          <stop offset="45%" stopColor="#F7F0E2" />
          <stop offset="100%" stopColor="#D2C2A8" />
        </linearGradient>
        {/* Arkada kalan (palatal) kök: daha koyu */}
        <linearGradient id="gradRootBack" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#C2B299" />
          <stop offset="50%" stopColor="#DFD2BC" />
          <stop offset="100%" stopColor="#B5A388" />
        </linearGradient>
        <linearGradient id="gradCrown" x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="52%" stopColor="#F8FAFC" />
          <stop offset="88%" stopColor="#E6EDF5" />
          <stop offset="100%" stopColor="#D4DEE9" />
        </linearGradient>
        <linearGradient id="gradImplant" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#64748B" />
          <stop offset="45%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id="gradProsthetic" x1="0%" y1="0%" x2="100%" y2="15%">
          <stop offset="0%" stopColor="#1E40AF" />
          <stop offset="45%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        {/* İmplant aşamaları: iyileşme başlığı, abutment gövdesi / omzu */}
        <linearGradient id="gradHealingTeal" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0F766E" />
          <stop offset="28%" stopColor="#14B8A6" />
          <stop offset="52%" stopColor="#99F6E4" />
          <stop offset="78%" stopColor="#0D9488" />
          <stop offset="100%" stopColor="#115E59" />
        </linearGradient>
        <linearGradient id="gradAbutment" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#94A3B8" />
          <stop offset="35%" stopColor="#F8FAFC" />
          <stop offset="68%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
        <linearGradient id="gradAbutCollar" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#B45309" />
          <stop offset="40%" stopColor="#FDE68A" />
          <stop offset="75%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
        {/* Kesilmiş (prep) diş güdüğü: fildişi-dentin */}
        <linearGradient id="gradPrep" x1="0%" y1="0%" x2="100%" y2="15%">
          <stop offset="0%" stopColor="#DDD6C7" />
          <stop offset="38%" stopColor="#FAF7F0" />
          <stop offset="72%" stopColor="#EEE8DB" />
          <stop offset="100%" stopColor="#CEC6B4" />
        </linearGradient>
        {/* Geçici protez: mat kirli sarı-beyaz plastik */}
        <linearGradient id="gradTempCrown" x1="10%" y1="0%" x2="90%" y2="100%">
          <stop offset="0%" stopColor="#F5EED2" />
          <stop offset="45%" stopColor="#E7DCA8" />
          <stop offset="82%" stopColor="#D6C688" />
          <stop offset="100%" stopColor="#C2B06F" />
        </linearGradient>
        {/* Hareketli protezin akrilik (köksüz) yapay dişi */}
        <linearGradient id="gradDentureTooth" x1="0%" y1="0%" x2="100%" y2="15%">
          <stop offset="0%" stopColor="#FFF7ED" />
          <stop offset="50%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#FDE6D2" />
        </linearGradient>
        {/* Krom-kobalt döküm iskelet (bar, kroşe) */}
        <linearGradient id="gradChrome" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F1F5F9" />
          <stop offset="40%" stopColor="#94A3B8" />
          <stop offset="75%" stopColor="#475569" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
        {/* Hassas tutucunun sarı / altın dişi matris yuvası */}
        <linearGradient id="gradMatrix" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#EAB308" />
          <stop offset="100%" stopColor="#A16207" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function LoadingOverlay({ visible, message }) {
  if (!visible) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-[1px]">
      <div className="bg-white rounded-2xl shadow-xl px-6 py-5 flex flex-col items-center gap-3 border border-slate-100">
        <div className="w-9 h-9 border-4 border-teal-100 border-t-teal-600 rounded-full animate-spin" />
        <span className="text-sm font-medium text-slate-600">{message || 'İşlem yapılıyor...'}</span>
      </div>
    </div>
  );
}

export function ToastContainer({ toasts }) {
  return (
    <div className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-50 flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => {
        const isError = t.type === 'error';
        return (
          <div
            key={t.id}
            role={isError ? 'alert' : 'status'}
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium transition-all duration-300 ${
              isError
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            {isError ? (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            )}
            <span>{t.message}</span>
            {t.dugme && (
              <button type="button" onClick={t.dugme.onClick} className="ml-auto shrink-0 min-h-11 sm:min-h-0 px-3 py-1 rounded-lg font-bold underline hover:bg-emerald-100">
                {t.dugme.etiket}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function KanalUstuDolguBanner({
  hasPatient = true,
  isLoading = false,
  evalResult = null,
  isPrimsizOrAnamnez = false,
  isPlanMode = false,
}) {
  if (!hasPatient) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
        <Info className="w-4 h-4 text-amber-600 shrink-0" />
        <span>Kanal Üstü Dolgu sadece kanal tedavisi yapılmış dişlere eklenebilir. Önce hasta seçiniz.</span>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
        Hastanın kanal tedavisi kayıtları kontrol ediliyor...
      </div>
    );
  }

  if (!evalResult || evalResult.eligibleCanalTeeth.length === 0) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800 flex items-start gap-2">
        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
        <span>
          Bu hastada tamamlanmış kanal tedavisi yapılmış diş bulunmuyor. Kanal Üstü Dolgu sadece kanal
          tedavisi yapılmış dişlere eklenebilir.
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-teal-200 bg-teal-50/50 px-3.5 py-2.5 space-y-2 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-bold text-slate-800">Kanal tedavisi yapılmış dişler:</span>
        {sortTeethFdi(evalResult.eligibleCanalTeeth).map((t) => {
          const isPaid = evalResult.canalMap[t]?.hasPaidCanalPrim;
          return (
            <span
              key={t}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                isPaid
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <span>Diş {t}</span>
              <span className="opacity-80">
                ({isPaid ? 'Kanal primi işlenmiş • 0 ₺' : 'Eski işlem / Primli'})
              </span>
            </span>
          );
        })}
      </div>

      {evalResult.missingCanalTeeth.length > 0 ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-semibold text-rose-800">
          Kanal tedavisi olmayan dişler seçili: {sortTeethFdi(evalResult.missingCanalTeeth).join(', ')}. Sadece kanal
          tedavisi yapılmış dişleri seçiniz.
        </div>
      ) : !isPlanMode && !isPrimsizOrAnamnez && evalResult.isMixedPrimEligibility ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-semibold text-rose-800">
          Kanal primi işlenmiş dişler ({evalResult.paidCanalTeeth.join(', ')}) ile eski işlem / primsiz
          kanal dişleri ({evalResult.primEligibleTeeth.join(', ')}) aynı kayıtta birleştirilemez. Lütfen
          ayrı kayıt olarak ekleyiniz.
        </div>
      ) : !isPlanMode && evalResult.hasTeeth && evalResult.primBlocked ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 font-medium text-amber-900">
          Seçilen diş(ler)de kanal tedavisi primi işlendiği için Kanal Üstü Dolgu primi{' '}
          <strong>0 ₺</strong> olarak kaydedilecektir.
        </div>
      ) : !isPlanMode && evalResult.hasTeeth && evalResult.primAllowed && !isPrimsizOrAnamnez ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-medium text-emerald-800">
          Seçilen diş(ler)de kanal tedavisi eski işlem / primsiz olduğundan Kanal Üstü Dolgu primi
          işlenebilir.
        </div>
      ) : null}
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Evet, Sil',
  cancelLabel = 'Vazgeç',
  olumlu = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4">
      <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 border border-slate-100">
        <div className="flex items-start gap-3">
          <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
              olumlu ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
            }`}>
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900">{title || 'Kaydı Sil'}</h3>
            <p className="text-sm text-slate-600 mt-1">{message}</p>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 text-sm font-medium text-white rounded-xl transition ${
              olumlu ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function RecordItemCard({ rec, doctors = [], onEdit, onDelete, onOpenPatient, onKlinikSec }) {
  const showTeslim =
    rec.teslimDurumu === 'Teslim Edildi' || rec.teslimDurumu === 'Kanal Tamamlandı';
  const meta = parseNoteMetadata(rec.not);
  const teslimFormu = getTeslimFormuDurumu(rec);
  const isRevised = Boolean(meta.revisedTo);
  const dateDisplay = formatDateTR(rec.tarih, rec.not);
  const isUnknownDate = dateDisplay === 'Tarih Belirsiz';

  return (
    <div
      className={`px-4 sm:px-5 py-2.5 hover:bg-slate-50/70 transition flex items-start justify-between gap-3 ${
        isRevised ? 'opacity-65 bg-slate-50/60' : ''
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`text-sm font-semibold tabular-nums ${
              isUnknownDate ? 'px-2 py-0.5 rounded-md text-amber-800 bg-amber-100/80' : 'text-slate-900'
            }`}
          >
            {dateDisplay}
          </span>
          {rec.saat && !isUnknownDate && (
            <span className="text-sm text-slate-500 tabular-nums">
              {rec.saat}
            </span>
          )}
          {onOpenPatient && (
            <button
              type="button"
              onClick={() => onOpenPatient(rec.hasta)}
              className="text-sm font-bold text-slate-900 hover:text-teal-700 truncate transition text-left"
            >
              {rec.hasta}
            </button>
          )}
          <DoctorBadge doktorId={rec.doktorId} doctors={doctors} size="xs" />
          {rec.disNo && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700">
              Diş: <DisSemasi disNo={rec.disNo} size="xs" />
            </span>
          )}
          {meta.implantBrand && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
              {meta.implantBrand}
            </span>
          )}
          {meta.isAnamnez && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-200">
              Anamnez
            </span>
          )}
          {isRevised && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-200 text-slate-700">
              Revize Edildi (0 ₺) → {meta.revisedTo}
            </span>
          )}
          {showTeslim && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-800">
              {rec.teslimDurumu}
            </span>
          )}
          {teslimFormu && (
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                teslimFormu === 'Verildi'
                  ? 'bg-violet-50 text-violet-800 border-violet-200'
                  : 'bg-orange-50 text-orange-800 border-orange-200'
              }`}
            >
              {teslimFormu === 'Verildi' ? 'Teslim formu verildi' : 'Teslim formu verilmedi'}
            </span>
          )}
          {rec.simantasyonDurumu && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-sky-100 text-sky-800">
              {rec.simantasyonDurumu}
            </span>
          )}
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-slate-700">
          <span className={`font-semibold text-slate-800 ${isRevised ? 'line-through text-slate-500' : ''}`}>
            {rec.islem}
          </span>
          <span className="text-slate-400">•</span>
          <span>
            {rec.adet} × {formatTL(rec.birimPrim)} prim
          </span>
        </div>
        {meta.cleanNote && <p className="text-xs text-slate-500 mt-1">{meta.cleanNote}</p>}
        {onKlinikSec && meta.isAnamnez && !isRevised && (
          <button
            type="button"
            onClick={() => onKlinikSec(rec)}
            className="mt-1.5 px-2 py-1 rounded-md border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-700 text-[11px] font-bold transition"
          >
            Klinikte yapılanları seç
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="text-right">
          <div
            className={`text-sm sm:text-base font-bold ${
              isRevised
                ? 'text-slate-400 line-through'
                : rec.toplamPrim > 0
                ? 'text-emerald-700'
                : 'text-slate-400'
            }`}
          >
            {formatTL(rec.toplamPrim)}
          </div>
          {(Number(rec.toplamUcret) || 0) > 0 && (
            <div className={`text-[11px] font-semibold ${isRevised ? 'line-through text-slate-400' : 'text-sky-700'}`}>
              Tahmini: {formatTL(rec.toplamUcret)}
            </div>
          )}
        </div>
        {(onEdit || onDelete) && (
          <div className="flex items-center gap-1">
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(rec)}
                title="Kaydı Düzenle"
                className="p-2 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition"
              >
                <Pencil className="w-4 h-4" />
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(rec)}
                title="Kaydı Sil"
                className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
