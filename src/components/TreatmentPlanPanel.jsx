import { useMemo, useState } from 'react';
import DisSemasi from './DisSemasi';
import { CheckCircle2, ClipboardCheck, Eye, EyeOff, Paintbrush, Plus, Trash2 } from 'lucide-react';
import { FDI_PRIMARY_LOWER, FDI_PRIMARY_UPPER } from '../lib/constants';
import { detectProcedureMeta, getDeliveryFollowUpIslem, TOMOGRAFI_REFERRAL_NOTE } from '../lib/procedureCatalog';
import {
  addTreatmentPlanItem,
  completeTreatmentPlanItem,
  deleteTreatmentPlanItem,
  updateTreatmentPlanStatus,
} from '../lib/api';
import {
  computePatientOdontogram,
  evaluateKanalUstuDolgu,
  formatDateTR,
  formatTL,
  getKanalUstuDolguValidationError,
  getProcedureDefaultFee,
  getSelectedToothCount,
  isKanalUstuDolguProcedure,
  isSessionOnlyProcedure,
  parseRecordTeeth,
  toIsoDateLocal,
} from '../lib/utils';
import DentinDeliveryChoice, {
  getDentinDeliveryError,
  resolveDentinLabAction,
  TESLIM_EDILDI,
} from './DentinDeliveryChoice';
import TeslimFormuChoice, { getTeslimFormuError } from './TeslimFormuChoice';
import DoctorSelect, { DoctorBadge } from './DoctorSelect';
import Odontogram from './Odontogram';
import { KanalUstuDolguBanner } from './SharedUI';
import TreatmentPlanBrushModal from './TreatmentPlanBrushModal';
import UnifiedProcedurePicker from './UnifiedProcedurePicker';

const STATUS_BADGES = {
  Planlandı: 'bg-sky-100 text-sky-800 border-sky-200',
  Onaylandı: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  Tamamlandı: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  İptal: 'bg-slate-200 text-slate-600 border-slate-300',
};

