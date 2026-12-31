import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { getUzmanDokumu } from '../lib/api';
import { gunAdi, haftaGunu } from '../lib/primListesi';
import { haftaBasi, haftaBasligi, sonUzmanHaftasi, uzmanHaftasi } from '../lib/uzmanHaftasi';
import { formatDisNoFdi, formatDoctorName, isUzmanHekim, toIsoDateLocal } from '../lib/utils';
import { IKON_DUGME } from './AyGezgini';
import { Cip, DUGME_SADE, HastaAdi, Kart, SERIT } from './BugunOrtak';
import HaftaGezgini from './HaftaGezgini';
import { TutarGozu, tutarYaz, useTutarGizli } from './OzetSeridi';

const RENKLER = {
  orto: { ad: 'Ortodonti', serit: 'bg-violet-600', rozet: 'bg-violet-50 border-violet-200 text-violet-800', sayi: 'text-violet-700' },
  cerrahi: { ad: 'Cerrahi', serit: 'bg-indigo-600', rozet: 'bg-indigo-50 border-indigo-200 text-indigo-800', sayi: 'text-indigo-700' },
  diger: { ad: '', serit: 'bg-teal-600', rozet: 'bg-teal-50 border-teal-200 text-teal-800', sayi: 'text-teal-700' },
};
const renkSec = (u) =>
  u.orto ? RENKLER.orto : /cerrah/i.test(u.doktor.uzmanlik || '') ? RENKLER.cerrahi : { ...RENKLER.diger, ad: u.doktor.uzmanlik };

const ALT_BASLIK = 'text-xs sm:text-sm font-semibold';
const HASTA_ADI = 'min-w-0 min-h-11 -my-2.5 sm:min-h-0 sm:my-0 text-sm font-bold text-slate-900';

/** Tek gün: "Cumartesi, 3 Ocak" · birden çok gün: "Cuma, Cumartesi" */
function gunMetni(gunler) {
  if (gunler.length !== 1) return gunler.map((g) => haftaGunu(g.gun)).join(', ');
  const [gun, ay, haftaninGunu] = gunAdi(gunler[0].gun).split(' ');
  return `${haftaninGunu}, ${gun} ${ay}`;
}

function Katlanan({ baslik, children }) {
  const [acik, setAcik] = useState(false);
  return (
    <div className="border-t border-slate-200">
      <button type="button" aria-expanded={acik} onClick={() => setAcik((v) => !v)} className={SERIT}>
        <span className="tabular-nums">{baslik}</span>
        <span className="shrink-0 text-xs">{acik ? 'Gizle ▴' : 'Göster ▾'}</span>
      </button>
      {acik && <div className="border-t border-slate-200">{children}</div>}
    </div>
  );
}

const GunBasligi = ({ gun, sag }) => (
  <div className="px-4 sm:px-5 py-1.5 bg-slate-50 border-y group-first/gun:border-t-0 border-slate-200 flex items-center justify-between gap-2 text-xs sm:text-sm font-bold text-slate-700">
    <h4>{gunAdi(gun)}</h4>
    {sag && <span className="text-slate-900 tabular-nums whitespace-nowrap">{sag}</span>}
  </div>
);

