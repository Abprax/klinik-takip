import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Eraser,
  Paintbrush,
  RotateCcw,
  X,
} from 'lucide-react';
import { FDI_LOWER, FDI_PRIMARY_LOWER, FDI_PRIMARY_UPPER, FDI_UPPER } from '../lib/constants';
import { addTreatmentPlanItemsBatch } from '../lib/api';
import {
  formatDisNoFdi,
  computePatientOdontogram,
  computePlannedOdontogram,
  formatTL,
  getProcedureDefaultFee,
  groupContiguousBridgeTeeth,
  toIsoDateLocal,
} from '../lib/utils';
import { IMPLANT_SOKUMU_ISLEM, KRON_KOPRU_SOKUMU_ISLEM } from '../lib/procedureCatalog';
import DoctorSelect from './DoctorSelect';
import Odontogram from './Odontogram';

// Sıra = plan kalemlerinin sırası: önce eski protez / implant sökülür, sonra çekim ve yeni tedaviler.
export const TREATMENT_PLAN_BRUSHES = [
  { id: 'kron_sokum', label: 'Kron / Köprü Sökümü', islem: KRON_KOPRU_SOKUMU_ISLEM, badge: 'Sök', colorCls: 'border-stone-300 bg-stone-50 text-stone-800', activeCls: 'border-stone-700 bg-stone-700 text-white ring-2 ring-stone-500/30' },
  { id: 'implant_sokum', label: 'İmplant Sökümü', islem: IMPLANT_SOKUMU_ISLEM, badge: 'İSk', colorCls: 'border-zinc-300 bg-zinc-50 text-zinc-800', activeCls: 'border-zinc-700 bg-zinc-700 text-white ring-2 ring-zinc-500/30' },
  { id: 'cekim', label: 'Çekim', islem: 'Çekim', badge: 'X', colorCls: 'border-rose-300 bg-rose-50 text-rose-800', activeCls: 'border-rose-600 bg-rose-600 text-white ring-2 ring-rose-500/30' },
  { id: 'gomulu_cekim', label: 'Gömülü Çekim', islem: 'Gömülü Diş Çekimi (Kemik Retansiyonlu)', badge: 'GÇ', colorCls: 'border-purple-300 bg-purple-50 text-purple-800', activeCls: 'border-purple-600 bg-purple-600 text-white ring-2 ring-purple-500/30' },
  { id: 'radix_cekim', label: 'Kök Artığı Çekimi', islem: 'Kök Artığı / Komplike Çekim', badge: 'KÇ', colorCls: 'border-amber-300 bg-amber-50 text-amber-800', activeCls: 'border-amber-700 bg-amber-700 text-white ring-2 ring-amber-500/30' },
  { id: 'dolgu', label: 'Dolgu', islem: 'Dolgu', badge: 'Dlg', colorCls: 'border-sky-300 bg-sky-50 text-sky-800', activeCls: 'border-sky-600 bg-sky-600 text-white ring-2 ring-sky-500/30' },
  { id: 'estetik_dolgu', label: 'Estetik Dolgu', islem: 'Estetik Dolgu', badge: 'Est', colorCls: 'border-cyan-300 bg-cyan-50 text-cyan-800', activeCls: 'border-cyan-600 bg-cyan-600 text-white ring-2 ring-cyan-500/30' },
  { id: 'kanal', label: 'Kanal Tedavisi', islem: 'Kanal Dolumu (Obturasyon)', badge: 'Knl', colorCls: 'border-red-300 bg-red-50 text-red-800', activeCls: 'border-red-600 bg-red-600 text-white ring-2 ring-red-500/30' },
  { id: 'retreatment', label: 'Kanal Yenileme', islem: 'Kanal Dolumu (RT)', badge: 'Ret', colorCls: 'border-orange-300 bg-orange-50 text-orange-800', activeCls: 'border-orange-600 bg-orange-600 text-white ring-2 ring-orange-500/30' },
  { id: 'post', label: 'Fiber Post', islem: 'Fiber Post / Vidalı Post Uygulaması', badge: 'Pst', colorCls: 'border-violet-300 bg-violet-50 text-violet-800', activeCls: 'border-violet-700 bg-violet-700 text-white ring-2 ring-violet-500/30' },
  { id: 'implant', label: 'İmplant', islem: 'İmplant Yerleştirme', badge: '🔩', colorCls: 'border-slate-300 bg-slate-50 text-slate-800', activeCls: 'border-slate-700 bg-slate-700 text-white ring-2 ring-slate-500/30' },
  { id: 'porselen', label: 'Porselen Kron', islem: 'Porselen Kron / Köprü', isProsthesis: true, badge: 'Prs', colorCls: 'border-blue-300 bg-blue-50 text-blue-800', activeCls: 'border-blue-600 bg-blue-600 text-white ring-2 ring-blue-500/30' },
  { id: 'zirkon', label: 'Zirkon Kron', islem: 'Zirkon Kron / Köprü', isProsthesis: true, badge: 'Zrk', colorCls: 'border-indigo-300 bg-indigo-50 text-indigo-800', activeCls: 'border-indigo-600 bg-indigo-600 text-white ring-2 ring-indigo-500/30' },
  { id: 'emax', label: 'E-max / Lamine', islem: 'E-max / Tam Seramik Kron', isProsthesis: true, badge: 'Emx', colorCls: 'border-fuchsia-300 bg-fuchsia-50 text-fuchsia-800', activeCls: 'border-fuchsia-600 bg-fuchsia-600 text-white ring-2 ring-fuchsia-500/30' },
  { id: 'implant_porselen', label: 'İmplant Üstü Porselen', islem: 'İmplant Üstü Porselen', isProsthesis: true, badge: 'İÜP', colorCls: 'border-teal-300 bg-teal-50 text-teal-800', activeCls: 'border-teal-600 bg-teal-600 text-white ring-2 ring-teal-500/30' },
  { id: 'implant_zirkon', label: 'İmplant Üstü Zirkon', islem: 'İmplant Üstü Zirkon', isProsthesis: true, badge: 'İÜZ', colorCls: 'border-emerald-300 bg-emerald-50 text-emerald-800', activeCls: 'border-emerald-600 bg-emerald-600 text-white ring-2 ring-emerald-500/30' },
];

