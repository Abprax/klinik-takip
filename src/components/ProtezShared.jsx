import { CalendarPlus, MessageCircle } from 'lucide-react';
import { protezMesaji } from '../lib/protezTakip';
import { formatDateTR } from '../lib/utils';
import { buildWaMeUrl, normalizeTurkishPhoneToE164 } from '../lib/whatsappReminderUtils';
import { BTN, BTN_SATIR } from './CerrahiShared';
import DisSemasi from './DisSemasi';

const RENK = {
  labda: 'bg-sky-50 text-sky-800 border-sky-200',
  gidecek: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  randevu: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  yok: 'bg-amber-50 text-amber-900 border-amber-200',
  hareketsiz: 'bg-rose-50 text-rose-700 border-rose-200',
};
const Rozet = ({ renk, children }) => (
  <span className={`inline-flex px-2 py-0.5 rounded-md border text-xs font-bold tabular-nums ${RENK[renk]}`}>{children}</span>
);

const randevuMetni = (r) => `${formatDateTR(r.tarih)} ${r.baslangicSaati}`.trim();

/** "12 gün önce" / "bugün" */
export function beklemeMetni(gun) {
  if (gun === null || gun === undefined) return 'tarihi belirsiz';
  return gun === 0 ? 'bugün' : `${gun} gün önce`;
}

/** İşin nerede olduğu: tek satır metin (Excel ve rozetler aynı sözleri kullanır) */
export function isDurumMetni(is) {
  if (is.durum === 'labda') return [`Labda: ${is.lab.isAdi}`, is.lab.lab, is.lab.gun !== null && `${is.lab.gun} gün`].filter(Boolean).join(' · ');
  if (is.durum === 'gidecek') return `Laba gidecek: ${is.lab.isAdi}`;
  if (is.durum === 'teslim') return 'Teslim edildi';
  if (is.randevu) return 'Randevulu';
  return is.baslikBitis ? `Başlık iyileşiyor · ${formatDateTR(is.baslikBitis)}` : 'Randevu yok';
}

export function IsRozetleri({ is }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {(is.durum === 'labda' || is.durum === 'gidecek') && <Rozet renk={is.durum}>{isDurumMetni(is)}</Rozet>}
      {is.randevu && (
        <Rozet renk="randevu">
          Randevu {randevuMetni(is.randevu)}
          {is.randevu.tur === 'belirsiz' && ` (${is.randevu.islem || 'işlem yazılmamış'})`}
        </Rozet>
      )}
      {is.baslikBitis && <Rozet renk="gidecek">Başlık iyileşiyor · {formatDateTR(is.baslikBitis)}</Rozet>}
      {is.randevuVerilecek && <Rozet renk="yok">Randevu yok</Rozet>}
      {is.hareketsiz && <Rozet renk="hareketsiz">Hareketsiz: {is.beklemeGun} gün</Rozet>}
      {is.digerRandevu && (
        <span className="text-xs text-slate-500">
          Başka randevusu var: {randevuMetni(is.digerRandevu)} {is.digerRandevu.islem}
        </span>
      )}
    </div>
  );
}

/** Malzeme + dişler */
export function IsAdi({ is }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-slate-800">
      {is.malzeme}
      {is.bolge ? <span className="font-normal text-slate-600">{is.bolge}</span> : is.disler.length > 0 && <DisSemasi teeth={is.disler} size="xs" />}
    </span>
  );
}

/** Son adım ve sıradaki adım */
export function IsAsamasi({ is }) {
  return (
    <div className="text-sm text-slate-600 min-w-0">
      <div>
        Son: {is.son.label || 'kayıt yok'}{' '}
        <span className="text-slate-500 tabular-nums">
          ({is.durum === 'teslim' ? formatDateTR(is.son.tarih) : beklemeMetni(is.beklemeGun)})
        </span>
      </div>
      {is.siradaki && (
        <div>
          Sıradaki: <b className="text-slate-900">{is.siradaki}</b>
        </div>
      )}
      {is.kalanDisler.length > 0 && !is.bolge && <div>Teslim edilmeyen dişler: {is.kalanDisler.join(', ')}</div>}
    </div>
  );
}

/** Randevu Ver · WhatsApp (randevu bekleyen işte; başlık iyileşirken de randevu önceden verilebilir) */
export function ProtezActions({ hasta, telefon, is, klinikAdi, onRandevu }) {
  if (!is.randevuVerilecek && !(is.baslikBitis && !is.randevu)) return null;
  const tel = normalizeTurkishPhoneToE164(telefon);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button type="button" onClick={() => onRandevu(hasta, is)} className={BTN_SATIR}>
        <CalendarPlus className="w-4 h-4" />
        Randevu Ver
      </button>
      {tel.valid ? (
        <a
          href={buildWaMeUrl(tel.normalized, protezMesaji(hasta, is, klinikAdi))}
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
      )}
    </div>
  );
}
