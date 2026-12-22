import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  Eye,
  EyeOff,
  HeartPulse,
  History,
  ImagePlus,
  ListChecks,
  Pencil,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { FDI_PRIMARY_LOWER, FDI_PRIMARY_UPPER } from '../lib/constants';
import {
  analyzeXrayImage,
  bulkDeleteRecords,
  savePatientProfile,
} from '../lib/api';
import { odemeDurumuMetni, odemeGecikmeMetni } from './OdemeTakipKarti';
import { cerrahiAsama, disImplantOzetleri, findCerrahiItem } from '../lib/cerrahi';
import { exportWorkbookToExcel } from '../lib/excelExport';
import { findOrtoItem } from '../lib/orto';
import { evreMetni } from '../lib/ortoDonem';
import { useRole } from '../lib/role';
import {
  formatDisNoFdi,
  computePatientOdontogram,
  computePlannedOdontogram,
  formatDateTR,
  formatDateTimeTR,
  formatDoctorName,
  formatTL,
  isImplantPlacementProcedure,
  isKayitsizDisHasta,
  parseNoteMetadata,
  parseRecordTeeth,
  parseTimeRange,
  sortTeethFdi,
  timeToMinutes,
  toIsoDateLocal,
} from '../lib/utils';
import { protezAsamaSirasi } from '../lib/protezVakalari';
import { useDefter } from '../lib/gorunum';
import HastaBasligi from './defter/HastaBasligi';
import { DigerMenu } from './defter/parcalar';
import AnamnezKlinikSecimModal from './AnamnezKlinikSecimModal';
import AnamnezModal from './AnamnezModal';
import BulkEditRecordsModal from './BulkEditRecordsModal';
import DisSemasi from './DisSemasi';
import DoctorSelect, { DoctorBadge } from './DoctorSelect';
import ExcelSheetModal from './ExcelSheetModal';
import FilmUploadForm from './FilmUploadForm';
import HastaSaglikVeRecete from './HastaSaglikVeRecete';
import KayitsizHastaPanel from './KayitsizHastaPanel';
import Odontogram from './Odontogram';
import CerrahiPanel from './CerrahiPanel';
import { CerrahiTag } from './CerrahiShared';
import OrtoPanel from './OrtoPanel';
import { OrtoTag } from './OrtoShared';
import PatientPaymentsPanel from './PatientPaymentsPanel';
import { sonHaberYakinMi, teklifGunFarki, teklifGunRenk } from '../lib/teklifTakip';
import PatientProfileModal from './PatientProfileModal';
import ProtezVakalariPanel, { hareketliProtezCizimi, useProtezVakalari, vakaToothMarkers } from './ProtezVakalariPanel';
import QuickAddTab from './QuickAddTab';
import { BulasiciUyariBanner, SaglikModal, useHastaSaglik } from './SaglikUyari';
import { ConfirmModal, RecordItemCard } from './SharedUI';
import TreatmentPlanPanel from './TreatmentPlanPanel';

function getRecordStartMinutes(saatStr) {
  const { start } = parseTimeRange(saatStr);
  const mins = timeToMinutes(start);
  return Number.isNaN(mins) ? null : mins;
}

function isUnknownRecordDate(rec) {
  const meta = parseNoteMetadata(rec?.not);
  if (rec?.tarih === 'Belirsiz' || meta.isTarihBelirsiz) return true;
  return !/^\d{4}-\d{2}-\d{2}$/.test(String(rec?.tarih || '').trim());
}

function getClinicalStageRank(islemName) {
  const lower = String(islemName || '').trim().toLocaleLowerCase('tr-TR');
  if (!lower) return 999;
  // Aynı gün: önce eski kaplama / implant sökülür, sonra çekim, sonra yeni işlemler
  if (lower === 'kron / köprü sökümü' || lower === 'implant sökümü') return 2;
  if (lower.includes('çekim')) return 5;
  if (isImplantPlacementProcedure(islemName)) return 10;
  if (lower.includes('kanal başlangıcı')) return 12;
  if (lower.includes('kanal ara seansı')) return 22;
  if (lower.includes('pansuman')) return 32;
  if (lower.includes('kanal dolumu') || lower.includes('kanal tedavisi') || lower === 'kanal') return 42;
  if (lower === 'kanal üstü dolgu') return 46;
  // Protez aşaması: malzemenin aşama sırası (preparasyon / başlık 20 … teslim ~70)
  const asama = protezAsamaSirasi(islemName);
  if (asama >= 0) return 20 + asama * 8;
  if (lower.includes('iyileşme başlığı') || lower.includes('preparasyon')) return 20;
  if (lower.includes('1. ölçü')) return 30;
  if (lower.includes('2. ölçü') || lower.endsWith('— ölçü')) return 40;
  if (lower.includes('geçici protez')) return 45;
  if (lower.includes('metal prova') || lower.includes('zirkonya prova') || lower.includes('altyapı prova') || lower.includes('iskelet prova')) return 50;
  if (lower.includes('dişli prova')) return 55;
  if (lower.includes('dentin prova') && !lower.includes('teslim')) return 60;
  if (lower.includes('teslim')) return 70;
  if (lower.includes('protez uyumlama ve teslim') || lower.startsWith('implant üstü') || lower.includes('kron') || lower.includes('köprü')) return 70;
  if (lower.includes('vuruk')) return 80;
  return 50;
}

// Sıralı tedavi serisi: kanal (normal / RT ayrı), implant cerrahisi ve protez aşamaları
function getSeriAilesi(islemName) {
  const lower = String(islemName || '').trim().toLocaleLowerCase('tr-TR');
  if (isImplantPlacementProcedure(islemName)) return 'implant-cerrahi';
  // Kanal üstü dolgu: normal ya da RT kanalın son adımı (obturasyondan sonra)
  if (lower.includes('kanal üstü dolgu')) return 'kanal-ustu';
  if (/kanal başlangıcı|kanal ara seansı|kanal dolumu|pansuman/.test(lower)) {
    return lower.includes('(rt)') ? 'kanal-rt' : 'kanal';
  }
  // Protez: aynı malzemenin aşamaları ("Porselen Kron — Dentin Provası" → "protez:porselen kron")
  if (lower.includes(' — ')) return `protez:${lower.split(' — ')[0].trim()}`;
  return '';
}

/**
 * Sıralama girdileri. Tarihi girilmemiş kanal / protez adımı, aynı dişteki aynı serinin tarihli bir
 * adımına bağlanır (önce kendisinden önceki en geç adım, yoksa sonraki en erken adım): o adımın
 * tarih + saatini alır ve aşama sırasına göre hemen arkasına / önüne yerleşir. İmplant yerleştirme,
 * implant üstü aşamalarla aynı seridir. Bağlanacak adım yoksa tarihsizler bölümünde diş + seri
 * olarak bir arada, aşama sırasıyla durur.
 */
function buildPatientSortEntries(records = []) {
  const entries = records.map((rec) => {
    const meta = parseNoteMetadata(rec.not);
    const aile = meta.isAnamnez || meta.revisedTo ? '' : getSeriAilesi(rec.islem);
    const teeth = parseRecordTeeth(rec.disNo);
    return {
      rec,
      anamnez: meta.isAnamnez,
      unknown: isUnknownRecordDate(rec),
      tarih: String(rec.tarih || '').trim(),
      saat: rec.saat || '',
      rank: getClinicalStageRank(rec.islem),
      aile,
      teeth,
      // Kanal (normal / RT / kanal üstü dolgu) aynı dişte tek blok
      grup: aile && teeth.length ? `${aile.startsWith('kanal') ? 'kanal' : aile}:${String(Math.min(...teeth)).padStart(2, '0')}` : '',
    };
  });
  // Kanal üstü dolgu hem normal hem RT kanal serisine, implant cerrahisi implant üstü protezlere bağlanır
  const implantUstu = (aile) => aile.startsWith('protez:implant üstü');
  const ayniSeri = (x, e) =>
    x.aile === e.aile ||
    (e.aile === 'kanal-ustu' && x.aile.startsWith('kanal')) ||
    (x.aile === 'kanal-ustu' && e.aile.startsWith('kanal')) ||
    (e.aile === 'implant-cerrahi' && implantUstu(x.aile)) ||
    (x.aile === 'implant-cerrahi' && implantUstu(e.aile));
  const tarihliSeri = entries.filter((e) => !e.unknown && !e.anamnez && e.aile);
  entries.forEach((e) => {
    if (!e.unknown || e.anamnez || !e.aile || e.teeth.length === 0) return;
    const ilgili = tarihliSeri.filter((x) => ayniSeri(x, e) && x.teeth.some((t) => e.teeth.includes(t)));
    const onceki = ilgili.filter((x) => x.rank < e.rank).sort((a, b) => b.tarih.localeCompare(a.tarih))[0];
    const anchor =
      onceki || ilgili.filter((x) => x.rank > e.rank).sort((a, b) => a.tarih.localeCompare(b.tarih))[0];
    if (!anchor) return;
    e.unknown = false;
    e.tarih = anchor.tarih;
    e.saat = anchor.saat;
    e.grup = anchor.grup;
  });
  // Aynı tarih + saatteki seri, en erken aşamasının sırasında tek blok olarak durur
  const blokKey = (e) => `${e.unknown ? '?' : `${e.tarih}|${e.saat}`}|${e.grup}`;
  const blokRank = new Map();
  entries.forEach((e) => {
    if (!e.grup) return;
    const k = blokKey(e);
    blokRank.set(k, Math.min(blokRank.get(k) ?? Infinity, e.rank));
  });
  entries.forEach((e) => {
    e.blokRank = e.grup ? blokRank.get(blokKey(e)) : e.rank;
  });
  return entries;
}

