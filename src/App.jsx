import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Banknote, CheckCircle2, ClipboardList, ClipboardPen, HandCoins, Layers, Percent, Plus, Scissors, Settings, Smile, Users } from 'lucide-react';
import { MONTHS_TR } from './lib/constants';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { APP_VERSION, checkForAppUpdate, isNativeUpdatable } from './lib/updater';
import { DEFAULT_UI_ZOOM, applyUiZoom, readUiZoom, saveUiZoom, stepUiZoom } from './lib/uiZoom';
import { baslikSorulur, cekimSorulur, cerrahiRandevuTaslagi, dikisSorulur, findCerrahiItem, hesaplaCerrahiDurum, isAmeliyatRandevusu } from './lib/cerrahi';
import { isHamMacrodentalRandevu, macrodentalIslemOner } from './lib/macrodentalIslem';
import { findOrtoItem, isOrtoKategori, ORTO_CENELER, ortoVarsayilanIslem } from './lib/orto';
import { detectProcedureMeta, getDeliveryFollowUpIslem } from './lib/procedureCatalog';
import { hekimPrimsizDonemde } from './lib/primsizDonem';
import { buildProtezListe, protezRandevuTaslagi } from './lib/protezTakip';
import {
  buildRoleValue,
  canWriteDoctorItem,
  clearCurrentRole,
  isRecordDirectlyEditable,
  loadCurrentRole,
  RoleContext,
} from './lib/role';
import {
  addDaysIso,
  formatTL,
  getKanalUstuDolguValidationError,
  getMondayOfWeek,
  getSelectedToothCount,
  getToothBasedUnitPrim,
  hasPrimsizTag,
  isKanalUstuDolguProcedure,
  parseAbutmentDisler,
  parseIsoDateLocal,
  setAbutmentTag,
  setBirlikteTag,
  toIsoDateLocal,
} from './lib/utils';
import {
  checkKanalUstuDolguEligibility,
  completeAppointmentWithPrim,
  findAppointmentConflicts,
  ensureDefaultTarife,
  createRecordChangeRequest,
  getPendingChangeRequestCount,
  migrateLegacyProtezStageNames,
  deleteAppointment,
  deleteCerrahiKart,
  deleteFilm,
  deleteNote,
  deleteOrtoKart,
  deletePatient,
  deleteRecord,
  exportAllBackupData,
  FILM_URL_TTL_SECONDS,
  getAppData,
  getCerrahiData,
  getProtezData,
  getDoctors,
  getFilms,
  getFilmSignedUrls,
  getNotes,
  getOrtoData,
  getPatientDetail,
  getPatientsOverview,
  getPendingFilmInbox,
  getScheduleData,
  randevuyuHastayaBagla,
  getScheduleReminderMeta,
  getTodayDashboardData,
  setTeklifKarar,
  markLabGeldi,
  markLabGitti,
  reviseRecord,
  saveAppointment,
  saveAppointmentWithExtras,
  getBirlikteAdaylari,
  getPlanliKardesRandevular,
  saveCerrahiKart,
  setImplantFilmKarari,
  saveShift,
  updateRecord,
} from './lib/api';
import AppointmentModal from './components/AppointmentModal';
import BackupModal, { triggerJsonDownload } from './components/BackupModal';
import CerrahiModals from './components/CerrahiModals';
import ChangePasswordModal from './components/ChangePasswordModal';
import ChangeRequestsModal from './components/ChangeRequestsModal';
import EditFilmModal from './components/EditFilmModal';
import EditRecordModal from './components/EditRecordModal';
import FilmsTab, { LightboxModal } from './components/FilmsTab';
import HeaderNav from './components/HeaderNav';
import LoginScreen from './components/LoginScreen';
import OrtoKartModal from './components/OrtoKartModal';
import OrtoSeansModal from './components/OrtoSeansModal';
import PendingFilmsModal from './components/PendingFilmsModal';
import { ConfirmModal, LoadingOverlay, SvgDefs, ToastContainer } from './components/SharedUI';
import TodayTab from './components/TodayTab';
import ToothDetailModal from './components/ToothDetailModal';
import NotHatirlatmaModal from './components/NotHatirlatmaModal';
import UpdateModal from './components/UpdateModal';
import LabActionChoice, { hasLabAutomation } from './components/LabActionChoice';
import { getRptStageError, isIlkOlcuIslem, isLabActionNotDelivered, isRptAction } from './lib/labFlows';
import DentinDeliveryChoice, {
  getDentinDeliveryError,
  resolveDentinLabAction,
  TESLIM_EDILDI,
} from './components/DentinDeliveryChoice';
import TeslimFormuChoice, { getTeslimFormuError } from './components/TeslimFormuChoice';
import CekimChoice, { getCekimError } from './components/CekimChoice';
import DikisChoice, { EMPTY_DIKIS, getDikisError } from './components/DikisChoice';
import AbutmentDisleriChoice from './components/AbutmentDisleriChoice';
import BirlikteChoice, { getBirlikteError } from './components/BirlikteChoice';
import BaslikChoice, { EMPTY_BASLIK, getBaslikError } from './components/BaslikChoice';
import SimanChoice, { EMPTY_SIMAN, buildSimanText, getSimanError } from './components/SimanChoice';
import OdemeAlModal from './components/OdemeAlModal';
import WhatsAppRemindersModal from './components/WhatsAppRemindersModal';
import { useGelenKutusu } from './lib/useGelenKutusu';
import TeklifHaberVerModal from './components/TeklifHaberVerModal';
import WhatsAppZipImportModal from './components/WhatsAppZipImportModal';


// Sekmeler ilk açıldıklarında yüklenir (ilk açılış paketini küçültür).
const BorclarTab = lazy(() => import('./components/BorclarTab'));
const CerrahiTab = lazy(() => import('./components/CerrahiTab'));
const ProtezTab = lazy(() => import('./components/ProtezTab'));
const DoctorsTab = lazy(() => import('./components/DoctorsTab'));
const EksikBilgilerTab = lazy(() => import('./components/EksikBilgilerTab'));
const LabTab = lazy(() => import('./components/LabTab'));
const NotesTab = lazy(() => import('./components/NotesTab'));
const OrtoTab = lazy(() => import('./components/OrtoTab'));
const PatientsTab = lazy(() => import('./components/PatientsTab'));
const QuickAddTab = lazy(() => import('./components/QuickAddTab'));
const ReceteTab = lazy(() => import('./components/ReceteTab'));
const ReportTab = lazy(() => import('./components/ReportTab'));
const ScheduleTab = lazy(() => import('./components/ScheduleTab'));
const PrimlerTab = lazy(() => import('./components/PrimlerTab'));
const UzmanlarTab = lazy(() => import('./components/UzmanlarTab'));
const TahsilatlarTab = lazy(() => import('./components/TahsilatlarTab'));
const TariffTab = lazy(() => import('./components/TariffTab'));

const FILM_URL_REFRESH_MS = Math.max(60, FILM_URL_TTL_SECONDS - 10 * 60) * 1000;

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.13);
      gain.gain.setValueAtTime(0.001, now + idx * 0.13);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.13 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.13 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.13);
      osc.stop(now + idx * 0.13 + 0.15);
    });
    setTimeout(() => ctx.close().catch(() => {}), 600);
  } catch {
    // ignore autoplay restriction
  }
}

const TAB_TO_PATH = {
  bugun: '/bugun',
  ekle: '/hizli-ekle',
  doktorlar: '/doktorlar',
  hastalar: '/hastalar',
  orto: '/ortodonti',
  cerrahi: '/cerrahi',
  protez: '/protez',
  finans: '/finans',
  borclar: '/borclar',
  primler: '/primler',
  uzmanlar: '/uzmanlar',
  eksik: '/eksik-bilgiler',
  randevu: '/randevu-vardiya',
  rapor: '/aylik-kayitlar',
  filmler: '/hasta-filmleri',
  lab: '/laboratuvar',
  recete: '/recete',
  notlar: '/notlar',
  tarife: '/tarife-ayarlari',
};

// Hastalar sekmesinin alt sekmeleri
const HASTA_ALT_SEKMELERI = [
  { id: 'hastalar', label: 'Tüm Hastalar', Icon: Users },
  { id: 'orto', label: 'Ortodonti', Icon: Smile },
  { id: 'cerrahi', label: 'Cerrahi', Icon: Scissors },
  { id: 'protez', label: 'Protez', Icon: Layers },
  { id: 'eksik', label: 'Eksik Bilgiler', Icon: ClipboardPen },
];
const HASTA_LISTELERI = ['orto', 'cerrahi', 'protez', 'eksik'];

// Finans sekmesinin alt sekmeleri (yalnızca yönetici)
const FINANS_ALT_SEKMELERI = [
  { id: 'finans', label: 'Tahsilatlar', Icon: Banknote },
  { id: 'borclar', label: 'Borçlar', Icon: HandCoins },
  { id: 'primler', label: 'Primler', Icon: Percent },
  { id: 'uzmanlar', label: 'Uzmanlar', Icon: ClipboardList },
  { id: 'tarife', label: 'Prim Ayarları', Icon: Settings },
];
const FINANS_SEKMELERI = FINANS_ALT_SEKMELERI.map((s) => s.id);

const PATH_TO_TAB = {
  '/': 'bugun',
  '/bugun': 'bugun',
  '/hizli-ekle': 'ekle',
  '/doktorlar': 'doktorlar',
  '/hastalar': 'hastalar',
  '/hastalarim': 'hastalar',
  '/ortodonti': 'orto',
  '/cerrahi': 'cerrahi',
  '/protez': 'protez',
  '/finans': 'finans',
  '/borclar': 'borclar',
  '/primler': 'primler',
  '/uzmanlar': 'uzmanlar',
  '/eksik-bilgiler': 'eksik',
  '/randevu-vardiya': 'randevu',
  '/aylik-kayitlar': 'rapor',
  '/hasta-filmleri': 'filmler',
  '/laboratuvar': 'lab',
  '/recete': 'recete',
  '/notlar': 'notlar',
  '/tarife-ayarlari': 'tarife',
};

// Doktor hesabının erişebildiği sekmeler (Finans ve klinik geneli Rapor yöneticiye aittir)
const DOCTOR_TABS = ['bugun', 'ekle', 'doktorlar', 'hastalar', 'orto', 'cerrahi', 'protez', 'eksik', 'randevu', 'filmler', 'lab', 'recete', 'notlar'];
const DOCTOR_TAB_LABELS = { doktorlar: { desktopLabel: 'Hakedişim', mobileLabel: 'Hakediş' } };

function parseRouteFromLocation() {
  const rawPath = window.location.pathname.replace(/\/+$/, '') || '/';
  const tab = PATH_TO_TAB[rawPath] || 'bugun';
  const params = new URLSearchParams(window.location.search);
  const hastaParam = params.get('hasta') || '';
  return { tab, hastaParam };
}

function isRecoveryUrl() {
  if (typeof window === 'undefined') return false;
  const rawPath = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  return (
    rawPath === '/sifre-sifirla' ||
    window.location.hash.includes('type=recovery') ||
    params.get('type') === 'recovery'
  );
}

