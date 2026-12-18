import { useEffect, useState } from 'react';
import { saveOrtoSeans } from '../lib/api';
import { PAYMENT_METHODS } from '../lib/constants';
import {
  aralikEkle,
  ORTO_ARALIKLAR,
  ORTO_CENELER,
  ORTO_ISLEM,
  ORTO_PEKISTIRME_ISLEMDEN,
  ortoCeneLabel,
  ortoPekistirmeLabel,
  ortoVarsayilanIslem,
} from '../lib/orto';
import { formatDateTR, formatTL, toIsoDateLocal } from '../lib/utils';
import { ChipGroup, Field, ORTO_INPUT, OrtoModal } from './OrtoShared';

const ISLEMLER = [
  { id: ORTO_ISLEM.kontrol, label: 'Kontrol' },
  { id: ORTO_ISLEM.metal, label: 'Metal Tel Takıldı' },
  { id: ORTO_ISLEM.estetik, label: 'Estetik Tel Takıldı' },
  { id: ORTO_ISLEM.plak, label: 'Plak Verildi' },
  { id: ORTO_ISLEM.tamir, label: 'Braket / Tel Tamiri' },
  { id: ORTO_ISLEM.sokum, label: 'Tel Söküldü' },
  { id: ORTO_ISLEM.pekistirme, label: 'Pekiştirme Apareyi' },
  { id: ORTO_ISLEM.essixOlcu, label: 'Essix Plak — Ölçü' },
  { id: ORTO_ISLEM.essixTeslim, label: 'Essix Plak — Teslim' },
  { id: ORTO_ISLEM.sabitTel, label: 'Lingual Retainer (Tel)' },
  { id: ORTO_ISLEM.muayene, label: 'Muayene' },
];

function varsayilanIslem(item, randevu) {
  if (randevu && ISLEMLER.some((i) => i.id === randevu.islem)) return randevu.islem;
  return ortoVarsayilanIslem(item);
}

