import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCircle2, CornerDownLeft, Loader2, Lock, Search, X } from 'lucide-react';
import {
  EKSIK_ALANLAR,
  EKSIK_SUZGECLERI,
  alanDenetle,
  eksikAlanlar,
  eksikListesi,
  eksikSayilari,
  girisBicimle,
  girisDegeri,
} from '../lib/eksikBilgi';
import { getEksikBilgiHastalari, saveEksikBilgi } from '../lib/eksikBilgiApi';
import { todayIsoIstanbul, useRole } from '../lib/role';
import { formatDateTR } from '../lib/utils';
import { DoctorBadge } from './DoctorSelect';

const ALAN_GORUNUM = {
  protokolNo: { etiket: 'Dosya No', ornek: '0000', inputMode: 'numeric' },
  tcNo: { etiket: 'TC Kimlik', ornek: '11 hane', inputMode: 'numeric' },
  dogumTarihi: { etiket: 'Doğum Tarihi', ornek: 'GG.AA.YYYY', inputMode: 'numeric' },
  telefon: { etiket: 'Telefon', ornek: '05XX XXX XX XX', inputMode: 'tel' },
};
const SUZGEC_ETIKET = {
  tumu: 'Tümü',
  protokolNo: 'Dosya no yok',
  tcNo: 'TC yok',
  dogumTarihi: 'Doğum yok',
  telefon: 'Telefon yok',
};
const SATIR_IZGARA =
  'lg:grid lg:grid-cols-[minmax(13rem,22rem)_minmax(6rem,0.65fr)_minmax(9.5rem,1.15fr)_minmax(8rem,0.95fr)_minmax(10.5rem,1.25fr)_2.25rem] lg:gap-3 lg:items-center';

const KUTU =
  'w-full rounded-lg border px-2.5 py-1.5 text-sm tabular-nums outline-none transition read-only:cursor-not-allowed read-only:opacity-65 read-only:bg-slate-50/60';
const KUTU_BOS =
  'border-dashed border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 hover:border-teal-400 focus:border-solid focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20';
const KUTU_DOLU =
  'border-transparent bg-slate-50/80 text-slate-700 hover:bg-slate-100 hover:border-slate-200 focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20';

/** Durum + her an güncel ref: kayıtlar arka planda sürerken olaylar eski değeri görmesin. */
function useGuncelState(ilk) {
  const [deger, setDeger] = useState(ilk);
  const ref = useRef(deger);
  const guncelle = useCallback((fn) => {
    ref.current = fn(ref.current);
    setDeger(ref.current);
  }, []);
  return [deger, guncelle, ref];
}

const cikar = (nesne, anahtar) => {
  const kalan = { ...nesne };
  delete kalan[anahtar];
  return kalan;
};

/** Üst menü yapışkan ve yüksekliği değişken; arama çubuğu tam altına yapışır. */
function useBaslikYuksekligi() {
  const [yukseklik, setYukseklik] = useState(0);
  useEffect(() => {
    const baslik = document.querySelector('header');
    if (!baslik) return undefined;
    const izleyici = new ResizeObserver(() => setYukseklik(baslik.offsetHeight));
    izleyici.observe(baslik);
    return () => izleyici.disconnect();
  }, []);
  return yukseklik;
}

function SatirDurumu({ durum, tamam, duzenlenebilir, className }) {
  let simge = null;
  if (!duzenlenebilir) {
    simge = <Lock className="w-4 h-4 text-slate-400" aria-label="Sorumlu hekimi başka, düzenlenemez" />;
  } else if (durum === 'kaydediliyor') {
    simge = <Loader2 className="w-4 h-4 text-teal-600 animate-spin" aria-label="Kaydediliyor" />;
  } else if (tamam) {
    simge = <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-label="Tamamlandı" />;
  } else if (durum === 'kaydedildi') {
    simge = <Check className="w-4 h-4 text-emerald-600" aria-label="Kaydedildi" />;
  }
  return (
    <span
      title={duzenlenebilir ? undefined : 'Sorumlu hekimi başka; o hekim veya yönetici düzenleyebilir.'}
      className={`items-center justify-center min-w-4 h-5 ${className}`}
    >
      {simge}
    </span>
  );
}