const PROSTHESIS_BRUSH_IDS = ['porselen', 'zirkon', 'emax', 'implant_porselen', 'implant_zirkon'];

function getAdjacentTooth(toothNum, delta) {
  for (const jaw of [FDI_UPPER, FDI_LOWER, FDI_PRIMARY_UPPER, FDI_PRIMARY_LOWER]) {
    const idx = jaw.indexOf(toothNum);
    if (idx !== -1) {
      const nextIdx = idx + delta;
      return nextIdx >= 0 && nextIdx < jaw.length ? jaw[nextIdx] : null;
    }
  }
  return null;
}

export default function TreatmentPlanBrushModal({
  open,
  hastaAdi,
  defaultDoktorId = '',
  doctors = [],
  tarife = [],
  patientRecords = [],
  plans = [],
  onClose,
  onSaved,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [activeBrush, setActiveBrush] = useState('zirkon');
  const [draftMap, setDraftMap] = useState({});
  const [feeOverrides, setFeeOverrides] = useState({});
  const [showPrimaryTeeth, setShowPrimaryTeeth] = useState(false);
  const [showExistingMouth, setShowExistingMouth] = useState(true);
  const [shiftTargetTooth, setShiftTargetTooth] = useState(null);
  const [doktorId, setDoktorId] = useState(defaultDoktorId || '');
  const [tarih, setTarih] = useState('');
  const [durum, setDurum] = useState('Planlandı');
  const [not, setNot] = useState('');

  useEffect(() => {
    if (!open) return;
    setActiveBrush('zirkon');
    setDraftMap({});
    setFeeOverrides({});
    setShiftTargetTooth(null);
    setDoktorId(defaultDoktorId || '');
    setTarih('');
    setDurum('Planlandı');
    setNot('');
  }, [open, defaultDoktorId]);

  const groupedPlanItems = useMemo(() => {
    const byBrush = {};
    Object.entries(draftMap).forEach(([toothStr, brushes]) => {
      const num = Number(toothStr);
      (brushes || []).forEach((bId) => {
        if (!byBrush[bId]) byBrush[bId] = [];
        byBrush[bId].push(num);
      });
    });

    const items = [];
    TREATMENT_PLAN_BRUSHES.forEach((brush) => {
      const teeth = (byBrush[brush.id] || []).sort((a, b) => a - b);
      if (teeth.length === 0) return;

      if (brush.isProsthesis) {
        groupContiguousBridgeTeeth(teeth).forEach((grp) => {
          const itemKey = `${brush.id}-${grp.join('_')}`;
          const defaultFee = getProcedureDefaultFee(brush.islem, tarife);
          items.push({
            itemKey,
            brushId: brush.id,
            badge: brush.badge,
            label: brush.label,
            islem: brush.islem,
            disNo: grp.join(', '),
            teeth: grp,
            adet: grp.length,
            defaultFee,
          });
        });
      } else {
        const itemKey = brush.id;
        const defaultFee = getProcedureDefaultFee(brush.islem, tarife);
        items.push({
          itemKey,
          brushId: brush.id,
          badge: brush.badge,
          label: brush.label,
          islem: brush.islem,
          disNo: teeth.join(', '),
          teeth,
          adet: teeth.length,
          defaultFee,
        });
      }
    });
    return items;
  }, [draftMap, tarife]);

  const resolvedPlanItems = useMemo(
    () =>
      groupedPlanItems.map((it) => {
        const hasOverride = Object.prototype.hasOwnProperty.call(feeOverrides, it.itemKey);
        const rawFee = hasOverride ? Number(feeOverrides[it.itemKey]) : it.defaultFee;
        const birimUcret = Number.isFinite(rawFee) && rawFee >= 0 ? rawFee : 0;
        return {
          ...it,
          birimUcret,
          toplamUcret: it.adet * birimUcret,
        };
      }),
    [groupedPlanItems, feeOverrides]
  );

  const totalEstimatedFee = useMemo(
    () => resolvedPlanItems.reduce((sum, it) => sum + it.toplamUcret, 0),
    [resolvedPlanItems]
  );

  const previewOdontogramMap = useMemo(() => {
    const today = toIsoDateLocal(new Date());

    const syntheticDraftRecords = resolvedPlanItems.map((it, idx) => ({
      // Sıfır dolgulu sıra: önizlemede söküm, aynı günkü yeni protezden önce işlensin
      id: `draft-plan-${String(idx).padStart(3, '0')}-${it.itemKey}`,
      tarih: today,
      saat: '',
      hasta: hastaAdi,
      disNo: it.disNo,
      islem: it.islem,
      adet: it.adet,
      birimPrim: 0,
      toplamPrim: 0,
      not: '[Plan]',
      teslimDurumu: '',
    }));

    const combined = showExistingMouth
      ? [...(patientRecords || []), ...syntheticDraftRecords]
      : syntheticDraftRecords;

    return computePatientOdontogram(combined);
  }, [patientRecords, resolvedPlanItems, showExistingMouth, hastaAdi]);

  // Kayıtlı aktif planlar ana şemadaki gibi kesikli "plan" katmanıyla gösterilir
  const savedPlannedMap = useMemo(
    () =>
      showExistingMouth
        ? computePlannedOdontogram(plans, computePatientOdontogram(patientRecords || []))
        : {},
    [plans, patientRecords, showExistingMouth]
  );

  // Hastanın mevcut ağız durumu: gömülü (impacted) dişe "Çekim" fırçası gömülü çekime çevrilir
  const existingOdontogramMap = useMemo(
    () => computePatientOdontogram(patientRecords || []),
    [patientRecords]
  );

  if (!open) return null;

  const isImpactedTooth = (num) => Boolean(existingOdontogramMap?.[num]?.impacted);
  // Diş için gerçekte uygulanacak fırça: düz çekim + gömülü diş → gömülü çekim
  const resolveBrushForTooth = (brushId, num) =>
    brushId === 'cekim' && isImpactedTooth(num) ? 'gomulu_cekim' : brushId;

  const handleToggleTooth = (num) => {
    if (activeBrush === 'shift') {
      if ((draftMap[num] || []).length === 0) {
        showToast?.(`Diş ${num} üzerinde kaydırılacak taslak işlem yok.`, 'error');
        setShiftTargetTooth(null);
        return;
      }
      setShiftTargetTooth(num);
      return;
    }

    setShiftTargetTooth(null);
    const brushId = activeBrush === 'eraser' ? activeBrush : resolveBrushForTooth(activeBrush, num);
    if (brushId !== activeBrush && !(draftMap[num] || []).includes(brushId)) {
      showToast?.(`Diş ${num} gömülü: "Gömülü Diş Çekimi (Kemik Retansiyonlu)" olarak planlandı.`, 'info');
    }
    setDraftMap((prev) => {
      const next = { ...prev };
      if (brushId === 'eraser') {
        delete next[num];
        return next;
      }
      const current = next[num] || [];
      if (current.includes(brushId)) {
        const filtered = current.filter((b) => b !== brushId);
        if (filtered.length === 0) delete next[num];
        else next[num] = filtered;
        return next;
      }
      let updated = [...current];
      if (PROSTHESIS_BRUSH_IDS.includes(brushId)) {
        updated = updated.filter((b) => !PROSTHESIS_BRUSH_IDS.includes(b));
      }
      updated.push(brushId);
      next[num] = updated;
      return next;
    });
  };

  const handleShiftTooth = (delta) => {
    if (!shiftTargetTooth) return;
    const targetTooth = getAdjacentTooth(shiftTargetTooth, delta);
    if (!targetTooth) {
      showToast?.('Bu yönde komşu diş bulunmuyor.', 'error');
      return;
    }
    setDraftMap((prev) => {
      const sourceBrushes = prev[shiftTargetTooth] || [];
      if (sourceBrushes.length === 0) return prev;
      const next = { ...prev };
      delete next[shiftTargetTooth];
      let merged = [...(next[targetTooth] || [])];
      sourceBrushes.forEach((bId) => {
        if (PROSTHESIS_BRUSH_IDS.includes(bId)) {
          merged = merged.filter((m) => !PROSTHESIS_BRUSH_IDS.includes(m));
        }
        if (!merged.includes(bId)) merged.push(bId);
      });
      next[targetTooth] = merged;
      return next;
    });
    setShiftTargetTooth(targetTooth);
  };

  const handleArchToggle = (archTeeth) => {
    if (activeBrush === 'shift') {
      showToast?.('Kaydır aracı çene kısayoluyla kullanılamaz.', 'error');
      return;
    }
    setShiftTargetTooth(null);
    if (activeBrush === 'cekim') {
      const gomululer = archTeeth.filter(isImpactedTooth);
      const allHaveNow = archTeeth.every((t) =>
        (draftMap[t] || []).includes(resolveBrushForTooth(activeBrush, t))
      );
      if (gomululer.length > 0 && !allHaveNow) {
        showToast?.(
          `Gömülü diş${gomululer.length > 1 ? 'ler' : ''} (${gomululer.join(', ')}) "Gömülü Diş Çekimi (Kemik Retansiyonlu)" olarak planlandı.`,
          'info'
        );
      }
    }
    setDraftMap((prev) => {
      const next = { ...prev };
      if (activeBrush === 'eraser') {
        archTeeth.forEach((t) => {
          delete next[t];
        });
        return next;
      }
      const allHave = archTeeth.every((t) => (next[t] || []).includes(resolveBrushForTooth(activeBrush, t)));
      archTeeth.forEach((t) => {
        const brushId = resolveBrushForTooth(activeBrush, t);
        const cur = next[t] || [];
        if (allHave) {
          const filtered = cur.filter((b) => b !== brushId);
          if (filtered.length === 0) delete next[t];
          else next[t] = filtered;
        } else {
          let updated = [...cur];
          if (PROSTHESIS_BRUSH_IDS.includes(brushId)) {
            updated = updated.filter((b) => !PROSTHESIS_BRUSH_IDS.includes(b));
          }
          if (!updated.includes(brushId)) updated.push(brushId);
          next[t] = updated;
        }
      });
      return next;
    });
  };

  const handleSave = async () => {
    if (resolvedPlanItems.length === 0) {
      showToast?.('Lütfen diş şemasından en az bir işlem işaretleyin.', 'error');
      return;
    }
    const effectiveDoctorId = doktorId || '';
    const effectiveTarih = tarih || '';
    const cleanNote = not.trim();

    showLoading?.('Tedavi planı kalemleri kaydediliyor...');
    try {
      const payloadItems = resolvedPlanItems.map((it) => ({
        hasta: hastaAdi,
        doktorId: effectiveDoctorId,
        tarih: effectiveTarih,
        disNo: it.disNo,
        islem: it.islem,
        adet: it.adet,
        birimUcret: it.birimUcret,
        durum,
        not: cleanNote,
      }));
      const res = await addTreatmentPlanItemsBatch(payloadItems);
      hideLoading?.();
      showToast?.(res.message || 'Tedavi planı kaydedildi.', 'success');
      await onSaved?.();
      onClose?.();
    } catch (err) {
      hideLoading?.();
      showToast?.(err.message || 'Tedavi planı kaydedilemedi.', 'error');
    }
  };

  const draftToothNumbers = Object.keys(draftMap).map(Number);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-2.5 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-[98vw] max-w-[2200px] p-4 sm:p-6 border border-slate-200 space-y-4 my-auto h-[95vh] overflow-y-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <Paintbrush className="w-6 h-6 text-indigo-600" />
              {hastaAdi} — Şemadan Hızlı Tedavi Planlama
            </h3>
            <p className="text-sm text-slate-500">
              Yapılacak işlem fırçasını seçip dişlere dokunun. Bitişik kron/köprü dişleri otomatik köprü grubu olur.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowExistingMouth((v) => !v)}
              className={`px-3 py-2 rounded-xl border text-sm font-semibold transition ${
                showExistingMouth
                  ? 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
                  : 'border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
              }`}
            >
              {showExistingMouth ? 'Mevcut + Plan Gösteriliyor' : 'Sadece Yeni Plan Taslağı'}
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Kapat"
              className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Fırça Paleti */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Planlama Fırça Paleti
            </span>
            {draftToothNumbers.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDraftMap({});
                  setFeeOverrides({});
                  setShiftTargetTooth(null);
                }}
                className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-rose-600"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Taslağı Temizle
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 2xl:grid-cols-8 gap-2">
            {TREATMENT_PLAN_BRUSHES.map((b) => {
              const isActive = activeBrush === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setActiveBrush(b.id);
                    setShiftTargetTooth(null);
                  }}
                  className={`px-2.5 py-2 rounded-xl border text-sm font-semibold transition flex items-center gap-2 text-left ${
                    isActive ? b.activeCls : `${b.colorCls} hover:opacity-90`
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${
                      isActive ? 'bg-white/20 text-white' : 'bg-white/90 text-slate-800'
                    }`}
                  >
                    {b.badge}
                  </span>
                  <span className="truncate">{b.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                setActiveBrush('eraser');
                setShiftTargetTooth(null);
              }}
              className={`px-2.5 py-2 rounded-xl border text-sm font-semibold transition flex items-center gap-2 ${
                activeBrush === 'eraser'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Eraser className="w-4 h-4 shrink-0" />
              <span>Silgi</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveBrush('shift')}
              className={`px-2.5 py-2 rounded-xl border text-sm font-semibold transition flex items-center gap-2 ${
                activeBrush === 'shift'
                  ? 'border-violet-700 bg-violet-700 text-white'
                  : 'border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4 shrink-0" />
              <span>Kaydır</span>
            </button>
          </div>

          {activeBrush === 'shift' && (
            <div className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 flex items-center justify-between gap-2">
              {shiftTargetTooth ? (
                <>
                  <span className="text-sm font-bold text-violet-950">
                    Diş {shiftTargetTooth} seçili:
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleShiftTooth(-1)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-violet-300 text-sm font-semibold inline-flex items-center gap-1"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Sola Al
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShiftTooth(1)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-violet-300 text-sm font-semibold inline-flex items-center gap-1"
                    >
                      Sağa Al <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              ) : (
                <span className="text-sm text-violet-900">
                  Kaydırmak istediğiniz taslak işlemli dişe tıklayın.
                </span>
              )}
            </div>
          )}
        </div>

        {/* İnteraktif Odontogram */}
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/30 p-3 sm:p-4">
          <Odontogram
            mode="interactive"
            size="lg"
            odontogramMap={previewOdontogramMap}
            plannedOdontogramMap={savedPlannedMap}
            selectedTeeth={draftToothNumbers}
            showPrimaryTeeth={showPrimaryTeeth}
            onTogglePrimary={() => setShowPrimaryTeeth((v) => !v)}
            onToggleTooth={handleToggleTooth}
            onSelectArch={(lbl) => {
              if (lbl === 'Tüm Çene (Alt + Üst)') handleArchToggle([...FDI_UPPER, ...FDI_LOWER]);
              else if (lbl === 'Üst Çene') handleArchToggle(FDI_UPPER);
              else if (lbl === 'Alt Çene') handleArchToggle(FDI_LOWER);
            }}
            onClearTeeth={() => {
              setDraftMap({});
              setFeeOverrides({});
              setShiftTargetTooth(null);
            }}
          />
        </div>

        {/* Gruplanmış Kalemler ve Birim Ücret Düzenleme */}
        {resolvedPlanItems.length > 0 && (
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-3.5 py-2 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-700">
                Oluşturulacak Plan Kalemleri ({resolvedPlanItems.length})
              </span>
              <span className="text-sm font-bold text-indigo-700">
                Tahmini Toplam: {formatTL(totalEstimatedFee)}
              </span>
            </div>
            <div className="divide-y divide-slate-100 max-h-56 xl:max-h-[30vh] overflow-y-auto">
              {resolvedPlanItems.map((it) => (
                <div
                  key={it.itemKey}
                  className="px-3.5 py-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white text-sm"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-extrabold text-xs shrink-0">
                      {it.badge}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{it.islem}</div>
                      <div className="text-xs text-slate-500">
                        Dişler: <strong className="text-slate-700">{formatDisNoFdi(it.disNo)}</strong> ({it.adet} adet)
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <label className="text-xs text-slate-500">Birim (₺):</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={it.birimUcret}
                      onChange={(e) => {
                        const val = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value) || 0);
                        setFeeOverrides((prev) => ({ ...prev, [it.itemKey]: val }));
                      }}
                      className="w-28 rounded-lg border border-slate-300 px-2 py-1 text-sm font-bold text-right outline-none focus:border-indigo-500"
                    />
                    <span className="w-28 text-right font-extrabold text-indigo-700 tabular-nums">
                      {formatTL(it.toplamUcret)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Hekim, Durum, Not */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3">
            <DoctorSelect
              id="brushPlanDoctor"
              label="Planlayan Hekim"
              value={doktorId}
              onChange={setDoktorId}
              doctors={doctors}
              emptyLabel="Hekim Yok (Belirsiz)"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="brushPlanTarih" className="block text-sm font-semibold text-slate-600 mb-1">
              Tarih (Opsiyonel)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="brushPlanTarih"
                type="date"
                value={tarih}
                onChange={(e) => setTarih(e.target.value)}
                className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
              />
              {tarih && (
                <button
                  type="button"
                  onClick={() => setTarih('')}
                  title="Tarihi temizle (tarihsiz plan)"
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:text-rose-600 hover:bg-rose-50"
                >
                  <X className="w-3.5 h-3.5" />
                  Temizle
                </button>
              )}
            </div>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="brushPlanDurum" className="block text-sm font-semibold text-slate-600 mb-1">
              Başlangıç Durumu
            </label>
            <select
              id="brushPlanDurum"
              value={durum}
              onChange={(e) => setDurum(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
            >
              <option value="Planlandı">Planlandı</option>
              <option value="Onaylandı">Hasta Onayladı</option>
            </select>
          </div>
          <div className="sm:col-span-4">
            <label htmlFor="brushPlanNot" className="block text-sm font-semibold text-slate-600 mb-1">
              Plan Notu (Opsiyonel)
            </label>
            <input
              id="brushPlanNot"
              type="text"
              value={not}
              onChange={(e) => setNot(e.target.value)}
              placeholder="Örn: Alt çene önce tamamlanacak..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
            />
          </div>
        </div>

        {/* Alt Özet & Kaydet */}
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-indigo-950 flex-1">
            <div className="font-bold">Seçilen Tedavi Planı Özeti</div>
            {resolvedPlanItems.length === 0 ? (
              <div className="text-indigo-800/80">
                Henüz diş işaretlenmedi. Yukarıdan fırça seçip şemaya dokunun.
              </div>
            ) : (
              <div className="font-medium text-indigo-900">
                {resolvedPlanItems.map((it) => `${it.label}: ${formatDisNoFdi(it.disNo)}`).join(' | ')}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 text-sm sm:text-base font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
            >
              Vazgeç
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={resolvedPlanItems.length === 0}
              className={`px-5 py-2.5 text-sm sm:text-base font-semibold text-white rounded-xl inline-flex items-center gap-1.5 transition ${
                resolvedPlanItems.length === 0
                  ? 'bg-slate-300 cursor-not-allowed'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              <Check className="w-4 h-4" />
              Tedavi Planına Kaydet ({resolvedPlanItems.length} Kalem • {formatTL(totalEstimatedFee)})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
