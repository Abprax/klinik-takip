// Cerrahi, Ortodonti ve Protez listelerinin / "Randevulu Hastalar" görünümünün ortak parçaları.
import { formatDateTR, formatDoctorName } from '../lib/utils';

/** Tüm İşlemler (N) + yalnızca hastası olan işlem grupları. Sayılar hasta sayısıdır. */
export function IslemFiltresi({ gruplar, toplam, secili, onSec, aktifCls, baslik = 'İşlem Filtresi', tumuLabel = 'Tüm İşlemler' }) {
  const secenekler = [{ id: 'tumu', label: tumuLabel, sayi: toplam }, ...gruplar.filter((g) => g.sayi > 0)];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-bold text-slate-500 mr-1">{baslik}</span>
      {secenekler.map((g) => (
        <button
          key={g.id}
          type="button"
          aria-pressed={secili === g.id}
          onClick={() => onSec(g.id)}
          className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
            secili === g.id ? aktifCls : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600'
          }`}
        >
          {g.label} ({g.sayi})
        </button>
      ))}
    </div>
  );
}

export const hekimAdi = (doctors, id) => {
  const doc = doctors.find((d) => d.id === id);
  return doc ? formatDoctorName(doc) : '';
};

/** Her randevu için: tarih/saat rozeti + yapılacak işlem + hekim */
export function RandevuSatirlari({ randevular, doctors, islemMetni }) {
  return (
    <div className="min-w-0 space-y-1">
      {randevular.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="inline-flex px-2 py-0.5 rounded-md border bg-emerald-50 text-emerald-800 border-emerald-200 text-xs font-bold tabular-nums whitespace-nowrap">
            {formatDateTR(r.tarih)} {r.baslangicSaati}
          </span>
          <span className="text-sm text-slate-700">{islemMetni(r)}</span>
          {hekimAdi(doctors, r.doktorId) && <span className="text-xs text-slate-500">{hekimAdi(doctors, r.doktorId)}</span>}
        </div>
      ))}
    </div>
  );
}
