import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Download, Pencil, RefreshCw, X } from 'lucide-react';
import { getPrimKayitlari, primsizYap, setPrimKontrol } from '../lib/api';
import { exportWorkbookToExcel } from '../lib/excelExport';
import { gunAdi, HEKIMSIZ, islemGunu, primExcelSayfalari, primOzeti, sonPrimAyi } from '../lib/primListesi';
import { ayAdi } from '../lib/tahsilat';
import { formatDisNoFdi, formatDoctorName, toIsoDateLocal } from '../lib/utils';
import AyGezgini, { IKON_DUGME } from './AyGezgini';
import { DUGME, DUGME_SADE, DUGME_TEAL, HastaAdi, Kart } from './BugunOrtak';
import { DoctorBadge } from './DoctorSelect';
import { TutarGozu, tutarYaz, useTutarGizli } from './OzetSeridi';
import { ConfirmModal } from './SharedUI';

const SECENEK =
  'inline-flex items-center gap-1 min-h-11 sm:min-h-0 px-2.5 py-1.5 sm:py-1 rounded-lg border text-xs font-semibold tabular-nums transition';
const secenekRengi = (secili) =>
  secili ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700';

const SIRALAMALAR = [
  { alan: 'tarih', ad: 'Tarih', azalan: 'yeniden eskiye', artan: 'eskiden yeniye' },
  { alan: 'prim', ad: 'Prim', azalan: 'büyükten küçüğe', artan: 'küçükten büyüğe' },
];

const ISARET_DUGME =
  'inline-flex items-center justify-center w-11 h-11 sm:w-8 sm:h-8 rounded-lg border disabled:opacity-50 transition';
const ISARETLER = [
  { durum: 'dogru', ad: 'Doğru', Icon: Check, renk: 'border-emerald-600 bg-emerald-600 text-white' },
  { durum: 'yanlis', ad: 'Yanlış', Icon: X, renk: 'border-rose-600 bg-rose-600 text-white' },
];

