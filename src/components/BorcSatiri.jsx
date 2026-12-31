import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  MessageCircle,
  Phone,
  PhoneCall,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { MESAJ_BEKLEME_GUN, zamanCizgisi } from '../lib/borcTakip';
import { gunFarki } from '../lib/orto';
import { addDaysIso, formatDateTR, formatTL } from '../lib/utils';
import { formatTurkishPhoneInput, normalizeTurkishPhoneToE164 } from '../lib/whatsappReminderUtils';

/** Geniş ekranda sütunlar; liste başlığı da bunu kullanır */
export const BORC_GRID =
  'xl:grid xl:grid-cols-[2rem_minmax(13.5rem,1.8fr)_minmax(7.5rem,0.75fr)_minmax(9.5rem,1.15fr)_minmax(9rem,1fr)_minmax(9.5rem,1.05fr)_8.75rem] xl:gap-3 xl:items-center';

const ROZET = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-bold whitespace-nowrap tabular-nums';
const RENK = {
  kirmizi: 'bg-rose-50 border-rose-300 text-rose-800',
  sari: 'bg-amber-50 border-amber-300 text-amber-900',
  yesil: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  mavi: 'bg-sky-50 border-sky-200 text-sky-800',
  mor: 'bg-violet-50 border-violet-200 text-violet-800',
  gri: 'bg-slate-100 border-slate-200 text-slate-700',
};
const IKON = 'w-3.5 h-3.5 shrink-0';

function Rozet({ Icon, renk, children }) {
  return (
    <span className={`${ROZET} ${RENK[renk]}`}>
      <Icon className={IKON} aria-hidden="true" />
      {children}
    </span>
  );
}

export function gunMetni(gun) {
  if (gun === null || gun === undefined) return '';
  if (gun <= 0) return 'Bugün';
  return gun === 1 ? 'Dün' : `${gun} gün önce`;
}

/** "15.01" – bu yıl değilse yılıyla */
const kisaTarih = (iso, todayIso) =>
  iso.slice(0, 4) === todayIso.slice(0, 4) ? formatDateTR(iso).slice(0, 5) : formatDateTR(iso);

export function sonIletisimMetni(iletisim) {
  const { son } = iletisim;
  return son ? `${gunMetni(son.gun)} · ${son.arama ? 'Arandı' : 'WP'}` : 'Mesaj yok';
}

const telId = (id) => `borc-tel-${id}`;
export const telefonaOdaklan = (id) => {
  const el = document.getElementById(telId(id));
  if (!el) return;
  el.focus();
  el.scrollIntoView({ block: 'nearest' });
};

function TelefonGirisi({ hesap, onKaydet }) {
  const eski = hesap.telefon.raw;
  const [deger, setDeger] = useState(eski);
  const [hata, setHata] = useState('');
  const [mesgul, setMesgul] = useState(false);
  const ref = useRef(null);
  const yarim = deger.trim() !== eski.trim() && deger.trim() !== '';

  const kaydet = async (e) => {
    e.preventDefault();
    if (mesgul) return;
    if (!normalizeTurkishPhoneToE164(deger).valid) {
      setHata('Geçerli bir cep numarası girin (05XX...)');
      ref.current?.select();
      return;
    }
    setMesgul(true);
    const hataMetni = await onKaydet(hesap, deger);
    // Başarılıysa satır telefonlu hâle geçer ve bu kutu ekrandan kalkar
    if (hataMetni) {
      setMesgul(false);
      setHata(hataMetni);
    }
  };

  const cerceve = hata
    ? 'border-rose-500 ring-2 ring-rose-500/20'
    : yarim
    ? 'border-amber-400'
    : 'border-slate-300 focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20';
  return (
    <form onSubmit={kaydet} className="col-start-2 col-span-2 row-start-2 xl:mt-1 min-w-0">
      <div className="flex items-center gap-1.5">
        <input
          ref={ref}
          id={telId(hesap.id)}
          type="tel"
          inputMode="tel"
          value={deger}
          readOnly={mesgul}
          placeholder="05XX XXX XX XX"
          aria-label={`${hesap.telefon.sahip} telefon numarası`}
          aria-invalid={Boolean(hata)}
          aria-describedby={hata ? `${telId(hesap.id)}-hata` : undefined}
          onChange={(e) => {
            setDeger(formatTurkishPhoneInput(e.target.value));
            setHata('');
          }}
          onKeyDown={(e) => {
            if (e.key !== 'Escape') return;
            setDeger(eski);
            setHata('');
            e.currentTarget.blur();
          }}
          className={`flex-1 min-w-0 sm:flex-none sm:w-44 xl:w-40 rounded-lg border bg-slate-50 px-2.5 py-2 xl:py-1 text-sm tabular-nums text-slate-900 focus:bg-white outline-none ${cerceve}`}
        />
        <button
          type="submit"
          disabled={mesgul || !deger.trim()}
          aria-label={`${hesap.telefon.sahip} telefonunu kaydet`}
          className="inline-flex items-center gap-1 px-2.5 py-2 xl:py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white text-xs font-semibold"
        >
          {mesgul ? <Loader2 className={`${IKON} animate-spin`} /> : <Check className={IKON} />}
          <span className="xl:hidden">Kaydet</span>
        </button>
      </div>
      {hata ? (
        <p id={`${telId(hesap.id)}-hata`} role="alert" className="mt-1 text-xs font-semibold text-rose-700">
          {hata}
        </p>
      ) : (
        hesap.uyeler.length > 1 && <p className="mt-1 text-xs text-slate-500">{hesap.telefon.sahip} adına kaydedilir</p>
      )}
    </form>
  );
}

