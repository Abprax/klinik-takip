import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { bakiyeMetni, odemeAlHastalari } from '../lib/tahsilat';
import { Cip } from './BugunOrtak';
import { tutarYaz, useTutarGizli } from './OzetSeridi';

const bakiyeRengi = (h) =>
  h.bakiye > 0
    ? 'font-bold text-rose-700'
    : h.bakiye < 0
    ? 'font-bold text-teal-700'
    : h.toplamTutar > 0
    ? 'font-bold text-emerald-700'
    : 'font-medium text-slate-500';

/** Ödeme alınacak hastayı seçtirir; ödeme, hasta kartındaki formda alınır (para kuralları tek yerdedir). */
export default function OdemeAlModal({ hastalar, yuklendi, onSec, onClose }) {
  const [arama, setArama] = useState('');
  const [gizli] = useTutarGizli();
  const pencereRef = useRef(null);
  const aramaRef = useRef(null);
  const tutar = tutarYaz(gizli);
  const q = arama.trim();
  const liste = odemeAlHastalari(hastalar, q);

  // Klavye: odak aramada başlar, Tab pencerede döner, kapanınca açan düğmeye döner
  useEffect(() => {
    const onceki = document.activeElement;
    aramaRef.current?.focus();
    return () => onceki?.focus?.();
  }, []);
  const tuslar = (e) => {
    if (e.key === 'Escape') onClose();
    if (e.key !== 'Tab') return;
    const ogeler = [...pencereRef.current.querySelectorAll('button, input')];
    const ilk = ogeler[0];
    const son = ogeler[ogeler.length - 1];
    if (e.shiftKey && document.activeElement === ilk) {
      e.preventDefault();
      son.focus();
    } else if (!e.shiftKey && document.activeElement === son) {
      e.preventDefault();
      ilk.focus();
    }
  };

  return (
    <div
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 sm:px-4 sm:py-6"
    >
      <div
        ref={pencereRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="odeme-al-baslik"
        onKeyDown={tuslar}
        className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full sm:max-w-lg max-h-[85vh] flex flex-col border border-slate-200 overflow-hidden outline-none"
      >
        <div className="px-4 pt-4 pb-3 space-y-3 border-b border-slate-100">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 id="odeme-al-baslik" className="text-base font-bold text-slate-900">
                Ödeme Al
              </h3>
              <p className="text-xs sm:text-sm text-slate-600">Hastayı seçin; kartı ödeme formu açık olarak açılır.</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="shrink-0 inline-flex items-center justify-center w-11 h-11 sm:w-8 sm:h-8 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" aria-hidden="true" />
            <input
              ref={aramaRef}
              type="text"
              value={arama}
              onChange={(e) => setArama(e.target.value)}
              placeholder="Hasta adı ara..."
              aria-label="Ödeme alınacak hastayı ara"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-9 py-2.5 text-sm text-slate-900 outline-none focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
            />
            {arama && (
              <button
                type="button"
                onClick={() => {
                  setArama('');
                  aramaRef.current?.focus();
                }}
                aria-label="Aramayı temizle"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        <div className="overflow-y-auto pb-2">
          {!yuklendi ? (
            <p className="py-10 text-center text-sm text-slate-600">Hasta listesi yükleniyor...</p>
          ) : (
            <>
              {!q && (
                <div className="px-4 pt-3 pb-1 text-xs font-bold text-slate-500">
                  {liste.some((h) => h.bakiye > 0) ? 'Borcu olan hastalar' : 'Tüm hastalar'}
                </div>
              )}
              {liste.length === 0 ? (
                <p className="py-10 px-4 text-center text-sm text-slate-600">
                  {q ? `"${q}" ile eşleşen hasta bulunamadı.` : 'Kayıtlı hasta yok.'}
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {liste.map((h) => (
                    <li key={h.hastaAdi}>
                      <button
                        type="button"
                        onClick={() => onSec(h.hastaAdi)}
                        className="w-full min-h-11 px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-teal-50/60 focus:bg-teal-50/80 focus:outline-none transition"
                      >
                        <span className="min-w-0 flex items-center gap-2 text-sm font-semibold text-slate-900">
                          <span className="truncate">{h.hastaAdi}</span>
                          {h.ortakHesap && <Cip>Ortak</Cip>}
                        </span>
                        <span className={`text-sm tabular-nums whitespace-nowrap ${bakiyeRengi(h)}`}>{bakiyeMetni(h, tutar)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
