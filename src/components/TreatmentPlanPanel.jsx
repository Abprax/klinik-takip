import { useMemo, useState } from 'react';
import DisSemasi from './DisSemasi';
import { Check, CheckCircle2, ClipboardCheck, Paintbrush, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  detectProcedureMeta,
  getDefaultImplantBrand,
  getDeliveryFollowUpIslem,
  getImplantBrandFee,
  getImplantBrandList,
  GOMULU_CEKIM_ISLEM,
  isPlainCekimProcedure,
  TOMOGRAFI_REFERRAL_NOTE,
} from '../lib/procedureCatalog';
import {
  addTreatmentPlanItem,
  completeTreatmentPlanItem,
  deleteTreatmentPlanItem,
  updateTreatmentPlanItem,
  updateTreatmentPlanStatus,
} from '../lib/api';
import {
  canMergePlanItems,
  computeMergedPlanAdet,
  computePatientOdontogram,
  evaluateKanalUstuDolgu,
  formatDateTR,
  getKanalUstuDolguValidationError,
  getProcedureDefaultFee,
  getSelectedToothCount,
  isImplantPlacementProcedure,
  isKanalUstuDolguProcedure,
  isSessionOnlyProcedure,
  mergeDisNoTexts,
  mergePlanNotes,
  parseNoteMetadata,
  parseExplicitTeeth,
} from '../lib/utils';
import DentinDeliveryChoice, {
  getDentinDeliveryError,
  resolveDentinLabAction,
  TESLIM_EDILDI,
} from './DentinDeliveryChoice';
import TeslimFormuChoice, { getTeslimFormuError } from './TeslimFormuChoice';
import DoctorSelect, { DoctorBadge } from './DoctorSelect';
import CekimChoice, { getCekimError } from './CekimChoice';
import DikisChoice, { EMPTY_DIKIS, getDikisError } from './DikisChoice';
import BaslikChoice, { EMPTY_BASLIK, getBaslikError } from './BaslikChoice';
import { baslikSorulur, cekimSorulur, dikisSorulur } from '../lib/cerrahi';
import { computeOfferList, planAltBasligi } from '../lib/paymentCard';
import { useRole } from '../lib/role';
import { aktifSecenekler, teklifSeridiGorunur } from '../lib/teklifTakip';
import { PLAN_GRUPLARI, PlanGrubuSecici, SECENEK_RENK, SecenekRozeti } from './PlanSecenek';
import { KanalUstuDolguBanner } from './SharedUI';
import TeklifFiyatSeridi from './TeklifFiyatSeridi';
import TreatmentPlanBrushModal from './TreatmentPlanBrushModal';
import UnifiedProcedurePicker from './UnifiedProcedurePicker';

const BRAND_TAG_RE = /\[Marka:\s*[^\]]+\]\s*/gi;
const stripBrandTag = (note) => String(note || '').replace(BRAND_TAG_RE, '').trim();
// buildNoteWithTags ile aynı biçim: "[Marka: OMNIcon] not"
const withBrandTag = (note, brand) => {
  const rest = stripBrandTag(note);
  return brand ? `[Marka: ${brand}] ${rest}`.trim() : rest;
};

/**
 * Aynı gün + aynı işlem + aynı durum + aynı birim ücretli kalemleri tek satırda toplar.
 * Tamamlanan kalemler (her biri ayrı kayda bağlı) birleştirilmez.
 */
