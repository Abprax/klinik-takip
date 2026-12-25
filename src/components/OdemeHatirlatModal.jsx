import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Clock, MessageCircle, PhoneCall, Send, X } from 'lucide-react';
import { cancelQueuedWaReminder, queueOdemeMesaji, queueOdemeMesajlari, saveOdemeIletisimi } from '../lib/api';
import { DEFAULT_ODEME_MESAJI, MESAJ_BEKLEME_GUN, renderOdemeMesaji } from '../lib/borcTakip';
import { formatDateTR, toIsoDateLocal } from '../lib/utils';
import { buildWaMeUrl, formatTurkishPhoneInput } from '../lib/whatsappReminderUtils';
import { gunMetni, sonIletisimMetni } from './BorcSatiri';

const METIN_KUTUSU =
  'w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-500/20';
const DUGME = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold disabled:opacity-50';

function Uyari({ Icon, children }) {
  return (
    <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-xl px-3 py-2.5 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2">
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      {children}
    </div>
  );
}

function kotaMetni({ sinir, kalan }) {
  if (kalan === 0) return `Bugünkü ${sinir} mesajlık sınır doldu; bu mesajlar yarın sırayla gönderilir.`;
  if (kalan < sinir) return `Bugün için ${kalan} mesaj hakkı kaldı (günlük sınır ${sinir}); kalanlar ertesi gün sırayla gönderilir.`;
  return `Günde en fazla ${sinir} mesaj gider; kalanlar ertesi gün sırayla gönderilir.`;
}

