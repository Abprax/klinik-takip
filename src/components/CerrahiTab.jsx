import { useMemo, useState } from 'react';
import { ListPlus, RefreshCw, Search, Syringe, UserPlus } from 'lucide-react';
import { useRole } from '../lib/role';
import { formatDateTR } from '../lib/utils';
import { BilgiButonu, BilgiEksikBadge, BTN_SADE, CerrahiActions, CerrahiAsamaBadge, GorevBadge } from './CerrahiShared';

const acil = (turler) => (i) => i.acilGorevler.some((g) => turler.includes(g.tur));
const FILTRELER = [
  { id: 'bugun', label: 'İlgilenilecek', test: (i) => i.acilGorevler.length > 0 || i.bilgiEksik.length > 0 },
  { id: 'hazir', label: 'Ameliyat Bekleyen', test: (i) => i.asama === 'hazir' },
  { id: 'onhazirlik', label: 'Muayene / Tomo / Karar', test: (i) => ['muayene', 'tomo', 'karar'].includes(i.asama) },
  { id: 'dikis', label: 'Dikiş', test: acil(['dikis']) },
  { id: 'kontrol', label: 'Aylık Kontrol', test: acil(['kontrol']) },
  { id: 'ustyapi', label: 'Üst Yapı Zamanı', test: acil(['ust_yapi', 'implant', 'baslik']) },
  { id: 'iyilesen', label: 'İyileşme Bekleyen', test: (i) => i.gorevler.some((g) => ['ust_yapi', 'implant'].includes(g.tur)) },
  { id: 'protez', label: 'Protez Yeniden Takılacak', test: (i) => i.gorevler.some((g) => g.tur === 'yeniden') },
  { id: 'bilgi', label: 'Bilgilendirme Verilmedi', test: (i) => i.bilgiEksik.length > 0 },
  { id: 'olcu', label: 'Ölçüsü Eksik', test: (i) => i.olcuEksik > 0 },
  { id: 'biten', label: 'Tamamlanan / Vazgeçen', test: (i) => ['bitti', 'birakti'].includes(i.asama) },
  { id: 'tumu', label: 'Tümü', test: () => true },
];

const GRID = 'xl:grid xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1.5fr)_minmax(0,1.9fr)_26rem] xl:gap-4 xl:items-center';
const TOMO = { istendi: 'tomo istendi', var: 'tomo var' };