const HastaSatiri = memo(function HastaSatiri({
  hasta,
  taslak,
  mesajlar,
  durum,
  hedef,
  duzenlenebilir,
  doctors,
  onYaz,
  onAlanBitti,
  onSatirBitti,
  onEnter,
  onGeriAl,
  onOpenPatient,
}) {
  const tamam = eksikAlanlar(hasta).length === 0;
  const mesajListesi = Object.values(mesajlar || {}).filter((m) => m.hata || m.uyari);
  return (
    <div
      data-satir={hasta.id}
      onBlur={(e) => {
        if (e.target.dataset.alan) onAlanBitti(hasta.id, e.target.dataset.alan);
        if (!e.currentTarget.contains(e.relatedTarget)) onSatirBitti(hasta.id);
      }}
      onKeyDown={(e) => {
        const { alan } = e.target.dataset;
        if (!alan || e.nativeEvent.isComposing) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          onEnter(hasta.id, alan, e.target);
        } else if (e.key === 'Escape') {
          onGeriAl(hasta.id);
        }
      }}
      className={`scroll-mt-[var(--ust)] px-3.5 py-3 lg:px-4 lg:py-2 transition focus-within:bg-teal-50/50 focus-within:ring-1 focus-within:ring-inset focus-within:ring-teal-200 ${
        tamam ? 'bg-emerald-50/50' : hedef ? 'bg-teal-50/35' : 'hover:bg-slate-50/70'
      }`}
    >
      <div className={`space-y-2.5 lg:space-y-0 ${SATIR_IZGARA}`}>
        <div className="flex items-start justify-between gap-2 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                tabIndex={-1}
                onClick={() => onOpenPatient(hasta)}
                title="Hasta kartını aç"
                className="text-sm font-bold text-slate-900 truncate hover:text-teal-700 hover:underline text-left"
              >
                {hasta.hastaAdi}
              </button>
              {hedef && (
                <CornerDownLeft className="hidden lg:block w-3.5 h-3.5 text-teal-600 shrink-0" aria-hidden="true" />
              )}
              {tamam && (
                <span className="bg-emerald-100 text-emerald-800 text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0">
                  Tamamlandı
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
              {hasta.sonTarih && <span className="tabular-nums">Son: {formatDateTR(hasta.sonTarih)}</span>}
              {hasta.doktorId && <DoctorBadge doktorId={hasta.doktorId} doctors={doctors} />}
            </div>
          </div>
          <SatirDurumu className="flex lg:hidden" durum={durum} tamam={tamam} duzenlenebilir={duzenlenebilir} />
        </div>

        <div className="grid grid-cols-2 gap-2 lg:contents">
          {EKSIK_ALANLAR.map(({ id: alan }) => {
            const { etiket, ornek, inputMode } = ALAN_GORUNUM[alan];
            const deger = taslak?.[alan] ?? girisDegeri(alan, hasta[alan]);
            const mesaj = mesajlar?.[alan];
            const renk = mesaj?.hata
              ? '!border-solid !border-rose-400 !bg-rose-50/40'
              : mesaj?.uyari
              ? '!border-solid !border-amber-400 !bg-amber-50/40'
              : '';
            return (
              <label key={alan} className="block min-w-0">
                <span className="lg:sr-only block text-[11px] font-semibold text-slate-500 mb-0.5">{etiket}</span>
                <input
                  type="text"
                  inputMode={inputMode}
                  autoComplete="off"
                  data-alan={alan}
                  value={deger}
                  readOnly={!duzenlenebilir}
                  placeholder={ornek}
                  aria-invalid={Boolean(mesaj?.hata)}
                  aria-describedby={mesajListesi.length > 0 ? `mesaj-${hasta.id}` : undefined}
                  onChange={(e) => onYaz(hasta.id, alan, e.target.value)}
                  className={`${KUTU} ${deger ? KUTU_DOLU : KUTU_BOS} ${renk} ${
                    durum === 'kaydediliyor' ? 'opacity-80' : ''
                  }`}
                />
              </label>
            );
          })}
        </div>

        <SatirDurumu className="hidden lg:flex" durum={durum} tamam={tamam} duzenlenebilir={duzenlenebilir} />
      </div>

      {mesajListesi.length > 0 && (
        <div id={`mesaj-${hasta.id}`} role="status" className="mt-1.5 flex flex-wrap gap-1.5">
          {mesajListesi.map((m) => (
            <p
              key={m.hata || m.uyari}
              className={`inline-flex rounded-lg border px-2.5 py-1 text-xs ${
                m.hata ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-amber-200 bg-amber-50 text-amber-800'
              }`}
            >
              {m.hata || m.uyari}
            </p>
          ))}
        </div>
      )}

      {taslak && (
        // Düğmeye basınca kutudan odak çıkmasın: "Vazgeç"ten önce kayıt başlamasın.
        <div className="lg:hidden mt-2.5 flex justify-end gap-2" onMouseDown={(e) => e.preventDefault()}>
          <button
            type="button"
            onClick={() => onGeriAl(hasta.id)}
            className="px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={(e) => {
              const satir = e.currentTarget.closest('[data-satir]');
              if (satir.contains(document.activeElement)) document.activeElement.blur();
              else onSatirBitti(hasta.id);
            }}
            className="px-4 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition"
          >
            Kaydet
          </button>
        </div>
      )}
    </div>
  );
});

