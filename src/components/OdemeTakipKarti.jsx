import { useMemo } from 'react';
import { AlertTriangle, Wallet } from 'lucide-react';
import { buildBorcHesaplari } from '../lib/borcTakip';
import { formatTL, toIsoDateLocal } from '../lib/utils';

const key = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');

export function odemeGecikmeMetni(takip) {
  const sure = takip.gecenGun === null ? 'Ödeme tarihi bilinmiyor' : `${takip.gecenGun} gündür ödeme yok`;
  return takip.soz?.gecti ? `Söz günü geçti · ${sure}` : sure;
}

/** Excel "Ödeme Durumu" sütunu (hasta listesindeki özet satırından) */
export function odemeDurumuMetni(p) {
  if (!p) return '';
  if (p.odemeTakip?.gecikti) return odemeGecikmeMetni(p.odemeTakip);
  if (p.bakiye > 0) return 'Borçlu';
  if (p.bakiye < 0) return 'Avans';
  return p.toplamTutar > 0 ? 'Ödendi' : '';
}

/** Orto / cerrahi listelerinde hasta adından genel cari bilgisine erişim */
export function hastaHaritasi(patients = []) {
  return new Map(patients.map((p) => [key(p.hastaAdi), p]));
}

export const hastaBul = (harita, hastaAdi) => harita.get(key(hastaAdi));

/** Borçlu / 1 Aydır Ödemeyen onay kutuları (hasta listesindeki tasarım) */
export function BorcFiltreleri({ onlyDebtors, onDebtors, onlyOdemeyen, onOdemeyen }) {
  const cls = 'inline-flex items-center gap-2 cursor-pointer select-none px-3 py-2 rounded-xl border border-slate-200 bg-slate-50';
  return (
    <div className="flex flex-wrap gap-2">
      <label className={cls}>
        <input type="checkbox" checked={onlyDebtors} onChange={(e) => onDebtors(e.target.checked)} className="w-4 h-4 accent-rose-600" />
        <span className="text-sm font-semibold text-slate-700 whitespace-nowrap">Borçlu</span>
      </label>
      <label title="Borcu olan ve son ödemesinin üstünden 1 aydan fazla geçen hastalar" className={cls}>
        <input type="checkbox" checked={onlyOdemeyen} onChange={(e) => onOdemeyen(e.target.checked)} className="w-4 h-4 accent-rose-600" />
        <span className="text-sm font-semibold text-slate-700 whitespace-nowrap">1 Aydır Ödemeyen</span>
      </label>
    </div>
  );
}

/** Satırda genel bakiye ve ödeme gecikmesi */
export function GenelBorcBilgisi({ patient }) {
  if (!patient || (!(patient.bakiye > 0) && !patient.odemeTakip?.gecikti)) return null;
  return (
    <div className="flex flex-wrap gap-x-2 text-xs font-bold text-rose-700 tabular-nums">
      {patient.bakiye > 0 && <span>Genel bakiye: {formatTL(patient.bakiye)}</span>}
      {patient.odemeTakip?.gecikti && <span>{odemeGecikmeMetni(patient.odemeTakip)}</span>}
    </div>
  );
}

/** Ana sayfa: borçların tek satırlık özeti; tıklanınca Borçlar sayfası açılır */
export default function OdemeTakipKarti({ patients = [], onOpenTab }) {
  const hesaplar = useMemo(() => buildBorcHesaplari({ patients, todayIso: toIsoDateLocal(new Date()) }), [patients]);
  if (hesaplar.length === 0) return null;
  const sozGecen = hesaplar.filter((h) => h.soz?.gecti).length;
  const odemeyen = hesaplar.filter((h) => h.buAyOdemedi).length;
  return (
    <button
      type="button"
      onClick={onOpenTab}
      className="w-full text-left bg-white hover:bg-slate-50 border border-slate-200 hover:border-rose-300 rounded-2xl shadow-sm px-4 sm:px-5 py-3 transition flex flex-wrap items-center justify-between gap-2"
    >
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-base font-bold text-slate-900 inline-flex items-center gap-1.5">
          <Wallet className="w-5 h-5 text-rose-600" aria-hidden="true" />
          Borçlar
        </span>
        <span className="text-sm text-slate-700 tabular-nums">
          <strong className="text-rose-700">{formatTL(hesaplar.reduce((t, h) => t + h.kalan, 0))}</strong> · {hesaplar.length} hesap
        </span>
        {sozGecen > 0 && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-rose-300 bg-rose-50 text-rose-800 text-xs font-bold tabular-nums">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {sozGecen} söz günü geçti
          </span>
        )}
        {odemeyen > 0 && <span className="text-xs sm:text-sm text-slate-600 tabular-nums">{odemeyen} bu ay ödemedi</span>}
      </span>
      <span className="text-sm font-semibold text-teal-700 whitespace-nowrap">Borçları Aç →</span>
    </button>
  );
}
