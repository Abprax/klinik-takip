// WhatsApp gelen kutusu: ana sayfa kartı, WhatsApp penceresindeki sekme ve hasta kartı bölümü
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, Check, FileText, Image as ImageIcon, MapPin, MessageCircle, Mic, Paperclip, Phone, RotateCcw, Smile, Sticker,
  UserRound, Users, Video,
} from 'lucide-react';
import { getHastaMesajlari, getIlgilenilenMesajlar } from '../lib/api';
import { MESAJ_TURLERI, mesajGruplari, mesajZamani, randevuMetni } from '../lib/gelenKutusu';
import { todayIsoIstanbul, useRole } from '../lib/role';
import { useMedya } from '../lib/useMedya';
import { buildWaMeUrl, normalizeTurkishPhoneToE164 } from '../lib/whatsappReminderUtils';
import { BAGLANTI, Cip, DUGME_SADE, DUGME_YESIL, HastaAdi, Kart, KartBasligi, SERIT } from './BugunOrtak';

const TUR_IKONU = {
  foto: ImageIcon, ses: Mic, video: Video, belge: FileText, konum: MapPin, kisi: UserRound, cikartma: Sticker, tepki: Smile,
};
const UZUN_METIN = 130;
const KATLI_MESAJ = 2;
const HASTA_KARTI_GRUP = 5;
const DIPNOT = "Fotoğraf, ses ve dosyalar uygulamaya indirilmez; görmek için WhatsApp'ta açın.";

const uzunMu = (metin) => metin.length > UZUN_METIN || metin.split('\n').length > 2;

function MesajMetni({ mesaj, kisalt, zamanGoster }) {
  const Ikon = TUR_IKONU[mesaj.tur] || Paperclip;
  const tepki = mesaj.tur === 'tepki';
  return (
    <div className="flex items-start justify-between gap-3 text-sm text-slate-700">
      <p className={`min-w-0 whitespace-pre-wrap break-words ${kisalt}`}>
        {mesaj.tur !== 'yazi' && (
          <Cip>
            <Ikon className="w-3.5 h-3.5" aria-hidden="true" />
            {MESAJ_TURLERI[mesaj.tur] || 'Ek dosya'}
            {tepki && mesaj.metin && `: ${mesaj.metin}`}
          </Cip>
        )}
        {!tepki && mesaj.metin && `${mesaj.tur === 'yazi' ? '' : ' '}${mesaj.metin}`}
      </p>
      {zamanGoster && <span className="shrink-0 text-xs leading-5 text-slate-500 tabular-nums">{mesajZamani(mesaj.gelisZamani)}</span>}
    </div>
  );
}

