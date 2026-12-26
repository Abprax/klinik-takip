import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DisSemasi from './DisSemasi';
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpFromLine,
  Bell,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSpreadsheet,
  Layers,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  addLabGelen,
  addLabGidecek,
  addLabGiden,
  closeLabGelen,
  deleteLabIs,
  getLabIsleri,
  getLabSonrakiDisNo,
  markLabGeldi,
  markLabGitti,
  recordClinicStageForLabClose,
  reopenLabGelen,
  revertLabGeldi,
  revertLabGitti,
  syncLabWithClinicRecords,
  toggleLabPatientNotified,
  updateLabIs,
} from '../lib/api';
import {
  LABS,
  LAB_TARIH_BELIRSIZ,
  REVIZYON_STEP_NAME,
  getLabType,
  getLabKarariStageOptions,
  isAbutmentAyirmaItem,
  isLabKarariItem,
  getNextOutgoingStepForGelen,
  isLabTarihBelirsiz,
  parseLabNoteMetadata,
  resolvePendingExpectsForLabItem,
} from '../lib/labFlows';
import { MONTHS_TR } from '../lib/constants';
import { exportWorkbookToExcel } from '../lib/excelExport';
import { compareLabBeklenen, compareLabGidecek } from '../lib/labWhatsAppUtils';
import {
  addDaysIso,
  formatDisNoFdi,
  formatDateTR,
  formatDoctorName,
  getMondayOfWeek,
  parseIsoDateLocal,
  toIsoDateLocal,
} from '../lib/utils';
import DoctorSelect, { DoctorBadge } from './DoctorSelect';
import LabFormModal from './LabFormModal';
import { VakaModal } from './ProtezVakalariPanel';
import { useRole } from '../lib/role';
import { ConfirmModal } from './SharedUI';

const SECTIONS = [
  { id: 'gidecek', label: 'Gönderim Bekleyen', Icon: Package },
  { id: 'giden', label: 'Giden İşler', Icon: ArrowUpFromLine },
  { id: 'beklenen', label: 'Labdan Beklenen', Icon: Clock },
  { id: 'gelen', label: 'Gelen İşler', Icon: ArrowDownToLine },
];

const EXCEL_HEADERS = [
  'Tarih',
  'Hasta',
  'Hekim',
  'Protez Türü',
  'İş',
  'Laboratuvar',
  'Diş No',
  'Renk',
  'Durum',
  'Not',
];

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

const TIME_MODES = [
  { id: 'all', label: 'Tüm Zamanlar' },
  { id: 'day', label: 'Gün' },
  { id: 'week', label: 'Hafta' },
  { id: 'month', label: 'Ay' },
];
const TIME_NAV_CLS =
  'p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition';
const TIME_FIELD_CLS =
  'rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-sm font-semibold outline-none focus:bg-white focus:border-teal-500';

// Dosya adında Türkçe karakter kullanılmaz
const asciiTr = (s) =>
  s.replace(/[çğışöüÇĞİŞÖÜ]/g, (c) => 'cgisouCGISOU'['çğışöüÇĞİŞÖÜ'.indexOf(c)]);

// Diğer büyük pencerelerle (randevu, lab işi) aynı: tam ekrana yakın
const BIG_MODAL_CLS =
  'bg-white rounded-2xl shadow-2xl border border-slate-200 w-[98vw] max-w-[2200px] h-[95vh] flex flex-col overflow-hidden';
const BIG_MODAL_HEADER_CLS =
  'shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-200 bg-gradient-to-r from-teal-50/80 via-white to-white';
const BIG_MODAL_BODY_CLS = 'flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6';
const BIG_MODAL_INNER_CLS = 'w-full max-w-4xl mx-auto space-y-5';
const BIG_MODAL_FOOTER_CLS =
  'shrink-0 px-3 sm:px-6 py-3 border-t border-slate-200 bg-slate-50/80 flex justify-end gap-2.5';

function daysBetween(fromIso, toIso) {
  if (!ISO_RE.test(fromIso || '') || !ISO_RE.test(toIso || '')) return null;
  return Math.round((parseIsoDateLocal(toIso) - parseIsoDateLocal(fromIso)) / 86400000);
}

