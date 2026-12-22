import { CalendarPlus, ClipboardCheck, FileText, MessageCircle } from 'lucide-react';
import { cerrahiAsama, cerrahiMesaji, GOREV_TURLERI } from '../lib/cerrahi';
import { formatDateTR } from '../lib/utils';
import { buildWaMeUrl, normalizeTurkishPhoneToE164 } from '../lib/whatsappReminderUtils';

export const BTN =
  'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition';
export const BTN_ANA = `${BTN} border-indigo-600 bg-indigo-600 hover:bg-indigo-700 text-white`;
/** Liste satırlarında her satırda tekrar eden asıl düğme: dolu renk yerine çerçeveli */
export const BTN_SATIR = `${BTN} border-teal-300 bg-white hover:bg-teal-50 text-teal-700`;
export const BTN_SADE = `${BTN} border-slate-300 bg-white hover:bg-slate-50 text-slate-700`;

export function CerrahiAsamaBadge({ asama }) {
  const a = cerrahiAsama(asama);
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-bold whitespace-nowrap ${a.cls}`}>{a.label}</span>
  );
}

export function CerrahiTag({ item }) {
  if (!item || item.asama === 'bitti' || item.asama === 'birakti') return null;
  return (
    <span
      title="Cerrahi takibindeki hasta"
      className="inline-flex px-2 py-0.5 rounded-md bg-indigo-600 text-white text-xs font-bold whitespace-nowrap"
    >
      Cerrahi · {cerrahiAsama(item.asama).label}
    </span>
  );
}

export function gorevDurumu(g) {
  if (g.randevu) {
    return [`randevu ${formatDateTR(g.randevu.tarih)} ${g.randevu.baslangicSaati}`, 'bg-emerald-50 text-emerald-800 border-emerald-200'];
  }
  if (g.durum === 'gecmis') return [`${g.gecikmeGun} gün geçti`, 'bg-rose-50 text-rose-700 border-rose-200'];
  if (g.durum === 'zamani') {
    if (g.belirsiz) return ['zamanı geldi (başlık tarihi belirsiz)', 'bg-amber-100 text-amber-900 border-amber-300'];
    return g.erken
      ? [`bakılabilir, hedef ${formatDateTR(g.hedef)}`, 'bg-amber-50 text-amber-900 border-amber-200']
      : ['zamanı geldi', 'bg-amber-100 text-amber-900 border-amber-300'];
  }
  if (g.durum === 'yaklasan') return [`${g.kalanGun} gün kaldı`, 'bg-amber-50 text-amber-900 border-amber-200'];
  return [formatDateTR(g.tarih), 'bg-slate-100 text-slate-600 border-slate-200'];
}

const zamanTR = (z) => (z ? new Date(z).toLocaleDateString('tr-TR') : '');

/** Ameliyat sonrası bilgilendirme formunun durumu: metin + renk */
export function bilgiDurumGorunumu(bilgi) {
  if (!bilgi) return null;
  if (bilgi.durum === 'teslim') {
    const nasil = {
      otomatik: 'WhatsApp ile otomatik gönderildi',
      whatsapp: "WhatsApp'tan elle gönderildi",
      elden: 'Elden verildi',
    }[bilgi.yontem];
    const tarih = bilgi.yontem === 'otomatik' ? zamanTR(bilgi.zaman) : formatDateTR(bilgi.tarih);
    return { metin: `${nasil}${tarih ? ` (${tarih})` : ''}`, cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
  }
  if (bilgi.durum === 'sirada') {
    return {
      metin: bilgi.gonderiliyor ? 'WhatsApp ile gönderiliyor' : 'WhatsApp sırasında',
      cls: 'bg-sky-50 text-sky-800 border-sky-200',
    };
  }
  if (bilgi.durum === 'hata') return { metin: 'Otomatik gönderilemedi', cls: 'bg-rose-50 text-rose-800 border-rose-200' };
  return { metin: 'Verilmedi', cls: 'bg-amber-50 text-amber-900 border-amber-200' };
}

/** "Bilgilendirme: Elden verildi (12.12.2026)". onClick verilirse formu açar. */
export function BilgiBadge({ bilgi, onClick = null }) {
  const g = bilgiDurumGorunumu(bilgi);
  if (!g) return null;
  const cls = `inline-flex px-2 py-0.5 rounded-md border text-xs font-bold whitespace-nowrap ${g.cls}`;
  const metin = `Bilgilendirme: ${g.metin}`;
  return onClick ? (
    <button type="button" onClick={onClick} title="Bilgilendirme formunu aç" className={`${cls} hover:underline`}>
      {metin}
    </button>
  ) : (
    <span className={cls}>{metin}</span>
  );
}

export function BilgiEksikBadge() {
  return (
    <span className="inline-flex px-2 py-0.5 rounded-md border border-amber-300 bg-amber-100 text-amber-900 text-xs font-bold whitespace-nowrap">
      Bilgilendirme verilmedi
    </span>
  );
}

export function BilgiButonu({ onClick }) {
  return (
    <button type="button" onClick={onClick} className={BTN_SADE}>
      <FileText className="w-4 h-4" />
      Bilgilendirme
    </button>
  );
}

/** "Dikiş Alımı: zamanı geldi" */
export function GorevBadge({ gorev }) {
  const [metin, cls] = gorevDurumu(gorev);
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-bold tabular-nums ${cls}`}>
      {GOREV_TURLERI[gorev.tur]}: {metin}
    </span>
  );
}

/** Randevu ver · WhatsApp · İşle (yalnızca yönetici ekranlarında). gorev yoksa ameliyat öncesi hasta içindir. */
export function CerrahiActions({ item, gorev = null, klinikAdi, onAction }) {
  const tel = normalizeTurkishPhoneToE164(item.telefon);
  const randevu = gorev ? gorev.randevu : item.randevu;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {!randevu && (
        <button type="button" onClick={() => onAction('randevu', item, { gorev })} className={BTN_SATIR}>
          <CalendarPlus className="w-4 h-4" />
          Randevu Ver
        </button>
      )}
      {!randevu &&
        (tel.valid ? (
          <a
            href={buildWaMeUrl(tel.normalized, cerrahiMesaji(item, gorev, klinikAdi))}
            target="_blank"
            rel="noopener noreferrer"
            title="Hazır mesajla WhatsApp'ı açar; göndermeden önce metni düzenleyebilirsiniz"
            className={`${BTN} border-slate-300 bg-white hover:bg-slate-50 text-slate-700`}
          >
            <MessageCircle className="w-4 h-4 text-emerald-600" />
            WhatsApp
          </a>
        ) : (
          <span title={tel.reason} className={`${BTN} border-slate-200 bg-slate-50 text-slate-500`}>
            Telefon yok
          </span>
        ))}
      {gorev && (gorev.tur === 'dikis' || gorev.tur === 'kontrol') && (
        <button type="button" onClick={() => onAction('kontrol', item, { gorev })} className={BTN_SADE}>
          <ClipboardCheck className="w-4 h-4" />
          {gorev.tur === 'dikis' ? 'Dikiş Alındı' : 'Kontrol Yapıldı'}
        </button>
      )}
    </div>
  );
}
