import { useMemo, useState } from 'react';
import { MessageCircle, MoreHorizontal, UserCheck } from 'lucide-react';
import { takipSatirlari } from '../lib/anaSayfa';
import { cerrahiMesaji } from '../lib/cerrahi';
import { ortoKontrolMesaji } from '../lib/orto';
import { protezMesaji } from '../lib/protezTakip';
import { useRole } from '../lib/role';
import { bekleyenToplamMetni, sonHaberMetni } from '../lib/teklifTakip';
import { useMedya } from '../lib/useMedya';
import { buildWaMeUrl, normalizeTurkishPhoneToE164 } from '../lib/whatsappReminderUtils';
import { BAGLANTI, Cip, DUGME_IKON, DUGME_SADE, DUGME_SARI, DUGME_TEAL, HastaAdi, Kart } from './BugunOrtak';
import { TeklifKararButonlari } from './TeklifHaberVerModal';

const TURLER = [
  { id: 'Cerrahi', etiket: 'Cerrahi Listesi', sekme: 'cerrahi' },
  { id: 'Protez', etiket: 'Protez Listesi', sekme: 'protez' },
  { id: 'Orto', etiket: 'Orto Listesi', sekme: 'orto' },
];

function WhatsApp({ telefon, mesaj, yazili = false }) {
  const tel = normalizeTurkishPhoneToE164(telefon);
  const cls = `${DUGME_SADE} ${yazili ? '' : DUGME_IKON}`;
  if (!tel.valid) {
    return (
      <span title={tel.reason || 'Telefon yok'} aria-label="Telefon yok" className={`${cls} opacity-45 cursor-not-allowed`}>
        <MessageCircle className="w-4 h-4" aria-hidden="true" />
        {yazili && 'Telefon yok'}
      </span>
    );
  }
  return (
    <a
      href={buildWaMeUrl(tel.normalized, mesaj())}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="WhatsApp mesajı gönder"
      title="Hazır mesajla WhatsApp'ı açar; göndermeden önce metni düzenleyebilirsiniz"
      className={cls}
    >
      <MessageCircle className="w-4 h-4 text-emerald-600" aria-hidden="true" />
      {yazili && 'WhatsApp'}
    </a>
  );
}