function SonOdeme({ hesap, todayIso }) {
  const { takip, sonOdeme, buAyOdenen, yeni } = hesap;
  const baslangic = takip.borcTarihi ? `Başlangıç: ${formatDateTR(takip.borcTarihi)}` : 'Borç tarihi bilinmiyor';
  if (buAyOdenen > 0) {
    return (
      <Hucre alt={`${formatDateTR(sonOdeme.gun)} · ${gunMetni(gunFarki(sonOdeme.gun, todayIso)).toLocaleLowerCase('tr-TR')}`}>
        <Rozet Icon={CheckCircle2} renk="yesil">Bu ay {formatTL(buAyOdenen)}</Rozet>
      </Hucre>
    );
  }
  if (yeni) {
    return (
      <Hucre alt={baslangic}>
        <Rozet Icon={Clock} renk="mavi">Yeni · Bu ay</Rozet>
      </Hucre>
    );
  }
  let ust = 'Hiç ödemedi';
  let alt = baslangic;
  if (sonOdeme && takip.borcTarihi > sonOdeme.gun) {
    // Eski borcunu kapatmış, yeni borcuna henüz ödeme yapmamış
    ust = 'Henüz ödemedi';
  } else if (sonOdeme) {
    ust = gunMetni(gunFarki(sonOdeme.gun, todayIso)) || 'Tarihi bilinmiyor';
    alt = [formatDateTR(sonOdeme.gun), formatTL(sonOdeme.tutar)].filter(Boolean).join(' · ');
  } else if (!takip.hicOdemedi) {
    ust = 'Yeni ödeme yok';
    alt = 'Sisteme geçtiğinden beri';
  }
  return (
    <Hucre alt={alt}>
      {takip.gecikti ? (
        <span className="text-xs font-bold text-rose-700 inline-flex items-center gap-1 tabular-nums">
          <AlertCircle className={IKON} aria-label="Gecikti:" />
          {ust}
        </span>
      ) : (
        <span className="text-xs font-semibold text-slate-700 tabular-nums">{ust}</span>
      )}
    </Hucre>
  );
}

/** Dar ekranda yan yana rozet, geniş ekranda iki satırlı sütun */
function Hucre({ alt = '', children }) {
  return (
    <div className="min-w-0 flex flex-wrap items-center gap-x-1.5 xl:block">
      {children}
      {alt && <div className="text-xs text-slate-500 tabular-nums truncate xl:mt-0.5" title={alt}>{alt}</div>}
    </div>
  );
}

