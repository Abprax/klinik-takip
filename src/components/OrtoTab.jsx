import { useMemo, useState } from 'react';
import { RefreshCw, Search, UserPlus } from 'lucide-react';
import { ortoTedaviLabel } from '../lib/orto';
import { useRole } from '../lib/role';
import { formatDateTR, formatDoctorName, formatTL } from '../lib/utils';
import { AsamaBadge, OrtoActions, TakipBadge } from './OrtoShared';

const RANDEVU_BEKLEYEN = (i) =>
  ['gecmis', 'yaklasan', 'belirsiz'].includes(i.takip) || (i.asama === 'hazir' && !i.randevu);

const FILTRELER = [
  { id: 'bekleyen', label: 'Randevu Bekleyen', test: RANDEVU_BEKLEYEN },
  { id: 'randevulu', label: 'Randevusu Var', test: (i) => Boolean(i.randevu) },
  { id: 'aktif', label: 'Aktif', test: (i) => i.asama === 'aktif' },
  { id: 'baslamamis', label: 'Henüz Başlamamış', test: (i) => ['ilk_muayene', 'on_tedavi', 'hazir'].includes(i.asama) },
  { id: 'pekistirme', label: 'Pekiştirme', test: (i) => i.asama === 'pekistirme' },
  { id: 'borclu', label: 'Orto Borcu Olan', test: (i) => i.kalan > 0 },
  { id: 'biten', label: 'Biten / Bırakan', test: (i) => i.asama === 'bitti' || i.asama === 'birakti' },
  { id: 'tumu', label: 'Tümü', test: () => true },
];

const GRID =
  'xl:grid xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,1.2fr)_21rem] xl:gap-4 xl:items-center';