export default function CerrahiTab({ cerrahiData, error = '', loading = false, onRefresh, onOpenPatient, onAction }) {
  const { isDoctor } = useRole();
  const [secilen, setSecilen] = useState(null);
  const [arama, setArama] = useState('');
  const items = useMemo(() => cerrahiData?.items || [], [cerrahiData]);
  const yazabilir = !isDoctor && cerrahiData?.tabloHazir;

  const sayilar = useMemo(() => Object.fromEntries(FILTRELER.map((f) => [f.id, items.filter(f.test).length])), [items]);
  const filtre = secilen || ['bugun', 'hazir'].find((id) => sayilar[id] > 0) || 'tumu';
  const liste = useMemo(() => {
    const q = arama.trim().toLocaleLowerCase('tr-TR');
    return q
      ? items.filter((i) => i.hasta.toLocaleLowerCase('tr-TR').includes(q))
      : items.filter(FILTRELER.find((f) => f.id === filtre).test);
  }, [items, filtre, arama]);

  return (
    <section className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">Cerrahi Hastaları</h2>
            <p className="text-sm text-slate-500">Ameliyat bekleyenler, dikiş, aylık kontrol, iyileşme süresi ve implant bilgileri</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Yenile"
              className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            {yazabilir && (
              <>
                <button
                  type="button"
                  onClick={() => onAction('toplu')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-sm font-semibold transition"
                >
                  <ListPlus className="w-4 h-4" />
                  Kayıtlı Hastalardan Aktar
                </button>
                <button
                  type="button"
                  onClick={() => onAction('kart')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
                >
                  <UserPlus className="w-4 h-4" />
                  Cerrahi Hastası Ekle
                </button>
              </>
            )}
          </div>
        </div>

        {cerrahiData && !cerrahiData.tabloHazir && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
            Cerrahi tabloları henüz kurulmadı. Liste işlem kayıtlarından hazırlanıyor; kart açma ve implant ölçüsü girme
            kurulumdan sonra çalışacak.
          </div>
        )}

        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={arama}
              onChange={(e) => setArama(e.target.value)}
              placeholder="Cerrahi hastası ara..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FILTRELER.filter((f) => sayilar[f.id] > 0 || ['bugun', 'hazir', 'tumu'].includes(f.id)).map((f) => (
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
                    ? 'border-indigo-600 bg-indigo-600 text-white'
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
        ) : !cerrahiData ? (
          <div className="p-8 text-center text-sm text-slate-400">Cerrahi hastaları yükleniyor...</div>
        ) : liste.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            {items.length === 0 ? 'Henüz cerrahi hastası yok.' : 'Bu listede hasta yok.'}
          </div>
        ) : (
          <>
            <div className={`hidden ${GRID} px-5 py-1.5 bg-slate-50 border-b border-slate-100 text-xs font-bold text-slate-500`}>
              <span>Hasta</span>
              <span>Plan / Ameliyat</span>
              <span>Sıradaki İşler</span>
              <span />
            </div>
            <div className="divide-y divide-slate-100">
              {liste.map((i) => {
                // Zamanı gelmemiş iş için randevu / mesaj düğmesi çıkmaz
                const gorev = i.acilGorevler[0] || null;
                return (
                  <div key={i.hasta} className={`px-4 sm:px-5 py-2.5 space-y-2 xl:space-y-0 hover:bg-slate-50/70 ${GRID}`}>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <button
                          type="button"
                          onClick={() => onOpenPatient(i.hasta)}
                          className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-indigo-700 text-left"
                        >
                          {i.hasta}
                        </button>
                        <CerrahiAsamaBadge asama={i.asama} />
                      </div>
                      {i.telefon && <div className="text-xs sm:text-sm text-slate-500 tabular-nums">{i.telefon}</div>}
                    </div>
                    <div className="text-sm text-slate-700 min-w-0 space-y-0.5">
                      {i.bekleyenAsama && (
                        <div>
                          {[
                            i.planlanan || (i.implantSayisi ? '' : 'Plan girilmedi'),
                            i.implantSayisi && `${i.implantSayisi} implant`,
                            i.marka,
                            TOMO[i.tomo],
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                      {i.sonAmeliyat && (
                        <div className="text-slate-500">
                          Son ameliyat: <span className="tabular-nums">{formatDateTR(i.sonAmeliyat)}</span>
                          {i.implantlar.length > 0 && ` · ${i.implantlar.filter((x) => !x.sokuldu).length} implant`}
                          {i.olcuEksik > 0 && <span className="text-amber-700 font-semibold"> · {i.olcuEksik} ölçü eksik</span>}
                        </div>
                      )}
                      {!i.sonAmeliyat && i.implantlar.length > 0 && (
                        <div className="text-slate-500">
                          Önceden yapılmış {i.implantlar.length} implant
                          {i.olcuEksik > 0 && <span className="text-amber-700 font-semibold"> · {i.olcuEksik} ölçü eksik</span>}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1 min-w-0">
                      {i.bekleyenAsama && i.randevu && (
                        <span className="inline-flex px-2 py-0.5 rounded-md border bg-emerald-50 text-emerald-800 border-emerald-200 text-xs font-bold tabular-nums">
                          Randevu {formatDateTR(i.randevu.tarih)} {i.randevu.baslangicSaati}
                        </span>
                      )}
                      {i.bilgiEksik.length > 0 && <BilgiEksikBadge />}
                      {i.gorevler.map((g) => (
                        <GorevBadge key={`${g.tur}${g.kaynak}`} gorev={g} />
                      ))}
                    </div>
                    {isDoctor ? (
                      <span />
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {(gorev || i.bekleyenAsama) && (
                          <CerrahiActions item={i} gorev={gorev} klinikAdi={cerrahiData.klinikAdi} onAction={onAction} />
                        )}
                        {i.bilgiEksik.length > 0 && (
                          <BilgiButonu onClick={() => onAction('bilgi', i, { tarih: i.bilgiEksik[0] })} />
                        )}
                        {yazabilir && i.bekleyenAsama && (
                          <button type="button" onClick={() => onAction('ameliyat', i)} className={BTN_SADE}>
                            <Syringe className="w-4 h-4" />
                            Ameliyat İşle
                          </button>
                        )}
                        {yazabilir && i.bekleyenAsama && (
                          <button type="button" onClick={() => onAction('kart', i)} className={BTN_SADE}>
                            Düzenle
                          </button>
                        )}
                        {yazabilir && i.olcuEksik > 0 && (
                          <button type="button" onClick={() => onAction('olcu', i)} className={BTN_SADE}>
                            Ölçüleri Gir
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