/** Ödeme sözü rozeti / "+ Söz ekle" düğmesi. Borçlar satırı ve ödeme kartı kullanır; readOnly = yalnızca görüntüler */
export function Soz({ hesap, todayIso, acik, onToggle, readOnly = false }) {
  const { soz } = hesap;
  const ortak = { type: 'button', onClick: onToggle, 'aria-expanded': acik };
  if (!soz) {
    if (readOnly) return null;
    return (
      <div>
        <button
          {...ortak}
          aria-label={`${hesap.ad} için ödeme sözü ekle`}
          className="px-2 py-1.5 xl:py-0.5 rounded-md border border-dashed border-slate-300 hover:border-amber-400 hover:bg-amber-50 text-slate-600 hover:text-amber-900 text-xs font-semibold whitespace-nowrap transition"
        >
          + Söz ekle
        </button>
      </div>
    );
  }
  const tarih = kisaTarih(soz.tarih, todayIso);
  const duzen = 'max-w-full min-w-0 text-left flex flex-wrap items-center gap-x-1.5 xl:block';
  const icerik = (
    <>
      {soz.gecti ? (
        <Rozet Icon={AlertTriangle} renk="kirmizi">Söz geçti · {tarih}</Rozet>
      ) : (
        <Rozet Icon={CalendarClock} renk="sari">Söz: {soz.gun === 0 ? 'Bugün' : tarih}</Rozet>
      )}
      {soz.not && <span className="block text-xs text-slate-500 truncate xl:mt-0.5" title={soz.not}>{soz.not}</span>}
    </>
  );
  if (readOnly) return <div className={duzen}>{icerik}</div>;
  return (
    <button {...ortak} title="Sözü düzenle" className={`${duzen} hover:opacity-80 transition`}>
      {icerik}
    </button>
  );
}

function SonIletisim({ iletisim }) {
  const { son, sirada, hata } = iletisim;
  if (sirada) {
    return <Hucre alt="Gönderim bekleniyor"><Rozet Icon={Clock} renk="sari">Sırada</Rozet></Hucre>;
  }
  if (hata) {
    return <Hucre alt={hata.mesaj || 'Tekrar deneyin'}><Rozet Icon={XCircle} renk="kirmizi">Gönderilemedi</Rozet></Hucre>;
  }
  if (!son) return <span className="text-xs font-medium text-slate-500">Mesaj yok</span>;
  const Icon = son.arama ? PhoneCall : MessageCircle;
  return (
    <Hucre alt={formatDateTR(son.tarih)}>
      {!son.arama && son.gun < MESAJ_BEKLEME_GUN ? (
        <Rozet Icon={Check} renk="yesil">{sonIletisimMetni(iletisim)}</Rozet>
      ) : (
        <span className="text-xs font-medium text-slate-600 inline-flex items-center gap-1 tabular-nums">
          <Icon className={IKON} aria-hidden="true" />
          {sonIletisimMetni(iletisim)}
        </span>
      )}
    </Hucre>
  );
}

