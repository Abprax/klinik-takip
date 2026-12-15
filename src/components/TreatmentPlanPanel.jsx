import { useMemo, useState } from 'react';
import DisSemasi from './DisSemasi';
import { CheckCircle2, ClipboardCheck, Paintbrush, Pencil, Plus, Trash2, X } from 'lucide-react';
import { detectProcedureMeta, getDeliveryFollowUpIslem, TOMOGRAFI_REFERRAL_NOTE } from '../lib/procedureCatalog';
import {
  addTreatmentPlanItem,
  completeTreatmentPlanItem,
  deleteTreatmentPlanItem,
  updateTreatmentPlanItem,
  updateTreatmentPlanStatus,
} from '../lib/api';
import {
  evaluateKanalUstuDolgu,
  formatDateTR,
  formatTL,
  getKanalUstuDolguValidationError,
  getProcedureDefaultFee,
  getSelectedToothCount,
  isKanalUstuDolguProcedure,
  isSessionOnlyProcedure,
} from '../lib/utils';
import DentinDeliveryChoice, {
  getDentinDeliveryError,
  resolveDentinLabAction,
  TESLIM_EDILDI,
} from './DentinDeliveryChoice';
import TeslimFormuChoice, { getTeslimFormuError } from './TeslimFormuChoice';
import DoctorSelect, { DoctorBadge } from './DoctorSelect';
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
  // "Yapıldı İşle": hastanın normal "Yeni İşlem Ekle" penceresini plan bilgileriyle açar
  onCompletePlan,
  onChanged,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [showForm, setShowForm] = useState(false);
  const [showBrushModal, setShowBrushModal] = useState(false);
  const [islem, setIslem] = useState('');
  const [disNo, setDisNo] = useState('');
  const [adet, setAdet] = useState(1);
  const [birimUcret, setBirimUcret] = useState(0);
  const [doktorId, setDoktorId] = useState(defaultDoktorId || '');
  const [tarih, setTarih] = useState('');
  const [durum, setDurum] = useState('Planlandı');
  const [not, setNot] = useState('');
  // Dentin provası kalemi tamamlanırken teslim / lab soruları
  const [dentinPrompt, setDentinPrompt] = useState(null);
  // Plan kalemi düzenleme penceresi: { id, islem, tarih, doktorId, disNo, adet, birimUcret, durum, not }
  const [editDraft, setEditDraft] = useState(null);

  const isEditKanalUstu = useMemo(
    () => (editDraft ? isKanalUstuDolguProcedure(editDraft.islem) : false),
    [editDraft]
  );
  const editKanalUstuEval = useMemo(
    () => (isEditKanalUstu ? evaluateKanalUstuDolgu(editDraft.disNo, patientRecords) : null),
    [isEditKanalUstu, editDraft, patientRecords]
  );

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
        doktorId: doktorId || '',
        tarih: tarih || '',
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
      setTarih('');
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

  const openEdit = (item) => {
    setEditDraft({
      id: item.id,
      islem: item.islem || '',
      tarih: item.tarih || '',
      doktorId: item.doktorId || '',
      disNo: item.disNo || '',
      adet: item.adet || 1,
      birimUcret: item.birimUcret ?? 0,
      durum: item.durum || 'Planlandı',
      not: item.not || '',
    });
  };

  const patchEdit = (patch) => setEditDraft((s) => (s ? { ...s, ...patch } : s));

  const handleEditIslemChange = (val) => {
    setEditDraft((s) => {
      if (!s) return s;
      if (!val) return { ...s, islem: '' };
      const cnt = getSelectedToothCount(s.disNo);
      return {
        ...s,
        islem: val,
        birimUcret: getProcedureDefaultFee(val, tarife),
        adet: isSessionOnlyProcedure(val, tarife) ? 1 : cnt > 0 ? cnt : s.adet,
      };
    });
  };

  const handleEditSave = async (e) => {
    e?.preventDefault?.();
    if (!editDraft) return;
    if (!editDraft.islem) {
      showToast('Lütfen planlanacak işlemi seçiniz.', 'error');
      return;
    }
    if (isEditKanalUstu) {
      const kanalErr = getKanalUstuDolguValidationError(editKanalUstuEval, { allowMixedPrim: true });
      if (kanalErr) {
        showToast(kanalErr, 'error');
        return;
      }
    }
    showLoading('Plan kalemi güncelleniyor...');
    try {
      await updateTreatmentPlanItem(editDraft.id, {
        hasta: hastaAdi,
        doktorId: editDraft.doktorId || '',
        tarih: editDraft.tarih || '',
        disNo: editDraft.disNo,
        islem: editDraft.islem,
        adet: editDraft.adet,
        birimUcret: editDraft.birimUcret,
        durum: editDraft.durum,
        not: editDraft.not,
      });
      showToast('Plan kalemi güncellendi.', 'success');
      setEditDraft(null);
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Plan kalemi güncellenemedi.', 'error');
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
      {editDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 py-4 overflow-y-auto">
          <form
            onSubmit={handleEditSave}
            className="bg-white rounded-2xl shadow-xl max-w-2xl w-full p-5 border border-slate-100 space-y-4 my-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-indigo-600" />
                  Plan Kalemini Düzenle
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tarih ve hekim boş bırakılabilir (tarihsiz / hekimsiz plan).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditDraft(null)}
                title="Kapat"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <UnifiedProcedurePicker
              value={editDraft.islem}
              onChange={handleEditIslemChange}
              tarife={tarife}
              compact
              label="İşlem *"
            />

            {isEditKanalUstu && (
              <KanalUstuDolguBanner
                hasPatient
                isLoading={false}
                evalResult={editKanalUstuEval}
                isPlanMode
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="editPlanTarih" className="block text-sm font-semibold text-slate-600 mb-1">
                  Tarih
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="editPlanTarih"
                    type="date"
                    value={editDraft.tarih}
                    onChange={(e) => patchEdit({ tarih: e.target.value })}
                    className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                  />
                  {editDraft.tarih && (
                    <button
                      type="button"
                      onClick={() => patchEdit({ tarih: '' })}
                      title="Tarihi temizle (tarihsiz plan)"
                      className="shrink-0 inline-flex items-center gap-1 px-2 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:text-rose-600 hover:bg-rose-50"
                    >
                      <X className="w-3.5 h-3.5" />
                      Tarihsiz
                    </button>
                  )}
                </div>
                {!editDraft.tarih && (
                  <p className="text-[11px] text-slate-400 mt-1">Tarihsiz plan</p>
                )}
              </div>
              <DoctorSelect
                id="editPlanDoctor"
                label="Hekim"
                value={editDraft.doktorId}
                onChange={(v) => patchEdit({ doktorId: v })}
                doctors={doctors}
                emptyLabel="Hekim Yok (Belirsiz)"
              />
              <div>
                <label htmlFor="editPlanDisNo" className="block text-sm font-semibold text-slate-600 mb-1">
                  Diş No / Bölge
                </label>
                <input
                  id="editPlanDisNo"
                  type="text"
                  value={editDraft.disNo}
                  onChange={(e) => {
                    const v = e.target.value;
                    const cnt = getSelectedToothCount(v);
                    const patch = { disNo: v };
                    if (cnt > 0 && !isSessionOnlyProcedure(editDraft.islem, tarife)) patch.adet = cnt;
                    patchEdit(patch);
                  }}
                  placeholder="Örn: 16, 26"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                />
              </div>
              <div>
                <label htmlFor="editPlanDurum" className="block text-sm font-semibold text-slate-600 mb-1">
                  Durum
                </label>
                <select
                  id="editPlanDurum"
                  value={editDraft.durum}
                  onChange={(e) => patchEdit({ durum: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                >
                  <option value="Planlandı">Planlandı</option>
                  <option value="Onaylandı">Hasta Onayladı</option>
                  <option value="Tamamlandı">Tamamlandı</option>
                  <option value="İptal">İptal</option>
                </select>
              </div>
              <div>
                <label htmlFor="editPlanAdet" className="block text-sm font-semibold text-slate-600 mb-1">
                  Adet
                </label>
                <input
                  id="editPlanAdet"
                  type="number"
                  min={1}
                  value={editDraft.adet}
                  onChange={(e) => patchEdit({ adet: Math.max(1, parseInt(e.target.value, 10) || 1) })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold outline-none"
                />
              </div>
              <div>
                <label htmlFor="editPlanUcret" className="block text-sm font-semibold text-slate-600 mb-1">
                  Birim Ücret (₺)
                </label>
                <input
                  id="editPlanUcret"
                  type="number"
                  min={0}
                  step="any"
                  value={editDraft.birimUcret}
                  onChange={(e) => patchEdit({ birimUcret: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="editPlanNot" className="block text-sm font-semibold text-slate-600 mb-1">
                Not
              </label>
              <input
                id="editPlanNot"
                type="text"
                value={editDraft.not}
                onChange={(e) => patchEdit({ not: e.target.value })}
                placeholder="Plan notu..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-slate-500">
                Toplam:{' '}
                <strong className="text-indigo-700">
                  {formatTL(
                    Math.max(1, Number(editDraft.adet) || 1) * Math.max(0, Number(editDraft.birimUcret) || 0)
                  )}
                </strong>
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditDraft(null)}
                  className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-slate-100 rounded-xl"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl"
                >
                  Kaydet
                </button>
              </div>
            </div>
          </form>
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

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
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
              value={doktorId}
              onChange={setDoktorId}
              doctors={doctors}
              emptyLabel="Hekim Yok (Belirsiz)"
            />
            <div>
              <label htmlFor="planTarih" className="block text-sm font-semibold text-slate-600 mb-1">
                Tarih (Opsiyonel)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="planTarih"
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
                  {p.doktorId && <DoctorBadge doktorId={p.doktorId} doctors={doctors} size="md" />}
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
                      onClick={() => (onCompletePlan ? onCompletePlan(p) : handleComplete(p))}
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
                  onClick={() => openEdit(p)}
                  title="Plan Kalemini Düzenle"
                  className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg"
                >
                  <Pencil className="w-4 h-4" />
                </button>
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
