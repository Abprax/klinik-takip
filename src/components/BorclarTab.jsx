import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw, Search, Send, X } from 'lucide-react';
import {
  deleteOdemeIletisimi,
  deleteOdemeSozu,
  getOdemeGonderimBilgisi,
  getOdemeIletisimleri,
  getPatientsOverview,
  saveHastaTelefonu,
  saveOdemeSozu,
} from '../lib/api';
import { BORC_SUZGECLERI, buildBorcHesaplari, siralaHesaplar } from '../lib/borcTakip';
import { supabase } from '../lib/supabase';
import { formatTL, toIsoDateLocal } from '../lib/utils';
import { formatTurkishPhoneInput } from '../lib/whatsappReminderUtils';
import BorcSatiri, { BORC_GRID, telefonaOdaklan } from './BorcSatiri';
import OdemeHatirlatModal from './OdemeHatirlatModal';

const SIRALAMALAR = [
  { id: 'borc', label: 'En çok borç' },
  { id: 'sure', label: 'En uzun süredir ödemeyen' },
  { id: 'mesaj', label: 'En eski mesaj' },
];
// Hasta kartına gidip dönünce süzgeç ve sıralama kaybolmasın
const sonGorunum = { suzgec: 'tumu', sira: 'borc' };

const cipCls = (aktif, vurgulu = false) =>
  `inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold transition tabular-nums ${
    aktif
      ? 'border-teal-700 bg-teal-700 text-white'
      : vurgulu
      ? 'border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800'
      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
  }`;

