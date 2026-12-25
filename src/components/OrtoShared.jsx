import { CalendarPlus, ClipboardCheck, MessageCircle, X } from 'lucide-react';
import { ortoAsama, ortoKontrolMesaji } from '../lib/orto';
import { EVRE_KISA, evreMetni, ORTO_EKSIK_LABEL, evreSuresi, PLAK_TESLIM_GUN } from '../lib/ortoDonem';
import { formatDateTR } from '../lib/utils';
import { buildWaMeUrl, normalizeTurkishPhoneToE164 } from '../lib/whatsappReminderUtils';

export const ORTO_INPUT =
  'w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-violet-500';

export function AsamaBadge({ asama }) {
  const a = ortoAsama(asama);
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-bold whitespace-nowrap ${a.cls}`}>
      {a.label}
    </span>
  );
}

export function OrtoTag({ item }) {
  if (!item) return null;
  return (
    <span
      title="Ortodonti hastası"
      className="inline-flex px-2 py-0.5 rounded-md bg-violet-600 text-white text-xs font-bold whitespace-nowrap"
    >
      Orto · {evreMetni(item)}
    </span>
  );
}

const ROZET = 'inline-flex px-2 py-0.5 rounded-md border text-xs font-bold whitespace-nowrap';

/** Aktif tedavi (mor) / pekiştirme (yeşil) ayrımı her ekranda aynı renkle gösterilir */
export const ORTO_GRUPLARI = {
  aktif: { label: 'Aktif Ortodontik Tedavi', dolu: 'bg-violet-600', cls: 'bg-violet-50 text-violet-800 border-violet-300' },
  pekistirme: { label: 'Pekiştirme (Retainer)', dolu: 'bg-teal-600', cls: 'bg-teal-50 text-teal-800 border-teal-300' },
};
export function GrupRozeti({ grup, children }) {
  return <span className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-bold ${ORTO_GRUPLARI[grup].cls}`}>{children || ORTO_GRUPLARI[grup].label}</span>;
}

/** Kartta bilinmeyenler: "Bilgi Eksik: takılı tedavi, başlangıç". Hasta geldiğinde seans penceresi sorar. */
export function EksikRozeti({ item }) {
  if (!item.eksikler?.length) return null;
  return (
    <span className="inline-flex px-2 py-0.5 rounded-md border text-xs font-bold bg-amber-50 text-amber-900 border-amber-200">
      Bilgi Eksik: {item.eksikler.map((e) => ORTO_EKSIK_LABEL[e]).join(', ')}
    </span>
  );
}

const EVRE_CLS = { aktif: 'bg-violet-600', plak: 'bg-amber-600', pekistirme: 'bg-teal-600' };

/** Hastanın evresi: "[Aktif Tedavi · 15. ay] Alt: Şeffaf Plak"; iki evredeyse alt alta. Evre yoksa kart aşaması. */
export function EvreRozetleri({ item, ozet = true, yatay = false }) {
  if (item.kartsiz) return null;
  if (!item.evreler?.length) {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        {item.asamaBelirsiz ? (
          <span className={`${ROZET} bg-slate-100 text-slate-600 border-slate-200`}>{evreMetni(item)}</span>
        ) : (
          <AsamaBadge asama={item.asama} />
        )}
        {ozet && item.tedaviOzet && <span className="text-sm text-slate-600">Planlanan: {item.tedaviOzet}</span>}
      </span>
    );
  }
  return (
    <span className={`flex gap-1 ${yatay ? 'flex-row flex-wrap gap-x-3' : 'flex-col'}`}>
      {item.evreler.map((e) => {
        const gecikti = e.id === 'plak' && e.gun > PLAK_TESLIM_GUN;
        return (
          <span key={e.id} className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span
              title={e.baslangic ? `${formatDateTR(e.baslangic)} tarihinden beri` : undefined}
              className={`${ROZET} text-white border-transparent tabular-nums ${gecikti ? 'bg-rose-600' : EVRE_CLS[e.id]}`}
            >
              {[EVRE_KISA[e.id], evreSuresi(e)].filter(Boolean).join(' · ')}
            </span>
            {ozet && e.ozet && <span className="text-sm text-slate-700">{e.ozet}</span>}
          </span>
        );
      })}
    </span>
  );
}

