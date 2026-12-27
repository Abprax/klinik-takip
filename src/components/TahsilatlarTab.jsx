import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, RefreshCw } from 'lucide-react';
import { getTahsilatlar } from '../lib/api';
import { formatPaymentDateLabel, isApproxPaymentDate } from '../lib/paymentCard';
import { ayAdi, ayKaydir, ayOzeti, gunBasligi, son12Ay, sonTahsilatAyi } from '../lib/tahsilat';
import { toIsoDateLocal } from '../lib/utils';
import { Cip, DUGME_SADE, DUGME_TEAL, HastaAdi, Kart } from './BugunOrtak';
import { TutarGozu, tutarYaz, useTutarGizli } from './OzetSeridi';

const IKON_DUGME =
  'inline-flex items-center justify-center shrink-0 w-11 h-11 sm:w-8 sm:h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 transition';
const YONTEM = 'inline-flex items-center gap-1 min-h-11 sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-lg border text-xs font-semibold tabular-nums transition';

/** Son 12 ay; çubuğa basınca o aya gidilir */
function AyCubuklari({ aylar, seciliAy, onAy, tutar }) {
  const enCok = Math.max(...aylar.map((a) => a.toplam));
  return (
    <div className="border-t border-slate-100 pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
      <div className="text-xs font-semibold text-slate-500 mb-2">Son 12 ay</div>
      <div className="grid grid-cols-12 gap-1 sm:gap-1.5 items-end">
        {aylar.map(({ ay, toplam, adet }) => {
          const secili = ay === seciliAy;
          const etiket = `${ayAdi(ay)}: ${tutar(toplam)} (${adet} tahsilat)`;
          const renk = secili ? 'bg-teal-700' : 'bg-teal-200 group-hover:bg-teal-300';
          return (
            <button
              key={ay}
              type="button"
              onClick={() => onAy(ay)}
              aria-pressed={secili}
              aria-label={etiket}
              title={etiket}
              className="group min-w-0 flex flex-col items-center justify-end gap-1 min-h-11 pt-1 rounded-lg hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-500/30 transition"
            >
              <span className="w-full h-12 sm:h-14 flex items-end justify-center px-0.5">
                <span
                  className={`w-full max-w-[1.25rem] ${toplam > 0 ? `rounded-t-md ${renk}` : `rounded-full ${secili ? 'bg-teal-700' : 'bg-slate-200'}`}`}
                  style={{ height: toplam > 0 ? `${Math.max(8, (toplam / enCok) * 100)}%` : 3 }}
                />
              </span>
              <span className={`text-[0.6875rem] sm:text-xs tracking-tight ${secili ? 'font-bold text-teal-700' : 'font-medium text-slate-500'}`}>
                {ayAdi(ay).slice(0, 3)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function OdemeSatiri({ odeme, tutar, onOpenPatient }) {
  return (
    <li className="px-4 sm:px-5 py-2.5 hover:bg-slate-50/80 transition grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(11rem,1.4fr)_minmax(0,1.6fr)_6.5rem_minmax(6.5rem,auto)] items-center gap-x-3 gap-y-1">
      <span className="min-w-0 flex items-center gap-2">
        <HastaAdi
          hasta={odeme.hasta}
          onOpenPatient={onOpenPatient}
          className="min-w-0 truncate min-h-11 -my-2.5 sm:min-h-0 sm:my-0 text-sm sm:text-[0.9375rem] font-bold text-slate-900"
        />
        {odeme.ortoTur === 'orto' && (
          <span className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded-md bg-violet-50 border border-violet-200 text-violet-800 text-xs font-semibold whitespace-nowrap">
            Orto
          </span>
        )}
      </span>
      <span className="order-3 sm:order-none min-w-0 flex flex-wrap sm:flex-nowrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-slate-600">
        {isApproxPaymentDate(odeme) && <Cip renk="sari">~ {formatPaymentDateLabel(odeme)}</Cip>}
        <span className="truncate" title={odeme.aciklama}>
          {odeme.aciklama}
        </span>
      </span>
      <span className="order-4 sm:order-none flex justify-end sm:justify-start">
        <Cip>{odeme.odemeYontemi}</Cip>
      </span>
      <span className="text-sm sm:text-base font-extrabold text-emerald-700 tabular-nums whitespace-nowrap text-right">{tutar(odeme.tutar)}</span>
    </li>
  );
}

/**
 * Finans > Tahsilatlar: alınan ödemeler ay ay.
 *  ay: "2026-12"; boşsa içinde bulunulan ay. App'te durur ki hasta kartından dönünce aynı ay açık kalsın.
 */
export default function TahsilatlarTab({ ay: seciliAy, onAy, onOdemeAl, onOpenPatient }) {
  const [odemeler, setOdemeler] = useState(null);
  const [hata, setHata] = useState(false);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [secilenYontem, setYontem] = useState('');
  const [gizli, gizliDegistir] = useTutarGizli();
  const istekRef = useRef(0);
  const tutar = tutarYaz(gizli);
  const todayIso = toIsoDateLocal(new Date());
  const buAy = todayIso.slice(0, 7);
  const ay = seciliAy || buAy;

  const yukle = useCallback(async () => {
    const istek = (istekRef.current += 1);
    setYukleniyor(true);
    try {
      const liste = await getTahsilatlar();
      if (istek !== istekRef.current) return;
      setOdemeler(liste);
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

  const aylar = useMemo(() => son12Ay(odemeler || [], ay, buAy), [odemeler, ay, buAy]);
  const sonAy = useMemo(() => sonTahsilatAyi(odemeler || []), [odemeler]);
  const tumu = useMemo(() => ayOzeti(odemeler || [], ay), [odemeler, ay]);
  // Seçilen yöntem bu ayda yoksa (ay değişti ya da ödeme düzeltildi) süzgeç kalkar
  const yontem = tumu.yontemler.length > 1 && tumu.yontemler.some((y) => y.yontem === secilenYontem) ? secilenYontem : '';
  const { gruplar } = useMemo(() => ayOzeti(odemeler || [], ay, yontem), [odemeler, ay, yontem]);

  const ayaGit = (yeni) => {
    setYontem('');
    onAy(yeni === buAy ? '' : yeni);
  };

  return (
    <div className="space-y-3">
      <Kart>
        <div className="px-2 sm:px-5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="min-w-0 flex flex-wrap items-center gap-1">
            <button type="button" onClick={() => ayaGit(ayKaydir(ay, -1))} aria-label="Önceki ay" title="Önceki ay" className={IKON_DUGME}>
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <h2 aria-live="polite" className="min-w-[7.5rem] sm:min-w-[8.5rem] text-center text-base sm:text-lg font-bold text-slate-900 tabular-nums">
              {ayAdi(ay)}
            </h2>
            <button
              type="button"
              onClick={() => ayaGit(ayKaydir(ay, 1))}
              disabled={ay >= buAy && ay >= sonAy}
              aria-label="Sonraki ay"
              title="Sonraki ay"
              className={IKON_DUGME}
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
            {ay !== buAy && (
              <button type="button" onClick={() => ayaGit(buAy)} className={DUGME_TEAL}>
                Bu Ay
              </button>
            )}
          </div>
          <div className="shrink-0 flex items-center gap-1">
            <TutarGozu gizli={gizli} onToggle={gizliDegistir} className="w-11 h-11 sm:w-8 sm:h-8" />
            <button type="button" onClick={yukle} disabled={yukleniyor} aria-label="Tahsilatları yenile" title="Yenile" className={IKON_DUGME}>
              <RefreshCw className={`w-4 h-4 ${yukleniyor ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </div>
        </div>

        {odemeler && (
          <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-4 lg:gap-6 items-end">
            <div>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums leading-tight">{tutar(tumu.toplam)}</div>
              <p className="mt-1 text-xs sm:text-sm font-medium text-slate-600 tabular-nums">
                {tumu.adet > 0 ? `${tumu.adet} tahsilat` : 'Kayıt yok'}
                {tumu.orto > 0 && ` · Orto: ${tutar(tumu.orto)}`}
              </p>
              {tumu.yontemler.length === 1 && (
                <p className="mt-2 text-xs sm:text-sm font-semibold text-slate-700 tabular-nums">
                  {tumu.yontemler[0].yontem}: {tutar(tumu.toplam)} ({tumu.adet})
                </p>
              )}
              {tumu.yontemler.length > 1 && (
                <div role="group" aria-label="Ödeme yöntemi" className="mt-2.5 flex flex-wrap gap-1.5">
                  {[{ yontem: '', ad: `Tümü (${tumu.adet})` }, ...tumu.yontemler.map((y) => ({ ...y, ad: `${y.yontem} · ${tutar(y.toplam)}` }))].map((y) => (
                    <button
                      key={y.yontem}
                      type="button"
                      aria-pressed={yontem === y.yontem}
                      onClick={() => setYontem(y.yontem)}
                      className={`${YONTEM} ${
                        yontem === y.yontem ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      {y.ad}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {sonAy && <AyCubuklari aylar={aylar} seciliAy={ay} onAy={ayaGit} tutar={tutar} />}
          </div>
        )}
      </Kart>

      {hata && (
        <div role="alert" className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-rose-800">
          Tahsilatlar yüklenemedi. Yenile düğmesiyle tekrar deneyin.
          <button type="button" onClick={yukle} disabled={yukleniyor} className={DUGME_SADE}>
            Tekrar Dene
          </button>
        </div>
      )}

      {!odemeler ? (
        !hata && <p className="py-10 text-center text-sm text-slate-600">Tahsilatlar yükleniyor...</p>
      ) : (
        <Kart>
          {gruplar.length === 0 ? (
            <div className="px-4 py-10 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-700">
                {sonAy ? `${ayAdi(ay)} ayında tahsilat kaydı yok.` : 'Henüz tahsilat kaydı bulunmuyor.'}
              </p>
              {!sonAy && (
                <p className="text-xs sm:text-sm text-slate-500">
                  Ödeme Al düğmesiyle bir hastanın ödeme kartına gidip ilk tahsilatı ekleyebilirsiniz.
                </p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2">
                {sonAy && (
                  <button type="button" onClick={() => ayaGit(sonAy)} className={DUGME_SADE}>
                    Ödemesi olan son aya git ({ayAdi(sonAy)})
                  </button>
                )}
                <button type="button" onClick={onOdemeAl} className={DUGME_TEAL}>
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Ödeme Al
                </button>
              </div>
            </div>
          ) : (
            gruplar.map((g) => (
              <section key={g.gun} className="group/gun">
                <div className="px-4 sm:px-5 py-2 bg-slate-50 border-y group-first/gun:border-t-0 border-slate-200 flex items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-700">{gunBasligi(g.gun, todayIso)}</h3>
                  <span className="text-xs sm:text-sm font-bold text-slate-900 tabular-nums whitespace-nowrap">{tutar(g.toplam)}</span>
                </div>
                <ul className="divide-y divide-slate-100">
                  {g.odemeler.map((p) => (
                    <OdemeSatiri key={p.id} odeme={p} tutar={tutar} onOpenPatient={onOpenPatient} />
                  ))}
                </ul>
              </section>
            ))
          )}
        </Kart>
      )}
      {odemeler && tumu.devirAdet > 0 && (
        <p className="px-1 text-xs text-slate-500">
          Bu ayda sistemden önce ödenen {tumu.devirAdet} devir kaydı tahsilat toplamına dahil edilmedi.
        </p>
      )}
    </div>
  );
}