/** Satırda en çok iki düğme durur; kalanı "···" ile altta açılır. */
function TakipSatiri({ s, turYaz, islemler, acik, onAcik, onOpenPatient }) {
  const { gorunen, gizli } = islemler ? islemler(s) : { gorunen: null, gizli: null };
  return (
    <div className="px-4 sm:px-5 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <HastaAdi hasta={s.hasta} onOpenPatient={onOpenPatient} />
        <Cip renk={s.acil ? 'kirmizi' : 'sari'}>{s.rozet}</Cip>
      </div>
      <div className="mt-0.5 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-1.5">
        <p className="basis-full sm:basis-0 sm:flex-1 min-w-0 truncate text-sm text-slate-500" title={s.ayrinti}>
          {turYaz && `${s.tur} · `}
          {s.ayrinti}
        </p>
        {gorunen && (
          <div className="flex flex-1 sm:flex-none gap-1.5 shrink-0">
            {gorunen}
            {gizli && (
              <button type="button" onClick={onAcik} aria-label="Diğer işlemler" aria-expanded={acik} title="Diğer işlemler" className={`${DUGME_SADE} ${DUGME_IKON}`}>
                <MoreHorizontal className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>
      {acik && gizli && <div className="mt-1.5 flex flex-wrap justify-end gap-1.5">{gizli}</div>}
    </div>
  );
}

function KararSatiri({ k, tutar, acik, onAcik, onOpenPatient, onHaberVer, onKarar }) {
  const renk = k.gecenGun >= 15 ? 'kirmizi' : k.gecenGun >= 6 ? 'sari' : 'sade';
  return (
    <div className="px-4 sm:px-5 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <HastaAdi hasta={k.hastaAdi} onOpenPatient={onOpenPatient} />
        <span className="flex items-center gap-2 shrink-0">
          {k.bekleyenTutarlar[0] > 0 && (
            <span
              title={k.bekleyenTutarlar.length > 1 ? 'Seçenek A / Seçenek B' : undefined}
              className="text-sm font-semibold text-slate-700 tabular-nums"
            >
              {k.bekleyenTutarlar.map((t) => tutar(t)).join(' / ')}
            </span>
          )}
          <Cip renk={renk}>{k.gecenGun} gün</Cip>
        </span>
      </div>
      <div className="mt-0.5 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-1.5">
        <p className="basis-full sm:basis-0 sm:flex-1 min-w-0 truncate text-sm text-slate-500">
          {k.teklifTakip?.sonHaberTarihi ? `Son haber: ${sonHaberMetni(k.teklifTakip)}` : sonHaberMetni(k.teklifTakip)}
        </p>
        <div className="flex flex-1 sm:flex-none gap-1.5 shrink-0">
          <button type="button" onClick={() => onHaberVer?.(k)} className={`${DUGME_TEAL} flex-1 sm:flex-none`}>
            Haber Ver
          </button>
          <button type="button" onClick={onAcik} aria-expanded={acik} className={`${DUGME_SADE} flex-1 sm:flex-none`}>
            Karar {acik ? '▴' : '▾'}
          </button>
        </div>
      </div>
      {acik && (
        <div className="mt-1.5">
          <TeklifKararButonlari
            teklif={k.teklifTakip}
            secenekler={k.teklifFiyat?.fiyat ? [] : k.teklifFiyat?.secenekler}
            onKarar={(payload) => onKarar?.({ ...payload, hasta: k.hastaAdi })}
          />
        </div>
      )}
    </div>
  );
}

/** Ana sayfa: randevu verilmesi gereken cerrahi, protez ve orto hastaları ile teklif kararı beklenenler */
export default function TakiplerKarti({
  takipler,
  cerrahiData,
  protezKlinikAdi,
  ortoData,
  kararlar,
  tutar,
  onOpenPatient,
  onSwitchTab,
  onCerrahiAction,
  onProtezRandevu,
  onOrtoRandevu,
  onHaberVer,
  onKarar,
}) {
  const { isDoctor } = useRole();
  const genis = useMedya('(min-width: 1536px)');
  const [secim, setSecim] = useState('');
  const [tumunuAc, setTumunuAc] = useState(false);
  const [acikSatir, setAcikSatir] = useState('');
  const satirlar = useMemo(() => takipSatirlari(takipler), [takipler]);

  // Klinik takip yoksa kararlar açılır; kullanıcı seçtiyse onun seçimi geçerlidir
  const sekme = secim || (satirlar.length === 0 && kararlar.length > 0 ? 'Karar' : 'Tümü');
  const kararda = sekme === 'Karar';
  const liste = kararda ? kararlar : sekme === 'Tümü' ? satirlar : satirlar.filter((s) => s.tur === sekme);
  const ilk = genis ? 6 : 4;
  const gorunen = tumunuAc ? liste : liste.slice(0, ilk);
  const hedef = kararda ? { etiket: 'Hastalar', sekme: 'hastalar' } : TURLER.find((t) => t.id === sekme);
  const ac = (id) => setAcikSatir((v) => (v === id ? '' : id));

  const islemler = (s) => {
    const randevu = (onClick) => (
      <button key="randevu" type="button" onClick={onClick} className={`${DUGME_TEAL} flex-1 sm:flex-none`}>
        Randevu
      </button>
    );
    if (s.tur === 'Protez') {
      return {
        gorunen: (
          <>
            {randevu(() => onProtezRandevu(s.hasta, s.is))}
            <WhatsApp telefon={s.telefon} mesaj={() => protezMesaji(s.hasta, s.is, protezKlinikAdi)} />
          </>
        ),
      };
    }
    if (s.tur === 'Orto') {
      const i = s.orto;
      if (i.randevu && !i.randevuKontrolDisi) return { gorunen: null };
      return {
        gorunen: (
          <>
            {randevu(() => onOrtoRandevu(i))}
            {i.takipte && <WhatsApp telefon={s.telefon} mesaj={() => ortoKontrolMesaji(i, ortoData.klinikAdi)} />}
          </>
        ),
      };
    }
    const { item, gorev } = s;
    const mesaj = () => cerrahiMesaji(item, gorev, cerrahiData.klinikAdi);
    const kontrol = (gorev?.tur === 'dikis' || gorev?.tur === 'kontrol') && (
      <button type="button" onClick={() => onCerrahiAction('kontrol', item, { gorev })} className={DUGME_SADE}>
        {gorev.tur === 'dikis' ? 'Dikiş Alındı' : 'Kontrol Yapıldı'}
      </button>
    );
    const form = s.formTarihi && (
      <button
        type="button"
        onClick={() => onCerrahiAction('bilgi', item, { tarih: s.formTarihi })}
        title="Ameliyat sonrası bilgilendirme formu"
        className={`${DUGME_SARI} flex-1 sm:flex-none`}
      >
        Form Ver
      </button>
    );
    return {
      gorunen: (
        <>
          {form}
          {gorev && randevu(() => onCerrahiAction('randevu', item, { gorev }))}
          {gorev && !form && <WhatsApp telefon={s.telefon} mesaj={mesaj} />}
        </>
      ),
      gizli: gorev && (form || kontrol) ? (
        <>
          {form && <WhatsApp telefon={s.telefon} mesaj={mesaj} yazili />}
          {kontrol}
        </>
      ) : null,
    };
  };

  const sekmeDugmesi = (id, sayi) => (
    <button
      key={id}
      type="button"
      aria-pressed={sekme === id}
      onClick={() => {
        setSecim(id);
        setTumunuAc(false);
        setAcikSatir('');
      }}
      className={`shrink-0 min-h-11 sm:min-h-0 px-1.5 sm:px-2 py-2 border-b-2 text-sm whitespace-nowrap tabular-nums transition ${
        sekme === id ? 'border-teal-600 text-teal-700 font-semibold' : 'border-transparent text-slate-500 hover:text-slate-900'
      }`}
    >
      {id} {sayi}
    </button>
  );

  return (
    <Kart>
      <h3 className="px-4 sm:px-5 pt-3 text-base font-bold text-slate-900 flex items-center gap-2">
        <UserCheck className="w-[1.125rem] h-[1.125rem] text-teal-600" aria-hidden="true" />
        Takipler
      </h3>
      <div className="px-2.5 sm:px-3 flex sm:gap-0.5 overflow-x-auto border-b border-slate-100">
        {sekmeDugmesi('Tümü', satirlar.length)}
        {TURLER.map((t) => sekmeDugmesi(t.id, satirlar.filter((s) => s.tur === t.id).length))}
        <span className="w-px my-2.5 sm:mx-1 bg-slate-200 shrink-0" aria-hidden="true" />
        {sekmeDugmesi('Karar', kararlar.length)}
      </div>
      <div className="divide-y divide-slate-100">
        {gorunen.map((s) =>
          kararda ? (
            <KararSatiri
              key={s.hastaAdi}
              k={s}
              tutar={tutar}
              acik={acikSatir === s.hastaAdi}
              onAcik={() => ac(s.hastaAdi)}
              onOpenPatient={onOpenPatient}
              onHaberVer={onHaberVer}
              onKarar={onKarar}
            />
          ) : (
            <TakipSatiri
              key={s.id}
              s={s}
              turYaz={sekme === 'Tümü'}
              islemler={isDoctor ? null : islemler}
              acik={acikSatir === s.id}
              onAcik={() => ac(s.id)}
              onOpenPatient={onOpenPatient}
            />
          )
        )}
        {liste.length === 0 && <p className="px-4 sm:px-5 py-4 text-sm text-slate-500">Bu başlıkta bekleyen hasta yok.</p>}
      </div>
      {(liste.length > ilk || hedef) && (
        <div className="px-4 sm:px-5 py-0 sm:py-2 flex flex-wrap items-center justify-between gap-x-3 bg-slate-50 border-t border-slate-100">
          {liste.length > ilk && (
            <button type="button" aria-expanded={tumunuAc} onClick={() => setTumunuAc((v) => !v)} className={BAGLANTI}>
              {tumunuAc ? 'Listeyi kısalt' : `+${liste.length - ilk} takip daha`}
            </button>
          )}
          {kararda && !isDoctor && liste.length > 0 && (
            <span className="text-sm text-slate-600 tabular-nums">
              Toplam {bekleyenToplamMetni(liste.map((k) => k.bekleyenTutarlar), tutar)}
            </span>
          )}
          {hedef && (
            <button type="button" onClick={() => onSwitchTab(hedef.sekme)} className={`${BAGLANTI} ml-auto`}>
              {hedef.etiket} →
            </button>
          )}
        </div>
      )}
    </Kart>
  );
}
