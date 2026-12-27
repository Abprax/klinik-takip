import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { supabase } from '../lib/supabase';
import {
  cancelQueuedWaReminder,
  getLabDigestPreview,
  getUpcomingAppointmentReminders,
  getWaReminderLogs,
  getWaReminderSettings,
  markWaReminderManualSent,
  queueLabDigestNow,
  queueWaReminderForAppointment,
  retryWaReminderLog,
  saveWaLabDigestSettings,
  saveWaReminderSettings,
  sendTestWaReminder,
  skipWaReminderForAppointment,
} from '../lib/api';
import { LAB_DIGEST_DEFAULTS, LAB_DIGEST_WEEKDAYS, getLabDigestLabNames } from '../lib/labWhatsAppUtils';
import { LABS } from '../lib/labFlows';
import { ODEME_ARAMA_TUR, ODEME_MESAJ_TUR } from '../lib/borcTakip';
import {
  DEFAULT_REMINDER_SETTINGS,
  DEFAULT_REMINDER_TEMPLATES,
  buildWaMeUrl,
  formatTurkishAppointmentDate,
  isBridgeOnline,
  normalizeTurkishPhoneToE164,
  renderReminderMessage,
} from '../lib/whatsappReminderUtils';
import { addDaysIso, toIsoDateLocal } from '../lib/utils';
import { GelenMesajSekmesi } from './GelenMesajlar';
import PhoneInput from './PhoneInput';

const TABS = [
  { id: 'yaklasan', label: 'Yaklaşan Randevular' },
  { id: 'gelen', label: 'Gelen Mesajlar' },
  { id: 'lab', label: 'Lab Bildirimi' },
  { id: 'ayarlar', label: 'Ayarlar & Test' },
  { id: 'gecmis', label: 'Gönderim Geçmişi' },
];

const FILTERS = [
  { id: 'all', label: 'Tümü' },
  { id: 'notSent', label: 'Gönderilmedi' },
  { id: 'sent', label: 'Gönderildi' },
  { id: 'noPhone', label: 'Telefon Eksik' },
];

const BRIDGE_STALE_MS = 3 * 60 * 1000;
const STATUS_BADGES = {
  gonderildi: { label: 'Gönderildi', cls: 'bg-emerald-100 text-emerald-800' },
  gonderiliyor: { label: 'Gönderiliyor', cls: 'bg-sky-100 text-sky-800' },
  bekliyor: { label: 'Kuyrukta', cls: 'bg-amber-100 text-amber-800' },
  hata: { label: 'Hata', cls: 'bg-rose-100 text-rose-800' },
  atlandi: { label: 'Atlandı', cls: 'bg-slate-200 text-slate-700' },
  iptal: { label: 'İptal', cls: 'bg-slate-200 text-slate-700' },
  '': { label: 'Gönderilmedi', cls: 'bg-slate-100 text-slate-600' },
};
const CHANNEL_LABELS = { baileys: 'Baileys', manuel: 'Manuel', cloud_api: 'Cloud API' };

const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/30';
const labelCls = 'block text-sm font-semibold text-slate-600 mb-1';

function StatusBadge({ status }) {
  const meta = STATUS_BADGES[status] || STATUS_BADGES[''];
  return (
    <span className={`px-2 py-0.5 rounded-md text-xs font-bold ${meta.cls}`}>{meta.label}</span>
  );
}

