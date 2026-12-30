import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, RefreshCw } from 'lucide-react';
import { getPrimKayitlari } from '../lib/api';
import { gunAdi, HEKIMSIZ, islemGunu, primOzeti, sonPrimAyi } from '../lib/primListesi';
import { ayAdi } from '../lib/tahsilat';
import { formatDisNoFdi, formatDoctorName, toIsoDateLocal } from '../lib/utils';
import AyGezgini, { IKON_DUGME } from './AyGezgini';
import { DUGME_SADE, HastaAdi, Kart } from './BugunOrtak';
import { DoctorBadge } from './DoctorSelect';
import { TutarGozu, tutarYaz, useTutarGizli } from './OzetSeridi';

const SECENEK =
  'inline-flex items-center gap-1 min-h-11 sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-lg border text-xs font-semibold tabular-nums transition';
const secenekRengi = (secili) =>
  secili ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700';

const SIRALAMALAR = [
  { alan: 'tarih', ad: 'Tarih', azalan: 'yeniden eskiye', artan: 'eskiden yeniye' },
  { alan: 'prim', ad: 'Prim', azalan: 'büyükten küçüğe', artan: 'küçükten büyüğe' },
];

/** gunlu: gün başlığı yoksa işlemin günü satırın kendisinde yazar */
function PrimSatiri({ kayit, gunlu, doctors, tutar, onOpenPatient }) {
  return (
    <li
      className={`px-4 sm:px-5 py-2.5 hover:bg-slate-50/80 transition grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 ${
        gunlu
          ? 'lg:grid-cols-[10rem_minmax(0,1.2fr)_minmax(0,1.6fr)_minmax(0,1fr)_7rem_6rem]'
          : 'lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_minmax(0,1fr)_7rem_6rem]'
      }`}
    >
      {gunlu && (
        <span className="col-span-2 lg:col-span-1 text-xs sm:text-sm font-semibold text-teal-700 tabular-nums">{gunAdi(islemGunu(kayit))}</span>
      )}
      <HastaAdi
        hasta={kayit.hasta}
        onOpenPatient={onOpenPatient}
        className="min-w-0 truncate min-h-11 -my-2.5 sm:min-h-0 sm:my-0 text-sm sm:text-[0.9375rem] font-bold text-slate-900"
      />
      <span className="order-3 lg:order-none min-w-0 flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-slate-700">
        <span className="font-semibold">{kayit.islem}</span>
        {kayit.disNo && (
          <span className="px-1.5 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-600">Diş: {formatDisNoFdi(kayit.disNo)}</span>
        )}
      </span>
      <span className="order-5 lg:order-none col-span-2 lg:col-span-1 min-w-0">
        <DoctorBadge doktorId={kayit.doktorId} doctors={doctors} size="md" />
      </span>
      <span className="order-4 lg:order-none text-xs sm:text-sm text-slate-500 tabular-nums whitespace-nowrap text-right">
        {kayit.adet} × {tutar(kayit.birimPrim)}
      </span>
      <span className="order-2 lg:order-none text-sm sm:text-base font-extrabold text-emerald-700 tabular-nums whitespace-nowrap text-right">
        {tutar(kayit.toplamPrim)}
      </span>
    </li>
  );
}

/**
 * Finans > Primler: ayın prim getiren işlemleri.
 *  gorunum: { ay, hekim, alan, yon }; ay boşsa içinde bulunulan ay. App'te durur ki hasta kartından dönünce aynı liste açık kalsın.
 */