/** gunlu: gün başlığı yoksa işlemin günü satırın kendisinde yazar */
function PrimSatiri({ kayit, gunlu, doctors, tutar, bekliyor, onIsaretle, onEditRecord, onOpenPatient }) {
  const yanlis = kayit.kontrol === 'yanlis';
  return (
    <li
      className={`px-4 sm:px-5 py-2.5 transition grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 ${yanlis ? 'bg-rose-50' : 'hover:bg-slate-50/80'} ${
        gunlu
          ? 'lg:grid-cols-[9.5rem_minmax(0,1.2fr)_minmax(0,1.5fr)_minmax(0,1fr)_6.5rem_5.5rem_6.5rem]'
          : 'lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.5fr)_minmax(0,1fr)_6.5rem_5.5rem_6.5rem]'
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
      <span className="order-5 lg:order-none col-span-2 flex items-center justify-between gap-2 lg:contents">
        <span className="min-w-0">
          <DoctorBadge doktorId={kayit.doktorId} doctors={doctors} size="md" />
        </span>
        <span className="shrink-0 flex items-center justify-end gap-1 lg:order-last">
          {ISARETLER.map(({ durum, ad, Icon, renk }) => {
            const secili = kayit.kontrol === durum;
            return (
              <button
                key={durum}
                type="button"
                disabled={bekliyor}
                aria-pressed={secili}
                aria-label={`${ad}: ${kayit.hasta}, ${kayit.islem}`}
                title={secili ? 'İşareti kaldır' : ad}
                onClick={() => onIsaretle(kayit, secili ? '' : durum)}
                className={`${ISARET_DUGME} ${secili ? renk : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-500'}`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onEditRecord(kayit)}
            aria-label={`Kaydı düzenle: ${kayit.hasta}, ${kayit.islem}`}
            title="Kaydı düzenle"
            className={`${ISARET_DUGME} border-transparent text-slate-400 hover:text-teal-700 hover:bg-teal-50`}
          >
            <Pencil className="w-4 h-4" aria-hidden="true" />
          </button>
        </span>
      </span>
      <span className="order-4 lg:order-none text-xs sm:text-sm text-slate-500 tabular-nums whitespace-nowrap text-right">
        {kayit.adet} × {tutar(kayit.birimPrim)}
      </span>
      <span className={`order-2 lg:order-none text-sm sm:text-base font-extrabold tabular-nums whitespace-nowrap text-right ${yanlis ? 'text-rose-700 line-through' : 'text-emerald-700'}`}>
        {tutar(kayit.toplamPrim)}
      </span>
    </li>
  );
}

/**
 * Finans > Primler: ayın prim getiren işlemleri.
 *  gorunum: { ay, hekim, alan, yon }; ay boşsa içinde bulunulan ay. App'te durur ki hasta kartından dönünce aynı liste açık kalsın.
 *  refreshKey: kayıt başka bir pencerede değişince artar, liste yeniden okunur.
 *  Doğru / yanlış işareti tutarı değiştirmez; yanlışlar ayrı bir onayla primsiz yapılır.
 */
export default function PrimlerTab({ gorunum, onGorunum, doctors, refreshKey, onOpenPatient, onEditRecord, onDegisti, showToast }) {
  const [kayitlar, setKayitlar] = useState(null);
  const [hata, setHata] = useState(false);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [bekleyenler, setBekleyenler] = useState([]); // işareti kaydedilmekte olan kayıtlar
  const [onayAcik, setOnayAcik] = useState(false);
  const [calisiyor, setCalisiyor] = useState(false);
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
  }, [yukle, refreshKey]);

  const ozet = useMemo(() => primOzeti(kayitlar || [], ay, { hekim, alan, yon }), [kayitlar, ay, hekim, alan, yon]);
  const sonAy = useMemo(() => sonPrimAyi(kayitlar || []), [kayitlar]);

  const degistir = (yeni) => onGorunum({ ...gorunum, ...yeni });
  const ayaGit = (yeni) => degistir({ ay: yeni === buAy ? '' : yeni });
  const hekimAdi = (id) => (id === HEKIMSIZ ? 'Hekim atanmamış' : formatDoctorName(doctors.find((d) => d.id === id)));

  const isaretle = async (kayit, kontrol) => {
    const yaz = (deger) => setKayitlar((liste) => liste.map((k) => (k.id === kayit.id ? { ...k, kontrol: deger } : k)));
    setBekleyenler((b) => [...b, kayit.id]);
    yaz(kontrol);
    try {
      await setPrimKontrol(kayit, kontrol);
    } catch (err) {
      yaz(kayit.kontrol);
      showToast(err?.message || 'İşaret kaydedilemedi.', 'error');
    } finally {
      setBekleyenler((b) => b.filter((id) => id !== kayit.id));
    }
  };

  const yanlislariPrimsizYap = async () => {
    setOnayAcik(false);
    setCalisiyor(true);
    try {
      const { adet, atlanan } = await primsizYap(ozet.liste.filter((k) => k.kontrol === 'yanlis'));
      showToast(
        `${adet} işlem primsiz yapıldı.${atlanan > 0 ? ` ${atlanan} kayıt bu sırada değiştiği için atlandı.` : ''}`,
        atlanan > 0 ? 'error' : 'success'
      );
    } catch (err) {
      showToast(err?.message || 'Primler sıfırlanamadı.', 'error');
    } finally {
      // Yarıda kalsa da sıfırlananlar listeden düşsün
      await Promise.all([yukle(), onDegisti()]);
      setCalisiyor(false);
    }
  };

  const excelIndir = async () => {
    try {
      const ad = ['Primler', ayAdi(ay), hekim && hekimAdi(hekim)].filter(Boolean).join('_').replace(/[\s.]+/g, '_');
      await exportWorkbookToExcel({ fileName: `${ad}.xlsx`, sheets: primExcelSayfalari(ozet, hekimAdi) });
    } catch (err) {
      showToast(err?.message || 'Excel oluşturulamadı.', 'error');
    }
  };
  const bakilmayan = ozet.adet - ozet.dogru.adet - ozet.yanlis.adet;

  const satir = (k, gunlu) => (
    <PrimSatiri
      key={k.id}
      kayit={k}
      gunlu={gunlu}
      doctors={doctors}
      tutar={tutar}
      bekliyor={calisiyor || bekleyenler.includes(k.id)}
      onIsaretle={isaretle}
      onEditRecord={onEditRecord}
      onOpenPatient={onOpenPatient}
    />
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
            <div className="flex items-center justify-between gap-3">
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums leading-tight">{tutar(ozet.toplam)}</div>
              <button
                type="button"
                onClick={excelIndir}
                disabled={ozet.liste.length === 0}
                title="Ekrandaki listeyi Excel olarak indir"
                className={`${DUGME_TEAL} disabled:opacity-40`}
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                Excel İndir
              </button>
            </div>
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
            {bakilmayan < ozet.adet && (
              <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs sm:text-sm font-medium text-slate-600 tabular-nums">
                <p>
                  <b className="font-semibold text-emerald-700">{ozet.dogru.adet} doğru</b> ·{' '}
                  <b className="font-semibold text-rose-700">
                    {ozet.yanlis.adet} yanlış{ozet.yanlis.adet > 0 && ` (${tutar(ozet.yanlis.toplam)})`}
                  </b>{' '}
                  · {bakilmayan} bakılmadı
                  {ozet.yanlis.adet > 0 && (
                    <>
                      {' '}
                      · Yanlışlar çıkınca <b className="font-bold text-slate-900">{tutar(ozet.toplam - ozet.yanlis.toplam)}</b>
                    </>
                  )}
                </p>
                {ozet.yanlis.adet > 0 && (
                  <button
                    type="button"
                    onClick={() => setOnayAcik(true)}
                    disabled={calisiyor || bekleyenler.length > 0}
                    className={`${DUGME} border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 disabled:opacity-50`}
                  >
                    {calisiyor ? 'Sıfırlanıyor...' : `${ozet.yanlis.adet} yanlışı primsiz yap`}
                  </button>
                )}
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
      <ConfirmModal
        open={onayAcik}
        title="Yanlışları primsiz yap"
        message={`${ayAdi(ay)}${hekim ? `, ${hekimAdi(hekim)}` : ''}: yanlış işaretli ${ozet.yanlis.adet} işlemin primi (${tutar(ozet.yanlis.toplam)}) 0 ₺ olacak ve bu listeden çıkacak. İşlem kayıtları ve hasta ücretleri değişmez.`}
        confirmLabel="Primsiz Yap"
        onConfirm={yanlislariPrimsizYap}
        onCancel={() => setOnayAcik(false)}
      />
    </div>
  );
}