/** Orto günü için tek pencere: yapılan işlem + alınan taksit + sonraki kontrol. */
export default function OrtoSeansModal({ item, randevu = null, onClose, onSaved, showToast }) {
  const [f, setF] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setError('');
    if (!item) {
      setF(null);
      return;
    }
    const bugunIso = toIsoDateLocal(new Date());
    setF({
      tarih: randevu?.tarih && randevu.tarih < bugunIso ? randevu.tarih : bugunIso,
      islem: varsayilanIslem(item, randevu),
      cene: item.cene || '',
      sonraki: null, // null = aralığa göre otomatik
      pekistirmeyeAl: true,
      odeme: '',
      odemeYontemi: 'Nakit',
      not: '',
    });
    // Yalnızca pencere açılırken doldurulur; arka plan yenilemesi yazılanları silmemeli.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id, randevu?.id]);

  if (!item || !f) return null;

  const set = (patch) => setF((s) => ({ ...s, ...patch }));
  const bugun = toIsoDateLocal(new Date());
  // Muayene ve tamir kontrol takvimini değiştirmez
  const kontrolSayilir = f.islem !== ORTO_ISLEM.muayene && f.islem !== ORTO_ISLEM.tamir;
  const sokum = f.islem === ORTO_ISLEM.sokum;
  const pekistirmeyeGec = sokum && f.pekistirmeyeAl;
  const pekistirmeDurumu = ORTO_PEKISTIRME_ISLEMDEN[f.islem] || '';
  // Essix ölçüsünden sonra plak teslimi için 2 hafta; teslimde pekiştirmedeki hasta 3 aya geçer.
  // Lingual retainer kartın aralığını korur (ör. diğer çenede aktif tel varken 1 ay).
  let aralik = item.kontrolAraligi;
  if (pekistirmeyeGec) aralik = '3a';
  else if (f.islem === ORTO_ISLEM.essixOlcu) aralik = '2h';
  else if (f.islem === ORTO_ISLEM.essixTeslim && item.asama === 'pekistirme') aralik = '3a';
  const sonraki = f.sonraki ?? aralikEkle(f.tarih, aralik);
  // Kartın aralığından farklı otomatik tarih açıkça gönderilir; aksi halde kart aralığına göre hesaplanırdı
  const gonderilecekSonraki =
    f.sonraki || (!pekistirmeyeGec && aralik !== item.kontrolAraligi ? sonraki : '');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await saveOrtoSeans({
        item,
        randevu,
        tarih: f.tarih,
        islem: f.islem,
        cene: f.cene,
        not: f.not.trim(),
        kontrolSayilir,
        sonrakiKontrol: gonderilecekSonraki,
        pekistirmeyeAl: pekistirmeyeGec,
        odeme: f.odeme,
        odemeYontemi: f.odemeYontemi,
      });
      showToast(res.message, 'success');
      onSaved();
      onClose();
    } catch (err) {
      const mesaj = err.message || 'Seans kaydedilemedi.';
      if (err.kismi) {
        // İşlem kaydı oluştu: pencere açık kalırsa ikinci "Kaydet" mükerrer kayıt yaratır
        showToast(mesaj, 'error');
        onSaved();
        onClose();
      } else {
        setError(mesaj);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <OrtoModal
      title={`${item.hasta} — Orto Seansı`}
      onClose={onClose}
      onSubmit={handleSubmit}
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
            {saving ? 'Kaydediliyor...' : 'Seansı Kaydet'}
          </button>
        </>
      }
    >
      {error && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm font-semibold text-rose-800">
          {error}
        </div>
      )}
      <ChipGroup label="Yapılan İşlem" options={ISLEMLER} value={f.islem} onChange={(islem) => set({ islem })} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="Tarih">
          <input type="date" required max={bugun} value={f.tarih} onChange={(e) => set({ tarih: e.target.value })} className={ORTO_INPUT} />
        </Field>
        <ChipGroup label="Çene" options={ORTO_CENELER} value={f.cene} allowEmpty onChange={(cene) => set({ cene })} />
      </div>

      {pekistirmeDurumu &&
        (f.cene ? (
          <p className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-900">
            Kaydedince kartta {f.cene === 'cift' ? 'üst ve alt çenenin' : `${ortoCeneLabel(f.cene).toLocaleLowerCase('tr-TR')}nin`}{' '}
            pekiştirme durumu &quot;{ortoPekistirmeLabel(pekistirmeDurumu)}&quot; olarak güncellenir.
          </p>
        ) : (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900">
            Karttaki pekiştirme durumunun güncellenmesi için çene seçin.
          </p>
        ))}

      {sokum && (
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={f.pekistirmeyeAl}
            onChange={(e) => set({ pekistirmeyeAl: e.target.checked })}
            className="w-4 h-4 accent-violet-600"
          />
          Tedavi bitti, hastayı Pekiştirme aşamasına al (3 ayda bir kontrol)
        </label>
      )}

      {kontrolSayilir && (
        <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-3 space-y-2">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-44">
              <Field label="Sonraki Kontrol">
                <input type="date" required min={f.tarih} value={sonraki} onChange={(e) => set({ sonraki: e.target.value || null })} className={ORTO_INPUT} />
              </Field>
            </div>
            <div className="flex flex-wrap gap-1.5 pb-1">
              {ORTO_ARALIKLAR.slice(1, 8).map((a) => {
                const hedef = aralikEkle(f.tarih, a.id);
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => set({ sonraki: a.id === aralik ? null : hedef })}
                    className={`px-2 py-1 rounded-lg border text-xs font-semibold transition ${
                      hedef === sonraki
                        ? 'border-violet-600 bg-violet-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-violet-400'
                    }`}
                  >
                    {a.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 items-start">
        <Field
          label="Alınan Orto Ödemesi (₺)"
          hint={item.anlasilan > 0 ? `Kalan orto borcu: ${formatTL(item.kalan)}` : 'Anlaşılan ücret girilmemiş'}
        >
          <input type="number" min={0} step="any" value={f.odeme} onChange={(e) => set({ odeme: e.target.value })} placeholder="Ödeme yoksa boş bırakın" className={ORTO_INPUT} />
        </Field>
        <Field label="Ödeme Yöntemi">
          <select value={f.odemeYontemi} onChange={(e) => set({ odemeYontemi: e.target.value })} className={ORTO_INPUT}>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </Field>
      </div>

      <Field label="Not">
        <input type="text" value={f.not} onChange={(e) => set({ not: e.target.value })} placeholder="Örn: 16 NiTi tel takıldı, lastik verildi" className={ORTO_INPUT} />
      </Field>

      {item.sonKontrol && (
        <p className="text-xs text-slate-500">Önceki kontrol: {formatDateTR(item.sonKontrol)}</p>
      )}
    </OrtoModal>
  );
}
