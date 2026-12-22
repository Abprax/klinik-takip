import { useState } from 'react';
import { deleteOrtoDonem, saveOrtoDonem } from '../lib/api';
import { CENELER, ORTO_DONEM_TURLERI, pekistirmeDonemi } from '../lib/ortoDonem';
import { formatDateTR, toIsoDateLocal } from '../lib/utils';
import { ChipGroup, Field, ORTO_GRUPLARI, ORTO_INPUT, OrtoModal } from './OrtoShared';

/** Bir çenenin tedavi dönemini ekler / düzeltir. donem.key yoksa yeni dönemdir. */
export default function OrtoDonemModal({ item, donem, onClose, onSaved, showToast }) {
  const yeni = !donem.key;
  const grup = donem.grup || (pekistirmeDonemi(donem.tur) ? 'pekistirme' : 'aktif');
  const [f, setF] = useState(() => ({
    id: donem.id || '',
    cene: donem.cene,
    tur: donem.tur || '',
    baslangic: donem.baslangic || '',
    bitis: donem.bitisElle || '',
    tahminiBitis: donem.tahminiBitis || '',
    plakNo: donem.plakNo ?? '',
    plakToplam: donem.plakToplam ?? '',
    not: donem.not || '',
    erkenNeden: donem.erkenNeden || '',
    donusNeden: donem.donusNeden || '',
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (patch) => setF((s) => ({ ...s, ...patch }));
  const bugun = toIsoDateLocal(new Date());
  const kayittanBitis = !donem.bitisElle && donem.bitis ? donem.bitis : '';

  const calistir = async (is) => {
    setError('');
    setSaving(true);
    try {
      const res = await is();
      showToast?.(res.message, 'success');
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err.message || 'Tedavi dönemi kaydedilemedi.');
      setSaving(false);
    }
  };

  return (
    <OrtoModal
      title={`${item.hasta} — ${CENELER.find((c) => c.id === f.cene).label} Çene · ${ORTO_GRUPLARI[grup].label}`}
      onClose={onClose}
      onSubmit={(e) => {
        e.preventDefault();
        if (!f.tur) setError('Tedavi türünü seçin.');
        else if (yeni && !f.baslangic) setError('Başlangıç tarihini girin (yaklaşık olabilir).');
        else calistir(() => saveOrtoDonem(item.hastaId, f));
      }}
      footer={
        <>
          {f.id && (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                if (window.confirm('Elle girilen bu dönem bilgisi silinsin mi? İşlem kayıtları silinmez.')) {
                  calistir(() => deleteOrtoDonem(f.id));
                }
              }}
              className="mr-auto px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 rounded-xl transition disabled:opacity-50"
            >
              Sil
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
          >
            Vazgeç
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-700 rounded-xl transition disabled:opacity-50"
          >
            {saving ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
        </>
      }
    >
      {error && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm font-semibold text-rose-800">
          {error}
        </div>
      )}
      <ChipGroup label={ORTO_GRUPLARI[grup].label} options={ORTO_DONEM_TURLERI.filter((t) => t.grup === grup)} value={f.tur} onChange={(tur) => set({ tur })} />
      {f.tur === 'plak' && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Kaçıncı Plakta">
            <input type="number" min={1} max={200} value={f.plakNo} onChange={(e) => set({ plakNo: e.target.value })} className={ORTO_INPUT} />
          </Field>
          <Field label="Toplam Plak">
            <input type="number" min={1} max={200} value={f.plakToplam} onChange={(e) => set({ plakToplam: e.target.value })} className={ORTO_INPUT} />
          </Field>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
        <Field label="Başlangıç">
          <input type="date" max={bugun} value={f.baslangic} onChange={(e) => set({ baslangic: e.target.value })} className={ORTO_INPUT} />
        </Field>
        <Field label="Tahmini Bitiş">
          <input type="date" min={f.baslangic || undefined} value={f.tahminiBitis} onChange={(e) => set({ tahminiBitis: e.target.value })} className={ORTO_INPUT} />
        </Field>
        <Field
          label="Bitiş"
          hint={kayittanBitis ? `Kayıtlara göre ${formatDateTR(kayittanBitis)}` : 'Sürüyorsa boş bırakın; söküm işlenince kapanır'}
        >
          <input type="date" min={f.baslangic || undefined} max={bugun} value={f.bitis} onChange={(e) => set({ bitis: e.target.value })} className={ORTO_INPUT} />
        </Field>
      </div>
      <Field label="Not">
        <input type="text" value={f.not} onChange={(e) => set({ not: e.target.value })} className={ORTO_INPUT} />
      </Field>
    </OrtoModal>
  );
}
