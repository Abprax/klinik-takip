import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { ARCH_AND_QUADRANT_LABELS, SCHEDULE_TIME_SLOTS } from '../lib/constants';
import {
  detectProcedureMeta,
  getImplantBrandList,
  GOMULU_CEKIM_ISLEM,
  isPlainCekimProcedure,
  TOMOGRAFI_REFERRAL_NOTE,
} from '../lib/procedureCatalog';
import { getPatientDetail, getPlanliKardesRandevular } from '../lib/api';
import { dikisSorulur, findCerrahiItem, isIyilesmeBasligi } from '../lib/cerrahi';
import { isHamMacrodentalRandevu, MACRODENTAL_ETIKET, macrodentalIslemOner } from '../lib/macrodentalIslem';
import { hekimPrimsizDonemde } from '../lib/primsizDonem';
import { ayniIslem } from '../lib/randevuIslemleri';
import {
  addMinutesToTime,
  applyBridgeAndCantileverGroup,
  buildNoteWithTags,
  evaluateKanalUstuDolgu,
  getKanalUstuDolguValidationError,
  isImplantBridgeStage,
  isImplantPlacementProcedure,
  isKanalUstuDolguProcedure,
  parseExplicitTeeth,
  parseNoteMetadata,
  parseRecordTeeth,
  resolvePatientOdontogram,
  toIsoDateLocal,
} from '../lib/utils';
import ActiveProtezQuickBar from './ActiveProtezQuickBar';
import AutocompleteInput from './AutocompleteInput';
import DoctorSelect from './DoctorSelect';
import Odontogram from './Odontogram';
import { BulasiciUyariBanner, SaglikKutusu, useHastaSaglik } from './SaglikUyari';
import { KanalUstuDolguBanner } from './SharedUI';
import UnifiedProcedurePicker from './UnifiedProcedurePicker';
import LabActionChoice, { hasLabAutomation } from './LabActionChoice';
import { getRptStageError } from '../lib/labFlows';
import { getIslemUyarilari, isBulasiciEtiket } from '../lib/saglikUyari';

const BOS_TASLAK = {
  id: '',
  islem: '',
  disNo: '',
  adet: null,
  implantBrand: '',
  tarihBelirsiz: false,
  primsiz: false,
  not: '',
};

function randevudanTaslak(appt) {
  const meta = parseNoteMetadata(appt.not);
  return {
    id: appt.id || '',
    islem: appt.islem || '',
    disNo: appt.disNo || '',
    adet: meta.adet || null,
    implantBrand: meta.implantBrand || '',
    tarihBelirsiz: meta.isTarihBelirsiz,
    primsiz: meta.isPrimsiz,
    not: meta.cleanNote,
  };
}

const seciliDisSayisi = (disNo) =>
  ARCH_AND_QUADRANT_LABELS.includes(String(disNo || '').trim()) ? 0 : parseRecordTeeth(disNo).length;