function UzmanKarti({ uzman, buHaftaMi, tutar, onOpenPatient }) {
  const { doktor, orto, isler, islemSayisi, hastaSayisi, gunler, tahsilat, odemeSayisi, yontemler, odemeGunleri } = uzman;
  const renk = renkSec(uzman);
  const bos = islemSayisi === 0;
  const haftada = buHaftaMi ? 'Bu hafta' : 'Bu haftada';
  return (
    <Kart>
      <div className={`h-1 ${renk.serit}`} aria-hidden="true" />
      <div className="px-4 sm:px-5 py-3 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base sm:text-lg font-bold text-slate-900">{formatDoctorName(doktor)}</h3>
          <span className={`px-2 py-0.5 rounded-md border text-xs font-semibold ${renk.rozet}`}>{renk.ad}</span>
        </div>
        {!bos && (
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 tabular-nums">
            {gunMetni(gunler)} · {hastaSayisi} hasta · {islemSayisi} işlem
          </p>
        )}
      </div>

      {orto && !(bos && odemeSayisi === 0) && (
        <div className="px-4 sm:px-5 py-3.5 bg-violet-50/70 border-b border-violet-100">
          <div className={`${ALT_BASLIK} text-violet-800`}>Haftalık Orto Tahsilatı</div>
          <div className="mt-0.5 text-2xl sm:text-3xl font-extrabold text-emerald-700 tabular-nums leading-tight">{tutar(tahsilat)}</div>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 tabular-nums">
            {odemeSayisi > 0
              ? [`${odemeSayisi} tahsilat`, ...yontemler.map((y) => `${y.yontem} ${tutar(y.toplam)}`)].join(' · ')
              : `${haftada} orto ödemesi alınmadı`}
          </p>
        </div>
      )}

      <div className="px-4 sm:px-5 py-3">
        {bos ? (
          <p className="py-3 text-sm text-slate-600">
            {haftada} kayıtlı işlem{orto && odemeSayisi === 0 ? ' ve orto ödemesi' : ''} yok.
          </p>
        ) : (
          <>
            {orto && <div className={`${ALT_BASLIK} text-slate-600`}>Yapılan İşler</div>}
            <ul className="divide-y divide-slate-100">
              {isler.map((i) => (
                <li key={i.ad} className="grid grid-cols-[2.75rem_minmax(0,1fr)] items-baseline gap-2.5 py-1.5">
                  <span className={`text-xl sm:text-2xl font-extrabold tabular-nums leading-none text-right ${renk.sayi}`}>{i.adet}</span>
                  <span className="text-sm sm:text-[0.9375rem] font-semibold text-slate-900 leading-snug">{i.ad}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {!bos && (
        <Katlanan baslik={`Hasta ayrıntıları · ${hastaSayisi} hasta (${islemSayisi} işlem)`}>
          {gunler.map((g) => (
            <section key={g.gun} className="group/gun">
              {gunler.length > 1 && <GunBasligi gun={g.gun} />}
              <ul className="divide-y divide-slate-100">
                {g.hastalar.map((h) => (
                  <li key={h.hasta} className="px-4 sm:px-5 py-2.5">
                    <HastaAdi hasta={h.hasta} onOpenPatient={onOpenPatient} className={HASTA_ADI} />
                    <ul className="mt-1 space-y-1">
                      {h.kayitlar.map((k) => (
                        <li key={k.id} className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-slate-700">
                          <span>{k.islem}</span>
                          {k.disNo && <Cip>Diş: {formatDisNoFdi(k.disNo)}</Cip>}
                          {k.adet > 1 && <b className="tabular-nums text-slate-900">×{k.adet}</b>}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </Katlanan>
      )}

      {odemeSayisi > 0 && (
        <Katlanan baslik={`Orto ödemeleri · ${odemeSayisi} tahsilat`}>
          {odemeGunleri.map((g) => (
            <section key={g.gun} className="group/gun">
              {odemeGunleri.length > 1 && <GunBasligi gun={g.gun} sag={tutar(g.toplam)} />}
              <ul className="divide-y divide-slate-100">
                {g.odemeler.map((o) => (
                  <li key={o.id} className="px-4 sm:px-5 py-2.5 flex items-center justify-between gap-3">
                    <span className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <HastaAdi hasta={o.hasta} onOpenPatient={onOpenPatient} className={HASTA_ADI} />
                      <Cip>{o.odemeYontemi}</Cip>
                    </span>
                    <b className="shrink-0 text-sm font-bold text-emerald-700 tabular-nums">{tutar(o.tutar)}</b>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </Katlanan>
      )}
    </Kart>
  );
}

/**
 * Finans > Uzmanlar: haftada bir gelen uzman hekimlerin o hafta yaptığı iş (prim hesabı yok) ve alınan orto ödemesi.
 * hafta: pazartesi günü, '' = içinde bulunulan hafta. App'te durur ki hasta kartından dönünce aynı hafta açık kalsın.
 */
export default function UzmanlarTab({ hafta: secilen, onHafta, doctors, refreshKey, onOpenPatient }) {
  const [veri, setVeri] = useState(null);
  const [hata, setHata] = useState(false);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [gizli, gizliDegistir] = useTutarGizli();
  const istekRef = useRef(0);
  const tutar = tutarYaz(gizli);
  const buHafta = haftaBasi(toIsoDateLocal(new Date()));
  const hafta = secilen || buHafta;
  const uzmanIdleri = doctors.filter(isUzmanHekim).map((d) => d.id).join(',');

  const yukle = useCallback(async () => {
    const istek = (istekRef.current += 1);
    setYukleniyor(true);
    try {
      const sonuc = uzmanIdleri ? await getUzmanDokumu(uzmanIdleri.split(',')) : { kayitlar: [], odemeler: [] };
      if (istek !== istekRef.current) return;
      setVeri(sonuc);
      setHata(false);
    } catch {
      if (istek === istekRef.current) setHata(true);
    } finally {
      if (istek === istekRef.current) setYukleniyor(false);
    }
  }, [uzmanIdleri]);
  useEffect(() => {
    yukle();
    return () => {
      istekRef.current += 1;
    };
  }, [yukle, refreshKey]);

  const uzmanlar = useMemo(() => uzmanHaftasi({ doctors, ...veri, hafta }), [doctors, veri, hafta]);
  const sonHafta = useMemo(() => sonUzmanHaftasi({ doctors, ...veri }), [doctors, veri]);
  const haftayaGit = (yeni) => onHafta(yeni === buHafta ? '' : yeni);
  const haftaBos = uzmanlar.every((u) => u.islemSayisi === 0 && u.odemeSayisi === 0);

  return (
    <div className="space-y-3">
      <Kart>
        <div className="px-2 sm:px-5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
          <HaftaGezgini hafta={hafta} buHafta={buHafta} sonHafta={sonHafta} onHafta={haftayaGit} />
          <div className="shrink-0 ml-auto sm:ml-0 flex items-center gap-1">
            <TutarGozu gizli={gizli} onToggle={gizliDegistir} className="w-11 h-11 sm:w-8 sm:h-8" />
            <button type="button" onClick={yukle} disabled={yukleniyor} aria-label="Uzman dökümünü yenile" title="Yenile" className={IKON_DUGME}>
              <RefreshCw className={`w-4 h-4 ${yukleniyor ? 'animate-spin' : ''}`} aria-hidden="true" />
            </button>
          </div>
        </div>
      </Kart>

      {hata && (
        <div role="alert" className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-rose-800">
          Uzman verileri yüklenemedi. Yenile düğmesiyle tekrar deneyin.
          <button type="button" onClick={yukle} disabled={yukleniyor} className={DUGME_SADE}>
            Tekrar Dene
          </button>
        </div>
      )}

      {!veri ? (
        !hata && <p className="py-10 text-center text-sm text-slate-600">Uzman verileri yükleniyor...</p>
      ) : haftaBos ? (
        <Kart>
          <div className="px-4 py-10 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-700">
              {!uzmanIdleri
                ? 'Sistemde uzman hekim tanımlı değil.'
                : `${hafta === buHafta ? 'Bu hafta için' : `${haftaBasligi(hafta)} haftasında`} uzman işlemi veya orto ödemesi kaydı yok.`}
            </p>
            {sonHafta && sonHafta !== hafta && (
              <button type="button" onClick={() => haftayaGit(sonHafta)} className={DUGME_SADE}>
                Kayıtlı son haftaya git ({haftaBasligi(sonHafta)})
              </button>
            )}
          </div>
        </Kart>
      ) : (
        <div className={`grid grid-cols-1 gap-3 sm:gap-4 items-start ${uzmanlar.length > 1 ? 'lg:grid-cols-2' : ''}`}>
          {uzmanlar.map((u) => (
            <UzmanKarti key={`${u.doktor.id}-${hafta}`} uzman={u} buHaftaMi={hafta === buHafta} tutar={tutar} onOpenPatient={onOpenPatient} />
          ))}
        </div>
      )}
    </div>
  );
}
