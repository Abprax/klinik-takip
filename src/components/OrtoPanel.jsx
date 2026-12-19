import { Pencil, Trash2 } from 'lucide-react';
import { ortoAralikLabel, ortoTedaviLabel } from '../lib/orto';
import { useRole } from '../lib/role';
import { formatDateTR, formatTL } from '../lib/utils';
import { AsamaBadge, OrtoActions, PekistirmeBadges, PlakBekliyorBadge, TakipBadge } from './OrtoShared';

function Bilgi({ label, children, alt = '' }) {
  return (
    <div className="min-w-0">
      <div className="text-xs font-semibold text-slate-500">{label}</div>
      <div className="text-sm sm:text-base font-bold text-slate-900 tabular-nums">{children}</div>
      {alt && <div className="text-xs text-slate-500">{alt}</div>}
    </div>
  );
}

/** Hasta kartındaki ortodonti bölümü */
export default function OrtoPanel({ item, klinikAdi, onEdit, onRemove, onRandevu, onSeans }) {
  const { isDoctor } = useRole();
  const tedavi = ortoTedaviLabel(item);
  return (
    <section className="bg-white border border-violet-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base sm:text-lg font-bold text-slate-900">Ortodonti</h3>
          <AsamaBadge asama={item.asama} />
          <TakipBadge item={item} />
          <PlakBekliyorBadge item={item} />
        </div>
        {!isDoctor && (
          <div className="flex flex-wrap items-center gap-1.5">
            <OrtoActions item={item} klinikAdi={klinikAdi} onRandevu={onRandevu} onSeans={onSeans} />
            <button
              type="button"
              onClick={() => onEdit(item)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
            >
              <Pencil className="w-4 h-4" />
              Düzenle
            </button>
            <button
              type="button"
              onClick={() => onRemove(item)}
              title="Orto kartını kaldır"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {item.sokumVar && !isDoctor && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-sm text-indigo-900">
          Braket sökümü işlenmiş ama hasta hâlâ Aktif aşamada. Tedavi bittiyse Düzenle&apos;den Pekiştirme aşamasına alın.
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-x-4 gap-y-3">
        <Bilgi label="Tedavi">
          {tedavi || 'Belirlenmedi'}
          {(item.pekistirmeUst || item.pekistirmeAlt) && (
            <div className="mt-1">
              <PekistirmeBadges item={item} />
            </div>
          )}
        </Bilgi>
        <Bilgi
          label="Başlangıç"
          alt={
            item.kacinciAy
              ? item.asama === 'pekistirme' && item.pekistirmeBaslangic
                ? `Pekiştirmede ${item.kacinciAy}. ay`
                : `${item.kacinciAy}. ay`
              : ''
          }
        >
          {item.baslangic ? formatDateTR(item.baslangic) : '—'}
        </Bilgi>
        <Bilgi label="Son Kontrol" alt={item.kontrolSayisi ? `${item.kontrolSayisi} seans işlendi` : ''}>
          {item.sonKontrol ? formatDateTR(item.sonKontrol) : '—'}
        </Bilgi>
        <Bilgi
          label="Sonraki Kontrol"
          alt={item.takipte ? (item.elleSonraki ? 'Özel tarih' : `${ortoAralikLabel(item.kontrolAraligi)} arayla`) : ''}
        >
          {item.sonrakiKontrol ? formatDateTR(item.sonrakiKontrol) : '—'}
        </Bilgi>
        <Bilgi label="Orto Kalan Borç" alt={`${formatTL(item.odenen)} / ${formatTL(item.anlasilan)} ödendi`}>
          <span className={item.kalan > 0 ? 'text-rose-700' : ''}>{formatTL(item.kalan)}</span>
        </Bilgi>
        {item.primYuzde !== null && (
          <Bilgi
            label={`Hekim Payı (%${item.primYuzde})`}
            alt={`Toplam ${formatTL(item.hekimToplam)} · sistem öncesi ödemeler hariç`}
          >
            {formatTL(item.hekimOdenen)}
          </Bilgi>
        )}
      </div>
      {item.not && <p className="text-sm text-slate-600">{item.not}</p>}
    </section>
  );
}