function formatDateTimeLocal(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function settingsToForm(settings) {
  return {
    aktif: settings.aktif === true,
    klinikAdi: settings.klinikAdi || '',
    oncekiSaat: String(settings.oncekiSaat ?? DEFAULT_REMINDER_SETTINGS.oncekiSaat),
    gonderimBaslangicSaati: settings.gonderimBaslangicSaati || DEFAULT_REMINDER_SETTINGS.gonderimBaslangicSaati,
    gonderimBitisSaati: settings.gonderimBitisSaati || DEFAULT_REMINDER_SETTINGS.gonderimBitisSaati,
    gunlukLimit: String(settings.gunlukLimit ?? DEFAULT_REMINDER_SETTINGS.gunlukLimit),
    minAralikSn: String(settings.minAralikSn ?? DEFAULT_REMINDER_SETTINGS.minAralikSn),
    maxAralikSn: String(settings.maxAralikSn ?? DEFAULT_REMINDER_SETTINGS.maxAralikSn),
    sablonlar:
      Array.isArray(settings.sablonlar) && settings.sablonlar.length > 0
        ? [...settings.sablonlar]
        : [...DEFAULT_REMINDER_TEMPLATES],
  };
}

function labSettingsToForm(settings) {
  const phones = settings?.labTelefonlari || {};
  const telefonlar = {};
  getLabDigestLabNames(phones, LABS).forEach((lab) => {
    const raw = phones[lab] || '';
    const info = normalizeTurkishPhoneToE164(raw);
    telefonlar[lab] = raw ? (info.valid ? info.display : raw) : '';
  });
  return {
    aktif: settings?.labBildirimAktif === true,
    saat: settings?.labBildirimSaati || LAB_DIGEST_DEFAULTS.saat,
    gunler: Array.isArray(settings?.labBildirimGunleri)
      ? [...settings.labBildirimGunleri]
      : [...LAB_DIGEST_DEFAULTS.gunler],
    telefonlar,
  };
}

export default function WhatsAppRemindersModal({
  open,
  onClose,
  onOpenPatient,
  onChanged,
  showToast,
  initialTab = 'yaklasan',
  gelenKutusu,
}) {
  const [tab, setTab] = useState('yaklasan');
  const [loading, setLoading] = useState(false);
  const [upcoming, setUpcoming] = useState({
    items: [],
    settings: null,
    sentTodayCount: 0,
    tableReady: true,
  });
  const [logsState, setLogsState] = useState({ logs: [], tableReady: true });
  const [filter, setFilter] = useState('all');
  const [expanded, setExpanded] = useState(() => new Set());
  const [busyKey, setBusyKey] = useState('');
  const [form, setForm] = useState(() => settingsToForm(DEFAULT_REMINDER_SETTINGS));
  const [saving, setSaving] = useState(false);
  const [previewIdx, setPreviewIdx] = useState(0);
  const [testPhone, setTestPhone] = useState('');
  const [testText, setTestText] = useState('');
  const [testing, setTesting] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [labForm, setLabForm] = useState(() => labSettingsToForm(null));
  const [labPreview, setLabPreview] = useState({ labs: [], todayIso: '', error: '' });
  const [labSaving, setLabSaving] = useState(false);

  const formDirtyRef = useRef(false);
  const labDirtyRef = useRef(false);
  const mountedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const settings = upcoming.settings;
  const tableReady = upcoming.tableReady && logsState.tableReady;

  const updateForm = useCallback((patch) => {
    formDirtyRef.current = true;
    setForm((prev) => ({ ...prev, ...patch }));
  }, []);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) setLoading(true);
      try {
        const [up, lg] = await Promise.all([
          getUpcomingAppointmentReminders({ daysAhead: 3 }),
          getWaReminderLogs({ limit: 60 }),
        ]);
        if (!mountedRef.current) return;
        setUpcoming(up);
        setLogsState(lg);
        if (up.settings && !formDirtyRef.current) setForm(settingsToForm(up.settings));
        if (up.settings && !labDirtyRef.current) setLabForm(labSettingsToForm(up.settings));
        try {
          const lp = await getLabDigestPreview({ settings: up.settings });
          if (mountedRef.current) setLabPreview({ ...lp, error: '' });
        } catch (labErr) {
          if (mountedRef.current) {
            setLabPreview((prev) => ({ ...prev, error: labErr?.message || 'Lab işleri yüklenemedi.' }));
          }
        }
      } catch (err) {
        if (!silent) showToast?.(err?.message || 'WhatsApp hatırlatma verileri yüklenemedi.', 'error');
      } finally {
        if (!silent && mountedRef.current) setLoading(false);
      }
    },
    [showToast]
  );

  // Açılışta yükle
  useEffect(() => {
    mountedRef.current = open;
    if (!open) return undefined;
    formDirtyRef.current = false;
    labDirtyRef.current = false;
    setTab(initialTab || 'yaklasan');
    setFilter('all');
    setExpanded(new Set());
    load();
    return () => {
      mountedRef.current = false;
    };
  }, [open, load, initialTab]);

  // Esc kapatır; yazı alanındayken kapatmaz ki kaydedilmemiş ayar yanlışlıkla kaybolmasın
  useEffect(() => {
    if (!open) return undefined;
    const esc = (e) => {
      if (e.key === 'Escape' && !e.target.closest?.('input, textarea, select')) onCloseRef.current();
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);

  // Köprü rozeti için dakikalık saat
  useEffect(() => {
    if (!open) return undefined;
    const timer = setInterval(() => setNowMs(Date.now()), 20000);
    return () => clearInterval(timer);
  }, [open]);

  // Realtime
  useEffect(() => {
    if (!open || !supabase) return undefined;
    let logTimer = null;
    let settingsTimer = null;

    const channel = supabase
      .channel(`klinik-wa-reminders-modal-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wa_hatirlatma_loglari' }, () => {
        clearTimeout(logTimer);
        logTimer = setTimeout(() => load({ silent: true }), 700);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wa_hatirlatma_ayarlari' }, () => {
        clearTimeout(settingsTimer);
        settingsTimer = setTimeout(async () => {
          try {
            const fresh = await getWaReminderSettings();
            if (!mountedRef.current) return;
            setUpcoming((prev) => ({ ...prev, settings: fresh, tableReady: fresh.tableReady }));
            if (!formDirtyRef.current) setForm(settingsToForm(fresh));
            if (!labDirtyRef.current) setLabForm(labSettingsToForm(fresh));
          } catch {
            // sessiz
          }
        }, 500);
      })
      .subscribe();

    return () => {
      clearTimeout(logTimer);
      clearTimeout(settingsTimer);
      supabase.removeChannel(channel);
    };
  }, [open, load]);

  const bridge = useMemo(() => {
    const status = settings?.kopruDurumu || 'bagli_degil';
    const lastSeen = settings?.kopruSonGorulme || null;
    const online = isBridgeOnline(status, lastSeen, nowMs);
    const ts = lastSeen ? new Date(lastSeen).getTime() : NaN;
    const fresh = Number.isFinite(ts) && nowMs - ts <= BRIDGE_STALE_MS;
    if (online) return { online: true, label: 'Köprü Bağlı', cls: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-500', lastSeen };
    if (status === 'qr_bekliyor' && fresh) {
      return {
        online: false,
        label: 'QR Bekliyor',
        cls: 'bg-amber-100 text-amber-800',
        dot: 'bg-amber-500',
        lastSeen,
        qr: settings?.kopruQr || '',
      };
    }
    if (status === 'hata') {
      return { online: false, label: 'WhatsApp Reddetti', cls: 'bg-rose-100 text-rose-800', dot: 'bg-rose-500', lastSeen };
    }
    return { online: false, label: 'Köprü Çevrimdışı', cls: 'bg-slate-200 text-slate-700', dot: 'bg-slate-400', lastSeen };
  }, [settings, nowMs]);

  const bridgeQr = bridge.qr || '';
  const [qrDataUrl, setQrDataUrl] = useState('');
  useEffect(() => {
    if (!bridgeQr) {
      setQrDataUrl('');
      return undefined;
    }
    let cancelled = false;
    QRCode.toDataURL(bridgeQr, { margin: 2, width: 288, errorCorrectionLevel: 'L' })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [bridgeQr]);

  const stats = useMemo(() => {
    const items = upcoming.items || [];
    return {
      all: items.length,
      sent: items.filter((i) => i.status === 'gonderildi').length,
      notSent: items.filter((i) => i.status !== 'gonderildi').length,
      noPhone: items.filter((i) => !i.phoneInfo.valid).length,
    };
  }, [upcoming.items]);

  const filteredItems = useMemo(() => {
    const items = upcoming.items || [];
    if (filter === 'sent') return items.filter((i) => i.status === 'gonderildi');
    if (filter === 'notSent') return items.filter((i) => i.status !== 'gonderildi');
    if (filter === 'noPhone') return items.filter((i) => !i.phoneInfo.valid);
    return items;
  }, [upcoming.items, filter]);

  const previewText = useMemo(() => {
    const templates = form.sablonlar.filter((t) => t.trim());
    const list = templates.length > 0 ? templates : DEFAULT_REMINDER_TEMPLATES;
    const template = list[Math.min(previewIdx, list.length - 1)] || list[0];
    return renderReminderMessage(template, {
      hasta: 'Ayşe Yılmaz',
      tarih: addDaysIso(toIsoDateLocal(new Date()), 1),
      saat: '10:30',
      doktor: 'Dt. Örnek Hekim',
      klinik: form.klinikAdi || DEFAULT_REMINDER_SETTINGS.klinikAdi,
    });
  }, [form.sablonlar, form.klinikAdi, previewIdx]);

  if (!open) return null;

  const refreshAfterAction = async () => {
    await load({ silent: true });
    try {
      await onChanged?.();
    } catch {
      // sessiz
    }
  };

  const runAction = async (key, fn, fallbackMessage) => {
    if (busyKey) return;
    setBusyKey(key);
    try {
      const res = await fn();
      showToast?.(res?.message || fallbackMessage, 'success');
      await refreshAfterAction();
    } catch (err) {
      showToast?.(err?.message || 'İşlem başarısız oldu.', 'error');
    } finally {
      setBusyKey('');
    }
  };

  const toggleExpanded = (id) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleQueue = (item) =>
    runAction(
      `q-${item.appointment.id}`,
      () =>
        queueWaReminderForAppointment(item.appointment, {
          settings,
          doctorName: item.doctorName,
          phoneRaw: item.phoneRaw,
          customText: item.previewText,
        }),
      'Hatırlatma kuyruğa alındı.'
    );

  const handleManualSent = (item) =>
    runAction(
      `m-${item.appointment.id}`,
      () =>
        markWaReminderManualSent(item.appointment, {
          phoneRaw: item.phoneRaw,
          doctorName: item.doctorName,
          mesajMetni: item.previewText,
        }),
      'Gönderildi olarak işaretlendi.'
    );

  const handleSkip = (item) =>
    runAction(
      `s-${item.appointment.id}`,
      () =>
        skipWaReminderForAppointment(item.appointment, {
          doctorName: item.doctorName,
          phoneRaw: item.phoneRaw,
        }),
      'Hatırlatma atlandı.'
    );

  const handleDequeue = (item) =>
    runAction(
      `d-${item.appointment.id}`,
      () => cancelQueuedWaReminder(item.latestLog?.id),
      'Hatırlatma kuyruktan çıkarıldı.'
    );

  const handleRetry = (log) =>
    runAction(`r-${log.id}`, () => retryWaReminderLog(log), 'Hatırlatma yeniden kuyruğa alındı.');

  const handleSaveSettings = async () => {
    if (saving) return;
    const minSn = Number(form.minAralikSn);
    const maxSn = Number(form.maxAralikSn);
    if (Number.isFinite(minSn) && Number.isFinite(maxSn) && maxSn < minSn) {
      showToast?.('Maksimum bekleme süresi minimumdan küçük olamaz.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await saveWaReminderSettings({
        aktif: form.aktif,
        klinikAdi: form.klinikAdi,
        oncekiSaat: form.oncekiSaat,
        gonderimBaslangicSaati: form.gonderimBaslangicSaati,
        gonderimBitisSaati: form.gonderimBitisSaati,
        gunlukLimit: form.gunlukLimit,
        minAralikSn: form.minAralikSn,
        maxAralikSn: form.maxAralikSn,
        sablonlar: form.sablonlar,
        kanal: settings?.kanal || 'baileys',
      });
      formDirtyRef.current = false;
      if (res.settings) setForm(settingsToForm(res.settings));
      showToast?.(res.message || 'Ayarlar kaydedildi.', 'success');
      await refreshAfterAction();
    } catch (err) {
      showToast?.(err?.message || 'Ayarlar kaydedilemedi.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (testing) return;
    setTesting(true);
    try {
      const res = await sendTestWaReminder({
        telefon: testPhone,
        mesajMetni: testText,
        klinikAdi: form.klinikAdi,
      });
      showToast?.(
        bridge.online
          ? res.message || 'Test mesajı kuyruğa alındı.'
          : 'Test mesajı kuyruğa alındı. Köprü çevrimdışı; köprü açılınca gönderilecek.',
        'success'
      );
      await refreshAfterAction();
    } catch (err) {
      showToast?.(err?.message || 'Test mesajı kuyruğa alınamadı.', 'error');
    } finally {
      setTesting(false);
    }
  };

  const updateLabForm = (patch) => {
    labDirtyRef.current = true;
    setLabForm((prev) => ({ ...prev, ...patch }));
  };

  const toggleLabDay = (dayId) => {
    const has = labForm.gunler.includes(dayId);
    updateLabForm({ gunler: has ? labForm.gunler.filter((d) => d !== dayId) : [...labForm.gunler, dayId] });
  };

  const handleSaveLab = async () => {
    if (labSaving) return;
    setLabSaving(true);
    try {
      const res = await saveWaLabDigestSettings(labForm);
      labDirtyRef.current = false;
      if (res.settings) {
        setLabForm(labSettingsToForm(res.settings));
        setUpcoming((prev) => ({ ...prev, settings: res.settings }));
      }
      showToast?.(res.message || 'Lab bildirim ayarları kaydedildi.', 'success');
      await refreshAfterAction();
    } catch (err) {
      showToast?.(err?.message || 'Lab bildirim ayarları kaydedilemedi.', 'error');
    } finally {
      setLabSaving(false);
    }
  };

  const handleSendLabNow = (labItem) =>
    runAction(
      `lab-${labItem.lab}`,
      () =>
        queueLabDigestNow({
          lab: labItem.lab,
          telefon: labForm.telefonlar[labItem.lab] || '',
          mesajMetni: labItem.message,
        }),
      'Lab iş listesi kuyruğa alındı.'
    );

  const updateTemplate = (idx, value) => {
    updateForm({ sablonlar: form.sablonlar.map((t, i) => (i === idx ? value : t)) });
  };

  const dailyLimit = Number(settings?.gunlukLimit) || DEFAULT_REMINDER_SETTINGS.gunlukLimit;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-1.5 sm:p-2.5 overflow-y-auto">
      <div role="dialog" aria-modal="true" aria-labelledby="wa-pencere-baslik" className="bg-white rounded-2xl shadow-2xl w-[98vw] max-w-[2200px] p-4 sm:p-6 border border-slate-200 space-y-4 my-auto h-[95vh] overflow-y-auto">
        {/* Başlık */}
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="space-y-2 min-w-0">
            <h3 id="wa-pencere-baslik" className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <MessageCircle className="w-6 h-6 text-emerald-600" />
              WhatsApp Hatırlatma &amp; Lab Bildirimi
            </h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs sm:text-sm font-bold ${bridge.cls}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${bridge.dot}`} />
                {bridge.label}
                {bridge.lastSeen && (
                  <span className="font-medium opacity-80">• {formatDateTimeLocal(bridge.lastSeen)}</span>
                )}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-xs sm:text-sm font-bold ${
                  settings?.aktif ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'
                }`}
              >
                Otomatik Mod: {settings?.aktif ? 'Açık' : 'Kapalı'}
              </span>
              <span className="px-2 py-0.5 rounded-md text-xs sm:text-sm font-bold bg-teal-50 text-teal-800">
                Bugün: {upcoming.sentTodayCount} / {dailyLimit}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                load();
                gelenKutusu.yenile();
              }}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-50 text-sm font-semibold text-slate-700 transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Yenile
            </button>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
              aria-label="Kapat"
              title="Kapat"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {qrDataUrl && (
          <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <img
              src={qrDataUrl}
              alt="WhatsApp bağlantı QR kodu"
              className="w-56 h-56 sm:w-64 sm:h-64 rounded-lg bg-white p-1 shadow-sm shrink-0"
            />
            <div className="space-y-2 text-sm text-amber-900">
              <p className="text-base font-extrabold">Köprü WhatsApp bağlantısı bekliyor</p>
              <ol className="list-decimal pl-5 space-y-1">
                <li>Kliniğin telefonunda WhatsApp&apos;ı açın.</li>
                <li>
                  <strong>Ayarlar → Bağlı Cihazlar → Cihaz Bağla</strong> adımlarını izleyin.
                </li>
                <li>Telefonu bu QR koduna tutun.</li>
              </ol>
              <p className="text-xs opacity-80">
                QR kodu yaklaşık 20 saniyede bir kendiliğinden yenilenir; okutma başarılı olunca bu kutu kaybolur.
              </p>
            </div>
          </div>
        )}

        {!tableReady && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
            <div className="space-y-0.5">
              <p className="font-bold">WhatsApp hatırlatma tabloları henüz oluşturulmamış.</p>
              <p>
                <code className="font-mono">supabase_schema.sql</code> dosyasındaki{' '}
                <strong>Bölüm 17</strong> (WhatsApp Randevu Hatırlatma Ayarları ve Logları) bölümünü Supabase SQL
                Editor&apos;de çalıştırın, ardından <strong>Yenile</strong> butonuna basın.
              </p>
            </div>
          </div>
        )}

        {/* Sekmeler */}
        <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 gap-0.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition ${
                tab === t.id ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.label}
              {t.id === 'gelen' && gelenKutusu.gruplar.length > 0 && (
                <span className="ml-1.5 inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1 rounded-full bg-emerald-700 text-white text-xs font-bold tabular-nums">
                  {gelenKutusu.gruplar.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {tab === 'gelen' && <GelenMesajSekmesi kutu={gelenKutusu} onOpenPatient={onOpenPatient} />}

        {/* YAKLAŞAN RANDEVULAR */}
        {tab === 'yaklasan' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-sm font-semibold transition ${
                    filter === f.id
                      ? 'bg-teal-600 border-teal-600 text-white'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                  <span
                    className={`px-1.5 rounded-full text-xs font-bold ${
                      filter === f.id ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {stats[f.id]}
                  </span>
                </button>
              ))}
            </div>

            {loading && (upcoming.items || []).length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">Yükleniyor...</div>
            ) : filteredItems.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                {(upcoming.items || []).length === 0
                  ? 'Önümüzdeki 3 gün için planlanmış randevu bulunmuyor.'
                  : 'Bu filtreye uyan randevu yok.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
                {filteredItems.map((item) => {
                  const { appointment: appt, phoneInfo } = item;
                  const isOpen = expanded.has(appt.id);
                  const canSend =
                    phoneInfo.valid && !['gonderildi', 'gonderiliyor', 'bekliyor'].includes(item.status);
                  const busy = Boolean(busyKey);
                  return (
                    <div
                      key={appt.id}
                      className="rounded-xl border border-slate-200 px-3 py-2.5 space-y-1.5 hover:bg-slate-50/50 min-w-0"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md">
                          {formatTurkishAppointmentDate(appt.tarih)} • {appt.baslangicSaati}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenPatient?.(appt.hasta)}
                          className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-teal-700"
                        >
                          {appt.hasta}
                        </button>
                        <StatusBadge status={item.status} />
                      </div>

                      <div className="text-xs sm:text-sm text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>Hekim: {item.doctorName || 'Atanmadı'}</span>
                        {appt.islem && <span>İşlem: {appt.islem}</span>}
                      </div>

                      <div className="text-xs sm:text-sm">
                        {phoneInfo.valid ? (
                          <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            {phoneInfo.display}
                            {item.iletisimKisi && (
                              <span className="text-sky-700 font-semibold">({item.iletisimKisi})</span>
                            )}
                          </span>
                        ) : (
                          <span className="inline-flex flex-wrap items-center gap-1.5 text-rose-700 font-semibold">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {item.phoneRaw
                              ? `Telefon geçersiz: ${phoneInfo.reason}`
                              : 'Hastanın telefon numarası kayıtlı değil.'}
                            <button
                              type="button"
                              onClick={() => onOpenPatient?.(appt.hasta)}
                              className="underline text-teal-700 hover:text-teal-800"
                            >
                              Hasta Kartından Ekle
                            </button>
                          </span>
                        )}
                      </div>

                      {item.latestLog?.hataMesaji && ['hata', 'atlandi', 'iptal'].includes(item.status) && (
                        <div className="text-xs text-rose-700">{item.latestLog.hataMesaji}</div>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleExpanded(appt.id)}
                        className="w-full text-left rounded-lg bg-slate-50 border border-slate-100 px-2.5 py-1.5 text-xs sm:text-sm text-slate-600 whitespace-pre-wrap"
                      >
                        <span className="flex items-start justify-between gap-2">
                          <span className={isOpen ? '' : 'line-clamp-2'}>{item.previewText}</span>
                          {isOpen ? (
                            <ChevronUp className="w-3.5 h-3.5 shrink-0 text-slate-400 mt-0.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400 mt-0.5" />
                          )}
                        </span>
                      </button>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {canSend && (
                          <>
                            <button
                              type="button"
                              disabled={busy || !tableReady}
                              onClick={() => handleQueue(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
                            >
                              <Send className="w-3.5 h-3.5" />
                              Botla Gönder
                            </button>
                            <a
                              href={item.waMeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              wa.me ile Aç
                            </a>
                            <button
                              type="button"
                              disabled={busy || !tableReady}
                              onClick={() => handleManualSent(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 hover:bg-emerald-50 disabled:opacity-50 text-xs sm:text-sm font-semibold text-emerald-700"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Gönderildi İşaretle
                            </button>
                            <button
                              type="button"
                              disabled={busy || !tableReady}
                              onClick={() => handleSkip(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-50 text-xs sm:text-sm font-semibold text-slate-600"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              Atla
                            </button>
                          </>
                        )}
                        {item.status === 'bekliyor' && item.latestLog && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDequeue(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 hover:bg-rose-50 disabled:opacity-50 text-xs sm:text-sm font-semibold text-rose-700"
                          >
                            <X className="w-3.5 h-3.5" />
                            Kuyruktan Çıkar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* LAB BİLDİRİMİ */}
        {tab === 'lab' && (
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)] gap-4 items-start">
            <div className="rounded-xl border border-slate-200 p-3 sm:p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-base font-bold text-slate-900">Otomatik Lab İş Listesi</h4>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Seçilen günlerde belirlenen saatte her laba, o laba ait{' '}
                    <strong>Gönderim Bekleyen</strong> ve <strong>Labdan Beklenen</strong> işlerin listesi
                    WhatsApp&apos;tan gönderilir. Bekleyen işi olmayan laba mesaj gitmez.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={labForm.aktif}
                  onClick={() => updateLabForm({ aktif: !labForm.aktif })}
                  className={`relative shrink-0 w-12 h-7 rounded-full transition ${
                    labForm.aktif ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                      labForm.aktif ? 'translate-x-5' : ''
                    }`}
                  />
                </button>
              </div>
              <div className="text-xs font-semibold text-slate-500">
                Şu an: {labForm.aktif ? 'Açık' : 'Kapalı'} (Kaydet&apos;e basınca geçerli olur)
              </div>

              <div>
                <label className={labelCls}>Gönderim Saati</label>
                <input
                  type="time"
                  value={labForm.saat}
                  onChange={(e) => updateLabForm({ saat: e.target.value })}
                  className={`${inputCls} max-w-[10rem]`}
                />
                <p className="mt-1 text-xs text-slate-500">
                  Bilgisayar o saatte kapalıysa, gün içinde açıldığında (bitiş saati{' '}
                  {settings?.gonderimBitisSaati || DEFAULT_REMINDER_SETTINGS.gonderimBitisSaati}&apos;e kadar)
                  gönderilir.
                </p>
              </div>

              <div>
                <label className={labelCls}>Günler</label>
                <div className="flex flex-wrap gap-1.5">
                  {LAB_DIGEST_WEEKDAYS.map((d) => {
                    const on = labForm.gunler.includes(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => toggleLabDay(d.id)}
                        className={`px-3 py-1 rounded-lg border text-sm font-semibold transition ${
                          on
                            ? 'bg-teal-600 border-teal-600 text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {d.short}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className={labelCls}>Lab Telefonları</label>
                {Object.keys(labForm.telefonlar).map((lab) => (
                  <div key={lab} className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-2">
                    <span className="pt-2 text-sm font-semibold text-slate-700 truncate">{lab}</span>
                    <PhoneInput
                      value={labForm.telefonlar[lab]}
                      onChange={(v) => updateLabForm({ telefonlar: { ...labForm.telefonlar, [lab]: v } })}
                      className={inputCls}
                    />
                  </div>
                ))}
                <p className="text-xs text-slate-500">Numarası boş bırakılan laba mesaj gönderilmez.</p>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={labSaving || !tableReady}
                  onClick={handleSaveLab}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold shadow-xs transition"
                >
                  <Check className="w-4 h-4" />
                  {labSaving ? 'Kaydediliyor...' : 'Lab Ayarlarını Kaydet'}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {labPreview.error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                  {labPreview.error}
                </div>
              )}
              {labPreview.labs.length === 0 && !labPreview.error && (
                <div className="py-10 text-center text-sm text-slate-400">
                  {loading ? 'Yükleniyor...' : 'Lab kaydı bulunamadı.'}
                </div>
              )}
              {labPreview.labs.map((labItem) => {
                const phoneInfo = normalizeTurkishPhoneToE164(labForm.telefonlar[labItem.lab] || '');
                const hasWork = Boolean(labItem.message);
                const todayLog = labItem.todayLog;
                const queuedNow = todayLog && ['bekliyor', 'gonderiliyor'].includes(todayLog.durum);
                const isOpen = expanded.has(`lab-${labItem.lab}`);
                return (
                  <div key={labItem.lab} className="rounded-xl border border-slate-200 px-3 py-2.5 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm sm:text-[0.9375rem] font-bold text-slate-900">{labItem.lab}</span>
                      <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-800">
                        Gönderim bekleyen: {labItem.gidecekCount}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-sky-50 text-sky-800">
                        Labdan beklenen: {labItem.beklenenCount}
                      </span>
                      {todayLog && (
                        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                          Bugün: <StatusBadge status={todayLog.durum} />
                          {todayLog.gonderimZamani && formatDateTimeLocal(todayLog.gonderimZamani).slice(-5)}
                        </span>
                      )}
                    </div>
                    <div className="text-xs sm:text-sm">
                      {phoneInfo.valid ? (
                        <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {phoneInfo.display}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-700 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Lab telefonu girilmemiş.
                        </span>
                      )}
                    </div>
                    {hasWork ? (
                      <button
                        type="button"
                        onClick={() => toggleExpanded(`lab-${labItem.lab}`)}
                        className="w-full text-left rounded-lg bg-slate-50 border border-slate-100 px-2.5 py-1.5 text-xs sm:text-sm text-slate-600 whitespace-pre-wrap"
                      >
                        <span className="flex items-start justify-between gap-2">
                          <span className={isOpen ? '' : 'line-clamp-3'}>{labItem.message}</span>
                          {isOpen ? (
                            <ChevronUp className="w-3.5 h-3.5 shrink-0 text-slate-400 mt-0.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 shrink-0 text-slate-400 mt-0.5" />
                          )}
                        </span>
                      </button>
                    ) : (
                      <div className="text-xs sm:text-sm text-slate-400">Bu labda bekleyen iş yok.</div>
                    )}
                    {hasWork && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={Boolean(busyKey) || !tableReady || !phoneInfo.valid || queuedNow}
                          onClick={() => handleSendLabNow(labItem)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {queuedNow ? 'Kuyrukta' : 'Şimdi Gönder'}
                        </button>
                        {phoneInfo.valid && (
                          <a
                            href={buildWaMeUrl(phoneInfo.normalized, labItem.message)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            wa.me ile Aç
                          </a>
                        )}
                        {labForm.telefonlar[labItem.lab] !== (labSettingsToForm(settings).telefonlar[labItem.lab] || '') && (
                          <span className="text-xs text-amber-700">Telefon değişikliğini kaydetmeyi unutmayın.</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* AYARLAR & TEST */}
        {tab === 'ayarlar' && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
            <div className="rounded-xl border border-slate-200 p-3 sm:p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-base font-bold text-slate-900">Otomatik Hatırlatma</h4>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Varsayılan kapalıdır. Randevudan {form.oncekiSaat || '24'} saat önce, belirlenen saat
                    aralığında tek tek ve rastgele gecikmeyle gönderir. WhatsApp hesabının engellenmemesi için
                    günlük limiti düşük tutun.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.aktif}
                  onClick={() => updateForm({ aktif: !form.aktif })}
                  className={`relative shrink-0 w-12 h-7 rounded-full transition ${
                    form.aktif ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                      form.aktif ? 'translate-x-5' : ''
                    }`}
                  />
                </button>
              </div>
              <div className="text-xs font-semibold text-slate-500">
                Şu an: {form.aktif ? 'Açık' : 'Kapalı'} (Kaydet&apos;e basınca geçerli olur)
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="col-span-2 sm:col-span-4">
                  <label className={labelCls}>Klinik Adı</label>
                  <input
                    type="text"
                    value={form.klinikAdi}
                    onChange={(e) => updateForm({ klinikAdi: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Kaç Saat Önce (1-168)</label>
                  <input
                    type="number"
                    min={1}
                    max={168}
                    value={form.oncekiSaat}
                    onChange={(e) => updateForm({ oncekiSaat: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Başlangıç Saati</label>
                  <input
                    type="time"
                    value={form.gonderimBaslangicSaati}
                    onChange={(e) => updateForm({ gonderimBaslangicSaati: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Bitiş Saati</label>
                  <input
                    type="time"
                    value={form.gonderimBitisSaati}
                    onChange={(e) => updateForm({ gonderimBitisSaati: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Günlük Limit (1-200)</label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={form.gunlukLimit}
                    onChange={(e) => updateForm({ gunlukLimit: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Min Bekleme (sn)</label>
                  <input
                    type="number"
                    min={15}
                    max={600}
                    value={form.minAralikSn}
                    onChange={(e) => updateForm({ minAralikSn: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Max Bekleme (sn)</label>
                  <input
                    type="number"
                    min={15}
                    max={900}
                    value={form.maxAralikSn}
                    onChange={(e) => updateForm({ maxAralikSn: e.target.value })}
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* Şablonlar */}
            <div className="rounded-xl border border-slate-200 p-3 sm:p-4 space-y-3 xl:row-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-bold text-slate-900">Mesaj Şablonları</h4>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Her randevu için şablonlardan biri seçilir. Değişkenler:{' '}
                    {['{hasta}', '{tarih}', '{saat}', '{doktor}', '{klinik}'].map((v) => (
                      <code
                        key={v}
                        className="mx-0.5 px-1 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-xs"
                      >
                        {v}
                      </code>
                    ))}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateForm({ sablonlar: [...form.sablonlar, ''] })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Yeni Şablon
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateForm({ sablonlar: [...DEFAULT_REMINDER_TEMPLATES] });
                      setPreviewIdx(0);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Varsayılanlara Dön
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {form.sablonlar.map((tpl, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <span className="mt-2 text-xs font-bold text-slate-400 w-4 shrink-0">{idx + 1}</span>
                    <textarea
                      rows={3}
                      value={tpl}
                      onChange={(e) => updateTemplate(idx, e.target.value)}
                      onFocus={() => setPreviewIdx(idx)}
                      className={`${inputCls} text-sm`}
                    />
                    <button
                      type="button"
                      disabled={form.sablonlar.length <= 1}
                      onClick={() => {
                        updateForm({ sablonlar: form.sablonlar.filter((_, i) => i !== idx) });
                        setPreviewIdx(0);
                      }}
                      className="mt-1 p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 disabled:opacity-30"
                      aria-label="Şablonu sil"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3 space-y-1">
                <div className="text-xs font-bold text-emerald-800">
                  Canlı Önizleme (Şablon {Math.min(previewIdx, form.sablonlar.length - 1) + 1})
                </div>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{previewText}</p>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving || !tableReady}
                  onClick={handleSaveSettings}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold shadow-xs transition"
                >
                  <Check className="w-4 h-4" />
                  {saving ? 'Kaydediliyor...' : 'Ayarları Kaydet'}
                </button>
              </div>
            </div>

            {/* Test */}
            <div className="rounded-xl border border-slate-200 p-3 sm:p-4 space-y-3">
              <div>
                <h4 className="text-base font-bold text-slate-900">Güvenli Test Gönderimi</h4>
                <p className="text-sm text-slate-500 mt-0.5">
                  Kendi numaranıza örnek mesaj gönderir. Otomatik gönderim kapalıyken de çalışır. Köprü çevrimdışıysa
                  mesaj kuyruğa alınır ve köprü açılınca gönderilir.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>Telefon</label>
                  <PhoneInput value={testPhone} onChange={setTestPhone} className={inputCls} />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelCls}>Mesaj (boşsa örnek metin kullanılır)</label>
                  <textarea
                    rows={2}
                    value={testText}
                    onChange={(e) => setTestText(e.target.value)}
                    placeholder={previewText}
                    className={`${inputCls} text-sm`}
                  />
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={testing || !tableReady}
                  onClick={handleSendTest}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold shadow-xs transition"
                >
                  <Send className="w-4 h-4" />
                  {testing ? 'Kuyruğa alınıyor...' : 'Kendime Test Mesajı Gönder'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* GEÇMİŞ */}
        {tab === 'gecmis' && (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-2">
            {logsState.logs.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400 xl:col-span-2">Henüz gönderim kaydı yok.</div>
            ) : (
              logsState.logs.map((log) => {
                const isLabLog = String(log.tur || '').startsWith('lab');
                const canRetry =
                  ['hata', 'atlandi', 'iptal'].includes(log.durum) && (!isLabLog || Boolean(log.mesajMetni));
                const isOpen = expanded.has(log.id);
                return (
                  <div key={log.id} className="rounded-xl border border-slate-200 px-3 py-2.5 space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-slate-500">
                        {formatDateTimeLocal(log.gonderimZamani || log.createdAt)}
                      </span>
                      <span className="text-sm sm:text-[0.9375rem] font-bold text-slate-900">{log.hasta}</span>
                      <StatusBadge status={log.durum} />
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-xs font-bold text-slate-600">
                        {CHANNEL_LABELS[log.kanal] || log.kanal}
                      </span>
                    </div>
                    <div className="text-xs sm:text-sm text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5">
                      {log.telefon && (
                        <span>Tel: {normalizeTurkishPhoneToE164(log.telefon).display || log.telefon}</span>
                      )}
                      {isLabLog ? (
                        <span>{log.tur === 'lab_gunluk' ? 'Otomatik lab iş listesi' : 'Elle gönderilen lab iş listesi'}</span>
                      ) : log.tur === ODEME_MESAJ_TUR || log.tur === ODEME_ARAMA_TUR ? (
                        <span>{log.tur === ODEME_ARAMA_TUR ? 'Ödeme için arandı' : 'Ödeme hatırlatması'}</span>
                      ) : log.tur === 'cerrahi_bilgi' ? (
                        <span>
                          Ameliyat sonrası bilgilendirme
                          {log.randevuTarihi ? ` · ameliyat ${formatTurkishAppointmentDate(log.randevuTarihi)}` : ''}
                        </span>
                      ) : (
                        log.randevuTarihi && (
                          <span>
                            Randevu: {formatTurkishAppointmentDate(log.randevuTarihi)} {log.randevuSaati}
                          </span>
                        )
                      )}
                      {log.doktorAdi && <span>Hekim: {log.doktorAdi}</span>}
                    </div>
                    {log.hataMesaji && <div className="text-xs text-rose-700">{log.hataMesaji}</div>}
                    {log.mesajMetni && (
                      <button
                        type="button"
                        onClick={() => toggleExpanded(log.id)}
                        className="w-full text-left rounded-lg bg-slate-50 border border-slate-100 px-2.5 py-1.5 text-xs sm:text-sm text-slate-600 whitespace-pre-wrap"
                      >
                        <span className={isOpen ? '' : 'line-clamp-2'}>{log.mesajMetni}</span>
                      </button>
                    )}
                    {canRetry && (
                      <div>
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleRetry(log)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-50 text-xs sm:text-sm font-semibold text-slate-700"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Tekrar Dene
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
