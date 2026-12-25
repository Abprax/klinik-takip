import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import DisSemasi from './DisSemasi';
import {
  Activity,
  ArrowLeft,
  ChevronRight,
  Download,
  Pencil,
  Plus,
  ShieldCheck,
  Stethoscope,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { exportWorkbookToExcel } from '../lib/excelExport';
import {
  DOCTOR_COLORS,
  DOCTOR_SPECIALTIES,
  DOCTOR_TITLES,
  MONTHS_TR,
} from '../lib/constants';
import {
  deleteDoctor,
  getDoctorTrackingData,
  listDoctorAccounts,
  saveDoctor,
  toggleDoctorActive,
} from '../lib/api';
import {
  formatDisNoFdi,
  formatDateTR,
  formatDoctorName,
  formatTL,
  getDoctorColorStyles,
  isUzmanHekim,
  parseNoteMetadata,
  toIsoDateLocal,
} from '../lib/utils';
import { primsizDonemde } from '../lib/primsizDonem';
import { DoctorBadge } from './DoctorSelect';
import DoctorAccountModal from './DoctorAccountModal';
import { useRole } from '../lib/role';
import PhoneInput from './PhoneInput';

function DoctorFormModal({ open, editingDoctor, onClose, onSave }) {
  const [adSoyad, setAdSoyad] = useState('');
  const [unvan, setUnvan] = useState('Dt.');
  const [uzmanlik, setUzmanlik] = useState('Genel Diş Hekimi');
  const [renk, setRenk] = useState('teal');
  const [telefon, setTelefon] = useState('');
  const [aktif, setAktif] = useState(true);
  const [not, setNot] = useState('');
  const [primsizDonem, setPrimsizDonem] = useState(null);

  useEffect(() => {
    if (!open) return;
    setPrimsizDonem(editingDoctor?.primsizDonem || null);
    if (editingDoctor) {
      setAdSoyad(editingDoctor.adSoyad || '');
      setUnvan(editingDoctor.unvan || 'Dt.');
      setUzmanlik(editingDoctor.uzmanlik || 'Genel Diş Hekimi');
      setRenk(editingDoctor.renk || 'teal');
      setTelefon(editingDoctor.telefon || '');
      setAktif(editingDoctor.aktif !== false);
      setNot(editingDoctor.not || '');
    } else {
      setAdSoyad('');
      setUnvan('Dt.');
      setUzmanlik('Genel Diş Hekimi');
      setRenk('teal');
      setTelefon('');
      setAktif(true);
      setNot('');
    }
  }, [open, editingDoctor]);

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!adSoyad.trim()) return;
    onSave({
      id: editingDoctor?.id || '',
      adSoyad: adSoyad.trim(),
      unvan,
      uzmanlik,
      renk,
      telefon: telefon.trim(),
      aktif,
      not: not.trim(),
      primsizDonem,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-2.5">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-[94vw] max-w-xl p-5 space-y-4 max-h-[94vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-teal-600" />
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {editingDoctor ? 'Doktor Bilgilerini Düzenle' : 'Yeni Doktor Ekle'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-4">
              <label className="block text-sm font-semibold text-slate-600 mb-1">Ünvan</label>
              <select
                value={unvan}
                onChange={(e) => setUnvan(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
              >
                {DOCTOR_TITLES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-8">
              <label className="block text-sm font-semibold text-slate-600 mb-1">
                Ad Soyad *
              </label>
              <input
                type="text"
                required
                value={adSoyad}
                onChange={(e) => setAdSoyad(e.target.value)}
                placeholder="Örn: Ayşe Kaya"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-slate-600 mb-1">Uzmanlık</label>
              <select
                value={uzmanlik}
                onChange={(e) => setUzmanlik(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
              >
                {DOCTOR_SPECIALTIES.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-600 mb-1">Telefon</label>
              <PhoneInput value={telefon} onChange={setTelefon} showValidation={false} />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-600 mb-1.5">
              Takvim &amp; Rozet Rengi
            </label>
            <div className="flex flex-wrap gap-2">
              {DOCTOR_COLORS.map((c) => {
                const selected = renk === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setRenk(c.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold transition ${
                      selected
                        ? `${c.bg} ${c.text} ${c.border} ring-2 ${c.ring}`
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-full ${c.dot}`} />
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-600 mb-1">Not</label>
            <input
              type="text"
              value={not}
              onChange={(e) => setNot(e.target.value)}
              placeholder="Çalışma günleri, notlar..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 space-y-2.5">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={Boolean(primsizDonem)}
                onChange={(e) =>
                  setPrimsizDonem(e.target.checked ? { baslangic: toIsoDateLocal(new Date()), bitis: '' } : null)
                }
                className="w-4 h-4 rounded text-teal-600"
              />
              <span className="text-sm font-semibold text-slate-700">Primsiz dönem</span>
            </label>
            {primsizDonem && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block text-sm font-semibold text-slate-600">
                    <span className="block mb-1">Başlangıç</span>
                    <input
                      type="date"
                      value={primsizDonem.baslangic}
                      onChange={(e) => setPrimsizDonem((d) => ({ ...d, baslangic: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
                    />
                  </label>
                  <label className="block text-sm font-semibold text-slate-600">
                    <span className="block mb-1">Son gün</span>
                    <input
                      type="date"
                      min={primsizDonem.baslangic || undefined}
                      value={primsizDonem.bitis}
                      onChange={(e) => setPrimsizDonem((d) => ({ ...d, bitis: e.target.value }))}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
                    />
                  </label>
                </div>
                <p className="text-xs text-slate-500">
                  Bu tarihler arasındaki işlemlere prim yazılmaz. Başlangıç boşsa baştan beri, son gün boşsa
                  siz tarih girene kadar geçerlidir.
                </p>
              </>
            )}
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={aktif}
              onChange={(e) => setAktif(e.target.checked)}
              className="w-4 h-4 rounded text-teal-600"
            />
            <span className="text-sm font-medium text-slate-700">
              Aktif olarak görev yapıyor
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition"
            >
              Kaydet
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function DoctorsTab({
  year,
  month,
  doctors = [],
  refreshKey = 0,
  onDoctorsChanged,
  onOpenPatient,
  onEditRecord,
  onDeleteRecord,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [periodMode, setPeriodMode] = useState('month'); // 'month' | 'year' | 'custom'
  const [filterYear, setFilterYear] = useState(year);
  const [filterMonth, setFilterMonth] = useState(month);
  const [customStart, setCustomStart] = useState(() => toIsoDateLocal(new Date()));
  const [customEnd, setCustomEnd] = useState(() => toIsoDateLocal(new Date()));

  const [trackingData, setTrackingData] = useState(null);
  const [selectedDoctorId, setSelectedDoctorId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDoctor, setEditingDoctor] = useState(null);
  const role = useRole();
  const [accounts, setAccounts] = useState([]);
  const [accountDoctor, setAccountDoctor] = useState(null);

  const loadAccounts = useCallback(async () => {
    if (!role.isAdmin) return;
    try {
      setAccounts(await listDoctorAccounts());
    } catch {
      // Hesap listesi yüklenemezse performans ekranı yine çalışır.
    }
  }, [role.isAdmin]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  // Doktor hesabı yalnızca kendi kartını görür; doğrudan kendi detayı açılır.
  useEffect(() => {
    if (role.isDoctor && role.doktorId) setSelectedDoctorId(role.doktorId);
  }, [role.isDoctor, role.doktorId]);

  const dateRange = useMemo(() => {
    if (periodMode === 'year') {
      return { start: `${filterYear}-01-01`, end: `${filterYear}-12-31` };
    }
    if (periodMode === 'custom') {
      return {
        start: customStart || `${filterYear}-01-01`,
        end: customEnd || `${filterYear}-12-31`,
      };
    }
    const mm = String(filterMonth).padStart(2, '0');
    const lastDay = new Date(filterYear, filterMonth, 0).getDate();
    return {
      start: `${filterYear}-${mm}-01`,
      end: `${filterYear}-${mm}-${String(lastDay).padStart(2, '0')}`,
    };
  }, [periodMode, filterYear, filterMonth, customStart, customEnd]);

  const loadTracking = useCallback(async () => {
    try {
      const res = await getDoctorTrackingData(dateRange.start, dateRange.end);
      setTrackingData(res);
    } catch (err) {
      showToast(err.message || 'Doktor verileri yüklenemedi.', 'error');
    }
  }, [dateRange.start, dateRange.end, showToast]);

  useEffect(() => {
    loadTracking();
  }, [loadTracking, refreshKey]);

  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(() => {
    const arr = [];
    for (let y = currentYear - 3; y <= currentYear + 1; y++) arr.push(y);
    return arr;
  }, [currentYear]);

  const doctorList = useMemo(() => trackingData?.doctors || doctors || [], [trackingData, doctors]);

  const enrichedRows = useMemo(() => {
    const summaries = trackingData?.doctorSummaries || [];
    const byId = new Map(summaries.map((s) => [s.doktorId || 'unassigned', s]));

    const rows = doctorList.map((doc) => {
      const st = byId.get(doc.id) || {
        doktorId: doc.id,
        islemSatiri: 0,
        toplamAdet: 0,
        muayeneSayisi: 0,
        toplamPrim: 0,
        toplamUcret: 0,
        tahsilat: 0,
        atanmisHastaSayisi: 0,
        benzersizHastaSayisi: 0,
        byCategoryList: [],
        byProcedureList: [],
        records: [],
      };
      return { doctor: doc, ...st };
    });

    const unassigned = byId.get('unassigned');
    // Hekimi belirsiz işlemler ayrı satırda; klinik toplamına dahil edilir.
    if (unassigned && unassigned.records.length > 0) {
      rows.push({
        doctor: {
          id: '',
          adSoyad: 'Hekim Atanmamış İşlemler',
          unvan: '',
          uzmanlik: '',
          renk: 'slate',
          aktif: true,
        },
        ...unassigned,
      });
    }

    return rows
      .filter((r) => !role.isDoctor || r.doctor.id === role.doktorId)
      .sort(
        (a, b) =>
          Number(isUzmanHekim(a.doctor)) - Number(isUzmanHekim(b.doctor)) ||
          b.toplamPrim - a.toplamPrim ||
          b.toplamAdet - a.toplamAdet
      );
  }, [trackingData, doctorList, role.isDoctor, role.doktorId]);

  const kpiTotals = useMemo(() => {
    return enrichedRows.reduce(
      (acc, r) => {
        if (r.doctor.id && r.doctor.aktif !== false) acc.activeDocs += 1;
        acc.muayene += r.muayeneSayisi;
        acc.adet += r.toplamAdet;
        acc.prim += r.toplamPrim;
        acc.ucret += r.toplamUcret;
        return acc;
      },
      // Ödemeler hekime bağlı değil: tahsilat klinik toplamıdır (hekim hesabında gösterilmez).
      { activeDocs: 0, muayene: 0, adet: 0, prim: 0, ucret: 0, tahsilat: trackingData?.toplamTahsilat || 0 }
    );
  }, [enrichedRows, trackingData]);

  const handleSaveDoctor = async (payload) => {
    setModalOpen(false);
    showLoading('Doktor kaydediliyor...');
    try {
      const res = await saveDoctor(payload);
      showToast(res.message || 'Doktor kaydedildi.', 'success');
      await loadTracking();
      await onDoctorsChanged?.();
    } catch (err) {
      showToast(err.message || 'Doktor kaydedilemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleToggleActive = async (doc) => {
    showLoading('Durum güncelleniyor...');
    try {
      await toggleDoctorActive(doc.id, !doc.aktif);
      showToast(`${formatDoctorName(doc)} ${!doc.aktif ? 'aktif' : 'pasif'} yapıldı.`, 'success');
      await loadTracking();
      await onDoctorsChanged?.();
    } catch (err) {
      showToast(err.message || 'Durum güncellenemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleDeleteDoctor = async (doc) => {
    if (!window.confirm(`"${formatDoctorName(doc)}" kaydını silmek istediğinize emin misiniz? Geçmiş işlemler silinmez, hekim alanı boş kalır.`)) {
      return;
    }
    showLoading('Doktor siliniyor...');
    try {
      await deleteDoctor(doc.id);
      if (selectedDoctorId === doc.id) setSelectedDoctorId(null);
      showToast('Doktor silindi.', 'success');
      await loadTracking();
      await onDoctorsChanged?.();
    } catch (err) {
      showToast(err.message || 'Doktor silinemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleExportExcel = async () => {
    const summaryRows = enrichedRows.map((r) => ({
      Hekim: r.doctor.id ? formatDoctorName(r.doctor) : 'Atanmamış',
      Uzmanlık: r.doctor.uzmanlik || '-',
      'Sorumlu Hasta Sayısı': r.atanmisHastaSayisi,
      'İşlem Yapılan Hasta': r.benzersizHastaSayisi,
      'Muayene Sayısı': r.muayeneSayisi,
      'Toplam İşlem Adedi': r.toplamAdet,
      'Toplam Prim (₺)': r.toplamPrim,
      'Tahmini Liste Tutarı (₺)': r.toplamUcret,
    }));

    const sheets = [{ name: 'Doktor Özeti', rows: summaryRows }];

    const allRecRows = (trackingData?.records || []).map((rec) => {
      const doc = doctorList.find((d) => d.id === rec.doktorId);
      return {
        Tarih: rec.tarih,
        Saat: rec.saat || '-',
        Hekim: doc ? formatDoctorName(doc) : 'Atanmamış',
        Hasta: rec.hasta,
        'Diş No': formatDisNoFdi(rec.disNo) || '-',
        Kategori: rec.kategori || '-',
        İşlem: rec.islem,
        Adet: rec.adet,
        'Toplam Prim (₺)': rec.toplamPrim,
        'Tahmini Liste Tutarı (₺)': rec.toplamUcret,
      };
    });
    if (allRecRows.length > 0) {
      sheets.push({ name: 'Tüm İşlemler', rows: allRecRows });
    }

    try {
      await exportWorkbookToExcel({
        fileName: `Klinik_Doktor_Raporu_${dateRange.start}_${dateRange.end}.xlsx`,
        sheets,
      });
    } catch (err) {
      showToast?.(err?.message || 'Excel oluşturulamadı.', 'error');
    }
  };

  const selectedDetail = useMemo(() => {
    if (selectedDoctorId === null) return null;
    return enrichedRows.find((r) => (r.doctor.id || '') === selectedDoctorId) || null;
  }, [selectedDoctorId, enrichedRows]);

  const assignedPatients = useMemo(() => {
    if (!selectedDetail || !selectedDetail.doctor.id) return [];
    return (trackingData?.patients || [])
      .filter((p) => p.doktorId === selectedDetail.doctor.id)
      .sort((a, b) => a.hastaAdi.localeCompare(b.hastaAdi, 'tr-TR'));
  }, [selectedDetail, trackingData]);

  // Başlık ve satırlar ayrı ızgaralar: düğme sütunu sabit genişlikte olmazsa sütunlar kayar
  const izgara = role.isAdmin
    ? 'xl:grid-cols-[minmax(0,2.2fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1.15fr)_minmax(0,1.15fr)_23rem]'
    : 'xl:grid-cols-[minmax(0,2.2fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1.15fr)_minmax(0,1.15fr)_7rem]';
  const uzmanVar = enrichedRows.some((r) => isUzmanHekim(r.doctor));

  // Detay görünümü
  if (selectedDetail) {
    const doc = selectedDetail.doctor;
    const maxCatCount = Math.max(1, ...selectedDetail.byCategoryList.map((c) => c.adet));

    return (
      <section className="space-y-3">
        <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setSelectedDoctorId(null)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-700 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                Tüm Hekimler
              </button>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {doc.id ? (
                    <DoctorBadge doktorId={doc.id} doctors={doctorList} size="md" />
                  ) : (
                    <span className="text-lg sm:text-xl font-bold text-slate-900">{doc.adSoyad}</span>
                  )}
                  {doc.uzmanlik && (
                    <span className="text-sm text-slate-500">{doc.uzmanlik}</span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5 tabular-nums">
                  Dönem: {dateRange.start} — {dateRange.end}
                </p>
              </div>
            </div>

            {doc.id && (
              <button
                type="button"
                onClick={() => {
                  setEditingDoctor(doc);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-teal-50 text-sm font-semibold text-slate-700 transition"
              >
                <Pencil className="w-4 h-4" />
                Hekimi Düzenle
              </button>
            )}
          </div>

          {/* Doktor KPI'ları */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
              <div className="text-xs font-semibold text-slate-500">Sorumlu Hasta</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                {selectedDetail.atanmisHastaSayisi}
              </div>
            </div>
            <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2.5">
              <div className="text-xs font-semibold text-sky-700">Muayene</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-sky-900 tabular-nums mt-0.5">
                {selectedDetail.muayeneSayisi}
              </div>
            </div>
            <div className="rounded-xl bg-teal-50 border border-teal-200 px-3.5 py-2.5">
              <div className="text-xs font-semibold text-teal-700">Toplam İşlem</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-teal-900 tabular-nums mt-0.5">
                {selectedDetail.toplamAdet}
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5">
              <div className="text-xs font-semibold text-emerald-700">Hakediş Primi</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-emerald-800 tabular-nums mt-0.5">
                {formatTL(selectedDetail.toplamPrim)}
              </div>
            </div>
            <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3.5 py-2.5 col-span-2 lg:col-span-1">
              <div className="text-xs font-semibold text-indigo-700">Tahmini Liste Tutarı</div>
              <div className="text-2xl sm:text-3xl font-extrabold text-indigo-900 tabular-nums mt-0.5">
                {formatTL(selectedDetail.toplamUcret)}
              </div>
            </div>
          </div>
        </div>

        {/* Kategori & İşlem Dağılımı */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3.5 shadow-sm space-y-3">
            <h3 className="text-base font-bold text-slate-900">Kategori Dağılımı</h3>
            {selectedDetail.byCategoryList.length === 0 ? (
              <p className="text-sm text-slate-400">Bu dönemde işlem bulunmuyor.</p>
            ) : (
              <div className="space-y-2.5">
                {selectedDetail.byCategoryList.map((cat) => (
                  <div key={cat.kategori} className="space-y-1">
                    <div className="flex items-center justify-between text-xs sm:text-sm">
                      <span className="font-semibold text-slate-800">{cat.kategori}</span>
                      <span className="text-slate-600 tabular-nums">
                        {cat.adet} adet • <strong>{formatTL(cat.toplamPrim)}</strong>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-teal-600 rounded-full"
                        style={{ width: `${Math.round((cat.adet / maxCatCount) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3.5 shadow-sm space-y-2.5">
            <h3 className="text-base font-bold text-slate-900">
              Sorumlu Olduğu Hastalar ({assignedPatients.length})
            </h3>
            {assignedPatients.length === 0 ? (
              <p className="text-sm text-slate-400">Bu hekime atanmış hasta bulunmuyor.</p>
            ) : (
              <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                {assignedPatients.map((p) => (
                  <button
                    key={p.id || p.hastaAdi}
                    type="button"
                    onClick={() => onOpenPatient?.(p.hastaAdi)}
                    className="w-full text-left py-2 px-2.5 hover:bg-teal-50/70 rounded-lg flex items-center justify-between text-xs sm:text-sm transition"
                  >
                    <span className="text-sm sm:text-[0.9375rem] font-bold text-slate-800">
                      {p.hastaAdi}
                    </span>
                    <span className="text-xs sm:text-sm text-slate-500 tabular-nums">
                      {p.telefon || p.protokolNo || 'Kartı aç →'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* İşlem Bazlı Özet */}
        {selectedDetail.byProcedureList.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Yapılan İşlemler Özeti</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-xs font-bold uppercase tracking-wide text-slate-500">
                    <th className="py-1.5 px-4 sm:px-5">İşlem</th>
                    <th className="py-1.5 px-3">Kategori</th>
                    <th className="py-1.5 px-3 text-right">Adet</th>
                    <th className="py-1.5 px-3 text-right">Toplam Prim</th>
                    <th className="py-1.5 px-4 sm:px-5 text-right">Tahmini Liste Tutarı</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedDetail.byProcedureList.map((pr) => (
                    <tr key={pr.islem} className="hover:bg-slate-50/70 transition">
                      <td className="py-2 px-4 sm:px-5 text-sm sm:text-[0.9375rem] font-bold text-slate-900">
                        {pr.islem}
                      </td>
                      <td className="py-2 px-3 text-xs sm:text-sm text-slate-600">{pr.kategori}</td>
                      <td className="py-2 px-3 text-right text-sm font-semibold text-slate-800 tabular-nums">
                        {pr.adet}
                      </td>
                      <td className="py-2 px-3 text-right text-sm font-bold text-emerald-700 tabular-nums">
                        {formatTL(pr.toplamPrim)}
                      </td>
                      <td className="py-2 px-4 sm:px-5 text-right text-sm font-semibold text-sky-700 tabular-nums">
                        {formatTL(pr.toplamUcret)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* İşlem Listesi */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100">
            <h3 className="text-base font-bold text-slate-900">
              Dönem İşlem Kayıtları ({selectedDetail.records.length})
            </h3>
          </div>
          {selectedDetail.records.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-400">Kayıt bulunmuyor.</div>
          ) : (
            <>
              <div className="hidden lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1.65fr)_minmax(0,2.2fr)_minmax(0,0.9fr)_minmax(0,1.05fr)_auto] gap-4 px-5 py-1.5 bg-slate-50 border-b border-slate-100 text-xs font-bold uppercase tracking-wide text-slate-500">
                <span>Tarih / Saat</span>
                <span>Hasta / Hekim</span>
                <span>İşlem &amp; Detay</span>
                <span>Adet × Birim</span>
                <span className="text-right">Prim / Ücret</span>
                <span className="text-right">İşlem</span>
              </div>
              <div className="divide-y divide-slate-100">
                {selectedDetail.records.map((rec) => {
                  const showTeslim =
                    rec.teslimDurumu === 'Teslim Edildi' || rec.teslimDurumu === 'Kanal Tamamlandı';
                  const meta = parseNoteMetadata(rec.not);
                  const isRevised = Boolean(meta.revisedTo);
                  const dateDisplay = formatDateTR(rec.tarih, rec.not);
                  const isUnknownDate = dateDisplay === 'Tarih Belirsiz';

                  return (
                    <div
                      key={rec.id}
                      className={`px-4 sm:px-5 py-2 lg:py-2.5 hover:bg-slate-50/70 transition flex items-start justify-between gap-3 lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1.65fr)_minmax(0,2.2fr)_minmax(0,0.9fr)_minmax(0,1.05fr)_auto] lg:items-center lg:gap-4 ${
                        isRevised ? 'opacity-65 bg-slate-50/60' : ''
                      }`}
                    >
                      <div className="hidden lg:flex flex-wrap items-center gap-1.5 min-w-0 tabular-nums">
                        <span
                          className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                            isUnknownDate
                              ? 'text-amber-800 bg-amber-100/80'
                              : 'text-teal-700 bg-teal-50'
                          }`}
                        >
                          {dateDisplay}
                        </span>
                        {rec.saat && !isUnknownDate && (
                          <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                            {rec.saat}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span
                            className={`lg:hidden text-xs font-semibold px-2 py-0.5 rounded-md ${
                              isUnknownDate
                                ? 'text-amber-800 bg-amber-100/80'
                                : 'text-teal-700 bg-teal-50'
                            }`}
                          >
                            {dateDisplay}
                          </span>
                          {rec.saat && !isUnknownDate && (
                            <span className="lg:hidden text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                              {rec.saat}
                            </span>
                          )}
                          {onOpenPatient ? (
                            <button
                              type="button"
                              onClick={() => onOpenPatient(rec.hasta)}
                              className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-teal-700 truncate transition text-left"
                            >
                              {rec.hasta}
                            </button>
                          ) : (
                            <span className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 truncate">
                              {rec.hasta}
                            </span>
                          )}
                          <DoctorBadge doktorId={rec.doktorId} doctors={doctorList} size="md" />
                        </div>

                        <div className="lg:hidden mt-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-slate-600">
                            <span
                              className={`font-semibold text-slate-800 ${
                                isRevised ? 'line-through text-slate-500' : ''
                              }`}
                            >
                              {rec.islem}
                            </span>
                            <span>•</span>
                            <span className="tabular-nums">
                              {rec.adet} × {formatTL(rec.birimPrim)}
                            </span>
                            {rec.disNo && (
                              <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700">
                                Diş: <DisSemasi disNo={rec.disNo} size="xs" />
                              </span>
                            )}
                            {meta.implantBrand && (
                              <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
                                {meta.implantBrand}
                              </span>
                            )}
                            {meta.isAnamnez && (
                              <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                                Anamnez
                              </span>
                            )}
                            {isRevised && (
                              <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-200 text-slate-700">
                                Revize (0 ₺) → {meta.revisedTo}
                              </span>
                            )}
                            {showTeslim && (
                              <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-100 text-emerald-800">
                                {rec.teslimDurumu}
                              </span>
                            )}
                            {rec.simantasyonDurumu && (
                              <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-sky-100 text-sky-800">
                                {rec.simantasyonDurumu}
                              </span>
                            )}
                          </div>
                          {meta.cleanNote && (
                            <p className="text-xs sm:text-sm text-slate-500">{meta.cleanNote}</p>
                          )}
                        </div>
                      </div>

                      <div className="hidden lg:flex flex-wrap items-center gap-1.5 min-w-0">
                        <span
                          className={`text-xs sm:text-sm font-semibold text-slate-800 ${
                            isRevised ? 'line-through text-slate-500' : ''
                          }`}
                        >
                          {rec.islem}
                        </span>
                        {rec.disNo && (
                          <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700">
                            Diş: <DisSemasi disNo={rec.disNo} size="xs" />
                          </span>
                        )}
                        {meta.implantBrand && (
                          <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
                            {meta.implantBrand}
                          </span>
                        )}
                        {meta.isAnamnez && (
                          <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                            Anamnez
                          </span>
                        )}
                        {isRevised && (
                          <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-200 text-slate-700">
                            Revize (0 ₺) → {meta.revisedTo}
                          </span>
                        )}
                        {showTeslim && (
                          <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-100 text-emerald-800">
                            {rec.teslimDurumu}
                          </span>
                        )}
                        {rec.simantasyonDurumu && (
                          <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-sky-100 text-sky-800">
                            {rec.simantasyonDurumu}
                          </span>
                        )}
                        {meta.cleanNote && (
                          <span
                            className="text-xs text-slate-500 truncate max-w-full"
                            title={meta.cleanNote}
                          >
                            — {meta.cleanNote}
                          </span>
                        )}
                      </div>

                      <div className="hidden lg:block min-w-0 text-xs sm:text-sm text-slate-600 tabular-nums truncate">
                        {rec.adet} × {formatTL(rec.birimPrim)}
                      </div>

                      <div className="text-right shrink-0 tabular-nums">
                        <div
                          className={`text-sm sm:text-[0.9375rem] font-bold ${
                            isRevised
                              ? 'text-slate-400 line-through'
                              : rec.toplamPrim > 0
                              ? 'text-emerald-700'
                              : 'text-slate-400'
                          }`}
                        >
                          {formatTL(rec.toplamPrim)}
                        </div>
                        {(Number(rec.toplamUcret) || 0) > 0 && (
                          <div
                            className={`text-xs font-semibold ${
                              isRevised ? 'line-through text-slate-400' : 'text-sky-700'
                            }`}
                          >
                            Tahmini: {formatTL(rec.toplamUcret)}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-1 shrink-0">
                        {onEditRecord && (
                          <button
                            type="button"
                            onClick={() => onEditRecord(rec)}
                            title="Kaydı Düzenle"
                            className="p-1.5 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {onDeleteRecord && (
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(rec)}
                            title="Kaydı Sil"
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <DoctorFormModal
          open={modalOpen}
          editingDoctor={editingDoctor}
          onClose={() => setModalOpen(false)}
          onSave={handleSaveDoctor}
        />
      </section>
    );
  }

  return (
    <section className="space-y-3">
      {/* Üst Başlık, Dönem Seçici ve KPI */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="min-w-0 xl:shrink-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
              <Stethoscope className="w-5 h-5 text-teal-600 shrink-0" />
              Doktor Takip &amp; Performans Paneli
            </h2>
            <p className="text-sm text-slate-500">
              Hekimlerin muayeneleri, yaptıkları işlemler, sabit prim hakedişleri ve hasta dağılımları.
            </p>
          </div>

          {/* Dönem Seçici */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 p-1">
              {[
                { id: 'month', label: 'Aylık' },
                { id: 'year', label: 'Yıllık' },
                { id: 'custom', label: 'Özel Aralık' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPeriodMode(m.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition ${
                    periodMode === m.id ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {periodMode !== 'custom' ? (
              <div className="flex items-center gap-2">
                {periodMode === 'month' && (
                  <select
                    value={filterMonth}
                    onChange={(e) => setFilterMonth(Number(e.target.value))}
                    className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 outline-none"
                  >
                    {MONTHS_TR.map((m, i) => (
                      <option key={m} value={i + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  value={filterYear}
                  onChange={(e) => setFilterYear(Number(e.target.value))}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 outline-none"
                >
                  {yearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none"
                />
                <span className="text-sm text-slate-400">–</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-700 transition"
            >
              <Download className="w-4 h-4" />
              Excel Rapor
            </button>
            <button
              type="button" hidden={!role.isAdmin}
              onClick={() => {
                setEditingDoctor(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow-xs transition"
            >
              <Plus className="w-4 h-4" />
              Yeni Doktor Ekle
            </button>
          </div>
        </div>

        {/* Klinik Özet KPI */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
            <div className="text-xs font-semibold text-slate-500 flex items-center gap-1">
              <UserCheck className="w-4 h-4 text-teal-600" />
              Aktif Hekim
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums mt-0.5">
              {kpiTotals.activeDocs}
            </div>
          </div>
          <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2.5">
            <div className="text-xs font-semibold text-sky-700">Toplam Muayene</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-sky-900 tabular-nums mt-0.5">
              {kpiTotals.muayene}
            </div>
          </div>
          <div className="rounded-xl bg-teal-50 border border-teal-200 px-3.5 py-2.5">
            <div className="text-xs font-semibold text-teal-700 flex items-center gap-1">
              <Activity className="w-4 h-4" />
              Toplam İşlem
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-teal-900 tabular-nums mt-0.5">
              {kpiTotals.adet}
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5">
            <div className="text-xs font-semibold text-emerald-700">Toplam Prim</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-800 tabular-nums mt-0.5">
              {formatTL(kpiTotals.prim)}
            </div>
          </div>
          <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3.5 py-2.5 col-span-2 lg:col-span-1">
            <div className="text-xs font-semibold text-indigo-700">
              {role.isDoctor ? 'Tahmini Liste Tutarı' : 'Tahmini Liste Tutarı / Tahsilat'}
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-indigo-900 tabular-nums mt-0.5">
              {formatTL(kpiTotals.ucret)}
            </div>
            {!role.isDoctor && (
              <div className="text-xs font-semibold text-indigo-700 tabular-nums mt-0.5">
                Klinik tahsilatı: {formatTL(kpiTotals.tahsilat)}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Doktor Listesi (Kompakt Yüksek Okunabilirlikli Satırlar) */}
      {enrichedRows.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3 shadow-sm">
          <Stethoscope className="w-10 h-10 text-teal-600 mx-auto opacity-70" />
          <div className="text-base font-bold text-slate-800">Henüz doktor eklenmedi</div>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Kliniğinizde çalışan diş hekimlerini ekleyerek hastalara hekim atayabilir, doktor
            sütunlu randevu takvimini kullanabilir ve hekim bazlı prim/muayene raporları
            alabilirsiniz.
          </p>
          <button
            type="button" hidden={!role.isAdmin}
            onClick={() => {
              setEditingDoctor(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition"
          >
            <Plus className="w-4 h-4" />
            İlk Doktoru Ekle
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-800">
              Hekim Performans Listesi ({enrichedRows.length})
            </h3>
          </div>

          <div className={`hidden xl:grid ${izgara} gap-4 px-5 py-1.5 bg-slate-50 border-b border-slate-100 text-xs font-bold uppercase tracking-wide text-slate-500`}>
            <span>Hekim / Uzmanlık</span>
            <span className="text-right">Hasta</span>
            <span className="text-right">Muayene</span>
            <span className="text-right">İşlem</span>
            <span className="text-right">Hakediş Primi</span>
            <span className="text-right">Tahmini Liste Tutarı</span>
            <span className="text-right">İşlemler</span>
          </div>

          <div className="divide-y divide-slate-100">
            {enrichedRows.map((row, idx) => {
              const doc = row.doctor;
              const uzman = isUzmanHekim(doc);
              const grupBasi = uzmanVar && (idx === 0 || isUzmanHekim(enrichedRows[idx - 1].doctor) !== uzman);
              const st = getDoctorColorStyles(doc.renk);
              return (
                <Fragment key={doc.id || 'unassigned'}>
                {grupBasi && (
                  <div
                    className={`px-4 sm:px-5 py-2 bg-slate-100 text-sm font-bold text-slate-700 ${
                      idx > 0 ? 'border-t-4 border-slate-200' : ''
                    }`}
                  >
                    {uzman ? 'Uzman Hekimler' : 'Diş Hekimleri'}
                  </div>
                )}
                <div
                  onClick={() => setSelectedDoctorId(doc.id || '')}
                  className={`px-4 sm:px-5 py-2 xl:py-2.5 hover:bg-teal-50/40 transition flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 xl:grid ${izgara} xl:items-center xl:gap-4 cursor-pointer ${
                    doc.id && doc.aktif === false ? 'opacity-65 bg-slate-50/40' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${st.dot}`} />
                      <span className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 truncate">
                        {doc.id ? formatDoctorName(doc) : doc.adSoyad}
                      </span>
                      {doc.uzmanlik && (
                        <span
                          className={`px-2 py-0.5 rounded-md border text-xs font-semibold truncate ${st.bg} ${st.text} ${st.border}`}
                        >
                          {doc.uzmanlik}
                        </span>
                      )}
                      {doc.id && doc.aktif === false && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 text-xs font-bold">
                          Pasif
                        </span>
                      )}
                      {primsizDonemde(doc.primsizDonem, toIsoDateLocal(new Date())) && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-xs font-bold whitespace-nowrap">
                          Primsiz dönem
                        </span>
                      )}
                    </div>

                    {/* Dar ekran (<xl): metrik özeti 2. satırda */}
                    <div className="xl:hidden mt-1 text-xs sm:text-sm text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5 tabular-nums">
                      <span>
                        Hasta: <strong className="text-slate-800">{row.atanmisHastaSayisi}</strong>
                      </span>
                      <span>
                        Muayene: <strong className="text-sky-900">{row.muayeneSayisi}</strong>
                      </span>
                      <span>
                        İşlem: <strong className="text-teal-900">{row.toplamAdet}</strong>
                      </span>
                      <span>
                        Prim:{' '}
                        <strong className="text-emerald-700">{formatTL(row.toplamPrim)}</strong>
                      </span>
                      <span>
                        Tahmini:{' '}
                        <strong className="text-indigo-900">{formatTL(row.toplamUcret)}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="hidden xl:block text-right text-sm font-bold text-slate-800 tabular-nums">
                    {row.atanmisHastaSayisi}
                  </div>
                  <div className="hidden xl:block text-right text-sm font-bold text-sky-900 tabular-nums">
                    {row.muayeneSayisi}
                  </div>
                  <div className="hidden xl:block text-right text-sm font-bold text-teal-900 tabular-nums">
                    {row.toplamAdet}
                  </div>
                  <div className="hidden xl:block text-right text-sm sm:text-[0.9375rem] font-extrabold text-emerald-700 tabular-nums">
                    {formatTL(row.toplamPrim)}
                  </div>
                  <div className="hidden xl:block text-right text-sm font-bold text-indigo-900 tabular-nums">
                    {formatTL(row.toplamUcret)}
                  </div>

                  <div
                    className="flex flex-wrap xl:flex-nowrap items-center justify-end gap-1.5 shrink-0 whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedDoctorId(doc.id || '')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs sm:text-sm font-semibold transition"
                    >
                      Detay
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    {doc.id && role.isAdmin && (() => {
                      const acc = accounts.find((a) => a.doktorId === doc.id);
                      return (
                        <button
                          type="button"
                          onClick={() => setAccountDoctor(doc)}
                          title={acc ? `Giriş hesabı: ${acc.email}` : 'Giriş hesabı oluştur'}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                            acc
                              ? acc.aktif
                                ? 'border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                                : 'border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <ShieldCheck className="w-4 h-4" />
                          {acc ? (acc.aktif ? 'Hesap' : 'Kapalı') : 'Hesap Aç'}
                        </button>
                      );
                    })()}
                    {doc.id && (
                      <>
                        <button
                          type="button" hidden={!role.isAdmin}
                          onClick={() => handleToggleActive(doc)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-600 transition"
                        >
                          {doc.aktif !== false ? 'Pasife Al' : 'Aktif Et'}
                        </button>
                        <button
                          type="button" hidden={!role.isAdmin}
                          onClick={() => {
                            setEditingDoctor(doc);
                            setModalOpen(true);
                          }}
                          title="Düzenle"
                          className="p-1.5 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button" hidden={!role.isAdmin}
                          onClick={() => handleDeleteDoctor(doc)}
                          title="Sil"
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                </Fragment>
              );
            })}
          </div>
        </div>
      )}

      <DoctorFormModal
        open={modalOpen}
        editingDoctor={editingDoctor}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveDoctor}
      />

      {accountDoctor && (
        <DoctorAccountModal
          doctor={accountDoctor}
          account={accounts.find((a) => a.doktorId === accountDoctor.id) || null}
          onClose={() => setAccountDoctor(null)}
          onChanged={loadAccounts}
          showLoading={showLoading}
          hideLoading={hideLoading}
          showToast={showToast}
        />
      )}
    </section>
  );
}
