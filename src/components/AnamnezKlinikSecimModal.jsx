import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { splitAnamnezToClinic } from '../lib/api';
import { FDI_PRIMARY_LOWER, FDI_PRIMARY_UPPER } from '../lib/constants';
import { tekTekDisler } from '../lib/protezVakalari';
import { formatDateTR, formatDoctorName, sortTeethFdi, toIsoDateLocal } from '../lib/utils';
import DoctorSelect from './DoctorSelect';
import Odontogram from './Odontogram';

const IKINCIL_BTN =
  'px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40';

/**
 * Anamnez kaydındaki dişlerden klinikte yapılanları tarih grupları halinde seçtirir.
 * Şema hastanın dentagramıyla aynı çizilir (köprü gövdesi, eksik diş, protez); yalnız bu kaydın dişleri seçilir.
 */
export default function AnamnezKlinikSecimModal({
  open,
  record,
  odontogramMap = {},
  hareketliCizim = null,
  hastaAdi,
  defaultDoktorId = '',
  doctors = [],
  onClose,
  onSaved,
  showLoading,
  hideLoading,
  showToast,
}) {
  const disler = useMemo(() => sortTeethFdi(tekTekDisler(record?.islem, record?.disNo)), [record]);
  const [gruplar, setGruplar] = useState([]);
  const [secili, setSecili] = useState(() => (disler.length === 1 ? disler : []));
  const [tarih, setTarih] = useState('');
  const [tarihBelirsiz, setTarihBelirsiz] = useState(false);
  const [doktorId, setDoktorId] = useState(defaultDoktorId);
  const [sutDisi, setSutDisi] = useState(() =>
    disler.some((n) => FDI_PRIMARY_UPPER.includes(n) || FDI_PRIMARY_LOWER.includes(n))
  );
  if (!open || !record) return null;

  const dissiz = disler.length === 0;
  const atanan = gruplar.flatMap((g) => g.teeth);
  const kalan = disler.filter((t) => !atanan.includes(t));
  const bugun = toIsoDateLocal(new Date());

  const tarihHatasi = () => {
    if (tarihBelirsiz) return '';
    if (!tarih) return 'Lütfen tarih seçiniz.';
    if (tarih > bugun) return 'Tarih bugünden ileri olamaz.';
    return '';
  };
  const aktifGrup = () => ({ teeth: sortTeethFdi(secili), tarih: tarihBelirsiz ? 'Belirsiz' : tarih, doktorId });

  const toggle = (num) => setSecili((s) => (s.includes(num) ? s.filter((t) => t !== num) : [...s, num]));

  const grupEkle = () => {
    const hata = secili.length === 0 ? 'Önce şemadan diş seçiniz.' : tarihHatasi();
    if (hata) {
      showToast?.(hata, 'error');
      return;
    }
    setGruplar((g) => [...g, aktifGrup()]);
    setSecili([]);
    setTarih('');
    setTarihBelirsiz(false);
  };

  const kaydet = async () => {
    // "Bu Grubu Ekle"ye basılmadan bekleyen seçim son grup sayılır
    const bekleyen = dissiz || secili.length > 0;
    const hata = bekleyen ? tarihHatasi() : gruplar.length === 0 ? 'Önce şemadan diş seçiniz.' : '';
    if (hata) {
      showToast?.(hata, 'error');
      return;
    }
    showLoading?.('Klinik kaydı oluşturuluyor...');
    try {
      const res = await splitAnamnezToClinic({
        recordId: record.id,
        hasta: hastaAdi,
        groups: bekleyen ? [...gruplar, aktifGrup()] : gruplar,
      });
      showToast?.(res.message, 'success');
      onClose?.();
      await onSaved?.();
    } catch (err) {
      showToast?.(err.message || 'Kaydedilemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  const hekimAdi = (id) => {
    const doc = doctors.find((d) => d.id === id);
    return doc ? formatDoctorName(doc) : 'Hekim belirtilmedi';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[95vh] flex flex-col">
        <div className="shrink-0 flex items-start justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-100">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold text-slate-900">
              {record.islem} · {dissiz ? record.disNo || 'diş belirtilmemiş' : `${disler.length} diş`}
            </h3>
            <p className="text-sm text-slate-500">
              {dissiz
                ? 'Klinikte yapıldıysa tarihini girin.'
                : 'Klinikte yapılan dişleri dentagramdan seçip ortak tarihlerini girin. Farklı tarihlerde yapıldıysa her grup için ayrı tarih ekleyebilirsiniz.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Kapat"
            className="shrink-0 p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-rose-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-4 sm:px-5 py-3 space-y-3">
          {!dissiz && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" className={IKINCIL_BTN} disabled={!kalan.length} onClick={() => setSecili(kalan)}>
                  Kalan tümünü seç
                </button>
                <button type="button" className={IKINCIL_BTN} disabled={!secili.length} onClick={() => setSecili([])}>
                  Seçimi temizle
                </button>
                <button type="button" className={`${IKINCIL_BTN} ml-auto`} onClick={() => setSutDisi((v) => !v)}>
                  {sutDisi ? '− Süt Dişlerini Gizle' : '+ Süt Dişlerini Göster'}
                </button>
              </div>
              <Odontogram
                bare
                odontogramMap={odontogramMap}
                protezBantlari={hareketliCizim?.bantlar || null}
                destekIsaretleri={hareketliCizim?.destek || {}}
                selectedTeeth={secili}
                allowedTeeth={disler}
                assignedTeeth={atanan}
                showPrimaryTeeth={sutDisi}
                onToggleTooth={toggle}
              />
            </>
          )}

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
            {!dissiz && (
              <div className="text-sm font-semibold text-slate-700">
                Seçili: {secili.length ? `${sortTeethFdi(secili).join(', ')} (${secili.length})` : '—'}
              </div>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <label htmlFor="klinikSecTarih" className="block text-xs font-semibold text-slate-600 mb-1">
                  Tarih
                </label>
                <input
                  id="klinikSecTarih"
                  type="date"
                  value={tarihBelirsiz ? '' : tarih}
                  disabled={tarihBelirsiz}
                  max={bugun}
                  onChange={(e) => setTarih(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 outline-none disabled:opacity-50"
                />
              </div>
              <label className="inline-flex items-center gap-2 py-2 text-sm font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={tarihBelirsiz}
                  onChange={(e) => setTarihBelirsiz(e.target.checked)}
                  className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 border-slate-300"
                />
                Tarih belirsiz
              </label>
              <div className="flex-1 min-w-[180px]">
                <DoctorSelect
                  id="klinikSecHekim"
                  label="Hekim (opsiyonel)"
                  value={doktorId}
                  onChange={setDoktorId}
                  doctors={doctors}
                  emptyLabel="Hekim belirtilmedi"
                  onlyActive={false}
                />
              </div>
              {!dissiz && (
                <button
                  type="button"
                  onClick={grupEkle}
                  disabled={!secili.length}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold disabled:opacity-40"
                >
                  Bu Grubu Ekle
                </button>
              )}
            </div>
          </div>

          {gruplar.length > 0 && (
            <ul className="space-y-1.5">
              {gruplar.map((g, i) => (
                <li
                  key={g.teeth.join('-')}
                  className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-slate-800"
                >
                  <span>
                    <strong>{g.tarih === 'Belirsiz' ? 'Tarih Belirsiz' : formatDateTR(g.tarih)}</strong> · {g.teeth.join(', ')} ({g.teeth.length}) ·{' '}
                    {hekimAdi(g.doktorId)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setGruplar((list) => list.filter((_, j) => j !== i))}
                    title="Grubu sil"
                    className="shrink-0 p-1 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-t border-slate-100">
          <span className="text-sm text-slate-500">
            {!dissiz &&
              (kalan.filter((t) => !secili.includes(t)).length
                ? `Anamnezde kalacak: ${kalan.filter((t) => !secili.includes(t)).join(', ')}`
                : 'Anamnezde diş kalmayacak.')}
          </span>
          <div className="flex gap-2 ml-auto">
            <button type="button" onClick={onClose} className={IKINCIL_BTN}>
              İptal
            </button>
            <button
              type="button"
              onClick={kaydet}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
            >
              Kaydet
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
