import { useState } from 'react';
import { bitirOrtoErken, ortoAktifeDon } from '../lib/api';
import { ORTO_CENELER, ORTO_TURLER } from '../lib/orto';
import { acikCene, donemOzeti, pekistirmeDonemi, telDonemi } from '../lib/ortoDonem';
import { formatTL, toIsoDateLocal } from '../lib/utils';
import { ChipGroup, Field, ORTO_INPUT, OrtoModal } from './OrtoShared';

const secenek = (metin) => ({ id: metin, label: metin });
const ERKEN_NEDENLERI = ['Hasta istedi', 'Taşınma', 'Maddi neden', 'Hekim kararı', 'Diğer'].map(secenek);
const DONUS_NEDENLERI = ['Essix plağı düzenli takmadı', 'Lingual retainer koptu', 'Dişlerde geri dönüş', 'Diğer'].map(secenek);
const SONRASI = [
  { id: 'pekistirme', label: 'Pekiştirmeye geçsin' },
  { id: 'bitti', label: 'Pekiştirme yok, takip bitsin' },
];

function DurumModal({ title, buton, kaydet, onClose, onSaved, showToast, children }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await kaydet();
      showToast?.(res.message, 'success');
      onSaved?.();
      onClose();
    } catch (err) {
      if (err.kismi) {
        // Bir kısmı yazıldı: pencere açık kalırsa ikinci deneme aynı dönemleri yeniden yazmaya çalışır
        showToast?.(err.message, 'error');
        onSaved?.();
        onClose();
        return;
      }
      setError(err.message || 'Kaydedilemedi.');
      setSaving(false);
    }
  };
  return (
    <OrtoModal
      title={title}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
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
            {saving ? 'Kaydediliyor...' : buton}
          </button>
        </>
      }
    >
      {error && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm font-semibold text-rose-800">
          {error}
        </div>
      )}
      {children}
    </OrtoModal>
  );
}

/** Tedaviyi planlanandan erken bitirme: neden + sonrası + söküm + ücret tek adımda */
export function ErkenBitirModal({ item, ...rest }) {
  const bugun = toIsoDateLocal(new Date());
  const suren = item.donemler.filter((d) => d.acik && !pekistirmeDonemi(d.tur));
  const telVar = suren.some((d) => telDonemi(d.tur));
  const [f, setF] = useState({
    tarih: bugun,
    neden: '',
    sonraki: 'pekistirme',
    sokumYaz: telVar,
    anlasilan: String(item.anlasilan || ''),
    not: '',
  });
  const set = (patch) => setF((s) => ({ ...s, ...patch }));
  const kalan = (Number(f.anlasilan) || 0) - item.odenen;
  return (
    <DurumModal
      {...rest}
      title={`${item.hasta} — Tedaviyi Erken Bitir`}
      buton="Tedaviyi Bitir"
      kaydet={() => bitirOrtoErken({ item, ...f, anlasilan: f.anlasilan === '' ? null : f.anlasilan })}
    >
      <p className="text-sm text-slate-700">
        Bitecek tedavi: <b>{donemOzeti(suren)}</b>
      </p>
      <ChipGroup label="Neden *" options={ERKEN_NEDENLERI} value={f.neden} onChange={(neden) => set({ neden })} />
      <ChipGroup label="Bundan Sonra" options={SONRASI} value={f.sonraki} onChange={(sonraki) => set({ sonraki })} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
        <Field label="Bitiş Tarihi">
          <input type="date" required max={bugun} value={f.tarih} onChange={(e) => set({ tarih: e.target.value })} className={ORTO_INPUT} />
        </Field>
        <Field
          label="Anlaşılan Ücret (₺)"
          hint={`Ödenen ${formatTL(item.odenen)} · ${kalan < 0 ? `iade edilecek ${formatTL(-kalan)}` : `kalan ${formatTL(kalan)}`}. İndirim yapılacaksa düşürün.`}
        >
          <input type="number" min={0} step="any" value={f.anlasilan} onChange={(e) => set({ anlasilan: e.target.value })} className={ORTO_INPUT} />
        </Field>
      </div>
      {telVar && (
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
          <input type="checkbox" checked={f.sokumYaz} onChange={(e) => set({ sokumYaz: e.target.checked })} className="w-4 h-4 accent-violet-600" />
          Teller bu tarihte söküldü, söküm seansını da kaydet
        </label>
      )}
      <Field label="Not">
        <input type="text" value={f.not} onChange={(e) => set({ not: e.target.value })} placeholder="Örn: Onam formu imzalandı" className={ORTO_INPUT} />
      </Field>
    </DurumModal>
  );
}

/** Pekiştirmedeki hastanın yeniden aktif tedaviye alınması */
export function AktifeDonModal({ item, ...rest }) {
  const bugun = toIsoDateLocal(new Date());
  const [f, setF] = useState({ tarih: bugun, cene: acikCene(item, (d) => pekistirmeDonemi(d.tur)), tur: '', neden: '', not: '' });
  const set = (patch) => setF((s) => ({ ...s, ...patch }));
  return (
    <DurumModal
      {...rest}
      title={`${item.hasta} — Aktif Tedaviye Dön`}
      buton="Aktif Tedaviye Al"
      kaydet={() => ortoAktifeDon({ item, ...f })}
    >
      <p className="text-sm text-slate-700">Önceki tedavi ve pekiştirme geçmişte kalır, ay sayımı yeniden başlar.</p>
      <ChipGroup label="Çene *" options={ORTO_CENELER} value={f.cene} onChange={(cene) => set({ cene })} />
      <ChipGroup label="Yeni Tedavi *" options={ORTO_TURLER} value={f.tur} onChange={(tur) => set({ tur })} />
      <ChipGroup label="Neden" options={DONUS_NEDENLERI} value={f.neden} allowEmpty onChange={(neden) => set({ neden })} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Dönüş Tarihi">
          <input type="date" required max={bugun} value={f.tarih} onChange={(e) => set({ tarih: e.target.value })} className={ORTO_INPUT} />
        </Field>
        <Field label="Not">
          <input type="text" value={f.not} onChange={(e) => set({ not: e.target.value })} className={ORTO_INPUT} />
        </Field>
      </div>
    </DurumModal>
  );
}