function buildMergedPlans(plans, tarife) {
  const groups = [];
  (plans || []).forEach((p) => {
    const group =
      p.durum === 'Tamamlandı'
        ? null
        : groups.find((g) => g.items[0].durum !== 'Tamamlandı' && g.items.every((it) => canMergePlanItems(it, p)));
    if (group) group.items.push(p);
    else groups.push({ items: [p] });
  });
  return groups.map(({ items }) => {
    const first = items[0];
    if (items.length === 1) return { ...first, _mergedIds: [first.id], _items: items };
    const merged = mergeDisNoTexts(...items.map((it) => it.disNo));
    const adet = computeMergedPlanAdet({
      islem: first.islem,
      tarife,
      teethCount: merged.teethCount,
      adetler: items.map((it) => it.adet),
    });
    const birimUcret = Number(first.birimUcret) || 0;
    return {
      ...first,
      disNo: merged.disNo,
      adet,
      birimUcret,
      toplamUcret: adet * birimUcret,
      doktorId: items.find((it) => it.doktorId)?.doktorId || '',
      not: mergePlanNotes(...items.map((it) => it.not)),
      _mergedIds: items.map((it) => it.id),
      _items: items,
    };
  });
}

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
  // Hastaya verilen fiyat ve karar takibi (hasta kartından); payments hastanın ödeme kartı satırlarıdır
  teklif = null,
  teklifFiyat = null,
  payments = [],
  onTeklifHaberVer,
  onTeklifKarar,
  onTeklifDegisti,
  // "Yapıldı İşle": hastanın normal "Yeni İşlem Ekle" penceresini plan bilgileriyle açar
  onCompletePlan,
  onChanged,
  showLoading,
  hideLoading,
  showToast,
}) {
  const { isAdmin, isDoctor } = useRole();
  const [showForm, setShowForm] = useState(false);
  const [showBrushModal, setShowBrushModal] = useState(false);
  const [islem, setIslem] = useState('');
  const [disNo, setDisNo] = useState('');
  const [adet, setAdet] = useState(1);
  const [birimUcret, setBirimUcret] = useState(0);
  const [doktorId, setDoktorId] = useState(defaultDoktorId || '');
  const [tarih, setTarih] = useState('');
  const [durum, setDurum] = useState('Planlandı');
  const [secenek, setSecenek] = useState('');
  const [not, setNot] = useState('');
  const [secilmeyenAcik, setSecilmeyenAcik] = useState(false);
  // Dentin provası kalemi tamamlanırken teslim / lab soruları
  const [dentinPrompt, setDentinPrompt] = useState(null);
  // Plan kalemi düzenleme penceresi: { id, islem, tarih, doktorId, disNo, adet, birimUcret, durum, secenek, ilkSecenek, not, implantBrand, mergedIds }
  const [editDraft, setEditDraft] = useState(null);
  const [implantBrand, setImplantBrand] = useState('');

  const implantBrands = useMemo(() => getImplantBrandList(tarife), [tarife]);
  const mergedPlans = useMemo(() => buildMergedPlans(plans, tarife), [plans, tarife]);
  const secenekliPlan = plans.some((p) => p.secenek);
  const semadaIki = aktifSecenekler(plans).length > 1;
  // Gömülü (impacted) dişler: düz "Çekim" bu dişlere girilirse gömülü çekime çevrilir
  const patientOdontogram = useMemo(() => computePatientOdontogram(patientRecords || []), [patientRecords]);
  const getImpactedTeeth = (disNoVal) =>
    parseExplicitTeeth(disNoVal).filter((t) => patientOdontogram?.[t]?.impacted);
  const resolveGomuluIslem = (islemVal, disNoVal) => {
    if (!isPlainCekimProcedure(islemVal)) return null;
    const impacted = getImpactedTeeth(disNoVal);
    return impacted.length > 0 ? impacted : null;
  };
  const notifyGomulu = (teeth) =>
    showToast?.(
      `Diş ${teeth.join(', ')} gömülü: işlem "${GOMULU_CEKIM_ISLEM}" olarak değiştirildi.`,
      'info'
    );
  const isImplantPlace = isImplantPlacementProcedure(islem);
  const isEditImplantPlace = editDraft ? isImplantPlacementProcedure(editDraft.islem) : false;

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

  const handleIslemChange = (rawVal, disNoVal = disNo) => {
    let val = rawVal;
    const gomulu = resolveGomuluIslem(val, disNoVal);
    if (gomulu) {
      val = GOMULU_CEKIM_ISLEM;
      notifyGomulu(gomulu);
    }
    setIslem(val);
    if (!val) {
      setImplantBrand('');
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
    if (isImplantPlacementProcedure(val)) {
      const brand = implantBrand || getDefaultImplantBrand(tarife);
      setImplantBrand(brand);
      setBirimUcret(getImplantBrandFee(brand, tarife));
    } else {
      setImplantBrand('');
      setBirimUcret(getProcedureDefaultFee(val, tarife));
    }
    const cnt = getSelectedToothCount(disNoVal);
    if (isSessionOnlyProcedure(val, tarife)) setAdet(1);
    else if (cnt > 0) setAdet(cnt);
  };

  const handleImplantBrandChange = (brand) => {
    setImplantBrand(brand);
    setBirimUcret(getImplantBrandFee(brand, tarife));
  };

  const handleDisNoChange = (val) => {
    setDisNo(val);
    const cnt = getSelectedToothCount(val);
    if (cnt > 0 && !isSessionOnlyProcedure(islem, tarife)) setAdet(cnt);
    if (resolveGomuluIslem(islem, val)) handleIslemChange(islem, val);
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
        secenek,
        not: isImplantPlace ? withBrandTag(not, implantBrand) : not,
      });
      showToast(res.message || 'Plan eklendi.', 'success');
      setImplantBrand('');
      setIslem('');
      setDisNo('');
      setAdet(1);
      setBirimUcret(0);
      setNot('');
      setTarih('');
      setSecenek('');
      setShowForm(false);
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Plan eklenemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  // prompt: { value (dentin yanıtı), teslimFormu, dikis } — dentin provası, teslim ve dikiş sorulan işlemlerde pencereden gelir
  const handleComplete = async (item, prompt = null) => {
    const followUpIslem = getDeliveryFollowUpIslem(item.islem);
    const isDelivery = !followUpIslem && detectProcedureMeta(item.islem).isDeliveryStage;
    const asksDikis = dikisSorulur(item.islem);
    // İmplant satırına yalnızca yönetici yazabilir (veritabanı yetkisi)
    const asksBaslik = isAdmin && baslikSorulur(item.islem);
    if ((followUpIslem || isDelivery || asksDikis) && !prompt) {
      setDentinPrompt({
        item,
        followUpIslem,
        isDelivery,
        asksDikis,
        dikis: EMPTY_DIKIS,
        asksCekim: cekimSorulur(item.islem),
        cekimDoktorId: '',
        asksBaslik,
        baslik: EMPTY_BASLIK,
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
        dikis: prompt?.dikis || null,
        cekimDoktorId: prompt?.cekimDoktorId || '',
        baslik: prompt?.baslik || null,
      });
      showToast(
        res?.message && res.message !== 'İşlem başarıyla kaydedildi.'
          ? res.message
          : `"${item.islem}" yapılan işlemlere aktarıldı.`,
        res?.dikisHata || res?.cekimHata || res?.baslikHata ? 'error' : 'success'
      );
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'İşlem tamamlanamadı.', 'error');
      // Kayıt oluştu, yalnızca plan kalemi kapanamadı: ekran güncel kayıtları göstersin
      if (err.kismi) await onChanged?.();
    } finally {
      hideLoading();
    }
  };

  const getItemIds = (item) => (item?._mergedIds?.length ? item._mergedIds : [item.id]);

  /**
   * Görünümde birleşik gösterilen kalemi veritabanında tek kaleme indirger:
   * ana kalem birleşik diş / adet / ücret / notla güncellenir, fazladan kopyalar silinir.
   */
  const consolidateMergedItem = async (item, overrides = null) => {
    const ids = getItemIds(item);
    const [primaryId, ...extraIds] = ids;
    if (extraIds.length === 0 && !overrides) return item;
    const fields = overrides || {
      doktorId: item.doktorId || '',
      tarih: item.tarih || '',
      disNo: item.disNo,
      islem: item.islem,
      adet: item.adet,
      birimUcret: item.birimUcret,
      durum: item.durum,
      not: item.not,
    };
    const updated = await updateTreatmentPlanItem(primaryId, { hasta: hastaAdi, ...fields });
    for (const id of extraIds) {
      await deleteTreatmentPlanItem(id);
    }
    return { ...updated, _mergedIds: [primaryId], _items: [updated] };
  };

  const handleCompleteClick = async (item) => {
    if (getItemIds(item).length > 1) {
      showLoading('Birleşik plan kalemi hazırlanıyor...');
      let single;
      try {
        single = await consolidateMergedItem(item);
      } catch (err) {
        showToast(err.message || 'Plan kalemi hazırlanamadı.', 'error');
        hideLoading();
        return;
      }
      hideLoading();
      if (onCompletePlan) {
        onCompletePlan(single);
        onChanged?.();
      } else {
        await handleComplete(single);
      }
      return;
    }
    if (onCompletePlan) onCompletePlan(item);
    else handleComplete(item);
  };

  const handleStatusChange = async (item, newStatus) => {
    showLoading('Plan durumu güncelleniyor...');
    try {
      for (const id of getItemIds(item)) {
        await updateTreatmentPlanStatus(id, newStatus);
      }
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Durum güncellenemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const openEdit = (item) => {
    const isImpl = isImplantPlacementProcedure(item.islem);
    const brandFromNote = parseNoteMetadata(item.not).implantBrand;
    setEditDraft({
      id: item.id,
      mergedIds: getItemIds(item),
      islem: item.islem || '',
      tarih: item.tarih || '',
      doktorId: item.doktorId || '',
      disNo: item.disNo || '',
      adet: item.adet || 1,
      birimUcret: item.birimUcret ?? 0,
      durum: item.durum || 'Planlandı',
      secenek: item.secenek || '',
      ilkSecenek: item.secenek || '',
      not: isImpl ? stripBrandTag(item.not) : item.not || '',
      implantBrand: isImpl ? brandFromNote || getDefaultImplantBrand(tarife) : '',
    });
  };

  const patchEdit = (patch) => setEditDraft((s) => (s ? { ...s, ...patch } : s));

  const handleEditIslemChange = (rawVal) => {
    if (!editDraft) return;
    let val = rawVal;
    const gomulu = resolveGomuluIslem(val, editDraft.disNo);
    if (gomulu) {
      val = GOMULU_CEKIM_ISLEM;
      notifyGomulu(gomulu);
    }
    setEditDraft((s) => {
      if (!s) return s;
      if (!val) return { ...s, islem: '', implantBrand: '' };
      const cnt = getSelectedToothCount(s.disNo);
      const isImpl = isImplantPlacementProcedure(val);
      const brand = isImpl ? s.implantBrand || getDefaultImplantBrand(tarife) : '';
      return {
        ...s,
        islem: val,
        implantBrand: brand,
        birimUcret: isImpl ? getImplantBrandFee(brand, tarife) : getProcedureDefaultFee(val, tarife),
        adet: isSessionOnlyProcedure(val, tarife) ? 1 : cnt > 0 ? cnt : s.adet,
      };
    });
  };

  const handleEditDisNoChange = (v) => {
    if (!editDraft) return;
    const cnt = getSelectedToothCount(v);
    const gomulu = resolveGomuluIslem(editDraft.islem, v);
    if (gomulu) notifyGomulu(gomulu);
    setEditDraft((s) => {
      if (!s) return s;
      const patch = { disNo: v };
      if (cnt > 0 && !isSessionOnlyProcedure(s.islem, tarife)) patch.adet = cnt;
      if (gomulu) {
        patch.islem = GOMULU_CEKIM_ISLEM;
        patch.birimUcret = getProcedureDefaultFee(GOMULU_CEKIM_ISLEM, tarife);
      }
      return { ...s, ...patch };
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
      const fields = {
        doktorId: editDraft.doktorId || '',
        tarih: editDraft.tarih || '',
        disNo: editDraft.disNo,
        islem: editDraft.islem,
        adet: editDraft.adet,
        birimUcret: editDraft.birimUcret,
        durum: editDraft.durum,
        // Yalnızca değişince gönderilir: yeni seçenek etiketi önceki kabulün etiketlerini kapatır
        ...(editDraft.secenek === editDraft.ilkSecenek ? {} : { secenek: editDraft.secenek }),
        not: isEditImplantPlace ? withBrandTag(editDraft.not, editDraft.implantBrand) : editDraft.not,
      };
      // Birleşik satırsa ana kalem güncellenir, fazladan kopyalar silinir (tek kaleme indirgenir)
      await consolidateMergedItem({ id: editDraft.id, _mergedIds: editDraft.mergedIds }, fields);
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
    const ids = getItemIds(item);
    const soru =
      ids.length > 1
        ? `"${item.islem}" birleşik plan kalemini (${ids.length} kayıt) silmek istiyor musunuz?`
        : `"${item.islem}" plan kalemini silmek istiyor musunuz?`;
    if (!window.confirm(soru)) return;
    showLoading('Plan kalemi siliniyor...');
    try {
      for (const id of ids) {
        await deleteTreatmentPlanItem(id);
      }
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Silinemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  // Ortak hesapta kart satırları birlikte gelir; teklif yalnızca bu hastanın satırlarıyla karşılaştırılır
  const kartSatirlari = useMemo(() => {
    const ad = String(hastaAdi || '').trim().toLocaleLowerCase('tr-TR');
    return payments.filter((p) => String(p.hasta || '').trim().toLocaleLowerCase('tr-TR') === ad);
  }, [payments, hastaAdi]);
  const teklifListesi = useMemo(
    () =>
      computeOfferList({
        treatmentPlans: plans,
        tarife,
        kartSatirlari,
        bekleyenFiyat: teklif?.durum === 'bekliyor' ? teklifFiyat : null,
      }),
    [plans, tarife, kartSatirlari, teklif, teklifFiyat]
  );

  const promptShowsTeslimFormu = Boolean(
    dentinPrompt && (dentinPrompt.isDelivery || dentinPrompt.value?.teslim === TESLIM_EDILDI)
  );
  const dentinPromptError = dentinPrompt
    ? (dentinPrompt.value ? getDentinDeliveryError(dentinPrompt.value, dentinPrompt.followUpIslem) : '') ||
      (promptShowsTeslimFormu ? getTeslimFormuError(dentinPrompt.teslimFormu) : '') ||
      (dentinPrompt.asksCekim ? getCekimError(dentinPrompt.cekimDoktorId) : '') ||
      (dentinPrompt.asksDikis ? getDikisError(dentinPrompt.dikis) : '') ||
      (dentinPrompt.asksBaslik ? getBaslikError(dentinPrompt.baslik, dentinPrompt.item.disNo) : '')
    : '';

  const planSatiri = (p) => (
    <div
      key={p._mergedIds.join('-')}
      className={`px-4 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 lg:gap-4 bg-white hover:bg-slate-50/70 ${
        p.secilmedi ? '' : p.durum === 'Tamamlandı' || p.durum === 'İptal' ? 'opacity-70' : ''
      }`}
    >
      <div className="min-w-0 space-y-0.5 lg:space-y-0 lg:flex lg:items-center lg:gap-3 lg:flex-wrap">
        <div className="flex flex-wrap items-center gap-1.5">
          {!p.secilmedi && (
            <span
              className={`px-2 py-0.5 rounded-md text-xs font-bold border ${
                STATUS_BADGES[p.durum] || STATUS_BADGES.Planlandı
              }`}
            >
              {p.durum}
            </span>
          )}
          {p._mergedIds.length > 1 && (
            <span
              title="Aynı gün girilen aynı işlem kalemleri tek satırda birleştirildi"
              className="px-1.5 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200"
            >
              {p._mergedIds.length} kalem birleşik
            </span>
          )}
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
        <div
          className={`text-sm sm:text-[0.9375rem] font-bold ${
            p.secilmedi ? 'line-through decoration-slate-400 text-slate-600' : 'text-slate-800'
          }`}
        >
          {p.islem} <span className="font-normal text-slate-500">({p.adet} adet)</span>
        </div>
        {p.not && <p className="text-xs sm:text-sm text-slate-500">{p.not}</p>}
      </div>

      {!p.secilmedi && (
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {p.durum !== 'Tamamlandı' && p.durum !== 'İptal' && (
            <>
              <button
                type="button"
                onClick={() => handleCompleteClick(p)}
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
      )}
    </div>
  );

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
            {dentinPrompt.asksCekim && (
              <CekimChoice
                id="planCekimDoktor"
                value={dentinPrompt.cekimDoktorId}
                onChange={(v) => setDentinPrompt((s) => (s ? { ...s, cekimDoktorId: v } : s))}
                doctors={doctors}
                compact
              />
            )}
            {dentinPrompt.asksDikis && (
              <DikisChoice
                id="planDikisDoktor"
                value={dentinPrompt.dikis}
                onChange={(v) => setDentinPrompt((s) => (s ? { ...s, dikis: v } : s))}
                doctors={doctors}
                varsayilanDoktorId={dentinPrompt.item.doktorId || defaultDoktorId}
                compact
              />
            )}
            {dentinPrompt.asksBaslik && (
              <BaslikChoice
                value={dentinPrompt.baslik}
                onChange={(v) => setDentinPrompt((s) => (s ? { ...s, baslik: v } : s))}
                disNo={dentinPrompt.item.disNo}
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
                    dikis: dentinPrompt.asksDikis ? dentinPrompt.dikis : null,
                    cekimDoktorId: dentinPrompt.cekimDoktorId,
                    baslik: dentinPrompt.asksBaslik ? dentinPrompt.baslik : null,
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

            {isEditImplantPlace && (
              <ImplantBrandButtons
                brands={implantBrands}
                value={editDraft.implantBrand}
                onChange={(brand) =>
                  patchEdit({ implantBrand: brand, birimUcret: getImplantBrandFee(brand, tarife) })
                }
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
                  onChange={(e) => handleEditDisNoChange(e.target.value)}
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
            </div>

            <div>
              <span className="block text-sm font-semibold text-slate-600 mb-1">Plan Grubu</span>
              <PlanGrubuSecici value={editDraft.secenek} onChange={(kod) => patchEdit({ secenek: kod })} />
              <p className="text-xs text-slate-600 mt-1">Mevcut planı seçeneklere ayırmak için kalemleri A ve B olarak işaretleyin.</p>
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

            <div className="flex justify-end">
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
              Tedavi Planı ({mergedPlans.filter((p) => !p.secilmedi).length})
            </h3>
          </div>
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

      {teklifSeridiGorunur(teklifFiyat, plans) && (
        <TeklifFiyatSeridi
          key={hastaAdi}
          hastaAdi={hastaAdi}
          teklif={teklif}
          teklifFiyat={teklifFiyat}
          plans={plans}
          tarife={tarife}
          guncel={teklifListesi}
          kartSatirlari={kartSatirlari}
          readOnly={isDoctor}
          onHaberVer={onTeklifHaberVer}
          onKarar={onTeklifKarar ? (payload) => onTeklifKarar({ ...payload, hasta: hastaAdi }) : undefined}
          onChanged={onTeklifDegisti}
          showLoading={showLoading}
          hideLoading={hideLoading}
          showToast={showToast}
        />
      )}

      {showForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-indigo-200 bg-indigo-50/30 p-3.5 space-y-3"
        >
          <UnifiedProcedurePicker
            value={islem}
            onChange={(val) => handleIslemChange(val)}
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

          {isImplantPlace && (
            <ImplantBrandButtons
              brands={implantBrands}
              value={implantBrand}
              onChange={handleImplantBrandChange}
            />
          )}

          <div>
            <span className="block text-sm font-semibold text-slate-600 mb-1">Plan Grubu</span>
            <PlanGrubuSecici value={secenek} onChange={setSecenek} />
            <p className="text-xs text-slate-600 mt-1">Mevcut planı seçeneklere ayırmak için kalemleri A ve B olarak işaretleyin.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-sm font-semibold text-slate-600 mb-1">Diş No / Bölge</label>
              <input
                type="text"
                value={disNo}
                onChange={(e) => handleDisNoChange(e.target.value)}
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
        <p className="text-sm text-slate-500">Henüz tedavi planı oluşturulmamış.</p>
      ) : !secenekliPlan ? (
        <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">{mergedPlans.map(planSatiri)}</div>
      ) : (
        <div className="space-y-3">
          {PLAN_GRUPLARI.map((kod) => {
            const kalemler = mergedPlans.filter((p) => p.secenek === kod);
            if (kalemler.length === 0) return null;
            const secildi = Boolean(kod) && teklifFiyat?.secilen === kod;
            const secilmedi = kalemler.some((p) => p.secilmedi);
            const acik = !secilmedi || secilmeyenAcik;
            return (
              <div
                key={kod || 'ortak'}
                className={`rounded-xl border overflow-hidden ${secilmedi ? 'border-slate-200 bg-slate-50/60' : SECENEK_RENK[kod].kenar}`}
              >
                <div
                  className={`px-3.5 py-2 flex flex-wrap items-center gap-2 ${acik ? 'border-b' : ''} ${
                    secilmedi ? 'border-slate-200' : SECENEK_RENK[kod].baslik
                  }`}
                >
                  {kod ? (
                    <>
                      <SecenekRozeti kod={kod} notr={secilmedi} />
                      {/* Seçilmeyen kalemler iptal sayılır; ad yine işlemlerden türetilir */}
                      <span className="text-sm font-semibold text-slate-800">
                        {planAltBasligi(kalemler.map((p) => (p.secilmedi ? { ...p, durum: 'Planlandı' } : p)))}
                      </span>
                    </>
                  ) : (
                    <span className="text-sm font-bold text-slate-800">Ortak İşlemler</span>
                  )}
                  {secildi && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-300 bg-emerald-100 text-emerald-900 text-xs font-bold">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      Seçildi
                    </span>
                  )}
                  {secilmedi && (
                    <span className="px-2 py-0.5 rounded-md border border-slate-300 bg-slate-200 text-slate-800 text-xs font-bold">
                      Seçilmedi
                    </span>
                  )}
                  {!kod && semadaIki && <span className="ml-auto text-xs text-slate-600">İki seçenekte de yapılır</span>}
                  {secilmedi && (
                    <button
                      type="button"
                      aria-expanded={acik}
                      onClick={() => setSecilmeyenAcik((v) => !v)}
                      className="ml-auto min-h-10 sm:min-h-0 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                    >
                      {acik ? 'Gizle' : `Göster (${kalemler.length})`}
                    </button>
                  )}
                </div>
                {acik && <div className="divide-y divide-slate-100">{kalemler.map(planSatiri)}</div>}
              </div>
            );
          })}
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

function ImplantBrandButtons({ brands, value, onChange }) {
  return (
    <div>
      <span className="block text-sm font-semibold text-slate-600 mb-1">İmplant Markası</span>
      <div className="flex flex-wrap gap-1.5">
        {brands.map((brand) => {
          const active = value === brand;
          return (
            <button
              key={brand}
              type="button"
              onClick={() => onChange(brand)}
              className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                active
                  ? 'border-slate-800 bg-slate-800 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {brand}
            </button>
          );
        })}
      </div>
    </div>
  );
}