function comparePatientEntries(a, b, order = 'desc') {
  // Anamnez (mevcut ağız durumu) klinik öncesidir: yeniden eskiye en altta, eskiden yeniye en üstte
  if (a.anamnez !== b.anamnez) return (a.anamnez ? 1 : -1) * (order === 'desc' ? 1 : -1);
  const aUnknown = a.unknown;
  const bUnknown = b.unknown;
  if (aUnknown !== bUnknown) {
    return order === 'desc' ? (aUnknown ? 1 : -1) : aUnknown ? -1 : 1;
  }
  const dir = order === 'desc' ? -1 : 1;
  if (!aUnknown && !bUnknown) {
    if (a.tarih !== b.tarih) return dir * a.tarih.localeCompare(b.tarih);
    const ta = getRecordStartMinutes(a.saat);
    const tb = getRecordStartMinutes(b.saat);
    if (ta !== tb) {
      if (ta === null) return 1;
      if (tb === null) return -1;
      return dir * (ta - tb);
    }
  }
  // Aynı seri + diş bir arada (tarihsizler bölümünde ve aynı tarih/saatte), içinde aşama sırasıyla
  if (a.blokRank !== b.blokRank) return dir * (a.blokRank - b.blokRank);
  if (a.grup !== b.grup) return a.grup.localeCompare(b.grup);
  if (a.rank !== b.rank) return dir * (a.rank - b.rank);
  const ca = String(a.rec?.olusturmaZamani || '');
  const cb = String(b.rec?.olusturmaZamani || '');
  if (ca !== cb) {
    if (!ca) return 1;
    if (!cb) return -1;
    return dir * ca.localeCompare(cb);
  }
  return 0;
}

/** Yeni görünümde hasta kartı sekmelidir; eski görünümde bölüm olduğu gibi alt alta durur. */
function Sekme({ defter, acik, children }) {
  if (!defter) return children;
  return (
    <div role="tabpanel" hidden={!acik} className="space-y-6">
      {children}
    </div>
  );
}

