import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import {
  ARCH_AND_QUADRANT_LABELS,
  FULL_15MIN_SLOTS,
  SIMAN_OPTIONS,
} from '../lib/constants';
import {
  detectProcedureMeta,
  getImplantBrandFee,
  getImplantBrandList,
  hasImplantBrandFee,
  TOMOGRAFI_REFERRAL_NOTE,
} from '../lib/procedureCatalog';
import { getPatientDetail } from '../lib/api';
import {
  buildNoteWithTags,
  computePatientOdontogram,
  evaluateKanalUstuDolgu,
  formatTL,
  getDefaultEndForStart,
  getKanalUstuDolguValidationError,
  getProcedureDefaultFee,
  getProcedureUnitPrim,
  getToothBasedUnitPrim,
  isToothBasedPrimProcedure,
  getSelectedToothCount,
  getValidEndSlots,
  isKanalUstuDolguProcedure,
  isSessionOnlyProcedure,
  parseAbutmentDisler,
  parseNoteMetadata,
  parseRecordTeeth,
  parseTimeRange,
  setAbutmentTag,
  toIsoDateLocal,
} from '../lib/utils';
import { hekimPrimsizDonemde } from '../lib/primsizDonem';
import { isIlkOlcuIslem } from '../lib/labFlows';
import { baslikSorulur, baslikTakilanDisler, baslikYaniti } from '../lib/cerrahi';
import AbutmentDisleriChoice from './AbutmentDisleriChoice';
import BaslikChoice, { getBaslikError } from './BaslikChoice';
import DoctorSelect from './DoctorSelect';
import Odontogram from './Odontogram';
import { KanalUstuDolguBanner } from './SharedUI';
import UnifiedProcedurePicker from './UnifiedProcedurePicker';
import DentinDeliveryChoice, { getDentinDeliveryError, resolveDentinLabAction } from './DentinDeliveryChoice';
import TeslimFormuChoice, { getTeslimFormuError } from './TeslimFormuChoice';

function parseSimantasyon(text) {
  const raw = String(text || '').trim();
  const empty = { answer: '', scope: '', material: '', custom: '', legacyText: '' };
  if (!raw) return empty;
  if (raw === 'Simante Edilmedi') return { ...empty, answer: 'Hayır' };
  const m = raw.match(/^Simante Edildi \((Geçici|Daimi) - (.+)\)$/);
  if (!m) return { ...empty, answer: 'Evet', legacyText: raw };
  const scope = m[1];
  const mat = m[2].trim();
  const known = mat === 'Belirsiz' || (SIMAN_OPTIONS[scope] || []).includes(mat);
  return {
    ...empty,
    answer: 'Evet',
    scope,
    material: known ? mat : 'Diğer',
    custom: known ? '' : mat,
  };
}

