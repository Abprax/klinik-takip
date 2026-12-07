import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  ILAC_KATEGORILERI,
  KULLANIM_SECENEKLERI,
  formatReceteItemLines,
  normalizeIlacAdi,
  toReceteItem,
} from '../lib/receteData';

const inputCls =
  'w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-500 outline-none';

function chipCls(active) {
  return `py-1.5 px-2.5 rounded-lg border text-xs font-semibold transition ${
    active
      ? 'border-teal-600 bg-teal-600 text-white shadow-sm'
      : 'border-slate-300 bg-white text-slate-700 hover:border-teal-400'
  }`;
}

const FORM_ONERILERI = [
  'Film tablet',
  'Tablet',
  'Enterik tablet',
  'Efervesan tablet',
  'Uzatılmış salımlı tablet',
  'Modifiye salımlı tablet',
  'Dilaltı tablet',
  'Kapsül',
  'Sert kapsül',
  'Uzatılmış salımlı kapsül',
  'Draje',
  'Ampul',
  'Flakon',
  'Gargara',
  'Oral süspansiyon',
  'Jel',
  'Krem',
  'Sprey',
];

export default function IlacFormModal({ open, initial, ilaclar = [], onClose, onSubmit }) {
  const [ad, setAd] = useState('');
  const [etkenMadde, setEtkenMadde] = useState('');
  const [kategori, setKategori] = useState('');
  const [form, setForm] = useState('');
  const [adet, setAdet] = useState(1);
  const [kullanim, setKullanim] = useState('');
  const [aciklama, setAciklama] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const init = initial || {};
    setAd(init.ad || '');
    setEtkenMadde(init.etkenMadde || '');
    setKategori(init.kategori || '');
    setForm(init.form || '');
    setAdet(init.adet || 1);
    setKullanim(init.kullanim || '');
    setAciklama(init.aciklama || '');
    setError('');
  }, [open, initial]);

  const kategoriler = useMemo(
    () => [...new Set([...ILAC_KATEGORILERI, ...ilaclar.map((i) => i.kategori).filter(Boolean)])],
    [ilaclar]
  );

  if (!open) return null;

  const preview = formatReceteItemLines(
    toReceteItem({ ad: ad || 'İlaç adı', form, adet, kullanim, aciklama }),
    0
  ).join('\n');

  const handleSubmit = () => {
    const cleanAd = ad.trim();
    if (!cleanAd) return setError('İlaç adını yazınız.');
    const duplicate = ilaclar.some(
      (i) => i.id !== initial?.id && normalizeIlacAdi(i.ad) === normalizeIlacAdi(cleanAd)
    );
    if (duplicate) return setError('Bu adla bir ilaç zaten listede var.');
    onSubmit({
      ad: cleanAd,
      etkenMadde: etkenMadde.trim(),
      kategori: kategori.trim(),
      form: form.trim(),
      adet: Math.max(1, Number.parseInt(adet, 10) || 1),
      kullanim: kullanim.trim(),
      aciklama: aciklama.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 py-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-5 border border-slate-100 space-y-3 my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-bold text-slate-900">
            {initial?.id ? 'İlacı Düzenle' : 'Yeni İlaç'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <label className="block">
          <span className="block text-xs font-bold text-slate-800 mb-1">İlaç Adı ve Dozu</span>
          <input
            type="text"
            value={ad}
            onChange={(e) => setAd(e.target.value)}
            placeholder="Örn: Augmentin BID 1000 mg"
            className={inputCls}
          />
        </label>

        <label className="block">
          <span className="block text-xs font-bold text-slate-800 mb-1">Etken Madde</span>
          <input
            type="text"
            value={etkenMadde}
            onChange={(e) => setEtkenMadde(e.target.value)}
            placeholder="Örn: Amoksisilin + Klavulanik asit"
            className={inputCls}
          />
        </label>

        <div>
          <span className="block text-xs font-bold text-slate-800 mb-1">Kategori</span>
          <div className="flex flex-wrap gap-1.5 mb-1.5">
            {kategoriler.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKategori(kategori === k ? '' : k)}
                className={chipCls(kategori === k)}
              >
                {k}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={kategori}
            onChange={(e) => setKategori(e.target.value)}
            placeholder="Listede yoksa yazın..."
            className={inputCls}
          />
        </div>

        <div className="grid grid-cols-[1fr_5.5rem] gap-3">
          <label className="block">
            <span className="block text-xs font-bold text-slate-800 mb-1">Form</span>
            <input
              type="text"
              list="ilac-form-onerileri"
              value={form}
              onChange={(e) => setForm(e.target.value)}
              placeholder="Örn: Film tablet"
              className={inputCls}
            />
            <datalist id="ilac-form-onerileri">
              {FORM_ONERILERI.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </label>
          <label className="block">
            <span className="block text-xs font-bold text-slate-800 mb-1">Kutu</span>
            <input
              type="number"
              min={1}
              value={adet}
              onChange={(e) => setAdet(e.target.value)}
              className={inputCls}
            />
          </label>
        </div>

        <div>
          <span className="block text-xs font-bold text-slate-800 mb-1">Kullanım</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {KULLANIM_SECENEKLERI.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKullanim(k)}
                className={chipCls(kullanim === k)}
              >
                {k}
              </button>
            ))}
            <input
              type="text"
              value={KULLANIM_SECENEKLERI.includes(kullanim) ? '' : kullanim}
              onChange={(e) => setKullanim(e.target.value)}
              placeholder="Diğer"
              className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500"
            />
          </div>
        </div>

        <label className="block">
          <span className="block text-xs font-bold text-slate-800 mb-1">Açıklama</span>
          <textarea
            rows={2}
            value={aciklama}
            onChange={(e) => setAciklama(e.target.value)}
            placeholder="Örn: 12 saatte bir, yemekle birlikte, 7 gün"
            className={`${inputCls} resize-y`}
          />
        </label>

        <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5">
          <span className="block text-[11px] font-semibold text-slate-500 mb-1">Reçetede görünümü</span>
          <pre className="text-xs text-slate-800 whitespace-pre-wrap font-mono">{preview}</pre>
        </div>

        {error && (
          <p className="text-sm font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="px-5 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition"
          >
            Kaydet
          </button>
        </div>
      </div>
    </div>
  );
}