function aySonu(iso) {
  const [y, m] = iso.split('-').map(Number);
  return `${iso.slice(0, 7)}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
}

export function SozFormu({ hesap, todayIso, onKaydet, onKaldir, onVazgec, className = 'border-t px-4 sm:px-5' }) {
  const { soz } = hesap;
  const [tarih, setTarih] = useState(soz?.tarih || '');
  const [not, setNot] = useState(soz?.not || '');
  const [mesgul, setMesgul] = useState(false);
  const gecerli = Boolean(tarih) && (tarih >= todayIso || tarih === soz?.tarih);
  const calistir = async (fn) => {
    if (mesgul) return;
    setMesgul(true);
    await fn();
    setMesgul(false);
  };
  const girdi = 'rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20';
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (gecerli) calistir(() => onKaydet(hesap, { tarih, not }));
      }}
      onKeyDown={(e) => e.key === 'Escape' && onVazgec()}
      className={`bg-amber-50/70 border-amber-200 py-2.5 flex flex-wrap items-center gap-2 ${className}`}
    >
      {[
        ['Yarın', addDaysIso(todayIso, 1)],
        ['Haftaya', addDaysIso(todayIso, 7)],
        ['Ay sonu', aySonu(todayIso)],
      ].map(([ad, gun]) => (
        <button
          key={ad}
          type="button"
          aria-pressed={tarih === gun}
          onClick={() => setTarih(gun)}
          className={`px-2.5 py-1.5 rounded-lg border border-amber-300 text-xs font-semibold text-amber-900 ${tarih === gun ? 'bg-amber-200' : 'bg-white hover:bg-amber-100'}`}
        >
          {ad}
        </button>
      ))}
      <input
        type="date"
        required
        autoFocus
        aria-label="Söz tarihi"
        min={soz?.gecti ? soz.tarih : todayIso}
        value={tarih}
        onChange={(e) => setTarih(e.target.value)}
        className={girdi}
      />
      <input
        type="text"
        maxLength={200}
        value={not}
        onChange={(e) => setNot(e.target.value)}
        aria-label="Söz notu"
        placeholder="Kısa not (ör. Maaş günü ödeyecek)"
        className={`flex-1 min-w-[12rem] ${girdi}`}
      />
      <button
        type="submit"
        disabled={!gecerli || mesgul}
        className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white text-sm font-semibold"
      >
        Kaydet
      </button>
      <button type="button" onClick={onVazgec} className="px-2 py-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
        Vazgeç
      </button>
      {soz && (
        <button
          type="button"
          disabled={mesgul}
          onClick={() => calistir(() => onKaldir(soz))}
          className="ml-auto inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
        >
          <Trash2 className={IKON} aria-hidden="true" />
          Sözü Kaldır
        </button>
      )}
    </form>
  );
}

const SOZ_DURUMU = {
  aktif: ['Aktif', 'sari', 'text-amber-800'],
  tutuldu: ['Tutuldu', 'yesil', 'text-emerald-700'],
  gecti: ['Günü geçti', 'kirmizi', 'text-rose-700'],
  ertelendi: ['Ertelendi', 'gri', 'text-slate-500'],
};

function olayBicimi(o, ortak) {
  if (o.tip === 'odeme') {
    const ek = [o.yontem && `(${o.yontem})`, ortak && o.hasta].filter(Boolean).join(' · ');
    return {
      Icon: Banknote,
      renk: 'text-emerald-700',
      baslik: o.devir ? `Sistemden önce ödenmiş: ${formatTL(o.tutar)}` : `Ödeme alındı: ${formatTL(o.tutar)}`,
      ek,
    };
  }
  if (o.tip === 'arama') return { Icon: PhoneCall, renk: 'text-indigo-700', baslik: 'Arandı', detay: o.metin };
  if (o.tip === 'soz') {
    const [etiket, rozet, renk] = SOZ_DURUMU[o.durum];
    return { Icon: CalendarClock, renk, baslik: 'Ödeme sözü', rozet: [etiket, rozet], ek: `Hedef: ${formatDateTR(o.hedef)}`, detay: o.metin };
  }
  if (o.durum === 'bekliyor' || o.durum === 'gonderiliyor') {
    return { Icon: Clock, renk: 'text-amber-800', baslik: 'Ödeme hatırlatması sırada', detay: 'Gönderim saatinde iletilecek' };
  }
  if (o.durum !== 'gonderildi') {
    return { Icon: XCircle, renk: 'text-rose-700', baslik: 'Mesaj gönderilemedi', detay: o.hata, detayRenk: 'text-rose-700' };
  }
  return {
    Icon: MessageCircle,
    renk: 'text-teal-700',
    baslik: o.manuel ? "WhatsApp'tan hatırlatıldı (manuel)" : 'Ödeme hatırlatması gönderildi (WP)',
    detay: o.metin,
  };
}

const saat = (zaman) =>
  zaman.length > 10 ? new Date(zaman).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '';

function KayitSil({ onSil }) {
  const [soruluyor, setSoruluyor] = useState(false);
  if (!soruluyor) {
    return (
      <button
        type="button"
        onClick={() => setSoruluyor(true)}
        className="ml-auto shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition"
      >
        <Trash2 className={IKON} aria-hidden="true" />
        Sil
      </button>
    );
  }
  return (
    <span className="ml-auto shrink-0 inline-flex items-center gap-2 text-xs text-slate-700">
      Silinsin mi?
      <button type="button" autoFocus onClick={onSil} className="text-rose-700 font-bold hover:underline">Evet</button>
      <button type="button" onClick={() => setSoruluyor(false)} className="text-slate-600 hover:underline">İptal</button>
    </span>
  );
}

const ILK_KAYIT = 8;

function Detay({ hesap, onOpenPatient, onKayitSil }) {
  const [hepsi, setHepsi] = useState(false);
  const olaylar = zamanCizgisi(hesap);
  const ortak = hesap.uyeler.length > 1;
  return (
    <div className="bg-slate-50/80 border-t border-slate-200 px-4 sm:px-5 py-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
        <span className="text-xs sm:text-sm text-slate-600 tabular-nums">
          Toplam: {formatTL(hesap.toplam)} · Ödenen: {formatTL(hesap.odenen)} · <strong className="text-rose-700">Kalan: {formatTL(hesap.kalan)}</strong>
        </span>
        <span className="flex flex-wrap gap-1.5">
          {hesap.uyeler.map((u) => (
            <button
              key={u.hastaAdi}
              type="button"
              onClick={() => onOpenPatient(u.hastaAdi)}
              className="px-3 py-1.5 rounded-lg border border-teal-300 bg-white hover:bg-teal-50 text-teal-800 text-xs font-semibold"
            >
              {ortak ? `${u.hastaAdi} Kartı →` : 'Hasta Kartını Aç →'}
            </button>
          ))}
        </span>
      </div>
      {olaylar.length === 0 ? (
        <p className="text-sm text-slate-600">Henüz ödeme, mesaj veya söz kaydı yok.</p>
      ) : (
        <ol className="border-l-2 border-slate-200 ml-2 pl-4 space-y-2.5">
          {(hepsi ? olaylar : olaylar.slice(0, ILK_KAYIT)).map((o) => {
            const { Icon, renk, baslik, rozet, ek, detay, detayRenk = 'text-slate-500' } = olayBicimi(o, ortak);
            return (
              <li key={o.id} className="flex items-start gap-2 text-sm">
                <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${renk}`} aria-hidden="true" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-xs text-slate-600 tabular-nums">
                      {o.gun ? `${formatDateTR(o.gun)} ${o.tip === 'mesaj' ? saat(o.zaman) : ''}`.trim() : 'Tarih yok'}
                    </span>
                    <strong className="text-slate-900">{baslik}</strong>
                    {rozet && <span className={`${ROZET} ${RENK[rozet[1]]}`}>{rozet[0]}</span>}
                    {ek && <span className="text-xs text-slate-600 tabular-nums">{ek}</span>}
                  </div>
                  {detay && <p className={`text-xs line-clamp-1 ${detayRenk}`} title={detay}>{detay}</p>}
                </div>
                {o.logId && o.manuel && <KayitSil onSil={() => onKayitSil(o.logId)} />}
              </li>
            );
          })}
        </ol>
      )}
      {!hepsi && olaylar.length > ILK_KAYIT && (
        <button type="button" onClick={() => setHepsi(true)} className="text-sm font-semibold text-teal-700 hover:underline">
          Tüm geçmişi göster ({olaylar.length - ILK_KAYIT} kayıt daha)
        </button>
      )}
    </div>
  );
}