export default function EditRecordModal({
  record,
  tarife = [],
  doctors = [],
  isAdmin = false,
  onClose,
  onSave,
  onRevise,
}) {
  const [tarihBelirsiz, setTarihBelirsiz] = useState(false);
  const [tarih, setTarih] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [hasta, setHasta] = useState('');
  const [doktorId, setDoktorId] = useState('');
  const [islem, setIslem] = useState('');
  const [disNo, setDisNo] = useState('');
  const [selectedTeeth, setSelectedTeeth] = useState([]);
  const [selectedArch, setSelectedArch] = useState('');
  const [showPrimaryTeeth, setShowPrimaryTeeth] = useState(false);
  const [patientRecords, setPatientRecords] = useState([]);
  const [patientRecordsLoaded, setPatientRecordsLoaded] = useState(false);
  const [adet, setAdet] = useState(1);
  const [birimPrim, setBirimPrim] = useState(0);
  const [birimUcret, setBirimUcret] = useState(0);
  const [teslimDurumu, setTeslimDurumu] = useState('');
  // Dentin provası: lab yanıtı ve kullanıcının teslim/lab seçimini değiştirip değiştirmediği
  const [dentinLab, setDentinLab] = useState('');
  const [dentinTouched, setDentinTouched] = useState(false);
  // Teslim formu: kullanıcı yanıtlamadıysa kayıttaki etiketten okunur
  const [teslimFormuSel, setTeslimFormuSel] = useState('');
  const [simAnswer, setSimAnswer] = useState('');
  const [simScope, setSimScope] = useState('');
  const [simMaterial, setSimMaterial] = useState('');
  const [customSiman, setCustomSiman] = useState('');
  const [simLegacyText, setSimLegacyText] = useState('');
  // İyileşme başlığı: kayıtlı dişler (undefined: okunmadı) ve kullanıcının değiştirdiği yanıt (null: dokunulmadı)
  const [kayitliBaslik, setKayitliBaslik] = useState(undefined);
  const [baslikSecim, setBaslikSecim] = useState(null);
  const [formError, setFormError] = useState('');
  const [not, setNot] = useState('');
  const [noteMeta, setNoteMeta] = useState({
    isPrimsiz: false,
    isAnamnez: false,
    isArsiv: false,
    implantBrand: '',
    revisedTo: '',
  });

  // Revize / Dönüştür state
  const [reviseMode, setReviseMode] = useState(false);
  const [revNewIslem, setRevNewIslem] = useState('');
  const [revTarih, setRevTarih] = useState(() => toIsoDateLocal(new Date()));
  const [revStartTime, setRevStartTime] = useState('');
  const [revEndTime, setRevEndTime] = useState('');
  const [revBirimPrim, setRevBirimPrim] = useState(0);
  const [revBirimUcret, setRevBirimUcret] = useState(0);

  const syncSelectionFromDisNo = (val) => {
    const trimmed = String(val || '').trim();
    if (ARCH_AND_QUADRANT_LABELS.includes(trimmed)) {
      setSelectedArch(trimmed);
      setSelectedTeeth([]);
      return [];
    }
    setSelectedArch('');
    const parsed = parseRecordTeeth(trimmed);
    setSelectedTeeth(parsed);
    return parsed;
  };

  useEffect(() => {
    if (!record) return;
    const meta = parseNoteMetadata(record.not);
    const isBel = record.tarih === 'Belirsiz' || meta.isTarihBelirsiz;
    setTarihBelirsiz(isBel);
    setTarih(record.tarih === 'Belirsiz' ? toIsoDateLocal(new Date()) : record.tarih || '');
    const parsed = isBel ? { start: '', end: '' } : parseTimeRange(record.saat || '');
    setStartTime(parsed.start);
    setEndTime(parsed.start ? getDefaultEndForStart(parsed.start, parsed.end) : '');
    setHasta(record.hasta || '');
    setDoktorId(record.doktorId || '');
    setIslem(record.islem || '');
    const dStr = record.disNo || '';
    setDisNo(dStr);
    const parsedTeeth = syncSelectionFromDisNo(dStr);
    setShowPrimaryTeeth(parsedTeeth.some((n) => n >= 51));
    setAdet(record.adet || 1);
    setBirimPrim(record.birimPrim || 0);
    setBirimUcret(record.birimUcret || 0);
    setTeslimDurumu(record.teslimDurumu || '');
    setDentinLab('');
    setDentinTouched(false);
    setTeslimFormuSel('');
    const sim = parseSimantasyon(record.simantasyonDurumu);
    setSimAnswer(sim.answer);
    setSimScope(sim.scope);
    setSimMaterial(sim.material);
    setCustomSiman(sim.custom);
    setSimLegacyText(sim.legacyText);
    setKayitliBaslik(record.baslikDisler);
    setBaslikSecim(null);
    setFormError('');
    setNot(meta.cleanNote);
    setNoteMeta({
      isPrimsiz: meta.isPrimsiz,
      isAnamnez: meta.isAnamnez,
      isArsiv: meta.isArsiv,
      implantBrand: meta.implantBrand,
      revisedTo: meta.revisedTo,
    });
    setReviseMode(false);
    setRevNewIslem('');
    setRevTarih(toIsoDateLocal(new Date()));
    setRevStartTime('');
    setRevEndTime('');
    setRevBirimPrim(0);
    setRevBirimUcret(0);
    setPatientRecordsLoaded(false);
  }, [record]);

  useEffect(() => {
    if (!record || !hasta.trim()) {
      setPatientRecords([]);
      setPatientRecordsLoaded(true);
      return;
    }
    let cancelled = false;
    setPatientRecordsLoaded(false);
    const timer = setTimeout(async () => {
      try {
        const res = await getPatientDetail(hasta.trim());
        if (!cancelled) {
          setPatientRecords(res?.records || []);
          const kendisi = (res?.records || []).find((r) => r.id === record.id);
          if (kendisi?.baslikDisler) setKayitliBaslik(kendisi.baslikDisler);
          setPatientRecordsLoaded(true);
        }
      } catch {
        if (!cancelled) {
          setPatientRecords([]);
          setPatientRecordsLoaded(true);
        }
      }
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [record, hasta]);

  const validEnds = useMemo(() => getValidEndSlots(startTime), [startTime]);
  const revValidEnds = useMemo(() => getValidEndSlots(revStartTime), [revStartTime]);
  const procMeta = useMemo(() => detectProcedureMeta(islem, tarife), [islem, tarife]);
  const implantBrandList = useMemo(() => getImplantBrandList(tarife), [tarife]);
  const isDentinFlow = Boolean(procMeta.deliveryFollowUp) && !noteMeta.isAnamnez;
  // Teslim ayrı kayıtta tutulduğundan dentin kaydında ibare boş olabilir: aynı gün teslim kaydı varsa "Teslim Edildi" sayılır
  const hasDeliveryFollowUp = useMemo(
    () =>
      Boolean(procMeta.deliveryFollowUp) &&
      patientRecords.some(
        (r) =>
          String(r.id) !== String(record?.id) &&
          r.islem === procMeta.deliveryFollowUp &&
          r.tarih === (record?.tarih || '')
      ),
    [procMeta.deliveryFollowUp, patientRecords, record]
  );
  const followUpRec = useMemo(
    () =>
      procMeta.deliveryFollowUp
        ? patientRecords.find(
            (r) =>
              String(r.id) !== String(record?.id) &&
              r.islem === procMeta.deliveryFollowUp &&
              r.tarih === (record?.tarih || '')
          ) || null
        : null,
    [procMeta.deliveryFollowUp, patientRecords, record]
  );
  const dentinValue = {
    teslim: teslimDurumu || (hasDeliveryFollowUp ? 'Teslim Edildi' : ''),
    labAction: dentinLab || (teslimDurumu === 'Teslim Edildi' || (!teslimDurumu && hasDeliveryFollowUp) ? 'done' : ''),
  };

  // Teslim formu sorusu yalnızca protez teslim edildiyse görünür
  const showTeslimFormu = isDentinFlow
    ? dentinValue.teslim === 'Teslim Edildi'
    : procMeta.isDeliveryStage && !noteMeta.isAnamnez && teslimDurumu === 'Teslim Edildi';
  // Dentin akışında etiket ayrı teslim kaydındadır
  const storedTeslimFormu = parseNoteMetadata(
    isDentinFlow && followUpRec ? followUpRec.not : record?.not
  ).teslimFormu;
  const teslimFormuValue = teslimFormuSel || storedTeslimFormu;
  // Önceden teslim edilmiş (eski) kayıtlarda soru zorunlu değil; yeni teslimde yanıt istenir
  const wasDeliveredBefore =
    record?.teslimDurumu === 'Teslim Edildi' || (isDentinFlow && Boolean(followUpRec));
  const mustAnswerTeslimFormu = !wasDeliveredBefore;

  const isKanalUstu = useMemo(() => isKanalUstuDolguProcedure(islem), [islem]);
  const kanalUstuEval = useMemo(
    () =>
      isKanalUstu
        ? evaluateKanalUstuDolgu(disNo, patientRecords, { excludeRecordId: record?.id })
        : null,
    [isKanalUstu, disNo, patientRecords, record?.id]
  );

  const isRevKanalUstu = useMemo(() => isKanalUstuDolguProcedure(revNewIslem), [revNewIslem]);
  const revKanalUstuEval = useMemo(
    () =>
      isRevKanalUstu
        ? evaluateKanalUstuDolgu(record?.disNo || disNo, patientRecords, {
            excludeRecordId: record?.id,
          })
        : null,
    [isRevKanalUstu, record?.disNo, disNo, patientRecords, record?.id]
  );

  useEffect(() => {
    if (isKanalUstu && patientRecordsLoaded && kanalUstuEval?.eligibleCanalTeeth.some((n) => n >= 51)) {
      setShowPrimaryTeeth(true);
    }
  }, [isKanalUstu, patientRecordsLoaded, kanalUstuEval]);

  useEffect(() => {
    if (isKanalUstu && patientRecordsLoaded && kanalUstuEval?.primBlocked && Number(birimPrim) !== 0) {
      setBirimPrim(0);
    }
  }, [isKanalUstu, patientRecordsLoaded, kanalUstuEval, birimPrim]);

  useEffect(() => {
    if (
      isRevKanalUstu &&
      patientRecordsLoaded &&
      revKanalUstuEval?.primBlocked &&
      Number(revBirimPrim) !== 0
    ) {
      setRevBirimPrim(0);
    }
  }, [isRevKanalUstu, patientRecordsLoaded, revKanalUstuEval, revBirimPrim]);

  // İmplant satırına yalnızca yönetici yazabilir (veritabanı yetkisi)
  const showBaslik = isAdmin && baslikSorulur(islem) && !noteMeta.isAnamnez && !noteMeta.isArsiv && !tarihBelirsiz;
  const baslikValue = useMemo(
    () => baslikSecim || baslikYaniti(kayitliBaslik, record?.disNo, disNo),
    [baslikSecim, kayitliBaslik, record?.disNo, disNo]
  );

  const previewOdontogramMap = useMemo(() => {
    const others = (patientRecords || []).filter((r) => r.id !== record?.id);
    if (record && disNo.trim() && islem.trim()) {
      const liveRec = {
        ...record,
        tarih: tarihBelirsiz ? tarih || toIsoDateLocal(new Date()) : tarih,
        disNo: disNo.trim(),
        islem: islem.trim(),
        teslimDurumu,
        baslikDisler: baslikTakilanDisler(disNo, baslikValue),
        not: buildNoteWithTags({
          not: not.trim(),
          isPrimsiz: noteMeta.isPrimsiz,
          isAnamnez: noteMeta.isAnamnez,
          isArsiv: noteMeta.isArsiv,
          implantBrand: noteMeta.implantBrand,
          isTarihBelirsiz: tarihBelirsiz,
          revisedTo: noteMeta.revisedTo,
        }),
      };
      return computePatientOdontogram([...others, liveRec]);
    }
    return computePatientOdontogram(others);
  }, [patientRecords, record, disNo, islem, tarihBelirsiz, tarih, teslimDurumu, not, noteMeta, baslikValue]);

  if (!record) return null;

  // Hekimin primsiz döneminde prim, tarifeden ne hesaplanırsa hesaplansın 0 ₺ gösterilir ve yazılır
  const donemdeMi = (doktorVal, tarihVal, belirsizVal) =>
    hekimPrimsizDonemde(doctors, doktorVal, belirsizVal ? 'Belirsiz' : tarihVal, record.olusturmaZamani);
  const donemPrimsiz = donemdeMi(doktorId, tarih, tarihBelirsiz);
  const revDonemPrimsiz = donemdeMi(doktorId, revTarih, false);
  const previewTotalPrim = donemPrimsiz ? 0 : Math.max(1, Number(adet) || 1) * Math.max(0, Number(birimPrim) || 0);
  const previewTotalUcret = Math.max(1, Number(adet) || 1) * Math.max(0, Number(birimUcret) || 0);
  const revPreviewTotal =
    revDonemPrimsiz ? 0 : Math.max(1, Number(record.adet || adet) || 1) * Math.max(0, Number(revBirimPrim) || 0);

  const computeUnitFor = (
    islemVal,
    teslimVal,
    primsizVal = noteMeta.isPrimsiz,
    disVal = disNo,
    doktorVal = doktorId
  ) => {
    // Hekimsiz kayda prim yazılmaz
    if (primsizVal || noteMeta.isAnamnez || !doktorVal) return 0;
    const m = detectProcedureMeta(islemVal, tarife);
    if (m.isDeliveryStage && teslimVal !== 'Teslim Edildi') return 0;
    if (isKanalUstuDolguProcedure(islemVal) && patientRecordsLoaded) {
      const ev = evaluateKanalUstuDolgu(disVal, patientRecords, { excludeRecordId: record?.id });
      if (ev.primBlocked) return 0;
    }
    const unit = getToothBasedUnitPrim(islemVal, disVal, getSelectedToothCount(disVal) || 1, tarife);
    return unit !== null ? unit : 0;
  };

  // Hekim boşaltılınca prim 0; hekimsiz kayda hekim atanınca veya primsiz dönemden çıkılınca tarifeden yeniden hesaplanır
  const handleDoktorChange = (val) => {
    setDoktorId(val);
    if (!val) setBirimPrim(0);
    else if (!doktorId || (donemPrimsiz && !donemdeMi(val, tarih, tarihBelirsiz)))
      setBirimPrim(computeUnitFor(islem, teslimDurumu, noteMeta.isPrimsiz, disNo, val));
  };

  const handleTarihChange = (tarihVal, belirsizVal) => {
    setTarih(tarihVal);
    setTarihBelirsiz(belirsizVal);
    if (donemPrimsiz && !donemdeMi(doktorId, tarihVal, belirsizVal)) setBirimPrim(computeUnitFor(islem, teslimDurumu));
  };

  // Çekim: diş seçimi değişince ön/arka diş primine göre birim prim yeniden hesaplanır
  const refreshToothPrim = (nextDis) => {
    if (!isToothBasedPrimProcedure(islem)) return;
    setBirimPrim(computeUnitFor(islem, teslimDurumu, noteMeta.isPrimsiz, nextDis));
  };

  const handleIslemChange = (val) => {
    setFormError('');
    setIslem(val);
    if (!val) {
      if (not.trim() === TOMOGRAFI_REFERRAL_NOTE) setNot('');
      return;
    }
    const m = detectProcedureMeta(val, tarife);
    if (m.isTomografiReferral) {
      if (!not.includes(TOMOGRAFI_REFERRAL_NOTE)) {
        setNot(not.trim() ? `${not.trim()} — ${TOMOGRAFI_REFERRAL_NOTE}` : TOMOGRAFI_REFERRAL_NOTE);
      }
    } else if (not.trim() === TOMOGRAFI_REFERRAL_NOTE) {
      setNot('');
    }

    let nextTeslim = teslimDurumu;
    if (!m.isDeliveryStage && !m.isResimantasyon && !m.isEndo) {
      nextTeslim = '';
      setTeslimDurumu('');
    } else if (val.toLocaleLowerCase('tr-TR').includes('kanal dolumu')) {
      nextTeslim = 'Kanal Tamamlandı';
      setTeslimDurumu('Kanal Tamamlandı');
    }

    if (!m.needsSimanQuestion) {
      setSimAnswer('');
      setSimScope('');
      setSimMaterial('');
      setCustomSiman('');
      setSimLegacyText('');
    }
    if (!m.isImplantPlacement) {
      setNoteMeta((prev) => ({ ...prev, implantBrand: '' }));
    }

    const nextUnitPrim = computeUnitFor(val, nextTeslim);
    setBirimPrim(nextUnitPrim);
    if (!noteMeta.isAnamnez) {
      setBirimUcret(getProcedureDefaultFee(val, tarife));
    }

    if (m.isSessionOnly) {
      setAdet(1);
    } else {
      const cnt = getSelectedToothCount(disNo);
      if (cnt > 0) setAdet(cnt);
    }
  };

  const handleRevIslemChange = (val) => {
    setFormError('');
    setRevNewIslem(val);
    if (isKanalUstuDolguProcedure(val) && patientRecordsLoaded) {
      const ev = evaluateKanalUstuDolgu(record?.disNo || disNo, patientRecords, {
        excludeRecordId: record?.id,
      });
      if (ev.primBlocked) {
        setRevBirimPrim(0);
        setRevBirimUcret(getProcedureDefaultFee(val, tarife));
        return;
      }
    }
    const unit = getProcedureUnitPrim(val, tarife);
    setRevBirimPrim(unit !== null ? unit : 0);
    setRevBirimUcret(getProcedureDefaultFee(val, tarife));
  };

  const handleToggleTooth = (num) => {
    setFormError('');
    setSelectedArch('');
    const next = selectedTeeth.includes(num)
      ? selectedTeeth.filter((t) => t !== num)
      : [...selectedTeeth, num];
    setSelectedTeeth(next);
    const nextDis = next.join(', ');
    setDisNo(nextDis);
    refreshToothPrim(nextDis);
    if (next.length > 0 && !isSessionOnlyProcedure(islem, tarife)) {
      setAdet(next.length);
    }
    if (isKanalUstu && patientRecordsLoaded) {
      const ev = evaluateKanalUstuDolgu(nextDis, patientRecords, { excludeRecordId: record?.id });
      if (ev.primBlocked) {
        setBirimPrim(0);
      } else if (ev.primAllowed && !noteMeta.isPrimsiz && !noteMeta.isAnamnez && Number(birimPrim) === 0) {
        setBirimPrim(computeUnitFor(islem, teslimDurumu, noteMeta.isPrimsiz, nextDis));
      }
    }
  };

  const handleSelectArch = (label) => {
    setSelectedTeeth([]);
    setSelectedArch(label);
    setDisNo(label);
    refreshToothPrim(label);
    const cnt = getSelectedToothCount(label);
    if (cnt > 0 && !isSessionOnlyProcedure(islem, tarife)) {
      setAdet(cnt);
    }
  };

  const handleClearTeeth = () => {
    setSelectedTeeth([]);
    setSelectedArch('');
    setDisNo('');
    refreshToothPrim('');
  };

  const handleSubmitEdit = () => {
    setFormError('');
    if (!hasta.trim()) {
      setFormError('Hasta Adı boş bırakılamaz.');
      return;
    }
    if (!islem.trim()) {
      setFormError('Lütfen bir işlem seçiniz.');
      return;
    }
    if (isKanalUstu && patientRecordsLoaded) {
      const kanalErr = getKanalUstuDolguValidationError(kanalUstuEval, {
        allowMixedPrim: noteMeta.isPrimsiz || noteMeta.isAnamnez || donemPrimsiz || Number(birimPrim) === 0,
      });
      if (kanalErr) {
        setFormError(kanalErr);
        return;
      }
    }

    if (isDentinFlow && dentinTouched) {
      const dentinErr = getDentinDeliveryError(dentinValue, procMeta.deliveryFollowUp);
      if (dentinErr) {
        setFormError(dentinErr);
        return;
      }
    }

    // Okunamamış ve yanıtlanmamış başlık bilgisine dokunulmaz
    const baslikYanitli = showBaslik && Boolean(baslikValue.answer);
    if (baslikYanitli) {
      const baslikErr = getBaslikError(baslikValue, disNo);
      if (baslikErr) {
        setFormError(baslikErr);
        return;
      }
    }
    const takilan = baslikTakilanDisler(disNo, baslikValue);
    const baslikDegisti =
      baslikYanitli &&
      (!kayitliBaslik || takilan.length !== kayitliBaslik.length || takilan.some((d) => !kayitliBaslik.includes(d)));

    let finalSim = '';
    if (showTeslimFormu && mustAnswerTeslimFormu) {
      const formErr = getTeslimFormuError(teslimFormuValue);
      if (formErr) {
        setFormError(formErr);
        return;
      }
    }

    const simVisible =
      !(isDentinFlow && dentinValue.teslim !== 'Teslim Edildi') &&
      !(procMeta.isResimantasyon && teslimDurumu === 'Teslim Edilmedi (Beklemede)');
    if (procMeta.needsSimanQuestion && simVisible && simAnswer === 'Evet') {
      if (simLegacyText && !simScope && !simMaterial) {
        finalSim = simLegacyText;
      } else {
        const sc = simScope || 'Belirsiz';
        const mat =
          simMaterial === 'Diğer'
            ? customSiman.trim() || 'Diğer'
            : simMaterial || 'Belirsiz';
        finalSim = `Simante Edildi (${sc} - ${mat})`;
      }
    }

    const saatVal =
      !tarihBelirsiz && startTime ? (endTime ? `${startTime} - ${endTime}` : startTime) : '';

    const finalNot = buildNoteWithTags({
      not,
      isPrimsiz: noteMeta.isPrimsiz,
      isAnamnez: noteMeta.isAnamnez,
      isArsiv: noteMeta.isArsiv,
      implantBrand: procMeta.isImplantPlacement ? noteMeta.implantBrand : '',
      isTarihBelirsiz: tarihBelirsiz,
      revisedTo: noteMeta.revisedTo,
    });

    onSave({
      id: record.id,
      tarih: tarihBelirsiz ? 'Belirsiz' : tarih,
      saat: saatVal,
      hasta: hasta.trim(),
      doktorId,
      disNo: disNo.trim(),
      islem: islem.trim(),
      adet: Math.max(1, Number(adet) || 1),
      birimPrim:
        donemPrimsiz || (isKanalUstu && patientRecordsLoaded && kanalUstuEval?.primBlocked)
          ? 0
          : Math.max(0, Number(birimPrim) || 0),
      birimUcret: Math.max(0, Number(birimUcret) || 0),
      teslimDurumu: isDentinFlow ? dentinValue.teslim : teslimDurumu,
      simantasyonDurumu: finalSim,
      not: finalNot,
      labAction: isDentinFlow && dentinTouched ? resolveDentinLabAction(dentinValue) : '',
      teslimFormu: showTeslimFormu ? teslimFormuValue : '',
      baslik: baslikDegisti ? baslikValue : null,
    });
  };

  const handleSubmitRevise = () => {
    setFormError('');
    if (!revNewIslem.trim()) {
      setFormError('Lütfen dönüştürülecek yeni işlemi seçiniz.');
      return;
    }
    if (isRevKanalUstu && patientRecordsLoaded) {
      const revErr = getKanalUstuDolguValidationError(revKanalUstuEval, {
        allowMixedPrim: revDonemPrimsiz || Number(revBirimPrim) === 0,
      });
      if (revErr) {
        setFormError(revErr);
        return;
      }
    }
    const saatVal = revStartTime
      ? revEndTime
        ? `${revStartTime} - ${revEndTime}`
        : revStartTime
      : '';
    onRevise({
      oldRecord: record,
      doktorId,
      newIslem: revNewIslem.trim(),
      newTarih: revTarih,
      newSaat: saatVal,
      newBirimPrim:
        revDonemPrimsiz || (isRevKanalUstu && patientRecordsLoaded && revKanalUstuEval?.primBlocked)
          ? 0
          : Math.max(0, Number(revBirimPrim) || 0),
      newBirimUcret: Math.max(0, Number(revBirimUcret) || 0),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-2.5">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-[98vw] max-w-[2200px] h-[95vh] flex flex-col overflow-hidden">
        <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-200 bg-gradient-to-r from-teal-50/80 via-white to-white">
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
              {reviseMode ? 'İşlemi Revize Et / Dönüştür' : 'Kayıt Düzenle'}
            </h3>
            <p className="text-sm sm:text-base text-slate-600 truncate">
              {record.hasta} — {record.islem}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!noteMeta.revisedTo && onRevise && (
              <button
                type="button"
                onClick={() => setReviseMode((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold border transition ${
                  reviseMode
                    ? 'border-amber-500 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-amber-50'
                }`}
              >
                <RefreshCw className="w-4 h-4" />
                {reviseMode ? 'Düzenlemeye Dön' : 'Revize / Dönüştür'}
              </button>
            )}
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

        <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-3 sm:py-4 space-y-4">
        {formError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm font-semibold text-rose-800">
            {formError}
          </div>
        )}

        {reviseMode ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-4 xl:gap-6 items-start">
            <div className="space-y-4 min-w-0">
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-sm text-amber-950">
              Bu işlem eski kaydı <strong>0 ₺</strong> yapar ve yerine seçtiğiniz yeni işlemi
              oluşturur (ör. Dolgu → Kanal Tedavisi dönüşümü).
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-1">Yeni Tarih *</label>
                <input
                  type="date"
                  value={revTarih}
                  onChange={(e) => setRevTarih(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-1">Başlangıç</label>
                <select
                  value={revStartTime}
                  onChange={(e) => {
                    setRevStartTime(e.target.value);
                    setRevEndTime(e.target.value ? getDefaultEndForStart(e.target.value, '') : '');
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none"
                >
                  <option value="">Saat Yok</option>
                  {FULL_15MIN_SLOTS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-1">Bitiş</label>
                <select
                  disabled={!revStartTime}
                  value={revEndTime}
                  onChange={(e) => setRevEndTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none disabled:opacity-50"
                >
                  {!revStartTime ? (
                    <option value="">—</option>
                  ) : (
                    revValidEnds.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <DoctorSelect
              id="revDoctor"
              label="Yeni İşlemi Yapan Hekim"
              value={doktorId}
              onChange={setDoktorId}
              doctors={doctors}
              onlyActive={!(revTarih && revTarih < toIsoDateLocal(new Date()))}
            />

            <UnifiedProcedurePicker
              variant="workspace"
              value={revNewIslem}
              onChange={(val) => handleRevIslemChange(val)}
              tarife={tarife}
              compact
              listHeightClass="h-[420px] sm:h-[480px] xl:h-[56vh]"
              label="Dönüştürülecek Yeni İşlem *"
            />
            </div>

            <div className="space-y-4 min-w-0">
            {isRevKanalUstu && (
              <KanalUstuDolguBanner
                hasPatient={Boolean(hasta.trim())}
                isLoading={!patientRecordsLoaded}
                evalResult={revKanalUstuEval}
                isPrimsizOrAnamnez={revDonemPrimsiz || Number(revBirimPrim) === 0}
              />
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-1">
                  Yeni Birim Prim (₺)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  disabled={revDonemPrimsiz || Boolean(isRevKanalUstu && patientRecordsLoaded && revKanalUstuEval?.primBlocked)}
                  value={revDonemPrimsiz ? 0 : revBirimPrim}
                  onChange={(e) => setRevBirimPrim(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold outline-none disabled:opacity-60"
                />
                {revDonemPrimsiz ? (
                  <div className="text-xs text-amber-700 font-semibold mt-1">Hekim primsiz dönemde: 0 ₺ sabit</div>
                ) : isRevKanalUstu && patientRecordsLoaded && revKanalUstuEval?.primBlocked ? (
                  <div className="text-xs text-amber-700 font-semibold mt-1">
                    Kanal primi işlendiği için 0 ₺ sabit
                  </div>
                ) : (
                  <div className="text-xs text-emerald-700 font-semibold mt-1">
                    Toplam Prim: {formatTL(revPreviewTotal)}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-1">
                  Yeni Hasta Birim Ücreti (₺)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={revBirimUcret}
                  onChange={(e) => setRevBirimUcret(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold outline-none"
                />
              </div>
            </div>
            </div>
            </div>

            <div className="sticky bottom-0 -mx-3 sm:-mx-6 px-3 sm:px-6 py-3 bg-white/95 backdrop-blur border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 text-sm sm:text-base font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleSubmitRevise}
                className="px-6 py-2.5 text-sm sm:text-base font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition"
              >
                İşlemi Dönüştür
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-4 xl:gap-6 items-start">
            <div className="space-y-4 min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4">
                <label className="block text-sm font-semibold text-slate-600 mb-1">Tarih</label>
                <input
                  type="date"
                  disabled={tarihBelirsiz}
                  value={tarih}
                  onChange={(e) => handleTarihChange(e.target.value, tarihBelirsiz)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none disabled:opacity-50"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-600 mb-1">Başlangıç</label>
                <select
                  disabled={tarihBelirsiz}
                  value={startTime}
                  onChange={(e) => {
                    setStartTime(e.target.value);
                    setEndTime(e.target.value ? getDefaultEndForStart(e.target.value, '') : '');
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-sm outline-none disabled:opacity-50"
                >
                  <option value="">Saat Yok</option>
                  {FULL_15MIN_SLOTS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-600 mb-1">Bitiş</label>
                <select
                  disabled={!startTime || tarihBelirsiz}
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-sm outline-none disabled:opacity-50"
                >
                  {!startTime ? (
                    <option value="">—</option>
                  ) : (
                    validEnds.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div className="sm:col-span-4">
                <DoctorSelect
                  id="editDoctor"
                  label={noteMeta.isAnamnez ? 'Hekim (anamnez kaydına yazılmaz)' : 'Hekim'}
                  value={doktorId}
                  onChange={handleDoktorChange}
                  doctors={doctors}
                  onlyActive={!(tarihBelirsiz || (tarih && tarih < toIsoDateLocal(new Date())))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-6">
                <label className="block text-sm font-semibold text-slate-600 mb-1">Hasta Adı *</label>
                <input
                  type="text"
                  value={hasta}
                  onChange={(e) => setHasta(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
                />
              </div>
              <div className="sm:col-span-6 flex flex-wrap gap-3 pb-1.5">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tarihBelirsiz}
                    onChange={(e) => handleTarihChange(tarih, e.target.checked)}
                    className="w-4 h-4 rounded text-amber-600"
                  />
                  <span className="text-sm font-medium text-slate-700">Tarih Belirsiz</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={noteMeta.isAnamnez}
                    onChange={(e) => {
                      const chk = e.target.checked;
                      setNoteMeta((p) => ({ ...p, isAnamnez: chk }));
                      if (chk) {
                        setBirimPrim(0);
                        setBirimUcret(0);
                      }
                    }}
                    className="w-4 h-4 rounded text-teal-600"
                  />
                  <span className="text-sm font-medium text-slate-700">Anamnez</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={noteMeta.isPrimsiz}
                    onChange={(e) => {
                      const chk = e.target.checked;
                      setNoteMeta((p) => ({ ...p, isPrimsiz: chk }));
                      setBirimPrim(computeUnitFor(islem, teslimDurumu, chk));
                    }}
                    className="w-4 h-4 rounded text-teal-600"
                  />
                  <span className="text-sm font-medium text-slate-700">Primsiz</span>
                </label>
              </div>
            </div>

            {/* TEK TİP DETAYLI İŞLEM SEÇİCİ */}
            <UnifiedProcedurePicker
              variant="workspace"
              value={islem}
              onChange={(val) => handleIslemChange(val)}
              tarife={tarife}
              compact
              collapsible
              listHeightClass="h-[420px] sm:h-[480px] xl:h-[52vh]"
              label="İşlem (Detaylı Kategorili Liste) *"
            />

            {procMeta.isImplantPlacement && (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-1.5">
                <label className="block text-sm font-bold text-indigo-950">İmplant Markası</label>
                <div className="flex flex-wrap gap-1.5">
                  {implantBrandList.map((brand) => {
                    const active = noteMeta.implantBrand === brand;
                    return (
                      <button
                        key={brand}
                        type="button"
                        onClick={() => {
                          setNoteMeta((p) => ({ ...p, implantBrand: active ? '' : brand }));
                          // Markanın tarifede fiyatı varsa birim ücret o fiyata güncellenir
                          if (!active && hasImplantBrandFee(brand, tarife)) {
                            setBirimUcret(getImplantBrandFee(brand, tarife));
                          }
                        }}
                        className={`py-1 px-2.5 rounded-lg border text-sm font-semibold transition ${
                          active
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-indigo-200 bg-white text-slate-700'
                        }`}
                      >
                        {brand}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {showBaslik && <BaslikChoice value={baslikValue} onChange={setBaslikSecim} disNo={disNo} compact />}

            {isDentinFlow && (
              <DentinDeliveryChoice
                value={dentinValue}
                followUpIslem={procMeta.deliveryFollowUp}
                onChange={(v) => {
                  setTeslimDurumu(v.teslim);
                  setDentinLab(v.labAction);
                  setDentinTouched(true);
                }}
                compact
              />
            )}

            {(procMeta.isDeliveryStage || procMeta.isResimantasyon) && !noteMeta.isAnamnez && (
              <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3 space-y-1.5">
                <label className="block text-sm font-bold text-teal-950">Teslim Durumu</label>
                <div className="grid grid-cols-2 gap-2">
                  {['Teslim Edildi', 'Teslim Edilmedi (Beklemede)'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setTeslimDurumu(opt);
                        // Resimantasyonda prim teslime bağlı değil; elle girilen prim korunur
                        if (procMeta.isDeliveryStage) setBirimPrim(computeUnitFor(islem, opt));
                      }}
                      className={`py-1.5 px-3 rounded-lg border text-sm font-semibold transition ${
                        teslimDurumu === opt
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-teal-200 bg-white text-slate-700'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {showTeslimFormu && (
              <TeslimFormuChoice value={teslimFormuValue} onChange={setTeslimFormuSel} compact />
            )}

            {procMeta.needsSimanQuestion &&
              !noteMeta.isAnamnez &&
              !(isDentinFlow && dentinValue.teslim !== 'Teslim Edildi') &&
              !(procMeta.isResimantasyon && teslimDurumu === 'Teslim Edilmedi (Beklemede)') && (
              <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3 space-y-2">
                <label className="block text-sm font-bold text-sky-950">Simantasyon</label>
                <div className="grid grid-cols-2 gap-2">
                  {['Evet', 'Hayır'].map((ans) => (
                    <button
                      key={ans}
                      type="button"
                      onClick={() => {
                        setSimAnswer(ans);
                        if (ans === 'Hayır') {
                          setSimScope('');
                          setSimMaterial('');
                          setCustomSiman('');
                          setSimLegacyText('');
                        }
                      }}
                      className={`py-1.5 px-3 rounded-lg border text-sm font-semibold transition ${
                        simAnswer === ans
                          ? 'border-sky-600 bg-sky-600 text-white'
                          : 'border-sky-200 bg-white text-slate-700'
                      }`}
                    >
                      {ans}
                    </button>
                  ))}
                </div>
                {simAnswer === 'Evet' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      {['Geçici', 'Daimi'].map((sc) => (
                        <button
                          key={sc}
                          type="button"
                          onClick={() => {
                            setSimScope(sc);
                            setSimMaterial('');
                            setSimLegacyText('');
                          }}
                          className={`py-1 px-2.5 rounded-lg border text-sm font-semibold ${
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
                      <div className="flex flex-wrap gap-1.5">
                        {(SIMAN_OPTIONS[simScope] || []).map((mat) => (
                          <button
                            key={mat}
                            type="button"
                            onClick={() => setSimMaterial(mat)}
                            className={`py-1 px-2.5 rounded-lg border text-sm font-semibold ${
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
                        placeholder="Siman adı..."
                        className="w-full rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-sm outline-none"
                      />
                    )}
                  </div>
                )}
              </div>
            )}
            </div>

            <div className="space-y-4 min-w-0">
            {isKanalUstu && (
              <KanalUstuDolguBanner
                hasPatient={Boolean(hasta.trim())}
                isLoading={!patientRecordsLoaded}
                evalResult={kanalUstuEval}
                isPrimsizOrAnamnez={noteMeta.isPrimsiz || noteMeta.isAnamnez || donemPrimsiz}
              />
            )}

            {/* Odontogram */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <Odontogram
                mode="interactive"
                size="lg"
                showQuadrants
                odontogramMap={previewOdontogramMap}
                selectedTeeth={selectedTeeth}
                selectedArch={selectedArch}
                showPrimaryTeeth={showPrimaryTeeth}
                allowedTeeth={
                  isKanalUstu && hasta.trim() && patientRecordsLoaded
                    ? kanalUstuEval?.eligibleCanalTeeth || []
                    : null
                }
                disabledToothHint="Sadece kanal tedavisi yapılmış dişler seçilebilir"
                onDisabledToothClick={(num) =>
                  setFormError(
                    `Diş ${num} için tamamlanmış kanal tedavisi kaydı yok. Kanal Üstü Dolgu sadece kanal tedavisi yapılmış dişlere eklenebilir.`
                  )
                }
                onTogglePrimary={() => setShowPrimaryTeeth((v) => !v)}
                onToggleTooth={handleToggleTooth}
                onSelectArch={handleSelectArch}
                onClearTeeth={handleClearTeeth}
              />
              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-1">
                  Diş No / Bölge
                </label>
                <input
                  type="text"
                  value={disNo}
                  onChange={(e) => {
                    const nextDis = e.target.value;
                    setFormError('');
                    setDisNo(nextDis);
                    refreshToothPrim(nextDis);
                    syncSelectionFromDisNo(nextDis);
                    if (isKanalUstu && patientRecordsLoaded) {
                      const ev = evaluateKanalUstuDolgu(nextDis, patientRecords, {
                        excludeRecordId: record?.id,
                      });
                      if (ev.primBlocked) {
                        setBirimPrim(0);
                      } else if (
                        ev.primAllowed &&
                        !noteMeta.isPrimsiz &&
                        !noteMeta.isAnamnez &&
                        Number(birimPrim) === 0
                      ) {
                        setBirimPrim(computeUnitFor(islem, teslimDurumu, noteMeta.isPrimsiz, nextDis));
                      }
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-1">Adet *</label>
                <input
                  type="number"
                  min={1}
                  value={adet}
                  onChange={(e) => setAdet(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-1">
                  Birim Prim (₺)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  disabled={donemPrimsiz || Boolean(isKanalUstu && patientRecordsLoaded && kanalUstuEval?.primBlocked)}
                  value={donemPrimsiz ? 0 : birimPrim}
                  onChange={(e) => setBirimPrim(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold text-emerald-700 outline-none disabled:opacity-60"
                />
                {donemPrimsiz ? (
                  <div className="text-xs text-amber-700 font-semibold mt-0.5">Hekim primsiz dönemde: 0 ₺ sabit</div>
                ) : isKanalUstu && patientRecordsLoaded && kanalUstuEval?.primBlocked ? (
                  <div className="text-xs text-amber-700 font-semibold mt-0.5">
                    Kanal primi işlendiği için 0 ₺ sabit
                  </div>
                ) : (
                  <div className="text-xs text-emerald-700 font-semibold mt-0.5">
                    Toplam Prim: {formatTL(previewTotalPrim)}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-1">
                  Hasta Birim Ücreti (₺)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={birimUcret}
                  onChange={(e) => setBirimUcret(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-bold text-sky-800 outline-none"
                />
                <div className="text-xs text-sky-700 font-semibold mt-0.5">
                  Toplam Ücret: {formatTL(previewTotalUcret)}
                </div>
              </div>
            </div>

            {isIlkOlcuIslem(islem) && (
              <AbutmentDisleriChoice
                value={parseAbutmentDisler(not)}
                onChange={(v) => setNot(setAbutmentTag(not, v))}
                disNo={disNo}
                compact
              />
            )}

            <div>
              <label className="block text-sm font-semibold text-slate-600 mb-1">Not</label>
              <input
                type="text"
                value={not}
                onChange={(e) => setNot(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none"
              />
            </div>
            </div>
            </div>

            <div className="sticky bottom-0 -mx-3 sm:-mx-6 px-3 sm:px-6 py-3 bg-white/95 backdrop-blur border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 text-sm sm:text-base font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleSubmitEdit}
                className="px-6 py-2.5 text-sm sm:text-base font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition"
              >
                Değişiklikleri Kaydet
              </button>
            </div>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
