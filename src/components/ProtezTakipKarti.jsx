import { useState } from 'react';
import { Layers } from 'lucide-react';
import { PROTEZ_LISTELERI, protezListele } from '../lib/protezTakip';
import { useRole } from '../lib/role';
import { IsAdi, IsRozetleri, ProtezActions } from './ProtezShared';

const ILK = 8;
const OZET = [
  ['verilecek', 'randevu verilecek'],
  ['olcu', 'ölçü bekliyor'],
  ['gidecek', 'laba gidecek'],
  ['labda', 'labda'],
];

/** Ana sayfa: protezi devam eden, işi labda olmayan ve randevusu bulunmayan hastalar (en uzun bekleyen üstte) */
export default function ProtezTakipKarti({ liste, klinikAdi, onOpenPatient, onOpenTab, onRandevu }) {
  const { isDoctor } = useRole();
  const [acik, setAcik] = useState(false);
  if (!liste || liste.length === 0) return null;

  const verilecek = protezListele(liste, 'verilecek');
  const isler = liste.flatMap((h) => h.isler);
  const ozet = OZET.map(([id, ad]) => {
    const n = isler.filter(PROTEZ_LISTELERI.find((l) => l.id === id).test).length;
    return n > 0 && `${n} ${ad}`;
  }).filter(Boolean);

  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
      <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
            <Layers className="w-5 h-5 text-teal-600" />
            Protez Takibi
          </h3>
          <span className="text-sm text-slate-600">{ozet.length ? ozet.join(' · ') : 'Randevu bekleyen protez hastası yok.'}</span>
        </div>
        <button type="button" onClick={onOpenTab} className="text-sm font-semibold text-teal-700 hover:underline">
          Protez Listesi →
        </button>
      </div>
      {verilecek.length > 0 && (
        <div className="divide-y divide-slate-100">
          {(acik ? verilecek : verilecek.slice(0, ILK)).map((h) => (
            <div key={h.hasta} className="px-4 sm:px-5 py-2 space-y-1.5">
              {h.isler.map((is, idx) => (
                <div key={is.id} className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                    {idx === 0 && (
                      <button
                        type="button"
                        onClick={() => onOpenPatient(h.hasta)}
                        className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-teal-700 text-left"
                      >
                        {h.hasta}
                      </button>
                    )}
                    <IsAdi is={is} />
                    {is.siradaki && <span className="text-sm text-slate-600">Sıradaki: {is.siradaki}</span>}
                    <IsRozetleri is={is} />
                  </div>
                  {!isDoctor && (
                    <ProtezActions hasta={h.hasta} telefon={h.telefon} is={is} klinikAdi={klinikAdi} onRandevu={onRandevu} />
                  )}
                </div>
              ))}
            </div>
          ))}
          {verilecek.length > ILK && (
            <button
              type="button"
              onClick={() => setAcik((v) => !v)}
              className="w-full px-4 sm:px-5 py-2 text-left text-sm font-semibold text-teal-700 hover:bg-slate-50"
            >
              {acik ? 'Listeyi kısalt' : `${verilecek.length - ILK} hasta daha →`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
