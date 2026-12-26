import { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, Banknote, Plus } from 'lucide-react';
import {
  ARCH_AND_QUADRANT_LABELS,
  FDI_LOWER,
  FDI_PRIMARY_LOWER,
  FDI_PRIMARY_UPPER,
  FDI_UPPER,
  FULL_15MIN_SLOTS,
  PAYMENT_METHODS,
  SIMAN_OPTIONS,
} from '../lib/constants';
import { isOrtoKategori } from '../lib/orto';
import {
  detectProcedureMeta,
  getDefaultImplantBrand,
  getImplantBrandFee,
  getImplantBrandList,
  GOMULU_CEKIM_ISLEM,
  isPlainCekimProcedure,
  TOMOGRAFI_REFERRAL_NOTE,
} from '../lib/procedureCatalog';
import {
  applyBridgeAndCantileverGroup,
  buildNoteWithTags,
  evaluateKanalUstuDolgu,
  formatTL,
  getDefaultEndForStart,
  getKanalUstuDolguValidationError,
  getNearest15MinSlot,
  getProcedureDefaultFee,
  getToothBasedUnitPrim,
  getSelectedToothCount,
  getValidEndSlots,
  isImplantBridgeStage,
  isKanalUstuDolguProcedure,
  isPreviousMonthOrEarlier,
  isSessionOnlyProcedure,
  parseExplicitTeeth,
  parseNoteMetadata,
  DIS_SIMANTASYON_ISLEM,
  KAYITSIZ_DIS_HASTA,
  isKayitsizDisHasta,
  computePlannedOdontogram,
  resolvePatientOdontogram,
  parseRecordTeeth,
  setAbutmentTag,
  setBirlikteTag,
  toIsoDateLocal,
} from '../lib/utils';
import { addPayment, addRecord, getPatientDetail } from '../lib/api';
import { baslikSorulur, dikisSorulur } from '../lib/cerrahi';
import { hekimPrimsizDonemde } from '../lib/primsizDonem';
import { birlikteAdaylari, buildProtezVakalari, hareketliCeneGerekli } from '../lib/protezVakalari';
import ActiveProtezQuickBar from './ActiveProtezQuickBar';
import AbutmentDisleriChoice from './AbutmentDisleriChoice';
import AutocompleteInput from './AutocompleteInput';
import BirlikteChoice, { getBirlikteError } from './BirlikteChoice';
import DoctorSelect from './DoctorSelect';
import DikisChoice, { EMPTY_DIKIS, getDikisError } from './DikisChoice';
import BaslikChoice, { EMPTY_BASLIK, getBaslikError } from './BaslikChoice';
import Odontogram from './Odontogram';
import { hareketliProtezCizimi } from './ProtezVakalariPanel';
import { IslemSaglikUyarisi } from './SaglikUyari';
import { KanalUstuDolguBanner } from './SharedUI';
import UnifiedProcedurePicker from './UnifiedProcedurePicker';
import LabActionChoice, { hasLabAutomation } from './LabActionChoice';
import { getRptStageError, isIlkOlcuIslem, isRptAction } from '../lib/labFlows';
import { isRecordDirectlyEditable, useRole } from '../lib/role';
import DentinDeliveryChoice, { getDentinDeliveryError, resolveDentinLabAction } from './DentinDeliveryChoice';
import TeslimFormuChoice, { getTeslimFormuError } from './TeslimFormuChoice';