export default function AppointmentModal({
  open,
  editingAppt,
  defaultDate,
  defaultStart,
  defaultDoktorId = '',
  defaultHasta = '',
  defaultIslem = '',
  defaultDisNo = '',
  defaultDurum = '',
  tarife = [],
  doctors = [],
  patients = [],
  cerrahiItems = [],
  onClose,
  onSave,
}) {
  const [tarih, setTarih] = useState('');
  const [baslangicSaati, setBaslangicSaati] = useState('09:00');
  const [bitisSaati, setBitisSaati] = useState('09:30');
  const [duration, setDuration] = useState(30);
  const [hasta, setHasta] = useState('');
  const [doktorId, setDoktorId] = useState('');
  const [disNo, setDisNo] = useState('');
  const [selectedTeeth, setSelectedTeeth] = useState([]);
  const [selectedArch, setSelectedArch] = useState('');
  const [showPrimaryTeeth, setShowPrimaryTeeth] = useState(false);
  const [islem, setIslem] = useState('');
  const [implantBrand, setImplantBrand] = useState('');
  const [tarihBelirsiz, setTarihBelirsiz] = useState(false);
  const [primsiz, setPrimsiz] = useState(false);
  const [durum, setDurum] = useState('Planlandı');
  const [not, setNot] = useState('');
  // Elle girilen implant / başlık sayısı; null ise seçili dişlerden ya da cerrahi kartından gelir
  const [adet, setAdet] = useState(null);
  const [patientOdontogramMap, setPatientOdontogramMap] = useState({});
  const [patientRecords, setPatientRecords] = useState([]);
  const [patientRecordsLoading, setPatientRecordsLoading] = useState(false);
  const [formError, setFormError] = useState('');
  // Gömülü dişe girilen düz "Çekim" otomatik gömülü çekime çevrilince gösterilen bilgi
  const [gomuluBilgi, setGomuluBilgi] = useState('');
  const [labAction, setLabAction] = useState('done');
  // Kayıtları yüklenmiş hasta adı; MacroDental önerisi hastanın geçmişi gelmeden yapılmaz
  const [kayitHastasi, setKayitHastasi] = useState('');
  const [macroOneri, setMacroOneri] = useState(null);
  const elleSecildi = useRef(false);
  // Randevudaki işlemler. Açık olan işlemin (aktif) alanları yukarıdaki state'lerdedir; başka işleme
  // geçerken listeye yazılır. Gün, saat, hekim, hasta ve durum bütün işlemlerde ortaktır.
  const [taslaklar, setTaslaklar] = useState([BOS_TASLAK]);
  const [aktif, setAktif] = useState(0);
  const [silinecekler, setSilinecekler] = useState([]);
  const [kardesYukleniyor, setKardesYukleniyor] = useState(false);
  // Seçili hastanın sağlık bilgisi (bulaşıcı hastalık ve işlem uyarıları için)
  const patientSaglik = useHastaSaglik(hasta, { enabled: open });

  const syncFromDisNo = (val) => {
    const trimmed = String(val || '').trim();
    if (ARCH_AND_QUADRANT_LABELS.includes(trimmed)) {
      setSelectedArch(trimmed);
      setSelectedTeeth([]);
    } else {
      setSelectedArch('');
      setSelectedTeeth(parseRecordTeeth(trimmed));
    }
  };

  useEffect(() => {
    setKayitHastasi('');
    setMacroOneri(null);
    elleSecildi.current = false;
    setTaslaklar([editingAppt ? randevudanTaslak(editingAppt) : BOS_TASLAK]);
    setAktif(0);
    setSilinecekler([]);
    setKardesYukleniyor(false);
    if (!open) return;
    let iptal = false;
    setFormError('');
    setGomuluBilgi('');
    setLabAction('done');
    setAdet(editingAppt ? parseNoteMetadata(editingAppt.not).adet || null : null);
    if (editingAppt) {
      setTarih(editingAppt.tarih || defaultDate);
      const st = editingAppt.baslangicSaati || '09:00';
      setBaslangicSaati(st);
      setDuration(30);
      setBitisSaati(editingAppt.bitisSaati || addMinutesToTime(st, 30));
      setHasta(editingAppt.hasta || '');
      setDoktorId(editingAppt.doktorId || defaultDoktorId || '');
      const dStr = editingAppt.disNo || '';
      setDisNo(dStr);
      syncFromDisNo(dStr);
      setIslem(editingAppt.islem || '');
      const meta = parseNoteMetadata(editingAppt.not);
      setImplantBrand(meta.implantBrand || '');
      setTarihBelirsiz(meta.isTarihBelirsiz);
      setPrimsiz(meta.isPrimsiz);
      setDurum(defaultDurum || editingAppt.durum || 'Planlandı');
      setNot(meta.cleanNote);
    } else {
      const st = defaultStart || '09:00';
      setTarih(defaultDate);
      setBaslangicSaati(st);
      setDuration(30);
      setBitisSaati(addMinutesToTime(st, 30));
      setHasta(defaultHasta);
      const fallbackDoc = defaultDoktorId || doctors.find((d) => d.aktif !== false)?.id || '';
      setDoktorId(fallbackDoc);
      setDisNo(defaultDisNo);
      syncFromDisNo(defaultDisNo);
      setIslem(defaultIslem);
      setImplantBrand('');
      setTarihBelirsiz(false);
      setPrimsiz(false);
      setDurum('Planlandı');
      setNot('');
      setPatientOdontogramMap({});
      setPatientRecords([]);
      setPatientRecordsLoading(false);
    }
    // Aynı randevunun öteki planlı işlemleri de pencereye gelir; hepsi birlikte taşınır ve kaydedilir
    if (editingAppt?.id && editingAppt.durum === 'Planlandı') {
      setKardesYukleniyor(true);
      getPlanliKardesRandevular(editingAppt)
        .then((liste) => {
          if (!iptal) setTaslaklar((prev) => [...prev, ...liste.map(randevudanTaslak)]);
        })
        .catch((err) => {
          if (!iptal) {
            setFormError(`Randevunun diğer işlemleri okunamadı, yalnızca bu işlem düzenlenir. (${err.message || err})`);
          }
        })
        .finally(() => {
          if (!iptal) setKardesYukleniyor(false);
        });
    }
    return () => {
      iptal = true;
    };
  }, [open, editingAppt, defaultDate, defaultStart, defaultDoktorId, defaultHasta, defaultIslem, defaultDisNo, defaultDurum, doctors]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const trimmed = String(hasta || '').trim();
    if (!trimmed) {
      setPatientOdontogramMap({});
      setPatientRecords([]);
      setPatientRecordsLoading(false);
      return;
    }
    const exact = (patients || []).find(
      (p) => p.trim().toLocaleLowerCase('tr-TR') === trimmed.toLocaleLowerCase('tr-TR')
    );
    if (!exact) {
      setPatientOdontogramMap({});
      setPatientRecords([]);
      setPatientRecordsLoading(false);
      setKayitHastasi(trimmed);
      return;
    }
    setPatientRecordsLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await getPatientDetail(exact);
        if (!cancelled) {
          const recs = res?.records || [];
          setPatientRecords(recs);
          setPatientOdontogramMap(resolvePatientOdontogram(recs));
          setKayitHastasi(trimmed);
          if (!editingAppt && res?.profile?.doktorId && !defaultDoktorId) {
            setDoktorId(res.profile.doktorId);
          }
        }
      } catch {
        if (!cancelled) {
          setPatientRecords([]);
          setPatientOdontogramMap({});
          setKayitHastasi(trimmed);
        }
      } finally {
        if (!cancelled) setPatientRecordsLoading(false);
      }
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, hasta, patients, editingAppt, defaultDoktorId]);

  // MacroDental'in serbest metni ("dolgu", "2 üye iyileşme başlığı") uygulamadaki işleme çevrilip seçili gelir
  useEffect(() => {
    if (!open || !kayitHastasi || elleSecildi.current) return;
    if (!isHamMacrodentalRandevu(editingAppt, tarife) || kayitHastasi !== String(editingAppt.hasta || '').trim()) return;
    const oneri = macrodentalIslemOner(editingAppt.islem, {
      records: patientRecords,
      tarife,
      tarih: editingAppt.tarih,
    });
    setMacroOneri(oneri);
    if (!oneri.islem) return;
    setIslem(oneri.islem);
    setAdet(oneri.adet || parseNoteMetadata(editingAppt.not).adet || null);
    if (!editingAppt.disNo && oneri.disler.length) {
      setSelectedArch('');
      setSelectedTeeth(oneri.disler);
      setDisNo(oneri.disler.join(', '));
    }
  }, [open, editingAppt, kayitHastasi, patientRecords, tarife]);

  const isKanalUstu = useMemo(() => isKanalUstuDolguProcedure(islem), [islem]);
  const kanalUstuEval = useMemo(
    () => (isKanalUstu ? evaluateKanalUstuDolgu(disNo, patientRecords) : null),
    [isKanalUstu, disNo, patientRecords]
  );

  useEffect(() => {
    if (isKanalUstu && !patientRecordsLoading && kanalUstuEval?.eligibleCanalTeeth.some((n) => n >= 51)) {
      setShowPrimaryTeeth(true);
    }
  }, [isKanalUstu, patientRecordsLoading, kanalUstuEval]);

  const previewOdontogramMap = useMemo(() => {
    const cloned = {};
    Object.entries(patientOdontogramMap || {}).forEach(([k, v]) => {
      cloned[k] = { ...v, history: [...(v.history || [])] };
    });
    if (selectedTeeth.length > 0 && isImplantBridgeStage(islem)) {
      const isImplantProc = String(islem || '').trim().toLocaleLowerCase('tr-TR').startsWith('implant üstü');
      applyBridgeAndCantileverGroup(cloned, selectedTeeth, durum === 'Tamamlandı', isImplantProc);
    }
    return cloned;
  }, [patientOdontogramMap, selectedTeeth, islem, durum]);

  const implantBrandList = getImplantBrandList(tarife);

  if (!open) return null;

  const getImpactedTeeth = (disNoVal) =>
    parseExplicitTeeth(disNoVal).filter((t) => patientOdontogramMap?.[t]?.impacted);
  // Düz "Çekim" + gömülü diş → "Gömülü Diş Çekimi (Kemik Retansiyonlu)"
  const resolveGomulu = (islemVal, disNoVal) => {
    if (!isPlainCekimProcedure(islemVal)) return islemVal;
    const impacted = getImpactedTeeth(disNoVal);
    if (impacted.length === 0) return islemVal;
    setGomuluBilgi(`Diş ${impacted.join(', ')} gömülü: işlem "${GOMULU_CEKIM_ISLEM}" olarak değiştirildi.`);
    return GOMULU_CEKIM_ISLEM;
  };
  const applyGomuluForDisNo = (disNoVal) => {
    const next = resolveGomulu(islem, disNoVal);
    if (next !== islem) setIslem(next);
  };

  const handleStartChange = (newStart) => {
    setBaslangicSaati(newStart);
    setBitisSaati(addMinutesToTime(newStart, duration));
  };

  const handleDurationClick = (mins) => {
    setDuration(mins);
    setBitisSaati(addMinutesToTime(baslangicSaati, mins));
  };

  const handleToggleTooth = (num) => {
    elleSecildi.current = true;
    setFormError('');
    setSelectedArch('');
    const next = selectedTeeth.includes(num)
      ? selectedTeeth.filter((t) => t !== num)
      : [...selectedTeeth, num];
    setSelectedTeeth(next);
    setDisNo(next.join(', '));
    setAdet(null);
    if (!selectedTeeth.includes(num)) applyGomuluForDisNo(next.join(', '));
  };

  const handleSelectArch = (label) => {
    elleSecildi.current = true;
    setFormError('');
    setSelectedTeeth([]);
    setSelectedArch(label);
    setDisNo(label);
  };

  const handleClearTeeth = () => {
    elleSecildi.current = true;
    setFormError('');
    setSelectedTeeth([]);
    setSelectedArch('');
    setDisNo('');
  };

  // Aktif protez vakasından tek tıkla: sıradaki aşama (varsa) + o aşamaya uygun dişler
  const applyProtezQuick = ({ islem: quickIslem, teeth }) => {
    elleSecildi.current = true;
    if (quickIslem && quickIslem !== islem) handleIslemChange(quickIslem);
    const list = Array.isArray(teeth) ? teeth : [];
    setFormError('');
    setSelectedArch('');
    setSelectedTeeth(list);
    setDisNo(list.join(', '));
    setAdet(null);
  };

  const handleIslemChange = (rawVal) => {
    elleSecildi.current = true;
    setFormError('');
    const val = resolveGomulu(rawVal, disNo);
    setIslem(val);
    setAdet(null);
    if (!val) {
      setImplantBrand('');
      setTarihBelirsiz(false);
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
    if (!meta.isImplantPlacement) {
      setImplantBrand('');
      setTarihBelirsiz(false);
    }
  };

  const isImplantPlace = isImplantPlacementProcedure(islem);
  const adetSorulur = isImplantPlace || isIyilesmeBasligi(islem);
  // Yeni implant randevusunda sayı, hastanın cerrahi kartındaki plandan önerilir
  const planlananAdet = isImplantPlace && !taslaklar[aktif]?.id ? findCerrahiItem(cerrahiItems, hasta)?.implantSayisi || '' : '';
  const gorunenAdet = adet ?? (selectedTeeth.length || planlananAdet);
  // Randevu bu kayıtta "Tamamlandı"ya çekiliyorsa protez aşaması laba işlenir
  const completingNow = durum === 'Tamamlandı' && editingAppt?.durum !== 'Tamamlandı';
  // Dentin provası / teslim aşaması: "teslim edildi mi, laba mı gidiyor, teslim formu" soruları
  // kayıttan sonra "Geldi" penceresinde sorulur (App.handleSaveAppointment)
  const islemMeta = islem ? detectProcedureMeta(islem, tarife) : null;
  const cokIslem = taslaklar.length > 1;
  const asksDeliveryAfterSave =
    completingNow && !cokIslem && Boolean(islemMeta && (islemMeta.deliveryFollowUp || islemMeta.isDeliveryStage));
  const asksDikisAfterSave = completingNow && !cokIslem && dikisSorulur(islem);
  const askLab = completingNow && !cokIslem && !asksDeliveryAfterSave && hasLabAutomation(islem);

  const tumTaslaklar = () =>
    taslaklar.map((t, i) =>
      i === aktif
        ? { ...t, islem: islem.trim(), disNo: disNo.trim(), adet, implantBrand, tarihBelirsiz, primsiz, not }
        : t
    );
  const bosTaslak = (t) => !t.id && !t.islem;

  const taslagiAc = (liste, i) => {
    const t = liste[i];
    // Elle geçiş yapıldıktan sonra MacroDental önerisi alanların üzerine yazmaz
    elleSecildi.current = true;
    setTaslaklar(liste);
    setAktif(i);
    setIslem(t.islem);
    setDisNo(t.disNo);
    syncFromDisNo(t.disNo);
    setAdet(t.adet);
    setImplantBrand(t.implantBrand);
    setTarihBelirsiz(t.tarihBelirsiz);
    setPrimsiz(t.primsiz);
    setNot(t.not);
    setGomuluBilgi('');
    setFormError('');
  };

  const donemPrimsiz = hekimPrimsizDonemde(doctors, doktorId, tarih);

  // Açık işlemden çıkmadan / kaydetmeden önceki denetim
  const aktifHata = () => {
    const liste = tumTaslaklar();
    const t = liste[aktif];
    if (bosTaslak(t) && liste.length > 1) return '';
    if (!t.islem) return 'Yapılacak işlemi listeden seçin.';
    if (liste.some((d, i) => i !== aktif && ayniIslem(d.islem, t.islem) && !(d.id && t.id))) {
      return `“${t.islem}” bu randevuda zaten var. Aynı işlemin bütün dişlerini tek işlemde seçin.`;
    }
    if (isKanalUstu && durum !== 'Gelmedi' && durum !== 'İptal' && !patientRecordsLoading) {
      return (
        getKanalUstuDolguValidationError(kanalUstuEval, {
          allowMixedPrim: durum !== 'Tamamlandı' || primsiz || donemPrimsiz,
        }) || ''
      );
    }
    return '';
  };

  const islemeGec = (i) => {
    if (i === aktif) return;
    const hata = aktifHata();
    if (hata) {
      setFormError(hata);
      return;
    }
    const liste = tumTaslaklar();
    const hedef = liste[i];
    const dolu = liste.filter((t) => t === hedef || !bosTaslak(t));
    taslagiAc(dolu, dolu.indexOf(hedef));
  };

  const yeniIslemEkle = () => {
    const hata = aktifHata() || (islem ? '' : 'Önce bu işlemi listeden seçin.');
    if (hata) {
      setFormError(hata);
      return;
    }
    const liste = [...tumTaslaklar(), BOS_TASLAK];
    taslagiAc(liste, liste.length - 1);
  };

  const islemiCikar = (i) => {
    const liste = tumTaslaklar();
    const cikan = liste[i];
    const kalan = liste.filter((_, k) => k !== i);
    if (cikan.id) setSilinecekler((prev) => [...prev, cikan.id]);
    if (i === aktif) taslagiAc(kalan, Math.max(0, i - 1));
    else {
      setTaslaklar(kalan);
      if (i < aktif) setAktif(aktif - 1);
    }
  };

  // MacroDental metnindeki öteki işlemlerden uygulamada karşılığı olup randevuya henüz eklenmemiş olanlar
  const macroEklenebilir = (macroOneri?.digerleri || [])
    .map((d) => macrodentalIslemOner(d, { tarife }).islem)
    .filter((ad) => ad && !ayniIslem(ad, islem) && !taslaklar.some((t, i) => i !== aktif && ayniIslem(t.islem, ad)));

  const taslakNotu = (t, liste) => {
    let metin = t.not;
    if (editingAppt?.id && t.id === editingAppt.id) {
      // Metinde birden çok işlem yazıyorsa seçilmeyenler kaybolmasın diye özgün metin nota eklenir
      const macroMetni = `MacroDental: ${editingAppt.islem}`;
      const secilmeyen = (macroOneri?.digerleri || []).some((d) => {
        const ad = macrodentalIslemOner(d, { tarife }).islem;
        return !ad || !liste.some((x) => ayniIslem(x.islem, ad));
      });
      if (secilmeyen && t.islem !== editingAppt.islem && !metin.includes(macroMetni)) {
        metin = metin.includes(MACRODENTAL_ETIKET)
          ? metin.replace(MACRODENTAL_ETIKET, `${macroMetni} ${MACRODENTAL_ETIKET}`)
          : `${metin} ${macroMetni}`.trim();
      }
    } else if (String(editingAppt?.not || '').includes(MACRODENTAL_ETIKET) && !metin.includes(MACRODENTAL_ETIKET)) {
      // Etiketsiz satırı eşitleme "elle girilmiş" sayar ve o saate MacroDental randevusu eklemez
      metin = `${metin} ${MACRODENTAL_ETIKET}`.trim();
    }
    const implant = isImplantPlacementProcedure(t.islem);
    const disSayisi = seciliDisSayisi(t.disNo);
    const plan = implant && !t.id ? findCerrahiItem(cerrahiItems, hasta)?.implantSayisi || '' : '';
    const sayi = Number(t.adet ?? (disSayisi || plan)) || 0;
    return buildNoteWithTags({
      not: metin,
      isPrimsiz: t.primsiz,
      implantBrand: implant ? t.implantBrand : '',
      isTarihBelirsiz: implant ? t.tarihBelirsiz : false,
      // Sayı seçili dişlerle aynıysa etikete gerek yoktur
      adet: (implant || isIyilesmeBasligi(t.islem)) && sayi !== disSayisi ? sayi : 0,
    });
  };

  const handleSubmit = () => {
    setFormError('');
    const hata = aktifHata() || (askLab ? getRptStageError(islem, labAction) : '');
    if (hata) {
      setFormError(hata);
      return;
    }
    const liste = tumTaslaklar().filter((t) => !bosTaslak(t));
    const ana = liste.find((t) => t.id && t.id === editingAppt?.id) || liste[0];
    const satir = (t) => ({ id: t.id, islem: t.islem, disNo: t.disNo, not: taslakNotu(t, liste) });
    // Açılan randevunun kendi işlemi çıkarıldıysa satırı silinmez, kalan işlem o satıra yazılır:
    // satırın MacroDental bağı kopmaz, eşitleme çıkarılan işlemi yeniden eklemez
    const anaCikti = Boolean(editingAppt?.id) && silinecekler.includes(editingAppt.id);
    onSave({
      ...satir(ana),
      ...(anaCikti ? { id: editingAppt.id } : {}),
      tarih,
      baslangicSaati,
      bitisSaati,
      hasta: hasta.trim(),
      doktorId,
      durum,
      labAction: askLab ? labAction : '',
      ekIslemler: liste.filter((t) => t !== ana).map(satir),
      silinecekler: anaCikti
        ? [...silinecekler.filter((x) => x !== editingAppt.id), ...(ana.id ? [ana.id] : [])]
        : silinecekler,
    });
  };

  // Bulaşıcı hastalık uyarısı ayrı bantta gösterilir; kutuda yalnızca diğer sağlık bilgisi / işlem uyarıları kalır
  const digerSaglik = {
    ...patientSaglik,
    etiketler: (patientSaglik.etiketler || []).filter((t) => !isBulasiciEtiket(t)),
  };
  const digerUyarilar = getIslemUyarilari(
    patientSaglik.etiketler,
    islem,
    patientSaglik.kullandigiIlaclar,
    patientSaglik.alerjikIlaclar
  ).filter((u) => !u.mesaj.startsWith('BULAŞICI HASTALIK'));
  const digerSaglikVar =
    digerSaglik.etiketler.length > 0 ||
    digerSaglik.kullandigiIlaclar?.length > 0 ||
    digerSaglik.alerjikIlaclar?.length > 0 ||
    Boolean(digerSaglik.not) ||
    digerUyarilar.length > 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-2.5">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-[98vw] max-w-[2200px] h-[95vh] flex flex-col overflow-hidden">
        <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-200 bg-gradient-to-r from-teal-50/80 via-white to-white">
          <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
            {editingAppt?.id ? 'Randevu Düzenle' : 'Yeni Randevu Ekle'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            title="Kapat"
            className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto xl:overflow-hidden px-3 sm:px-5 py-3">
        {formError && (
          <div className="shrink-0 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm font-semibold text-rose-800">
            {formError}
          </div>
        )}
        {gomuluBilgi && islem === GOMULU_CEKIM_ISLEM && (
          <div className="shrink-0 rounded-xl bg-purple-50 border border-purple-200 px-3.5 py-2 text-sm font-semibold text-purple-800 flex items-center justify-between gap-2">
            <span>{gomuluBilgi}</span>
            <button
              type="button"
              onClick={() => setGomuluBilgi('')}
              className="p-1 rounded-lg text-purple-500 hover:bg-purple-100"
              title="Kapat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {macroOneri && taslaklar[aktif]?.id === editingAppt?.id && (
          <div
            className={`shrink-0 rounded-xl border px-3.5 py-2 text-sm font-semibold ${
              macroOneri.islem ? 'bg-sky-50 border-sky-200 text-sky-900' : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}
          >
            MacroDental: “{editingAppt?.islem || '—'}”.{' '}
            {macroOneri.islem
              ? `“${macroOneri.islem}” seçildi.`
              : `${macroOneri.neden} İşlemi listeden seçin.`}
            {macroOneri.varsayilanMalzeme && ` Malzeme “${macroOneri.varsayilanMalzeme}” varsayıldı, kontrol edin.`}
            {macroOneri.digerleri.length > 0 && ` Metinde ayrıca: ${macroOneri.digerleri.join(', ')}.`}
            {macroEklenebilir.map((ad) => (
              <button
                key={ad}
                type="button"
                onClick={() => setTaslaklar((prev) => [...prev, { ...BOS_TASLAK, islem: ad }])}
                className="ml-2 inline-flex items-center gap-1 rounded-lg border border-sky-300 bg-white px-2 py-0.5 text-xs font-bold text-sky-800 hover:bg-sky-100"
              >
                <Plus className="w-3.5 h-3.5" />
                {ad} ekle
              </button>
            ))}
          </div>
        )}

        {/* ÜST BİLGİ ŞERİDİ — Tarih, Saat, Süre, Hekim, Hasta, Durum (xl+: tek satır) */}
        <div className="shrink-0 rounded-xl border border-slate-200 bg-slate-50/70 px-3 sm:px-3.5 py-2.5 grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-12 gap-x-3 gap-y-2.5 items-end">
            <div className="xl:col-span-2">
              <label className="block text-sm font-semibold text-slate-600 mb-1">Tarih *</label>
              <input
                type="date"
                value={tarih}
                onChange={(e) => setTarih(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-500 outline-none"
              />
            </div>
            <div className="xl:col-span-1">
              <label className="block text-sm font-semibold text-slate-600 mb-1 truncate" title="Başlangıç Saati">
                Başlangıç *
              </label>
              <select
                value={baslangicSaati}
                onChange={(e) => handleStartChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-teal-500 outline-none"
              >
                {SCHEDULE_TIME_SLOTS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="xl:col-span-1">
              <label className="block text-sm font-semibold text-slate-600 mb-1">Bitiş</label>
              <input
                type="time"
                value={bitisSaati}
                onChange={(e) => setBitisSaati(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm font-semibold text-slate-800 focus:border-teal-500 outline-none"
              />
            </div>
            <div className="min-w-0 xl:col-span-2">
              <DoctorSelect
                id="apptDoctor"
                label="Hekim *"
                value={doktorId}
                onChange={setDoktorId}
                doctors={doctors}
                onlyActive={!(tarih && tarih < toIsoDateLocal(new Date()))}
              />
            </div>

            <div className="col-span-2 xl:col-span-2">
              <span className="block text-sm font-semibold text-slate-600 mb-1 truncate">
                Süre (Hızlı Seçim)
              </span>
              <div className="grid grid-cols-5 gap-1">
                {[15, 30, 45, 60, 90].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => handleDurationClick(mins)}
                    className={`py-2 rounded-lg border text-xs 2xl:text-sm font-semibold whitespace-nowrap transition ${
                      duration === mins
                        ? 'border-teal-600 bg-teal-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400'
                    }`}
                  >
                    {mins} dk
                  </button>
                ))}
              </div>
            </div>

            <div className="col-span-2 sm:col-span-1 xl:col-span-2">
              <label className="block text-sm font-semibold text-slate-600 mb-1">
                Hasta Adı / Protokol *
              </label>
              <AutocompleteInput
                value={hasta}
                onChange={(val) => {
                  setFormError('');
                  setHasta(val);
                }}
                options={patients}
                placeholder="Örn: Ahmet Yılmaz"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-500 outline-none"
              />
            </div>
            <div className="col-span-2 sm:col-span-1 xl:col-span-2">
              <label className="block text-sm font-semibold text-slate-600 mb-1">Durum</label>
              <select
                value={durum}
                onChange={(e) => {
                  setFormError('');
                  setDurum(e.target.value);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-500 outline-none"
              >
                <option value="Planlandı">Planlandı</option>
                <option value="Tamamlandı">Tamamlandı</option>
                <option value="Gelmedi">Gelmedi</option>
                <option value="İptal">İptal</option>
              </select>
            </div>
        </div>

        {/* SAĞLIK UYARILARI — bulaşıcı hastalık bandı + diğer sağlık / işlem uyarıları */}
        {patientSaglik.etiketler?.some(isBulasiciEtiket) && (
          <div className="shrink-0">
            <BulasiciUyariBanner etiketler={patientSaglik.etiketler} compact />
          </div>
        )}
        {digerSaglikVar && (
          <div className="shrink-0 max-h-40 overflow-y-auto rounded-xl">
            <SaglikKutusu saglik={digerSaglik} uyarilar={digerUyarilar} title="Hasta Sağlık Uyarısı" />
          </div>
        )}

        {/* RANDEVUDAKİ İŞLEMLER — birden çok işlem aynı saate birlikte kaydedilir */}
        <div className="shrink-0 flex flex-wrap items-center gap-2">
          {cokIslem && <span className="text-sm font-semibold text-slate-600">Bu randevudaki işlemler:</span>}
          {cokIslem &&
            tumTaslaklar().map((t, i) => (
              <span
                key={t.id || `yeni-${i}`}
                className={`inline-flex items-center max-w-full rounded-xl border text-sm font-semibold ${
                  i === aktif
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={i === aktif}
                  onClick={() => islemeGec(i)}
                  className="min-w-0 truncate py-1.5 pl-3 pr-1.5"
                >
                  {i + 1}. {t.islem || 'İşlem seçin'}
                  {t.disNo ? ` · ${t.disNo}` : ''}
                </button>
                {!(t.id && editingAppt?.durum === 'Tamamlandı') && (
                  <button
                    type="button"
                    title="İşlemi randevudan çıkar"
                    aria-label={`${t.islem || 'Boş işlem'}: randevudan çıkar`}
                    onClick={() => islemiCikar(i)}
                    className={`shrink-0 p-1 mr-1 rounded-lg ${i === aktif ? 'hover:bg-teal-700' : 'text-slate-400 hover:bg-rose-50 hover:text-rose-600'}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </span>
            ))}
          <button
            type="button"
            onClick={yeniIslemEkle}
            className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-teal-400 bg-teal-50/50 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-100 transition"
          >
            <Plus className="w-4 h-4" />
            Başka işlem ekle
          </button>
          {cokIslem && durum === 'Tamamlandı' && (
            <span className="text-sm font-semibold text-violet-900">Kaydedince işlemler sırayla sorulacak.</span>
          )}
        </div>

        {/* ÇALIŞMA ALANI — xl+: SOL tam boy detaylı işlem listesi (5/12) | SAĞ odontogram + diğer alanlar (7/12) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 xl:grid-rows-1 gap-4 2xl:gap-5 xl:flex-1 xl:min-h-0">
        <div className="xl:col-span-5 flex flex-col min-w-0 xl:min-h-0 xl:h-full">
          <UnifiedProcedurePicker
            variant="workspace"
            fillHeight
            value={islem}
            onChange={handleIslemChange}
            tarife={tarife}
            label="Yapılacak / Yapılan İşlem (Detaylı Liste) *"
          />
        </div>

        <div className="xl:col-span-7 flex flex-col gap-3 min-w-0 xl:min-h-0 xl:h-full xl:overflow-y-auto xl:pr-1">

          {adetSorulur && (
            <label className="self-start shrink-0 flex flex-wrap items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/60 px-3 py-2">
              <span className="text-sm font-bold text-indigo-950">{isImplantPlace ? 'Kaç implant?' : 'Kaç i.b.?'}</span>
              <input
                type="number"
                min={1}
                max={32}
                value={gorunenAdet}
                onChange={(e) => setAdet(e.target.value)}
                className="w-20 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-sm font-semibold tabular-nums focus:border-indigo-500 outline-none"
              />
              <span className="text-xs text-slate-600">
                {adet === null && !selectedTeeth.length && planlananAdet ? 'Cerrahi kartındaki plandan' : 'Diş seçmeden de girilebilir'}
              </span>
            </label>
          )}

          {isImplantPlace && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 space-y-2.5">
              <div>
                <label className="block text-sm font-bold text-indigo-950 mb-1.5">
                  İmplant Markası
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {implantBrandList.map((brand) => {
                    const active = implantBrand === brand;
                    return (
                      <button
                        key={brand}
                        type="button"
                        onClick={() => setImplantBrand(active ? '' : brand)}
                        className={`py-1.5 px-2.5 rounded-lg border text-sm font-semibold transition ${
                          active
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-indigo-200 bg-white text-slate-700 hover:border-indigo-400'
                        }`}
                      >
                        {brand}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={tarihBelirsiz}
                  onChange={(e) => setTarihBelirsiz(e.target.checked)}
                  className="w-4 h-4 rounded text-amber-600 border-slate-300"
                />
                <span className="text-sm font-medium text-slate-800">İşlem Tarihi Belirsiz</span>
              </label>
            </div>
          )}

          <label className="self-start shrink-0 inline-flex items-center gap-2.5 cursor-pointer select-none bg-slate-50 border border-slate-200 px-3.5 py-2 rounded-xl">
            <input
              type="checkbox"
              checked={primsiz}
              onChange={(e) => {
                setFormError('');
                setPrimsiz(e.target.checked);
              }}
              className="w-4 h-4 rounded text-teal-600 border-slate-300"
            />
            <span className="text-xs sm:text-sm font-medium text-slate-700">
              Primsiz İşlem (0 ₺ olarak kaydet)
            </span>
            {donemPrimsiz && <span className="text-xs font-semibold text-amber-700">Hekim primsiz dönemde</span>}
          </label>

          {askLab && <LabActionChoice islem={islem} value={labAction} onChange={setLabAction} compact />}
          {asksDeliveryAfterSave && (
            <div className="rounded-xl border border-violet-200 bg-violet-50/60 px-3 py-2 text-sm font-semibold text-violet-900">
              Kaydedince teslim / lab soruları (teslim edildi mi, laba gidiyor mu) ayrıca sorulacak.
            </div>
          )}

          {asksDikisAfterSave && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 px-3 py-2 text-sm font-semibold text-indigo-900">
              Kaydedince dikiş atılıp atılmadığı ayrıca sorulacak.
            </div>
          )}

          {isKanalUstu && (
            <KanalUstuDolguBanner
              hasPatient={Boolean(hasta.trim())}
              isLoading={patientRecordsLoading}
              evalResult={kanalUstuEval}
              isPrimsizOrAnamnez={primsiz || donemPrimsiz}
              isPlanMode={durum !== 'Tamamlandı'}
            />
          )}

          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3 space-y-2.5">
            {!patientRecordsLoading && (
              <ActiveProtezQuickBar records={patientRecords} onApply={applyProtezQuick} />
            )}
            <Odontogram
              mode="interactive"
              size="lg"
              showQuadrants
              odontogramMap={previewOdontogramMap}
              selectedTeeth={selectedTeeth}
              selectedArch={selectedArch}
              showPrimaryTeeth={showPrimaryTeeth}
              allowedTeeth={
                isKanalUstu && hasta.trim() && !patientRecordsLoading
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
                Seçilen Diş No / Bölge
              </label>
              <input
                type="text"
                value={disNo}
                onChange={(e) => {
                  setFormError('');
                  setDisNo(e.target.value);
                  syncFromDisNo(e.target.value);
                  setAdet(null);
                  applyGomuluForDisNo(e.target.value);
                }}
                placeholder="Örn: 16, 26 veya Sağ Üst (1. Bölge)"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-600 mb-1">Not</label>
            <input
              type="text"
              value={not}
              onChange={(e) => setNot(e.target.value)}
              placeholder="Klinik randevu notu..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:bg-white focus:border-teal-500 outline-none"
            />
          </div>
        </div>
        </div>
        </div>

        <div className="shrink-0 px-3 sm:px-6 py-3 border-t border-slate-200 bg-white flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 text-sm sm:text-base font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={kardesYukleniyor}
            className="px-6 py-2.5 text-sm sm:text-base font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition disabled:opacity-50"
          >
            {cokIslem ? `Kaydet (${taslaklar.length} işlem)` : 'Kaydet'}
          </button>
        </div>
      </div>
    </div>
  );
}
