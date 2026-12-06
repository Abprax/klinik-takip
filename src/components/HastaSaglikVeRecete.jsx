import { useCallback, useEffect, useState } from 'react';
import { Copy, HeartPulse, Pencil, Plus, ScrollText } from 'lucide-react';
import { addRecete, getHastaReceteleri, getReceteData } from '../lib/api';
import { formatReceteItemLines, formatReceteText } from '../lib/receteData';
import { formatDateTR, formatDoctorName } from '../lib/utils';
import { DoctorBadge } from './DoctorSelect';
import ReceteFormModal, { copyText } from './ReceteFormModal';
import { SaglikEtiketleri, SaglikModal, useHastaSaglik } from './SaglikUyari';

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

  const [receteler, setReceteler] = useState([]);
  const [showAll, setShowAll] = useState(false);
  const [form, setForm] = useState({ open: false, initial: null });
  const [receteData, setReceteData] = useState({ ilaclar: [], presetler: [] });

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
      const res = await getReceteData();
      setReceteData({ ilaclar: res.ilaclar, presetler: res.presetler });
      setForm({ open: true, initial: { hasta, doktorId: defaultDoktorId, ...initial } });
    } catch (err) {
      showToast?.(err?.message || 'İlaç listesi yüklenemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  const handleSubmit = async (payload) => {
    showLoading?.('Reçete kaydediliyor...');
    try {
      await addRecete(payload);
      setForm({ open: false, initial: null });
      await loadReceteler();
      showToast?.('Reçete kaydedildi.', 'success');
    } catch (err) {
      showToast?.(err?.message || 'Reçete kaydedilemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  const handleCopy = async (r) => {
    const doc = doctors.find((d) => d.id === r.doktorId);
    const ok = await copyText(
      formatReceteText({
        hasta: r.hasta,
        doktorAdi: doc ? formatDoctorName(doc) : '',
        tarihLabel: formatDateTR(r.tarih),
        neden: r.neden,
        items: r.ilaclar,
        not: r.not,
      })
    );
    showToast?.(ok ? 'Reçete panoya kopyalandı.' : 'Kopyalanamadı.', ok ? 'success' : 'error');
  };

  const hasSaglik = saglik.etiketler.length > 0 || saglik.not;
  const visible = showAll ? receteler : receteler.slice(0, GORUNEN_RECETE);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div
        className={`bg-white border rounded-2xl p-4 shadow-sm space-y-2 ${
          hasSaglik ? 'border-rose-200' : 'border-slate-200'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-1.5">
            <HeartPulse className={`w-4 h-4 ${hasSaglik ? 'text-rose-600' : 'text-slate-400'}`} />
            Sağlık Bilgileri
          </h3>
          <button
            type="button"
            onClick={() => setSaglikOpen(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
          >
            <Pencil className="w-3.5 h-3.5" />
            Düzenle
          </button>
        </div>
        {hasSaglik ? (
          <>
            <SaglikEtiketleri etiketler={saglik.etiketler} />
            {saglik.not && <p className="text-xs text-slate-700 whitespace-pre-wrap">{saglik.not}</p>}
          </>
        ) : (
          <p className="text-xs text-slate-500">
            Alerji, sistemik hastalık veya kullandığı ilaç kaydı yok. Eklerseniz reçete ve işlem
            eklerken uyarı gösterilir.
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
                  <div className="flex items-center gap-1 shrink-0">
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
                      onClick={() => openForm({ neden: r.neden, ilaclar: r.ilaclar })}
                      className="px-2 py-0.5 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Tekrar yaz
                    </button>
                  </div>
                </div>
                <pre className="text-[11px] text-slate-800 whitespace-pre-wrap font-mono leading-relaxed">
                  {r.ilaclar.flatMap((i, idx) => formatReceteItemLines(i, idx)).join('\n')}
                </pre>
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
    </div>
  );
}
