import { useCallback, useEffect, useState } from 'react';
import { Copy, HeartPulse, Pencil, Plus, Printer, ScrollText, Stethoscope, Trash2 } from 'lucide-react';
import {
  addRecete,
  deleteRecete,
  getHastaReceteleri,
  getReceteData,
  seedReceteDefaults,
  updateRecete,
} from '../lib/api';
import { formatReceteItemLines, formatReceteText } from '../lib/receteData';
import { formatDateTR, formatDoctorName } from '../lib/utils';
import { DoctorBadge } from './DoctorSelect';
import { KonsultasyonModal } from './KonsultasyonPanel';
import ReceteFormModal, { copyText, printReceteDocument } from './ReceteFormModal';
import {
  AlerjikIlacEtiketleri,
  KronikIlacEtiketleri,
  SaglikEtiketleri,
  SaglikModal,
  useHastaSaglik,
} from './SaglikUyari';
import { ConfirmModal } from './SharedUI';

const GORUNEN_RECETE = 3;

export default function HastaSaglikVeRecete({
  hasta,
  defaultDoktorId = '',
  doctors = [],
  patients = [],
  showLoading,
  hideLoading,
  showToast,
  externalRefreshKey = 0,
  onSaglikChanged,
}) {
  const [refreshKey, setRefreshKey] = useState(0);
  const saglik = useHastaSaglik(hasta, { refreshKey: refreshKey + externalRefreshKey });
  const [saglikOpen, setSaglikOpen] = useState(false);
  const [konsOpen, setKonsOpen] = useState(false);

  const [receteler, setReceteler] = useState([]);
  const [showAll, setShowAll] = useState(false);
  const [form, setForm] = useState({ open: false, initial: null });
  const [receteData, setReceteData] = useState({ ilaclar: [], presetler: [] });
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadReceteler = useCallback(async () => {
    try {
      const res = await getHastaReceteleri(hasta);
      setReceteler(res.receteler);
    } catch {
      setReceteler([]);
    }
  }, [hasta]);

  useEffect(() => {
    setShowAll(false);
    loadReceteler();
  }, [loadReceteler]);

  const openForm = async (initial) => {
    showLoading?.('İlaç listesi yükleniyor...');
    try {
      let res = await getReceteData();
      if (res.ilaclar.length === 0 && res.presetler.length === 0) {
        await seedReceteDefaults();
        res = await getReceteData();
      }
      setReceteData({ ilaclar: res.ilaclar, presetler: res.presetler });
      setForm({
        open: true,
        initial: initial?.id ? initial : { hasta, doktorId: defaultDoktorId, ...initial },
      });
    } catch (err) {
      showToast?.(err?.message || 'İlaç listesi yüklenemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  const handleSubmit = async (payload) => {
    const editingId = form.initial?.id;
    showLoading?.(editingId ? 'Reçete güncelleniyor...' : 'Reçete kaydediliyor...');
    try {
      if (editingId) {
        await updateRecete(editingId, payload);
      } else {
        await addRecete(payload);
      }
      setForm({ open: false, initial: null });
      await loadReceteler();
      showToast?.(editingId ? 'Reçete güncellendi.' : 'Reçete kaydedildi.', 'success');
    } catch (err) {
      showToast?.(err?.message || 'Reçete kaydedilemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  const handleDelete = async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!target) return;
    showLoading?.('Reçete siliniyor...');
    try {
      await deleteRecete(target.id);
      await loadReceteler();
      showToast?.('Reçete silindi.', 'success');
    } catch (err) {
      showToast?.(err?.message || 'Reçete silinemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  const buildText = (r) => {
    const doc = doctors.find((d) => d.id === r.doktorId);
    return {
      doktorAdi: doc ? formatDoctorName(doc) : '',
      tarihLabel: formatDateTR(r.tarih),
      text: formatReceteText({
        hasta: r.hasta,
        doktorAdi: doc ? formatDoctorName(doc) : '',
        tarihLabel: formatDateTR(r.tarih),
        neden: r.neden,
        items: r.ilaclar,
        not: r.not,
      }),
    };
  };

  const handleCopy = async (r) => {
    const ok = await copyText(buildText(r).text);
    showToast?.(ok ? 'Reçete panoya kopyalandı.' : 'Kopyalanamadı.', ok ? 'success' : 'error');
  };

  const handlePrint = (r) => {
    const built = buildText(r);
    const ok = printReceteDocument({
      text: built.text,
      hasta: r.hasta,
      doktorAdi: built.doktorAdi,
      tarihLabel: built.tarihLabel,
      neden: r.neden,
    });
    if (!ok) {
      showToast?.('Yazdırma penceresi tarayıcı tarafından engellendi.', 'error');
    }
  };

  const alerjikIlaclar = saglik.alerjikIlaclar || [];
  const hasSaglik =
    saglik.etiketler.length > 0 || saglik.kullandigiIlaclar.length > 0 || alerjikIlaclar.length > 0 || saglik.not;
  const visible = showAll ? receteler : receteler.slice(0, GORUNEN_RECETE);

  return (
    <div className="grid gap-3 lg:grid-cols-2 items-start">
      <div
        className={`bg-white border rounded-2xl shadow-sm overflow-hidden ${
          hasSaglik ? 'border-rose-200' : 'border-slate-200'
        }`}
      >
        <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
            <HeartPulse className={`w-4 h-4 ${hasSaglik ? 'text-rose-600' : 'text-slate-400'}`} />
            Sağlık Bilgileri &amp; İlaçları
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setKonsOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 text-xs sm:text-sm font-semibold text-indigo-800 hover:bg-indigo-100 transition"
            >
              <Stethoscope className="w-4 h-4" />
              İlaçlar ve Konsültasyon
            </button>
            <button
              type="button"
              onClick={() => setSaglikOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <Pencil className="w-4 h-4" />
              {hasSaglik ? 'Düzenle' : 'Hastalık / İlaç Ekle'}
            </button>
          </div>
        </div>
        <div className="px-4 sm:px-5 py-3">
          {hasSaglik ? (
            <div className="space-y-2.5">
              {alerjikIlaclar.length > 0 && (
                <div className="space-y-1">
                  <span className="block text-xs font-bold uppercase tracking-wide text-rose-700">
                    Alerjisi Olan İlaçlar ({alerjikIlaclar.length})
                  </span>
                  <AlerjikIlacEtiketleri ilaclar={alerjikIlaclar} size="sm" />
                </div>
              )}
              <SaglikEtiketleri etiketler={saglik.etiketler} />
              {saglik.kullandigiIlaclar.length > 0 && (
                <div className="space-y-1">
                  <span className="block text-xs font-bold uppercase tracking-wide text-indigo-700">
                    Kullandığı İlaçlar ({saglik.kullandigiIlaclar.length})
                  </span>
                  <KronikIlacEtiketleri ilaclar={saglik.kullandigiIlaclar} size="sm" />
                </div>
              )}
              {saglik.not && <p className="text-xs sm:text-sm text-slate-600 whitespace-pre-wrap">{saglik.not}</p>}
            </div>
          ) : (
            <p className="text-xs sm:text-sm text-slate-600">
              Alerji, ilaç alerjisi, sistemik hastalık veya kullandığı ilaç kaydı yok. Eklerseniz reçete, işlem ve konsültasyon ekranlarında otomatik kullanılır.
            </p>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
            <ScrollText className="w-4 h-4 text-teal-600" />
            Reçeteler
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
              {receteler.length}
            </span>
          </h3>
          <button
            type="button"
            onClick={() => openForm({})}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold transition"
          >
            <Plus className="w-4 h-4" />
            Reçete Yaz
          </button>
        </div>
        {receteler.length === 0 ? (
          <p className="px-4 sm:px-5 py-3 text-xs sm:text-sm text-slate-600">Bu hastaya yazılmış reçete yok.</p>
        ) : (
          <div>
            <div className="divide-y divide-slate-100">
              {visible.map((r) => (
                <div
                  key={r.id}
                  className="px-4 sm:px-5 py-2 lg:py-2.5 hover:bg-slate-50/70 transition space-y-1.5 lg:space-y-0 lg:flex lg:items-center lg:justify-between lg:gap-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 text-xs font-bold tabular-nums">
                        {formatDateTR(r.tarih)}
                      </span>
                      {r.doktorId && <DoctorBadge doktorId={r.doktorId} doctors={doctors} size="xs" />}
                      {r.neden && (
                        <span className="text-sm sm:text-[0.9375rem] font-bold text-slate-900">
                          {r.neden}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {r.ilaclar.map((i, idx) => (
                        <span
                          key={`${i.ad}-${idx}`}
                          title={formatReceteItemLines(i, idx).join('\n')}
                          className="inline-flex flex-wrap items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700"
                        >
                          <strong className="font-semibold text-slate-900">{i.ad}</strong>
                          <span className="text-slate-600">
                            ({i.adet} kutu{i.kullanim ? ` · ${i.kullanim}` : ''}{i.aciklama ? ` · ${i.aciklama}` : ''})
                          </span>
                        </span>
                      ))}
                    </div>
                    {r.not && <p className="text-xs sm:text-sm text-slate-600">Not: {r.not}</p>}
                  </div>
                  <div className="flex items-center justify-end gap-1 shrink-0">
                    <button
                      type="button"
                      title="Yazdır"
                      onClick={() => handlePrint(r)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      title="Kopyala"
                      onClick={() => handleCopy(r)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      title="Düzenle"
                      onClick={() => openForm(r)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50 transition"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      title="Sil"
                      onClick={() => setDeleteTarget(r)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openForm({ neden: r.neden, ilaclar: r.ilaclar })}
                      className="ml-0.5 px-2.5 py-1 rounded-lg border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100 transition"
                    >
                      Tekrar
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {receteler.length > GORUNEN_RECETE && (
              <div className="px-4 sm:px-5 py-2 border-t border-slate-100 bg-slate-50/40">
                <button
                  type="button"
                  onClick={() => setShowAll((v) => !v)}
                  className="w-full text-xs sm:text-sm font-semibold text-teal-700 hover:underline"
                >
                  {showAll ? 'Daha az göster' : `Tümünü göster (${receteler.length})`}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <SaglikModal
        open={saglikOpen}
        hasta={hasta}
        initial={saglik}
        onClose={() => setSaglikOpen(false)}
        onSaved={() => {
          setSaglikOpen(false);
          setRefreshKey((k) => k + 1);
          onSaglikChanged?.();
        }}
        showToast={showToast}
      />

      <KonsultasyonModal
        open={konsOpen}
        onClose={() => {
          setKonsOpen(false);
          setRefreshKey((k) => k + 1);
        }}
        onSaglikSaved={() => {
          setRefreshKey((k) => k + 1);
          onSaglikChanged?.();
        }}
        lockedHasta={hasta}
        defaultDoktorId={defaultDoktorId}
        doctors={doctors}
        patients={patients}
        showLoading={showLoading}
        hideLoading={hideLoading}
        showToast={showToast}
      />

      <ReceteFormModal
        open={form.open}
        mode="recete"
        initial={form.initial}
        doctors={doctors}
        patients={patients}
        ilaclar={receteData.ilaclar}
        presetler={receteData.presetler}
        onClose={() => setForm({ open: false, initial: null })}
        onSubmit={handleSubmit}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Reçeteyi Sil"
        message="Bu reçete kaydını silmek istediğinize emin misiniz?"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