export default function PrimlerTab({ gorunum, onGorunum, doctors, onOpenPatient }) {
  const [kayitlar, setKayitlar] = useState(null);
  const [hata, setHata] = useState(false);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [gizli, gizliDegistir] = useTutarGizli();
  const istekRef = useRef(0);
  const tutar = tutarYaz(gizli);
  const buAy = toIsoDateLocal(new Date()).slice(0, 7);
  const { hekim, alan, yon } = gorunum;
  const ay = gorunum.ay || buAy;

  const yukle = useCallback(async () => {
    const istek = (istekRef.current += 1);
    setYukleniyor(true);
    try {
      const liste = await getPrimKayitlari();
      if (istek !== istekRef.current) return;
      setKayitlar(liste);
      setHata(false);
    } catch {
      if (istek === istekRef.current) setHata(true);
    } finally {
      if (istek === istekRef.current) setYukleniyor(false);
    }
  }, []);
  useEffect(() => {
    yukle();
    return () => {
      istekRef.current += 1;
    };
  }, [yukle]);

  const ozet = useMemo(() => primOzeti(kayitlar || [], ay, { hekim, alan, yon }), [kayitlar, ay, hekim, alan, yon]);
  const sonAy = useMemo(() => sonPrimAyi(kayitlar || []), [kayitlar]);

  const degistir = (yeni) => onGorunum({ ...gorunum, ...yeni });
  const ayaGit = (yeni) => degistir({ ay: yeni === buAy ? '' : yeni });
  const hekimAdi = (id) => (id === HEKIMSIZ ? 'Hekim atanmamış' : formatDoctorName(doctors.find((d) => d.id === id)));
  const satir = (k, gunlu) => (
    <PrimSatiri key={k.id} kayit={k} gunlu={gunlu} doctors={doctors} tutar={tutar} onOpenPatient={onOpenPatient} />
  );

  return (
    <div className="space-y-3">
      <Kart>
        <div className="px-2 sm:px-5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <AyGezgini ay={ay} buAy={buAy} sonAy={sonAy} onAy={ayaGit} />
          <div className="shrink-0 flex items-center gap-1">
            <TutarGozu gizli={gizli} onToggle={gizliDegistir} className="w-11 h-11 sm:w-8 sm:h-8" />
            <button type="button" onClick={yukle} disabled={yukleniyor} aria-label="Primleri yenile" title="Yenile" className={IKON_DUGME}>
              <RefreshCw className={`w-4 h-4 ${yukleniyor ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </div>
        </div>

        {kayitlar && (
          <div className="p-4 sm:p-5">
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums leading-tight">{tutar(ozet.toplam)}</div>
            <p className="mt-1 text-xs sm:text-sm font-medium text-slate-600 tabular-nums">
              {ozet.adet > 0 ? `${ozet.adet} primli işlem` : 'Primli işlem yok'}
              {hekim && ` · ${hekimAdi(hekim)}`}
            </p>
            {ozet.hekimler.length > 0 && (
              <div role="group" aria-label="Hekim" className="mt-2.5 flex flex-wrap gap-1.5">
                {[{ doktorId: '', ad: 'Tümü', ...ozet.tumu }, ...ozet.hekimler.map((h) => ({ ...h, ad: hekimAdi(h.doktorId) }))].map((h) => (
                  <button
                    key={h.doktorId}
                    type="button"
                    aria-pressed={hekim === h.doktorId}
                    onClick={() => degistir({ hekim: h.doktorId })}
                    className={`${SECENEK} ${secenekRengi(hekim === h.doktorId)}`}
                  >
                    {h.ad} · {tutar(h.toplam)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </Kart>

      {hata && (
        <div role="alert" className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-rose-800">
          Primler yüklenemedi. Yenile düğmesiyle tekrar deneyin.
          <button type="button" onClick={yukle} disabled={yukleniyor} className={DUGME_SADE}>
            Tekrar Dene
          </button>
        </div>
      )}

      {!kayitlar ? (
        !hata && <p className="py-10 text-center text-sm text-slate-600">Primler yükleniyor...</p>
      ) : (
        <Kart>
          {ozet.liste.length === 0 ? (
            <div className="px-4 py-10 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-700">
                {ayAdi(ay)} ayında {hekim ? `${hekimAdi(hekim)} için ` : ''}prim getiren işlem yok.
              </p>
              {sonAy && sonAy !== ay && (
                <button type="button" onClick={() => ayaGit(sonAy)} className={DUGME_SADE}>
                  Primi olan son aya git ({ayAdi(sonAy)})
                </button>
              )}
            </div>
          ) : (
            <>
              <div role="group" aria-label="Sıralama" className="px-4 sm:px-5 py-2 border-b border-slate-200 flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-500 mr-1">Sırala</span>
                {SIRALAMALAR.map((s) => {
                  const secili = alan === s.alan;
                  const Ok = yon === 'artan' ? ArrowUp : ArrowDown;
                  return (
                    <button
                      key={s.alan}
                      type="button"
                      aria-pressed={secili}
                      title={secili ? 'Yönü değiştir' : undefined}
                      onClick={() => degistir({ alan: s.alan, yon: secili && yon === 'azalan' ? 'artan' : 'azalan' })}
                      className={`${SECENEK} ${secenekRengi(secili)}`}
                    >
                      {secili ? `${s.ad}: ${s[yon]}` : s.ad}
                      {secili && <Ok className="w-3.5 h-3.5" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
              {alan === 'prim' ? (
                <ul className="divide-y divide-slate-100">{ozet.liste.map((k) => satir(k, true))}</ul>
              ) : (
                ozet.gruplar.map((g) => (
                  <section key={g.gun} className="group/gun">
                    <div className="px-4 sm:px-5 py-2 bg-slate-50 border-y group-first/gun:border-t-0 border-slate-200 flex items-center justify-between gap-2">
                      <h3 className="text-xs sm:text-sm font-bold text-slate-700">{gunAdi(g.gun)}</h3>
                      <span className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">{tutar(g.toplam)}</span>
                    </div>
                    <ul className="divide-y divide-slate-100">{g.kayitlar.map((k) => satir(k, false))}</ul>
                  </section>
                ))
              )}
            </>
          )}
        </Kart>
      )}
      {ozet.belirsiz.adet > 0 && (
        <p className="px-1 text-xs text-slate-500">
          Tarihi belirsiz {ozet.belirsiz.adet} kayıtta {tutar(ozet.belirsiz.toplam)} prim var; hiçbir ayın toplamına girmez.
        </p>
      )}
    </div>
  );
}