function WhatsAppDugmesi({ telefon, hasta }) {
  return (
    <a
      href={buildWaMeUrl(telefon, '')}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${hasta} ile WhatsApp sohbetini yeni sekmede aç`}
      className={`${DUGME_SADE} flex-1 sm:flex-none`}
    >
      <MessageCircle className="w-4 h-4 text-emerald-600" aria-hidden="true" />
      WhatsApp
    </a>
  );
}

/** Bir hastanın birlikte bekleyen (ya da birlikte ilgilenilen) mesajları. kartta: hasta kartının içinde (ad ve randevu yazılmaz). */
function MesajGrubu({
  grup, onOpenPatient, onIsaretle, telefonGoster = false, kartta = false, whatsappGoster = !kartta, not = '', kisalt = 'line-clamp-2',
}) {
  const { isAdmin, isDoctor, doktorId } = useRole();
  const [acik, setAcik] = useState(false);
  const [mesgul, setMesgul] = useState(false);
  const { mesajlar, ilgilenildiAt } = grup;
  const gizli = mesajlar.length - KATLI_MESAJ;
  const gorunen = acik ? mesajlar : mesajlar.slice(-KATLI_MESAJ);
  const katlanir = gizli > 0 || gorunen.some((m) => uzunMu(m.metin));
  // Veritabanı kuralıyla aynı: doktor kendi hastasında ve sorumlu hekimi olmayan hastada işaretler
  const yetkili = isAdmin || !grup.doktorId || grup.doktorId === doktorId;
  const todayIso = todayIsoIstanbul();
  const yakin = grup.randevu && /^(Bugün|Yarın)/.test(randevuMetni(grup.randevu, todayIso));

  const isaretle = async () => {
    setMesgul(true);
    await onIsaretle(grup, !ilgilenildiAt);
    setMesgul(false);
  };

  return (
    <div data-mesaj-grubu className={`px-4 sm:px-5 py-2.5 space-y-1.5 border-l-[3px] ${ilgilenildiAt ? 'border-l-transparent bg-slate-50/50' : 'border-l-emerald-500'}`}>
      {(!kartta || ilgilenildiAt) && (
        <div className="flex items-baseline justify-between gap-3">
          {kartta ? <span /> : <HastaAdi hasta={grup.hasta} onOpenPatient={onOpenPatient} />}
          <span className="shrink-0 text-xs font-medium text-slate-500 tabular-nums">
            {ilgilenildiAt ? `İlgilenildi · ${mesajZamani(ilgilenildiAt)}` : mesajZamani(grup.sonZaman)}
          </span>
        </div>
      )}
      {!kartta && (telefonGoster || grup.randevu || grup.ortaklar?.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
          {telefonGoster && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Phone className="w-3.5 h-3.5" aria-hidden="true" />
              {normalizeTurkishPhoneToE164(`+${grup.telefon}`).display}
            </span>
          )}
          {grup.randevu && <Cip renk={yakin ? 'sari' : 'sade'}>{randevuMetni(grup.randevu, todayIso, { hekim: !isDoctor })}</Cip>}
          {grup.ortaklar?.length > 0 && (
            <span className="inline-flex flex-wrap items-center gap-x-1" title={grup.ortaklar.join(', ')}>
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              Aynı numara:
              {grup.ortaklar.slice(0, 2).map((ad, i, liste) => (
                <span key={ad}>
                  <button type="button" onClick={() => onOpenPatient?.(ad)} className="min-h-11 sm:min-h-0 max-sm:-my-2.5 hover:text-teal-700 hover:underline">
                    {ad}
                  </button>
                  {i < liste.length - 1 && ','}
                </span>
              ))}
              {grup.ortaklar.length > 2 && ` +${grup.ortaklar.length - 2} diğer`}
            </span>
          )}
        </div>
      )}
      {not && <p className="text-xs text-slate-500">{not}</p>}
      <div className="space-y-1">
        {gorunen.map((m) => (
          <MesajMetni key={m.id} mesaj={m} kisalt={acik ? '' : kisalt} zamanGoster={kartta || Boolean(ilgilenildiAt) || mesajlar.length > 1} />
        ))}
      </div>
      {katlanir && (
        <button
          type="button"
          aria-expanded={acik}
          onClick={() => setAcik((v) => !v)}
          className="inline-flex items-center min-h-11 sm:min-h-0 max-sm:-mt-2 max-sm:-mb-0.5 py-1 text-xs font-semibold text-teal-700 hover:underline"
        >
          {acik ? 'Kısalt' : gizli > 0 ? `Tümünü göster (+${gizli} mesaj)` : 'Tümünü göster'}
        </button>
      )}
      {(whatsappGoster || yetkili) && (
        <div className="flex sm:justify-end gap-1.5 pt-0.5">
          {whatsappGoster && <WhatsAppDugmesi telefon={grup.telefon} hasta={grup.hasta} />}
          {yetkili && (
            <button
              type="button"
              disabled={mesgul}
              onClick={isaretle}
              aria-label={ilgilenildiAt ? `${grup.hasta} mesajlarını tekrar bekleyen olarak aç` : `${grup.hasta} mesajlarını ilgilenildi olarak işaretle`}
              className={`${ilgilenildiAt ? DUGME_SADE : DUGME_YESIL} flex-1 sm:flex-none disabled:opacity-50`}
            >
              {ilgilenildiAt ? <RotateCcw className="w-4 h-4" aria-hidden="true" /> : <Check className="w-4 h-4" aria-hidden="true" />}
              {ilgilenildiAt ? 'Tekrar Aç' : 'İlgilenildi'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** İşaretlenen satır listeden kalkınca klavye odağı sıradaki satıra, satır kalmadıysa yedek öğeye geçer. */
function useOdakliIsaretle(isaretle, yedekId) {
  const listeRef = useRef(null);
  const calistir = async (grup, deger) => {
    const sira = [...(listeRef.current?.querySelectorAll('[data-mesaj-grubu]') || [])].findIndex((el) => el.contains(document.activeElement));
    const oldu = await isaretle(grup, deger);
    if (oldu && sira >= 0) {
      setTimeout(() => {
        const satirlar = listeRef.current?.querySelectorAll('[data-mesaj-grubu]') || [];
        const hedef = satirlar[Math.min(sira, satirlar.length - 1)]?.querySelector('button, a') || document.getElementById(yedekId);
        hedef?.focus();
      }, 0);
    }
    return oldu;
  };
  return [listeRef, calistir];
}

/** Ana sayfa kartı; bekleyen mesaj yoksa hiç çizilmez. */
export function GelenMesajKarti({ kutu, onOpenPatient, onGecmis }) {
  const ilk = useMedya('(min-width: 1536px)') ? 5 : 4;
  const [acik, setAcik] = useState(false);
  const [listeRef, isaretle] = useOdakliIsaretle(kutu.isaretle, 'bugun-baslik');
  const { gruplar } = kutu;
  if (gruplar.length === 0) return null;
  return (
    <Kart>
      <KartBasligi Icon={MessageCircle} baslik="WhatsApp Mesajları" sayi={gruplar.length}>
        {onGecmis && (
          <button type="button" onClick={onGecmis} className={BAGLANTI}>
            Geçmiş →
          </button>
        )}
      </KartBasligi>
      <div ref={listeRef} className="divide-y divide-slate-100">
        {(acik ? gruplar : gruplar.slice(0, ilk)).map((g) => (
          <MesajGrubu key={g.key} grup={g} onOpenPatient={onOpenPatient} onIsaretle={isaretle} />
        ))}
        {gruplar.length > ilk && (
          <div className="px-4 sm:px-5 py-0 sm:py-1.5">
            <button type="button" aria-expanded={acik} onClick={() => setAcik((v) => !v)} className={BAGLANTI}>
              {acik ? 'Listeyi kısalt' : `+${gruplar.length - ilk} hasta daha`}
            </button>
          </div>
        )}
      </div>
    </Kart>
  );
}

const FILTRE = 'inline-flex items-center gap-1.5 min-h-11 sm:min-h-0 px-3 py-1 rounded-full border text-sm font-semibold transition';

/** WhatsApp penceresindeki "Gelen Mesajlar" sekmesi */
export function GelenMesajSekmesi({ kutu, onOpenPatient }) {
  const [filtre, setFiltre] = useState('bekliyor');
  const [gecmis, setGecmis] = useState({ gruplar: [], hata: false, yuklendi: false });
  const [deneme, setDeneme] = useState(0);
  const [listeRef, isaretle] = useOdakliIsaretle(kutu.isaretle, 'gelen-filtre');
  const { tabloVar, surum } = kutu;

  useEffect(() => {
    if (!tabloVar) return undefined;
    let iptal = false;
    getIlgilenilenMesajlar()
      .then((m) => !iptal && setGecmis({ gruplar: mesajGruplari(m), hata: false, yuklendi: true }))
      .catch(() => !iptal && setGecmis((g) => ({ ...g, hata: true })));
    return () => {
      iptal = true;
    };
  }, [tabloVar, surum, deneme]);

  if (tabloVar === false) {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
        <p>
          Gelen mesaj tablosu bulunamadı. <code className="font-mono">supabase_gelen_mesajlar.sql</code> dosyasını Supabase SQL
          Editor&apos;de çalıştırın.
        </p>
      </div>
    );
  }

  const bekliyor = filtre === 'bekliyor';
  const gruplar = bekliyor ? kutu.gruplar : gecmis.gruplar;
  const hata = bekliyor ? kutu.hata : gecmis.hata;
  const yukleniyor = !hata && (bekliyor ? tabloVar === null : !gecmis.yuklendi);
  const filtreler = [
    { id: 'bekliyor', ad: 'Bekliyor', sayi: kutu.gruplar.length },
    { id: 'ilgilenildi', ad: 'İlgilenildi' },
  ];
  return (
    <div className="space-y-3">
      <div id="gelen-filtre" tabIndex={-1} className="flex flex-wrap items-center gap-1.5 outline-none">
        {filtreler.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filtre === f.id}
            onClick={() => setFiltre(f.id)}
            className={`${FILTRE} ${filtre === f.id ? 'bg-teal-700 border-teal-700 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-teal-300'}`}
          >
            {f.ad}
            {f.sayi !== undefined && <span className="tabular-nums">{f.sayi}</span>}
          </button>
        ))}
      </div>
      {hata && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          Gelen mesajlar yüklenemedi.
          <button type="button" onClick={() => (bekliyor ? kutu.yenile() : setDeneme((n) => n + 1))} className={DUGME_SADE}>
            Tekrar Dene
          </button>
        </div>
      )}
      {yukleniyor && <p className="py-10 text-center text-sm text-slate-500">Yükleniyor…</p>}
      {!hata && !yukleniyor && gruplar.length === 0 && (
        <div className="py-10 text-center text-sm text-slate-500">
          {bekliyor && gecmis.yuklendi && gecmis.gruplar.length === 0
            ? 'Henüz kayıtlı WhatsApp mesajı yok. Kayıtlı hastalardan gelen yanıtlar burada görünür.'
            : bekliyor
            ? 'Bekleyen WhatsApp mesajı yok.'
            : 'İlgilenilmiş mesaj kaydı yok.'}
          {bekliyor && gecmis.gruplar.length > 0 && (
            <div className="mt-1">
              <button type="button" onClick={() => setFiltre('ilgilenildi')} className={BAGLANTI}>
                İlgilenilenlere bak →
              </button>
            </div>
          )}
        </div>
      )}
      {gruplar.length > 0 && (
        <>
          {gruplar.some((g) => g.mesajlar.some((m) => MESAJ_TURLERI[m.tur] && m.tur !== 'tepki')) && (
            <p className="text-xs text-slate-500">{DIPNOT}</p>
          )}
          <div ref={listeRef} className="grid grid-cols-1 xl:grid-cols-2 gap-2 items-start">
            {gruplar.map((g) => (
              <Kart key={g.key}>
                <MesajGrubu grup={g} onOpenPatient={onOpenPatient} onIsaretle={isaretle} telefonGoster kisalt="line-clamp-3" />
              </Kart>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Hasta kartındaki bölüm: mesaj yoksa çizilmez, yalnız geçmiş varsa tek satır katlı durur. */
export function HastaMesajlari({ kutu, hasta }) {
  const [mesajlar, setMesajlar] = useState([]);
  const [acik, setAcik] = useState(false);
  const [hepsi, setHepsi] = useState(false);
  const { tabloVar, surum } = kutu;
  const { id, telefon, telefon2, hastaAdi } = hasta;

  useEffect(() => {
    setMesajlar([]);
    setAcik(false);
    setHepsi(false);
  }, [id]);
  useEffect(() => {
    if (!tabloVar || !id) return undefined;
    let iptal = false;
    getHastaMesajlari({ id, telefon, telefon2 })
      .then((m) => !iptal && setMesajlar(m))
      .catch(() => {}); // hasta kartı mesajlar okunamasa da açılır
    return () => {
      iptal = true;
    };
  }, [tabloVar, surum, id, telefon, telefon2]);

  const { bekleyen, gecmis } = useMemo(() => {
    const gruplar = mesajGruplari(mesajlar);
    return { bekleyen: gruplar.filter((g) => !g.ilgilenildiAt), gecmis: gruplar.filter((g) => g.ilgilenildiAt) };
  }, [mesajlar]);
  if (mesajlar.length === 0) return null;

  const say = (gruplar) => gruplar.reduce((t, g) => t + g.mesajlar.length, 0);
  const satir = (g) => (
    <MesajGrubu
      key={g.key}
      grup={g}
      kartta
      whatsappGoster={bekleyen.length === 0}
      kisalt="line-clamp-3"
      onIsaretle={kutu.isaretle}
      not={g.hastaId === id ? '' : `Ortak numara · ${g.hasta} adına eşleşti`}
    />
  );
  const gorunenGecmis = hepsi ? gecmis : gecmis.slice(0, HASTA_KARTI_GRUP);
  return (
    <Kart>
      {bekleyen.length > 0 && (
        <>
          <KartBasligi Icon={MessageCircle} baslik="WhatsApp Mesajları">
            <Cip renk="sari">{say(bekleyen)} bekliyor</Cip>
            <WhatsAppDugmesi telefon={bekleyen[0].telefon} hasta={hastaAdi} />
          </KartBasligi>
          <div className="divide-y divide-slate-100">{bekleyen.map(satir)}</div>
        </>
      )}
      {gecmis.length > 0 && (
        <>
          <button type="button" aria-expanded={acik} onClick={() => setAcik((v) => !v)} className={SERIT}>
            <span className="min-w-0 flex items-center gap-2 tabular-nums">
              {bekleyen.length > 0 ? (
                `Geçmiş mesajlar (${say(gecmis)})`
              ) : (
                <>
                  <MessageCircle className="w-4 h-4 shrink-0 text-teal-600" aria-hidden="true" />
                  WhatsApp Mesajları · {say(gecmis)} mesaj · Son: {mesajZamani(gecmis[0].sonZaman)}
                </>
              )}
            </span>
            <span className="shrink-0">{acik ? 'Gizle ▴' : 'Göster ▾'}</span>
          </button>
          {acik && (
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {gorunenGecmis.map(satir)}
              {gecmis.length > gorunenGecmis.length && (
                <div className="px-4 sm:px-5 py-0 sm:py-1.5">
                  <button type="button" onClick={() => setHepsi(true)} className={BAGLANTI}>
                    +{say(gecmis.slice(HASTA_KARTI_GRUP))} eski mesajı göster
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </Kart>
  );
}