export default function QuickAddTab({
  tarife = [],
  doctors = [],
  patients = [],
  prefill,
  lockedPatient = '',
  lockedPatientRecords = null,
  lockedDoktorId = '',
  // Hastanın tedavi planları (verilmezse hasta bağlamından okunur): şemada planlanan ağız durumu çizilir
  lockedPatientPlans = null,
  compactHeader = false,
  onClearPrefill,
  onSaved,
  showLoading,
  hideLoading,
  showToast,
}) {
  const { isAdmin } = useRole();
  const [tarih, setTarih] = useState(() => toIsoDateLocal(new Date()));
  const [startTime, setStartTime] = useState(() => getNearest15MinSlot(new Date()));
  const [endTime, setEndTime] = useState(() => getDefaultEndForStart(getNearest15MinSlot(new Date())));
  const [hasta, setHasta] = useState(lockedPatient || '');
  // Kayıt açılmadan işlem: kayıt ortak "Dış Hasta (Kayıtsız)" kartına, kişi bilgisi nota yazılır
  const [kayitsiz, setKayitsiz] = useState(false);
  const [kayitsizAd, setKayitsizAd] = useState('');
  const [kayitsizTel, setKayitsizTel] = useState('');
  const [doktorId, setDoktorId] = useState(lockedDoktorId || '');
  const [disNo, setDisNo] = useState('');
  const [selectedTeeth, setSelectedTeeth] = useState([]);
  const [selectedArch, setSelectedArch] = useState('');
  const [showPrimaryTeeth, setShowPrimaryTeeth] = useState(false);

  const [activePatientRecords, setActivePatientRecords] = useState([]);
  const [activeOdontogramMap, setActiveOdontogramMap] = useState({});
  const [fetchedPlans, setFetchedPlans] = useState([]);
  // "Yapıldı İşle" ile gelindiyse tamamlanacak plan kalemi (kayıtta planItemId olarak gider)
  const [planItemId, setPlanItemId] = useState(null);
  const [patientContextLoading, setPatientContextLoading] = useState(false);

  const [selectedIslem, setSelectedIslem] = useState('');
  const [primsiz, setPrimsiz] = useState(false);
  const [implantBrand, setImplantBrand] = useState('');

  const [teslimAnswer, setTeslimAnswer] = useState('');
  const [teslimFormu, setTeslimFormu] = useState('');
  const [dikis, setDikis] = useState(EMPTY_DIKIS);
  const [baslik, setBaslik] = useState(EMPTY_BASLIK);
  const [abutmentDisler, setAbutmentDisler] = useState([]);
  const [birlikteYanit, setBirlikteYanit] = useState(null); // { anahtar, disler }: hasta ve işleme özel yanıt
  const [labAction, setLabAction] = useState('done');
  const [simantasyonAnswer, setSimantasyonAnswer] = useState('');
  const [simScope, setSimScope] = useState('');
  const [simMaterial, setSimMaterial] = useState('');
  const [customSiman, setCustomSiman] = useState('');

  const [adet, setAdet] = useState(1);
  const [birimUcret, setBirimUcret] = useState(0);
  const [not, setNot] = useState('');
  const [anamnez, setAnamnez] = useState(false);
  const [tarihBelirsiz, setTarihBelirsiz] = useState(false);
  // Geçmiş arşiv kaydı (önceki ay ve öncesi): primsiz, saatsiz; lab, randevu, plan ve teklife işlenmez
  const [arsiv, setArsiv] = useState(() => isPreviousMonthOrEarlier(toIsoDateLocal(new Date())));

  // Hızlı ödeme al kutusu
  const [takePayment, setTakePayment] = useState(false);
  const [paymentTotalAmount, setPaymentTotalAmount] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Nakit');

  const hastaInputRef = useRef(null);
  const fetchRequestIdRef = useRef(0);
  // Kullanıcı hekimi bilerek boş ("Doktor Seçilmedi / Belirsiz") bıraktıysa sonradan gelen hasta bağlamı
  // veya varsayılan hekim seçimi bunu ezmesin
  const hekimBelirsizRef = useRef(false);
  const varsayilanHekimUygulandiRef = useRef(false);
  const handleDoctorChange = (val) => {
    hekimBelirsizRef.current = !val;
    setDoktorId(val);
  };

  // Varsayılan aktif doktoru yalnızca bir kez seç; sonrasında boş seçim kullanıcıya aittir
  useEffect(() => {
    if (varsayilanHekimUygulandiRef.current || doctors.length === 0) return;
    varsayilanHekimUygulandiRef.current = true;
    if (!doktorId && !lockedDoktorId && !hekimBelirsizRef.current) {
      const firstActive = doctors.find((d) => d.aktif !== false);
      if (firstActive) setDoktorId(firstActive.id);
    }
  }, [doctors, doktorId, lockedDoktorId]);

  const procMeta = useMemo(
    () => detectProcedureMeta(selectedIslem, tarife),
    [selectedIslem, tarife]
  );

  // Handle prefill from Randevu or Hasta Detayı
  useEffect(() => {
    if (!prefill) return;
    if (prefill.tarih) setTarih(prefill.tarih);
    if (prefill.baslangicSaati) {
      setStartTime(prefill.baslangicSaati);
      setEndTime(getDefaultEndForStart(prefill.baslangicSaati, prefill.bitisSaati || ''));
    }
    if (prefill.hasta) {
      setHasta(prefill.hasta);
      fetchPatientContext(prefill.hasta);
    }
    if (prefill.doktorId) {
      hekimBelirsizRef.current = false;
      setDoktorId(prefill.doktorId);
    }
    if (prefill.disNo !== undefined) {
      setDisNo(prefill.disNo || '');
      parseManualDisNo(prefill.disNo || '');
      const hasPrimaryPrefill = String(prefill.disNo || '')
        .split(/[\s,;]+/)
        .map((t) => parseInt(t, 10))
        .some((n) => FDI_PRIMARY_UPPER.includes(n) || FDI_PRIMARY_LOWER.includes(n));
      if (hasPrimaryPrefill) setShowPrimaryTeeth(true);
    }
    if (prefill.islem) {
      handleProcedureChange(prefill.islem, prefill.disNo ?? disNo, { silentGomulu: true });
      // Plan notundaki "[Marka: X]" etiketi seçili implant markasına taşınır
      const planBrand = parseNoteMetadata(prefill.not).implantBrand;
      if (planBrand && detectProcedureMeta(prefill.islem, tarife).isImplantPlacement) setImplantBrand(planBrand);
    }
    // Plan ücreti varsayılan tarife ücretini ezer (plandaki fiyat korunur)
    if (prefill.birimUcret !== undefined && prefill.birimUcret !== null && prefill.birimUcret !== '') {
      setBirimUcret(prefill.birimUcret);
    }
    if (prefill.not) setNot(String(prefill.not));
    setPlanItemId(prefill.planItemId ?? null);
    // En sonda: arşiv modu açılırsa saat / lab / ücret sıfırlanır (işlem ücreti yukarıda zaten ayarlandı)
    if (prefill.tarih) syncArsivForDate({ nextTarih: prefill.tarih, restoreFee: false });
    onClearPrefill?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const fetchPatientContext = async (name) => {
    const reqId = ++fetchRequestIdRef.current;
    const trimmed = String(name || '').trim();
    if (!trimmed) {
      setActivePatientRecords([]);
      setActiveOdontogramMap({});
      setFetchedPlans([]);
      setPatientContextLoading(false);
      return;
    }
    const exact = patients.find(
      (p) => p.toLocaleLowerCase('tr-TR') === trimmed.toLocaleLowerCase('tr-TR')
    );
    if (!exact) {
      setActivePatientRecords([]);
      setActiveOdontogramMap({});
      setFetchedPlans([]);
      setPatientContextLoading(false);
      return;
    }
    setPatientContextLoading(true);
    try {
      const res = await getPatientDetail(exact);
      if (fetchRequestIdRef.current !== reqId) return;
      const recs = res.records || [];
      setActivePatientRecords(recs);
      setActiveOdontogramMap(resolvePatientOdontogram(recs));
      setFetchedPlans(res.treatmentPlans || []);
      if (res.profile?.doktorId && !lockedDoktorId && !hekimBelirsizRef.current) {
        setDoktorId(res.profile.doktorId);
      }
    } catch {
      if (fetchRequestIdRef.current !== reqId) return;
      // ignore silent lookup failure
    } finally {
      if (fetchRequestIdRef.current === reqId) {
        setPatientContextLoading(false);
      }
    }
  };

  useEffect(() => {
    if (lockedPatient) {
      setHasta(lockedPatient);
      if (lockedDoktorId && !hekimBelirsizRef.current) setDoktorId(lockedDoktorId);
      if (Array.isArray(lockedPatientRecords)) {
        setActivePatientRecords(lockedPatientRecords);
        setActiveOdontogramMap(resolvePatientOdontogram(lockedPatientRecords));
        setPatientContextLoading(false);
      }
    }
  }, [lockedPatient, lockedDoktorId, lockedPatientRecords]);

  useEffect(() => {
    if (lockedPatient && Array.isArray(lockedPatientRecords)) return;
    const trimmed = String(hasta || '').trim();
    const exact = trimmed
      ? patients.find((p) => p.toLocaleLowerCase('tr-TR') === trimmed.toLocaleLowerCase('tr-TR'))
      : null;
    if (!trimmed || !exact) {
      fetchRequestIdRef.current += 1;
      setActivePatientRecords([]);
      setActiveOdontogramMap({});
      setFetchedPlans([]);
      setPatientContextLoading(false);
      return;
    }
    setPatientContextLoading(true);
    const timer = setTimeout(() => {
      fetchPatientContext(hasta);
    }, 200);
    return () => {
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasta, patients, lockedPatient, lockedPatientRecords]);

  const validEndSlots = useMemo(() => getValidEndSlots(startTime), [startTime]);

  const handleStartTimeChange = (val) => {
    setStartTime(val);
    setEndTime(val ? getDefaultEndForStart(val, '') : '');
  };

  const syncAdetFromCount = (cnt, procName = selectedIslem) => {
    if (cnt <= 0) return;
    if (isSessionOnlyProcedure(procName, tarife)) {
      setAdet(1);
    } else {
      setAdet(cnt);
    }
  };

  // Gömülü (impacted) dişe düz "Çekim" girilirse işlem gömülü çekime çevrilir
  const getImpactedTeeth = (disNoVal) =>
    parseExplicitTeeth(disNoVal).filter((t) => activeOdontogramMap?.[t]?.impacted);
  const maybeSwitchToGomulu = (disNoVal, procName = selectedIslem) => {
    if (!isPlainCekimProcedure(procName)) return false;
    if (getImpactedTeeth(disNoVal).length === 0) return false;
    handleProcedureChange(procName, disNoVal);
    return true;
  };

  const parseManualDisNo = (val) => {
    const trimmed = String(val || '').trim();
    if (ARCH_AND_QUADRANT_LABELS.includes(trimmed)) {
      setSelectedArch(trimmed);
      setSelectedTeeth([]);
      const cnt = getSelectedToothCount(trimmed);
      if (cnt > 0) syncAdetFromCount(cnt);
    } else {
      setSelectedArch('');
      const nums = trimmed
        .split(/[\s,;]+/)
        .map((t) => parseInt(t, 10))
        .filter(
          (n) =>
            FDI_UPPER.includes(n) ||
            FDI_LOWER.includes(n) ||
            FDI_PRIMARY_UPPER.includes(n) ||
            FDI_PRIMARY_LOWER.includes(n)
        );
      setSelectedTeeth(nums);
      const cnt = getSelectedToothCount(trimmed);
      if (cnt > 0) syncAdetFromCount(cnt);
    }
  };

  const handleToggleTooth = (num) => {
    setSelectedArch('');
    const next = selectedTeeth.includes(num)
      ? selectedTeeth.filter((t) => t !== num)
      : [...selectedTeeth, num];
    setSelectedTeeth(next);
    setDisNo(next.join(', '));
    if (next.length > 0) syncAdetFromCount(next.length);
    if (!selectedTeeth.includes(num)) maybeSwitchToGomulu(next.join(', '));
  };

  const handleSelectArch = (label) => {
    setSelectedTeeth([]);
    setSelectedArch(label);
    setDisNo(label);
    const cnt = getSelectedToothCount(label);
    if (cnt > 0) syncAdetFromCount(cnt);
  };

  const handleClearTeeth = () => {
    setSelectedTeeth([]);
    setSelectedArch('');
    setDisNo('');
  };

  // Aktif protez vakasından tek tıkla: sıradaki aşama (varsa) + o aşamaya uygun dişler
  const applyProtezQuick = ({ islem: quickIslem, teeth }) => {
    const procName = quickIslem || selectedIslem;
    if (quickIslem && quickIslem !== selectedIslem) handleProcedureChange(quickIslem);
    const list = Array.isArray(teeth) ? teeth : [];
    setSelectedArch('');
    setSelectedTeeth(list);
    setDisNo(list.join(', '));
    if (list.length > 0) syncAdetFromCount(list.length, procName);
  };

  const handleProcedureChange = (rawIslemAdi, disNoVal = disNo, { silentGomulu = false } = {}) => {
    let islemAdi = rawIslemAdi;
    if (isPlainCekimProcedure(islemAdi)) {
      const impacted = getImpactedTeeth(disNoVal);
      if (impacted.length > 0) {
        islemAdi = GOMULU_CEKIM_ISLEM;
        if (!silentGomulu) {
          showToast?.(
            `Diş ${impacted.join(', ')} gömülü: işlem "${GOMULU_CEKIM_ISLEM}" olarak değiştirildi.`,
            'info'
          );
        }
      }
    }
    setSelectedIslem(islemAdi);
    if (!dikisSorulur(islemAdi)) setDikis(EMPTY_DIKIS);
    if (!baslikSorulur(islemAdi)) setBaslik(EMPTY_BASLIK);
    if (!isIlkOlcuIslem(islemAdi)) setAbutmentDisler([]);
    setLabAction(arsiv ? 'none' : 'done');
    if (!islemAdi) {
      setBirimUcret(0);
      setTeslimAnswer('');
      setSimantasyonAnswer('');
      if (not.trim() === TOMOGRAFI_REFERRAL_NOTE) setNot('');
      return;
    }

    const meta = detectProcedureMeta(islemAdi, tarife);
    if (meta.isTomografiReferral) {
      if (!not.includes(TOMOGRAFI_REFERRAL_NOTE)) {
        setNot(not.trim() ? `${not.trim()} — ${TOMOGRAFI_REFERRAL_NOTE}` : TOMOGRAFI_REFERRAL_NOTE);
      }
    } else if (not.trim() === TOMOGRAFI_REFERRAL_NOTE) {
      setNot('');
    }
    if (!meta.isImplantPlacement) {
      setImplantBrand('');
      setTarihBelirsiz(false);
    }
    if (!meta.asksDelivery) {
      setTeslimAnswer('');
    }
    if (!meta.needsSimanQuestion) {
      setSimantasyonAnswer('');
      setSimScope('');
      setSimMaterial('');
      setCustomSiman('');
    }

    if (meta.isSessionOnly) {
      setAdet(1);
    } else {
      const cnt = getSelectedToothCount(disNoVal);
      if (cnt > 0) setAdet(cnt);
    }

    if (meta.isImplantPlacement) {
      // Marka seçili değilse varsayılan (OMNIcon) seçilir; ücret markanın tarife fiyatından gelir
      const brand = implantBrand || getDefaultImplantBrand(tarife);
      setImplantBrand(brand);
      setBirimUcret(arsiv ? 0 : getImplantBrandFee(brand, tarife));
      return;
    }
    // Arşiv kaydında ücret 0 başlar (kullanıcı elle girebilir)
    setBirimUcret(arsiv ? 0 : getProcedureDefaultFee(islemAdi, tarife));
  };

  const handleImplantBrandSelect = (brand) => {
    setImplantBrand(brand);
    if (!arsiv) setBirimUcret(getImplantBrandFee(brand, tarife));
  };

  // Seçili işlemin varsayılan hasta ücreti (arşiv kapatılınca geri yüklenir)
  const getDefaultFeeForSelection = () => {
    if (!selectedIslem) return 0;
    if (procMeta.isImplantPlacement) return getImplantBrandFee(implantBrand || getDefaultImplantBrand(tarife), tarife);
    if (procMeta.deliveryFollowUp && teslimAnswer === 'Teslim Edildi') {
      return getProcedureDefaultFee(procMeta.deliveryFollowUp, tarife);
    }
    return getProcedureDefaultFee(selectedIslem, tarife);
  };

  const applyArsiv = (on, { restoreFee = true } = {}) => {
    setArsiv(on);
    if (on) {
      setPrimsiz(true);
      setLabAction('none');
      setStartTime('');
      setEndTime('');
      setBirimUcret(0);
      setTeslimFormu('');
    } else {
      // Unutulmuş primli işlem: normal kayıt gibi prim, lab ve ücret geri gelir
      setPrimsiz(false);
      setLabAction('done');
      if (restoreFee) setBirimUcret(getDefaultFeeForSelection());
    }
  };

  // Tarih / Tarih Belirsiz / Anamnez değişince "önceki ay" eşiği aşıldıysa arşiv modu otomatik açılır / kapanır
  const syncArsivForDate = ({
    nextTarih = tarih,
    belirsiz = tarihBelirsiz,
    anamnezVal = anamnez,
    restoreFee = true,
  } = {}) => {
    const wasOld = !tarihBelirsiz && !anamnez && isPreviousMonthOrEarlier(tarih);
    const isOld = !belirsiz && !anamnezVal && isPreviousMonthOrEarlier(nextTarih);
    if (wasOld === isOld) return;
    if (isOld) applyArsiv(true);
    else if (arsiv) applyArsiv(false, { restoreFee });
  };

  const handleTarihChange = (val) => {
    setTarih(val);
    syncArsivForDate({ nextTarih: val });
  };

  const toggleKayitsiz = (on) => {
    setKayitsiz(on);
    if (on) {
      // Yazılmış ad kişi adına taşınır; hasta alanı boşalınca hasta bağlamı (diş şeması) temizlenir
      if (hasta.trim() && !kayitsizAd.trim()) setKayitsizAd(hasta.trim());
      setHasta('');
      setAnamnez(false);
      if (!selectedIslem) handleProcedureChange(DIS_SIMANTASYON_ISLEM);
    } else {
      if (kayitsizAd.trim() && !hasta.trim()) setHasta(kayitsizAd.trim());
      setKayitsizAd('');
      setKayitsizTel('');
    }
  };

  const implantBrandList = useMemo(() => getImplantBrandList(tarife), [tarife]);
  const isKanalUstu = useMemo(() => isKanalUstuDolguProcedure(selectedIslem), [selectedIslem]);
  const kanalUstuEval = useMemo(
    () => (isKanalUstu ? evaluateKanalUstuDolgu(disNo, activePatientRecords) : null),
    [isKanalUstu, disNo, activePatientRecords]
  );

  useEffect(() => {
    if (isKanalUstu && !patientContextLoading && kanalUstuEval?.eligibleCanalTeeth.some((n) => n >= 51)) {
      setShowPrimaryTeeth(true);
    }
  }, [isKanalUstu, patientContextLoading, kanalUstuEval]);

  const isDentinFlow = Boolean(procMeta.deliveryFollowUp) && !anamnez;
  // Dentin provasında lab sorusu teslim sorusunun içinde (DentinDeliveryChoice) sorulur
  const showLabQuestion = !anamnez && !arsiv && !isDentinFlow && hasLabAutomation(selectedIslem);
  // Dentin provası teslim edilmediyse siman sorusu sorulmaz (teslim kaydı eklenmez)
  const showSimanQuestion =
    procMeta.needsSimanQuestion &&
    !(procMeta.deliveryFollowUp && teslimAnswer !== 'Teslim Edildi') &&
    !(procMeta.isResimantasyon && teslimAnswer === 'Teslim Edilmedi (Beklemede)');

  // Protez teslim edildiyse teslim formu sorulur (simantasyon tipinden bağımsız; resimantasyonda sorulmaz)
  const showTeslimFormu =
    (procMeta.isDeliveryStage || Boolean(procMeta.deliveryFollowUp)) &&
    !anamnez &&
    !arsiv &&
    teslimAnswer === 'Teslim Edildi';

  // İmplant ve iyileşme başlığında dikiş sorulur; "Evet"te Sütür Atma kaydı işlemin arkasına eklenir
  const showDikis = dikisSorulur(selectedIslem) && !anamnez && !arsiv && !tarihBelirsiz;
  // İmplant satırına yalnızca yönetici yazabilir (veritabanı yetkisi)
  const showBaslik = isAdmin && baslikSorulur(selectedIslem) && !anamnez && !arsiv && !tarihBelirsiz;

  const showAbutment = isIlkOlcuIslem(selectedIslem) && parseRecordTeeth(disNo).length > 0;

  // Kesilmiş diş implantlarla birlikte mi ilerliyor? Birleştirilmiş işte yanıt hazır gelir
  const birlikte = useMemo(
    () =>
      anamnez || arsiv || !hasta.trim() || isKayitsizDisHasta(hasta)
        ? { disler: [], varsayilan: [] }
        : birlikteAdaylari({ records: activePatientRecords, islem: selectedIslem, disNo }),
    [anamnez, arsiv, hasta, activePatientRecords, selectedIslem, disNo]
  );
  const birlikteAnahtar = `${hasta.trim()}|${selectedIslem}`;
  const birlikteDisler =
    birlikteYanit?.anahtar === birlikteAnahtar
      ? birlikteYanit.disler.filter((d) => birlikte.disler.includes(d))
      : birlikte.varsayilan;
  const showBirlikte = birlikte.disler.length > 0;

  // Dentin provasında teslim yanıtı, ücreti otomatik eklenecek teslim kaydının ücretine çevirir
  const applyTeslimAnswer = (ans) => {
    setTeslimAnswer(ans);
    if (ans !== 'Teslim Edildi') setTeslimFormu('');
    if (procMeta.isResimantasyon && ans !== 'Teslim Edildi') {
      setSimantasyonAnswer('');
      setSimScope('');
      setSimMaterial('');
      setCustomSiman('');
    }
    if (procMeta.deliveryFollowUp && !arsiv) {
      setBirimUcret(
        ans === 'Teslim Edildi'
          ? getProcedureDefaultFee(procMeta.deliveryFollowUp, tarife)
          : getProcedureDefaultFee(selectedIslem, tarife)
      );
    }
  };

  // Tam genişlik koşullu soru satırı için kaç bölüm görünür (yan yana dengeli yerleşim)
  const conditionalQuestionCount =
    (procMeta.isImplantPlacement ? 1 : 0) +
    (procMeta.asksDelivery && !anamnez ? 1 : 0) +
    (showSimanQuestion && !anamnez ? 1 : 0) +
    (showTeslimFormu ? 1 : 0) +
    (showLabQuestion ? 1 : 0) +
    (showDikis ? 1 : 0) +
    (showBaslik ? 1 : 0) +
    (showAbutment ? 1 : 0) +
    (showBirlikte ? 1 : 0);
  const conditionalCount = conditionalQuestionCount + (isKanalUstu ? 1 : 0);

  const donemPrimsiz = !anamnez && hekimPrimsizDonemde(doctors, doktorId, tarihBelirsiz ? 'Belirsiz' : tarih);

  const previewUnitPrim = useMemo(() => {
    if (!selectedIslem || primsiz || donemPrimsiz || anamnez || !doktorId) return 0;
    if (procMeta.asksDelivery && teslimAnswer !== 'Teslim Edildi') return 0;
    // Dentin provası teslim edildiyse prim otomatik eklenen teslim kaydında görünür
    if (procMeta.deliveryFollowUp) {
      const fu = getToothBasedUnitPrim(procMeta.deliveryFollowUp, disNo, adet, tarife);
      return fu !== null ? fu : 0;
    }
    if (isKanalUstu && (kanalUstuEval?.primBlocked || kanalUstuEval?.isMixedPrimEligibility)) {
      return 0;
    }
    const u = getToothBasedUnitPrim(selectedIslem, disNo, adet, tarife);
    return u !== null ? u : 0;
  }, [selectedIslem, primsiz, donemPrimsiz, anamnez, doktorId, procMeta, teslimAnswer, tarife, isKanalUstu, kanalUstuEval, disNo, adet]);

  const previewTotalPrim = useMemo(() => {
    const qty = Math.max(1, Number(adet) || 1);
    return Math.round(qty * previewUnitPrim * 100) / 100;
  }, [adet, previewUnitPrim]);

  const previewTotalFee = useMemo(() => {
    if (anamnez) return 0;
    const qty = Math.max(1, Number(adet) || 1);
    return qty * Math.max(0, Number(birimUcret) || 0);
  }, [adet, birimUcret, anamnez]);

  const previewOdontogramMap = useMemo(() => {
    const cloned = {};
    Object.entries(activeOdontogramMap || {}).forEach(([k, v]) => {
      cloned[k] = { ...v, history: [...(v.history || [])] };
    });
    if (selectedTeeth.length > 0 && isImplantBridgeStage(selectedIslem)) {
      const isImplantProc = String(selectedIslem || '').trim().toLocaleLowerCase('tr-TR').startsWith('implant üstü');
      applyBridgeAndCantileverGroup(cloned, selectedTeeth, teslimAnswer === 'Teslim Edildi', isImplantProc);
    }
    return cloned;
  }, [activeOdontogramMap, selectedTeeth, selectedIslem, teslimAnswer]);

  // Planlanan ağız durumu: mevcut durumun üzerine kesikli / "P" rozetli planlanan işlemler çizilir
  const activePlannedOdontogramMap = useMemo(
    () =>
      computePlannedOdontogram(
        Array.isArray(lockedPatientPlans) ? lockedPatientPlans : fetchedPlans,
        activeOdontogramMap
      ),
    [lockedPatientPlans, fetchedPlans, activeOdontogramMap]
  );

  // Hareketli protez çizimi: hastanın mevcut protezleri + şu an girilen (çene / diş seçilince görünür)
  const ceneGerekli = useMemo(() => hareketliCeneGerekli(selectedIslem), [selectedIslem]);
  const hareketliCizim = useMemo(() => {
    const taslak =
      ceneGerekli && disNo.trim()
        ? [{ id: 'taslak', tarih, disNo: disNo.trim(), islem: selectedIslem, not: '', teslimDurumu: teslimAnswer }]
        : [];
    const records = [...activePatientRecords, ...taslak];
    if (records.length === 0) return null;
    return hareketliProtezCizimi(buildProtezVakalari({ records }), previewOdontogramMap);
  }, [ceneGerekli, disNo, tarih, selectedIslem, teslimAnswer, activePatientRecords, previewOdontogramMap]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const isKayitsiz = kayitsiz && !lockedPatient;
    const targetHasta = isKayitsiz ? KAYITSIZ_DIS_HASTA : hasta.trim();
    if (!targetHasta) {
      showToast('Lütfen hasta adı veya protokol no giriniz.', 'error');
      return;
    }
    if (!selectedIslem) {
      showToast('Lütfen listeden bir işlem seçiniz.', 'error');
      return;
    }
    if (ceneGerekli && !isKayitsiz && getSelectedToothCount(disNo) === 0) {
      showToast('Protezin çenesini seçiniz: şemadan Üst Çene, Alt Çene, Tüm Çene ya da dişler.', 'error');
      return;
    }
    if (isKanalUstu && !patientContextLoading) {
      const kanalErr = getKanalUstuDolguValidationError(kanalUstuEval, {
        allowMixedPrim: primsiz || donemPrimsiz || anamnez,
      });
      if (kanalErr) {
        showToast(kanalErr, 'error');
        return;
      }
    }
    if (isDentinFlow) {
      const dentinErr = getDentinDeliveryError(
        { teslim: teslimAnswer, labAction: arsiv ? 'none' : labAction },
        procMeta.deliveryFollowUp
      );
      if (dentinErr) {
        showToast(dentinErr, 'error');
        return;
      }
    } else if (showLabQuestion) {
      const rptErr = getRptStageError(selectedIslem, labAction);
      if (rptErr) {
        showToast(rptErr, 'error');
        return;
      }
    }
    if (procMeta.asksDelivery && !teslimAnswer && !anamnez) {
      showToast('Lütfen "Protez hastaya teslim edildi mi?" sorusunu yanıtlayınız.', 'error');
      return;
    }
    if (showTeslimFormu) {
      const formErr = getTeslimFormuError(teslimFormu);
      if (formErr) {
        showToast(formErr, 'error');
        return;
      }
    }
    if (showSimanQuestion && !simantasyonAnswer && !anamnez) {
      showToast('Lütfen "Simante edildi mi?" sorusunu yanıtlayınız.', 'error');
      return;
    }

    if (showDikis && getDikisError(dikis)) {
      showToast(getDikisError(dikis), 'error');
      return;
    }
    if (showBaslik && getBaslikError(baslik, disNo)) {
      showToast(getBaslikError(baslik, disNo), 'error');
      return;
    }
    if (showBirlikte && getBirlikteError(birlikteDisler)) {
      showToast(getBirlikteError(birlikteDisler), 'error');
      return;
    }

    let simText = '';
    if (showSimanQuestion && simantasyonAnswer === 'Evet') {
      const scopeVal = simScope || 'Belirsiz';
      const matVal =
        simMaterial === 'Diğer'
          ? customSiman.trim() || 'Diğer'
          : simMaterial || 'Belirsiz';
      simText = `Simante Edildi (${scopeVal} - ${matVal})`;
    }

    const effectiveTarih = tarihBelirsiz ? 'Belirsiz' : tarih;
    const isArsivKayit = arsiv && !anamnez;
    const effectiveSaat =
      !tarihBelirsiz && !isArsivKayit && startTime ? (endTime ? `${startTime} - ${endTime}` : startTime) : '';

    const kisiBilgisi = isKayitsiz
      ? [kayitsizAd.trim() && `Kişi: ${kayitsizAd.trim()}`, kayitsizTel.trim() && `Tel: ${kayitsizTel.trim()}`]
          .filter(Boolean)
          .join(' · ')
      : '';
    const finalNot = buildNoteWithTags({
      not: [kisiBilgisi, not.trim()].filter(Boolean).join(' — '),
      isPrimsiz: primsiz || isArsivKayit,
      isAnamnez: anamnez,
      isArsiv: isArsivKayit,
      implantBrand: procMeta.isImplantPlacement ? implantBrand : '',
      isTarihBelirsiz: tarihBelirsiz,
    });

    // Sonradan seçimi kaldırılan diş etikete yazılmaz
    const abutmentli = showAbutment ? parseRecordTeeth(disNo).filter((d) => abutmentDisler.includes(d)) : [];

    showLoading('İşlem kaydediliyor...');
    try {
      const res = await addRecord({
        tarih: effectiveTarih,
        saat: effectiveSaat,
        hasta: targetHasta,
        doktorId,
        disNo: disNo.trim(),
        islem: selectedIslem,
        adet: Number(adet) || 1,
        birimUcret: anamnez ? 0 : Math.max(0, Number(birimUcret) || 0),
        not: abutmentli.length
          ? setAbutmentTag(finalNot, abutmentli)
          : showBirlikte
          ? setBirlikteTag(finalNot, birlikteDisler)
          : finalNot,
        primsiz: primsiz || isArsivKayit,
        anamnez,
        arsiv: isArsivKayit,
        teslimDurumu: procMeta.asksDelivery ? teslimAnswer : '',
        teslimFormu: showTeslimFormu ? teslimFormu : '',
        simantasyonDurumu: simText,
        dikis: showDikis ? dikis : null,
        baslik: showBaslik ? baslik : null,
        labAction: isArsivKayit
          ? ''
          : isDentinFlow
          ? resolveDentinLabAction({ teslim: teslimAnswer, labAction })
          : showLabQuestion
          ? labAction
          : '',
        planItemId: planItemId ?? undefined,
      });

      const payVal = Number(paymentAmount) || 0;
      const totalCardVal = Number(paymentTotalAmount) || 0;
      if (takePayment && (payVal > 0 || totalCardVal > 0) && !anamnez) {
        await addPayment({
          hasta: targetHasta,
          tarih: tarihBelirsiz ? toIsoDateLocal(new Date()) : tarih,
          toplamTutar: totalCardVal,
          tutar: payVal,
          odemeYontemi: paymentMethod,
          ortoTur: isOrtoKategori(procMeta.kategori) ? 'orto' : '',
          aciklama: `${selectedIslem} işlemi ile birlikte alınan ödeme${kisiBilgisi ? ` (${kisiBilgisi})` : ''}`,
        });
      }

      showToast(res.message || 'İşlem kaydedildi.', res.lab?.error || res.dikisHata || res.baslikHata || res.birlikteHata ? 'error' : 'success');

      // Reset form fields while preserving date & doctor
      if (!lockedPatient) setHasta('');
      setKayitsiz(false);
      setKayitsizAd('');
      setKayitsizTel('');
      setDisNo('');
      setSelectedTeeth([]);
      setSelectedArch('');
      setSelectedIslem('');
      setAdet(1);
      setBirimUcret(0);
      setNot('');
      // Tarih ve hekim korunduğu gibi arşiv seçimi de korunur: eski tarihe art arda girilen kayıtlarda
      // prim / lab yanlışlıkla açılmasın
      const keepArsiv = isArsivKayit;
      setArsiv(keepArsiv);
      setPrimsiz(keepArsiv);
      setAnamnez(false);
      setTarihBelirsiz(false);
      setImplantBrand('');
      setTeslimAnswer('');
      setTeslimFormu('');
      setDikis(EMPTY_DIKIS);
      setBaslik(EMPTY_BASLIK);
      setAbutmentDisler([]);
      setBirlikteYanit(null);
      setLabAction(keepArsiv ? 'none' : 'done');
      setSimantasyonAnswer('');
      setSimScope('');
      setSimMaterial('');
      setCustomSiman('');
      setTakePayment(false);
      setPaymentTotalAmount('');
      setPaymentAmount('');
      setPlanItemId(null);

      if (!lockedPatient) hastaInputRef.current?.focus();
      await onSaved?.(res.record);
    } catch (err) {
      showToast(err.message || 'Kayıt eklenemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const isArsivAktif = arsiv && !anamnez;
  const showArsivStrip = !anamnez && !tarihBelirsiz && (arsiv || isPreviousMonthOrEarlier(tarih));

  const innerForm = (
    <>
      {!compactHeader && (
        <div className="border-b border-slate-100 pb-4 mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Hızlı Klinik İşlem Ekle
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Hekim, hasta, kapsamlı kategorili işlem ve isteğe bağlı tahsilat tek ekranda.
            </p>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className={
          compactHeader
            ? 'flex flex-col gap-3.5 xl:h-full xl:min-h-0'
            : 'flex flex-col gap-5'
        }
      >
        {/* ÜST BİLGİ ŞERİDİ — Tarih, Saat, Hekim, Hasta, Seçenekler (kompakt) */}
        <div className="shrink-0 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 flex flex-col 2xl:flex-row 2xl:items-end gap-2.5 2xl:gap-4">
        <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-4 xl:col-span-2">
            <label htmlFor="tarihInput" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Tarih *
            </label>
            <input
              type="date"
              id="tarihInput"
              required={!tarihBelirsiz}
              disabled={tarihBelirsiz}
              value={tarih}
              onChange={(e) => handleTarihChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-500 outline-none disabled:opacity-50"
            />
          </div>

          <div className="sm:col-span-4 xl:col-span-2">
            <label htmlFor="saatBaslangic" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Başlangıç
            </label>
            <select
              id="saatBaslangic"
              disabled={tarihBelirsiz || isArsivAktif}
              title={isArsivAktif ? 'Geçmiş arşiv kaydına saat ve randevu eklenmez' : undefined}
              value={startTime}
              onChange={(e) => handleStartTimeChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus:border-teal-500 outline-none disabled:opacity-50"
            >
              <option value="">Saat Yok</option>
              {FULL_15MIN_SLOTS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-4 xl:col-span-2">
            <label htmlFor="saatBitis" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Bitiş
            </label>
            <select
              id="saatBitis"
              disabled={!startTime || tarihBelirsiz || isArsivAktif}
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus:border-teal-500 outline-none disabled:opacity-50"
            >
              {!startTime ? (
                <option value="">—</option>
              ) : (
                validEndSlots.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="sm:col-span-6 xl:col-span-3">
            <DoctorSelect
              id="quickAddDoctor"
              label={anamnez ? 'Hekim (anamnez kaydına yazılmaz)' : 'İşlemi Yapan Hekim (isteğe bağlı)'}
              emptyLabel="Doktor Seçilmedi / Belirsiz"
              value={doktorId}
              onChange={handleDoctorChange}
              doctors={doctors}
              onlyActive={!(tarihBelirsiz || (tarih && tarih < toIsoDateLocal(new Date())))}
              size="lg"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-500 outline-none"
            />
            {!anamnez && !doktorId && (
              <p className="mt-1 text-xs text-amber-800">
                {tarihBelirsiz
                  ? 'Tarihi ve hekimi bilinmeyen, klinikte yapılmış işlem olarak kaydedilir; protez işlemiyse vakaya eklenir.'
                  : 'Hekim seçilmediği için işlem hekimsiz (primsiz) kaydedilir.'}
              </p>
            )}
          </div>

          <div className="sm:col-span-6 xl:col-span-3">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor={kayitsiz ? 'kayitsizAdInput' : 'hastaInput'} className="block text-sm font-semibold text-slate-700">
                {kayitsiz ? 'Kişi Adı (isteğe bağlı)' : 'Hasta Adı / Protokol No *'}
              </label>
              {!lockedPatient && (
                <label
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 cursor-pointer select-none"
                  title="Hasta kaydı açmadan işlem ekler. İşlem ortak 'Dış Hasta (Kayıtsız)' kartına, kişinin adı nota yazılır."
                >
                  <input
                    type="checkbox"
                    checked={kayitsiz}
                    onChange={(e) => toggleKayitsiz(e.target.checked)}
                    className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 border-slate-300"
                  />
                  Kayıtsız dış hasta
                </label>
              )}
            </div>
            {kayitsiz ? (
              <div className="flex gap-2">
                <input
                  id="kayitsizAdInput"
                  value={kayitsizAd}
                  onChange={(e) => setKayitsizAd(e.target.value)}
                  placeholder="Örn: Ahmet Y."
                  className="min-w-0 flex-1 rounded-xl border border-amber-300 bg-amber-50/40 px-3.5 py-2.5 text-base text-slate-900 focus:border-amber-500 outline-none"
                />
                <input
                  value={kayitsizTel}
                  onChange={(e) => setKayitsizTel(e.target.value)}
                  placeholder="Tel (isteğe bağlı)"
                  inputMode="tel"
                  className="w-36 rounded-xl border border-amber-300 bg-amber-50/40 px-3 py-2.5 text-base text-slate-900 focus:border-amber-500 outline-none"
                />
              </div>
            ) : (
            <AutocompleteInput
              inputRef={hastaInputRef}
              id="hastaInput"
              value={hasta}
              onChange={setHasta}
              options={patients}
              disabled={Boolean(lockedPatient)}
              placeholder="Örn: Ahmet Yılmaz"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-500 outline-none disabled:bg-slate-100 disabled:text-slate-700 disabled:font-semibold"
            />
            )}
            {kayitsiz && (
              <p className="mt-1 text-xs text-amber-800">
                Hasta kaydı açılmaz; işlem “{KAYITSIZ_DIS_HASTA}” kartına yazılır.
              </p>
            )}
          </div>
        </div>

          <div className="shrink-0 flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-teal-300 hover:bg-teal-50/40 cursor-pointer select-none transition">
              <input
                type="checkbox"
                checked={tarihBelirsiz}
                onChange={(e) => {
                  setTarihBelirsiz(e.target.checked);
                  syncArsivForDate({ belirsiz: e.target.checked });
                }}
                className="w-5 h-5 rounded text-amber-600 focus:ring-amber-500 border-slate-300"
              />
              <span className="text-sm font-semibold text-slate-800">Tarih Belirsiz</span>
            </label>
            <label className="inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-teal-300 hover:bg-teal-50/40 cursor-pointer select-none transition">
              <input
                type="checkbox"
                checked={anamnez}
                disabled={kayitsiz}
                onChange={(e) => {
                  setAnamnez(e.target.checked);
                  syncArsivForDate({ anamnezVal: e.target.checked });
                }}
                className="w-5 h-5 rounded text-teal-600 focus:ring-teal-500 border-slate-300"
              />
              <span className="text-sm font-semibold text-slate-800">
                Anamnez (Dış / Mevcut Durum)
              </span>
            </label>
            <label className="inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-teal-300 hover:bg-teal-50/40 cursor-pointer select-none transition">
              <input
                type="checkbox"
                checked={primsiz || isArsivAktif}
                disabled={isArsivAktif}
                title={isArsivAktif ? 'Geçmiş arşiv kaydı primsiz işlenir' : undefined}
                onChange={(e) => setPrimsiz(e.target.checked)}
                className="w-5 h-5 rounded text-teal-600 focus:ring-teal-500 border-slate-300"
              />
              <span className="text-sm font-semibold text-slate-800">Primsiz (0 ₺)</span>
            </label>
          </div>
        </div>

        {showArsivStrip && (
          <label
            className={`shrink-0 flex items-start gap-3 rounded-xl border px-3.5 py-2.5 cursor-pointer select-none transition ${
              isArsivAktif
                ? 'border-amber-300 bg-amber-50'
                : 'border-slate-200 bg-white hover:border-amber-300 hover:bg-amber-50/40'
            }`}
          >
            <input
              type="checkbox"
              checked={isArsivAktif}
              onChange={(e) => applyArsiv(e.target.checked)}
              className="mt-0.5 w-5 h-5 rounded text-amber-600 focus:ring-amber-500 border-slate-300"
            />
            <Archive className={`mt-0.5 w-4 h-4 shrink-0 ${isArsivAktif ? 'text-amber-700' : 'text-slate-400'}`} />
            <span className="min-w-0">
              <span className={`block text-sm font-bold ${isArsivAktif ? 'text-amber-950' : 'text-slate-700'}`}>
                Geçmiş Arşiv Kaydı
                <span className={`font-medium ${isArsivAktif ? 'text-amber-800' : 'text-slate-500'}`}>
                  {' '}
                  · Primsiz, saatsiz, lab ve randevuya işlenmez
                </span>
              </span>
              <span className={`block text-xs mt-0.5 ${isArsivAktif ? 'text-amber-800' : 'text-slate-500'}`}>
                {isArsivAktif
                  ? 'Geçmiş arşiv kaydına saat ve randevu eklenmez. Unutulan primli işlemse kapatın.'
                  : 'Kapalı: kayıt normal işlem gibi (primli, lab ve randevuya) işlenir.'}
              </span>
            </span>
          </label>
        )}

        <div className="shrink-0 empty:hidden">
          <IslemSaglikUyarisi hasta={kayitsiz ? '' : hasta} islem={selectedIslem} />
        </div>

        {/* ÇALIŞMA ALANI — xl+: SOL detaylı işlem listesi (5/12) | SAĞ büyük odontogram + ücret/kayıt (7/12) */}
        <div
          className={
            compactHeader
              ? 'grid grid-cols-1 xl:grid-cols-12 xl:grid-rows-1 gap-4 2xl:gap-5 xl:flex-1 xl:min-h-0'
              : 'grid grid-cols-1 xl:grid-cols-12 gap-4 2xl:gap-5'
          }
        >
          {/* SOL — TEK TİP DETAYLI İŞLEM SEÇİCİ (modal yüksekliğini doldurur) */}
          <div
            className={
              compactHeader
                ? 'xl:col-span-5 flex flex-col min-w-0 xl:min-h-0 xl:h-full'
                : 'xl:col-span-5 flex flex-col min-w-0'
            }
          >
            <UnifiedProcedurePicker
              variant="workspace"
              fillHeight={compactHeader}
              value={selectedIslem}
              onChange={(val) => handleProcedureChange(val)}
              tarife={tarife}
              label="Yapılan İşlem (Detaylı Kategorili Liste) *"
              listHeightClass={compactHeader ? '' : 'h-[460px] xl:h-[640px]'}
            />
          </div>

          {/* SAĞ — Odontogram + diş/ücret, koşullu sorular, tahsilat/not, kaydet */}
          <div
            className={
              compactHeader
                ? 'xl:col-span-7 flex flex-col gap-3.5 min-w-0 xl:min-h-0 xl:h-full xl:overflow-y-auto xl:pr-1'
                : 'xl:col-span-7 flex flex-col gap-3.5 min-w-0'
            }
          >
          {/* 1) İnteraktif Odontogram — büyük, ezilmeden */}
          <div className="w-full rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4 2xl:p-5 space-y-4">
            {!kayitsiz && !patientContextLoading && (
              <ActiveProtezQuickBar records={activePatientRecords} onApply={applyProtezQuick} />
            )}
            <Odontogram
              mode="interactive"
              size="lg"
              showQuadrants
              odontogramMap={previewOdontogramMap}
              plannedOdontogramMap={activePlannedOdontogramMap}
              protezBantlari={hareketliCizim?.bantlar || null}
              destekIsaretleri={hareketliCizim?.destek || {}}
              selectedTeeth={selectedTeeth}
              selectedArch={selectedArch}
              showPrimaryTeeth={showPrimaryTeeth}
              allowedTeeth={
                isKanalUstu && hasta.trim() && !patientContextLoading
                  ? kanalUstuEval?.eligibleCanalTeeth || []
                  : null
              }
              disabledToothHint="Sadece kanal tedavisi yapılmış dişler seçilebilir"
              onDisabledToothClick={(num) =>
                showToast(
                  `Diş ${num} için tamamlanmış kanal tedavisi kaydı yok. Kanal Üstü Dolgu sadece kanal tedavisi yapılmış dişlere eklenebilir.`,
                  'error'
                )
              }
              onTogglePrimary={() => setShowPrimaryTeeth((v) => !v)}
              onToggleTooth={handleToggleTooth}
              onSelectArch={handleSelectArch}
              onClearTeeth={handleClearTeeth}
            />

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-3.5 border-t border-slate-200/80">
              <div className="sm:col-span-6">
                <label htmlFor="disNoInput" className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Seçilen Diş No / Bölge
                </label>
                <input
                  type="text"
                  id="disNoInput"
                  value={disNo}
                  onChange={(e) => {
                    setDisNo(e.target.value);
                    parseManualDisNo(e.target.value);
                    maybeSwitchToGomulu(e.target.value);
                  }}
                  placeholder="Şemadan seçin veya yazın (örn: 16, 26)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-500 outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="adetInput" className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Adet *
                </label>
                <input
                  type="number"
                  id="adetInput"
                  min={1}
                  required
                  value={adet}
                  onChange={(e) => setAdet(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-bold text-slate-900 focus:border-teal-500 outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <label htmlFor="birimUcretInput" className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Hasta Birim Ücreti (₺)
                </label>
                <input
                  type="number"
                  id="birimUcretInput"
                  min={0}
                  step="any"
                  disabled={anamnez}
                  value={anamnez ? 0 : birimUcret}
                  onChange={(e) => setBirimUcret(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-bold text-sky-800 focus:border-teal-500 outline-none disabled:opacity-50"
                />
              </div>
            </div>
          </div>

          {/* 2) Koşullu Alanlar — işleme göre yan yana dengeli satır */}
          {conditionalCount > 0 && (
          <div
            className={
              conditionalQuestionCount > 1
                ? 'grid grid-cols-1 xl:grid-cols-2 gap-4 items-start'
                : 'grid grid-cols-1 gap-4'
            }
          >
          {procMeta.isImplantPlacement && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-2.5">
              <label className="block text-sm font-bold text-indigo-950">İmplant Markası</label>
              <div className="flex flex-wrap gap-2">
                {implantBrandList.map((brand) => {
                  const active = implantBrand === brand;
                  const fee = brand === 'Diğer' ? 0 : getImplantBrandFee(brand, tarife);
                  return (
                    <button
                      key={brand}
                      type="button"
                      onClick={() => handleImplantBrandSelect(brand)}
                      className={`py-2.5 px-3.5 rounded-xl border text-sm font-semibold transition ${
                        active
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-indigo-200 bg-white text-slate-700 hover:border-indigo-400'
                      }`}
                    >
                      {brand}
                      {fee > 0 && (
                        <span className={`ml-1 text-xs font-medium ${active ? 'text-indigo-100' : 'text-slate-400'}`}>
                          · {formatTL(fee)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {showLabQuestion && (
            <LabActionChoice
              islem={selectedIslem}
              value={labAction}
              onChange={(v) => {
                setLabAction(v);
                // Teslim aşamasında lab yanıtı teslim sorusunu da doldurur
                if (procMeta.asksDelivery) {
                  if (v === 'done') applyTeslimAnswer('Teslim Edildi');
                  else if (isRptAction(v) || v === 'glaze') applyTeslimAnswer('Teslim Edilmedi (Beklemede)');
                }
              }}
            />
          )}

          {isDentinFlow && (
            <DentinDeliveryChoice
              value={{ teslim: teslimAnswer, labAction }}
              followUpIslem={procMeta.deliveryFollowUp}
              hideLab={isArsivAktif}
              onChange={(v) => {
                applyTeslimAnswer(v.teslim);
                setLabAction(v.labAction);
              }}
            />
          )}

          {procMeta.asksDelivery && !isDentinFlow && !anamnez && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 space-y-2.5">
              <span className="block text-sm font-bold text-teal-950">
                Protez hastaya teslim edildi mi? *
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                {['Teslim Edildi', 'Teslim Edilmedi (Beklemede)'].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => applyTeslimAnswer(opt)}
                    className={`py-2.5 px-3.5 rounded-xl border text-sm font-semibold transition ${
                      teslimAnswer === opt
                        ? 'border-teal-600 bg-teal-600 text-white shadow-xs'
                        : 'border-teal-200 bg-white text-slate-700 hover:border-teal-400'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {showDikis && (
            <DikisChoice id="hizliDikisDoktor" value={dikis} onChange={setDikis} doctors={doctors} varsayilanDoktorId={doktorId} />
          )}

          {showBaslik && <BaslikChoice value={baslik} onChange={setBaslik} disNo={disNo} />}

          {showAbutment && <AbutmentDisleriChoice value={abutmentDisler} onChange={setAbutmentDisler} disNo={disNo} />}

          {showBirlikte && (
            <BirlikteChoice
              value={birlikteDisler}
              onChange={(disler) => setBirlikteYanit({ anahtar: birlikteAnahtar, disler })}
              disler={birlikte.disler}
            />
          )}

          {showTeslimFormu && <TeslimFormuChoice value={teslimFormu} onChange={setTeslimFormu} />}

          {showSimanQuestion && !anamnez && (
            <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 space-y-3">
              <span className="block text-sm font-bold text-sky-950">Simante edildi mi? *</span>
              <div className="grid grid-cols-2 gap-2.5">
                {['Evet', 'Hayır'].map((ans) => (
                  <button
                    key={ans}
                    type="button"
                    onClick={() => {
                      setSimantasyonAnswer(ans);
                      if (ans === 'Hayır') {
                        setSimScope('');
                        setSimMaterial('');
                        setCustomSiman('');
                      }
                    }}
                    className={`py-2.5 px-3.5 rounded-xl border text-sm font-semibold transition ${
                      simantasyonAnswer === ans
                        ? 'border-sky-600 bg-sky-600 text-white'
                        : 'border-sky-200 bg-white text-slate-700 hover:border-sky-400'
                    }`}
                  >
                    {ans}
                  </button>
                ))}
              </div>

              {simantasyonAnswer === 'Evet' && (
                <div className="space-y-2.5 pt-1">
                  <div className="grid grid-cols-2 gap-2.5">
                    {['Geçici', 'Daimi'].map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => {
                          setSimScope(sc);
                          setSimMaterial('');
                          setCustomSiman('');
                        }}
                        className={`py-2.5 px-3.5 rounded-xl border text-sm font-semibold transition ${
                          simScope === sc
                            ? 'border-sky-600 bg-sky-600 text-white'
                            : 'border-sky-200 bg-white text-slate-700'
                        }`}
                      >
                        {sc} Siman
                      </button>
                    ))}
                  </div>
                  {simScope && (
                    <div className="flex flex-wrap gap-2">
                      {(SIMAN_OPTIONS[simScope] || []).map((mat) => (
                        <button
                          key={mat}
                          type="button"
                          onClick={() => setSimMaterial(mat)}
                          className={`py-2.5 px-3.5 rounded-xl border text-sm font-semibold transition ${
                            simMaterial === mat
                              ? 'border-sky-700 bg-sky-700 text-white'
                              : 'border-sky-200 bg-white text-slate-700'
                          }`}
                        >
                          {mat}
                        </button>
                      ))}
                    </div>
                  )}
                  {simMaterial === 'Diğer' && (
                    <input
                      type="text"
                      value={customSiman}
                      onChange={(e) => setCustomSiman(e.target.value)}
                      placeholder="Siman adını yazınız..."
                      className="w-full rounded-xl border border-sky-300 bg-white px-3.5 py-2.5 text-sm outline-none"
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {isKanalUstu && (
            <div className="xl:col-span-full min-w-0">
              <KanalUstuDolguBanner
                hasPatient={Boolean(hasta.trim())}
                isLoading={patientContextLoading}
                evalResult={kanalUstuEval}
                isPrimsizOrAnamnez={primsiz || donemPrimsiz || anamnez}
              />
            </div>
          )}
          </div>
          )}

          {/* 3) Hızlı Tahsilat + Klinik Not — geniş ekranda yan yana */}
          <div className="grid grid-cols-1 2xl:grid-cols-12 gap-3.5 items-start">
          {!anamnez && (
            <div className="2xl:col-span-7 min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={takePayment}
                  onChange={(e) => {
                    const chk = e.target.checked;
                    setTakePayment(chk);
                    if (chk && !paymentAmount && previewTotalFee > 0) {
                      setPaymentAmount(String(previewTotalFee));
                    }
                  }}
                  className="w-5 h-5 rounded text-teal-600 focus:ring-teal-500 border-slate-300"
                />
                <Banknote className="w-5 h-5 text-teal-600" />
                <span className="text-sm sm:text-base font-semibold text-slate-800">
                  Hasta ile birlikte şimdi ödeme / tahsilat al
                </span>
              </label>

              {takePayment && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Kart Toplamı (₺){' '}
                      <span className="font-normal text-slate-400">(opsiyonel)</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={paymentTotalAmount}
                      onChange={(e) => setPaymentTotalAmount(e.target.value)}
                      placeholder="Örn: 49000"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-bold text-slate-900 focus:border-teal-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Alınan Ödeme (₺)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={paymentAmount}
                      onChange={(e) => setPaymentAmount(e.target.value)}
                      placeholder="Örn: 2500"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-bold text-slate-900 focus:border-teal-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Ödeme Yöntemi
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-500 outline-none"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}

          <div
            className={
              anamnez
                ? '2xl:col-span-12 min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5'
                : '2xl:col-span-5 min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5'
            }
          >
            <label htmlFor="notInput" className="block text-sm font-semibold text-slate-700 mb-1.5">
              Klinik Not <span className="font-normal text-slate-400">(opsiyonel)</span>
            </label>
            <input
              type="text"
              id="notInput"
              value={not}
              onChange={(e) => setNot(e.target.value)}
              placeholder="Örn: Kompozit dolgu rengi A2, kontrol randevusu 1 hafta sonra..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus:border-teal-500 outline-none"
            />
          </div>
          </div>

          {/* 4) Özet Kutusu (Prim + Hasta Ücreti) + Kaydet — sağ panelin altına sabit */}
          <div
            className={
              compactHeader
                ? 'grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch xl:mt-auto xl:sticky xl:bottom-0 xl:z-10 xl:bg-white xl:pt-2'
                : 'grid grid-cols-1 sm:grid-cols-3 gap-3 items-stretch'
            }
          >
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-emerald-800">Hekim Sabit Primi</div>
                <div className="text-sm text-emerald-700">
                  {adet} × {formatTL(previewUnitPrim)}
                </div>
                {procMeta.deliveryFollowUp && teslimAnswer === 'Teslim Edildi' && !anamnez && (
                  <div className="text-xs font-semibold text-emerald-700">Teslim kaydına işlenir</div>
                )}
                {previewTotalPrim > 0 && !isRecordDirectlyEditable(tarihBelirsiz ? 'Belirsiz' : tarih) && (
                  <div className="text-xs font-semibold text-amber-700">
                    Geçmiş tarih: yönetici onayından sonra işlenir
                  </div>
                )}
                {donemPrimsiz && !primsiz && (
                  <div className="text-xs font-semibold text-amber-700">Hekim primsiz dönemde</div>
                )}
                {isKanalUstu && kanalUstuEval?.primBlocked && !primsiz && !donemPrimsiz && !anamnez && (
                  <div className="text-xs font-semibold text-amber-700">
                    Kanal primi işlendiği için 0 ₺
                  </div>
                )}
              </div>
              <div className="text-xl 2xl:text-2xl font-extrabold text-emerald-700 whitespace-nowrap">
                {formatTL(previewTotalPrim)}
              </div>
            </div>

            <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-sky-800">Toplam Hasta Ücreti</div>
                <div className="text-sm text-sky-700">
                  {adet} × {formatTL(anamnez ? 0 : birimUcret)}
                </div>
              </div>
              <div className="text-xl 2xl:text-2xl font-extrabold text-sky-800 whitespace-nowrap">
                {formatTL(previewTotalFee)}
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[60px] inline-flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 text-white font-bold text-base sm:text-lg px-6 py-3.5 rounded-xl shadow-sm transition"
            >
              <Plus className="w-5 h-5" />
              İşlemi Kaydet
            </button>
          </div>
          </div>
        </div>
        </form>
    </>
  );

  if (compactHeader) {
    return <div className="xl:h-full xl:flex xl:flex-col xl:min-h-0">{innerForm}</div>;
  }

  return (
    <section className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 shadow-sm">
        {innerForm}
      </div>
    </section>
  );
}