export default function OrtoTab({
  ortoData,
  error = '',
  loading = false,
  doctors = [],
  onRefresh,
  onOpenPatient,
  onNewKart,
  onRandevu,
  onSeans,
}) {
  const { isDoctor } = useRole();
  const [secilen, setSecilen] = useState(null);
  const [arama, setArama] = useState('');
  const items = useMemo(() => ortoData?.items || [], [ortoData]);

  const sayilar = useMemo(
    () => Object.fromEntries(FILTRELER.map((f) => [f.id, items.filter(f.test).length])),
    [items]
  );
  // Seçim yapılmadıysa: bekleyen varsa onlar, yoksa herkes
  const filtre = secilen || (sayilar.bekleyen > 0 ? 'bekleyen' : 'tumu');
  const liste = useMemo(() => {
    const q = arama.trim().toLocaleLowerCase('tr-TR');
    const test = FILTRELER.find((f) => f.id === filtre).test;
    // Arama bütün orto hastalarında yapılır
    return q ? items.filter((i) => i.hasta.toLocaleLowerCase('tr-TR').includes(q)) : items.filter(test);
  }, [items, filtre, arama]);

  // Gün sonunda hekime verilecek tutar: bugün alınan orto ödemelerindeki payı
  const bugun = useMemo(() => {
    const paylar = new Map();
    let alinan = 0;
    items.forEach((i) => {
      if (!i.bugunOdenen) return;
      alinan += i.bugunOdenen;
      paylar.set(i.doktorId, (paylar.get(i.doktorId) || 0) + (i.hekimBugun || 0));
    });
    return { alinan, paylar: Array.from(paylar) };
  }, [items]);
  const kartsiz = ortoData?.kartsizHastalar || [];

  return (
    <section className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">Ortodonti Hastaları</h2>
            <p className="text-sm text-slate-500">
              {items.length} orto kartı · kontrol tarihi, randevu ve ödeme takibi
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Yenile"
              className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            {!isDoctor && (
              <button
                type="button"
                onClick={() => onNewKart('')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition"
              >
                <UserPlus className="w-4 h-4" />
                Orto Hastası Ekle
              </button>
            )}
          </div>
        </div>

        {!isDoctor && bugun.alinan > 0 && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 flex flex-wrap gap-x-6 gap-y-1 text-sm text-emerald-900">
            <span>
              Bugün alınan orto ödemesi: <b className="tabular-nums">{formatTL(bugun.alinan)}</b>
            </span>
            {bugun.paylar.map(([id, pay]) => {
              const doc = doctors.find((d) => d.id === id);
              return (
                <span key={id}>
                  {doc ? formatDoctorName(doc) : 'Hekim seçilmemiş'} payı: <b className="tabular-nums">{formatTL(pay)}</b>
                </span>
              );
            })}
          </div>
        )}

        {!isDoctor && kartsiz.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
            <b>Orto kartı açılmamış hastalar:</b> işlemi veya randevusu var ama takip edilmiyor.
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {kartsiz.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => onNewKart(h)}
                  className="px-2.5 py-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-xs font-semibold transition"
                >
                  {h} · Kart Aç
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={arama}
              onChange={(e) => setArama(e.target.value)}
              placeholder="Orto hastası ara..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm outline-none focus:bg-white focus:border-violet-500"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FILTRELER.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filtre === f.id}
                onClick={() => {
                  setArama('');
                  setSecilen(f.id);
                }}
                className={`px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                  filtre === f.id && !arama
                    ? 'border-violet-600 bg-violet-600 text-white'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                }`}
              >
                {f.label} ({sayilar[f.id]})
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {error ? (
          <div className="p-8 text-center text-sm text-rose-700">{error}</div>
        ) : !ortoData ? (
          <div className="p-8 text-center text-sm text-slate-400">Orto hastaları yükleniyor...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center space-y-1">
            <p className="text-base font-semibold text-slate-700">Henüz orto kartı yok</p>
            <p className="text-sm text-slate-500">
              {isDoctor
                ? 'Orto hastalarını klinik yöneticisi ekler.'
                : '"Orto Hastası Ekle" ile dosyalardaki hastaları peş peşe girebilirsiniz.'}
            </p>
          </div>
        ) : liste.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">Bu listede hasta yok.</div>
        ) : (
          <>
            <div className={`hidden ${GRID} px-5 py-1.5 bg-slate-50 border-b border-slate-100 text-xs font-bold text-slate-500`}>
              <span>Hasta</span>
              <span>Tedavi</span>
              <span>Kontrol</span>
              <span>Orto Borcu</span>
              <span />
            </div>
            <div className="divide-y divide-slate-100">
              {liste.map((i) => (
                <div key={i.id} className={`px-4 sm:px-5 py-2.5 space-y-2 xl:space-y-0 hover:bg-slate-50/70 ${GRID}`}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <button
                        type="button"
                        onClick={() => onOpenPatient(i.hasta)}
                        className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-violet-700 text-left"
                      >
                        {i.hasta}
                      </button>
                      <AsamaBadge asama={i.asama} />
                    </div>
                    {i.telefon && <div className="text-xs sm:text-sm text-slate-500 tabular-nums">{i.telefon}</div>}
                  </div>
                  <div className="text-sm text-slate-700 min-w-0">
                    {ortoTedaviLabel(i) || <span className="text-slate-400">Tedavi belirlenmedi</span>}
                    {i.kacinciAy && <span className="text-slate-500"> · {i.kacinciAy}. ay</span>}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <TakipBadge item={i} />
                    {(i.sonKontrol || i.sonrakiKontrol) && (
                      <div className="text-xs text-slate-500 tabular-nums">
                        {i.sonKontrol && `Son: ${formatDateTR(i.sonKontrol)}`}
                        {i.sonKontrol && i.sonrakiKontrol && ' · '}
                        {i.sonrakiKontrol && `Sonraki: ${formatDateTR(i.sonrakiKontrol)}`}
                      </div>
                    )}
                  </div>
                  <div className="text-sm min-w-0 tabular-nums">
                    <span className={`font-bold ${i.kalan > 0 ? 'text-rose-700' : 'text-slate-700'}`}>
                      {i.anlasilan > 0 ? formatTL(i.kalan) : i.odenen > 0 ? 'Ücret girilmemiş' : '—'}
                    </span>
                    <div className="text-xs text-slate-500">
                      {i.sonOdeme ? `Son ödeme: ${formatDateTR(i.sonOdeme)}` : i.anlasilan > 0 ? 'Yeni ödeme yok' : ''}
                    </div>
                  </div>
                  {isDoctor ? (
                    <span />
                  ) : (
                    <OrtoActions item={i} klinikAdi={ortoData.klinikAdi} onRandevu={onRandevu} onSeans={onSeans} />
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