export default function LabTab({
  patients = [],
  doctors = [],
  showLoading,
  hideLoading,
  showToast,
  onChanged,
  onOpenLabWhatsApp,
}) {
  const now = new Date();
  const todayIso = toIsoDateLocal(now);
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [section, setSection] = useState('gidecek');
  const [gelenView, setGelenView] = useState('active');
  const [gidenView, setGidenView] = useState('labda');
  const [timeMode, setTimeMode] = useState('all');
  const [dayIso, setDayIso] = useState(todayIso);
  const [weekStart, setWeekStart] = useState(() => getMondayOfWeek(todayIso));
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [labFilter, setLabFilter] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('ALL');
  const [query, setQuery] = useState('');

  const [form, setForm] = useState({ open: false, mode: 'send', initial: null });
  const [vakaTarget, setVakaTarget] = useState(null);
  const { isDoctor } = useRole();
  const [gittiTarget, setGittiTarget] = useState(null);
  const [gittiTarih, setGittiTarih] = useState(todayIso);
  const [gittiExpects, setGittiExpects] = useState([]);
  const [gittiExpectOptions, setGittiExpectOptions] = useState([]);
  const [gittiNot, setGittiNot] = useState('');
  const [geldiTarget, setGeldiTarget] = useState(null);
  const [geldiTarih, setGeldiTarih] = useState(todayIso);
  const [geldiNot, setGeldiNot] = useState('');
  const [geldiBelirsiz, setGeldiBelirsiz] = useState(false);
  // "Lab karar verecek" beklenen işte labdan gelen aşama
  const [geldiAsama, setGeldiAsama] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [excelModalOpen, setExcelModalOpen] = useState(false);
  const [excelTabs, setExcelTabs] = useState([]);

  const load = useCallback(async () => {
    try {
      const res = await getLabIsleri();
      setItems(res.items || []);
    } catch (err) {
      showToast?.(err?.message || 'Lab işleri yüklenemedi.', 'error');
    } finally {
      setLoaded(true);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  // Lab sekmesi ilk açıldığında bir kez: klinikte simante/teslim edilmiş ama açık kalan gelen işleri kapat
  const autoSyncedRef = useRef(false);
  const [syncing, setSyncing] = useState(false);
  useEffect(() => {
    if (autoSyncedRef.current) return;
    autoSyncedRef.current = true;
    (async () => {
      try {
        const res = await syncLabWithClinicRecords();
        if (res?.syncedCount > 0) {
          await load();
          await onChanged?.();
          showToast?.(`${res.syncedCount} lab işi klinik kayıtlarıyla senkronize edildi.`, 'success');
        }
      } catch {
        // Otomatik senkron sessiz geçer; elle buton kullanılabilir
      }
    })();
  }, [load, onChanged, showToast]);

  const handleManualSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await syncLabWithClinicRecords();
      if (res?.syncedCount > 0) {
        await load();
        await onChanged?.();
        showToast?.(`${res.syncedCount} lab işi klinik kayıtlarıyla senkronize edildi.`, 'success');
      } else {
        showToast?.('Senkronize edilecek lab işi bulunamadı.', 'success');
      }
    } catch (err) {
      showToast?.(err?.message || 'Senkronizasyon başarısız oldu.', 'error');
    } finally {
      setSyncing(false);
    }
  };

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const metaById = useMemo(
    () => new Map(items.map((i) => [i.id, parseLabNoteMetadata(i.not)])),
    [items]
  );
  const childrenBySource = useMemo(() => {
    const map = new Map();
    items.forEach((i) => {
      if (!i.kaynakId) return;
      const arr = map.get(i.kaynakId) || [];
      arr.push(i);
      map.set(i.kaynakId, arr);
    });
    return map;
  }, [items]);
  const sentDateOf = useCallback((item) => byId.get(item.kaynakId)?.tarih || '', [byId]);

  // Seçili zaman aralığı; 'all' modunda kısıt yok
  const range = useMemo(() => {
    if (timeMode === 'day') return { from: dayIso, to: dayIso };
    if (timeMode === 'week') return { from: weekStart, to: addDaysIso(weekStart, 6) };
    if (timeMode === 'month') {
      return {
        from: toIsoDateLocal(new Date(year, month - 1, 1)),
        to: toIsoDateLocal(new Date(year, month, 0)),
      };
    }
    return null;
  }, [timeMode, dayIso, weekStart, year, month]);
  const isPeriod = range !== null;

  // İşin kendi tarihi yoksa (labdan beklenen) laba veriliş tarihi esas alınır
  const inRange = useCallback(
    (i) => {
      if (!range) return true;
      if (isLabTarihBelirsiz(i.tarih)) return false;
      const tarih = ISO_RE.test(i.tarih || '') ? i.tarih : sentDateOf(i);
      return ISO_RE.test(tarih) && tarih >= range.from && tarih <= range.to;
    },
    [range, sentDateOf]
  );

  const matchesFilters = useCallback(
    (i) => {
      if (!inRange(i)) return false;
      if (labFilter && i.lab !== labFilter) return false;
      if (doctorFilter !== 'ALL' && i.doktorId !== doctorFilter) return false;
      const q = query.trim().toLocaleLowerCase('tr-TR');
      if (q) {
        const cleanNote = metaById.get(i.id)?.cleanNote || '';
        const hay = `${i.hasta} ${i.isAdi} ${i.protezTuru} ${i.disNo} ${cleanNote}`.toLocaleLowerCase('tr-TR');
        if (!hay.includes(q)) return false;
      }
      return true;
    },
    [inRange, labFilter, doctorFilter, query, metaById]
  );

  const gidecek = useMemo(
    () =>
      items
        .filter((i) => i.yon === 'giden' && i.durum === 'bekleniyor' && matchesFilters(i))
        // İşlem tarihi eskiden yeniye; aynı gün randevu listesindeki saat sırasıyla.
        .sort(compareLabGidecek),
    [items, matchesFilters]
  );
  const beklenen = useMemo(
    () =>
      items
        .filter((i) => i.yon === 'gelen' && i.durum === 'bekleniyor' && matchesFilters(i))
        // Veriliş günü eskiden yeniye; aynı gün kaynak işin randevu saatine göre.
        .sort((a, b) => compareLabBeklenen(a, b, (i) => byId.get(i.kaynakId))),
    [items, matchesFilters, byId]
  );
  // Hâlâ labda: beklenen dönüşlerinden en az biri gelmemiş (hiç beklenen yoksa da gösterilir).
  const isStillAtLab = useCallback(
    (i) => {
      const children = childrenBySource.get(i.id) || [];
      return children.length === 0 || children.some((c) => c.durum !== 'geldi');
    },
    [childrenBySource]
  );
  const gidenTumu = useMemo(
    () =>
      items
        .filter((i) => i.yon === 'giden' && i.durum === 'gitti' && matchesFilters(i))
        // Labdan Beklenen ile aynı sıra: en eski veriliş en üstte; aynı gün randevu saatine göre.
        .sort(compareLabGidecek),
    [items, matchesFilters]
  );
  // "Tüm Zamanlar"da geçen ay verilip hâlâ gelmeyen de görünür.
  const gidenLabda = useMemo(
    () =>
      items
        .filter(
          (i) => i.yon === 'giden' && i.durum === 'gitti' && isStillAtLab(i) && matchesFilters(i)
        )
        .sort(compareLabGidecek),
    [items, isStillAtLab, matchesFilters]
  );
  const giden = gidenView === 'labda' ? gidenLabda : gidenTumu;
  const gelenActive = useMemo(
    () =>
      items
        .filter(
          (i) =>
            i.yon === 'gelen' &&
            i.durum === 'geldi' &&
            !metaById.get(i.id)?.isClosed &&
            matchesFilters(i)
        )
        .sort(
          (a, b) =>
            Number(isLabTarihBelirsiz(a.tarih)) - Number(isLabTarihBelirsiz(b.tarih)) ||
            b.tarih.localeCompare(a.tarih) ||
            b.createdAt.localeCompare(a.createdAt)
        ),
    [items, metaById, matchesFilters]
  );
  const gelenClosed = useMemo(
    () =>
      items
        .filter(
          (i) =>
            i.yon === 'gelen' &&
            i.durum === 'geldi' &&
            metaById.get(i.id)?.isClosed &&
            matchesFilters(i)
        )
        .sort(
          (a, b) =>
            Number(isLabTarihBelirsiz(a.tarih)) - Number(isLabTarihBelirsiz(b.tarih)) ||
            b.tarih.localeCompare(a.tarih) ||
            b.createdAt.localeCompare(a.createdAt)
        ),
    [items, metaById, matchesFilters]
  );
  const gelenAll = useMemo(
    () =>
      [...gelenActive, ...gelenClosed].sort(
        (a, b) =>
          Number(isLabTarihBelirsiz(a.tarih)) - Number(isLabTarihBelirsiz(b.tarih)) ||
          b.tarih.localeCompare(a.tarih) ||
          b.createdAt.localeCompare(a.createdAt)
      ),
    [gelenActive, gelenClosed]
  );

  // Dönem seçiliyken rozetler o dönemdeki bütün giden / gelen işleri sayar
  const counts = {
    gidecek: gidecek.length,
    giden: isPeriod ? gidenTumu.length : gidenLabda.length,
    beklenen: beklenen.length,
    gelen: isPeriod ? gelenAll.length : gelenActive.length,
  };

  const changeTimeMode = (mode) => {
    // Dönem seçilince o dönemdeki bütün giden / gelen işler görünsün
    if ((mode === 'all') !== (timeMode === 'all')) {
      setGidenView(mode === 'all' ? 'labda' : 'tumu');
      setGelenView(mode === 'all' ? 'active' : 'all');
    }
    setTimeMode(mode);
  };

  const shiftPeriod = (delta) => {
    if (timeMode === 'day') setDayIso((d) => addDaysIso(d, delta));
    else if (timeMode === 'week') setWeekStart((d) => addDaysIso(d, delta * 7));
    else {
      const d = new Date(year, month - 1 + delta, 1);
      setYear(d.getFullYear());
      setMonth(d.getMonth() + 1);
    }
  };

  const goToCurrentPeriod = () => {
    setDayIso(todayIso);
    setWeekStart(getMondayOfWeek(todayIso));
    setYear(now.getFullYear());
    setMonth(now.getMonth() + 1);
  };

  const periodLabel = !range
    ? 'Tüm Zamanlar'
    : timeMode === 'day'
    ? formatDateTR(range.from)
    : timeMode === 'week'
    ? `${formatDateTR(range.from)} – ${formatDateTR(range.to)}`
    : `${MONTHS_TR[month - 1]} ${year}`;
  const periodSlug = !range
    ? 'TumZamanlar'
    : timeMode === 'day'
    ? range.from
    : timeMode === 'week'
    ? `Hafta_${range.from}_${range.to}`
    : `${asciiTr(MONTHS_TR[month - 1])}_${year}`;

  const runAction = async (message, fn, success) => {
    showLoading?.(message);
    try {
      await fn();
      await load();
      await onChanged?.();
      const msg = typeof success === 'function' ? success() : success;
      if (msg) showToast?.(msg, 'success');
      return true;
    } catch (err) {
      showToast?.(err?.message || 'İşlem başarısız oldu.', 'error');
      return false;
    } finally {
      hideLoading?.();
    }
  };

  const removedMsg = (n) =>
    n > 0 ? ` Hastaya otomatik işlenen ${n} kayıt ve randevusu silindi.` : '';

  // Hastaya işleme başarısız olsa da lab işlemi tamamlanmış sayılır; hata mesajda belirtilir
  const recordClinicSafe = async (item, opts) => {
    try {
      const r = await recordClinicStageForLabClose(item, opts);
      return r.message || '';
    } catch (err) {
      return `(Hastaya işlenemedi: ${err?.message || 'bilinmeyen hata'})`;
    }
  };

  const handleFormSubmit = async (data) => {
    const { mode, initial } = form;
    let ok = false;
    if (mode === 'send' || mode === 'advance') {
      const { sendTiming, ...payload } = data;
      const isNow = sendTiming === 'now';
      const expectsCount = (payload.beklenenler || []).length;
      let clinicMsg = '';
      ok = await runAction(
        isNow ? 'Gönderim kaydediliyor...' : 'Gönderim bekleyenlere ekleniyor...',
        async () => {
          if (isNow) await addLabGiden(payload);
          else await addLabGidecek(payload);
          // Yeni gönderim, hastanın klinikte hazır bekleyen bir işinin sonraki aşamasıysa o iş kapatılır
          // ("Sonraki Aşama" yerine ayrı gönderim girilince eski iş açık kalıyordu).
          if (mode === 'send') {
            const hastaLower = String(payload.hasta || '').trim().toLocaleLowerCase('tr-TR');
            const openSources = items.filter(
              (i) =>
                i.yon === 'gelen' &&
                i.durum === 'geldi' &&
                !metaById.get(i.id)?.isClosed &&
                i.protezTuru === payload.protezTuru &&
                String(i.hasta || '').trim().toLocaleLowerCase('tr-TR') === hastaLower &&
                getNextOutgoingStepForGelen(i.protezTuru, i.isAdi) === payload.isAdi
            );
            for (const src of openSources) {
              await closeLabGelen(src.id, { nextStageName: payload.isAdi, tarih: payload.tarih || todayIso });
            }
            if (openSources.length > 0) {
              clinicMsg = `Klinikte hazır bekleyen "${openSources.map((s) => s.isAdi).join(', ')}" işi kapatıldı.`;
            }
          }
          if (mode === 'advance' && initial?.sourceGelenId) {
            const stageTarih = payload.tarih || todayIso;
            await closeLabGelen(initial.sourceGelenId, {
              nextStageName: payload.isAdi,
              tarih: stageTarih,
            });
            // Labdan gelen işin klinikte denendiği aşama hastaya işlenir (ör. Metal Altyapı Provası)
            const source = byId.get(initial.sourceGelenId);
            if (source) {
              clinicMsg = await recordClinicSafe(source, {
                delivered: false,
                nextStageName: payload.isAdi,
                tarih: todayIso,
              });
            }
          }
        },
        () =>
          `${
            mode === 'advance'
              ? isNow
                ? 'Sonraki aşama laba gönderildi, önceki aşama kapatıldı.'
                : 'Sonraki aşama Gönderim Bekleyenlere eklendi.'
              : isNow
              ? 'İş laba verildi ve beklenecek aşama oluşturuldu.'
              : 'İş Gönderim Bekleyenlere eklendi.'
          }${clinicMsg ? ` ${clinicMsg}` : ''}`
      );
      if (ok) {
        if (!isNow) setSection('gidecek');
        else setSection(expectsCount > 0 ? 'beklenen' : 'giden');
      }
    } else if (mode === 'gelen') {
      ok = await runAction('Kaydediliyor...', () => addLabGelen(data), 'Lab kaydı eklendi.');
      if (ok) {
        if (data.durum === 'bekleniyor') {
          setSection('beklenen');
        } else {
          setSection('gelen');
          setGelenView('active');
        }
      }
    } else {
      ok = await runAction('Güncelleniyor...', () => updateLabIs(initial.id, data), 'Kayıt güncellendi.');
    }
    if (ok) setForm((f) => ({ ...f, open: false }));
  };

  const confirmGitti = async () => {
    if (!gittiTarget) return;
    if (!gittiTarih) {
      showToast?.('Lütfen laba veriliş tarihini seçiniz.', 'error');
      return;
    }
    const target = gittiTarget;
    const expects = gittiExpects;
    const ok = await runAction(
      'Laba veriliyor...',
      () => markLabGitti(target.id, { tarih: gittiTarih, beklenenler: expects, not: gittiNot }),
      expects.length > 0
        ? `${target.hasta} işi laba verildi, beklenen aşamalar Labdan Beklenen'e eklendi.`
        : `${target.hasta} — ${target.isAdi} laba verildi.`
    );
    if (ok) setGittiTarget(null);
  };

  const confirmGeldi = async () => {
    if (!geldiTarget) return;
    if (!geldiBelirsiz && !geldiTarih) {
      showToast?.('Lütfen geliş tarihini seçiniz.', 'error');
      return;
    }
    const target = geldiTarget;
    const labKarari = isLabKarariItem(target.isAdi);
    if (labKarari && !geldiAsama) {
      showToast?.('Lütfen labdan hangi aşamanın geldiğini seçiniz.', 'error');
      return;
    }
    const finalTarih = geldiBelirsiz ? LAB_TARIH_BELIRSIZ : geldiTarih;
    const ok = await runAction(
      'Kaydediliyor...',
      () =>
        markLabGeldi(target.id, {
          tarih: finalTarih,
          not: geldiNot,
          gelenAsama: labKarari ? geldiAsama : '',
        }),
      `${target.hasta} — ${labKarari ? geldiAsama : target.isAdi} Gelen İşlere alındı.`
    );
    if (ok) setGeldiTarget(null);
  };

  const openNextStageModal = async (item, { forceRevision = false } = {}) => {
    // Birlikte ilerleyen kesilmiş diş ve abutmentı klinikte takılmış implant sonraki gönderime eklenir
    let disNo = item.disNo;
    if (!forceRevision) {
      try {
        disNo = await getLabSonrakiDisNo(item);
      } catch {
        showToast?.('Hastanın kayıtları okunamadı; gönderimin dişlerini kontrol edin.', 'error');
      }
    }
    const nextStep = forceRevision
      ? REVIZYON_STEP_NAME
      : getNextOutgoingStepForGelen(item.protezTuru, item.isAdi);
    const meta = metaById.get(item.id) || parseLabNoteMetadata(item.not);
    setForm({
      open: true,
      mode: 'advance',
      initial: {
        sourceGelenId: item.id,
        previousGelenLabel: `${item.hasta} — ${item.isAdi}`,
        hasta: item.hasta,
        doktorId: item.doktorId,
        protezTuru: item.protezTuru,
        lab: item.lab,
        disNo,
        renk: item.renk,
        isAdi: nextStep || '',
        // RPT: varsayılan olarak az önce gelen aşama tekrar beklenir (modalda değiştirilebilir).
        ...(forceRevision ? { beklenenler: item.isAdi ? [item.isAdi] : [] } : {}),
        not: meta.cleanNote,
        tarih: todayIso,
        sendTiming: 'waiting',
      },
    });
  };

  const activeList =
    section === 'gidecek'
      ? gidecek
      : section === 'giden'
      ? giden
      : section === 'beklenen'
      ? beklenen
      : gelenView === 'active'
      ? gelenActive
      : gelenView === 'closed'
      ? gelenClosed
      : gelenAll;

  const getStatusLabel = (item) => {
    if (item.yon === 'giden' && item.durum === 'bekleniyor') return 'Gönderim Bekliyor';
    if (item.yon === 'giden') return 'Laba Verildi';
    if (item.durum === 'bekleniyor') return 'Labdan Bekleniyor';
    const meta = metaById.get(item.id) || parseLabNoteMetadata(item.not);
    return meta.isClosed ? 'Tamamlandı' : 'Klinikte Hazır';
  };

  const excelSources = {
    gidecek: { list: gidecek },
    giden: isPeriod
      ? { list: gidenTumu, sub: 'Dönemde laba verilenlerin tümü' }
      : { list: giden, sub: gidenView === 'labda' ? 'Labda Olanlar' : 'Tümü' },
    beklenen: { list: beklenen },
    gelen: isPeriod
      ? { list: gelenAll, sub: 'Klinikte Hazır + Tamamlananlar' }
      : {
          list: gelenView === 'active' ? gelenActive : gelenClosed,
          sub: gelenView === 'active' ? 'Klinikte Hazır' : 'Tamamlananlar',
        },
  };

  const handleExportExcel = () => {
    setExcelTabs(SECTIONS.map((s) => s.id));
    setExcelModalOpen(true);
  };

  const downloadExcel = async () => {
    const selected = SECTIONS.filter((s) => excelTabs.includes(s.id));
    if (selected.every((s) => excelSources[s.id].list.length === 0)) {
      showToast?.('Seçilen sekmelerde dışa aktarılacak kayıt yok.', 'error');
      return;
    }
    const getDocName = (id) => {
      const f = doctors.find((d) => d.id === id);
      return f ? formatDoctorName(f) : '-';
    };
    const toRow = (i) => ({
      Tarih: i.tarih ? (isLabTarihBelirsiz(i.tarih) ? 'Belirsiz' : formatDateTR(i.tarih)) : '-',
      Hasta: i.hasta,
      Hekim: getDocName(i.doktorId),
      'Protez Türü': i.protezTuru,
      İş: i.isAdi,
      Laboratuvar: i.lab,
      'Diş No': formatDisNoFdi(i.disNo) || '-',
      Renk: i.renk || '-',
      Durum: getStatusLabel(i),
      Not: metaById.get(i.id)?.cleanNote || '',
    });
    const sheets = selected.map(({ id, label }) => ({
      name: label,
      rows: excelSources[id].list.map(toRow),
      // Boş sekme de sayfa olarak kalır (yalnız başlık satırı)
      emptyHeaders: EXCEL_HEADERS,
    }));
    const suffix =
      selected.length === SECTIONS.length ? 'Tumu' : selected.length === 1 ? selected[0].id : 'Secili';
    try {
      await exportWorkbookToExcel({ fileName: `Klinik_Lab_${suffix}_${periodSlug}.xlsx`, sheets });
      setExcelModalOpen(false);
    } catch (err) {
      showToast?.(err?.message || 'Excel oluşturulamadı.', 'error');
    }
  };

  const yearOptions = useMemo(() => {
    const arr = [];
    const first = Math.min(year, now.getFullYear() - 2);
    const last = Math.max(year, now.getFullYear() + 1);
    for (let y = first; y <= last; y++) arr.push(y);
    return arr;
  }, [now, year]);

  return (
    <section className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center gap-3">
          <div className="min-w-0 xl:shrink-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">Laboratuvar Takibi</h2>
            <p className="text-sm text-slate-500">
              Klinik hazırlık, laboratuvar takibi ve hasta bilgilendirme akışı.
            </p>
          </div>

          <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <div className="sm:col-span-5 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Hasta, iş veya protez ara..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-teal-500 outline-none"
              />
            </div>
            <div className="sm:col-span-4">
              <DoctorSelect
                id="labDocFilter"
                label=""
                value={doctorFilter}
                onChange={setDoctorFilter}
                doctors={doctors}
                includeAllOption
                allLabel="Tüm Hekimler"
                onlyActive={false}
              />
            </div>
            <div className="sm:col-span-3">
              <select
                value={labFilter}
                onChange={(e) => setLabFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:bg-white focus:border-teal-500 outline-none"
              >
                <option value="">Tüm Lablar</option>
                {LABS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
            {onOpenLabWhatsApp && (
              <button
                type="button"
                onClick={onOpenLabWhatsApp}
                title="Lab'a WhatsApp iş listesi (otomatik / elle)"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-sm font-semibold text-emerald-800 transition"
              >
                <MessageCircle className="w-4 h-4" />
                Laba WhatsApp
              </button>
            )}
            <button
              type="button"
              onClick={handleManualSync}
              disabled={syncing}
              title="Klinikte simante/teslim edilmiş ama lab listesinde açık kalan işleri kapatır"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 disabled:opacity-60 text-sm font-semibold text-sky-800 transition"
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              Klinikle Senkronize Et
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-700 transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => setForm({ open: true, mode: 'gelen', initial: null })}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-sm font-semibold text-teal-800 transition"
            >
              <Plus className="w-4 h-4" />
              Gelen İş Ekle
            </button>
            <button
              type="button"
              onClick={() => setForm({ open: true, mode: 'send', initial: null })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition"
            >
              <Plus className="w-4 h-4" />
              Yeni Lab İşi
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Zaman Filtresi" className="inline-flex rounded-xl bg-slate-100 p-1 gap-1">
            {TIME_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={timeMode === m.id}
                onClick={() => changeTimeMode(m.id)}
                className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition ${
                  timeMode === m.id ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {isPeriod && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => shiftPeriod(-1)} aria-label="Önceki dönem" className={TIME_NAV_CLS}>
                <ChevronLeft className="w-4 h-4" />
              </button>
              {timeMode === 'day' && (
                <input
                  type="date"
                  aria-label="Gün"
                  value={dayIso}
                  onChange={(e) => e.target.value && setDayIso(e.target.value)}
                  className={TIME_FIELD_CLS}
                />
              )}
              {timeMode === 'week' && (
                <span className="px-2.5 py-1.5 text-sm font-semibold text-slate-800 tabular-nums">{periodLabel}</span>
              )}
              {timeMode === 'month' && (
                <>
                  <select
                    aria-label="Ay"
                    value={month}
                    onChange={(e) => setMonth(Number(e.target.value))}
                    className={TIME_FIELD_CLS}
                  >
                    {MONTHS_TR.map((m, i) => (
                      <option key={m} value={i + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Yıl"
                    value={year}
                    onChange={(e) => setYear(Number(e.target.value))}
                    className={TIME_FIELD_CLS}
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </>
              )}
              <button type="button" onClick={() => shiftPeriod(1)} aria-label="Sonraki dönem" className={TIME_NAV_CLS}>
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goToCurrentPeriod}
                className="px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs sm:text-sm font-semibold text-teal-800 transition"
              >
                {timeMode === 'day' ? 'Bugün' : timeMode === 'week' ? 'Bu Hafta' : 'Bu Ay'}
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {SECTIONS.map(({ id, label, Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`py-2 px-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition ${
                  active
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-white text-slate-600 border border-slate-200/80'
                  }`}
                >
                  {counts[id]}
                </span>
              </button>
            );
          })}
        </div>

        {section === 'giden' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1">
              <button
                type="button"
                onClick={() => setGidenView('labda')}
                className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition ${
                  gidenView === 'labda'
                    ? 'bg-white text-teal-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Labda Olanlar ({gidenLabda.length})
              </button>
              <button
                type="button"
                onClick={() => setGidenView('tumu')}
                className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition ${
                  gidenView === 'tumu'
                    ? 'bg-white text-teal-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tümü ({gidenTumu.length})
              </button>
            </div>
            <span className="text-xs sm:text-sm text-slate-500">
              {gidenView === 'labda'
                ? isPeriod
                  ? 'Seçilen dönemde laba verilip dönüşü henüz gelmemiş işler.'
                  : 'Laba verilmiş ve dönüşü henüz gelmemiş işler (tüm zamanlar).'
                : isPeriod
                ? 'Seçilen dönemde laba verilen tüm işler; geri gelenler dahil.'
                : 'Laba verilen tüm işler; geri gelenler dahil.'}
            </span>
          </div>
        )}

        {section === 'gelen' && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 gap-1">
              {isPeriod && (
                <button
                  type="button"
                  onClick={() => setGelenView('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition ${
                    gelenView === 'all' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tümü ({gelenAll.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setGelenView('active')}
                className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition ${
                  gelenView === 'active'
                    ? 'bg-white text-teal-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Klinikte Hazır ({gelenActive.length})
              </button>
              <button
                type="button"
                onClick={() => setGelenView('closed')}
                className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition ${
                  gelenView === 'closed'
                    ? 'bg-white text-teal-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Tamamlananlar ({gelenClosed.length})
              </button>
            </div>
            <span className="text-xs sm:text-sm text-slate-500">
              {gelenView === 'all'
                ? 'Seçilen dönemde labdan gelen tüm işler.'
                : gelenView === 'active'
                ? 'Hastaya haber verilip sonraki aşamaya geçilene veya teslim edilene kadar burada kalır.'
                : 'Sonraki aşamaya geçilen veya hastaya teslim edilerek kapatılan işler.'}
            </span>
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {/* Tüm satırlar tek ızgarayı paylaşır (subgrid) → sütunlar her satırda aynı hizada. */}
        <div className="divide-y divide-slate-100 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(19rem,2.4fr)_minmax(0,0.95fr)_minmax(0,1.05fr)_minmax(0,0.85fr)_auto] lg:gap-x-4">
          {loaded && activeList.length > 0 && (
            <div className="hidden lg:grid lg:grid-cols-subgrid lg:col-span-6 px-5 py-1.5 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-500">
              <span>Hasta / Hekim</span>
              <span>İş &amp; Protez / Diş</span>
              <span>Lab &amp; Tarih</span>
              <span>{section === 'giden' ? 'Labdan Beklenen' : 'Durum'}</span>
              <span>Not</span>
              <span className="text-right">İşlemler</span>
            </div>
          )}

          {!loaded ? (
            <div className="lg:col-span-6 p-8 text-center text-sm text-slate-400">Yükleniyor...</div>
          ) : activeList.length === 0 ? (
            <div className="lg:col-span-6 p-8 text-center text-sm text-slate-400">
              {isPeriod ? `Kayıt bulunmuyor (${periodLabel}).` : 'Kayıt bulunmuyor.'}
            </div>
          ) : (
            activeList.map((item) => {
              const meta = metaById.get(item.id) || parseLabNoteMetadata(item.not);
              const sentDate = sentDateOf(item);
              const waitDays = sentDate ? daysBetween(sentDate, todayIso) : null;
              const isGidecek = item.yon === 'giden' && item.durum === 'bekleniyor';
              const isGiden = item.yon === 'giden' && item.durum === 'gitti';
              const isBeklenen = item.yon === 'gelen' && item.durum === 'bekleniyor';
              const isGelenActive = item.yon === 'gelen' && item.durum === 'geldi' && !meta.isClosed;
              const isGelenClosed = item.yon === 'gelen' && item.durum === 'geldi' && meta.isClosed;
              const plannedExpects = isGidecek ? resolvePendingExpectsForLabItem(item) : [];
              const linkedChildren = isGiden ? childrenBySource.get(item.id) || [] : [];
              const canRevertGitti =
                isGiden && linkedChildren.every((c) => c.durum !== 'geldi');
              const nextStepName = isGelenActive
                ? getNextOutgoingStepForGelen(item.protezTuru, item.isAdi)
                : null;
              const isRevisionChild =
                item.yon === 'gelen' && byId.get(item.kaynakId)?.isAdi === REVIZYON_STEP_NAME;
              const isDesimante = isAbutmentAyirmaItem(item.isAdi);
              const datePrefix = isGidecek ? 'Hazırlık' : isGiden ? 'Veriliş' : 'Geliş';
              const formattedItemDate = item.tarih
                ? isLabTarihBelirsiz(item.tarih)
                  ? 'Belirsiz'
                  : formatDateTR(item.tarih)
                : '';

              return (
                <div
                  key={item.id}
                  className="px-4 sm:px-5 py-2 lg:py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 lg:grid lg:grid-cols-subgrid lg:col-span-6 lg:items-center lg:gap-y-0 hover:bg-slate-50/70 transition"
                >
                  {/* Sütun 1: Hasta / Hekim (+ mobil için ikincil satır) */}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setVakaTarget(item)}
                        title="Vakayı aç: bu işin klinik ve lab adımları"
                        className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 truncate hover:text-indigo-700 hover:underline text-left"
                      >
                        {item.hasta}
                      </button>
                      {item.doktorId && (
                        <DoctorBadge doktorId={item.doktorId} doctors={doctors} size="md" />
                      )}
                    </div>

                    {/* Dar ekran (<lg): tüm detaylar 2. satırda */}
                    <div className="lg:hidden mt-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isRevisionChild && (
                          <span className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 border border-violet-200 text-xs font-bold">
                            RPT
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 text-xs font-bold">
                          {item.isAdi}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                          {item.lab}
                        </span>
                        {item.renk && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-xs font-semibold">
                            {item.renk}
                          </span>
                        )}
                        {isGidecek && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-xs font-semibold">
                            Laba Verilecek
                          </span>
                        )}
                        {isGelenActive && (
                          <span
                            className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                              meta.patientNotified
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {meta.patientNotified
                              ? `✓ Hasta Bilgilendirildi${meta.patientNotifiedDate ? ` (${formatDateTR(meta.patientNotifiedDate)})` : ''}`
                              : 'Hastaya Haber Bekliyor'}
                          </span>
                        )}
                        {isGelenClosed && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                            {meta.nextStageName
                              ? `→ ${meta.nextStageName}${meta.nextStageDate ? ` (${formatDateTR(meta.nextStageDate)})` : ''}`
                              : `✓ Teslim Edildi${meta.deliveredDate ? ` (${formatDateTR(meta.deliveredDate)})` : ''}`}
                          </span>
                        )}
                      </div>
                      <div className="text-xs sm:text-sm text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>{item.protezTuru}</span>
                        {item.disNo && <span>Diş: <DisSemasi disNo={item.disNo} size="xs" /></span>}
                        {formattedItemDate && (
                          <span>
                            {datePrefix}: {formattedItemDate}
                          </span>
                        )}
                        {isBeklenen && sentDate && <span>Veriliş: {formatDateTR(sentDate)}</span>}
                        {isBeklenen && waitDays !== null && (
                          <span className={waitDays >= 5 ? 'text-rose-700 font-bold' : ''}>
                            {waitDays} gündür labda
                          </span>
                        )}
                      </div>
                      {isGidecek && plannedExpects.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs text-slate-500">Beklenecek:</span>
                          {plannedExpects.map((ex) => (
                            <span
                              key={ex}
                              className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-medium"
                            >
                              {ex}
                            </span>
                          ))}
                        </div>
                      )}
                      {isGiden && linkedChildren.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {linkedChildren.map((ch) => (
                            <span
                              key={ch.id}
                              className={`px-2 py-0.5 rounded-md text-xs font-medium ${
                                ch.durum === 'geldi'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {ch.durum === 'geldi' ? '✓' : '⏳'} {ch.isAdi} (
                              {ch.durum === 'geldi' ? 'Geldi' : 'Bekleniyor'})
                            </span>
                          ))}
                        </div>
                      )}
                      {meta.cleanNote && (
                        <p className="text-xs sm:text-sm text-slate-600">{meta.cleanNote}</p>
                      )}
                    </div>
                  </div>

                  {/* Sütun 2 (lg+): İş & Protez / Diş */}
                  <div className="hidden lg:flex flex-col gap-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 text-xs font-bold">
                        {item.isAdi}
                      </span>
                      <span className="text-xs sm:text-sm text-slate-600 break-words">
                        {item.protezTuru}
                      </span>
                      {item.renk && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 text-xs font-semibold">
                          {item.renk}
                        </span>
                      )}
                    </div>
                    {item.disNo && (
                      <div className="min-w-0">
                        <span className="inline-flex flex-wrap items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold max-w-full">
                          Diş: <DisSemasi disNo={item.disNo} size="xs" />
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Sütun 3 (lg+): Lab & Tarih */}
                  <div className="hidden lg:flex flex-wrap items-center gap-1.5 min-w-0 text-xs sm:text-sm text-slate-600 tabular-nums">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                      {item.lab}
                    </span>
                    {formattedItemDate && (
                      <span className="truncate">
                        {datePrefix}: {formattedItemDate}
                      </span>
                    )}
                    {isBeklenen && sentDate && (
                      <span className="truncate">Veriliş: {formatDateTR(sentDate)}</span>
                    )}
                    {isBeklenen && waitDays !== null && (
                      <span
                        className={
                          waitDays >= 5
                            ? 'px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700 text-xs font-bold'
                            : 'text-xs text-slate-500 font-medium'
                        }
                      >
                        {waitDays}g labda
                      </span>
                    )}
                  </div>

                  {/* Sütun 4 (lg+): Durum (Giden İşler'de: Labdan Beklenen) */}
                  <div className="hidden lg:flex flex-wrap items-center gap-1.5 min-w-0">
                    {isRevisionChild && (
                      <span
                        className="px-2 py-0.5 rounded-md bg-violet-50 text-violet-700 border border-violet-200 text-xs font-bold"
                        title="Revizyon / Tekrar Gönderim sonucu beklenen iş"
                      >
                        RPT
                      </span>
                    )}
                    {isDesimante && (
                      <span
                        className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 text-xs font-bold"
                        title="Protez abutment ile birlikte çıktı; labda ayrılıyor (primsiz)"
                      >
                        Desimante
                      </span>
                    )}
                    {isBeklenen && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
                        ⏳ Labda
                      </span>
                    )}
                    {isGiden && linkedChildren.length === 0 && (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                    {isGidecek && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-xs font-semibold">
                        Laba Verilecek
                      </span>
                    )}
                    {isGidecek &&
                      plannedExpects.map((ex) => (
                        <span
                          key={ex}
                          className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-medium"
                          title="Laba verilince beklenecek"
                        >
                          → {ex}
                        </span>
                      ))}
                    {isGiden &&
                      linkedChildren.map((ch) => (
                        <span
                          key={ch.id}
                          className={`px-2 py-0.5 rounded-md text-xs font-medium ${
                            ch.durum === 'geldi'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {ch.durum === 'geldi' ? '✓' : '⏳'} {ch.isAdi}
                        </span>
                      ))}
                    {isGelenActive && (
                      <span
                        className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                          meta.patientNotified
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        {meta.patientNotified
                          ? `✓ Hasta Bilgilendirildi${meta.patientNotifiedDate ? ` (${formatDateTR(meta.patientNotifiedDate)})` : ''}`
                          : 'Hastaya Haber Bekliyor'}
                      </span>
                    )}
                    {isGelenClosed && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                        {meta.nextStageName
                          ? `→ ${meta.nextStageName}${meta.nextStageDate ? ` (${formatDateTR(meta.nextStageDate)})` : ''}`
                          : `✓ Teslim Edildi${meta.deliveredDate ? ` (${formatDateTR(meta.deliveredDate)})` : ''}`}
                      </span>
                    )}
                  </div>

                  {/* Sütun 5 (lg+): Not */}
                  <div className="hidden lg:block min-w-0">
                    {meta.cleanNote ? (
                      <p
                        className="text-xs sm:text-sm text-slate-600 line-clamp-2 break-words"
                        title={meta.cleanNote}
                      >
                        {meta.cleanNote}
                      </p>
                    ) : (
                      <span className="text-xs text-slate-300">—</span>
                    )}
                  </div>

                  {/* Sütun 6: İşlemler — üst sıra ana akış, alt sıra yardımcı işlemler */}
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {(isGidecek || isBeklenen || isGelenActive || isGelenClosed) && (
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        {isGidecek && (
                          <button
                            type="button"
                            onClick={() => {
                              const flowItems = getLabType(item.protezTuru)?.flow?.gelenItems || [];
                              setGittiTarget(item);
                              setGittiTarih(todayIso);
                              setGittiExpects(plannedExpects);
                              setGittiExpectOptions([...new Set([...flowItems, ...plannedExpects])]);
                              setGittiNot(meta.cleanNote);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Laba Verildi
                          </button>
                        )}
                        {isBeklenen && (
                          <button
                            type="button"
                            onClick={() => {
                              setGeldiTarget(item);
                              setGeldiTarih(todayIso);
                              setGeldiNot(meta.cleanNote);
                              setGeldiBelirsiz(false);
                              setGeldiAsama('');
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Geldi
                          </button>
                        )}
                        {isGelenActive && (
                          <>
                            {nextStepName && (
                              <button
                                type="button"
                                onClick={() => openNextStageModal(item)}
                                title={`Sonraki aşama: ${nextStepName}`}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition"
                              >
                                <span>Sonraki Aşama</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                let clinicMsg = '';
                                runAction(
                                  'Kapatılıyor...',
                                  async () => {
                                    await closeLabGelen(item.id, { tarih: todayIso });
                                    // Teslim hastaya da işlenir (dentin provası yoksa önce dentin provası)
                                    clinicMsg = await recordClinicSafe(item, {
                                      delivered: true,
                                      tarih: todayIso,
                                    });
                                  },
                                  () =>
                                    `İş teslim edildi / tamamlandı olarak kapatıldı.${clinicMsg ? ` ${clinicMsg}` : ''}`
                                );
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Teslim Edildi
                            </button>
                            {!isDesimante && (
                              <button
                                type="button"
                                onClick={() => openNextStageModal(item, { forceRevision: true })}
                                title="Revizyon / Tekrar Gönderim — hangi aşamanın tekrar geleceğini seçersiniz"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-800 text-xs font-semibold transition"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                RPT
                              </button>
                            )}
                          </>
                        )}
                        {isGelenClosed && (
                          <button
                            type="button"
                            onClick={() => {
                              let removed = 0;
                              runAction(
                                'Tekrar açılıyor...',
                                async () => {
                                  removed = (await reopenLabGelen(item.id))?.removedCount || 0;
                                },
                                () => `Klinikte Hazır listesine geri alındı.${removedMsg(removed)}`
                              );
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Tekrar Aç
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-1">
                      {isGelenActive && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              'Güncelleniyor...',
                              () => toggleLabPatientNotified(item.id, !meta.patientNotified, todayIso),
                              meta.patientNotified
                                ? 'Hasta bilgilendirme işareti kaldırıldı.'
                                : 'Hastaya haber verildi olarak işaretlendi.'
                            )
                          }
                          title={
                            meta.patientNotified
                              ? 'Hastaya haber verildi — işareti kaldırmak için tıklayın'
                              : 'Hastaya haber verildi olarak işaretle'
                          }
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-xs font-semibold transition ${
                            meta.patientNotified
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          }`}
                        >
                          {meta.patientNotified ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Bell className="w-3.5 h-3.5" />
                          )}
                          {meta.patientNotified ? 'Haber Verildi' : 'Haber Ver'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setVakaTarget(item)}
                        title="Vaka: bu işin klinik ve lab adımları (kronolojik)"
                        className="px-2 py-1 inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg transition"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        Vaka
                      </button>
                      {canRevertGitti && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              'Geri alınıyor...',
                              () => revertLabGitti(item.id),
                              'Gönderim Bekleyenlere geri alındı.'
                            )
                          }
                          title="Gönderim Bekleyen'e Geri Al"
                          className="p-1.5 text-slate-400 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition"
                        >
                          <Undo2 className="w-4 h-4" />
                        </button>
                      )}
                      {isGelenActive && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              'Geri alınıyor...',
                              () => revertLabGeldi(item.id),
                              'Labdan Beklenenlere taşındı.'
                            )
                          }
                          title="Labdan Beklenen'e Geri Al"
                          className="p-1.5 text-slate-400 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition"
                        >
                          <Undo2 className="w-4 h-4" />
                        </button>
                      )}
                      {isGelenClosed && (
                        <button
                          type="button"
                          onClick={() => {
                            let removed = 0;
                            runAction(
                              'Geri alınıyor...',
                              async () => {
                                removed = (await revertLabGeldi(item.id))?.removedCount || 0;
                              },
                              () => `Labdan Beklenenlere taşındı.${removedMsg(removed)}`
                            );
                          }}
                          title="Labdan Beklenen'e Geri Al"
                          className="p-1.5 text-slate-400 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition"
                        >
                          <Undo2 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setForm({ open: true, mode: 'edit', initial: item })}
                        title="Düzenle"
                        className="p-1.5 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        title="Sil"
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {vakaTarget && (
        <VakaModal
          hasta={vakaTarget.hasta}
          labId={vakaTarget.id}
          onClose={() => setVakaTarget(null)}
          editable={!isDoctor}
          doktorId={vakaTarget.doktorId || ''}
          doctors={doctors}
          onChanged={async () => {
            await load();
            onChanged?.();
          }}
          showLoading={showLoading}
          hideLoading={hideLoading}
          showToast={showToast}
        />
      )}

      {/* Laba Verildi Onay Modalı */}
      {gittiTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-2.5">
          <div className={BIG_MODAL_CLS}>
            <div className={BIG_MODAL_HEADER_CLS}>
              <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">Laba Verildi İşaretle</h3>
              <button
                type="button"
                onClick={() => setGittiTarget(null)}
                title="Kapat"
                className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className={BIG_MODAL_BODY_CLS}>
            <div className={BIG_MODAL_INNER_CLS}>
            <p className="text-base text-slate-700">
              <strong>{gittiTarget.hasta}</strong> — {gittiTarget.isAdi} ({gittiTarget.protezTuru})
            </p>
            <div>
              <label className="block text-sm font-semibold text-slate-600 mb-1">
                Laba Veriliş Tarihi
              </label>
              <input
                type="date"
                value={gittiTarih}
                onChange={(e) => setGittiTarih(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-teal-500 px-3 py-2 text-sm outline-none"
              />
            </div>
            {gittiExpectOptions.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-2">
                <span className="block text-sm font-bold text-amber-900">
                  Otomatik Labdan Beklenenlere Eklenecek Aşama
                </span>
                <div className="space-y-1.5">
                  {gittiExpectOptions.map((ex) => (
                    <label
                      key={ex}
                      className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={gittiExpects.includes(ex)}
                        onChange={() =>
                          setGittiExpects((prev) =>
                            prev.includes(ex) ? prev.filter((x) => x !== ex) : [...prev, ex]
                          )
                        }
                        className="w-4 h-4 rounded text-teal-600"
                      />
                      <span>{ex}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div>
              <label className="block text-sm font-semibold text-slate-600 mb-1">Not (opsiyonel)</label>
              <input
                type="text"
                value={gittiNot}
                onChange={(e) => setGittiNot(e.target.value)}
                placeholder="Not (opsiyonel)..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-teal-500 px-3 py-2 text-sm outline-none"
              />
            </div>
            </div>
            </div>
            <div className={BIG_MODAL_FOOTER_CLS}>
              <button
                type="button"
                onClick={() => setGittiTarget(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={confirmGitti}
                className="px-5 py-2 text-sm font-semibold bg-teal-600 hover:bg-teal-700 text-white rounded-xl transition"
              >
                Laba Verildi Olarak Onayla
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Geldi Onay Modalı */}
      {geldiTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-2.5">
          <div className={BIG_MODAL_CLS}>
            <div className={BIG_MODAL_HEADER_CLS}>
              <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">Labdan Geldi İşaretle</h3>
              <button
                type="button"
                onClick={() => setGeldiTarget(null)}
                title="Kapat"
                className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            <div className={BIG_MODAL_BODY_CLS}>
            <div className={BIG_MODAL_INNER_CLS}>
            <p className="text-base text-slate-700">
              <strong>{geldiTarget.hasta}</strong> — {geldiTarget.isAdi}
            </p>
            {isLabKarariItem(geldiTarget.isAdi) && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-2">
                <div className="text-sm font-bold text-amber-900">Labdan hangi aşama geldi? *</div>
                <p className="text-xs text-amber-800">
                  Dönüş aşamasına lab karar vermişti. Seçilen aşama sonraki adımlarda (teslim, sonraki aşama,
                  hastaya kayıt) kullanılır.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {getLabKarariStageOptions(geldiTarget.protezTuru).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setGeldiAsama(st)}
                      className={`text-left rounded-lg border px-2.5 py-1.5 text-sm font-semibold transition ${
                        geldiAsama === st
                          ? 'border-amber-500 bg-amber-500 text-white'
                          : 'border-amber-200 bg-white text-slate-700 hover:border-amber-400'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div>
              <label className="block text-sm font-semibold text-slate-600 mb-1">Geliş Tarihi</label>
              <input
                type="date"
                disabled={geldiBelirsiz}
                value={geldiTarih}
                onChange={(e) => setGeldiTarih(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-teal-500 px-3 py-2 text-sm disabled:opacity-50 outline-none"
              />
              <label className="mt-2 inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={geldiBelirsiz}
                  onChange={(e) => setGeldiBelirsiz(e.target.checked)}
                  className="w-4 h-4 rounded text-teal-600"
                />
                Tarih Belirsiz
              </label>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-600 mb-1">Not (opsiyonel)</label>
              <input
                type="text"
                value={geldiNot}
                onChange={(e) => setGeldiNot(e.target.value)}
                placeholder="Not (opsiyonel)..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-teal-500 px-3 py-2 text-sm outline-none"
              />
            </div>
            </div>
            </div>
            <div className={BIG_MODAL_FOOTER_CLS}>
              <button
                type="button"
                onClick={() => setGeldiTarget(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={confirmGeldi}
                className="px-5 py-2 text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition"
              >
                Onayla
              </button>
            </div>
          </div>
        </div>
      )}

      {excelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="labExcelTitle"
            className="bg-white rounded-2xl shadow-xl max-w-sm w-full max-h-[95vh] overflow-y-auto p-5 border border-slate-100 space-y-4"
          >
            <div>
              <h3 id="labExcelTitle" className="text-base font-semibold text-slate-900">
                Excel Dışa Aktar
              </h3>
              <p className="text-sm text-slate-600 mt-1">Excel dosyasına dahil edilecek sekmeleri seçin.</p>
              <p className="text-sm font-semibold text-teal-800 mt-1 tabular-nums">Dönem: {periodLabel}</p>
            </div>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setExcelTabs(excelTabs.length === SECTIONS.length ? [] : SECTIONS.map((s) => s.id))
                }
                className="text-sm font-semibold text-teal-700 hover:text-teal-900"
              >
                {excelTabs.length === SECTIONS.length ? 'Seçimi Temizle' : 'Tümünü Seç'}
              </button>
              <button
                type="button"
                onClick={() => setExcelTabs([section])}
                className="text-sm font-semibold text-slate-600 hover:text-slate-900"
              >
                Sadece Bu Sekme
              </button>
            </div>
            <div className="space-y-1.5">
              {SECTIONS.map(({ id, label }) => (
                <label
                  key={id}
                  className="flex items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2 cursor-pointer hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={excelTabs.includes(id)}
                    onChange={() =>
                      setExcelTabs((prev) =>
                        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
                      )
                    }
                    className="w-4 h-4 rounded text-teal-600"
                  />
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold text-slate-800">{label}</span>
                    {excelSources[id].sub && (
                      <span className="block text-xs text-slate-500">{excelSources[id].sub}</span>
                    )}
                  </span>
                  <span className="text-xs font-bold tabular-nums text-slate-600">
                    {excelSources[id].list.length}
                  </span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExcelModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
              >
                İptal
              </button>
              <button
                type="button"
                onClick={downloadExcel}
                disabled={excelTabs.length === 0}
                className="px-4 py-2 text-sm font-semibold bg-teal-600 hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl transition"
              >
                Excel İndir
              </button>
            </div>
          </div>
        </div>
      )}

      <LabFormModal
        open={form.open}
        mode={form.mode}
        initial={form.initial}
        patients={patients}
        doctors={doctors}
        onClose={() => setForm((f) => ({ ...f, open: false }))}
        onSubmit={handleFormSubmit}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Lab Kaydını Sil"
        message={deleteTarget ? `"${deleteTarget.hasta} - ${deleteTarget.isAdi}" kaydını silmek istiyor musunuz?` : ''}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          const id = deleteTarget?.id;
          setDeleteTarget(null);
          if (id) await runAction('Siliniyor...', () => deleteLabIs(id), 'Lab kaydı silindi.');
        }}
      />
    </section>
  );
}