/** Tek hesap: otomatik gönder / WhatsApp'ta aç / arandı. Birden çok hesap: otomatik toplu gönderim. */
export default function OdemeHatirlatModal({ mode, hesaplar, bilgi, onClose, onDone, showToast }) {
  const toplu = mode === 'toplu';
  const hesap = hesaplar[0];
  const klinik = bilgi?.klinik || '';
  const hazirMetin = toplu ? DEFAULT_ODEME_MESAJI : renderOdemeMesaji(DEFAULT_ODEME_MESAJI, { hasta: hesap.telefon.sahip, klinik });
  const [metin, setMetin] = useState(hazirMetin);
  const [mesgul, setMesgul] = useState(false);
  const [aramaAcik, setAramaAcik] = useState(false);
  const [aramaTarihi, setAramaTarihi] = useState(() => toIsoDateLocal(new Date()));
  const [aramaNotu, setAramaNotu] = useState('');
  const pencereRef = useRef(null);

  // Klavye: pencere açılınca odak içeri girer, Tab içeride döner, kapanınca açan düğmeye döner
  useEffect(() => {
    const onceki = document.activeElement;
    pencereRef.current?.focus();
    return () => onceki?.focus?.();
  }, []);
  const tuslar = (e) => {
    if (e.key === 'Escape') onClose();
    if (e.key !== 'Tab') return;
    const liste = [...pencereRef.current.querySelectorAll('button:not(:disabled), input, textarea')];
    const ilk = liste[0];
    const son = liste[liste.length - 1];
    if (e.shiftKey && (document.activeElement === ilk || document.activeElement === pencereRef.current)) {
      e.preventDefault();
      son.focus();
    } else if (!e.shiftKey && document.activeElement === son) {
      e.preventDefault();
      ilk.focus();
    }
  };

  const calistir = async (fn, { kapat = true, mesaj = '' } = {}) => {
    if (mesgul) return;
    setMesgul(true);
    try {
      const res = await fn();
      showToast?.(mesaj || res.message, res.success === false ? 'error' : 'success');
      if (kapat) onClose();
    } catch (err) {
      showToast?.(err?.message || 'İşlem başarısız oldu.', 'error');
    } finally {
      setMesgul(false);
      // Basılan düğme ekrandan kalkabilir; odak pencerede kalsın ki Esc ve Tab çalışsın
      pencereRef.current?.focus();
      onDone();
    }
  };

  const { telefon, iletisim } = hesap;
  const mesajGun = iletisim.sonMesaj?.gun;
  const yakinMesaj = mesajGun !== undefined && mesajGun !== null && mesajGun < MESAJ_BEKLEME_GUN;
  const saatler = bilgi ? `${bilgi.baslangic}–${bilgi.bitis}` : '';

  const whatsappAc = () => {
    window.open(buildWaMeUrl(telefon.normalized, metin), '_blank', 'noopener,noreferrer');
    calistir(() => saveOdemeIletisimi({ hasta: telefon.sahip, tip: 'mesaj', telefon: telefon.raw, metin }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 py-6 overflow-y-auto">
      <div
        ref={pencereRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="odeme-hatirlat-baslik"
        tabIndex={-1}
        onKeyDown={tuslar}
        className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-5 border border-slate-100 space-y-4 my-auto outline-none"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h3 id="odeme-hatirlat-baslik" className="text-base font-bold text-slate-900 flex items-center gap-2 min-w-0">
            <MessageCircle className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
            <span className="truncate">{toplu ? `Toplu Hatırlat (${hesaplar.length} hesap)` : `Hatırlat · ${hesap.ad}`}</span>
          </h3>
          <button type="button" onClick={onClose} aria-label="Kapat" className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        {toplu ? (
          <p className="text-sm text-slate-700">{hesaplar.length} hesap için otomatik ödeme hatırlatması sıraya eklenecek.</p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
            {telefon.gecerli ? (
              <span className="text-slate-600">
                Telefon: <strong className="text-slate-900 tabular-nums">{formatTurkishPhoneInput(telefon.raw)}</strong>
                {hesap.uyeler.length > 1 && ` (${telefon.sahip})`}
                {telefon.iletisim && ' (yakını)'}
              </span>
            ) : (
              <span className="font-semibold text-rose-700">Geçerli telefon numarası yok — WhatsApp gönderilemez</span>
            )}
            <span className="text-xs text-slate-600">Son iletişim: {sonIletisimMetni(iletisim)}</span>
          </div>
        )}

        {!toplu && iletisim.sirada && (
          <Uyari Icon={Clock}>
            <span className="flex-1 min-w-[12rem]">Bu hesabın sırada bekleyen bir ödeme mesajı var.</span>
            {!iletisim.sirada.gonderiliyor && (
              <button
                type="button"
                disabled={mesgul}
                onClick={() => calistir(() => cancelQueuedWaReminder(iletisim.sirada.id), { kapat: false, mesaj: 'Mesaj sıradan çıkarıldı.' })}
                className="px-2.5 py-1 rounded-lg border border-amber-400 bg-white hover:bg-amber-100 text-amber-900 text-xs font-semibold whitespace-nowrap"
              >
                Sıradan Çıkar
              </button>
            )}
          </Uyari>
        )}
        {!toplu && !iletisim.sirada && yakinMesaj && (
          <Uyari Icon={AlertTriangle}>
            <span className="flex-1 min-w-[12rem]">
              Bu hesaba {gunMetni(mesajGun).toLocaleLowerCase('tr-TR')} ({formatDateTR(iletisim.sonMesaj.tarih)}) ödeme hatırlatması
              gönderildi. Yine de göndermek istiyor musunuz?
            </span>
          </Uyari>
        )}
        {toplu && bilgi && hesaplar.length > bilgi.kalan && (
          <Uyari Icon={Clock}>
            <span className="flex-1 min-w-[12rem]">
              {kotaMetni(bilgi)}
            </span>
          </Uyari>
        )}

        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label htmlFor="odeme-mesaji" className="text-xs font-semibold text-slate-600">
              {toplu ? 'Mesaj şablonu ({hasta} ve {klinik} otomatik doldurulur)' : 'Hatırlatma mesajı'}
            </label>
            {metin !== hazirMetin && (
              <button type="button" onClick={() => setMetin(hazirMetin)} className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap">
                Varsayılana dön
              </button>
            )}
          </div>
          <textarea id="odeme-mesaji" rows={5} value={metin} onChange={(e) => setMetin(e.target.value)} className={`${METIN_KUTUSU} min-h-[8.75rem] sm:min-h-0`} />
          <p className="mt-1 text-xs text-slate-500">Gizlilik için mesajda borç tutarı yer almaz.</p>
        </div>

        {toplu && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-sm text-slate-700">
            <div className="text-xs font-semibold text-emerald-800 mb-0.5">Önizleme · {hesap.telefon.sahip}</div>
            {renderOdemeMesaji(metin, { hasta: hesap.telefon.sahip, klinik })}
          </div>
        )}

        {toplu ? (
          <button
            type="button"
            disabled={mesgul || !metin.trim()}
            onClick={() =>
              calistir(() =>
                queueOdemeMesajlari(
                  hesaplar.map((h) => ({
                    hasta: h.telefon.sahip,
                    uyeler: h.uyeler.map((u) => u.hastaAdi),
                    telefon: h.telefon.raw,
                    mesajMetni: renderOdemeMesaji(metin, { hasta: h.telefon.sahip, klinik }),
                  }))
                )
              )
            }
            className={`${DUGME} w-full bg-emerald-700 hover:bg-emerald-800 text-white`}
          >
            <Send className="w-4 h-4" aria-hidden="true" />
            Sıraya Ekle ({hesaplar.length})
          </button>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-[1.15fr_1.15fr_0.8fr] gap-2">
            <button
              type="button"
              disabled={mesgul || !telefon.gecerli || !metin.trim() || Boolean(iletisim.sirada)}
              onClick={() => calistir(() => queueOdemeMesaji({ hasta: telefon.sahip, telefon: telefon.raw, mesajMetni: metin }))}
              className={`${DUGME} bg-emerald-700 hover:bg-emerald-800 text-white`}
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              Otomatik Gönder
            </button>
            <button
              type="button"
              disabled={mesgul || !telefon.gecerli || !metin.trim()}
              onClick={whatsappAc}
              className={`${DUGME} border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800`}
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              WhatsApp&apos;ta Aç
            </button>
            <button
              type="button"
              disabled={mesgul}
              aria-expanded={aramaAcik}
              onClick={() => setAramaAcik((v) => !v)}
              className={`${DUGME} border border-slate-300 bg-white hover:bg-slate-50 text-slate-700`}
            >
              <PhoneCall className="w-4 h-4" aria-hidden="true" />
              Arandı
            </button>
          </div>
        )}

        {aramaAcik && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              calistir(() => saveOdemeIletisimi({ hasta: telefon.sahip, tip: 'arama', telefon: telefon.raw, tarih: aramaTarihi, metin: aramaNotu }));
            }}
            className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2"
          >
            <div className="flex flex-wrap gap-2">
              <input
                type="date"
                required
                aria-label="Arama tarihi"
                max={toIsoDateLocal(new Date())}
                value={aramaTarihi}
                onChange={(e) => setAramaTarihi(e.target.value)}
                className="px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900"
              />
              <input
                type="text"
                maxLength={200}
                aria-label="Arama notu"
                placeholder="Kısa not (isteğe bağlı)"
                value={aramaNotu}
                onChange={(e) => setAramaNotu(e.target.value)}
                className="flex-1 min-w-[10rem] px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900"
              />
            </div>
            <button type="submit" disabled={mesgul} className={`${DUGME} w-full bg-teal-700 hover:bg-teal-800 text-white`}>
              Arandı Olarak Kaydet
            </button>
          </form>
        )}

        {bilgi && (
          <p className="text-xs text-slate-500">
            Otomatik mesajlar {saatler} arasında aralıklı gönderilir{toplu ? ` (günlük sınır: ${bilgi.sinir})` : ''}.
            {!bilgi.bagli && (
              <span className="block mt-1 font-semibold text-amber-800">WhatsApp bağlantısı şu an kapalı; mesajlar bağlanınca gider.</span>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
