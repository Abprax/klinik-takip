import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  DIS_ILAC_KATEGORILERI,
  KULLANIM_SECENEKLERI,
  SISTEMIK_ILAC_KATEGORILERI,
  formatReceteItemLines,
  normalizeIlacAdi,
  normalizeIlacKategori,
  toReceteItem,
} from '../lib/receteData';
import TitckIlacArama from './TitckIlacArama';

const inputCls =
  'w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-500 outline-none';

function chipCls(active, tone = 'teal') {
  const on =
    tone === 'indigo'
      ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
      : 'border-teal-600 bg-teal-600 text-white shadow-sm';
  return `py-1.5 px-2.5 rounded-lg border text-xs font-semibold transition ${
    active ? on : 'border-slate-300 bg-white text-slate-700 hover:border-teal-400'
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
  'Enjeksiyon / Flakon',
  'Gargara',
  'Oral süspansiyon',
  'Şurup',
  'Jel',
  'Krem',
  'Sprey',
];

export default function IlacFormModal({ open, initial, ilaclar = [], onClose, onSubmit }) {
  const [ad, setAd] = useState('');
  const [etkenMadde, setEtkenMadde] = useState('');
  const [atcKodu, setAtcKodu] = useState('');
  const [barkod, setBarkod] = useState('');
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
    setAtcKodu(init.atcKodu || '');
    setBarkod(init.barkod || '');
    setKategori(init.kategori ? normalizeIlacKategori(init.kategori) : '');
    setForm(init.form || '');
    setAdet(init.adet || 1);
    setKullanim(init.kullanim || '');
    setAciklama(init.aciklama || '');
    setError('');
  }, [open, initial]);

  if (!open) return null;

  const fillFromTitck = (item) => {
    setAd(item.ad || '');
    setEtkenMadde(item.etkenMadde || '');
    setAtcKodu(item.atcKodu || '');
    setBarkod(item.barkod || '');
    if (item.kategori) setKategori(normalizeIlacKategori(item.kategori));
    if (item.form) setForm(item.form);
    setError('');
  };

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
      atcKodu: atcKodu.trim().toUpperCase(),
      barkod: barkod.trim(),
      kategori: normalizeIlacKategori(kategori.trim()),
      form: form.trim(),
      adet: Math.max(1, Number.parseInt(adet, 10) || 1),
      kullanim: kullanim.trim(),
      aciklama: aciklama.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 py-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl max-w-xl w-full p-5 border border-slate-100 space-y-3 my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-bold text-slate-900">
            {initial?.id ? 'İlacı Düzenle' : 'Yeni İlaç Ekle'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!initial?.id && (
          <div className="rounded-xl border border-teal-200 bg-teal-50/40 p-3 space-y-1.5">
            <span className="block text-xs font-bold text-teal-900">
              TİTCK Kataloğundan Hızlı Doldur (Opsiyonel)
            </span>
            <TitckIlacArama
              onSelect={fillFromTitck}
              placeholder="İlaç veya etken madde arayıp alanları otomatik doldurun..."
              compact
            />
          </div>
        )}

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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label className="block sm:col-span-2">
            <span className="block text-xs font-bold text-slate-800 mb-1">Etken Madde</span>
            <input
              type="text"
              value={etkenMadde}
              onChange={(e) => setEtkenMadde(e.target.value)}
              placeholder="Örn: Amoksisilin + Klavulanik asit"
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="block text-xs font-bold text-slate-800 mb-1">ATC Kodu</span>
            <input
              type="text"
              value={atcKodu}
              onChange={(e) => setAtcKodu(e.target.value.toUpperCase())}
              placeholder="Örn: J01CR02"
              className={inputCls}
            />
          </label>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-bold text-slate-800">Kategori</span>
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 space-y-2">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wide text-teal-700 mb-1">
                Diş Hekimliği Reçete İlaçları
              </span>
              <div className="flex flex-wrap gap-1.5">
                {DIS_ILAC_KATEGORILERI.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKategori(kategori === k ? '' : k)}
                    className={chipCls(kategori === k, 'teal')}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>
            <div className="pt-1.5 border-t border-slate-200">
              <span className="block text-[10px] font-bold uppercase tracking-wide text-indigo-700 mb-1">
                Sistemik / Kronik Hasta İlaçları (Anamnez &amp; Konsültasyon)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SISTEMIK_ILAC_KATEGORILERI.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKategori(kategori === k ? '' : k)}
                    className={chipCls(kategori === k, 'indigo')}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <input
            type="text"
            value={kategori}
            onChange={(e) => setKategori(e.target.value)}
            placeholder="Listede yoksa özel kategori yazın..."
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
              className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-teal-500"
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
