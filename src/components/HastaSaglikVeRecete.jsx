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
import { KronikIlacEtiketleri, SaglikEtiketleri, SaglikModal, useHastaSaglik } from './SaglikUyari';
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
}) {
  const [refreshKey, setRefreshKey] = useState(0);
  const saglik = useHastaSaglik(hasta, { refreshKey });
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

  const hasSaglik =
    saglik.etiketler.length > 0 || saglik.kullandigiIlaclar.length > 0 || saglik.not;
  const visible = showAll ? receteler : receteler.slice(0, GORUNEN_RECETE);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div
        className={`bg-white border rounded-2xl p-4 shadow-sm space-y-2.5 ${
          hasSaglik ? 'border-rose-200' : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
            <HeartPulse className={`w-4 h-4 ${hasSaglik ? 'text-rose-600' : 'text-slate-400'}`} />
            Sağlık Bilgileri &amp; İlaçları
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setKonsOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 transition"
            >
              <Stethoscope className="w-3.5 h-3.5" />
              Konsültasyon
            </button>
            <button
              type="button"
              onClick={() => setSaglikOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <Pencil className="w-3.5 h-3.5" />
              Düzenle
            </button>
          </div>
        </div>
        {hasSaglik ? (
          <div className="space-y-2">
            <SaglikEtiketleri etiketler={saglik.etiketler} />
            {saglik.kullandigiIlaclar.length > 0 && (
              <div className="space-y-1">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-indigo-700">
                  Kullandığı İlaçlar ({saglik.kullandigiIlaclar.length})
                </span>
                <KronikIlacEtiketleri ilaclar={saglik.kullandigiIlaclar} size="sm" />
              </div>
            )}
            {saglik.not && <p className="text-xs text-slate-700 whitespace-pre-wrap">{saglik.not}</p>}
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Alerji, sistemik hastalık veya kullandığı ilaç kaydı yok. Eklerseniz reçete, işlem ve konsültasyon ekranlarında otomatik kullanılır.
          </p>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
            <ScrollText className="w-4 h-4 text-teal-600" />
            Reçeteler
            <span className="px-1.5 rounded-full bg-slate-100 text-slate-600 text-[11px]">
              {receteler.length}
            </span>
          </h3>
          <button
            type="button"
            onClick={() => openForm({})}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Reçete Yaz
          </button>
        </div>
        {receteler.length === 0 ? (
          <p className="text-xs text-slate-500">Bu hastaya yazılmış reçete yok.</p>
        ) : (
          <div className="space-y-2">
            {visible.map((r) => (
              <div key={r.id} className="rounded-xl border border-slate-200 p-2.5 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-500">{formatDateTR(r.tarih)}</span>
                    {r.doktorId && <DoctorBadge doktorId={r.doktorId} doctors={doctors} size="xs" />}
                    {r.neden && <span className="text-xs font-semibold text-sky-800">{r.neden}</span>}
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      title="Yazdır"
                      onClick={() => handlePrint(r)}
                      className="p-1 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Kopyala"
                      onClick={() => handleCopy(r)}
                      className="p-1 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Düzenle"
                      onClick={() => openForm(r)}
                      className="p-1 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-teal-50"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Sil"
                      onClick={() => setDeleteTarget(r)}
                      className="p-1 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openForm({ neden: r.neden, ilaclar: r.ilaclar })}
                      className="ml-1 px-2 py-0.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Tekrar
                    </button>
                  </div>
                </div>
                <pre className="text-[11px] text-slate-800 whitespace-pre-wrap font-mono leading-relaxed">
                  {r.ilaclar.flatMap((i, idx) => formatReceteItemLines(i, idx)).join('\n')}
                </pre>
                {r.not && <p className="text-[11px] text-slate-500">Not: {r.not}</p>}
              </div>
            ))}
            {receteler.length > GORUNEN_RECETE && (
              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="w-full text-xs font-semibold text-teal-700 hover:underline"
              >
                {showAll ? 'Daha az göster' : `Tümünü göster (${receteler.length})`}
              </button>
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
        }}
        showToast={showToast}
      />

      <KonsultasyonModal
        open={konsOpen}
        onClose={() => setKonsOpen(false)}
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
