import { useState } from 'react';
import { Baby, Plus } from 'lucide-react';
import { COCUK_ILACLARI, cocukDozuReceteSatiri, hesaplaCocukDozu } from '../lib/cocukDozu';

const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-teal-500 outline-none';

export default function CocukDozuPanel({ onAdd }) {
  const [ilacId, setIlacId] = useState(COCUK_ILACLARI[0].id);
  const [kilo, setKilo] = useState('');
  const [mgKg, setMgKg] = useState(COCUK_ILACLARI[0].varsayilan);
  const [mgPer5ml, setMgPer5ml] = useState(COCUK_ILACLARI[0].mgPer5ml);

  const ilac = COCUK_ILACLARI.find((i) => i.id === ilacId) || COCUK_ILACLARI[0];
  const sonuc = hesaplaCocukDozu(ilac, { kilo, mgKg, mgPer5ml });
  const birim = ilac.mod === 'gunluk' ? 'mg/kg/gün' : 'mg/kg/doz';

  const selectIlac = (i) => {
    setIlacId(i.id);
    setMgKg(i.varsayilan);
    setMgPer5ml(i.mgPer5ml);
  };

  return (
    <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3 space-y-2.5">
      <div className="flex items-center gap-1.5 text-xs font-bold text-sky-900">
        <Baby className="w-4 h-4" />
        Çocuk Dozu Hesaplayıcı
      </div>

      <div className="flex flex-wrap gap-1.5">
        {COCUK_ILACLARI.map((i) => (
          <button
            key={i.id}
            type="button"
            onClick={() => selectIlac(i)}
            className={`py-1.5 px-2.5 rounded-lg border text-xs font-semibold transition ${
              i.id === ilacId
                ? 'border-sky-600 bg-sky-600 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:border-sky-400'
            }`}
          >
            {i.ad.replace(/ (süspansiyon|şurup)$/, '')}
          </button>
        ))}
      </div>
      <p className="text-[11px] text-slate-600">
        Örnek: {ilac.ornek} · Önerilen aralık: {ilac.min === ilac.max ? ilac.min : `${ilac.min}–${ilac.max}`}{' '}
        {birim}, günde {ilac.dozSayisi} doz
        {ilac.not ? ` · ${ilac.not}` : ''}
      </p>

      <div className="grid grid-cols-3 gap-2">
        <label className="block">
          <span className="block text-[11px] font-semibold text-slate-600 mb-0.5">Kilo (kg)</span>
          <input
            type="number"
            min={1}
            step="0.5"
            value={kilo}
            onChange={(e) => setKilo(e.target.value)}
            placeholder="Örn: 20"
            className={inputCls}
          />
        </label>
        <label className="block">
          <span className="block text-[11px] font-semibold text-slate-600 mb-0.5">{birim}</span>
          <input
            type="number"
            min={0}
            step="0.5"
            value={mgKg}
            onChange={(e) => setMgKg(e.target.value)}
            className={inputCls}
          />
        </label>
        <label className="block">
          <span className="block text-[11px] font-semibold text-slate-600 mb-0.5">mg / 5 ml</span>
          <input
            type="number"
            min={1}
            value={mgPer5ml}
            onChange={(e) => setMgPer5ml(e.target.value)}
            className={inputCls}
          />
        </label>
      </div>

      {sonuc ? (
        <div className="rounded-lg bg-white border border-sky-200 p-2.5 space-y-1">
          <p className="text-sm font-bold text-slate-900">
            {ilac.dozSayisi} x {String(sonuc.tekDozMl).replace('.', ',')} ml
            <span className="font-normal text-slate-600"> (doz başına {sonuc.tekDozMg} mg)</span>
          </p>
          <p className="text-[11px] text-slate-600">
            Günlük toplam {sonuc.gunlukMg} mg ({String(sonuc.gunlukMgKg).replace('.', ',')} mg/kg/gün) ·{' '}
            {ilac.aciklama}
          </p>
          {onAdd && (
            <button
              type="button"
              onClick={() => onAdd(cocukDozuReceteSatiri(ilac, { kilo, mgPer5ml }, sonuc))}
              className="mt-1 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Reçeteye ekle
            </button>
          )}
        </div>
      ) : (
        <p className="text-xs text-slate-500">Hesaplamak için kilo girin.</p>
      )}
    </div>
  );
}