/** Onay kutusu: seçilemeyen satırda da odaklanır ve nedenini söyler */
function Secim({ hesap, secili, onSec }) {
  const kilitli = Boolean(hesap.secilemez);
  return (
    <span title={kilitli ? `Seçilemez: ${hesap.secilemez}` : undefined} className="inline-flex p-1 -m-1">
      <input
        type="checkbox"
        checked={secili && !kilitli}
        aria-disabled={kilitli}
        aria-label={kilitli ? `${hesap.ad}, seçilemez: ${hesap.secilemez}` : `${hesap.ad} hesabını seç`}
        onChange={() => onSec(hesap)}
        className={`w-4 h-4 accent-emerald-600 ${kilitli ? 'opacity-35 cursor-not-allowed' : 'cursor-pointer'}`}
      />
    </span>
  );
}

export default function BorcSatiri({
  hesap,
  todayIso,
  secili,
  acik,
  sozAcik,
  telefonKaydedildi,
  onSec,
  onAc,
  onSozAc,
  onHatirlat,
  onTelefonKaydet,
  onSozKaydet,
  onSozKaldir,
  onKayitSil,
  onOpenPatient,
}) {
  const satirRef = useRef(null);
  // Söz şeridi kapanınca odak kaybolmasın
  const oncekiSoz = useRef(sozAcik);
  useEffect(() => {
    if (oncekiSoz.current && !sozAcik) {
      const dugmeler = satirRef.current?.querySelectorAll('[data-soz] button, [data-soz-mobil]') || [];
      [...dugmeler].find((b) => b.offsetParent !== null)?.focus({ preventScroll: true });
    }
    oncekiSoz.current = sozAcik;
  }, [sozAcik]);

  // Mesajı sırada olan ya da yeni mesaj giden hesapta düğme geri planda durur
  const mesajGun = hesap.iletisim.sonMesaj?.gun ?? Infinity;
  const sessiz = Boolean(hesap.iletisim.sirada) || mesajGun < MESAJ_BEKLEME_GUN;

  const zemin = hesap.soz?.gecti
    ? 'bg-rose-50/40 hover:bg-rose-50/70 shadow-[inset_4px_0_0_var(--color-rose-600)]'
    : secili
    ? 'bg-emerald-50/50 hover:bg-emerald-50/80'
    : acik
    ? 'bg-slate-50/70'
    : 'bg-white hover:bg-slate-50/80';

  return (
    <li ref={satirRef}>
      <div
        onClick={(e) => {
          // Fare kolaylığı; klavye ve ekran okuyucu için asıl kontrol ok düğmesidir
          if (!e.target.closest('button, input, form') && !window.getSelection()?.toString()) onAc();
        }}
        className={`px-4 sm:px-5 py-2.5 cursor-pointer transition grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 gap-y-2 ${BORC_GRID} ${zemin}`}
      >
        <div className="pt-0.5 xl:pt-0 xl:text-center"><Secim hesap={hesap} secili={secili} onSec={onSec} /></div>
        <div className="contents xl:block xl:min-w-0">
          <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-sm sm:text-[0.9375rem] font-bold text-slate-900">{hesap.ad}</span>
            {hesap.uyeler.length > 1 && <Rozet Icon={Users} renk="mor">Ortak</Rozet>}
          </div>
          {hesap.telefon.gecerli ? (
            <div className="col-start-2 col-span-2 row-start-2 -mt-1.5 xl:mt-0.5 flex flex-wrap items-center gap-x-2 text-xs sm:text-sm text-slate-600 tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Phone className={IKON} aria-hidden="true" />
                {formatTurkishPhoneInput(hesap.telefon.raw)}
              </span>
              {telefonKaydedildi && (
                <span role="status" className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                  <Check className={IKON} aria-hidden="true" />
                  Kaydedildi
                </span>
              )}
            </div>
          ) : (
            <TelefonGirisi hesap={hesap} onKaydet={onTelefonKaydet} />
          )}
        </div>
        <div className="col-start-3 row-start-1 xl:col-start-auto xl:row-start-auto text-right xl:pr-4 text-base font-extrabold text-rose-700 tabular-nums whitespace-nowrap">{formatTL(hesap.kalan)}</div>
        <div className="col-span-3 sm:col-span-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 xl:contents">
          <SonOdeme hesap={hesap} todayIso={todayIso} />
          <div data-soz className={`min-w-0 ${hesap.soz ? '' : 'hidden sm:block'}`}><Soz hesap={hesap} todayIso={todayIso} acik={sozAcik} onToggle={onSozAc} /></div>
          <SonIletisim iletisim={hesap.iletisim} />
        </div>
        <div className="col-span-3 sm:col-span-1 flex items-center justify-end gap-1.5">
          {!hesap.soz && (
            <button
              type="button"
              data-soz-mobil
              aria-expanded={sozAcik}
              aria-label={`${hesap.ad} için ödeme sözü ekle`}
              onClick={onSozAc}
              className="sm:hidden min-h-9 px-3 py-1.5 rounded-lg border border-dashed border-slate-300 bg-white hover:border-amber-400 hover:bg-amber-50 text-slate-700 text-xs font-semibold whitespace-nowrap transition"
            >
              + Söz ekle
            </button>
          )}
          <button
            type="button"
            onClick={onHatirlat}
            aria-label={`${hesap.ad} hesabına hatırlat`}
            className={`flex-1 sm:flex-none min-h-9 xl:min-h-0 px-3 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold transition ${
              sessiz
                ? 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                : 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
            }`}
          >
            Hatırlat
          </button>
          <button
            type="button"
            onClick={onAc}
            aria-expanded={acik}
            aria-label={`${hesap.ad} geçmişi`}
            className="min-h-9 xl:min-h-0 px-2 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-600"
          >
            {acik ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>
      {sozAcik && (
        <SozFormu hesap={hesap} todayIso={todayIso} onKaydet={onSozKaydet} onKaldir={onSozKaldir} onVazgec={onSozAc} />
      )}
      {acik && <Detay hesap={hesap} onOpenPatient={onOpenPatient} onKayitSil={onKayitSil} />}
    </li>
  );
}