export default function EksikBilgilerTab({ doctors, showToast, onChanged, onOpenPatient }) {
  const role = useRole();
  const [hastalar, setHastalar, hastalarRef] = useGuncelState([]);
  const [taslaklar, setTaslaklar, taslaklarRef] = useGuncelState({}); // { hastaId: { alan: kutudaki metin } }
  const [mesajlar, setMesajlar] = useGuncelState({}); // { hastaId: { alan: { hata, uyari } } }
  const [durumlar, setDurumlar] = useGuncelState({}); // { hastaId: 'kaydediliyor' | 'kaydedildi' }
  const [yukleme, setYukleme] = useState('yukleniyor');
  const [arama, setArama] = useState('');
  const [suzgec, setSuzgec] = useState('tumu');
  const [yalnizGelen, setYalnizGelen] = useState(true);
  const [acikKalan, setAcikKalan] = useState(() => new Set());
  const [kaydedilenler, setKaydedilenler] = useState(() => new Set());
  const aramaRef = useRef(null);
  const listeRef = useRef(null);
  const kuyrukRef = useRef({});
  const baslikYuksekligi = useBaslikYuksekligi();

  const duzenlenebilir = useCallback(
    (h) => !role.isDoctor || !h.doktorId || h.doktorId === role.doktorId,
    [role.isDoctor, role.doktorId]
  );

  const yukle = useCallback(async () => {
    setYukleme('yukleniyor');
    try {
      const liste = await getEksikBilgiHastalari();
      setHastalar(() => liste);
      setYukleme('hazir');
    } catch {
      setYukleme('hata');
    }
  }, [setHastalar]);

  useEffect(() => {
    yukle();
  }, [yukle]);

  // Dokunmatik cihazda klavye kendiliğinden açılmasın.
  useEffect(() => {
    if (yukleme === 'hazir' && window.matchMedia('(pointer: fine)').matches) aramaRef.current?.focus();
  }, [yukleme]);

  const kapsam = useMemo(() => hastalar.filter(duzenlenebilir), [hastalar, duzenlenebilir]);
  const sayilar = useMemo(() => eksikSayilari(kapsam, { yalnizGelen }), [kapsam, yalnizGelen]);
  const genel = useMemo(() => eksikSayilari(kapsam), [kapsam]);
  const araniyor = Boolean(arama.trim());
  const liste = useMemo(
    () => eksikListesi(araniyor ? hastalar : kapsam, { arama, suzgec, yalnizGelen, acikKalan }),
    [araniyor, hastalar, kapsam, arama, suzgec, yalnizGelen, acikKalan]
  );
  const hedefHasta = araniyor ? liste.find(duzenlenebilir) : null;

  const denetle = useCallback(
    (hasta, alan, giris) =>
      alanDenetle(alan, giris, { hasta, hastalar: hastalarRef.current, bugunIso: todayIsoIstanbul() }),
    [hastalarRef]
  );
  const mesajYaz = useCallback(
    (id, alan, mesaj) => setMesajlar((p) => ({ ...p, [id]: { ...p[id], [alan]: mesaj } })),
    [setMesajlar]
  );

  const kaydet = async (id) => {
    const hasta = hastalarRef.current.find((h) => h.id === id);
    const taslak = taslaklarRef.current[id];
    if (!hasta || !taslak) return;

    const degisiklik = {};
    const hatalar = [];
    Object.entries(taslak).forEach(([alan, giris]) => {
      const sonuc = denetle(hasta, alan, giris);
      if (sonuc.degisti) degisiklik[alan] = sonuc.deger;
      if (sonuc.hata) hatalar.push(sonuc.hata);
    });
    // Kaydedilen (ya da değişmemiş) kutular taslaktan çıkar; hatalı olanlar yazıldığı gibi kalır.
    const taslagiTemizle = () =>
      setTaslaklar((p) => {
        const kalan = Object.entries(p[id] || {}).filter(
          ([alan, giris]) => giris !== taslak[alan] || denetle(hasta, alan, giris).hata
        );
        return kalan.length > 0 ? { ...p, [id]: Object.fromEntries(kalan) } : cikar(p, id);
      });
    // Satır bu sırada listeden çıkmış olabilir; hata her durumda görünsün.
    if (hatalar.length > 0) showToast(`${hasta.hastaAdi}: ${hatalar.join(' ')}`, 'error');
    if (Object.keys(degisiklik).length === 0) {
      taslagiTemizle();
      return;
    }

    setDurumlar((p) => ({ ...p, [id]: 'kaydediliyor' }));
    try {
      const guncel = await saveEksikBilgi(hasta, degisiklik);
      taslagiTemizle();
      setHastalar((p) => p.map((h) => (h.id === id ? { ...h, ...guncel } : h)));
      setAcikKalan((p) => new Set(p).add(id));
      setKaydedilenler((p) => new Set(p).add(id));
      setDurumlar((p) => ({ ...p, [id]: 'kaydedildi' }));
      setTimeout(() => setDurumlar((p) => (p[id] === 'kaydedildi' ? cikar(p, id) : p)), 1500);
      onChanged();
    } catch (err) {
      if (err.guncel) setHastalar((p) => p.map((h) => (h.id === id ? { ...h, ...err.guncel } : h)));
      const metin = err.message || 'Kaydedilemedi, tekrar deneyin.';
      mesajYaz(id, 'genel', { hata: metin, uyari: '' });
      setDurumlar((p) => cikar(p, id));
      showToast(`${hasta.hastaAdi}: ${metin}`, 'error');
    }
  };

  const yaz = useCallback(
    (id, alan, ham) => {
      setTaslaklar((p) => ({ ...p, [id]: { ...p[id], [alan]: girisBicimle(alan, ham) } }));
      setMesajlar((p) => (p[id] ? { ...p, [id]: cikar(cikar(p[id], alan), 'genel') } : p));
    },
    [setTaslaklar, setMesajlar]
  );
  const alanBitti = useCallback(
    (id, alan) => {
      const giris = taslaklarRef.current[id]?.[alan];
      const hasta = hastalarRef.current.find((h) => h.id === id);
      if (giris === undefined || !hasta) return;
      const { hata, uyari } = denetle(hasta, alan, giris);
      mesajYaz(id, alan, { hata, uyari });
    },
    [denetle, hastalarRef, taslaklarRef, mesajYaz]
  );
  const geriAl = useCallback(
    (id) => {
      setTaslaklar((p) => cikar(p, id));
      setMesajlar((p) => cikar(p, id));
    },
    [setTaslaklar, setMesajlar]
  );

  const kutu = (id, alan) =>
    listeRef.current?.querySelector(`[data-satir="${CSS.escape(id)}"] [data-alan="${alan}"]`);
  const bosAlanlar = (hasta) =>
    EKSIK_ALANLAR.map((a) => a.id).filter((alan) => !(taslaklarRef.current[hasta.id]?.[alan] ?? hasta[alan]));
  const satiraGit = (hasta) => {
    const hedef = kutu(hasta.id, bosAlanlar(hasta)[0] || EKSIK_ALANLAR[0].id);
    hedef?.focus();
    hedef?.select();
    hedef?.closest('[data-satir]')?.scrollIntoView({ block: 'nearest' });
  };

  const enter = (id, alan, girdi) => {
    const hasta = hastalarRef.current.find((h) => h.id === id);
    if (!hasta) return;
    const giris = taslaklarRef.current[id]?.[alan];
    if (giris !== undefined && denetle(hasta, alan, giris).hata) {
      alanBitti(id, alan);
      girdi.select();
      return;
    }
    // Dosyada olmayan bilgi Enter ile geçilir: yalnızca bundan sonraki boş kutulara bakılır.
    const sira = EKSIK_ALANLAR.map((a) => a.id);
    const sonraki = bosAlanlar(hasta).find((a) => sira.indexOf(a) > sira.indexOf(alan));
    if (sonraki) {
      kutu(id, sonraki)?.focus();
      return;
    }
    // Satır bitti; kayıt, odak satırdan çıkınca başlar.
    if (araniyor) {
      aramaRef.current?.focus();
      aramaRef.current?.select();
      return;
    }
    const siradaki = liste
      .slice(liste.findIndex((h) => h.id === id) + 1)
      .find((h) => duzenlenebilir(h) && bosAlanlar(h).length > 0);
    if (siradaki) satiraGit(siradaki);
    else girdi.blur();
  };

  // Satırlar yalnızca kendi verisi değişince yeniden çizilsin diye olaylar sabit işlevlerle verilir.
  const guncelRef = useRef({});
  useEffect(() => {
    guncelRef.current = { kaydet, enter, onOpenPatient };
  });
  const onEnter = useCallback((...a) => guncelRef.current.enter(...a), []);
  // Aynı hastanın kayıtları sırayla yapılır.
  const satirBitti = useCallback((id) => {
    kuyrukRef.current[id] = (kuyrukRef.current[id] || Promise.resolve()).then(() => guncelRef.current.kaydet(id));
  }, []);
  // Yazılan bilgi kaydedildikten sonra açılsın ki hasta kartı güncel gelsin.
  const hastaAc = useCallback(async (hasta) => {
    await kuyrukRef.current[hasta.id];
    guncelRef.current.onOpenPatient(hasta.hastaAdi);
  }, []);

  // Sayfadan çıkarken (tarayıcının geri düğmesi dahil) yarım kalan girişler kaydedilir.
  useEffect(() => {
    const uyar = (e) => {
      if (Object.keys(taslaklarRef.current).length > 0) e.preventDefault();
    };
    window.addEventListener('beforeunload', uyar);
    return () => {
      window.removeEventListener('beforeunload', uyar);
      Object.keys(taslaklarRef.current).forEach(satirBitti);
    };
  }, [satirBitti, taslaklarRef]);

  // Tamamlanan satırlar, liste değiştirilene kadar yerinde kalır.
  const listeyiDegistir = (setter, deger) => {
    setAcikKalan((p) => (p.size > 0 ? new Set() : p));
    setter(deger);
  };

  return (
    <section className="max-w-7xl space-y-3">
      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">Eksik Hasta Bilgileri</h2>
          <p className="text-sm text-slate-500">Dosyadaki bilgileri satırda hızlıca doldurun.</p>
          {yukleme === 'hazir' && (
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-slate-600 tabular-nums">
              <div className="h-1.5 w-28 sm:w-36 rounded-full bg-slate-200 overflow-hidden" aria-hidden="true">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{ width: `${sayilar.toplam > 0 ? (sayilar.tam / sayilar.toplam) * 100 : 0}%` }}
                />
              </div>
              <span>
                {yalnizGelen
                  ? `${sayilar.tam} / ${sayilar.toplam} aktif hasta tam · Genel: ${genel.tam} / ${genel.toplam}`
                  : `${genel.tam} / ${genel.toplam} hasta tam`}
              </span>
              {kaydedilenler.size > 0 && (
                <span className="bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-full text-xs font-semibold">
                  Bu oturumda +{kaydedilenler.size}
                </span>
              )}
            </div>
          )}
        </div>
        <span className="hidden lg:inline-flex shrink-0 bg-slate-50 border border-slate-200 text-slate-500 text-xs px-2.5 py-1 rounded-lg">
          ↵ İlk boş alan · Tab Sıradaki · Esc Geri al
        </span>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm">
        <div
          className="sticky z-20 bg-white/95 backdrop-blur border-b border-slate-200 rounded-t-2xl px-4 py-2.5"
          style={{ top: baslikYuksekligi }}
        >
          <div className="relative">
            <Search className="w-5 h-5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              ref={aramaRef}
              type="text"
              autoComplete="off"
              value={arama}
              aria-label="Hasta ara"
              placeholder="Hasta adı veya dosya no ara..."
              onChange={(e) => listeyiDegistir(setArama, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && hedefHasta) {
                  e.preventDefault();
                  satiraGit(hedefHasta);
                } else if (e.key === 'Escape') {
                  listeyiDegistir(setArama, '');
                }
              }}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-10 pr-10 py-2 text-sm sm:text-base text-slate-900 focus:bg-white focus:border-teal-500 outline-none"
            />
            {arama && (
              <button
                type="button"
                aria-label="Aramayı temizle"
                onClick={() => {
                  listeyiDegistir(setArama, '');
                  aramaRef.current?.focus();
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          {araniyor && (
            <p className="mt-1.5 text-xs text-slate-500">Tüm hastalarda aranıyor (tam kayıtlar dahil)</p>
          )}
        </div>

        <div
          className={`px-4 py-2.5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2 transition ${
            araniyor ? 'opacity-60' : ''
          }`}
        >
          <div className="flex flex-nowrap overflow-x-auto lg:flex-wrap gap-1.5">
            {EKSIK_SUZGECLERI.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={suzgec === s}
                onClick={() => listeyiDegistir(setSuzgec, s)}
                className={`px-2.5 py-1 rounded-lg border text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                  suzgec === s
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                }`}
              >
                {SUZGEC_ETIKET[s]} <span className="tabular-nums opacity-80">{sayilar[s]}</span>
              </button>
            ))}
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs sm:text-sm font-semibold text-slate-700 self-start">
            <input
              type="checkbox"
              checked={yalnizGelen}
              onChange={(e) => listeyiDegistir(setYalnizGelen, e.target.checked)}
              className="w-4 h-4 accent-teal-600"
            />
            Yalnız işlemi veya randevusu olanlar
          </label>
        </div>

        {yukleme === 'hazir' && liste.length > 0 && (
          <div
            className={`hidden ${SATIR_IZGARA} bg-slate-50 border-b border-slate-100 text-xs font-bold uppercase tracking-wide text-slate-500 px-4 py-2`}
          >
            <span>Hasta</span>
            {EKSIK_ALANLAR.map((a) => (
              <span key={a.id}>{ALAN_GORUNUM[a.id].etiket}</span>
            ))}
            <span />
          </div>
        )}

        <div
          ref={listeRef}
          className="divide-y divide-slate-100"
          style={{ '--ust': `${baslikYuksekligi + 88}px` }}
        >
          {yukleme === 'yukleniyor' ? (
            <p className="p-8 text-center text-base text-slate-400">Hastalar yükleniyor...</p>
          ) : yukleme === 'hata' ? (
            <div className="p-8 text-center text-base text-slate-500 space-y-3">
              <p>Hastalar yüklenemedi.</p>
              <button
                type="button"
                onClick={yukle}
                className="px-4 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition"
              >
                Tekrar dene
              </button>
            </div>
          ) : liste.length === 0 ? (
            <p className="p-8 text-center text-base text-slate-400">
              {araniyor
                ? `"${arama.trim()}" ile eşleşen hasta bulunamadı.`
                : 'Bu filtrede eksik bilgili hasta kalmadı.'}
            </p>
          ) : (
            liste.map((h) => (
              <HastaSatiri
                key={h.id}
                hasta={h}
                taslak={taslaklar[h.id]}
                mesajlar={mesajlar[h.id]}
                durum={durumlar[h.id]}
                hedef={h === hedefHasta}
                duzenlenebilir={duzenlenebilir(h)}
                doctors={doctors}
                onYaz={yaz}
                onAlanBitti={alanBitti}
                onSatirBitti={satirBitti}
                onEnter={onEnter}
                onGeriAl={geriAl}
                onOpenPatient={hastaAc}
              />
            ))
          )}
        </div>
      </div>
    </section>
  );
}