export default function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [session, setSession] = useState(null);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(() => isRecoveryUrl());
  // Oturumdaki hesabın rolü (yönetici / doktor / pasif); veriler rol yüklendikten sonra çekilir.
  const [role, setRole] = useState(null);
  const [roleError, setRoleError] = useState('');
  const [changeRequestsOpen, setChangeRequestsOpen] = useState(false);
  const [changeRequestCount, setChangeRequestCount] = useState(0);
  const isDoctor = role?.rol === 'doktor';
  const isAdmin = role?.rol === 'yonetici';

  const [activeTab, setActiveTab] = useState(() => parseRouteFromLocation().tab);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [tarife, setTarife] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [doctorsRefreshKey, setDoctorsRefreshKey] = useState(0);
  const [records, setRecords] = useState([]);
  const [payments, setPayments] = useState([]);
  const [patients, setPatients] = useState([]);

  // Patients tab state
  const [patientsOverview, setPatientsOverview] = useState([]);
  const [patientsLoaded, setPatientsLoaded] = useState(false);
  const [currentPatientDetail, setCurrentPatientDetail] = useState(null);
  const [toothModalNum, setToothModalNum] = useState(null);
  // Diş detay penceresinden "Yapıldı İşle": hasta kartındaki Yeni İşlem Ekle penceresini plan bilgisiyle açtırır
  const [planCompleteRequest, setPlanCompleteRequest] = useState(null);

  // Films state
  const [films, setFilms] = useState([]);
  const [filmsLoaded, setFilmsLoaded] = useState(false);
  const [filmUrlCache, setFilmUrlCache] = useState({});
  const [lightboxFilm, setLightboxFilm] = useState(null);
  const [editingFilm, setEditingFilm] = useState(null);
  const [pendingFilms, setPendingFilms] = useState([]);
  const [pendingModalOpen, setPendingModalOpen] = useState(false);
  const [zipImportModalOpen, setZipImportModalOpen] = useState(false);

  // Notes state
  const [notes, setNotes] = useState([]);
  const [notesLoaded, setNotesLoaded] = useState(false);

  // Today dashboard state
  const [todayDashboard, setTodayDashboard] = useState(null);
  const [todayDashboardLoading, setTodayDashboardLoading] = useState(false);
  // Hatırlatılan notlar her açılışta (ve her girişte) bir kez pencere olarak gelir
  const [notPenceresi, setNotPenceresi] = useState(false);
  const notlarGosterildiRef = useRef(false);

  // Ortodonti takibi
  const [ortoData, setOrtoData] = useState(null);
  const [ortoError, setOrtoError] = useState('');
  const [ortoLoading, setOrtoLoading] = useState(false);
  const [ortoKart, setOrtoKart] = useState({ open: false, item: null, hasta: '' });
  const [ortoSeans, setOrtoSeans] = useState({ item: null, randevu: null });
  const ortoLoadSeqRef = useRef(0);
  const ortoDirtyRef = useRef(false);
  // Hasta kartı orto / cerrahi / protez listesinden açıldıysa geri tuşu o listeye döner
  const acilanListeRef = useRef('');

  // Cerrahi takibi
  const [cerrahiData, setCerrahiData] = useState(null);
  const [cerrahiError, setCerrahiError] = useState('');
  const [cerrahiLoading, setCerrahiLoading] = useState(false);
  const [cerrahiModal, setCerrahiModal] = useState(null);
  const cerrahiLoadSeqRef = useRef(0);

  // Protez takibi: kayıt + lab + randevudan, başlığı takılan dişler cerrahi verisinden gelir
  const [protezData, setProtezData] = useState(null);
  const [protezError, setProtezError] = useState('');
  const [protezLoading, setProtezLoading] = useState(false);
  const protezLoadSeqRef = useRef(0);
  const protezListe = useMemo(
    () => protezData && buildProtezListe({ ...protezData, cerrahiIsleri: cerrahiData?.protezIsleri || [] }),
    [protezData, cerrahiData]
  );

  // Ana sayfadaki "1 aydır ödeme yapmayanlar" listesi
  const [odemeHastalari, setOdemeHastalari] = useState([]);

  // Schedule state
  const [scheduleView, setScheduleView] = useState('daily');
  const [scheduleDate, setScheduleDate] = useState(() => toIsoDateLocal(new Date()));
  const [scheduleLoaded, setScheduleLoaded] = useState(false);
  const [scheduleShifts, setScheduleShifts] = useState({});
  const [scheduleAppointments, setScheduleAppointments] = useState([]);
  const [waRemindersOpen, setWaRemindersOpen] = useState(false);
  const [tahsilatAyi, setTahsilatAyi] = useState(''); // '' = içinde bulunulan ay
  const [uzmanHaftasi, setUzmanHaftasi] = useState(''); // '' = içinde bulunulan hafta
  const [primGorunumu, setPrimGorunumu] = useState({ ay: '', hekim: '', alan: 'tarih', yon: 'azalan' });
  const [odemeAlAcik, setOdemeAlAcik] = useState(false);
  const [odemeIstegi, setOdemeIstegi] = useState(''); // kartı ödeme formu açık olarak açılacak hasta
  const [waRemindersTab, setWaRemindersTab] = useState('yaklasan');
  const [waReminderSummary, setWaReminderSummary] = useState(null);
  const [waReminderStatusByAppt, setWaReminderStatusByAppt] = useState({});
  const scheduleAppointmentsRef = useRef([]);
  const [apptModalState, setApptModalState] = useState({
    open: false,
    editingAppt: null,
    defaultDate: '',
    defaultStart: '09:00',
    defaultDoktorId: '',
  });

  // Modals & feedback
  const [editingRecord, setEditingRecord] = useState(null);
  const [quickAddPrefill, setQuickAddPrefill] = useState(null);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState(null);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);
  const autoPromptedVersionRef = useRef('');
  const updateModalOpenRef = useRef(false);
  const [arrivalPrompt, setArrivalPrompt] = useState(null);
  const [confirmState, setConfirmState] = useState({
    open: false,
    title: '',
    message: '',
    onConfirm: null,
  });
  const [loadingState, setLoadingState] = useState({ visible: false, message: '' });
  const [toasts, setToasts] = useState([]);
  const [uiZoom, setUiZoom] = useState(() => readUiZoom());

  useEffect(() => {
    applyUiZoom(uiZoom);
    saveUiZoom(uiZoom);
  }, [uiZoom]);

  const handleZoomIn = useCallback(() => setUiZoom((z) => stepUiZoom(z, 1)), []);
  const handleZoomOut = useCallback(() => setUiZoom((z) => stepUiZoom(z, -1)), []);
  const handleZoomReset = useCallback(() => setUiZoom(DEFAULT_UI_ZOOM), []);

  const showLoading = useCallback((message) => {
    setLoadingState({ visible: true, message: message || 'İşlem yapılıyor...' });
  }, []);

  const hideLoading = useCallback(() => {
    setLoadingState({ visible: false, message: '' });
  }, []);

  // eylem: { etiket, onClick } verilirse bildirimde düğme çıkar ve bildirim daha uzun kalır
  const showToast = useCallback((message, type = 'success', eylem = null) => {
    const id = `${Date.now()}_${Math.random()}`;
    const kapat = () => setToasts((prev) => prev.filter((t) => t.id !== id));
    const dugme = eylem && {
      etiket: eylem.etiket,
      onClick: () => {
        kapat();
        eylem.onClick();
      },
    };
    setToasts((prev) => [...prev, { id, message, type, dugme }]);
    setTimeout(kapat, eylem ? 6000 : 3200);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setSession(null);
      setAuthChecked(true);
      return;
    }

    supabase.auth
      .getSession()
      .then(({ data }) => {
        setSession(data?.session || null);
        setAuthChecked(true);
      })
      .catch(() => {
        setSession(null);
        setAuthChecked(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
      }
      setSession(newSession);
      setAuthChecked(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!isNativeUpdatable()) return undefined;
    let cancelled = false;
    let inFlight = false;
    let lastCheckAt = 0;
    const runCheck = async () => {
      // Kullanıcı güncelleme penceresindeyken (indirme sürerken) bilgiyi ezme.
      if (inFlight || updateModalOpenRef.current) return;
      inFlight = true;
      lastCheckAt = Date.now();
      try {
        const res = await checkForAppUpdate();
        if (!cancelled && res?.hasUpdate && !updateModalOpenRef.current) {
          setUpdateInfo(res);
          const nextVer = String(res.latest?.version || '');
          if (autoPromptedVersionRef.current !== nextVer) {
            autoPromptedVersionRef.current = nextVer;
            setUpdateModalOpen(true);
          }
        }
      } catch {
        // Arka plan sürüm kontrolü sessiz geçilir
      } finally {
        inFlight = false;
      }
    };
    // Uygulamaya geri dönüldüğünde (pencere odağı / Android'de ön plana gelme) hemen kontrol et.
    const onResume = () => {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastCheckAt < 60 * 1000) return;
      runCheck();
    };
    const firstTimer = setTimeout(runCheck, 5000);
    const intervalTimer = setInterval(runCheck, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);
    return () => {
      cancelled = true;
      clearTimeout(firstTimer);
      clearInterval(intervalTimer);
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
    };
  }, []);

  useEffect(() => {
    updateModalOpenRef.current = updateModalOpen;
  }, [updateModalOpen]);

  const handleManualCheckUpdate = useCallback(async () => {
    showLoading('Güncellemeler denetleniyor...');
    try {
      const res = await checkForAppUpdate();
      if (res?.hasUpdate) {
        setUpdateInfo(res);
        setUpdateModalOpen(true);
      } else {
        showToast(`Uygulama güncel (v${res?.currentVersion || APP_VERSION})`, 'success');
      }
    } catch (err) {
      showToast(err?.message || 'Güncelleme kontrolü başarısız oldu.', 'error');
    } finally {
      hideLoading();
    }
  }, [showLoading, hideLoading, showToast]);

  const refreshDoctors = useCallback(async () => {
    try {
      const list = await getDoctors();
      setDoctors(list);
      setDoctorsRefreshKey((k) => k + 1);
    } catch {
      // ignore
    }
  }, []);

  const loadAppData = useCallback(
    async (y, m) => {
      showLoading('Klinik verileri yükleniyor...');
      try {
        const res = await getAppData(y, m);
        setYear(res.year);
        setMonth(res.month);
        setTarife(res.tarife || []);
        setDoctors(res.doctors || []);
        setRecords(res.records || []);
        setPayments(res.payments || []);
        setPatients(res.patients || []);
        setDoctorsRefreshKey((k) => k + 1);
      } catch (err) {
        showToast(err.message || 'Veriler yüklenirken hata oluştu.', 'error');
      } finally {
        hideLoading();
      }
    },
    [showLoading, hideLoading, showToast]
  );

  const loadOrto = useCallback(async () => {
    const seq = ++ortoLoadSeqRef.current;
    setOrtoLoading(true);
    try {
      const data = await getOrtoData();
      if (seq !== ortoLoadSeqRef.current) return;
      setOrtoData(data);
      setOrtoError('');
    } catch (err) {
      if (seq === ortoLoadSeqRef.current) setOrtoError(err?.message || 'Orto hastaları yüklenemedi.');
    } finally {
      if (seq === ortoLoadSeqRef.current) setOrtoLoading(false);
    }
  }, []);

  const loadCerrahi = useCallback(async () => {
    const seq = ++cerrahiLoadSeqRef.current;
    setCerrahiLoading(true);
    try {
      const data = await getCerrahiData();
      if (seq === cerrahiLoadSeqRef.current) {
        setCerrahiData(data);
        setCerrahiError('');
      }
      return data;
    } catch (err) {
      if (seq === cerrahiLoadSeqRef.current) setCerrahiError(err?.message || 'Cerrahi hastaları yüklenemedi.');
      return null;
    } finally {
      if (seq === cerrahiLoadSeqRef.current) setCerrahiLoading(false);
    }
  }, []);

  const loadProtez = useCallback(async () => {
    const seq = ++protezLoadSeqRef.current;
    setProtezLoading(true);
    try {
      const data = await getProtezData();
      if (seq !== protezLoadSeqRef.current) return;
      setProtezData(data);
      setProtezError('');
    } catch (err) {
      if (seq === protezLoadSeqRef.current) setProtezError(err?.message || 'Protez hastaları yüklenemedi.');
    } finally {
      if (seq === protezLoadSeqRef.current) setProtezLoading(false);
    }
  }, []);

  // Orto, cerrahi ve protez takibi işlem, randevu ve ödemeden türetildiği için günlük özetle birlikte yenilenir.
  const gelenKutusu = useGelenKutusu({ userId: session?.user?.id || '', role, showToast, sesCal: playNotificationChime });
  const yenileGelenKutusu = gelenKutusu.yenile;
  const gelenMesajlariAc = () => {
    setWaRemindersTab('gelen');
    setWaRemindersOpen(true);
  };

  const loadTodayDashboard = useCallback(
    async ({ silent = true } = {}) => {
      if (!silent) yenileGelenKutusu();
      loadOrto();
      loadCerrahi();
      loadProtez();
      if (!silent) setTodayDashboardLoading(true);
      try {
        const data = await getTodayDashboardData();
        setTodayDashboard(data);
        if (!notlarGosterildiRef.current && !data.notlarOkunamadi) {
          notlarGosterildiRef.current = true;
          setNotPenceresi(data.hatirlatilanNotlar.length > 0);
        }
        return data;
      } catch (err) {
        if (!silent) showToast(err?.message || 'Günlük özet yüklenemedi.', 'error');
        return null;
      } finally {
        if (!silent) setTodayDashboardLoading(false);
      }
    },
    [showToast, yenileGelenKutusu, loadOrto, loadCerrahi, loadProtez]
  );

  // Ödeme takibi bütün hastalar üzerinden hesaplanır; yalnızca yönetici ana sayfadayken çekilir.
  useEffect(() => {
    if (!isAdmin || activeTab !== 'bugun' || !todayDashboard) return undefined;
    let iptal = false;
    getPatientsOverview()
      .then((res) => !iptal && setOdemeHastalari(res.patients || []))
      .catch(() => {});
    return () => {
      iptal = true;
    };
  }, [isAdmin, activeTab, todayDashboard]);

  const sessionUserId = session?.user?.id || '';
  useEffect(() => {
    // Hesap değişince öncekinin özeti ve notları ekranda kalmasın
    notlarGosterildiRef.current = false;
    setNotPenceresi(false);
    setTodayDashboard(null);
  }, [sessionUserId]);
  useEffect(() => {
    if (!sessionUserId || isPasswordRecovery) {
      clearCurrentRole();
      setRole(null);
      setRoleError('');
      return undefined;
    }
    let cancelled = false;
    setRoleError('');
    loadCurrentRole()
      .then((r) => {
        if (cancelled) return;
        setRole(r);
        if (r?.rol === 'doktor') {
          const { tab } = parseRouteFromLocation();
          if (!DOCTOR_TABS.includes(tab)) {
            setActiveTab('bugun');
            window.history.replaceState(null, '', '/bugun');
          }
        }
      })
      .catch((err) => {
        if (!cancelled) setRoleError(err?.message || 'Hesap yetkileri yüklenemedi.');
      });
    return () => {
      cancelled = true;
    };
  }, [sessionUserId, isPasswordRecovery]);

  const refreshChangeRequestCount = useCallback(async () => {
    try {
      setChangeRequestCount(await getPendingChangeRequestCount());
    } catch {
      // rozet sayısı kritik değil
    }
  }, []);

  useEffect(() => {
    if (!role || role.rol === 'pasif') return undefined;
    refreshChangeRequestCount();
    const t = setInterval(refreshChangeRequestCount, 2 * 60 * 1000);
    return () => clearInterval(t);
  }, [role, refreshChangeRequestCount]);

  useEffect(() => {
    if (!session || isPasswordRecovery || !role || role.rol === 'pasif') return;
    loadAppData(year, month);
    loadTodayDashboard({ silent: false });
    const { tab, hastaParam } = parseRouteFromLocation();
    if (tab === 'filmler') {
      loadFilmsList();
    } else if (tab === 'hastalar') {
      loadPatientsOverview();
      if (hastaParam) handleOpenPatientDetail(hastaParam, { pushUrl: false });
    } else if (tab === 'randevu') {
      loadSchedule(scheduleView, scheduleDate);
    } else if (tab === 'notlar') {
      loadNotes();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, isPasswordRecovery, role]);

  // Eski protez aşama adlarını (baştaki aşama numarasıyla kaydedilmiş) yeni adlara çevir — cihaz başına bir kez
  useEffect(() => {
    if (!session || isPasswordRecovery || role?.rol !== 'yonetici') return;
    const FLAG = 'klinik_takip_stage_name_migration_v1';
    try {
      if (localStorage.getItem(FLAG) === 'done') return;
    } catch {
      /* depolama yoksa yine de çalıştır (işlem tekrar edilebilir) */
    }
    migrateLegacyProtezStageNames()
      .then(async (res) => {
        try {
          localStorage.setItem(FLAG, 'done');
        } catch {
          /* yok say */
        }
        if (res.total > 0) {
          showToast(`${res.total} eski protez aşama adı güncellendi (aşama numarası kayıttan çıkarıldı).`, 'success');
          await loadAppData(year, month);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, isPasswordRecovery, role]);

  // Masaüstü tarayıcıda 24 saatte bir otomatik JSON yedeği indir
  useEffect(() => {
    if (!session || isPasswordRecovery || role?.rol !== 'yonetici') return;
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
    if (isMobile) return;
    // Tüm hasta verisini içeren yedek, yalnızca kullanıcı açıkça etkinleştirdiyse indirilir
    // (paylaşılan bilgisayarlarda İndirilenler klasörüne istemsiz KVKK verisi düşmesini önler).
    if (localStorage.getItem('klinik_takip_auto_backup') !== 'true') return;

    const lastStr = localStorage.getItem('klinik_takip_last_backup_at');
    const lastMs = lastStr ? new Date(lastStr).getTime() : 0;
    if (lastMs && Date.now() - lastMs < 24 * 60 * 60 * 1000) return;

    let cancelled = false;
    exportAllBackupData()
      .then((data) => {
        if (cancelled) return;
        const today = toIsoDateLocal(new Date());
        triggerJsonDownload(data, `KlinikTakip_Yedek_${today}.json`);
        localStorage.setItem('klinik_takip_last_backup_at', new Date().toISOString());
        showToast('Günlük otomatik JSON yedeği indirildi.', 'success');
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [session, isPasswordRecovery, showToast, role]);

  const filmUrlSignedAtRef = useRef({});
  const filmUrlCacheRef = useRef(filmUrlCache);
  useEffect(() => {
    filmUrlCacheRef.current = filmUrlCache;
  }, [filmUrlCache]);

  const isFilmUrlFresh = useCallback((path) => {
    const url = filmUrlCacheRef.current[path];
    if (!url) return false;
    if (url.startsWith('data:')) return true;
    const signedAt = filmUrlSignedAtRef.current[path] || 0;
    return Date.now() - signedAt < FILM_URL_REFRESH_MS;
  }, []);

  const signFilmPaths = useCallback(async (paths) => {
    const map = await getFilmSignedUrls(paths);
    const signedPaths = Object.keys(map);
    if (signedPaths.length === 0) return map;
    const now = Date.now();
    signedPaths.forEach((p) => {
      filmUrlSignedAtRef.current[p] = now;
    });
    filmUrlCacheRef.current = { ...filmUrlCacheRef.current, ...map };
    setFilmUrlCache((prev) => ({ ...prev, ...map }));
    return map;
  }, []);

  const hydrateFilmUrls = useCallback(
    async (filmList, { preferThumb = true } = {}) => {
      const stale = (filmList || [])
        .map((f) => (preferThumb ? f.thumbPath || f.storagePath : f.storagePath))
        .filter((path) => path && !isFilmUrlFresh(path));
      if (stale.length > 0) await signFilmPaths(stale);
    },
    [isFilmUrlFresh, signFilmPaths]
  );

  const handleHydrateVisibleFilms = useCallback(
    (visibleList) => {
      hydrateFilmUrls(visibleList, { preferThumb: true });
    },
    [hydrateFilmUrls]
  );

  const loadPatientsOverview = useCallback(async ({ silent = false } = {}) => {
    if (!silent) showLoading('Hastalar yükleniyor...');
    try {
      const res = await getPatientsOverview();
      setPatientsOverview(res.patients || []);
      setPatientsLoaded(true);
    } catch (err) {
      showToast(err.message || 'Hastalar yüklenemedi.', 'error');
    } finally {
      if (!silent) hideLoading();
    }
  }, [showLoading, hideLoading, showToast]);

  // Orto / cerrahi / protez listeleri de hastaların genel cari bilgisini kullanır
  useEffect(() => {
    if (!session || !role || role.rol === 'pasif' || patientsLoaded) return;
    if (['orto', 'cerrahi', 'protez'].includes(activeTab)) loadPatientsOverview({ silent: true });
  }, [session, role, activeTab, patientsLoaded, loadPatientsOverview]);

  const loadFilmsList = useCallback(async () => {
    showLoading('Hasta filmleri yükleniyor...');
    try {
      const res = await getFilms();
      setFilms(res.films || []);
      setFilmsLoaded(true);
      if (res.patients) setPatients(res.patients);
    } catch (err) {
      showToast(err.message || 'Filmler yüklenemedi.', 'error');
    } finally {
      hideLoading();
    }
  }, [showLoading, hideLoading, showToast]);

  const loadNotes = useCallback(async () => {
    try {
      const res = await getNotes();
      setNotes(res.notes || []);
      setNotesLoaded(true);
    } catch (err) {
      showToast(err.message || 'Notlar yüklenemedi.', 'error');
    }
  }, [showToast]);

  const getScheduleRangeFor = useCallback((view, dateIso) => {
    const d = parseIsoDateLocal(dateIso);
    if (view === 'daily') return { start: dateIso, end: dateIso };
    if (view === 'weekly') {
      const mon = getMondayOfWeek(dateIso);
      return { start: mon, end: addDaysIso(mon, 6) };
    }
    const first = new Date(d.getFullYear(), d.getMonth(), 1);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return { start: toIsoDateLocal(first), end: toIsoDateLocal(last) };
  }, []);

  const loadWaReminderMeta = useCallback(async (appointments) => {
    try {
      const meta = await getScheduleReminderMeta((appointments || []).map((a) => a.id));
      setWaReminderSummary(meta.summary);
      const durumlar = { ...(meta.statusByAppt || {}) };
      // Hatırlatma randevu başına bir kez gider: aynı randevunun öteki işlemleri de aynı durumu gösterir
      const anahtar = (a) => `${a.id}|${a.tarih}|${a.baslangicSaati}`;
      const randevuKey = (a) => `${a.hasta}|${a.tarih}|${a.baslangicSaati}`;
      const randevuDurumu = new Map(
        (appointments || []).filter((a) => durumlar[anahtar(a)]).map((a) => [randevuKey(a), durumlar[anahtar(a)]])
      );
      (appointments || []).forEach((a) => {
        const d = durumlar[anahtar(a)] || randevuDurumu.get(randevuKey(a));
        if (d) durumlar[anahtar(a)] = d;
      });
      setWaReminderStatusByAppt(durumlar);
    } catch {
      // WhatsApp hatırlatma bilgisi çizelgeyi asla bozmamalı.
    }
  }, []);

  const loadSchedule = useCallback(
    async (view = scheduleView, dateIso = scheduleDate, { silent = false } = {}) => {
      const range = getScheduleRangeFor(view, dateIso);
      if (!silent) showLoading('Çizelge yükleniyor...');
      try {
        const res = await getScheduleData(range.start, range.end);
        setScheduleLoaded(true);
        setScheduleShifts(res.shifts || {});
        setScheduleAppointments(res.appointments || []);
        scheduleAppointmentsRef.current = res.appointments || [];
        loadWaReminderMeta(res.appointments || []);
      } catch (err) {
        if (!silent) showToast(err.message || 'Çizelge yüklenemedi.', 'error');
      } finally {
        if (!silent) hideLoading();
      }
    },
    [scheduleView, scheduleDate, getScheduleRangeFor, loadWaReminderMeta, showLoading, hideLoading, showToast]
  );

  // Randevu, Cerrahi, Protez ve Orto ekranları aynı randevu / işlem verisinden beslenir: herhangi birinde
  // yapılan değişiklikten sonra diğerleri de yenilenir (çizelge yalnızca bir kez açıldıysa, sessizce).
  const scheduleSyncRef = useRef({ loaded: false, view: 'daily', date: '' });
  scheduleSyncRef.current = { loaded: scheduleLoaded, view: scheduleView, date: scheduleDate };
  const syncLinkedViews = useCallback(
    async ({ schedule = true, takipler = true } = {}) => {
      if (takipler) {
        loadOrto();
        loadCerrahi();
        loadProtez();
      }
      const s = scheduleSyncRef.current;
      if (schedule && s.loaded) await loadSchedule(s.view, s.date, { silent: true });
    },
    [loadOrto, loadCerrahi, loadProtez, loadSchedule]
  );

  // Başka bir cihazda / sekmede randevu değişirse açık ekranlar da kendini yeniler
  useEffect(() => {
    if (!session?.user?.id || !supabase) return undefined;
    let timer = null;
    const channel = supabase
      .channel(`klinik-randevu-sync-${session.user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'randevular' }, () => {
        clearTimeout(timer);
        timer = setTimeout(() => syncLinkedViews(), 1200);
      })
      .subscribe();
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [session?.user?.id, syncLinkedViews]);

  const handleOpenPatientDetail = useCallback(
    async (hastaAdi, { pushUrl = true } = {}) => {
      showLoading('Hasta kartı açılıyor...');
      try {
        const res = await getPatientDetail(hastaAdi);
        setCurrentPatientDetail(res);
        hydrateFilmUrls(res.films || []);
        if (pushUrl) {
          const targetUrl = `/hastalar?hasta=${encodeURIComponent(res.hastaAdi || hastaAdi)}`;
          if (window.location.pathname + window.location.search !== targetUrl) {
            window.history.pushState(null, '', targetUrl);
          }
        }
      } catch (err) {
        showToast(err.message || 'Hasta bilgileri yüklenemedi.', 'error');
      } finally {
        hideLoading();
      }
    },
    [showLoading, hideLoading, hydrateFilmUrls, showToast]
  );

  const currentPatientNameRef = useRef('');
  const filmsLoadedRef = useRef(false);
  const yearMonthRef = useRef({ year, month });
  useEffect(() => {
    currentPatientNameRef.current = currentPatientDetail?.hastaAdi || '';
  }, [currentPatientDetail]);
  // Randevu değişince açık hasta kartı da yenilenir (kronolojik geçmişteki gelecek randevular senkron kalır)
  // Teklif takibi (karar bekleyen hastalar): anasayfa, hasta listesi ve açık hasta kartı birlikte yenilenir.
  const [teklifModal, setTeklifModal] = useState(null); // { mode: 'tekil' | 'toplu', patients: [] }
  const refreshTeklifViews = useCallback(async () => {
    const name = currentPatientNameRef.current;
    await Promise.all([
      loadTodayDashboard({ silent: true }),
      loadPatientsOverview({ silent: true }),
      name
        ? getPatientDetail(name)
            .then((res) => {
              if (currentPatientNameRef.current === name) setCurrentPatientDetail(res);
            })
            .catch(() => {})
        : Promise.resolve(),
    ]);
  }, [loadTodayDashboard, loadPatientsOverview]);
  const openTeklifHaberVer = useCallback((patientsList, mode = 'tekil') => {
    const list = (Array.isArray(patientsList) ? patientsList : [patientsList]).filter(Boolean);
    if (list.length === 0) return;
    setTeklifModal({ mode, patients: list });
  }, []);
  const handleTeklifKarar = useCallback(
    async ({ hasta, durum, tarih, teklifTarihi, redNedeni, planlariOnayla, secenek }) => {
      try {
        // durum null / '' → takibi kaldır (setTeklifKarar mesajı: "Teklif takibi kaldırıldı.")
        const res = await setTeklifKarar({ hasta, durum, tarih, teklifTarihi, redNedeni, planlariOnayla, secenek });
        showToast(`${hasta}: ${res.message}`, 'success');
        await refreshTeklifViews();
      } catch (err) {
        showToast(err?.message || 'Karar kaydedilemedi.', 'error');
      }
    },
    [showToast, refreshTeklifViews]
  );

  const refreshOpenPatientDetail = async () => {
    const name = currentPatientNameRef.current;
    if (name) await handleOpenPatientDetail(name, { pushUrl: false });
  };
  useEffect(() => {
    filmsLoadedRef.current = filmsLoaded;
  }, [filmsLoaded]);
  useEffect(() => {
    yearMonthRef.current = { year, month };
  }, [year, month]);

  const loadPendingFilms = useCallback(async () => {
    try {
      const list = await getPendingFilmInbox();
      setPendingFilms(list);
      if (list.length > 0) hydrateFilmUrls(list, { preferThumb: false });
      return list;
    } catch {
      return [];
    }
  }, [hydrateFilmUrls]);

  // WhatsApp film gelen kutusu yalnızca yöneticiye aittir
  useEffect(() => {
    if (!session || role?.rol !== 'yonetici') {
      setPendingFilms([]);
      return;
    }
    loadPendingFilms();
  }, [session, role, loadPendingFilms]);

  useEffect(() => {
    if (!session?.user?.id || !supabase || role?.rol !== 'yonetici') return undefined;
    const channel = supabase
      .channel(`klinik-wa-films-${session.user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'film_gelen_kutusu' },
        (payload) => {
          const row = payload.new;
          const isZipImport =
            String(row?.storage_path || '').includes('/wa_zip_') ||
            row?.wa_group_name === 'WhatsApp ZIP İçe Aktarım';

          if (payload.eventType === 'INSERT' && row?.durum === 'bekliyor') {
            if (!isZipImport) {
              playNotificationChime();
              const label = row.parsed_name || row.raw_caption || 'Yeni Hasta Filmi';
              showToast(`WhatsApp'tan yeni film geldi: ${label} (Onay bekliyor)`, 'success');
            }
            loadPendingFilms();
            return;
          }

          if (payload.eventType === 'INSERT' && row?.durum === 'otomatik') {
            if (!isZipImport) {
              const hastaAdi = String(row.suggested_patient || row.parsed_name || '').trim();
              if (hastaAdi) {
                showToast(`WhatsApp filmi hastaya eklendi: ${hastaAdi}`, 'success');
              }
              setPatientsLoaded(false);
              loadCerrahi();
              if (filmsLoadedRef.current) loadFilmsList();
              const openName = currentPatientNameRef.current;
              if (
                openName &&
                hastaAdi &&
                openName.toLocaleLowerCase('tr-TR') === hastaAdi.toLocaleLowerCase('tr-TR')
              ) {
                handleOpenPatientDetail(openName, { pushUrl: false });
              }
            }
            return;
          }

          loadPendingFilms();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session?.user?.id, role, loadPendingFilms, loadFilmsList, loadCerrahi, handleOpenPatientDetail, showToast]);

  const handleSwitchTab = useCallback(
    (tabId, { pushUrl = true } = {}) => {
      acilanListeRef.current = '';
      setOdemeIstegi('');
      setActiveTab(tabId);
      if (pushUrl) {
        const targetPath = TAB_TO_PATH[tabId] || '/bugun';
        if (window.location.pathname !== targetPath || window.location.search) {
          window.history.pushState(null, '', targetPath);
        }
      }
      if (tabId === 'bugun') loadTodayDashboard({ silent: true });
      else if (tabId === 'orto') loadOrto();
      else if (tabId === 'cerrahi') loadCerrahi();
      else if (tabId === 'protez') {
        loadCerrahi();
        loadProtez();
      }
      else if (tabId === 'filmler' && !filmsLoaded) loadFilmsList();
      else if (tabId === 'hastalar' && !patientsLoaded) loadPatientsOverview();
      else if (tabId === 'randevu') loadSchedule(scheduleView, scheduleDate);
      else if (tabId === 'notlar' && !notesLoaded) loadNotes();
    },
    [
      filmsLoaded,
      patientsLoaded,
      notesLoaded,
      loadTodayDashboard,
      loadOrto,
      loadCerrahi,
      loadProtez,
      loadFilmsList,
      loadPatientsOverview,
      loadSchedule,
      loadNotes,
      scheduleView,
      scheduleDate,
    ]
  );

  useEffect(() => {
    const onPopState = () => {
      const { tab, hastaParam } = parseRouteFromLocation();
      acilanListeRef.current = '';
      setActiveTab(tab);
      if (tab === 'hastalar') {
        if (!patientsLoaded) loadPatientsOverview();
        if (hastaParam) handleOpenPatientDetail(hastaParam, { pushUrl: false });
        else setCurrentPatientDetail(null);
      } else if (tab === 'filmler' && !filmsLoaded) loadFilmsList();
      else if (tab === 'randevu') loadSchedule(scheduleView, scheduleDate);
      else if (tab === 'notlar' && !notesLoaded) loadNotes();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [
    patientsLoaded,
    filmsLoaded,
    notesLoaded,
    loadPatientsOverview,
    handleOpenPatientDetail,
    loadFilmsList,
    loadSchedule,
    loadNotes,
    scheduleView,
    scheduleDate,
  ]);

  // Doktor hesabı başka hekime ait öğeyi değiştiremez (veritabanı da engeller; burada anlaşılır uyarı verilir).
  const denyIfNotOwn = (doktorId, what = 'kayıt') => {
    if (canWriteDoctorItem(doktorId)) return false;
    showToast(
      doktorId
        ? `Bu ${what} başka bir hekime ait; yalnızca görüntüleyebilirsiniz.`
        : `Hekim atanmamış ${what} üzerinde yalnızca yönetici değişiklik yapabilir.`,
      'error'
    );
    return true;
  };

  const handleCompleteNote = async (n) => {
    if (isDoctor && denyIfNotOwn(n.doktorId, 'not')) return;
    try {
      await deleteNote(n.id);
    } catch (err) {
      showToast(err?.message || 'Not tamamlanamadı.', 'error');
      return;
    }
    const kalan = (todayDashboard?.hatirlatilanNotlar || []).filter((x) => x.id !== n.id);
    setTodayDashboard((d) => d && { ...d, hatirlatilanNotlar: d.hatirlatilanNotlar.filter((x) => x.id !== n.id) });
    if (kalan.length === 0) setNotPenceresi(false);
    showToast('Not tamamlandı ve panodan kaldırıldı!', 'success');
    loadNotes();
    loadTodayDashboard({ silent: true });
  };

  const submitChangeRequest = async ({ record, payload = null, islem }) => {
    showLoading(islem === 'sil' ? 'Silme talebi gönderiliyor...' : 'Değişiklik talebi gönderiliyor...');
    try {
      const res = await createRecordChangeRequest({ record, payload, islem });
      showToast(res.message, 'success');
      refreshChangeRequestCount();
    } catch (err) {
      showToast(err.message || 'Talep gönderilemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleSaveEditRecord = async (payload) => {
    const original = editingRecord;
    setEditingRecord(null);
    if (isDoctor && original) {
      if (denyIfNotOwn(original.doktorId)) return;
      // Geçmiş tarihli kaydı değiştirmek (ya da kaydı geçmişe taşımak) yönetici onayına gider
      if (!isRecordDirectlyEditable(original.tarih) || !isRecordDirectlyEditable(payload?.tarih)) {
        await submitChangeRequest({ record: original, payload, islem: 'guncelle' });
        return;
      }
    }
    showLoading('Kayıt güncelleniyor...');
    try {
      const res = await updateRecord(payload);
      showToast(res.message || 'Kayıt güncellendi.', 'success');
      setPatientsLoaded(false);
      if (payload.baslik) loadCerrahi();
      await loadAppData(year, month);
      if (currentPatientDetail) await handleOpenPatientDetail(currentPatientDetail.hastaAdi);
      if (scheduleLoaded) await loadSchedule(scheduleView, scheduleDate);
      loadTodayDashboard({ silent: true });
    } catch (err) {
      showToast(err.message || 'Kayıt güncellenemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleReviseRecord = async (payload) => {
    const original = editingRecord;
    setEditingRecord(null);
    if (isDoctor && original) {
      if (denyIfNotOwn(original.doktorId)) return;
      if (!isRecordDirectlyEditable(original.tarih)) {
        showToast('Geçmiş tarihli kaydı başka bir işleme dönüştürmek için yöneticiye başvurun.', 'error');
        return;
      }
    }
    showLoading('İşlem dönüştürülüyor...');
    try {
      const res = await reviseRecord(payload);
      showToast(res.message || 'İşlem revize edildi.', 'success');
      setPatientsLoaded(false);
      await loadAppData(year, month);
      if (currentPatientDetail) await handleOpenPatientDetail(currentPatientDetail.hastaAdi);
      if (scheduleLoaded) await loadSchedule(scheduleView, scheduleDate);
      loadTodayDashboard({ silent: true });
    } catch (err) {
      showToast(err.message || 'İşlem revize edilemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleAskDeleteRecord = (rec) => {
    if (isDoctor) {
      if (denyIfNotOwn(rec.doktorId)) return;
      if (!isRecordDirectlyEditable(rec.tarih)) {
        setConfirmState({
          open: true,
          title: 'Silme Talebi Gönder',
          message: `"${rec.hasta} - ${rec.islem}" geçmiş tarihli bir kayıt. Silinmesi için yöneticiye talep gönderilsin mi? Onaylanana kadar kayıt yerinde kalır.`,
          onConfirm: async () => {
            setConfirmState((s) => ({ ...s, open: false }));
            await submitChangeRequest({ record: rec, islem: 'sil' });
          },
        });
        return;
      }
    }
    setConfirmState({
      open: true,
      title: 'Kaydı Sil',
      message: `"${rec.hasta} - ${rec.islem}" kaydını silmek istediğinize emin misiniz?`,
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        showLoading('Kayıt siliniyor...');
        try {
          const res = await deleteRecord(rec.id);
          showToast(res.message || 'Kayıt silindi.', 'success');
          setPatientsLoaded(false);
          await loadAppData(year, month);
          if (scheduleLoaded) await loadSchedule(scheduleView, scheduleDate);
          if (currentPatientDetail) await handleOpenPatientDetail(currentPatientDetail.hastaAdi);
          loadTodayDashboard({ silent: true });
        } catch (err) {
          showToast(err.message || 'Kayıt silinemedi.', 'error');
        } finally {
          hideLoading();
        }
      },
    });
  };

  const handleAskDeleteFilm = (film) => {
    if (isDoctor && denyIfNotOwn(film.doktorId, 'film')) return;
    setConfirmState({
      open: true,
      title: 'Filmi Sil',
      message: `"${film.hasta} - ${film.filmTuru}" filmini silmek istediğinize emin misiniz?`,
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        showLoading('Film siliniyor...');
        try {
          const res = await deleteFilm(film.id, film.storagePath, film.thumbPath);
          setLightboxFilm(null);
          showToast(res.message || 'Film silindi.', 'success');
          setPatientsLoaded(false);
          setFilms((prev) => prev.filter((f) => f.id !== film.id));
          loadCerrahi();
          if (currentPatientDetail) await handleOpenPatientDetail(currentPatientDetail.hastaAdi);
        } catch (err) {
          showToast(err.message || 'Film silinemedi.', 'error');
        } finally {
          hideLoading();
        }
      },
    });
  };

  const handleFilmUpdated = async (updatedFilm) => {
    if (!updatedFilm) return;
    setFilms((prev) => prev.map((f) => (f.id === updatedFilm.id ? updatedFilm : f)));
    setLightboxFilm((prev) => (prev && prev.id === updatedFilm.id ? updatedFilm : prev));
    if (updatedFilm.hasta) {
      setPatients((prev) =>
        prev.some((p) => p.toLocaleLowerCase('tr-TR') === updatedFilm.hasta.toLocaleLowerCase('tr-TR'))
          ? prev
          : [...prev, updatedFilm.hasta].sort((a, b) => a.localeCompare(b, 'tr-TR'))
      );
    }
    setPatientsLoaded(false);
    loadCerrahi();
    if (currentPatientDetail) {
      await handleOpenPatientDetail(currentPatientDetail.hastaAdi);
    }
  };

  const handleAskDeletePatient = (hastaAdi) => {
    if (isDoctor) {
      showToast('Hasta silme işlemini yalnızca yönetici yapabilir.', 'error');
      return;
    }
    setConfirmState({
      open: true,
      title: 'Hastayı Sil',
      message: `"${hastaAdi}" hastasını ve tüm işlem, ödeme, tedavi planı, film ve randevu kayıtlarını silmek istediğinize emin misiniz?`,
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        showLoading('Hasta ve kayıtları siliniyor...');
        try {
          const res = await deletePatient(hastaAdi);
          showToast(res.message || 'Hasta silindi.', res.uyari ? 'error' : 'success');
          setCurrentPatientDetail(null);
          if (window.location.search) window.history.pushState(null, '', '/hastalar');
          setPatientsLoaded(false);
          setFilmsLoaded(false);
          await loadAppData(year, month);
          await loadPatientsOverview();
          loadTodayDashboard({ silent: true });
          if (scheduleLoaded) await loadSchedule(scheduleView, scheduleDate);
        } catch (err) {
          showToast(err.message || 'Hasta silinemedi.', 'error');
        } finally {
          hideLoading();
        }
      },
    });
  };

  // Filmin tam çözünürlüklü imzalı URL'sini getirir (gerekirse yeniden imzalar)
  const ensureFilmUrl = useCallback(
    async (film) => {
      const path = film?.storagePath;
      if (!path) return '';
      if (!isFilmUrlFresh(path)) {
        try {
          await signFilmPaths([path]);
        } catch {
          /* aşağıda önbellekteki/küçük görsel kullanılır */
        }
      }
      return filmUrlCacheRef.current[path] || (film.thumbPath ? filmUrlCacheRef.current[film.thumbPath] : '') || '';
    },
    [isFilmUrlFresh, signFilmPaths]
  );

  const handleOpenLightbox = async (film) => {
    setLightboxFilm(film);
    if (film.storagePath && !isFilmUrlFresh(film.storagePath)) {
      await signFilmPaths([film.storagePath]);
    }
  };

  const handleSaveShift = async (iso, tip, doktorId = '') => {
    if (isDoctor) {
      showToast('Vardiyaları yalnızca yönetici düzenleyebilir.', 'error');
      return;
    }
    showLoading('Vardiya kaydediliyor...');
    try {
      const res = await saveShift(iso, tip, doktorId, '');
      const dKey = doktorId || 'genel';
      setScheduleShifts((prev) => {
        const next = { ...prev, [iso]: { ...(prev[iso] || {}) } };
        if (tip) next[iso][dKey] = { tarih: iso, doktorId, doktorKey: dKey, vardiyaTipi: tip, not: '' };
        else delete next[iso][dKey];
        return next;
      });
      showToast(res.message || 'Vardiya güncellendi.', 'success');
      loadTodayDashboard({ silent: true });
    } catch (err) {
      showToast(err.message || 'Vardiya kaydedilemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleRandevuHastaBagla = async (appt, hasta) => {
    if (isDoctor && denyIfNotOwn(appt.doktorId, 'randevu')) return;
    showLoading('Randevu hastaya bağlanıyor...');
    try {
      await randevuyuHastayaBagla(appt, hasta);
      showToast(`Randevu ${hasta} hastasına bağlandı.`);
      setPatientsLoaded(false);
      loadTodayDashboard({ silent: true });
      await syncLinkedViews();
    } catch (err) {
      showToast(err.message || 'Randevu bağlanamadı.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleSaveAppointment = async (payload) => {
    if (!payload.tarih || !payload.hasta || !payload.islem) {
      showToast('Lütfen tarih, hasta ve işlem alanlarını doldurunuz.', 'error');
      return;
    }
    if (isDoctor && apptModalState.editingAppt && denyIfNotOwn(apptModalState.editingAppt.doktorId, 'randevu')) {
      return;
    }
    // Çakışma varsa form açık kalır: "Vazgeç" denince saat değiştirilebilir
    showLoading('Randevu saati denetleniyor...');
    let cakisanlar;
    try {
      cakisanlar = await findAppointmentConflicts(payload);
    } catch (err) {
      showToast(`Randevu saati denetlenemedi, kaydedilmedi: ${err.message || err}`, 'error');
      return;
    } finally {
      hideLoading();
    }
    if (cakisanlar.length > 0) {
      const liste = cakisanlar
        .map((a) => `${a.hasta} (${[a.baslangicSaati, a.bitisSaati].filter(Boolean).join(' - ')})`)
        .join(', ');
      setConfirmState({
        open: true,
        title: 'Bu saat dolu',
        message: `Seçilen hekimin aynı saatte başka randevusu var: ${liste}. Yine de kaydedilsin mi?`,
        confirmLabel: 'Yine de kaydet',
        onConfirm: async () => {
          setConfirmState((s) => ({ ...s, open: false }));
          await kaydetRandevu(payload);
        },
      });
      return;
    }
    await kaydetRandevu(payload);
  };

  const kaydetRandevu = async (payload) => {
    // Dentin provası / teslim aşaması bu kayıtta tamamlanıyorsa randevu önce tamamlanmadan kaydedilir,
    // ardından "Geldi" ile aynı pencere açılır (teslim edildi mi, laba gidiyor mu, teslim formu, prim)
    const prevDurum = apptModalState.editingAppt?.durum || '';
    const islemMeta = detectProcedureMeta(payload.islem, tarife);
    const tamamlaniyor = payload.durum === 'Tamamlandı' && prevDurum !== 'Tamamlandı';
    // Kesilmiş diş implantlarla birlikte ilerliyorsa "Geldi" penceresinde sorulur
    let birlikteVar = false;
    if (tamamlaniyor) {
      try {
        birlikteVar = (await getBirlikteAdaylari(payload)).disler.length > 0;
      } catch (err) {
        showToast(`Hastanın kayıtları okunamadı, randevu kaydedilmedi: ${err.message || err}`, 'error');
        return;
      }
    }
    const viaArrivalPrompt =
      tamamlaniyor &&
      Boolean(
        birlikteVar ||
          payload.ekIslemler?.length ||
          // Çıkarılan satırlar, işlem kaydı oluşmadan önce silinir
          payload.silinecekler?.length ||
          islemMeta.deliveryFollowUp ||
          islemMeta.isDeliveryStage ||
          dikisSorulur(payload.islem)
      );
    const savePayload = viaArrivalPrompt ? { ...payload, durum: 'Planlandı', labAction: '' } : payload;
    setApptModalState((s) => ({ ...s, open: false }));
    showLoading('Randevu kaydediliyor...');
    try {
      const res = await saveAppointmentWithExtras(savePayload);
      if (res.ekHata) showToast(res.ekHata, 'error');
      else if (!viaArrivalPrompt) showToast(res.message || 'Randevu kaydedildi.', 'success');
      await loadSchedule(scheduleView, scheduleDate);
      setPatientsLoaded(false);
      await loadAppData(year, month);
      loadTodayDashboard({ silent: true });
      await refreshOpenPatientDetail();
      if (viaArrivalPrompt && res?.id) {
        hideLoading();
        await handleAppointmentArrived({ ...savePayload, id: res.id });
      } else if (payload.durum === 'Tamamlandı') {
        await kardesIslemSor({ ...payload, id: res?.id });
      }
    } catch (err) {
      showToast(err.message || 'Randevu kaydedilemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  // Randevuda birden çok işlem varsa biri tamamlanınca ötekiler sırayla sorulur; "Hayır" denen planlı kalır
  const kardesIslemSor = async (appt, sorulan = []) => {
    let sonraki;
    try {
      sonraki = (await getPlanliKardesRandevular(appt)).find((a) => !sorulan.includes(a.id));
    } catch {
      return; // Öteki işlemler çizelgede planlı durur, oradan tamamlanabilir
    }
    if (!sonraki) return;
    setConfirmState({
      open: true,
      title: 'Randevudaki diğer işlem',
      message: `${sonraki.hasta}: "${sonraki.islem}"${sonraki.disNo ? ` (Diş: ${sonraki.disNo})` : ''} da yapıldı mı?`,
      confirmLabel: 'Evet, yapıldı',
      cancelLabel: 'Hayır, planlı kalsın',
      olumlu: true,
      onConfirm: () => {
        setConfirmState((s) => ({ ...s, open: false }));
        handleAppointmentArrived(sonraki);
      },
      onCancel: () => kardesIslemSor(appt, [...sorulan, sonraki.id]),
    });
  };

  const handleMarkNoShow = async (appt) => {
    if (isDoctor && denyIfNotOwn(appt?.doktorId, 'randevu')) return;
    showLoading('Durum güncelleniyor...');
    try {
      // Hasta gelmediyse randevunun bütün işlemleri "Gelmedi" olur
      const kardesler = await getPlanliKardesRandevular(appt);
      const res = await saveAppointment({ ...appt, durum: 'Gelmedi' });
      for (const k of kardesler) await saveAppointment({ ...k, durum: 'Gelmedi' });
      const idler = new Set([appt.id, ...kardesler.map((k) => k.id)]);
      setScheduleAppointments((prev) => prev.map((a) => (idler.has(a.id) ? { ...a, durum: 'Gelmedi' } : a)));
      const undone = res?.undoneRecCount > 0 || res?.labUndo?.deletedCount > 0 || res?.labUndo?.reopenedCount > 0;
      if (undone) {
        setPatientsLoaded(false);
        loadAppData(year, month);
      }
      showToast(
        `${appt.hasta} "Gelmedi" olarak işaretlendi.${undone ? ` ${res.message.replace(/^Randevu güncellendi\.\s*/, '')}` : ''}`,
        'success'
      );
      loadTodayDashboard({ silent: true });
      await refreshOpenPatientDetail();
    } catch (err) {
      showToast(err.message || 'Durum güncellenemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  // Dentin provası randevusu: teslim / laba gidecek mi soruları tamamlanmadan tamamlanamaz
  const arrivalLabAction = arrivalPrompt?.dentin
    ? resolveDentinLabAction(arrivalPrompt.dentin)
    : arrivalPrompt?.labAction || '';
  // RPT seçildiyse hangi aşamanın labdan tekrar geleceği seçilmeden tamamlanamaz
  const arrivalRptError = arrivalPrompt
    ? arrivalPrompt.dentin
      ? getRptStageError(arrivalPrompt.followUpIslem, arrivalPrompt.dentin.labAction)
      : getRptStageError(arrivalPrompt.appt.islem, arrivalPrompt.labAction)
    : '';
  // Protez teslim edildiyse teslim formu sorusu yanıtlanmadan tamamlanamaz
  const arrivalShowTeslimFormu = Boolean(
    arrivalPrompt &&
      (arrivalPrompt.dentin
        ? arrivalPrompt.dentin.teslim === TESLIM_EDILDI
        : arrivalPrompt.isDeliveryStage && !isLabActionNotDelivered(arrivalPrompt.labAction))
  );
  // Teslim / simantasyon / resimantasyonda "Simante edildi mi?" sorusu (Hızlı Ekle ile aynı kural):
  // dentin provasında yalnızca teslim edildiyse, diğerlerinde laba geri gitmediyse sorulur
  const arrivalShowSiman = Boolean(
    arrivalPrompt?.needsSiman &&
      (arrivalPrompt.dentin
        ? arrivalPrompt.dentin.teslim === TESLIM_EDILDI
        : !isLabActionNotDelivered(arrivalPrompt.labAction))
  );
  const arrivalDentinError =
    (arrivalPrompt?.dentin ? getDentinDeliveryError(arrivalPrompt.dentin) : '') ||
    arrivalRptError ||
    (arrivalShowTeslimFormu ? getTeslimFormuError(arrivalPrompt.teslimFormu) : '') ||
    (arrivalShowSiman ? getSimanError(arrivalPrompt.siman) : '') ||
    (arrivalPrompt?.needsCekim ? getCekimError(arrivalPrompt.cekimDoktorId) : '') ||
    (arrivalPrompt?.needsDikis ? getDikisError(arrivalPrompt.dikis) : '') ||
    (arrivalPrompt?.needsBaslik ? getBaslikError(arrivalPrompt.baslik, arrivalPrompt.appt.disNo) : '') ||
    (arrivalPrompt?.birlikteAdaylar.length ? getBirlikteError(arrivalPrompt.birlikte) : '');
  const arrivalPrimless = arrivalPrompt
    ? arrivalPrompt.primless || Boolean(arrivalPrompt.dentin && arrivalPrompt.dentin.teslim !== TESLIM_EDILDI)
    : true;

  const executeAppointmentArrival = async (appt, withPrim, labAction = '') => {
    setArrivalPrompt(null);
    showLoading('İşlem kaydediliyor...');
    try {
      const birlikteli = arrivalPrompt?.birlikteAdaylar.length
        ? { ...appt, not: setBirlikteTag(appt.not, arrivalPrompt.birlikte) }
        : appt;
      const res = await completeAppointmentWithPrim(birlikteli, {
        withPrim,
        labAction,
        teslimFormu: arrivalShowTeslimFormu ? arrivalPrompt?.teslimFormu || '' : '',
        simantasyonDurumu: arrivalShowSiman ? buildSimanText(arrivalPrompt?.siman) : '',
        dikis: arrivalPrompt?.needsDikis ? arrivalPrompt.dikis : null,
        cekimDoktorId: arrivalPrompt?.needsCekim ? arrivalPrompt.cekimDoktorId : '',
        baslik: arrivalPrompt?.needsBaslik ? arrivalPrompt.baslik : null,
      });
      setScheduleAppointments((prev) =>
        prev.map((a) => (a.id === appt.id ? { ...a, durum: 'Tamamlandı' } : a))
      );
      setPatientsLoaded(false);
      await loadAppData(year, month);
      loadTodayDashboard({ silent: true });
      showToast(res.message || 'İşlem kaydedildi.', res.lab?.error || res.dikisHata || res.cekimHata || res.baslikHata || res.birlikteHata ? 'error' : 'success');
      refreshChangeRequestCount();
      await refreshOpenPatientDetail();
      await kardesIslemSor(appt);
    } catch (err) {
      showToast(err.message || 'İşlem kaydedilemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const refreshAfterOrto = async () => {
    ortoDirtyRef.current = false;
    setPatientsLoaded(false);
    loadTodayDashboard({ silent: true });
    await loadAppData(year, month);
    if (currentPatientDetail) await handleOpenPatientDetail(currentPatientDetail.hastaAdi, { pushUrl: false });
    if (activeTab === 'hastalar') await loadPatientsOverview();
    // Cerrahi / Orto ekranından yapılan değişiklik randevu çizelgesine de yansır (sekme açık olmasa da)
    await syncLinkedViews({ takipler: false });
  };

  const handleOrtoRandevu = (item) => {
    const bugun = toIsoDateLocal(new Date());
    setApptModalState({
      open: true,
      editingAppt: null,
      defaultDate: item.sonrakiKontrol > bugun ? item.sonrakiKontrol : bugun,
      defaultStart: '09:00',
      defaultDoktorId: item.doktorId,
      defaultHasta: item.hasta,
      defaultIslem: ortoVarsayilanIslem(item),
      defaultDisNo: ORTO_CENELER.find((c) => c.id === item.cene)?.bolge || '',
    });
  };

  const handleProtezRandevu = (hasta, is) => {
    const t = protezRandevuTaslagi(is, protezData.todayIso);
    setApptModalState({
      open: true,
      editingAppt: null,
      defaultDate: t.tarih,
      defaultStart: '09:00',
      defaultDoktorId: t.doktorId,
      defaultHasta: hasta,
      defaultIslem: t.islem,
      defaultDisNo: t.disNo,
    });
  };

  const ozettenHastaAc = (hastaAdi) => {
    handleSwitchTab('hastalar');
    handleOpenPatientDetail(hastaAdi);
  };

  // Cerrahi ekranlarındaki bütün düğmeler: pencere açanlar, randevu ve onay isteyenler
  const handleCerrahiAction = async (tur, item = null, ek = {}) => {
    // Cerrahi listesinden: gün ve cerrah hazır, hasta ve işlem pencerede seçilir
    if (tur === 'listeRandevu') {
      setApptModalState({
        open: true,
        editingAppt: null,
        defaultDate: ek.tarih,
        defaultStart: '09:00',
        defaultDoktorId: ek.doktorId,
      });
      return;
    }
    if (tur === 'randevu') {
      const t = cerrahiRandevuTaslagi(item, ek.gorev, { todayIso: cerrahiData.todayIso, cerrahId: cerrahiData.cerrahId });
      setApptModalState({
        open: true,
        editingAppt: null,
        defaultDate: t.tarih,
        defaultStart: '09:00',
        defaultDoktorId: t.doktorId,
        defaultHasta: item.hasta,
        defaultIslem: t.islem,
        defaultDisNo: t.disNo,
      });
      return;
    }
    if (tur === 'filmKarar') {
      showLoading('Kaydediliyor...');
      try {
        const res = await setImplantFilmKarari(ek.filmId, ek.karar);
        await loadCerrahi();
        showToast(res.message, 'success');
      } catch (err) {
        showToast(err.message || 'Film kararı kaydedilemedi.', 'error');
      } finally {
        hideLoading();
      }
      return;
    }
    if (tur !== 'kapat' && tur !== 'sil') {
      setCerrahiModal({ tur, item, ...ek });
      return;
    }
    const kapat = tur === 'kapat';
    setConfirmState({
      open: true,
      title: kapat ? 'Cerrahi Takibinden Çıkar' : 'Cerrahi Kartını Kaldır',
      message: kapat
        ? '"' + item.hasta + '" için bugüne kadarki ameliyatların dikiş, kontrol ve üst yapı hatırlatmaları kapatılsın mı? Kayıtlar silinmez; yeni bir ameliyat girilirse takip yeniden başlar.'
        : '"' + item.hasta + '" hastasının cerrahi kartındaki plan ve notlar silinsin mi? İşlem, implant ölçüsü, randevu ve ödeme kayıtları silinmez; ameliyatı olan hasta, kayıtlarından takip edilmeye devam eder.',
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        showLoading('Kaydediliyor...');
        try {
          const res = kapat
            ? await saveCerrahiKart({ hasta: item.hasta, asama: 'bitti' })
            : await deleteCerrahiKart(item.kartId);
          showToast(res.message, 'success');
          await refreshAfterOrto();
        } catch (err) {
          showToast(err.message || 'İşlem yapılamadı.', 'error');
        } finally {
          hideLoading();
        }
      },
    });
  };

  // Ameliyat kaydedilince hastaya verilecek bilgilendirme metni açılır
  const handleAmeliyatSaved = async (hasta, tarih) => {
    const randevu = cerrahiModal?.randevu;
    setCerrahiModal(null);
    await refreshAfterOrto();
    const item = findCerrahiItem((await loadCerrahi())?.items, hasta);
    if (item?.ameliyatlar.length) setCerrahiModal({ tur: 'bilgi', item, tarih });
    if (randevu) await kardesIslemSor(randevu);
  };

  const handleAskRemoveOrtoKart = (item) => {
    setConfirmState({
      open: true,
      title: 'Orto Kartını Kaldır',
      message: `"${item.hasta}" orto takibinden çıkarılsın mı? Hastanın işlem, randevu ve ödeme kayıtları silinmez. Orto işlemi veya randevusu olan hasta, bilgileri silinmiş olarak listeye kendiliğinden geri gelir; takipten çıkarmak için aşamayı "Bitti" ya da "Bıraktı" yapın.`,
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        showLoading('Orto kartı kaldırılıyor...');
        try {
          const res = await deleteOrtoKart(item.id);
          showToast(res.message, 'success');
          await refreshAfterOrto();
        } catch (err) {
          showToast(err.message || 'Orto kartı kaldırılamadı.', 'error');
        } finally {
          hideLoading();
        }
      },
    });
  };

  const handleAppointmentArrived = async (randevu) => {
    if (!randevu) return;
    if (isDoctor && denyIfNotOwn(randevu.doktorId, 'randevu')) return;
    // MacroDental'in serbest metni önce uygulamadaki işleme çevrilir; orto / ameliyat pencereleri buna göre açılır
    const hamMacro = isHamMacrodentalRandevu(randevu, tarife);
    const oneri = hamMacro ? macrodentalIslemOner(randevu.islem, { tarife }) : null;
    const appt = oneri?.islem ? { ...randevu, islem: oneri.islem } : randevu;
    // Orto kartı olan hastada işlem, taksit ve sonraki kontrol tek pencerede girilir
    const ortoItem =
      isAdmin && isOrtoKategori(detectProcedureMeta(appt.islem).kategori)
        ? findOrtoItem(ortoData?.items, appt.hasta)
        : null;
    if (ortoItem) {
      setOrtoSeans({ item: ortoItem, randevu: appt });
      return;
    }
    // Ameliyat randevusunda implantların marka ve ölçüsü de girilir
    if (isAdmin && cerrahiData?.tabloHazir && isAmeliyatRandevusu(appt.islem)) {
      const cerrahiItem =
        findCerrahiItem(cerrahiData.items, appt.hasta) ||
        hesaplaCerrahiDurum({ hasta: appt.hasta, todayIso: cerrahiData.todayIso });
      setCerrahiModal({ tur: 'ameliyat', item: cerrahiItem, randevu: appt });
      return;
    }
    // Ham metinle kayıt açılmaz: işlem seçili gelir, diş ve işlem onaylanıp "Tamamlandı" olarak kaydedilir
    if (hamMacro) {
      setApptModalState({ open: true, editingAppt: randevu, defaultDurum: 'Tamamlandı' });
      return;
    }
    // Prim kararı güncel tarifeden verilir. Bellekteki tarife boşsa (veriler yüklenmeden / yükleme
    // hatasında) varsayılan tarifenin 0 ₺ primine düşülüp randevu sessizce primsiz tamamlanıyordu.
    let tarifeNow = tarife;
    try {
      tarifeNow = await ensureDefaultTarife();
      setTarife(tarifeNow);
    } catch {
      if (!tarife.length) {
        showToast('Prim listesi okunamadı; prim hesaplanamadığı için randevu tamamlanmadı. Tekrar deneyin.', 'error');
        return;
      }
    }
    // Dentin provasında prim, teslim edildiyse otomatik eklenen teslim kaydına işlenir
    const followUpIslem = getDeliveryFollowUpIslem(appt.islem);
    const rawUnit = getToothBasedUnitPrim(
      followUpIslem || appt.islem,
      appt.disNo,
      getSelectedToothCount(appt.disNo) || 1,
      tarifeNow
    );
    const donemPrimsiz = hekimPrimsizDonemde(doctors, appt.doktorId, appt.tarih);
    const needsLabQuestion = hasLabAutomation(appt.islem);
    // Teslim aşamasında teslim formu sorulacağı için pencere her zaman açılır
    const apptMeta = detectProcedureMeta(appt.islem, tarifeNow);
    const isDeliveryStage = !followUpIslem && apptMeta.isDeliveryStage;
    // Teslim / simantasyon / resimantasyonda siman sorusu sorulacağı için pencere açılır
    const needsSiman = Boolean(apptMeta.needsSimanQuestion);

    if (isKanalUstuDolguProcedure(appt.islem)) {
      showLoading('Kanal tedavisi uygunluğu kontrol ediliyor...');
      let evalRes = null;
      try {
        evalRes = await checkKanalUstuDolguEligibility(appt.hasta, appt.disNo);
      } catch (err) {
        hideLoading();
        showToast(err.message || 'Kanal tedavisi kayıtları kontrol edilemedi.', 'error');
        return;
      }
      hideLoading();

      const toothErr = getKanalUstuDolguValidationError(evalRes, { allowMixedPrim: true });
      if (toothErr) {
        showToast(toothErr, 'error');
        return;
      }
      if (evalRes.primBlocked) {
        executeAppointmentArrival(appt, false);
        return;
      }
      if (evalRes.isMixedPrimEligibility && !hasPrimsizTag(appt.not) && !donemPrimsiz && rawUnit > 0) {
        showToast(getKanalUstuDolguValidationError(evalRes, { allowMixedPrim: false }), 'error');
        return;
      }
    }

    const primless = hasPrimsizTag(appt.not) || donemPrimsiz || rawUnit === 0;
    const needsDikis = dikisSorulur(appt.islem);
    if (primless && !needsLabQuestion && !isDeliveryStage && !needsSiman && !needsDikis) {
      executeAppointmentArrival(appt, false);
      return;
    }
    // Kesilmiş diş implantlarla birlikte mi ilerliyor? (yalnızca ilgili implant üstü adımlarda sorgulanır)
    let birlikte;
    try {
      birlikte = await getBirlikteAdaylari(appt);
    } catch (err) {
      showToast(`Hastanın kayıtları okunamadı, randevu tamamlanmadı: ${err.message || err}`, 'error');
      return;
    }
    setArrivalPrompt({
      appt,
      birlikteAdaylar: birlikte.disler,
      birlikte: birlikte.varsayilan,
      unitPrim: primless ? 0 : rawUnit,
      primless,
      donemPrimsiz: donemPrimsiz && rawUnit > 0,
      labAction: needsLabQuestion ? 'done' : '',
      followUpIslem,
      dentin: followUpIslem ? { teslim: '', labAction: '' } : null,
      isDeliveryStage,
      teslimFormu: '',
      needsSiman,
      siman: { ...EMPTY_SIMAN },
      needsDikis,
      dikis: EMPTY_DIKIS,
      needsCekim: cekimSorulur(appt.islem),
      cekimDoktorId: '',
      // İmplant satırına yalnızca yönetici yazabilir (veritabanı yetkisi)
      needsBaslik: isAdmin && baslikSorulur(appt.islem),
      baslik: EMPTY_BASLIK,
    });
  };

  const handleAskDeleteAppt = (appt) => {
    if (isDoctor && denyIfNotOwn(appt.doktorId, 'randevu')) return;
    setConfirmState({
      open: true,
      title: 'Randevuyu Sil',
      message:
        appt.durum === 'Tamamlandı'
          ? `"${appt.hasta} (${appt.baslangicSaati})" randevusunu silmek istiyor musunuz? Bu randevudan oluşan işlem kaydı da rapordan silinecek.`
          : `"${appt.hasta} (${appt.baslangicSaati})" randevusunu silmek istiyor musunuz?`,
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        showLoading('Randevu siliniyor...');
        try {
          const res = await deleteAppointment(appt.id);
          showToast(res?.message || 'Randevu silindi.', 'success');
          await loadSchedule(scheduleView, scheduleDate);
          setPatientsLoaded(false);
          await loadAppData(year, month);
          loadTodayDashboard({ silent: true });
          await refreshOpenPatientDetail();
        } catch (err) {
          showToast(err.message || 'Randevu silinemedi.', 'error');
        } finally {
          hideLoading();
        }
      },
    });
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    clearCurrentRole();
    setRole(null);
    setSession(null);
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-9 h-9 border-4 border-teal-100 border-t-teal-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (!session || isPasswordRecovery) {
    return (
      <>
        <LoginScreen
          initialMode={isPasswordRecovery ? 'update-password' : 'login'}
          recoveryReady={Boolean(session && isPasswordRecovery)}
          onRecoveryComplete={() => {
            setIsPasswordRecovery(false);
            if (window.location.pathname === '/sifre-sifirla' || window.location.hash) {
              window.history.replaceState(null, '', '/bugun');
            }
          }}
          onCancelRecovery={() => {
            setIsPasswordRecovery(false);
            if (window.location.pathname === '/sifre-sifirla' || window.location.hash) {
              window.history.replaceState(null, '', '/');
            }
          }}
        />
        <UpdateModal
          open={updateModalOpen && Boolean(updateInfo)}
          updateInfo={updateInfo}
          onClose={() => setUpdateModalOpen(false)}
          showToast={showToast}
        />
        <ToastContainer toasts={toasts} />
      </>
    );
  }

  if (!role) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4 px-4 text-center">
        {roleError ? (
          <>
            <p className="text-sm text-rose-700 font-semibold max-w-md">{roleError}</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
              >
                Tekrar Dene
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-sm font-semibold"
              >
                Çıkış Yap
              </button>
            </div>
          </>
        ) : (
          <div className="w-9 h-9 border-4 border-teal-100 border-t-teal-600 rounded-full animate-spin" />
        )}
      </div>
    );
  }

  if (role.rol === 'pasif') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 max-w-md w-full p-6 text-center space-y-3">
          <h2 className="text-lg font-bold text-slate-900">Hesabınızın erişimi kapalı</h2>
          <p className="text-sm text-slate-600">
            Bu giriş hesabı klinik yöneticisi tarafından devre dışı bırakılmış. Erişim için yöneticiyle iletişime geçin.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold"
          >
            Çıkış Yap
          </button>
        </div>
      </div>
    );
  }

  const odemeAlAc = () => {
    setOdemeAlAcik(true);
    // Bakiyeler başka ekranda değişmiş olabilir; liste her açılışta tazelenir
    loadPatientsOverview({ silent: true });
  };
  // Doktor yetkisi dışındaki bir sekme adresiyle gelinirse Bugün gösterilir
  const visibleTab = isDoctor && !DOCTOR_TABS.includes(activeTab) ? 'bugun' : activeTab;

  return (
    <RoleContext.Provider value={buildRoleValue(role)}>
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800 pb-20 sm:pb-8">
      <SvgDefs />

      <HeaderNav
        activeTab={HASTA_LISTELERI.includes(visibleTab) ? 'hastalar' : FINANS_SEKMELERI.includes(visibleTab) ? 'finans' : visibleTab}
        onSwitchTab={(id) => handleSwitchTab(id)}
        allowedTabs={isDoctor ? DOCTOR_TABS : null}
        tabLabelOverrides={isDoctor ? DOCTOR_TAB_LABELS : null}
        roleLabel={isDoctor ? 'Doktor Hesabı' : ''}
        gelenMesajSayisi={isAdmin ? gelenKutusu.gruplar.length : 0}
        onOpenGelenMesajlar={gelenMesajlariAc}
        changeRequestCount={changeRequestCount}
        onOpenChangeRequests={() => setChangeRequestsOpen(true)}
        pendingFilmsCount={pendingFilms.length}
        onOpenPendingFilms={isAdmin ? () => setPendingModalOpen(true) : undefined}
        onOpenBackup={isAdmin ? () => setBackupModalOpen(true) : undefined}
        onOpenChangePassword={() => setChangePasswordOpen(true)}
        showUpdateButton={isNativeUpdatable()}
        hasUpdateAvailable={Boolean(updateInfo?.hasUpdate)}
        onCheckUpdate={handleManualCheckUpdate}
        onSignOut={handleSignOut}
        uiZoom={uiZoom}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onZoomReset={handleZoomReset}
      />

      <main className="flex-1 max-w-[2200px] w-full mx-auto px-3 sm:px-5 xl:px-6 py-3 sm:py-5">
        <Suspense
          fallback={
            <div className="flex justify-center py-16">
              <div className="w-9 h-9 border-4 border-teal-100 border-t-teal-600 rounded-full animate-spin" />
            </div>
          }
        >
        {visibleTab === 'bugun' && (
          <TodayTab
            dashboardData={todayDashboard}
            gelenKutusu={gelenKutusu}
            onOpenGelenMesajlar={isAdmin ? gelenMesajlariAc : undefined}
            onOpenTahsilatlar={() => {
              setTahsilatAyi('');
              handleSwitchTab('finans');
            }}
            loading={todayDashboardLoading}
            onRefresh={() => loadTodayDashboard({ silent: false })}
            onSwitchTab={(t) => handleSwitchTab(t)}
            onOpenPatient={ozettenHastaAc}
            onOpenApptModal={(opts) => setApptModalState({ open: true, ...opts })}
            onAppointmentArrived={handleAppointmentArrived}
            onMarkNoShow={handleMarkNoShow}
            onCompleteNote={handleCompleteNote}
            onMarkLabSent={async (lab) => {
              if (isDoctor && denyIfNotOwn(lab.doktorId, 'lab işi')) return;
              try {
                const res = await markLabGitti(lab.id, { tarih: toIsoDateLocal(new Date()) });
                loadTodayDashboard({ silent: true });
                const msg =
                  res?.beklenen?.length > 0
                    ? `${lab.hasta} işi laba verildi, beklenen aşama Labdan Beklenen'e eklendi.`
                    : `${lab.hasta} işi laba verildi.`;
                showToast(msg, 'success');
              } catch (err) {
                showToast(err?.message || 'İşlem başarısız oldu.', 'error');
              }
            }}
            onMarkLabArrived={async (lab) => {
              if (isDoctor && denyIfNotOwn(lab.doktorId, 'lab işi')) return;
              try {
                await markLabGeldi(lab.id, { tarih: toIsoDateLocal(new Date()) });
                loadTodayDashboard({ silent: true });
                showToast(`${lab.hasta} lab işi geldi olarak işaretlendi.`, 'success');
              } catch (err) {
                showToast(err?.message || 'İşlem başarısız oldu.', 'error');
              }
            }}
            onTeklifHaberVer={(item) => openTeklifHaberVer(item, 'tekil')}
            onTeklifKarar={handleTeklifKarar}
            odemeHastalari={odemeHastalari}
            cerrahiData={cerrahiData}
            protezListe={protezListe}
            protezKlinikAdi={protezData?.klinikAdi}
            ortoData={ortoData}
            onCerrahiAction={handleCerrahiAction}
            onProtezRandevu={handleProtezRandevu}
            onOrtoRandevu={handleOrtoRandevu}
          />
        )}

        {(HASTA_LISTELERI.includes(visibleTab) || (visibleTab === 'hastalar' && !currentPatientDetail)) && (
          <div className="mb-3 flex gap-1 border-b border-slate-200 no-print overflow-x-auto">
            {HASTA_ALT_SEKMELERI.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={visibleTab === id}
                onClick={() => {
                  setCurrentPatientDetail(null);
                  handleSwitchTab(id);
                }}
                className={`px-3.5 py-2 text-sm font-semibold transition flex items-center gap-1.5 rounded-t-lg whitespace-nowrap ${
                  visibleTab === id ? 'tab-active' : 'text-slate-600 hover:text-teal-700'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </div>
        )}

        {visibleTab === 'orto' && (
          <OrtoTab
            ortoData={ortoData}
            error={ortoError}
            loading={ortoLoading}
            doctors={doctors}
            onRefresh={loadOrto}
            patientsOverview={patientsOverview}
            showToast={showToast}
            onOpenPatient={(hastaAdi) => {
              handleSwitchTab('hastalar');
              acilanListeRef.current = 'orto';
              handleOpenPatientDetail(hastaAdi);
            }}
            onNewKart={(hasta, item = null) => setOrtoKart({ open: true, item, hasta: hasta || '' })}
            onRandevu={handleOrtoRandevu}
            onSeans={(item) => setOrtoSeans({ item, randevu: null })}
          />
        )}

        {visibleTab === 'cerrahi' && (
          <CerrahiTab
            cerrahiData={cerrahiData}
            error={cerrahiError}
            loading={cerrahiLoading}
            onRefresh={loadCerrahi}
            patientsOverview={patientsOverview}
            doctors={doctors}
            showToast={showToast}
            onOpenPatient={(hastaAdi) => {
              handleSwitchTab('hastalar');
              acilanListeRef.current = 'cerrahi';
              handleOpenPatientDetail(hastaAdi);
            }}
            onAction={handleCerrahiAction}
          />
        )}

        {visibleTab === 'protez' && (
          <ProtezTab
            liste={protezListe}
            klinikAdi={protezData?.klinikAdi}
            error={protezError || (cerrahiData ? '' : cerrahiError)}
            loading={protezLoading}
            onRefresh={() => {
              loadCerrahi();
              loadProtez();
            }}
            patientsOverview={patientsOverview}
            doctors={doctors}
            showToast={showToast}
            onOpenPatient={(hastaAdi) => {
              handleSwitchTab('hastalar');
              acilanListeRef.current = 'protez';
              handleOpenPatientDetail(hastaAdi);
            }}
            onRandevu={handleProtezRandevu}
          />
        )}

        {FINANS_SEKMELERI.includes(visibleTab) && isAdmin && (
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:border-b sm:border-slate-200 no-print">
            <div className="flex gap-1 border-b border-slate-200 sm:border-b-0 overflow-x-auto">
              {FINANS_ALT_SEKMELERI.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={visibleTab === id}
                  onClick={() => handleSwitchTab(id)}
                  className={`min-h-11 sm:min-h-0 px-3.5 py-2 text-sm font-semibold transition flex items-center gap-1.5 rounded-t-lg whitespace-nowrap ${
                    visibleTab === id ? 'tab-active' : 'text-slate-600 hover:text-teal-700'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              ))}
            </div>
            {visibleTab !== 'tarife' && (
              <button
                type="button"
                onClick={odemeAlAc}
                className="inline-flex items-center justify-center gap-1.5 min-h-11 sm:min-h-0 sm:mb-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold whitespace-nowrap transition w-full sm:w-auto"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Ödeme Al
              </button>
            )}
          </div>
        )}

        {visibleTab === 'finans' && isAdmin && (
          <TahsilatlarTab
            ay={tahsilatAyi}
            onAy={setTahsilatAyi}
            onOdemeAl={odemeAlAc}
            onOpenPatient={(hastaAdi) => {
              handleSwitchTab('hastalar');
              acilanListeRef.current = 'finans';
              handleOpenPatientDetail(hastaAdi);
            }}
          />
        )}

        {visibleTab === 'borclar' && isAdmin && (
          <BorclarTab
            onOpenPatient={(hastaAdi) => {
              handleSwitchTab('hastalar');
              acilanListeRef.current = 'borclar';
              handleOpenPatientDetail(hastaAdi);
            }}
            onHastaDegisti={() => setPatientsLoaded(false)}
            showToast={showToast}
          />
        )}

        {visibleTab === 'primler' && isAdmin && (
          <PrimlerTab
            gorunum={primGorunumu}
            onGorunum={setPrimGorunumu}
            doctors={doctors}
            refreshKey={doctorsRefreshKey}
            onEditRecord={(rec) => setEditingRecord(rec)}
            onDegisti={async () => {
              setPatientsLoaded(false);
              await loadAppData(year, month);
              loadTodayDashboard({ silent: true });
            }}
            showToast={showToast}
            onOpenPatient={(hastaAdi) => {
              handleSwitchTab('hastalar');
              acilanListeRef.current = 'primler';
              handleOpenPatientDetail(hastaAdi);
            }}
          />
        )}

        {visibleTab === 'uzmanlar' && isAdmin && (
          <UzmanlarTab
            hafta={uzmanHaftasi}
            onHafta={setUzmanHaftasi}
            doctors={doctors}
            refreshKey={doctorsRefreshKey}
            onOpenPatient={(hastaAdi) => {
              handleSwitchTab('hastalar');
              acilanListeRef.current = 'uzmanlar';
              handleOpenPatientDetail(hastaAdi);
            }}
          />
        )}

        {visibleTab === 'eksik' && (
          <EksikBilgilerTab
            doctors={doctors}
            showToast={showToast}
            onChanged={() => {
              setPatientsLoaded(false);
              // Son satır, Tüm Hastalar'a geçildikten sonra kaydolduysa açık liste yenilenir.
              if (window.location.pathname === TAB_TO_PATH.hastalar) loadPatientsOverview({ silent: true });
            }}
            onOpenPatient={(hastaAdi) => {
              handleSwitchTab('hastalar');
              acilanListeRef.current = 'eksik';
              handleOpenPatientDetail(hastaAdi);
            }}
          />
        )}

        {visibleTab === 'ekle' && (
          <QuickAddTab
            tarife={tarife}
            doctors={doctors}
            patients={patients}
            prefill={quickAddPrefill}
            onClearPrefill={() => setQuickAddPrefill(null)}
            onSaved={async () => {
              setPatientsLoaded(false);
              await loadAppData(year, month);
              loadTodayDashboard({ silent: true });
              refreshChangeRequestCount();
            }}
            showLoading={showLoading}
            hideLoading={hideLoading}
            showToast={showToast}
          />
        )}

        {visibleTab === 'doktorlar' && (
          <DoctorsTab
            year={year}
            month={month}
            doctors={doctors}
            refreshKey={doctorsRefreshKey}
            onDoctorsChanged={refreshDoctors}
            onOpenPatient={(hastaAdi) => {
              handleSwitchTab('hastalar');
              handleOpenPatientDetail(hastaAdi);
            }}
            onEditRecord={(rec) => setEditingRecord(rec)}
            onDeleteRecord={handleAskDeleteRecord}
            showLoading={showLoading}
            hideLoading={hideLoading}
            showToast={showToast}
          />
        )}

        {visibleTab === 'hastalar' && (
          <PatientsTab
            gelenKutusu={gelenKutusu}
            odemeIstegi={odemeIstegi}
            onOdemeIstegiBitti={() => setOdemeIstegi('')}
            patientsOverview={patientsOverview}
            patientsLoaded={patientsLoaded}
            currentPatientDetail={currentPatientDetail}
            filmUrlCache={filmUrlCache}
            tarife={tarife}
            doctors={doctors}
            patients={patients}
            onOpenPatientDetail={(name) => handleOpenPatientDetail(name)}
            onClosePatientDetail={() => {
              setCurrentPatientDetail(null);
              if (acilanListeRef.current) {
                handleSwitchTab(acilanListeRef.current);
                return;
              }
              if (window.location.search) window.history.pushState(null, '', '/hastalar');
              if (!patientsLoaded) loadPatientsOverview();
            }}
            ortoData={ortoData}
            onOrtoKart={(hasta, item = null) => setOrtoKart({ open: true, item, hasta })}
            onOrtoRemove={handleAskRemoveOrtoKart}
            onOrtoRandevu={handleOrtoRandevu}
            onOrtoSeans={(item) => setOrtoSeans({ item, randevu: null })}
            onOrtoDegisti={refreshAfterOrto}
            cerrahiData={cerrahiData}
            onCerrahiAction={handleCerrahiAction}
            onRefreshOverview={loadPatientsOverview}
            onTeklifHaberVer={openTeklifHaberVer}
            onTeklifKarar={handleTeklifKarar}
            onTeklifDegisti={refreshTeklifViews}
            onEditRecord={(rec) => setEditingRecord(rec)}
            onDeleteRecord={handleAskDeleteRecord}
            onOpenLightbox={handleOpenLightbox}
            onEnsureFilmUrl={ensureFilmUrl}
            onEditFilm={(film) => setEditingFilm(film)}
            onDeleteFilm={handleAskDeleteFilm}
            onOpenToothModal={(num) => setToothModalNum(num)}
            planCompleteRequest={planCompleteRequest}
            onPlanCompleteRequestHandled={() => setPlanCompleteRequest(null)}
            onPatientFilmUploaded={async (newFilm, previewDataUrl) => {
              if (newFilm && previewDataUrl) {
                setFilmUrlCache((p) => ({ ...p, [newFilm.storagePath]: previewDataUrl }));
              }
              setFilmsLoaded(false);
              setPatientsLoaded(false);
              loadCerrahi();
              if (currentPatientDetail) await handleOpenPatientDetail(currentPatientDetail.hastaAdi);
            }}
            onPatientRecordAdded={async () => {
              setPatientsLoaded(false);
              await loadAppData(year, month);
              if (currentPatientDetail) await handleOpenPatientDetail(currentPatientDetail.hastaAdi);
              loadTodayDashboard({ silent: true });
            }}
            onPatientPaymentsChanged={async () => {
              await Promise.all([
                loadPatientsOverview(),
                currentPatientDetail
                  ? handleOpenPatientDetail(currentPatientDetail.hastaAdi, { pushUrl: false })
                  : Promise.resolve(),
              ]);
              getAppData(year, month)
                .then((res) => setPayments(res.payments || []))
                .catch(() => {});
              loadTodayDashboard({ silent: true });
            }}
            onDeletePatient={handleAskDeletePatient}
            onOpenApptModal={(opts) => setApptModalState({ open: true, ...opts })}
            onAppointmentArrived={handleAppointmentArrived}
            onMarkNoShow={handleMarkNoShow}
            onDeleteAppt={handleAskDeleteAppt}
            showLoading={showLoading}
            hideLoading={hideLoading}
            showToast={showToast}
          />
        )}

        {visibleTab === 'randevu' && (
          <ScheduleTab
            scheduleView={scheduleView}
            scheduleDate={scheduleDate}
            shifts={scheduleShifts}
            appointments={scheduleAppointments}
            doctors={doctors}
            patients={patients}
            onHastaBagla={handleRandevuHastaBagla}
            onChangeView={(v) => {
              setScheduleView(v);
              loadSchedule(v, scheduleDate);
            }}
            onNavigate={(delta) => {
              const dt = parseIsoDateLocal(scheduleDate);
              let nextIso = scheduleDate;
              if (scheduleView === 'daily') nextIso = addDaysIso(scheduleDate, delta);
              else if (scheduleView === 'weekly') nextIso = addDaysIso(getMondayOfWeek(scheduleDate), delta * 7);
              else {
                dt.setMonth(dt.getMonth() + delta);
                nextIso = toIsoDateLocal(new Date(dt.getFullYear(), dt.getMonth(), 1));
              }
              setScheduleDate(nextIso);
              loadSchedule(scheduleView, nextIso);
            }}
            onGoToday={() => {
              const t = toIsoDateLocal(new Date());
              setScheduleDate(t);
              loadSchedule(scheduleView, t);
            }}
            onJumpToDaily={(iso) => {
              setScheduleView('daily');
              setScheduleDate(iso);
              loadSchedule('daily', iso);
            }}
            onSaveShift={handleSaveShift}
            onOpenApptModal={(opts) => setApptModalState({ open: true, ...opts })}
            onMarkNoShow={handleMarkNoShow}
            onAppointmentArrived={handleAppointmentArrived}
            onDeleteAppt={handleAskDeleteAppt}
            onOpenPatient={(hastaAdi) => {
              handleSwitchTab('hastalar');
              handleOpenPatientDetail(hastaAdi);
            }}
            waReminderSummary={waReminderSummary}
            waReminderStatusByAppt={waReminderStatusByAppt}
            onOpenWaReminders={
              isAdmin
                ? () => {
                    setWaRemindersTab('yaklasan');
                    setWaRemindersOpen(true);
                  }
                : undefined
            }
          />
        )}

        {visibleTab === 'rapor' && (
          <ReportTab
            year={year}
            month={month}
            records={records}
            payments={payments}
            doctors={doctors}
            onPeriodChange={(y, m) => loadAppData(y, m)}
            onEditRecord={(rec) => setEditingRecord(rec)}
            onDeleteRecord={handleAskDeleteRecord}
            onOpenPatient={(hastaAdi) => {
              handleSwitchTab('hastalar');
              handleOpenPatientDetail(hastaAdi);
            }}
            showToast={showToast}
          />
        )}

        {visibleTab === 'filmler' && (
          <FilmsTab
            isActive={visibleTab === 'filmler'}
            patients={patients}
            doctors={doctors}
            films={films}
            filmUrlCache={filmUrlCache}
            pendingFilmsCount={pendingFilms.length}
            onOpenPendingFilms={() => setPendingModalOpen(true)}
            onOpenZipImport={() => setZipImportModalOpen(true)}
            onHydrateVisibleFilms={handleHydrateVisibleFilms}
            onFilmUploaded={(newFilm, previewDataUrl) => {
              if (newFilm && previewDataUrl) {
                setFilmUrlCache((p) => ({ ...p, [newFilm.storagePath]: previewDataUrl }));
              }
              loadFilmsList();
              loadCerrahi();
              setPatientsLoaded(false);
            }}
            onOpenLightbox={handleOpenLightbox}
            onEditFilm={(film) => setEditingFilm(film)}
            onDeleteFilm={handleAskDeleteFilm}
            showLoading={showLoading}
            hideLoading={hideLoading}
            showToast={showToast}
          />
        )}

        {visibleTab === 'lab' && (
          <LabTab
            patients={patients}
            doctors={doctors}
            showLoading={showLoading}
            hideLoading={hideLoading}
            showToast={showToast}
            onChanged={() => loadTodayDashboard({ silent: true })}
            onOpenLabWhatsApp={
              isAdmin
                ? () => {
                    setWaRemindersTab('lab');
                    setWaRemindersOpen(true);
                  }
                : undefined
            }
          />
        )}

        {visibleTab === 'recete' && (
          <ReceteTab
            patients={patients}
            doctors={doctors}
            onPatientMutated={() => {
              setPatientsLoaded(false);
            }}
            showLoading={showLoading}
            hideLoading={hideLoading}
            showToast={showToast}
          />
        )}

        {visibleTab === 'notlar' && (
          <NotesTab
            notes={notes}
            notesLoaded={notesLoaded}
            doctors={doctors}
            onRefreshNotes={loadNotes}
            showLoading={showLoading}
            hideLoading={hideLoading}
            showToast={showToast}
          />
        )}

        {visibleTab === 'tarife' && (
          <TariffTab
            tarife={tarife}
            onTariffUpdated={(next) => setTarife(next || [])}
            showLoading={showLoading}
            hideLoading={hideLoading}
            showToast={showToast}
          />
        )}
        </Suspense>
      </main>

      {odemeAlAcik && (
        <OdemeAlModal
          hastalar={patientsOverview}
          yuklendi={patientsLoaded}
          onClose={() => setOdemeAlAcik(false)}
          onSec={(hastaAdi) => {
            const geldigiSekme = visibleTab;
            setOdemeAlAcik(false);
            handleSwitchTab('hastalar');
            acilanListeRef.current = geldigiSekme;
            setOdemeIstegi(hastaAdi);
            handleOpenPatientDetail(hastaAdi);
          }}
        />
      )}

      <EditRecordModal
        record={editingRecord}
        tarife={tarife}
        doctors={doctors}
        isAdmin={isAdmin}
        onClose={() => setEditingRecord(null)}
        onSave={handleSaveEditRecord}
        onRevise={handleReviseRecord}
      />

      <AppointmentModal
        open={apptModalState.open}
        editingAppt={apptModalState.editingAppt}
        defaultDate={apptModalState.defaultDate || scheduleDate}
        defaultStart={apptModalState.defaultStart || '09:00'}
        defaultDoktorId={apptModalState.defaultDoktorId || ''}
        defaultHasta={apptModalState.defaultHasta || ''}
        defaultIslem={apptModalState.defaultIslem || ''}
        defaultDisNo={apptModalState.defaultDisNo || ''}
        defaultDurum={apptModalState.defaultDurum || ''}
        tarife={tarife}
        doctors={doctors}
        patients={patients}
        cerrahiItems={cerrahiData?.items}
        onClose={() => setApptModalState((s) => ({ ...s, open: false }))}
        onSave={handleSaveAppointment}
      />

      <OrtoKartModal
        open={ortoKart.open}
        item={ortoKart.item}
        hasta={ortoKart.hasta}
        ortoItems={(ortoData?.items || []).filter((i) => !i.otomatik)}
        patients={patients}
        doctors={doctors}
        onClose={() => {
          setOrtoKart({ open: false, item: null, hasta: '' });
          if (ortoDirtyRef.current) refreshAfterOrto();
        }}
        onSaved={({ keepOpen }) => {
          if (keepOpen) {
            // Dosyalar peş peşe girilirken yükleme perdesi araya girmesin; tam yenileme kapanışta
            ortoDirtyRef.current = true;
            loadOrto();
            return;
          }
          setOrtoKart({ open: false, item: null, hasta: '' });
          refreshAfterOrto();
        }}
        showToast={showToast}
      />

      <OrtoSeansModal
        item={ortoSeans.item}
        randevu={ortoSeans.randevu}
        donemHazir={ortoData?.donemHazir}
        onClose={() => setOrtoSeans({ item: null, randevu: null })}
        onSaved={async () => {
          const { randevu } = ortoSeans;
          await refreshAfterOrto();
          if (randevu) await kardesIslemSor(randevu);
        }}
        showToast={showToast}
      />

      <CerrahiModals
        acik={cerrahiModal}
        cerrahiData={cerrahiData}
        tarife={tarife}
        patients={patients}
        doctors={doctors}
        onClose={() => setCerrahiModal(null)}
        onSaved={refreshAfterOrto}
        onListeYenile={loadCerrahi}
        onAmeliyatSaved={handleAmeliyatSaved}
        showToast={showToast}
      />

      <ToothDetailModal
        toothNum={toothModalNum}
        patientDetail={currentPatientDetail}
        implantlar={findCerrahiItem(cerrahiData?.items, currentPatientDetail?.hastaAdi)?.implantlar}
        doctors={doctors}
        filmUrlCache={filmUrlCache}
        onClose={() => setToothModalNum(null)}
        onEditRecord={(rec) => {
          setToothModalNum(null);
          setEditingRecord(rec);
        }}
        onDeleteRecord={(rec) => {
          setToothModalNum(null);
          handleAskDeleteRecord(rec);
        }}
        onOpenLightbox={handleOpenLightbox}
        onCompletePlan={(plan, disNo) => {
          setToothModalNum(null);
          setPlanCompleteRequest({ plan, disNo });
        }}
      />

      <LightboxModal
        film={lightboxFilm}
        imageUrl={
          lightboxFilm
            ? filmUrlCache[lightboxFilm.storagePath] || filmUrlCache[lightboxFilm.thumbPath] || ''
            : ''
        }
        onEnsureFilmUrl={ensureFilmUrl}
        onClose={() => setLightboxFilm(null)}
        onEdit={(film) => setEditingFilm(film)}
        onDelete={handleAskDeleteFilm}
      />

      <EditFilmModal
        film={editingFilm}
        imageUrl={
          editingFilm
            ? filmUrlCache[editingFilm.thumbPath || editingFilm.storagePath] ||
              filmUrlCache[editingFilm.storagePath] ||
              ''
            : ''
        }
        patients={patients}
        doctors={doctors}
        onClose={() => setEditingFilm(null)}
        onSaved={handleFilmUpdated}
        showLoading={showLoading}
        hideLoading={hideLoading}
        showToast={showToast}
      />

      <BackupModal
        open={backupModalOpen}
        onClose={() => setBackupModalOpen(false)}
        onRestored={async () => {
          await loadAppData(year, month);
          setPatientsLoaded(false);
          setFilmsLoaded(false);
          loadTodayDashboard({ silent: true });
        }}
        showLoading={showLoading}
        hideLoading={hideLoading}
        showToast={showToast}
      />

      <ChangePasswordModal
        open={changePasswordOpen}
        userEmail={session?.user?.email || ''}
        onClose={() => setChangePasswordOpen(false)}
        showToast={showToast}
      />

      <PendingFilmsModal
        open={pendingModalOpen}
        pendingFilms={pendingFilms}
        filmUrlCache={filmUrlCache}
        patients={patients}
        doctors={doctors}
        onClose={() => setPendingModalOpen(false)}
        onApproved={async () => {
          await loadPendingFilms();
          setPatientsLoaded(false);
          loadCerrahi();
          await loadAppData(yearMonthRef.current.year, yearMonthRef.current.month);
          if (filmsLoadedRef.current) await loadFilmsList();
          if (currentPatientNameRef.current) {
            await handleOpenPatientDetail(currentPatientNameRef.current, { pushUrl: false });
          }
        }}
        onRejected={async () => {
          await loadPendingFilms();
        }}
        showLoading={showLoading}
        hideLoading={hideLoading}
        showToast={showToast}
      />

      <TeklifHaberVerModal
        open={Boolean(teklifModal)}
        mode={teklifModal?.mode || 'tekil'}
        patients={teklifModal?.patients || []}
        onClose={() => setTeklifModal(null)}
        onDone={refreshTeklifViews}
        showToast={showToast}
      />

      <WhatsAppRemindersModal
        open={waRemindersOpen}
        initialTab={waRemindersTab}
        gelenKutusu={gelenKutusu}
        onClose={() => setWaRemindersOpen(false)}
        onOpenPatient={(hastaAdi) => {
          setWaRemindersOpen(false);
          handleSwitchTab('hastalar');
          handleOpenPatientDetail(hastaAdi);
        }}
        onChanged={() => loadWaReminderMeta(scheduleAppointmentsRef.current)}
        showToast={showToast}
      />

      <WhatsAppZipImportModal
        open={zipImportModalOpen}
        patients={patients}
        onClose={() => setZipImportModalOpen(false)}
        onImported={async () => {
          await loadPendingFilms();
          setPatientsLoaded(false);
          loadCerrahi();
          await loadAppData(yearMonthRef.current.year, yearMonthRef.current.month);
          if (filmsLoadedRef.current) await loadFilmsList();
          if (currentPatientNameRef.current) {
            await handleOpenPatientDetail(currentPatientNameRef.current, { pushUrl: false });
          }
        }}
        showToast={showToast}
      />

      {arrivalPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-xl w-full max-h-[92vh] overflow-y-auto p-5 border border-slate-100 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Randevuyu Tamamla</h3>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">
                  <strong>{arrivalPrompt.appt.hasta}</strong> — {arrivalPrompt.appt.islem}
                </p>
                {arrivalPrompt.unitPrim > 0 && (
                  <p className="text-xs text-teal-700 font-semibold mt-1">
                    {arrivalPrompt.followUpIslem ? 'Teslim Birim Primi' : 'Birim Prim'}:{' '}
                    {formatTL(arrivalPrompt.unitPrim)}
                  </p>
                )}
                {arrivalPrompt.donemPrimsiz && (
                  <p className="text-xs text-amber-700 font-semibold mt-1">Hekim primsiz dönemde: prim 0 ₺</p>
                )}
              </div>
            </div>
            {arrivalPrompt.dentin ? (
              <DentinDeliveryChoice
                value={arrivalPrompt.dentin}
                followUpIslem={arrivalPrompt.followUpIslem}
                onChange={(v) => setArrivalPrompt((s) => (s ? { ...s, dentin: v } : s))}
                compact
              />
            ) : (
              arrivalPrompt.labAction && (
                <LabActionChoice
                  islem={arrivalPrompt.appt.islem}
                  value={arrivalPrompt.labAction}
                  onChange={(v) => setArrivalPrompt((s) => (s ? { ...s, labAction: v } : s))}
                  compact
                />
              )
            )}
            {arrivalShowTeslimFormu && (
              <TeslimFormuChoice
                value={arrivalPrompt.teslimFormu}
                onChange={(v) => setArrivalPrompt((s) => (s ? { ...s, teslimFormu: v } : s))}
                compact
              />
            )}
            {arrivalShowSiman && (
              <SimanChoice
                value={arrivalPrompt.siman}
                onChange={(v) => setArrivalPrompt((s) => (s ? { ...s, siman: v } : s))}
                compact
              />
            )}
            {arrivalPrompt.needsCekim && (
              <CekimChoice
                id="randevuCekimDoktor"
                value={arrivalPrompt.cekimDoktorId}
                onChange={(v) => setArrivalPrompt((s) => (s ? { ...s, cekimDoktorId: v } : s))}
                doctors={doctors}
                compact
              />
            )}
            {arrivalPrompt.needsDikis && (
              <DikisChoice
                id="randevuDikisDoktor"
                value={arrivalPrompt.dikis}
                onChange={(v) => setArrivalPrompt((s) => (s ? { ...s, dikis: v } : s))}
                doctors={doctors}
                varsayilanDoktorId={arrivalPrompt.appt.doktorId || ''}
                compact
              />
            )}
            {arrivalPrompt.needsBaslik && (
              <BaslikChoice
                value={arrivalPrompt.baslik}
                onChange={(v) => setArrivalPrompt((s) => (s ? { ...s, baslik: v } : s))}
                disNo={arrivalPrompt.appt.disNo}
                compact
              />
            )}
            {isIlkOlcuIslem(arrivalPrompt.appt.islem) && (
              <AbutmentDisleriChoice
                value={parseAbutmentDisler(arrivalPrompt.appt.not)}
                onChange={(v) =>
                  setArrivalPrompt((s) => (s ? { ...s, appt: { ...s.appt, not: setAbutmentTag(s.appt.not, v) } } : s))
                }
                disNo={arrivalPrompt.appt.disNo}
                compact
              />
            )}
            <BirlikteChoice
              value={arrivalPrompt.birlikte}
              onChange={(v) => setArrivalPrompt((s) => (s ? { ...s, birlikte: v } : s))}
              disler={arrivalPrompt.birlikteAdaylar}
              compact
            />
            {arrivalRptError && (
              <p className="text-xs font-semibold text-amber-800">{arrivalRptError}</p>
            )}
            {!arrivalRptError && arrivalShowSiman && getSimanError(arrivalPrompt.siman) && (
              <p className="text-xs font-semibold text-amber-800">{getSimanError(arrivalPrompt.siman)}</p>
            )}
            <div className="flex flex-col sm:flex-row justify-end gap-2">
              <button
                type="button"
                onClick={() => setArrivalPrompt(null)}
                className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-slate-100 rounded-xl"
              >
                Vazgeç
              </button>
              {arrivalPrimless ? (
                <button
                  type="button"
                  disabled={Boolean(arrivalDentinError)}
                  onClick={() => executeAppointmentArrival(arrivalPrompt.appt, false, arrivalLabAction)}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {arrivalPrompt.dentin && arrivalLabAction === 'glaze'
                    ? "Tamamla (Glaze'e)"
                    : arrivalPrompt.dentin && isRptAction(arrivalLabAction)
                    ? 'Tamamla (RPT)'
                    : arrivalPrompt.dentin && arrivalLabAction === 'none'
                    ? 'Tamamla (Teslim Edilmedi)'
                    : 'Tamamla'}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={Boolean(arrivalDentinError)}
                    onClick={() => executeAppointmentArrival(arrivalPrompt.appt, false, arrivalLabAction)}
                    className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-slate-200 hover:bg-slate-300 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Primsiz Tamamla (0 ₺)
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(arrivalDentinError)}
                    onClick={() => executeAppointmentArrival(arrivalPrompt.appt, true, arrivalLabAction)}
                    className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {isRptAction(arrivalLabAction) ? 'Tamamla (RPT)' : 'Primli Tamamla'}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {notPenceresi && todayDashboard?.hatirlatilanNotlar.length > 0 && (
        <NotHatirlatmaModal
          notlar={todayDashboard.hatirlatilanNotlar}
          todayIso={todayDashboard.todayIso}
          doctors={todayDashboard.doctors}
          onComplete={handleCompleteNote}
          onOpenNotes={() => {
            setNotPenceresi(false);
            handleSwitchTab('notlar');
          }}
          onClose={() => setNotPenceresi(false)}
        />
      )}

      <UpdateModal
        open={updateModalOpen && Boolean(updateInfo)}
        updateInfo={updateInfo}
        onClose={() => setUpdateModalOpen(false)}
        showToast={showToast}
      />

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        message={confirmState.message}
        confirmLabel={confirmState.confirmLabel}
        onConfirm={confirmState.onConfirm}
        cancelLabel={confirmState.cancelLabel}
        olumlu={confirmState.olumlu}
        onCancel={() => {
          setConfirmState((s) => ({ ...s, open: false }));
          confirmState.onCancel?.();
        }}
      />

      <ChangeRequestsModal
        open={changeRequestsOpen}
        doctors={doctors}
        onClose={() => {
          setChangeRequestsOpen(false);
          refreshChangeRequestCount();
        }}
        onChanged={async () => {
          refreshChangeRequestCount();
          if (isAdmin) {
            setPatientsLoaded(false);
            await loadAppData(year, month);
            if (currentPatientDetail) await handleOpenPatientDetail(currentPatientDetail.hastaAdi, { pushUrl: false });
            loadTodayDashboard({ silent: true });
          }
        }}
        showLoading={showLoading}
        hideLoading={hideLoading}
        showToast={showToast}
      />

      <LoadingOverlay visible={loadingState.visible} message={loadingState.message} />
      <ToastContainer toasts={toasts} />
    </div>
    </RoleContext.Provider>
  );
}