/** Borcu olan bütün hesaplar: kim ne kadar borçlu, ne zaman ödedi, ne zaman söz verdi, ne zaman hatırlatıldı */
export default function BorclarTab({ onOpenPatient, onHastaDegisti, showToast }) {
  const [veri, setVeri] = useState(null);
  const [bilgi, setBilgi] = useState(null);
  const [hata, setHata] = useState('');
  const [yukleniyor, setYukleniyor] = useState(true);
  const [suzgec, setSuzgec] = useState(sonGorunum.suzgec);
  const [sira, setSira] = useState(sonGorunum.sira);
  const [arama, setArama] = useState('');
  const [secili, setSecili] = useState(() => new Set());
  const [acikId, setAcikId] = useState('');
  const [sozId, setSozId] = useState('');
  const [pencere, setPencere] = useState(null); // { mode, idler }
  const [kaydedilenTel, setKaydedilenTel] = useState('');
  const [odakId, setOdakId] = useState('');
  const istekRef = useRef(0);
  const todayIso = toIsoDateLocal(new Date());

  const yukle = useCallback(async () => {
    const istek = (istekRef.current += 1);
    setYukleniyor(true);
    try {
      const [ozet, loglar, gonderim] = await Promise.all([
        getPatientsOverview(),
        getOdemeIletisimleri(),
        getOdemeGonderimBilgisi().catch(() => null),
      ]);
      if (istek !== istekRef.current) return;
      setVeri({ patients: ozet.patients, loglar });
      setBilgi(gonderim);
      setHata('');
    } catch {
      if (istek === istekRef.current) setHata('Borç listesi yüklenemedi. Yenile düğmesiyle tekrar deneyin.');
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

  // Köprü mesajı gönderdikçe "Sırada" kendiliğinden "Bugün · WP" olur
  const mesajlariYenile = useCallback(async () => {
    const istek = istekRef.current;
    try {
      const [loglar, gonderim] = await Promise.all([getOdemeIletisimleri(), getOdemeGonderimBilgisi()]);
      if (istek !== istekRef.current) return;
      setVeri((v) => (v ? { ...v, loglar } : v));
      setBilgi(gonderim);
    } catch {
      // sonraki yenilemede düzelir
    }
  }, []);
  useEffect(() => {
    if (!supabase) return undefined;
    let zamanlayici = null;
    const kanal = supabase
      .channel(`klinik-borclar-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wa_hatirlatma_loglari' }, () => {
        clearTimeout(zamanlayici);
        zamanlayici = setTimeout(mesajlariYenile, 700);
      })
      .subscribe();
    return () => {
      clearTimeout(zamanlayici);
      supabase.removeChannel(kanal);
    };
  }, [mesajlariYenile]);

  useEffect(() => {
    sonGorunum.suzgec = suzgec;
    sonGorunum.sira = sira;
  }, [suzgec, sira]);

  const hesaplar = useMemo(
    () => (veri ? buildBorcHesaplari({ patients: veri.patients, loglar: veri.loglar, todayIso }) : []),
    [veri, todayIso]
  );
  const sayilar = useMemo(
    () => Object.fromEntries(BORC_SUZGECLERI.map((s) => [s.id, hesaplar.filter(s.test).length])),
    [hesaplar]
  );
  const q = arama.trim().toLocaleLowerCase('tr-TR');
  const aktifSuzgec = BORC_SUZGECLERI.find((s) => s.id === suzgec);
  const gorunen = useMemo(() => {
    // Arama, seçili süzgece bakmadan bütün borçlularda yapılır
    const temel = q
      ? hesaplar.filter((h) => h.ad.toLocaleLowerCase('tr-TR').includes(q))
      : hesaplar.filter(BORC_SUZGECLERI.find((s) => s.id === suzgec).test);
    return siralaHesaplar(temel, sira);
  }, [hesaplar, q, suzgec, sira]);

  // Ekranda görünmeyen ya da artık seçilemeyen hesabın seçimi düşer: görülmeyen hastaya mesaj gitmez
  useEffect(() => {
    setSecili((once) => {
      const kalan = gorunen.filter((h) => once.has(h.id) && !h.secilemez).map((h) => h.id);
      return kalan.length === once.size ? once : new Set(kalan);
    });
  }, [gorunen]);

  useEffect(() => {
    if (!odakId) return;
    telefonaOdaklan(odakId);
    setOdakId('');
  }, [odakId]);
  useEffect(() => {
    if (!kaydedilenTel) return undefined;
    const t = setTimeout(() => setKaydedilenTel(''), 1500);
    return () => clearTimeout(t);
  }, [kaydedilenTel]);

  const toplam = (list) => list.reduce((t, h) => t + h.kalan, 0);
  const secilebilir = gorunen.filter((h) => !h.secilemez);
  const seciliHesaplar = secilebilir.filter((h) => secili.has(h.id));
  const hepsiSecili = secilebilir.length > 0 && seciliHesaplar.length === secilebilir.length;
  const daraltildi = Boolean(q) || suzgec !== 'tumu';

  const sec = (h) => {
    if (h.secilemez) {
      showToast?.(`Seçilemez: ${h.secilemez}`, 'error');
      return;
    }
    setSecili((once) => {
      const yeni = new Set(once);
      if (!yeni.delete(h.id)) yeni.add(h.id);
      return yeni;
    });
  };

  /** Hata olursa metnini döner; satırdaki kutu gösterir. */
  const telefonKaydet = async (hesap, deger) => {
    const telefonsuz = gorunen.filter((h) => !h.telefon.gecerli);
    const i = telefonsuz.findIndex((h) => h.id === hesap.id);
    const sonraki = telefonsuz[i + 1] || telefonsuz.find((h) => h.id !== hesap.id);
    const hastaId = hesap.uyeler[0].id;
    try {
      await saveHastaTelefonu({ hastaId, telefon: deger, eski: hesap.telefon.raw });
    } catch (err) {
      return err?.message || 'Telefon kaydedilemedi.';
    }
    // Liste baştan yüklenmez: seri girişte satırlar yerinde kalır, odak hemen sonrakine geçer
    setVeri((v) => ({
      ...v,
      patients: v.patients.map((p) => (p.id === hastaId ? { ...p, telefon: formatTurkishPhoneInput(deger) } : p)),
    }));
    setKaydedilenTel(hesap.id);
    if (sonraki) setOdakId(sonraki.id);
    else showToast?.(sayilar.telefonsuz <= 1 ? 'Telefon kaydedildi. Telefonsuz hesap kalmadı.' : 'Telefon kaydedildi.', 'success');
    onHastaDegisti?.();
    return '';
  };

  const uygula = async (fn, sonra) => {
    try {
      const res = await fn();
      showToast?.(res.message, 'success');
      await sonra();
      return true;
    } catch (err) {
      showToast?.(err?.message || 'İşlem başarısız oldu.', 'error');
      return false;
    }
  };
  const sozDegisti = async () => {
    await yukle();
    setSozId('');
    onHastaDegisti?.();
  };
  const sozKaydet = (hesap, { tarih, not }) =>
    uygula(() => saveOdemeSozu({ hastaId: hesap.uyeler[0].id, tarih, not, mevcut: hesap.soz }), sozDegisti);
  const sozKaldir = (soz) => uygula(() => deleteOdemeSozu(soz.id), sozDegisti);

  const pencereHesaplari = pencere ? hesaplar.filter((h) => pencere.idler.includes(h.id)) : [];

  return (
    <div className="space-y-3">
      <section className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">Borçlar</h2>
            {veri && (
              <span className="text-sm text-slate-700 tabular-nums" aria-live="polite">
                {daraltildi ? (
                  <>
                    Gösterilen: <strong className="text-rose-700">{formatTL(toplam(gorunen))}</strong> ({gorunen.length} hesap) · Toplam:{' '}
                    {formatTL(toplam(hesaplar))}
                  </>
                ) : (
                  <>
                    Toplam alacak: <strong className="text-rose-700">{formatTL(toplam(hesaplar))}</strong> · {hesaplar.length} hesap
                  </>
                )}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={yukle}
            disabled={yukleniyor}
            aria-label="Yenile"
            title="Yenile"
            className="shrink-0 p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
          >
            <RefreshCw className={`w-4 h-4 ${yukleniyor ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div role="group" aria-label="Borç filtreleri" className="flex flex-wrap gap-1.5">
          {BORC_SUZGECLERI.map((s) => {
            const aktif = !q && s.id === suzgec;
            const vurgulu = s.id === 'soz' && sayilar.soz > 0;
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={aktif}
                onClick={() => {
                  setSuzgec(s.id);
                  setArama('');
                }}
                className={cipCls(aktif, vurgulu)}
              >
                {vurgulu && <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                {s.label} ({sayilar[s.id]})
              </button>
            );
          })}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full lg:w-64">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" aria-hidden="true" />
              <input
                type="text"
                value={arama}
                onChange={(e) => setArama(e.target.value)}
                placeholder="Hasta adı ara..."
                aria-label="Borçlularda hasta adı ara"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-9 py-2 text-sm text-slate-900 outline-none focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20"
              />
              {arama && (
                <button
                  type="button"
                  onClick={() => setArama('')}
                  aria-label="Aramayı temizle"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            {q && <span className="text-xs text-slate-500">Tüm borçlularda aranıyor</span>}
          </div>
          <div role="group" aria-label="Sıralama" className="flex flex-wrap items-center gap-1.5">
            {sayilar.soz > 0 && <span className="text-xs text-slate-500">Söz günü geçenler en üstte</span>}
            <span className="text-xs sm:text-sm font-semibold text-slate-600">Sırala:</span>
            {SIRALAMALAR.map((s) => (
              <button key={s.id} type="button" aria-pressed={sira === s.id} onClick={() => setSira(s.id)} className={cipCls(sira === s.id)}>
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {hata && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm font-semibold text-rose-800">
          {hata}
        </div>
      )}

      {!veri ? (
        !hata && <p className="py-10 text-center text-sm text-slate-600">Borçlu hesaplar yükleniyor...</p>
      ) : (
        <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          {gorunen.length === 0 ? (
            <p className="py-10 px-4 text-center text-sm text-slate-600">
              {q ? `"${arama.trim()}" ile eşleşen borçlu hesap bulunamadı.` : aktifSuzgec.bos}
            </p>
          ) : (
            <>
              <div className={`px-4 sm:px-5 py-2 border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600 flex items-center gap-2 ${BORC_GRID}`}>
                <span className="xl:text-center">
                  <input
                    type="checkbox"
                    checked={hepsiSecili}
                    disabled={secilebilir.length === 0}
                    ref={(el) => {
                      if (el) el.indeterminate = seciliHesaplar.length > 0 && !hepsiSecili;
                    }}
                    onChange={() => setSecili(hepsiSecili ? new Set() : new Set(secilebilir.map((h) => h.id)))}
                    aria-label="Görünen seçilebilir hesapların hepsini seç"
                    className="w-4 h-4 accent-emerald-600 disabled:opacity-35"
                  />
                </span>
                <span className="flex flex-wrap items-baseline gap-x-2">
                  Hasta
                  {secilebilir.length < gorunen.length && (
                    <span
                      className="font-medium text-slate-500 tabular-nums"
                      title="Telefonsuz, sırada veya son 7 günde mesaj giden hesaplar toplu gönderime alınmaz"
                    >
                      {secilebilir.length}/{gorunen.length} seçilebilir
                    </span>
                  )}
                </span>
                <span className="hidden xl:block text-right xl:pr-4">Kalan Borç</span>
                <span className="hidden xl:block">Son Ödeme</span>
                <span className="hidden xl:block">Ödeme Sözü</span>
                <span className="hidden xl:block">Son İletişim</span>
                <span className="hidden xl:block text-right">İşlem</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {gorunen.map((h) => (
                  <BorcSatiri
                    key={h.id}
                    hesap={h}
                    todayIso={todayIso}
                    secili={secili.has(h.id)}
                    acik={acikId === h.id}
                    sozAcik={sozId === h.id}
                    telefonKaydedildi={kaydedilenTel === h.id}
                    onSec={sec}
                    onAc={() => setAcikId((id) => (id === h.id ? '' : h.id))}
                    onSozAc={() => setSozId((id) => (id === h.id ? '' : h.id))}
                    onHatirlat={() => setPencere({ mode: 'tekil', idler: [h.id] })}
                    onTelefonKaydet={telefonKaydet}
                    onSozKaydet={sozKaydet}
                    onSozKaldir={sozKaldir}
                    onKayitSil={(id) => uygula(() => deleteOdemeIletisimi(id), mesajlariYenile)}
                    onOpenPatient={onOpenPatient}
                  />
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {seciliHesaplar.length > 0 && (
        <div className="sticky bottom-20 sm:bottom-3 z-30 bg-white border-2 border-emerald-600 rounded-2xl shadow-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-3">
            <span className="text-sm font-bold text-slate-900 tabular-nums" aria-live="polite">{seciliHesaplar.length} hesap seçildi</span>
            <button type="button" onClick={() => setSecili(new Set())} className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline">
              Seçimi temizle
            </button>
          </span>
          <button
            type="button"
            onClick={() => setPencere({ mode: 'toplu', idler: seciliHesaplar.map((h) => h.id) })}
            className="inline-flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 rounded-xl text-sm font-semibold"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            Seçilenlere Mesaj Gönder ({seciliHesaplar.length})
          </button>
        </div>
      )}

      {pencereHesaplari.length > 0 && (
        <OdemeHatirlatModal
          mode={pencere.mode}
          hesaplar={pencereHesaplari}
          bilgi={bilgi}
          onClose={() => setPencere(null)}
          onDone={mesajlariYenile}
          showToast={showToast}
        />
      )}
    </div>
  );
}