/** "5 gün geçti" / "2 gün kaldı" / "Randevu 15.12.2026" → [metin, renk sınıfı] */
export function takipDurumu(item) {
  let text = '';
  let cls = 'bg-slate-100 text-slate-600 border-slate-200';
  const randevuMetni = item.randevu ? `Randevu ${formatDateTR(item.randevu.tarih)} ${item.randevu.baslangicSaati}` : '';
  if (item.randevu && !item.randevuKontrolDisi) {
    text = randevuMetni;
    cls = 'bg-emerald-50 text-emerald-800 border-emerald-200';
  } else if (item.takip === 'gecmis') {
    // Randevusu var ama kontrol penceresinden çok sonra / kontrol dışı işlem için
    text = `${-item.kalanGun} gün geçti${item.randevuKontrolDisi ? ` · ${randevuMetni} (geç)` : ''}`;
    cls = 'bg-rose-50 text-rose-700 border-rose-200';
  } else if (item.takip === 'yaklasan') {
    text = item.kalanGun === 0 ? 'Kontrol günü bugün' : `${item.kalanGun} gün kaldı`;
    cls = 'bg-amber-100 text-amber-900 border-amber-300';
  } else if (item.takip === 'belirsiz') {
    text = 'Kontrol tarihi girilmemiş';
    cls = 'bg-amber-50 text-amber-900 border-amber-200';
  } else if (item.takip === 'normal') {
    text = `${item.kalanGun} gün var`;
  } else if (item.asama === 'hazir') {
    text = 'Randevu bekliyor';
    cls = 'bg-teal-50 text-teal-800 border-teal-200';
  }
  return [text, cls];
}

export function TakipBadge({ item }) {
  const [text, cls] = takipDurumu(item);
  if (!text) return null;
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-bold whitespace-nowrap tabular-nums ${cls}`}>
      {text}
    </span>
  );
}

const ACTION =
  'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition';

/** Randevu ver · WhatsApp · Seans işle (yalnızca yönetici ekranlarında) */
export function OrtoActions({ item, klinikAdi, onRandevu, onSeans }) {
  const tel = normalizeTurkishPhoneToE164(item.telefon);
  const waUrl = tel.valid ? buildWaMeUrl(tel.normalized, ortoKontrolMesaji(item, klinikAdi)) : '';
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {(!item.randevu || item.randevuKontrolDisi) && (
        <button
          type="button"
          onClick={() => onRandevu(item)}
          className={`${ACTION} border-teal-300 bg-white hover:bg-teal-50 text-teal-700`}
        >
          <CalendarPlus className="w-4 h-4" />
          Randevu Ver
        </button>
      )}
      {item.takipte &&
        (!item.randevu || item.randevuKontrolDisi) &&
        (waUrl ? (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Hazır mesajla WhatsApp'ı açar; göndermeden önce metni düzenleyebilirsiniz"
            className={`${ACTION} border-slate-300 bg-white hover:bg-slate-50 text-slate-700`}
          >
            <MessageCircle className="w-4 h-4 text-emerald-600" />
            WhatsApp
          </a>
        ) : (
          <span title={tel.reason} className={`${ACTION} border-slate-200 bg-slate-50 text-slate-500`}>
            Telefon yok
          </span>
        ))}
      {onSeans && (
        <button
          type="button"
          onClick={() => onSeans(item)}
          className={`${ACTION} border-slate-300 bg-white hover:bg-slate-50 text-slate-700`}
        >
          <ClipboardCheck className="w-4 h-4" />
          Seans İşle
        </button>
      )}
    </div>
  );
}

export function ChipGroup({ label, options, value, onChange, allowEmpty = false }) {
  return (
    <div role="group" aria-label={label}>
      <span className="block text-xs font-semibold text-slate-600 mb-1">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const active = o.id === value;
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(active && allowEmpty ? '' : o.id)}
              className={`px-2.5 py-1.5 rounded-lg border text-sm font-semibold transition ${
                active
                  ? 'border-violet-600 bg-violet-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-violet-400'
              }`}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Field({ label, hint = '', children }) {
  return (
    <label className="block min-w-0">
      <span className="block text-xs font-semibold text-slate-600 mb-1">{label}</span>
      {children}
      {hint && <span className="block mt-1 text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function OrtoModal({ title, onClose, onSubmit, footer, children }) {
  return (
    <div className="fixed inset-0 z-40 flex items-start sm:items-center justify-center bg-slate-900/50 px-3 py-4 overflow-y-auto">
      <form
        onSubmit={onSubmit}
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-3xl w-full my-auto"
      >
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-200">
          <h3 className="text-lg font-bold text-slate-900 truncate">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            title="Kapat"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-4 sm:px-5 py-4 space-y-4">{children}</div>
        <div className="flex flex-wrap justify-end gap-2 px-4 sm:px-5 py-3 border-t border-slate-200">{footer}</div>
      </form>
    </div>
  );
}
