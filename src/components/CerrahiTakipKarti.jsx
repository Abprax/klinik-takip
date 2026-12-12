import { useState } from 'react';
import DisSemasi from './DisSemasi';
import { Scissors } from 'lucide-react';
import { useRole } from '../lib/role';
import { BilgiButonu, BilgiEksikBadge, CerrahiActions, GorevBadge } from './CerrahiShared';

const ILK = 8;
const BASLIKLAR = [
  ['dikis', 'dikiş'],
  ['baslik', 'başlık sonrası ölçü'],
  ['kontrol', 'aylık kontrol'],
  ['ust_yapi', 'üst yapı zamanı'],
  ['implant', 'implant zamanı'],
  ['yeniden', 'protez yeniden takılacak'],
];

/** Ana sayfa: dikişi, aylık kontrolü veya üst yapı zamanı gelen ve randevusu olmayan cerrahi hastaları */
export default function CerrahiTakipKarti({ cerrahiData, onOpenPatient, onOpenTab, onAction }) {
  const { isDoctor } = useRole();
  const [acik, setAcik] = useState(false);
  const items = cerrahiData?.items || [];
  if (items.length === 0) return null;

  const liste = items.filter((i) => i.acilGorevler.length > 0 || i.bilgiEksik.length > 0);
  const bekleyen = items.filter((i) => i.asama === 'hazir' && !i.randevu).length;
  const gecmis = liste.some((i) => i.acilGorevler[0]?.durum === 'gecmis');
  const bilgisiz = liste.filter((i) => i.bilgiEksik.length > 0).length;
  const ozet = [
    bilgisiz > 0 && `${bilgisiz} bilgilendirme verilmedi`,
    ...BASLIKLAR.map(([tur, ad]) => {
      const n = liste.filter((i) => i.acilGorevler.some((g) => g.tur === tur)).length;
      return n > 0 && `${n} ${ad}`;
    }),
    bekleyen > 0 && `${bekleyen} ameliyat bekliyor`,
  ].filter(Boolean);

  return (
    <section
      className={`bg-white border-2 rounded-2xl shadow-sm overflow-hidden ${
        gecmis ? 'border-rose-300' : liste.length ? 'border-amber-300' : 'border-indigo-200'
      }`}
    >
      <div
        className={`px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
          gecmis ? 'bg-rose-50' : liste.length ? 'bg-amber-50' : 'bg-indigo-50'
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
            <Scissors className="w-5 h-5 text-indigo-600" />
            Cerrahi Takibi
          </h3>
          <span className="text-sm font-semibold text-slate-700">
            {ozet.length ? ozet.join(' · ') : 'Bugün ilgilenilecek cerrahi hastası yok.'}
          </span>
        </div>
        <button type="button" onClick={onOpenTab} className="text-sm font-semibold text-indigo-700 hover:underline">
          Cerrahi Listesi →
        </button>
      </div>
      {liste.length > 0 && (
        <div className="divide-y divide-slate-100">
          {(acik ? liste : liste.slice(0, ILK)).map((i) => (
            <div key={i.hasta} className="px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenPatient(i.hasta)}
                  className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-indigo-700 text-left"
                >
                  {i.hasta}
                </button>
                {i.bilgiEksik.length > 0 && <BilgiEksikBadge />}
                {i.acilGorevler.map((g) => (
                  <GorevBadge key={`${g.tur}${g.kaynak}`} gorev={g} />
                ))}
                {i.acilGorevler[0]?.dis && <span className="text-xs sm:text-sm text-slate-600">Diş: <DisSemasi disNo={i.acilGorevler[0].dis} size="xs" /></span>}
                {i.telefon && <span className="text-xs sm:text-sm text-slate-600 tabular-nums">{i.telefon}</span>}
              </div>
              {!isDoctor && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {i.acilGorevler[0] && (
                    <CerrahiActions item={i} gorev={i.acilGorevler[0]} klinikAdi={cerrahiData.klinikAdi} onAction={onAction} />
                  )}
                  {i.bilgiEksik.length > 0 && (
                    <BilgiButonu onClick={() => onAction('bilgi', i, { tarih: i.bilgiEksik[0] })} />
                  )}
                </div>
              )}
            </div>
          ))}
          {liste.length > ILK && (
            <button
              type="button"
              onClick={() => setAcik((v) => !v)}
              className="w-full px-4 sm:px-5 py-2 text-left text-sm font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              {acik ? 'Listeyi kısalt' : `${liste.length - ILK} hasta daha →`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