export default function TreatmentPlanPanel({
  hastaAdi,
  defaultDoktorId = '',
  doctors = [],
  tarife = [],
  patientRecords = [],
  plans = [],
  onChanged,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [showForm, setShowForm] = useState(false);
  const [showBrushModal, setShowBrushModal] = useState(false);
  const [showPlanChart, setShowPlanChart] = useState(true);
  const [includeExistingOnChart, setIncludeExistingOnChart] = useState(false);
  const [islem, setIslem] = useState('');
  const [disNo, setDisNo] = useState('');
  const [adet, setAdet] = useState(1);
  const [birimUcret, setBirimUcret] = useState(0);
  const [doktorId, setDoktorId] = useState(defaultDoktorId || '');
  const [durum, setDurum] = useState('Planlandı');
  const [not, setNot] = useState('');
  // Dentin provası kalemi tamamlanırken teslim / lab soruları
  const [dentinPrompt, setDentinPrompt] = useState(null);

  const isKanalUstu = useMemo(() => isKanalUstuDolguProcedure(islem), [islem]);
  const kanalUstuEval = useMemo(
    () => (isKanalUstu ? evaluateKanalUstuDolgu(disNo, patientRecords) : null),
    [isKanalUstu, disNo, patientRecords]
  );

  const handleIslemChange = (val) => {
    setIslem(val);
    if (!val) {
      setBirimUcret(0);
      if (not.trim() === TOMOGRAFI_REFERRAL_NOTE) setNot('');
      return;
    }
    const meta = detectProcedureMeta(val, tarife);
    if (meta.isTomografiReferral) {
      if (!not.includes(TOMOGRAFI_REFERRAL_NOTE)) {
        setNot(not.trim() ? `${not.trim()} — ${TOMOGRAFI_REFERRAL_NOTE}` : TOMOGRAFI_REFERRAL_NOTE);
      }
    } else if (not.trim() === TOMOGRAFI_REFERRAL_NOTE) {
      setNot('');
    }
    setBirimUcret(getProcedureDefaultFee(val, tarife));
    const cnt = getSelectedToothCount(disNo);
    if (isSessionOnlyProcedure(val, tarife)) setAdet(1);
    else if (cnt > 0) setAdet(cnt);
  };

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!islem) {
      showToast('Lütfen planlanacak işlemi seçiniz.', 'error');
      return;
    }
    if (isKanalUstu) {
      const kanalErr = getKanalUstuDolguValidationError(kanalUstuEval, {
        allowMixedPrim: true,
      });
      if (kanalErr) {
        showToast(kanalErr, 'error');
        return;
      }
    }
    showLoading('Tedavi planına ekleniyor...');
    try {
      const res = await addTreatmentPlanItem({
        hasta: hastaAdi,
        doktorId: doktorId || defaultDoktorId || '',
        tarih: toIsoDateLocal(new Date()),
        disNo,
        islem,
        adet,
        birimUcret,
        durum,
        not,
      });
      showToast(res.message || 'Plan eklendi.', 'success');
      setIslem('');
      setDisNo('');
      setAdet(1);
      setBirimUcret(0);
      setNot('');
      setShowForm(false);
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Plan eklenemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  // prompt: { value (dentin yanıtı), teslimFormu } — dentin provası ve teslim aşamalarında pencereden gelir
  const handleComplete = async (item, prompt = null) => {
    const followUpIslem = getDeliveryFollowUpIslem(item.islem);
    const isDelivery = !followUpIslem && detectProcedureMeta(item.islem).isDeliveryStage;
    if ((followUpIslem || isDelivery) && !prompt) {
      setDentinPrompt({
        item,
        followUpIslem,
        isDelivery,
        value: followUpIslem ? { teslim: '', labAction: '' } : null,
        teslimFormu: '',
      });
      return;
    }
    const dentinValue = prompt?.value || null;
    setDentinPrompt(null);
    showLoading('İşlem tamamlanıyor ve kayda alınıyor...');
    try {
      const res = await completeTreatmentPlanItem(item, {
        doktorId: item.doktorId || defaultDoktorId,
        teslimDurumu: dentinValue?.teslim || '',
        labAction: dentinValue ? resolveDentinLabAction(dentinValue) : '',
        teslimFormu: prompt?.teslimFormu || '',
      });
      showToast(
        res?.message && res.message !== 'İşlem başarıyla kaydedildi.'
          ? res.message
          : `"${item.islem}" yapılan işlemlere aktarıldı.`,
        'success'
      );
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'İşlem tamamlanamadı.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleStatusChange = async (item, newStatus) => {
    showLoading('Plan durumu güncelleniyor...');
    try {
      await updateTreatmentPlanStatus(item.id, newStatus);
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Durum güncellenemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`"${item.islem}" plan kalemini silmek istiyor musunuz?`)) return;
    showLoading('Plan kalemi siliniyor...');
    try {
      await deleteTreatmentPlanItem(item.id);
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Silinemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const activeTotal = (plans || [])
    .filter((p) => p.durum === 'Planlandı' || p.durum === 'Onaylandı')
    .reduce((s, p) => s + p.toplamUcret, 0);

  const activeToothPlans = useMemo(
    () =>
      (plans || []).filter(
        (p) =>
          (p.durum === 'Planlandı' || p.durum === 'Onaylandı') &&
          parseRecordTeeth(p.disNo).length > 0
      ),
    [plans]
  );

  const { planChartMap, planHasPrimary } = useMemo(() => {
    const today = toIsoDateLocal(new Date());
    const syntheticPlanRecords = activeToothPlans.map((p, idx) => ({
      id: `plan-chart-${p.id || idx}`,
      tarih: p.tarih || today,
      saat: '',
      hasta: hastaAdi,
      disNo: p.disNo,
      islem: p.islem,
      adet: p.adet || 1,
      birimPrim: 0,
      toplamPrim: 0,
      not: p.not ? `${p.not} [Plan]` : '[Plan]',
      teslimDurumu: '',
    }));

    const combined = includeExistingOnChart
      ? [...(patientRecords || []), ...syntheticPlanRecords]
      : syntheticPlanRecords;

    let hasPrimary = false;
    combined.forEach((r) => {
      parseRecordTeeth(r.disNo).forEach((n) => {
        if (FDI_PRIMARY_UPPER.includes(n) || FDI_PRIMARY_LOWER.includes(n)) hasPrimary = true;
      });
    });

    return {
      planChartMap: computePatientOdontogram(combined),
      planHasPrimary: hasPrimary,
    };
  }, [activeToothPlans, includeExistingOnChart, patientRecords, hastaAdi]);

  const promptShowsTeslimFormu = Boolean(
    dentinPrompt && (dentinPrompt.isDelivery || dentinPrompt.value?.teslim === TESLIM_EDILDI)
  );
  const dentinPromptError = dentinPrompt
    ? (dentinPrompt.value ? getDentinDeliveryError(dentinPrompt.value, dentinPrompt.followUpIslem) : '') ||
      (promptShowsTeslimFormu ? getTeslimFormuError(dentinPrompt.teslimFormu) : '')
    : '';

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
      {dentinPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-xl w-full p-5 border border-slate-100 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">Plan Kalemini Tamamla</h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">{dentinPrompt.item.islem}</p>
            </div>
            {dentinPrompt.value && (
              <DentinDeliveryChoice
                value={dentinPrompt.value}
                followUpIslem={dentinPrompt.followUpIslem}
                onChange={(v) => setDentinPrompt((s) => (s ? { ...s, value: v } : s))}
                compact
              />
            )}
            {promptShowsTeslimFormu && (
              <TeslimFormuChoice
                value={dentinPrompt.teslimFormu}
                onChange={(v) => setDentinPrompt((s) => (s ? { ...s, teslimFormu: v } : s))}
                compact
              />
            )}
            <div className="flex flex-col sm:flex-row justify-end gap-2">
              <button
                type="button"
                onClick={() => setDentinPrompt(null)}
                className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-slate-100 rounded-xl"
              >
                Vazgeç
              </button>
              <button
                type="button"
                disabled={Boolean(dentinPromptError)}
                onClick={() =>
                  handleComplete(dentinPrompt.item, {
                    value: dentinPrompt.value,
                    teslimFormu: promptShowsTeslimFormu ? dentinPrompt.teslimFormu : '',
                  })
                }
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Tamamla
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-indigo-600" />
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              Tedavi Planı ({plans.length})
            </h3>
          </div>
          {activeTotal > 0 && (
            <p className="text-sm text-slate-500 mt-0.5">
              Bekleyen / Onaylı Plan Toplamı: <strong className="text-indigo-700">{formatTL(activeTotal)}</strong>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowBrushModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition shadow-xs"
          >
            <Paintbrush className="w-4 h-4" />
            Şemadan Hızlı Planla
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-sm font-semibold transition"
          >
            <Plus className="w-4 h-4" />
            {showForm ? 'Formu Kapat' : 'Listeden Ekle'}
          </button>
        </div>
      </div>

      {activeToothPlans.length > 0 && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/35 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-indigo-950">
              Planlanan İşlemler Diş Şeması ({activeToothPlans.length} aktif diş kalemi)
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIncludeExistingOnChart((v) => !v)}
                className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                  includeExistingOnChart
                    ? 'border-teal-300 bg-teal-50 text-teal-800'
                    : 'border-indigo-200 bg-white text-indigo-800 hover:bg-indigo-50'
                }`}
              >
                {includeExistingOnChart ? 'Mevcut + Planlanan' : 'Sadece Planlananlar'}
              </button>
              <button
                type="button"
                onClick={() => setShowPlanChart((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 text-xs font-semibold transition"
              >
                {showPlanChart ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showPlanChart ? 'Gizle' : 'Göster'}
              </button>
            </div>
          </div>
          {showPlanChart && (
            <Odontogram
              mode="readonly"
              odontogramMap={planChartMap}
              showPrimaryTeeth={planHasPrimary}
            />
          )}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-indigo-200 bg-indigo-50/30 p-3.5 space-y-3"
        >
          <UnifiedProcedurePicker
            value={islem}
            onChange={handleIslemChange}
            tarife={tarife}
            compact
            label="Planlanacak İşlem (Detaylı Liste) *"
          />

          {isKanalUstu && (
            <KanalUstuDolguBanner
              hasPatient
              isLoading={false}
              evalResult={kanalUstuEval}
              isPlanMode
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-sm font-semibold text-slate-600 mb-1">Diş No / Bölge</label>
              <input
                type="text"
                value={disNo}
                onChange={(e) => {
                  setDisNo(e.target.value);
                  const cnt = getSelectedToothCount(e.target.value);
                  if (cnt > 0 && !isSessionOnlyProcedure(islem, tarife)) setAdet(cnt);
                }}
                placeholder="Örn: 16, 26"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-600 mb-1">Adet</label>
              <input
                type="number"
                min={1}
                value={adet}
                onChange={(e) => setAdet(Math.max(1, parseInt(e.target.value, 10) || 1))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-600 mb-1">
                Tahmini Birim Ücret (₺)
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={birimUcret}
                onChange={(e) => setBirimUcret(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold outline-none"
              />
            </div>
            <DoctorSelect
              id="planDoctor"
              label="Planlayan Hekim"
              value={doktorId || defaultDoktorId}
              onChange={setDoktorId}
              doctors={doctors}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-3">
              <select
                value={durum}
                onChange={(e) => setDurum(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
              >
                <option value="Planlandı">Planlandı</option>
                <option value="Onaylandı">Hasta Onayladı</option>
              </select>
            </div>
            <div className="sm:col-span-6">
              <input
                type="text"
                value={not}
                onChange={(e) => setNot(e.target.value)}
                placeholder="Plan notu..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                className="w-full px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
              >
                Plana Ekle
              </button>
            </div>
          </div>
        </form>
      )}

      {plans.length === 0 ? (
        <p className="text-sm text-slate-400">Henüz tedavi planı oluşturulmamış.</p>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
          {plans.map((p) => (
            <div
              key={p.id}
              className={`px-4 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 lg:gap-4 bg-white hover:bg-slate-50/70 ${
                p.durum === 'Tamamlandı' || p.durum === 'İptal' ? 'opacity-70' : ''
              }`}
            >
              <div className="min-w-0 space-y-0.5 lg:space-y-0 lg:flex lg:items-center lg:gap-3 lg:flex-wrap">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-bold border ${
                      STATUS_BADGES[p.durum] || STATUS_BADGES.Planlandı
                    }`}
                  >
                    {p.durum}
                  </span>
                  {p.tarih && (
                    <span className="text-xs text-slate-500">{formatDateTR(p.tarih)}</span>
                  )}
                  <DoctorBadge doktorId={p.doktorId} doctors={doctors} size="md" />
                  {p.disNo && (
                    <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700">
                      Diş: <DisSemasi disNo={p.disNo} size="xs" />
                    </span>
                  )}
                </div>
                <div className="text-sm sm:text-[0.9375rem] font-bold text-slate-800">
                  {p.islem}{' '}
                  <span className="font-normal text-slate-500">
                    ({p.adet} adet • {formatTL(p.toplamUcret)})
                  </span>
                </div>
                {p.not && <p className="text-xs sm:text-sm text-slate-500">{p.not}</p>}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {p.durum !== 'Tamamlandı' && p.durum !== 'İptal' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleComplete(p)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold transition"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Yapıldı İşle
                    </button>
                    {p.durum === 'Planlandı' && (
                      <button
                        type="button"
                        onClick={() => handleStatusChange(p, 'Onaylandı')}
                        className="px-2.5 py-1.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-800 text-xs sm:text-sm font-semibold hover:bg-indigo-100"
                      >
                        Onayla
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleStatusChange(p, 'İptal')}
                      className="px-2 py-1.5 rounded-lg border border-slate-200 text-slate-600 text-xs sm:text-sm hover:bg-slate-100"
                    >
                      İptal
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(p)}
                  title="Plan Kalemini Sil"
                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <TreatmentPlanBrushModal
        open={showBrushModal}
        hastaAdi={hastaAdi}
        defaultDoktorId={defaultDoktorId}
        doctors={doctors}
        tarife={tarife}
        patientRecords={patientRecords}
        plans={plans}
        onClose={() => setShowBrushModal(false)}
        onSaved={onChanged}
        showLoading={showLoading}
        hideLoading={hideLoading}
        showToast={showToast}
      />
    </div>
  );
}