export default function PatientsTab({
  patientsOverview,
  patientsLoaded,
  currentPatientDetail,
  filmUrlCache,
  tarife = [],
  doctors = [],
  patients = [],
  onOpenPatientDetail,
  onClosePatientDetail,
  onRefreshOverview,
  onTeklifHaberVer,
  onTeklifKarar,
  onEditRecord,
  onDeleteRecord,
  onOpenLightbox,
  onEnsureFilmUrl,
  onEditFilm,
  onDeleteFilm,
  onOpenToothModal,
  planCompleteRequest = null,
  onPlanCompleteRequestHandled,
  onPatientFilmUploaded,
  onPatientRecordAdded,
  onPatientPaymentsChanged,
  onDeletePatient,
  ortoData = null,
  onOrtoKart,
  onOrtoRemove,
  onOrtoRandevu,
  onOrtoSeans,
  onOrtoDegisti,
  cerrahiData = null,
  onCerrahiAction,
  // Kronolojik geçmişteki gelecek randevular: randevu listesindeki aksiyonların aynısı
  onOpenApptModal,
  onAppointmentArrived,
  onMarkNoShow,
  onDeleteAppt,
  showLoading,
  hideLoading,
  showToast,
}) {
  const { isDoctor, canWrite } = useRole();
  const defter = useDefter();
  const [sekme, setSekme] = useState('ozet');
  const [odemeIstegi, setOdemeIstegi] = useState(0);
  const acikHasta = currentPatientDetail?.hastaAdi || '';
  useEffect(() => setSekme('ozet'), [acikHasta]);
  const [searchQuery, setSearchQuery] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('ALL');
  const [onlyDebtors, setOnlyDebtors] = useState(false);
  const [onlyOdemeyen, setOnlyOdemeyen] = useState(false);
  const [onlyOrto, setOnlyOrto] = useState(false);
  const [onlyCerrahi, setOnlyCerrahi] = useState(false);
  const [onlyKararBekliyor, setOnlyKararBekliyor] = useState(false);
  // Toplu teklif takibi seçimi: elle değiştirilenler (ad → seçili mi); diğerleri varsayılana göre
  const [teklifSecimOverride, setTeklifSecimOverride] = useState(() => new Map());
  const [showExcelModal, setShowExcelModal] = useState(false);
  const [sortMode, setSortMode] = useState('date_desc');
  const [detailSortOrder, setDetailSortOrder] = useState('desc');
  const [toothFilter, setToothFilter] = useState(null);
  const [showFilmModal, setShowFilmModal] = useState(false);
  const [showRecordModal, setShowRecordModal] = useState(false);
  // Vaka kartındaki "İşlem Ekle"den açılınca vakanın dişleri seçili gelir
  const [addModalPrefill, setAddModalPrefill] = useState(null);
  // Diş şemasında aktif tedavi planlarını (kesikli "plan" katmanı + P rozeti) göster / gizle
  const [showPlansOnChart, setShowPlansOnChart] = useState(true);
  // "Yapıldı İşle": plan kaleminin bilgileriyle normal Yeni İşlem Ekle penceresini aç
  const openRecordModalForPlan = (planItem, disNoOverride) => {
    if (!planItem) return;
    setAddModalPrefill({
      islem: planItem.islem,
      disNo: disNoOverride ? String(disNoOverride) : planItem.disNo || '',
      birimUcret: planItem.birimUcret,
      doktorId: planItem.doktorId || '',
      not: planItem.not || '',
      planItemId: planItem.id,
    });
    setShowRecordModal(true);
  };
  // Diş detay penceresinden (App) gelen "Yapıldı İşle" isteği
  useEffect(() => {
    if (!planCompleteRequest) return;
    openRecordModalForPlan(planCompleteRequest.plan, planCompleteRequest.disNo);
    onPlanCompleteRequestHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planCompleteRequest]);
  const [showAnamnezModal, setShowAnamnezModal] = useState(false);
  const [klinikSecKaydi, setKlinikSecKaydi] = useState(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [editingProfile, setEditingProfile] = useState(null);
  const [showDoctorHistory, setShowDoctorHistory] = useState(false);
  // İşlem geçmişinde toplu hızlı düzenleme (seçim modu + seçili kayıt id'leri)
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkSelected, setBulkSelected] = useState(() => new Set());
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkDeleteRecs, setBulkDeleteRecs] = useState(null);
  const detailHastaAdi = currentPatientDetail?.hastaAdi || '';
  useEffect(() => {
    setBulkMode(false);
    setBulkSelected(new Set());
    setShowBulkModal(false);
    setBulkDeleteRecs(null);
    setKlinikSecKaydi(null);
  }, [detailHastaAdi]);

  const handleBulkDelete = async () => {
    const recs = bulkDeleteRecs || [];
    setBulkDeleteRecs(null);
    if (recs.length === 0) return;
    showLoading(`${recs.length} kayıt siliniyor...`);
    try {
      const res = await bulkDeleteRecords(recs);
      showToast(
        res.errors?.length ? `${res.message} ${res.errors.slice(0, 2).join(' · ')}` : res.message,
        res.errors?.length ? 'error' : 'success'
      );
      setBulkSelected(new Set());
      await onPatientRecordAdded?.();
    } catch (err) {
      showToast(err.message || 'Kayıtlar silinemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const [anamnezInitialFindings, setAnamnezInitialFindings] = useState(null);
  const [anamnezXrayUrl, setAnamnezXrayUrl] = useState('');
  const [anamnezXrayFilmId, setAnamnezXrayFilmId] = useState(null);
  const [anamnezAiResult, setAnamnezAiResult] = useState(null);

  // Hasta sağlık bilgisi (bulaşıcı hastalık uyarısı için) ve hızlı "Hastalık / Sağlık" düzenleme
  const [saglikRefreshKey, setSaglikRefreshKey] = useState(0);
  const [showSaglikModal, setShowSaglikModal] = useState(false);
  const patientSaglik = useHastaSaglik(currentPatientDetail?.hastaAdi, {
    enabled: Boolean(currentPatientDetail),
    refreshKey: saglikRefreshKey,
  });

  // Ortak hesaba bağlanabilecek kayıtlı hasta adları
  const patientNameOptions = useMemo(
    () =>
      (patientsOverview || [])
        .filter((p) => p.id)
        .map((p) => p.hastaAdi)
        .sort((a, b) => a.localeCompare(b, 'tr-TR')),
    [patientsOverview]
  );

  const ortoByName = useMemo(
    () => new Map((ortoData?.items || []).map((i) => [i.hasta.trim().toLocaleLowerCase('tr-TR'), i])),
    [ortoData]
  );
  const cerrahiByName = useMemo(
    () => new Map((cerrahiData?.items || []).map((i) => [i.hasta.trim().toLocaleLowerCase('tr-TR'), i])),
    [cerrahiData]
  );

  const sortedPatients = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    const list = (patientsOverview || []).filter((p) => {
      if (doctorFilter !== 'ALL') {
        if (doctorFilter === 'UNASSIGNED') {
          if (p.doktorId) return false;
        } else if (p.doktorId !== doctorFilter) {
          return false;
        }
      }
      if (onlyDebtors && (Number(p.bakiye) || 0) <= 0) return false;
      if (onlyOdemeyen && !p.odemeTakip?.gecikti) return false;
      if (onlyOrto && !ortoByName.has(p.hastaAdi.trim().toLocaleLowerCase('tr-TR'))) return false;
      if (onlyCerrahi && !cerrahiByName.has(p.hastaAdi.trim().toLocaleLowerCase('tr-TR'))) return false;
      if (onlyKararBekliyor && p.teklifTakip?.durum !== 'bekliyor') return false;
      if (!q) return true;
      return (
        p.hastaAdi.toLocaleLowerCase('tr-TR').includes(q) ||
        String(p.telefon || '').toLocaleLowerCase('tr-TR').includes(q) ||
        String(p.telefon2 || '').toLocaleLowerCase('tr-TR').includes(q) ||
        String(p.protokolNo || '').toLocaleLowerCase('tr-TR').includes(q) ||
        String(p.tcNo || '').toLocaleLowerCase('tr-TR').includes(q)
      );
    });

    const compareByDate = (a, b, mode = 'date_desc') => {
      const rawDateA = a.lastDate || a.sonTarih || '';
      const rawDateB = b.lastDate || b.sonTarih || '';
      const da = /^\d{4}-\d{2}-\d{2}$/.test(rawDateA) ? rawDateA : '';
      const db = /^\d{4}-\d{2}-\d{2}$/.test(rawDateB) ? rawDateB : '';
      if (da !== db) {
        if (!da) return 1;
        if (!db) return -1;
        return mode === 'date_desc' ? db.localeCompare(da) : da.localeCompare(db);
      }
      const ta = getRecordStartMinutes(a.lastSaat);
      const tb = getRecordStartMinutes(b.lastSaat);
      if (ta !== tb) {
        if (ta === null) return 1;
        if (tb === null) return -1;
        return mode === 'date_desc' ? tb - ta : ta - tb;
      }
      const ca = String(a.lastCreatedAt || '');
      const cb = String(b.lastCreatedAt || '');
      if (ca !== cb) {
        if (!ca) return 1;
        if (!cb) return -1;
        return mode === 'date_desc' ? cb.localeCompare(ca) : ca.localeCompare(cb);
      }
      return a.hastaAdi.localeCompare(b.hastaAdi, 'tr-TR');
    };

    return [...list].sort((a, b) => {
      if (sortMode === 'alpha_asc') return a.hastaAdi.localeCompare(b.hastaAdi, 'tr-TR');
      if (sortMode === 'alpha_desc') return b.hastaAdi.localeCompare(a.hastaAdi, 'tr-TR');
      if (sortMode === 'debt_desc') {
        const diff = (Number(b.bakiye) || 0) - (Number(a.bakiye) || 0);
        if (diff !== 0) return diff;
        return compareByDate(a, b, 'date_desc');
      }
      return compareByDate(a, b, sortMode);
    });
  }, [patientsOverview, searchQuery, doctorFilter, onlyDebtors, onlyOdemeyen, onlyOrto, ortoByName, onlyCerrahi, cerrahiByName, onlyKararBekliyor, sortMode]);

  // Toplu teklif takibi: son 3 gün içinde haber verilenler varsayılan işaretsiz gelir (elle işaretlenebilir).
  const todayIsoList = toIsoDateLocal(new Date());
  const teklifSecili = (p) =>
    teklifSecimOverride.has(p.hastaAdi)
      ? teklifSecimOverride.get(p.hastaAdi)
      : !sonHaberYakinMi(p.teklifTakip, todayIsoList, 3);
  const teklifSecililer = onlyKararBekliyor ? sortedPatients.filter(teklifSecili) : [];

  // Protez vakaları (hasta sayfası "Protezler" bölümü + diş şeması şeritleri)
  const protezVaka = useProtezVakalari(
    currentPatientDetail?.hastaAdi || '',
    currentPatientDetail?.records || null
  );

  const handleSaveProfile = async (payload) => {
    setShowProfileModal(false);
    showLoading('Hasta kartı kaydediliyor...');
    try {
      const res = await savePatientProfile(payload);
      showToast(res.message || 'Hasta kartı kaydedildi.', 'success');
      await onRefreshOverview?.();
      if (currentPatientDetail) {
        await onOpenPatientDetail(res.profile?.hastaAdi || payload.hastaAdi);
      }
    } catch (err) {
      showToast(err.message || 'Hasta kaydedilemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleQuickChangeDoctor = async (detail, newDoktorId) => {
    const profile = detail.profile || {};
    showLoading('Sorumlu hekim güncelleniyor...');
    try {
      await savePatientProfile({
        id: profile.id || '',
        hastaAdi: detail.hastaAdi,
        protokolNo: profile.protokolNo || '',
        telefon: profile.telefon || '',
        tcNo: profile.tcNo || '',
        dogumTarihi: profile.dogumTarihi || '',
        doktorId: newDoktorId,
        doktorDegisiklikNotu: 'Hasta kartından hızlı değişiklik',
        not: profile.not || '',
      });
      showToast('Sorumlu doktor güncellendi.', 'success');
      await onRefreshOverview?.();
      await onOpenPatientDetail(detail.hastaAdi);
    } catch (err) {
      showToast(err.message || 'Doktor güncellenemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleAnalyzeFilmForAnamnez = async (film) => {
    if (!film) return;
    showLoading('Röntgen yapay zekâ tarafından inceleniyor...');
    try {
      const url = (await onEnsureFilmUrl?.(film)) || filmUrlCache[film.storagePath] || '';
      const res = await analyzeXrayImage({
        storagePath: film.storagePath,
        imageUrl: url,
        filmType: film.filmTuru,
      });
      hideLoading();
      setAnamnezInitialFindings(res?.findings || null);
      setAnamnezXrayUrl(url);
      setAnamnezXrayFilmId(film.id);
      setAnamnezAiResult({
        summary: res?.summary || '',
        warnings: res?.warnings || [],
        usedModel: res?.usedModel || '',
      });
      setShowAnamnezModal(true);
    } catch (err) {
      hideLoading();
      showToast(err.message || 'Röntgen analizi başarısız oldu.', 'error');
    }
  };

  // Detail View
  if (currentPatientDetail) {
    const d = currentPatientDetail;
    const vakaMarkers = vakaToothMarkers(protezVaka.data);
    const profile = d.profile || {};
    const odoMap = computePatientOdontogram(d.records);
    const plannedOdoMap = computePlannedOdontogram(d.treatmentPlans || [], odoMap);
    const hasActivePlans = Object.keys(plannedOdoMap).length > 0;
    const hareketliCizim = hareketliProtezCizimi(protezVaka.data, odoMap);
    let hasPrimary = Object.keys(plannedOdoMap).some(
      (n) => FDI_PRIMARY_UPPER.includes(Number(n)) || FDI_PRIMARY_LOWER.includes(Number(n))
    );
    const archSet = new Set();
    const filmToothCounts = {};

    d.records.forEach((r) => {
      parseRecordTeeth(r.disNo).forEach((n) => {
        if (FDI_PRIMARY_UPPER.includes(n) || FDI_PRIMARY_LOWER.includes(n)) hasPrimary = true;
      });
      if (r.disNo && r.disNo.includes('Çene')) archSet.add(r.disNo);
    });

    (d.films || []).forEach((f) => {
      String(f.disNo || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((tok) => {
          const num = parseInt(tok, 10);
          if (!Number.isNaN(num) && String(num) === tok) {
            filmToothCounts[num] = (filmToothCounts[num] || 0) + 1;
            if (FDI_PRIMARY_UPPER.includes(num) || FDI_PRIMARY_LOWER.includes(num)) hasPrimary = true;
          }
        });
    });

    const baseRecs =
      toothFilter !== null
        ? d.records.filter((r) => parseRecordTeeth(r.disNo).includes(toothFilter))
        : d.records;
    // Bağlama tüm kayıtlarla yapılır (diş filtresinden bağımsız), sonra filtre uygulanır
    const sortEntryById = new Map(buildPatientSortEntries(d.records).map((e) => [e.rec.id, e]));
    const filteredRecs = [...baseRecs].sort((a, b) =>
      comparePatientEntries(sortEntryById.get(a.id), sortEntryById.get(b.id), detailSortOrder)
    );
    // Gelecek (bugün ve sonrası, planlı) randevular — kronolojik geçmişte ayrıca gösterilir
    const todayIso = toIsoDateLocal(new Date());
    const upcomingAppts = (d.appointments || [])
      .filter((a) => a.durum === 'Planlandı' && String(a.tarih || '') >= todayIso)
      .filter((a) => toothFilter === null || parseRecordTeeth(a.disNo).includes(toothFilter))
      .sort(
        (a, b) =>
          String(a.tarih).localeCompare(String(b.tarih)) ||
          String(a.baslangicSaati || '').localeCompare(String(b.baslangicSaati || '')) ||
          String(a.id).localeCompare(String(b.id))
      );
    // Yeniden eskiye: en uzak gelecek en üstte; eskiden yeniye: geçmişin altında bugünden geleceğe
    const upcomingOrdered = detailSortOrder === 'desc' ? [...upcomingAppts].reverse() : upcomingAppts;
    const upcomingRows = upcomingOrdered.map((a) => (
      <UpcomingAppointmentRow
        key={`appt-${a.id}`}
        appt={a}
        doctors={doctors}
        todayIso={todayIso}
        canAct={canWrite ? canWrite(a.doktorId) || !isDoctor : !isDoctor}
        onArrived={onAppointmentArrived}
        onNoShow={onMarkNoShow}
        onEdit={onOpenApptModal ? (appt) => onOpenApptModal({ editingAppt: appt }) : undefined}
        onDelete={onDeleteAppt}
      />
    ));
    // Toplu düzenleme: yalnız ekranda görünen (filtreye uyan) seçili kayıtlar düzenlenir
    const bulkSelectedRecs = filteredRecs.filter((r) => bulkSelected.has(r.id));
    const allVisibleSelected = filteredRecs.length > 0 && bulkSelectedRecs.length === filteredRecs.length;
    const toggleBulkRecord = (id) =>
      setBulkSelected((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });

    const getDocNameById = (id) => {
      if (!id) return 'Atanmamış';
      const found = doctors.find((doc) => doc.id === id);
      return found ? formatDoctorName(found) : 'Bilinmeyen Hekim';
    };

    const ortoItem = findOrtoItem(ortoData?.items, d.hastaAdi);
    const cerrahiItem = findCerrahiItem(cerrahiData?.items, d.hastaAdi);

    // Yalnızca gerçek değişiklikler: önceden bir doktor varken başka doktora geçiş / kaldırma.
    // Doktorsuz kaydedilen hastaya sonradan doktor atanması değişiklik sayılmaz.
    const doctorChanges = (Array.isArray(profile.doktorGecmisi) ? profile.doktorGecmisi : []).filter(
      (h) => h && h.fromDoktorId && h.fromDoktorId !== (h.doktorId || '')
    );

    const hastayiKapat = () => {
      setToothFilter(null);
      setShowFilmModal(false);
      setShowRecordModal(false);
      onClosePatientDetail();
    };
    const profilDuzenle = () => {
      setEditingProfile({ ...profile, hastaAdi: d.hastaAdi });
      setShowProfileModal(true);
    };
    const anamnezAc = () => {
      setAnamnezInitialFindings(null);
      setAnamnezXrayUrl('');
      setAnamnezXrayFilmId(null);
      setAnamnezAiResult(null);
      setShowAnamnezModal(true);
    };
    const kartAcilabilir = !isDoctor && profile.id && !isKayitsizDisHasta(d.hastaAdi);
    const ortoAcilabilir = kartAcilabilir && ortoData && !ortoItem;
    const cerrahiAcilabilir = kartAcilabilir && cerrahiData?.tabloHazir && !cerrahiItem;
    const hekimGecmisListesi = showDoctorHistory && doctorChanges.length > 0 && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1.5 text-sm">
          {doctorChanges.map((h, idx) => (
            <div key={idx} className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
              <span>
                {h.fromDoktorId ? `${getDocNameById(h.fromDoktorId)} → ` : ''}
                <strong className="text-slate-900">{getDocNameById(h.doktorId)}</strong>
                {h.not ? ` (${h.not})` : ''}
              </span>
              <span className="text-xs text-slate-400">
                {h.tarih ? new Date(h.tarih).toLocaleString('tr-TR') : ''}
              </span>
            </div>
          ))}
        </div>
    );

    return (
      <section className="space-y-4">
        {/* Üst Hasta Kartı */}
        {defter ? (
          <HastaBasligi
            detay={d}
            saglik={patientSaglik}
            siradaki={(d.appointments || [])
              .filter((a) => a.durum === 'Planlandı' && String(a.tarih || '') >= todayIso)
              .sort((a, b) => `${a.tarih}${a.baslangicSaati}`.localeCompare(`${b.tarih}${b.baslangicSaati}`))}
            ortoItem={ortoItem}
            cerrahiItem={cerrahiItem}
            doctors={doctors}
            sekme={sekme}
            onSekme={setSekme}
            onOdemeAl={() => {
              setSekme('odeme');
              setOdemeIstegi((n) => n + 1);
            }}
            sekmeler={[
              ['ozet', 'Özet'],
              ['plan', 'Tedavi planı'],
              ['odeme', 'Ödeme'],
              ['protez', 'Protez'],
              ortoItem && ['orto', 'Ortodonti'],
              cerrahiItem && ['cerrahi', 'Cerrahi'],
              ['film', d.films.length ? `Film (${d.films.length})` : 'Film'],
              ['saglik', 'Sağlık ve reçete'],
            ].filter(Boolean)}
            onKapat={hastayiKapat}
            onHekimDegistir={(id) => handleQuickChangeDoctor(d, id)}
            hekimGecmisi={
              doctorChanges.length > 0 && (
                <button
                  type="button"
                  className="underline underline-offset-3"
                  aria-expanded={showDoctorHistory}
                  onClick={() => setShowDoctorHistory((v) => !v)}
                >
                  {showDoctorHistory ? 'geçmişi gizle' : `${doctorChanges.length} hekim değişikliği`}
                </button>
              )
            }
            onIslemEkle={() => setShowRecordModal(true)}
            onRandevu={
              onOpenApptModal
                ? () =>
                    onOpenApptModal({
                      editingAppt: null,
                      defaultDate: todayIso,
                      defaultStart: '09:00',
                      defaultHasta: d.hastaAdi,
                      defaultDoktorId: profile.doktorId || '',
                    })
                : undefined
            }
            menu={[
              ['Film ekle', () => setShowFilmModal(true)],
              ['Anamnez', anamnezAc],
              ['Sağlık bilgilerini düzenle', () => setShowSaglikModal(true)],
              ['Kartı düzenle', profilDuzenle],
              ortoAcilabilir && ['Ortodonti kartı aç', () => onOrtoKart?.(d.hastaAdi)],
              cerrahiAcilabilir && ['Cerrahi kartı aç', () => onCerrahiAction?.('kart', null, { hasta: d.hastaAdi })],
              ['Hastayı sil', () => onDeletePatient?.(d.hastaAdi), true],
            ]}
          />
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={hastayiKapat}
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition mt-0.5"
                  title="Listeye Dön"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-900">{d.hastaAdi}</h2>
                    {profile.protokolNo && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-sm font-semibold">
                        Protokol: {profile.protokolNo}
                      </span>
                    )}
                    <DoctorBadge doktorId={profile.doktorId} doctors={doctors} size="md" />
                    <OrtoTag item={ortoItem} />
                    <CerrahiTag item={cerrahiItem} />
                    {profile.teklifTakip?.durum === 'red' && (
                      <span className="px-2 py-0.5 rounded-md bg-rose-100 border border-rose-300 text-rose-700 text-sm font-bold">
                        Teklifi Reddetti
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                    {profile.telefon && (
                      <span className="inline-flex items-center gap-1.5 text-slate-700 font-semibold">
                        <Phone className="w-4 h-4 text-teal-600" />
                        {profile.telefon}
                      </span>
                    )}
                    {profile.telefon2 && (
                      <span
                        className="inline-flex items-center gap-1.5 text-slate-700 font-semibold"
                        title={profile.hatirlatmaIletisim ? 'Randevu hatırlatmaları bu numaraya gidiyor' : ''}
                      >
                        <Phone className="w-4 h-4 text-sky-600" />
                        {profile.telefon2}
                        <span className="font-normal text-slate-500">
                          ({profile.iletisimKisi || 'İletişim kişisi'}
                          {profile.hatirlatmaIletisim ? ' · hatırlatma buna' : ''})
                        </span>
                      </span>
                    )}
                    {profile.tcNo && <span>TC: {profile.tcNo}</span>}
                    {profile.dogumTarihi && <span>Doğum: {formatDateTR(profile.dogumTarihi)}</span>}
                    <span>{d.records.length} işlem</span>
                    <span>{d.films.length} film</span>
                  </div>
                  {profile.not && <p className="text-sm text-slate-600 italic">{profile.not}</p>}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={profilDuzenle}
                  className="px-3.5 py-2 text-sm font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition inline-flex items-center gap-1.5"
                >
                  <Pencil className="w-4 h-4" />
                  Kartı Düzenle
                </button>
                <button
                  type="button"
                  onClick={() => setShowFilmModal(true)}
                  className="px-3.5 py-2 text-sm font-semibold bg-sky-600 hover:bg-sky-700 text-white rounded-xl transition inline-flex items-center gap-1.5"
                >
                  <ImagePlus className="w-4 h-4" />
                  Film Ekle
                </button>
                <button
                  type="button"
                  onClick={() => setShowRecordModal(true)}
                  className="px-3.5 py-2 text-sm font-semibold bg-teal-600 hover:bg-teal-700 text-white rounded-xl transition"
                >
                  + İşlem Ekle
                </button>
                <button
                  type="button"
                  onClick={anamnezAc}
                  className="px-3.5 py-2 text-sm font-semibold bg-amber-600 hover:bg-amber-700 text-white rounded-xl transition inline-flex items-center gap-1.5"
                >
                  <ClipboardList className="w-4 h-4" />
                  Anamnez
                </button>
                <button
                  type="button"
                  onClick={() => setShowSaglikModal(true)}
                  className="px-3.5 py-2 text-sm font-semibold bg-rose-600 hover:bg-rose-700 text-white rounded-xl transition inline-flex items-center gap-1.5"
                >
                  <HeartPulse className="w-4 h-4" />
                  Hastalık / Sağlık
                </button>
                {ortoAcilabilir && (
                  <button
                    type="button"
                    onClick={() => onOrtoKart?.(d.hastaAdi)}
                    className="px-3.5 py-2 text-sm font-semibold bg-violet-600 hover:bg-violet-700 text-white rounded-xl transition"
                  >
                    Orto Kartı Aç
                  </button>
                )}
                {cerrahiAcilabilir && (
                  <button
                    type="button"
                    onClick={() => onCerrahiAction?.('kart', null, { hasta: d.hastaAdi })}
                    className="px-3.5 py-2 text-sm font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition"
                  >
                    Cerrahi Kartı Aç
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDeletePatient?.(d.hastaAdi)}
                  className="px-3.5 py-2 text-sm font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl transition inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  Sil
                </button>
              </div>
            </div>

            {/* Sorumlu Doktor Hızlı Değiştirme & Geçmiş */}
            <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-600">Sorumlu Doktor:</span>
                <select
                  value={profile.doktorId || ''}
                  onChange={(e) => handleQuickChangeDoctor(d, e.target.value)}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-800 outline-none focus:border-teal-500"
                >
                  <option value="">Doktor Atanmadı</option>
                  {doctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {formatDoctorName(doc)}
                    </option>
                  ))}
                </select>
              </div>

              {doctorChanges.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowDoctorHistory((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-teal-700"
                >
                  <History className="w-4 h-4" />
                  Doktor Değişiklik Geçmişi ({doctorChanges.length})
                </button>
              )}
            </div>

            {hekimGecmisListesi}
          </div>
        )}
        {defter && hekimGecmisListesi}

        <BulasiciUyariBanner etiketler={patientSaglik.etiketler} />

        <SaglikModal
          open={showSaglikModal}
          hasta={d.hastaAdi}
          initial={patientSaglik}
          onClose={() => setShowSaglikModal(false)}
          onSaved={() => {
            setShowSaglikModal(false);
            setSaglikRefreshKey((k) => k + 1);
          }}
          showToast={showToast}
        />

        {isKayitsizDisHasta(d.hastaAdi) && (
          <KayitsizHastaPanel
            records={d.records || []}
            payments={d.payments || []}
            patientNames={patients}
            onTransferred={async (name) => {
              await onRefreshOverview?.();
              await onOpenPatientDetail(d.hastaAdi);
              showToast(`Aktarım tamamlandı. "${name}" kartını Hastalar listesinden açabilirsiniz.`, 'success');
            }}
            showLoading={showLoading}
            hideLoading={hideLoading}
            showToast={showToast}
          />
        )}

        <Sekme defter={defter} acik={sekme === 'orto'}>
          {ortoItem && (
            <OrtoPanel
              item={ortoItem}
              klinikAdi={ortoData?.klinikAdi}
              onEdit={(item) => onOrtoKart?.(item.hasta, item)}
              onRemove={onOrtoRemove}
              onRandevu={onOrtoRandevu}
              onSeans={onOrtoSeans}
              donemHazir={ortoData?.donemHazir}
              onChanged={onOrtoDegisti}
              showToast={showToast}
            />
          )}
        </Sekme>

        <Sekme defter={defter} acik={sekme === 'cerrahi'}>
          {cerrahiItem && (
            <CerrahiPanel
              item={cerrahiItem}
              klinikAdi={cerrahiData.klinikAdi}
              tabloHazir={cerrahiData.tabloHazir}
              onAction={onCerrahiAction}
            />
          )}
        </Sekme>

        <Sekme defter={defter} acik={sekme === 'odeme'}>
          {/* Cari / Ödeme Kartı Paneli */}
          <PatientPaymentsPanel
            formIstegi={odemeIstegi}
            hastaAdi={d.hastaAdi}
            protokolNo={profile.protokolNo || ''}
            account={d.account || null}
            patientNames={patientNameOptions}
            ortoHastalar={ortoData?.items || []}
            onOpenPatient={(name) => onOpenPatientDetail(name)}
            recordsTotalUcret={d.recordsTotalUcret || 0}
            treatmentPlans={d.treatmentPlans || []}
            patientRecords={d.records || []}
            tarife={tarife}
            payments={d.payments || []}
            patientProfile={profile}
            onTeklifHaberVer={
              onTeklifHaberVer
                ? () => onTeklifHaberVer([{ ...profile, hastaAdi: d.hastaAdi }], 'tekil')
                : undefined
            }
            onTeklifKarar={onTeklifKarar}
            onChanged={async () => {
              if (onPatientPaymentsChanged) {
                await onPatientPaymentsChanged();
              } else {
                await onRefreshOverview?.();
                await onOpenPatientDetail(d.hastaAdi);
              }
            }}
            showLoading={showLoading}
            hideLoading={hideLoading}
            showToast={showToast}
          />
        </Sekme>

        <Sekme defter={defter} acik={sekme === 'plan'}>
          {/* Tedavi Planı Paneli */}
          <TreatmentPlanPanel
            hastaAdi={d.hastaAdi}
            defaultDoktorId={profile.doktorId || ''}
            doctors={doctors}
            tarife={tarife}
            patientRecords={d.records || []}
            plans={d.treatmentPlans || []}
            onCompletePlan={(planItem) => openRecordModalForPlan(planItem)}
            onChanged={async () => {
              await onPatientRecordAdded?.();
            }}
            showLoading={showLoading}
            hideLoading={hideLoading}
            showToast={showToast}
          />
        </Sekme>

        <Sekme defter={defter} acik={sekme === 'saglik'}>
          {/* Sağlık & Reçete */}
          <HastaSaglikVeRecete
            hasta={d.hastaAdi}
            defaultDoktorId={profile.doktorId || ''}
            doctors={doctors}
            patients={patients}
            showLoading={showLoading}
            hideLoading={hideLoading}
            showToast={showToast}
            externalRefreshKey={saglikRefreshKey}
            onSaglikChanged={() => setSaglikRefreshKey((k) => k + 1)}
          />
        </Sekme>

        {/* İşlem Ekleme Modalı */}
        {showRecordModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-2.5">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-[98vw] max-w-[2200px] h-[95vh] flex flex-col overflow-hidden">
              <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-200 bg-gradient-to-r from-teal-50/80 via-white to-white">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="hidden sm:flex w-9 h-9 rounded-xl bg-teal-600 text-white items-center justify-center shrink-0 shadow-sm">
                    <Plus className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
                      {d.hastaAdi} — Yeni İşlem Ekle
                    </h3>
                    <p className="hidden sm:block text-sm text-slate-600 truncate">
                      Soldaki detaylı listeden işlemi seçin, sağdaki diş şemasından dişleri işaretleyip ücreti girerek kaydedin.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowRecordModal(false);
                    setAddModalPrefill(null);
                  }}
                  title="Kapat"
                  className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="flex-1 min-h-0 flex flex-col overflow-y-auto xl:overflow-hidden px-3 sm:px-5 py-3 sm:py-4">
              <QuickAddTab
                tarife={tarife}
                doctors={doctors}
                patients={patients}
                lockedPatient={d.hastaAdi}
                lockedDoktorId={profile.doktorId || ''}
                lockedPatientRecords={d.records}
                lockedPatientPlans={d.treatmentPlans || []}
                prefill={addModalPrefill}
                compactHeader
                onSaved={async () => {
                  setShowRecordModal(false);
                  setAddModalPrefill(null);
                  await onPatientRecordAdded?.();
                }}
                showLoading={showLoading}
                hideLoading={hideLoading}
                showToast={showToast}
              />
              </div>
            </div>
          </div>
        )}

        <AnamnezModal
          open={showAnamnezModal}
          patientDetail={d}
          initialFindings={anamnezInitialFindings}
          xrayImageUrl={anamnezXrayUrl}
          xrayFilmId={anamnezXrayFilmId}
          aiResult={anamnezAiResult}
          patientFilms={d.films || []}
          filmUrlCache={filmUrlCache}
          onEnsureFilmUrl={onEnsureFilmUrl}
          onAnalyzeFilm={handleAnalyzeFilmForAnamnez}
          onClose={() => setShowAnamnezModal(false)}
          onSaved={async () => {
            await onPatientRecordAdded?.();
          }}
          showLoading={showLoading}
          hideLoading={hideLoading}
          showToast={showToast}
        />

        {showFilmModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-2.5 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-2xl w-[98vw] max-w-[2200px] h-[95vh] p-4 sm:p-6 border border-slate-200 space-y-4 my-auto overflow-y-auto">
              <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
                <div className="min-w-0">
                  <h3 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
                    {d.hastaAdi} — Radyografi Filmi Ekle
                  </h3>
                  <p className="text-sm text-slate-500">
                    Dosya seçebilir veya <strong>Ctrl+V</strong> ile panodan yapıştırabilirsiniz.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFilmModal(false)}
                  title="Kapat"
                  className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <FilmUploadForm
                isActive={showFilmModal}
                lockedPatient={d.hastaAdi}
                defaultDoktorId={profile.doktorId || ''}
                doctors={doctors}
                onUploaded={(newFilm, previewDataUrl) => {
                  setShowFilmModal(false);
                  onPatientFilmUploaded?.(newFilm, previewDataUrl);
                }}
                showLoading={showLoading}
                hideLoading={hideLoading}
                showToast={showToast}
              />
            </div>
          </div>
        )}

        <Sekme defter={defter} acik={sekme === 'ozet'}>
          {/* FDI Diş Şeması */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">Grafiksel Diş Şeması (FDI)</h3>
                <p className="text-sm text-slate-500">
                  İşlem veya film bulunan dişlere tıklayarak detayını görebilirsiniz.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 ml-auto">
                {hasActivePlans && (
                  <button
                    type="button"
                    onClick={() => setShowPlansOnChart((v) => !v)}
                    title="Aktif tedavi planlarını şemada kesikli çizimle göster / gizle"
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-sm font-semibold transition ${
                      showPlansOnChart
                        ? 'border-amber-400 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {showPlansOnChart ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    {showPlansOnChart ? 'Planları Gizle' : 'Planları Göster'}
                  </button>
                )}
                {toothFilter !== null && (
                  <button
                    type="button"
                    onClick={() => setToothFilter(null)}
                    className="text-sm font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-lg hover:bg-teal-100 transition"
                  >
                    Tüm Dişleri Göster
                  </button>
                )}
                {!defter && (
                <button
                  type="button"
                  onClick={() => setShowRecordModal(true)}
                  className="px-3.5 py-2 text-sm font-semibold bg-teal-600 hover:bg-teal-700 text-white rounded-xl transition inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  İşlem Ekle
                </button>
                )}
              </div>
            </div>

            <Odontogram
              mode="detail"
              size="lg"
              odontogramMap={odoMap}
              plannedOdontogramMap={showPlansOnChart ? plannedOdoMap : {}}
              filmToothCounts={filmToothCounts}
              activeToothFilter={toothFilter}
              showPrimaryTeeth={hasPrimary}
              implantOzetleri={disImplantOzetleri(cerrahiItem)}
              toothMarkers={vakaMarkers}
              protezBantlari={hareketliCizim.bantlar}
              destekIsaretleri={hareketliCizim.destek}
              onDetailToothClick={(num) => {
                const next = toothFilter === num ? null : num;
                setToothFilter(next);
                if (next !== null) onOpenToothModal(num);
              }}
            />

            {archSet.size > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {Array.from(archSet).map((a) => (
                  <span
                    key={a}
                    className="px-2.5 py-1 rounded-lg text-sm font-semibold bg-teal-50 text-teal-800 border border-teal-200"
                  >
                    Bölge: {a}
                  </span>
                ))}
              </div>
            )}
          </div>
        </Sekme>

        <Sekme defter={defter} acik={sekme === 'protez'}>
          {/* Protezler: birlikte yapılan protez işleri (vaka) ve zaman çizelgeleri */}
          <ProtezVakalariPanel
            data={protezVaka.data}
            error={protezVaka.error}
            toothFilter={toothFilter}
            editable={!isDoctor}
            implantlar={cerrahiItem?.implantlar || []}
            hastaAdi={d.hastaAdi}
            doktorId={profile.doktorId || ''}
            records={d.records}
            doctors={doctors}
            onEditRecord={onEditRecord}
            onAddForVaka={(v) => {
              setAddModalPrefill({ disNo: v.bolge || sortTeethFdi(v.teeth).join(', ') });
              setShowRecordModal(true);
            }}
            onChanged={async () => {
              await onPatientRecordAdded?.();
            }}
            showLoading={showLoading}
            hideLoading={hideLoading}
            showToast={showToast}
          />
        </Sekme>

        <Sekme defter={defter} acik={sekme === 'ozet'}>
          {/* Kronolojik İşlem Geçmişi */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-800">
                  {toothFilter !== null ? `Diş ${toothFilter} İşlem Geçmişi` : 'Kronolojik İşlem Geçmişi'}
                </h3>
                <span className="text-sm font-medium text-slate-500">
                  ({filteredRecs.length} işlem
                  {upcomingAppts.length > 0 ? ` · ${upcomingAppts.length} gelecek randevu` : ''})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {!isDoctor && filteredRecs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setBulkMode((v) => !v);
                      setBulkSelected(new Set());
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs sm:text-sm font-semibold transition mr-1 ${
                      bulkMode
                        ? 'border-amber-500 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <ListChecks className="w-4 h-4" />
                    {bulkMode ? 'Seçimi Kapat' : 'Toplu Düzenle'}
                  </button>
                )}
                <span className="text-xs font-semibold text-slate-400 mr-0.5">Sırala:</span>
                <button
                  type="button"
                  onClick={() => setDetailSortOrder('desc')}
                  className={`px-2.5 py-1 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                    detailSortOrder === 'desc'
                      ? 'border-teal-600 bg-teal-600 text-white'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  Yeniden Eskiye
                </button>
                <button
                  type="button"
                  onClick={() => setDetailSortOrder('asc')}
                  className={`px-2.5 py-1 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                    detailSortOrder === 'asc'
                      ? 'border-teal-600 bg-teal-600 text-white'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                  }`}
                >
                  Eskiden Yeniye
                </button>
              </div>
            </div>
            {bulkMode && filteredRecs.length > 0 && (
              <div className="sticky top-0 z-10 px-4 sm:px-5 py-2 border-b border-amber-200 bg-amber-50/95 backdrop-blur flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={(e) =>
                      setBulkSelected(e.target.checked ? new Set(filteredRecs.map((r) => r.id)) : new Set())
                    }
                    className="w-4 h-4 accent-teal-600"
                  />
                  Tümünü seç
                  <span className="text-xs font-medium text-slate-500">
                    ({bulkSelectedRecs.length} / {filteredRecs.length} seçili)
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  {bulkSelectedRecs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setBulkSelected(new Set())}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Seçimi Temizle
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={bulkSelectedRecs.length === 0}
                    onClick={() => setBulkDeleteRecs(bulkSelectedRecs)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-rose-200 bg-white text-rose-700 text-xs sm:text-sm font-bold hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Seçilenleri Sil ({bulkSelectedRecs.length})
                  </button>
                  <button
                    type="button"
                    disabled={bulkSelectedRecs.length === 0}
                    onClick={() => setShowBulkModal(true)}
                    className="px-3 py-1 rounded-lg bg-teal-600 text-white text-xs sm:text-sm font-bold hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Seçilenleri Düzenle ({bulkSelectedRecs.length})
                  </button>
                </div>
              </div>
            )}
            <div className="divide-y divide-slate-100">
              {detailSortOrder === 'desc' && upcomingRows}
              {filteredRecs.length === 0 ? (
                upcomingRows.length > 0 ? null : (
                  <div className="p-6 text-center text-sm text-slate-400">
                    Bu hasta için işlem kaydı bulunmuyor.
                  </div>
                )
              ) : bulkMode ? (
                filteredRecs.map((r) => (
                  <div
                    key={r.id}
                    onClick={() => toggleBulkRecord(r.id)}
                    className={`flex items-start cursor-pointer ${bulkSelected.has(r.id) ? 'bg-teal-50/70' : ''}`}
                  >
                    <div className="pl-3 sm:pl-4 pt-3.5">
                      <input
                        type="checkbox"
                        checked={bulkSelected.has(r.id)}
                        onChange={() => toggleBulkRecord(r.id)}
                        onClick={(e) => e.stopPropagation()}
                        className="w-4 h-4 accent-teal-600"
                        aria-label="Kaydı seç"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <RecordItemCard rec={r} doctors={doctors} primGoster={!defter} />
                    </div>
                  </div>
                ))
              ) : (
                filteredRecs.map((r) => (
                  <RecordItemCard
                    key={r.id}
                    primGoster={!defter}
                    rec={r}
                    doctors={doctors}
                    onEdit={onEditRecord}
                    onDelete={onDeleteRecord}
                    onKlinikSec={isDoctor ? undefined : setKlinikSecKaydi}
                  />
                ))
              )}
              {detailSortOrder === 'asc' && upcomingRows}
            </div>
          </div>
        </Sekme>

        {klinikSecKaydi && (
          <AnamnezKlinikSecimModal
            open
            record={klinikSecKaydi}
            hastaAdi={d.hastaAdi}
            defaultDoktorId={profile.doktorId || ''}
            doctors={doctors}
            onClose={() => setKlinikSecKaydi(null)}
            onSaved={onPatientRecordAdded}
            showLoading={showLoading}
            hideLoading={hideLoading}
            showToast={showToast}
          />
        )}

        <ConfirmModal
          open={Boolean(bulkDeleteRecs)}
          title="Seçili Kayıtları Sil"
          message={`${bulkDeleteRecs?.length || 0} işlem kaydı kalıcı olarak silinecek. Bu işlem geri alınamaz. Emin misiniz?`}
          onConfirm={handleBulkDelete}
          onCancel={() => setBulkDeleteRecs(null)}
        />

        <BulkEditRecordsModal
          open={showBulkModal}
          records={bulkSelectedRecs}
          doctors={doctors}
          tarife={tarife}
          onClose={() => setShowBulkModal(false)}
          onSaved={async (res) => {
            if (res?.success) setBulkSelected(new Set());
            await onPatientRecordAdded?.();
          }}
          showLoading={showLoading}
          hideLoading={hideLoading}
          showToast={showToast}
        />

        <Sekme defter={defter} acik={sekme === 'film'}>
          {/* Hasta Filmleri */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Hastaya Ait Radyografiler</h3>
              {defter ? (
                <button type="button" className="df-yazi" onClick={() => setShowFilmModal(true)}>
                  Film ekle
                </button>
              ) : (
                <span className="text-sm font-medium text-slate-500">{d.films.length} film</span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
              {d.films.length === 0 ? (
                <div className="col-span-full py-6 text-center text-sm text-slate-400">
                  Bu hastaya ait yüklenmiş film bulunmuyor.
                </div>
              ) : (
                d.films.map((f) => {
                  const url = filmUrlCache[f.thumbPath || f.storagePath] || filmUrlCache[f.storagePath];
                  return (
                    <div
                      key={f.id}
                      className="rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden hover:shadow-md transition flex flex-col"
                    >
                      <div
                        onClick={() => onOpenLightbox(f)}
                        className="relative h-40 bg-slate-900 flex items-center justify-center overflow-hidden cursor-pointer"
                      >
                        {url ? (
                          <img
                            src={url}
                            alt={f.filmTuru}
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="text-xs text-slate-300 flex flex-col items-center gap-1.5">
                            <div className="w-5 h-5 border-2 border-slate-500 border-t-teal-400 rounded-full animate-spin" />
                            <span>Yükleniyor</span>
                          </div>
                        )}
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-900/75 text-white">
                          {f.filmTuru}
                          {f.disNo ? ` • ${formatDisNoFdi(f.disNo)}` : ''}
                        </span>
                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md text-xs font-semibold bg-teal-600/90 text-white">
                          {formatDateTimeTR(f.filmTarihi, f.filmSaati)}
                        </span>
                      </div>
                      <div className="p-2.5 bg-white flex-1 flex flex-col justify-between gap-2">
                        {f.not ? <div className="text-sm text-slate-600 truncate">{f.not}</div> : <div />}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => onOpenLightbox(f)}
                            className="text-sm font-semibold text-teal-700 hover:underline"
                          >
                            Tam Ekran
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAnalyzeFilmForAnamnez(f);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold transition"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            AI Dentogram
                          </button>
                          {onEditFilm && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onEditFilm(f);
                              }}
                              className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:underline"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Düzenle
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteFilm(f);
                            }}
                            className="text-sm font-semibold text-rose-600 hover:underline"
                          >
                            Sil
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </Sekme>

        <PatientProfileModal
          open={showProfileModal}
          initialProfile={editingProfile}
          doctors={doctors}
          onClose={() => setShowProfileModal(false)}
          onSave={handleSaveProfile}
        />
      </section>
    );
  }

  // List View
  const ortoOf = (p) => ortoByName.get(p.hastaAdi.trim().toLocaleLowerCase('tr-TR'));
  const cerrahiOf = (p) => cerrahiByName.get(p.hastaAdi.trim().toLocaleLowerCase('tr-TR'));
  const tumHastalar = [...(patientsOverview || [])].sort((a, b) => a.hastaAdi.localeCompare(b.hastaAdi, 'tr-TR'));
  const excelSayfalari = [
    { id: 'tum', label: 'Tüm Hastalar', liste: tumHastalar },
    { id: 'filtreli', label: 'Mevcut Filtreli Liste', liste: sortedPatients },
    { id: 'borclu', label: 'Borçlu Hastalar', liste: tumHastalar.filter((p) => (Number(p.bakiye) || 0) > 0) },
    { id: 'odemeyen', label: '1 Aydır Ödemeyenler', liste: tumHastalar.filter((p) => p.odemeTakip?.gecikti) },
    { id: 'orto', label: 'Ortodonti Hastaları', liste: tumHastalar.filter(ortoOf) },
    { id: 'cerrahi', label: 'Cerrahi Hastaları', liste: tumHastalar.filter(cerrahiOf) },
  ].map((s) => ({ ...s, count: s.liste.length }));

  const excelSatiri = (p) => {
    const hekim = doctors.find((d) => d.id === p.doktorId);
    const orto = ortoOf(p);
    const cerrahi = cerrahiOf(p);
    return {
      'Hasta Adı': p.hastaAdi,
      'Protokol No': p.protokolNo || '',
      Telefon: p.telefon || '',
      'Sorumlu Hekim': hekim ? formatDoctorName(hekim) : 'Atanmamış',
      'Toplam Ücret (₺)': Number(p.toplamTutar) || 0,
      'Ödenen (₺)': Number(p.toplamOdenen) || 0,
      'Kalan Borç (₺)': Number(p.bakiye) || 0,
      'Ödeme Durumu': odemeDurumuMetni(p),
      'Son İşlem Tarihi': formatDateTR(p.lastDate || p.sonTarih),
      'Orto Durumu': orto ? evreMetni(orto) : '',
      'Cerrahi Durumu': cerrahi ? cerrahiAsama(cerrahi.asama).label : '',
    };
  };

  const handleExportExcel = async (ids) => {
    try {
      const secilenler = excelSayfalari.filter((s) => ids.includes(s.id));
      await exportWorkbookToExcel({
        fileName: `Klinik_Hastalar_${toIsoDateLocal(new Date())}.xlsx`,
        sheets: secilenler.map((s) => ({
          name: s.label,
          rows: s.liste.map(excelSatiri),
          emptyHeaders: ['Hasta Adı', 'Protokol No', 'Telefon', 'Sorumlu Hekim', 'Toplam Ücret (₺)', 'Ödenen (₺)', 'Kalan Borç (₺)', 'Ödeme Durumu', 'Son İşlem Tarihi', 'Orto Durumu', 'Cerrahi Durumu'],
        })),
      });
      setShowExcelModal(false);
    } catch (err) {
      showToast?.(err?.message || 'Excel oluşturulamadı.', 'error');
    }
  };

  const sortButtons = [
    { id: 'date_desc', label: 'Tarih: Yeniden Eskiye' },
    { id: 'date_asc', label: 'Tarih: Eskiden Yeniye' },
    { id: 'debt_desc', label: 'Borç: Yüksekten Düşüğe' },
    { id: 'alpha_asc', label: 'A-Z' },
    { id: 'alpha_desc', label: 'Z-A' },
  ];

  return (
    <section className="space-y-3">
      {/* Başlık + filtreler: geniş ekranda tek satır, dikey alanı listeye bırakır */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm">
        <div className="flex flex-col xl:flex-row xl:items-center gap-3">
          <div className="flex items-center justify-between gap-3 xl:w-auto xl:shrink-0">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">Klinik Hasta Listesi</h2>
              <p className="text-sm text-slate-500 truncate">
                Sorumlu hekim, cari bakiye, tedavi planı ve röntgen arşivi.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingProfile(null);
                setShowProfileModal(true);
              }}
              className="xl:hidden inline-flex items-center gap-1.5 bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              Yeni Hasta Ekle
            </button>
          </div>

          <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
            <div className="sm:col-span-7 relative">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ad, telefon, protokol no veya TC ara..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-3 py-2 text-sm sm:text-base text-slate-900 focus:bg-white focus:border-teal-500 outline-none"
              />
              <Search className="w-5 h-5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            </div>

            <div className="sm:col-span-5">
              <DoctorSelect
                id="patientListDoctorFilter"
                label=""
                value={doctorFilter}
                onChange={setDoctorFilter}
                doctors={doctors}
                includeAllOption
                allLabel="Tüm Hekimler"
                onlyActive={false}
              />
            </div>

            <div className="sm:col-span-12 flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                <input type="checkbox" checked={onlyDebtors} onChange={(e) => setOnlyDebtors(e.target.checked)} className="w-4 h-4 accent-rose-600" />
                <span className="text-sm font-semibold text-slate-700 whitespace-nowrap">Borçlu</span>
              </label>
              <label title="Borcu olan ve son ödemesinin üstünden 1 aydan fazla geçen hastalar" className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                <input type="checkbox" checked={onlyOdemeyen} onChange={(e) => setOnlyOdemeyen(e.target.checked)} className="w-4 h-4 accent-rose-600" />
                <span className="text-sm font-semibold text-slate-700 whitespace-nowrap">1 Aydır Ödemeyen</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                <input type="checkbox" checked={onlyOrto} onChange={(e) => setOnlyOrto(e.target.checked)} className="w-4 h-4 accent-violet-600" />
                <span className="text-sm font-semibold text-slate-700 whitespace-nowrap">Orto</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                <input type="checkbox" checked={onlyCerrahi} onChange={(e) => setOnlyCerrahi(e.target.checked)} className="w-4 h-4 accent-indigo-600" />
                <span className="text-sm font-semibold text-slate-700 whitespace-nowrap">Cerrahi</span>
              </label>
              <label title="Fiyat verilmiş, henüz karar vermemiş hastalar" className="inline-flex items-center gap-2 cursor-pointer select-none px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
                <input
                  type="checkbox"
                  checked={onlyKararBekliyor}
                  onChange={(e) => {
                    setOnlyKararBekliyor(e.target.checked);
                    setTeklifSecimOverride(new Map());
                  }}
                  className="w-4 h-4 accent-amber-600"
                />
                <span className="text-sm font-semibold text-slate-700 whitespace-nowrap">Karar Bekliyor</span>
              </label>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingProfile(null);
              setShowProfileModal(true);
            }}
            className="hidden xl:inline-flex items-center gap-1.5 bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            Yeni Hasta Ekle
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-slate-800">Kayıtlı Hastalar</h3>
            <span className="text-sm font-medium text-slate-500">{sortedPatients.length} hasta</span>
            <button
              type="button"
              onClick={() => setShowExcelModal(true)}
              disabled={!patientsOverview?.length}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-xs sm:text-sm font-semibold text-slate-700 transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-400 mr-0.5">Sırala:</span>
            {sortButtons.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setSortMode(b.id)}
                className={`px-2.5 py-1 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                  sortMode === b.id
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        {onlyKararBekliyor && patientsLoaded && (
          <div className="px-4 sm:px-5 py-2.5 border-b border-amber-100 bg-amber-50/70 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="font-bold text-amber-900">
                {sortedPatients.length} hasta karar bekliyor · Toplam{' '}
                {formatTL(sortedPatients.reduce((s, p) => s + (Number(p.bekleyenPlanTutari) || 0), 0))}
              </span>
              <button
                type="button"
                onClick={() => setTeklifSecimOverride(new Map(sortedPatients.map((p) => [p.hastaAdi, true])))}
                className="text-xs font-semibold text-amber-800 hover:underline"
              >
                Tümünü Seç
              </button>
              <button
                type="button"
                onClick={() => setTeklifSecimOverride(new Map(sortedPatients.map((p) => [p.hastaAdi, false])))}
                className="text-xs font-semibold text-amber-800 hover:underline"
              >
                Temizle
              </button>
            </div>
            <button
              type="button"
              disabled={teklifSecililer.length === 0 || !onTeklifHaberVer}
              onClick={() => onTeklifHaberVer?.(teklifSecililer, 'toplu')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold"
            >
              Seçilenlere Toplu WP Gönder ({teklifSecililer.length})
            </button>
          </div>
        )}

        {/* Geniş ekran sütun başlıkları (tablo görünümü) */}
        {patientsLoaded && sortedPatients.length > 0 && (
          <div className="hidden lg:grid lg:grid-cols-[minmax(0,2.6fr)_minmax(0,1.1fr)_minmax(0,0.9fr)_minmax(0,1.3fr)_minmax(15rem,auto)] gap-4 px-5 py-1.5 bg-slate-50 border-b border-slate-100 text-xs font-bold uppercase tracking-wide text-slate-500">
            <span>Hasta / Hekim</span>
            <span>Telefon</span>
            <span>Kayıt</span>
            <span>Son İşlem</span>
            <span className="text-right">Cari Durum</span>
          </div>
        )}

        <div className="divide-y divide-slate-100">
          {!patientsLoaded ? (
            <div className="p-8 text-center text-base text-slate-400">Hastalar yükleniyor...</div>
          ) : sortedPatients.length === 0 ? (
            <div className="p-8 text-center text-base text-slate-400">Kayıtlı hasta bulunamadı.</div>
          ) : (
            sortedPatients.map((p) => {
              const lastVisit = p.lastDate || p.sonTarih;
              return (
                <div
                  key={p.hastaAdi}
                  onClick={() => {
                    setToothFilter(null);
                    onOpenPatientDetail(p.hastaAdi);
                  }}
                  className="w-full text-left px-4 sm:px-5 py-2 lg:py-2.5 hover:bg-teal-50/50 transition flex items-center justify-between gap-3 lg:grid lg:grid-cols-[minmax(0,2.6fr)_minmax(0,1.1fr)_minmax(0,0.9fr)_minmax(0,1.3fr)_minmax(15rem,auto)] lg:gap-4 cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                      {onlyKararBekliyor && (
                        <input
                          type="checkbox"
                          checked={teklifSecili(p)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            setTeklifSecimOverride((prev) => new Map(prev).set(p.hastaAdi, e.target.checked))
                          }
                          className="w-4 h-4 accent-emerald-600 shrink-0"
                          aria-label={`${p.hastaAdi} seç`}
                        />
                      )}
                      <span className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 truncate max-w-full">
                        {p.hastaAdi}
                      </span>
                      <DoctorBadge doktorId={p.doktorId} doctors={doctors} size="md" />
                      <OrtoTag item={ortoByName.get(p.hastaAdi.trim().toLocaleLowerCase('tr-TR'))} />
                      <CerrahiTag item={cerrahiByName.get(p.hastaAdi.trim().toLocaleLowerCase('tr-TR'))} />
                      {p.teklifTakip?.durum === 'red' && (
                        <span className="px-1.5 py-0.5 rounded-md bg-rose-100 border border-rose-300 text-rose-700 text-xs font-bold">
                          Teklifi Reddetti
                        </span>
                      )}
                      {p.teklifTakip?.durum === 'bekliyor' && (
                        <span
                          className={`px-1.5 py-0.5 rounded-md border text-xs font-semibold tabular-nums ${teklifGunRenk(
                            teklifGunFarki(p.teklifTakip.teklifTarihi, todayIsoList)
                          )}`}
                        >
                          Karar Bekliyor ({teklifGunFarki(p.teklifTakip.teklifTarihi, todayIsoList)} gün)
                        </span>
                      )}
                      {onlyKararBekliyor && sonHaberYakinMi(p.teklifTakip, todayIsoList, 3) && (
                        <span className="text-xs text-slate-500">
                          {teklifGunFarki(p.teklifTakip.sonHaberTarihi, todayIsoList) === 0
                            ? 'Bugün haber verildi'
                            : `${teklifGunFarki(p.teklifTakip.sonHaberTarihi, todayIsoList)} gün önce haber verildi`}
                        </span>
                      )}
                      {p.ortakHesap && p.ortakUyeler?.length > 0 && (
                        <span
                          title={`Ortak ödeme kartı: ${p.ortakUyeler.join(', ')}`}
                          className="px-1.5 py-0.5 rounded-md bg-violet-50 border border-violet-200 text-violet-700 text-xs font-semibold"
                        >
                          Ortak hesap: {p.ortakUyeler.join(', ')}
                        </span>
                      )}
                      {p.protokolNo && (
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-semibold">
                          #{p.protokolNo}
                        </span>
                      )}
                    </div>
                    {/* Dar ekran: ikincil bilgiler tek kompakt satırda */}
                    <div className="lg:hidden mt-0.5 text-xs sm:text-sm text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5">
                      {p.telefon && <span>{p.telefon}</span>}
                      <span>{p.islemSayisi} işlem</span>
                      <span>{p.filmSayisi} film</span>
                      {lastVisit && <span>Son: {formatDateTimeTR(lastVisit, p.lastSaat)}</span>}
                    </div>
                  </div>

                  <div className="hidden lg:flex items-center gap-1.5 min-w-0 text-sm text-slate-700 font-medium">
                    {p.telefon ? (
                      <>
                        <Phone className="w-4 h-4 text-teal-600 shrink-0" />
                        <span className="truncate tabular-nums">{p.telefon}</span>
                      </>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </div>

                  <div className="hidden lg:block min-w-0 text-sm text-slate-600 truncate">
                    <strong className="text-slate-800">{p.islemSayisi}</strong> işlem
                    <span className="text-slate-300 mx-1.5">•</span>
                    <strong className="text-slate-800">{p.filmSayisi}</strong> film
                  </div>

                  <div className="hidden lg:block min-w-0 text-sm text-slate-600 truncate tabular-nums">
                    {lastVisit ? formatDateTimeTR(lastVisit, p.lastSaat) : <span className="text-slate-300">—</span>}
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0">
                    <div className="flex flex-col items-end gap-0.5">
                    {p.bakiye > 0 ? (
                      <span className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm font-bold whitespace-nowrap">
                        Kalan: {formatTL(p.bakiye)}
                      </span>
                    ) : p.bakiye < 0 ? (
                      <span className="px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 text-xs sm:text-sm font-semibold whitespace-nowrap">
                        Avans: {formatTL(Math.abs(p.bakiye))}
                      </span>
                    ) : (p.toplamTutar > 0 || p.toplamUcret > 0) ? (
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs sm:text-sm font-semibold">
                        Ödendi
                      </span>
                    ) : null}
                    {p.odemeTakip?.gecikti && (
                      <span className="text-xs font-bold text-rose-700 whitespace-nowrap tabular-nums">
                        {odemeGecikmeMetni(p.odemeTakip)}
                      </span>
                    )}
                    {p.sonOdeme && (
                      <span className="text-xs text-slate-500 whitespace-nowrap tabular-nums">
                        Son ödeme: {formatDateTR(p.sonOdeme)}
                      </span>
                    )}
                    </div>
                    {onlyKararBekliyor && onTeklifHaberVer && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTeklifHaberVer([p], 'tekil');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap"
                      >
                        Haber Ver
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeletePatient?.(p.hastaAdi);
                      }}
                      title="Hastayı Sil"
                      className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <ChevronRight className="w-5 h-5 text-slate-400" />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <PatientProfileModal
        open={showProfileModal}
        initialProfile={editingProfile}
        doctors={doctors}
        onClose={() => setShowProfileModal(false)}
        onSave={handleSaveProfile}
      />

      {showExcelModal && (
        <ExcelSheetModal
          sheets={excelSayfalari}
          selectAllId="tum"
          quick={{ label: 'Sadece Mevcut Liste', ids: ['filtreli'] }}
          onClose={() => setShowExcelModal(false)}
          onDownload={handleExportExcel}
        />
      )}
    </section>
  );
}

// Kronolojik işlem geçmişinde gelecek (planlı) randevu satırı — randevu listesindeki 4 aksiyonla
function UpcomingAppointmentRow({ appt, doctors, todayIso, canAct, onArrived, onNoShow, onEdit, onDelete }) {
  const defter = useDefter();
  const meta = parseNoteMetadata(appt.not);
  const isToday = appt.tarih === todayIso;
  const saat = [appt.baslangicSaati, appt.bitisSaati].filter(Boolean).join(' – ');
  if (defter) {
    return (
      <div className="df-kayit" style={{ background: 'var(--df-wash)' }}>
        <div className="tabular-nums">
          {formatDateTR(appt.tarih)}
          <div className="text-sm df-mut">{saat}</div>
        </div>
        <div className="min-w-0">
          <span className="font-semibold">{appt.islem}</span>
          <div className="text-sm df-mut">
            {[isToday ? 'Bugünkü randevu' : 'Gelecek randevu', meta.implantBrand, meta.cleanNote].filter(Boolean).join(', ')}
          </div>
        </div>
        <div>
          <DisSemasi disNo={appt.disNo} />
        </div>
        <DoctorBadge doktorId={appt.doktorId} doctors={doctors} />
        <div className="text-right">
          {canAct && onArrived && isToday && (
            <button type="button" className="df-cizgi ana" onClick={() => onArrived(appt)}>
              Geldi
            </button>
          )}
        </div>
        <DigerMenu
          etiket={`${appt.islem} randevusu için işlemler`}
          secenekler={
            canAct
              ? [
                  onArrived && !isToday && ['Geldi', () => onArrived(appt)],
                  onNoShow && ['Gelmedi', () => onNoShow(appt)],
                  onEdit && ['Düzenle', () => onEdit(appt)],
                  onDelete && ['Sil', () => onDelete(appt), true],
                ]
              : []
          }
        />
      </div>
    );
  }
  const btn = 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition';
  return (
    <div className="px-4 sm:px-5 py-2.5 bg-indigo-50/60 border-l-4 border-indigo-400 flex flex-col lg:flex-row lg:items-center justify-between gap-2">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-indigo-600 text-white">
            <CalendarClock className="w-3.5 h-3.5" />
            {isToday ? 'Bugünkü Randevu' : 'Gelecek Randevu'}
          </span>
          <span className="text-sm font-semibold text-indigo-900">
            {formatDateTR(appt.tarih)}
            {saat ? ` · ${saat}` : ''}
          </span>
          {appt.doktorId && <DoctorBadge doktorId={appt.doktorId} doctors={doctors} size="md" />}
          {appt.disNo && (
            <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-white text-slate-700 border border-indigo-100">
              Diş: <DisSemasi disNo={appt.disNo} size="xs" />
            </span>
          )}
        </div>
        <div className="text-sm sm:text-[0.9375rem] font-bold text-slate-800">
          {appt.islem}
          {meta.implantBrand && (
            <span className="ml-1.5 text-xs font-semibold text-indigo-700">({meta.implantBrand})</span>
          )}
        </div>
        {meta.cleanNote && <p className="text-xs sm:text-sm text-slate-500">{meta.cleanNote}</p>}
      </div>
      {canAct && (
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {onArrived && (
            <button type="button" onClick={() => onArrived(appt)} className={`${btn} bg-emerald-600 hover:bg-emerald-700 text-white`}>
              <CheckCircle2 className="w-4 h-4" />
              Geldi
            </button>
          )}
          {onNoShow && (
            <button
              type="button"
              onClick={() => onNoShow(appt)}
              className={`${btn} border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100`}
            >
              <UserX className="w-4 h-4" />
              Gelmedi
            </button>
          )}
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(appt)}
              className={`${btn} border border-indigo-200 bg-white text-indigo-800 hover:bg-indigo-50`}
            >
              <Pencil className="w-4 h-4" />
              Düzenle
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(appt)}
              className={`${btn} border border-rose-200 bg-white text-rose-700 hover:bg-rose-50`}
            >
              <Trash2 className="w-4 h-4" />
              Sil
            </button>
          )}
        </div>
      )}
    </div>
  );
}
