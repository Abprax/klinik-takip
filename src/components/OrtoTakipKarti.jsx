import { CalendarHeart } from 'lucide-react';
import { useRole } from '../lib/role';
import { formatDateTR } from '../lib/utils';
import { OrtoActions, PlakBekliyorBadge, TakipBadge } from './OrtoShared';

const MAX = 8;
const BUGUN_CLS = 'bg-violet-600 text-white border-violet-600';

/** Ana sayfa: bugün kontrole gelecekler ile kontrol zamanı gelmiş / geçmiş ama randevusu olmayan orto hastaları */
export default function OrtoTakipKarti({ ortoData, onOpenPatient, onOpenTab, onRandevu }) {
  const { isDoctor } = useRole();
  const items = ortoData?.items || [];
  // Bugün randevusu olanlar (kartsız hastalar dahil); saat sırasıyla
  const bugunGelecek = (ortoData?.randevuluHastalar || [])
    .map((i) => ({ ...i, bugunku: i.randevular.filter((r) => r.tarih === ortoData.todayIso) }))
    .filter((i) => i.bugunku.length > 0);
  if (items.length === 0 && bugunGelecek.length === 0) return null;

  const gecen = items.filter((i) => i.takip === 'gecmis');
  const yaklasan = items.filter((i) => i.takip === 'yaklasan');
  const belirsiz = items.filter((i) => i.takip === 'belirsiz');
  const baslayacak = items.filter((i) => i.asama === 'hazir' && !i.randevu);
  const listede = new Set([...gecen, ...yaklasan, ...belirsiz, ...baslayacak].map((i) => i.id));
  // Essix ölçüsü alınmış, plak teslim edilmemiş / teli sökülmüş ama hâlâ aktif görünen hastalar
  const plakBekleyen = items.filter((i) => i.plakBekliyor && !listede.has(i.id));
  plakBekleyen.forEach((i) => listede.add(i.id));
  const sokumBekleyen = items.filter((i) => i.sokumVar && !listede.has(i.id));
  const liste = [...gecen, ...yaklasan, ...belirsiz, ...baslayacak, ...plakBekleyen, ...sokumBekleyen];
  const acil = gecen.length > 0;

  return (
    <section
      className={`bg-white border-2 rounded-2xl shadow-sm overflow-hidden ${
        acil ? 'border-rose-300' : liste.length ? 'border-amber-300' : 'border-violet-200'
      }`}
    >
      <div
        className={`px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
          acil ? 'bg-rose-50' : liste.length ? 'bg-amber-50' : 'bg-violet-50'
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
            <CalendarHeart className="w-5 h-5 text-violet-600" />
            Orto Kontrol Uyarıları
          </h3>
          {liste.length === 0 && bugunGelecek.length === 0 ? (
            <span className="text-sm text-slate-600">Randevu bekleyen orto hastası yok.</span>
          ) : (
            <span className="text-sm font-semibold text-slate-700">
              {[
                bugunGelecek.length && `${bugunGelecek.length} hasta bugün geliyor`,
                gecen.length && `${gecen.length} kontrolü geçmiş`,
                yaklasan.length && `${yaklasan.length} yaklaşan`,
                belirsiz.length && `${belirsiz.length} tarihi belirsiz`,
                baslayacak.length && `${baslayacak.length} başlayacak`,
                plakBekleyen.length && `${plakBekleyen.length} plak bekleyen`,
                sokumBekleyen.length && `${sokumBekleyen.length} aşaması güncellenecek`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </div>
        <button type="button" onClick={onOpenTab} className="text-sm font-semibold text-violet-700 hover:underline">
          Orto Listesi →
        </button>
      </div>
      {bugunGelecek.length > 0 && (
        <div className="divide-y divide-slate-100 border-b border-slate-200">
          {bugunGelecek.map((i) => (
            <div key={`bugun-${i.id}`} className="px-4 sm:px-5 py-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-bold whitespace-nowrap tabular-nums ${BUGUN_CLS}`}>
                Bugün {i.bugunku[0].baslangicSaati}
              </span>
              <button
                type="button"
                onClick={() => onOpenPatient(i.hasta)}
                className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-violet-700 text-left"
              >
                {i.hasta}
              </button>
              <span className="text-xs sm:text-sm text-slate-600">
                {[i.bugunku.map((r) => r.islem).filter(Boolean).join(', '), i.tedaviOzet].filter(Boolean).join(' · ')}
              </span>
            </div>
          ))}
        </div>
      )}
      {liste.length > 0 && (
        <div className="divide-y divide-slate-100">
          {liste.slice(0, MAX).map((i) => (
            <div key={i.id} className="px-4 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                <button
                  type="button"
                  onClick={() => onOpenPatient(i.hasta)}
                  className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-violet-700 text-left"
                >
                  {i.hasta}
                </button>
                <TakipBadge item={i} />
                <PlakBekliyorBadge item={i} />
                {i.sokumVar && (
                  <span className="inline-flex px-2 py-0.5 rounded-md border text-xs font-bold whitespace-nowrap bg-indigo-50 text-indigo-800 border-indigo-200">
                    Tedavi bitti · aşama Aktif
                  </span>
                )}
                {i.sonrakiKontrol && (
                  <span className="text-xs sm:text-sm text-slate-600 tabular-nums">
                    Kontrol: {formatDateTR(i.sonrakiKontrol)}
                  </span>
                )}
                {i.tedaviOzet && <span className="text-xs sm:text-sm text-slate-600">{i.tedaviOzet}</span>}
                {i.telefon && <span className="text-xs sm:text-sm text-slate-600 tabular-nums">{i.telefon}</span>}
              </div>
              {!isDoctor && <OrtoActions item={i} klinikAdi={ortoData.klinikAdi} onRandevu={onRandevu} />}
            </div>
          ))}
          {liste.length > MAX && (
            <button
              type="button"
              onClick={onOpenTab}
              className="w-full px-4 sm:px-5 py-2 text-left text-sm font-semibold text-violet-700 hover:bg-violet-50"
            >
              {liste.length - MAX} hasta daha →
            </button>
          )}
        </div>
      )}
    </section>
  );
}
