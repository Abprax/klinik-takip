import { useMemo, useState } from 'react';
import { Wallet } from 'lucide-react';
import { buildOdemeyenler } from '../lib/odemeTakip';
import { formatDateTR, formatTL } from '../lib/utils';

const ILK = 6;
const key = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');

export function odemeGecikmeMetni(takip) {
  if (takip.gecenGun === null) return 'Ödeme tarihi bilinmiyor';
  return `${takip.gecenGun} gündür ödeme yok`;
}

/** Ana sayfa: borcu olan ve son ödemesinin üstünden 1 aydan fazla geçen bütün hastalar */
export default function OdemeTakipKarti({ patients = [], ortoItems = [], cerrahiItems = [], onOpenPatient }) {
  const [filtre, setFiltre] = useState('tumu');
  const [acik, setAcik] = useState(false);

  const liste = useMemo(() => {
    const orto = new Set(ortoItems.map((i) => key(i.hasta)));
    const cerrahi = new Set(cerrahiItems.map((i) => key(i.hasta)));
    return buildOdemeyenler(patients).map((p) => {
      const adlar = [p.hastaAdi, ...(p.ortakUyeler || [])].map(key);
      return { ...p, orto: adlar.some((a) => orto.has(a)), cerrahi: adlar.some((a) => cerrahi.has(a)) };
    });
  }, [patients, ortoItems, cerrahiItems]);

  if (liste.length === 0) return null;

  const filtreler = [
    { id: 'tumu', label: 'Tümü', test: () => true },
    { id: 'orto', label: 'Orto', test: (p) => p.orto },
    { id: 'cerrahi', label: 'Cerrahi', test: (p) => p.cerrahi },
    { id: 'diger', label: 'Diğer', test: (p) => !p.orto && !p.cerrahi },
  ]
    .map((f) => ({ ...f, sayi: liste.filter(f.test).length }))
    .filter((f) => f.id === 'tumu' || f.sayi > 0);
  const secili = filtreler.find((f) => f.id === filtre) || filtreler[0];
  const gorunen = liste.filter(secili.test);
  const toplam = gorunen.reduce((s, p) => s + p.bakiye, 0);

  return (
    <section className="bg-white border-2 border-rose-200 rounded-2xl shadow-sm overflow-hidden">
      <div className="px-4 sm:px-5 py-2.5 bg-rose-50 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
            <Wallet className="w-5 h-5 text-rose-600" />1 Aydır Ödeme Yapmayanlar
          </h3>
          <span className="text-sm font-semibold text-slate-700 tabular-nums">
            {gorunen.length} hasta · kalan {formatTL(toplam)}
          </span>
        </div>
        {filtreler.length > 2 && (
          <div className="flex flex-wrap gap-1.5">
            {filtreler.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={f.id === secili.id}
                onClick={() => setFiltre(f.id)}
                className={`px-2 py-1 rounded-lg border text-xs font-semibold transition ${
                  f.id === secili.id
                    ? 'border-rose-600 bg-rose-600 text-white'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                }`}
              >
                {f.label} ({f.sayi})
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="divide-y divide-slate-100">
        {(acik ? gorunen : gorunen.slice(0, ILK)).map((p) => (
          <div key={p.hastaAdi} className="px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
              <button
                type="button"
                onClick={() => onOpenPatient(p.hastaAdi)}
                className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-rose-700 text-left"
              >
                {[p.hastaAdi, ...(p.ortakUyeler || [])].join(' + ')}
              </button>
              <span className="inline-flex px-2 py-0.5 rounded-md border border-rose-200 bg-rose-50 text-rose-800 text-xs font-bold whitespace-nowrap tabular-nums">
                {odemeGecikmeMetni(p.odemeTakip)}
              </span>
              <span className="text-xs sm:text-sm text-slate-600 tabular-nums">
                {p.odemeTakip.sonOdeme
                  ? `Son ödeme: ${formatDateTR(p.odemeTakip.sonOdeme)}`
                  : p.odemeTakip.hicOdemedi
                  ? 'Hiç ödeme girilmemiş'
                  : 'Sisteme geçtiğinden beri ödeme yok'}
              </span>
              {p.telefon && <span className="text-xs sm:text-sm text-slate-600 tabular-nums">{p.telefon}</span>}
            </div>
            <span className="text-sm font-bold text-rose-700 tabular-nums whitespace-nowrap">Kalan {formatTL(p.bakiye)}</span>
          </div>
        ))}
        {gorunen.length > ILK && (
          <button
            type="button"
            onClick={() => setAcik((v) => !v)}
            className="w-full px-4 sm:px-5 py-2 text-left text-sm font-semibold text-rose-700 hover:bg-rose-50"
          >
            {acik ? 'Listeyi kısalt' : `${gorunen.length - ILK} hasta daha →`}
          </button>
        )}
      </div>
    </section>
  );
}
