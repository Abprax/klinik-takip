import { formatTL } from '../lib/utils';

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
