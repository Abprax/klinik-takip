import { CalendarDays, FileText, Pencil, Ruler, Syringe, Trash2 } from 'lucide-react';
import DisSemasi from './DisSemasi';
import { implantOlcuMetni } from '../lib/cerrahi';
import { useRole } from '../lib/role';
import { formatDisNoFdi, formatDateTR, isImplantPlacementProcedure } from '../lib/utils';
import KontrolFilmleri from './KontrolFilmleri';
import { BilgiBadge, BTN_ANA, BTN_SADE, CerrahiActions, CerrahiAsamaBadge, GorevBadge } from './CerrahiShared';

const TOMO = { istendi: 'Tomo istendi', var: 'Tomo var' };
const GIRILMEDI = <span className="text-amber-700">girilmedi</span>;

function ImplantTablosu({ implantlar, eski = false }) {
  const PROTEZ = { takildi: 'Protez takıldı', cikti: 'Protez çıktı', devam: 'Üst yapı devam ediyor' };
  const durum = (i) =>
    i.sokuldu
      ? 'Söküldü'
      : PROTEZ[i.protez] || (eski ? '—' : i.baslik ? 'İyileşiyor · başlık takılı' : 'İyileşiyor');
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead className="text-xs text-slate-500">
          <tr>
            {['Diş', ...(eski ? ['Tarih'] : []), 'Marka', 'Çap × Boy', 'REF', 'LOT', 'Durum'].map((b) => (
              <th key={b} className="px-3.5 py-1.5 font-semibold">{b}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {implantlar.map((i) => (
            <tr key={`${i.kayitId}${i.dis}`}>
              <td className="px-3.5 py-1.5 font-bold text-slate-900">
                {i.dis || '—'}
                {i.immediat && <span className="ml-1.5 text-xs font-semibold text-slate-500">çek-at</span>}
              </td>
              {eski && (
                <td className="px-3.5 py-1.5 tabular-nums whitespace-nowrap">
                  {i.tarihBelirsiz ? <span className="text-slate-400">belirsiz</span> : formatDateTR(i.tarih)}
                </td>
              )}
              <td className="px-3.5 py-1.5">{i.marka || GIRILMEDI}</td>
              <td className="px-3.5 py-1.5 tabular-nums whitespace-nowrap">{implantOlcuMetni(i) || GIRILMEDI}</td>
              <td className="px-3.5 py-1.5 whitespace-nowrap">{i.ref || '—'}</td>
              <td className="px-3.5 py-1.5 whitespace-nowrap">{i.lot || '—'}</td>
              <td className="px-3.5 py-1.5 whitespace-nowrap">{durum(i)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Hasta kartındaki cerrahi bölümü */
export default function CerrahiPanel({
  item,
  klinikAdi,
  tabloHazir = true,
  todayIso,
  filmUrlCache = {},
  onEnsureFilmUrl,
  onOpenLightbox,
  onAction,
}) {
  const { isDoctor } = useRole();
  const yazabilir = !isDoctor && tabloHazir;
  const eskiler = item.implantlar.filter((i) => i.eski);
  const plan = [
    item.planlanan,
    item.implantSayisi && `${item.implantSayisi} implant`,
    item.marka,
    TOMO[item.tomo],
  ].filter(Boolean);

  return (
    <section className="bg-white border border-indigo-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base sm:text-lg font-bold text-slate-900">{item.cerrahiHastasi ? 'Cerrahi' : 'İmplantlar'}</h3>
          {item.cerrahiHastasi && <CerrahiAsamaBadge asama={item.asama} />}
          {item.bekleyenAsama && item.randevu && (
            <span className="text-sm font-semibold text-emerald-800 tabular-nums">
              Randevu {formatDateTR(item.randevu.tarih)} {item.randevu.baslangicSaati}
            </span>
          )}
        </div>
        {!isDoctor && (
          <div className="flex flex-wrap items-center gap-1.5">
            {yazabilir && (
              <button type="button" onClick={() => onAction('ameliyat', item)} className={BTN_ANA}>
                <Syringe className="w-4 h-4" />
                Ameliyat İşle
              </button>
            )}
            {item.ameliyatlar.length > 0 && (
              <button type="button" onClick={() => onAction('bilgi', item)} className={BTN_SADE}>
                <FileText className="w-4 h-4" />
                Hasta Bilgilendirme
              </button>
            )}
            {yazabilir && item.implantlar.length > 0 && (
              <button type="button" onClick={() => onAction('olcu', item)} className={BTN_SADE}>
                <Ruler className="w-4 h-4" />
                İmplant Ölçüleri
              </button>
            )}
            {yazabilir && (
              <button type="button" onClick={() => onAction('kart', item)} className={BTN_SADE}>
                <Pencil className="w-4 h-4" />
                Düzenle
              </button>
            )}
            {yazabilir && (item.gorevler.length > 0 || item.protezIsleri.length > 0) && (
              <button type="button" onClick={() => onAction('kapat', item)} className={BTN_SADE}>
                Takipten Çıkar
              </button>
            )}
            {yazabilir && item.kartId && (
              <button
                type="button"
                onClick={() => onAction('sil', item)}
                title="Cerrahi kartını kaldır"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {item.bekleyenAsama && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
          <span className="text-sm text-slate-800">
            <b>Plan:</b> {plan.length ? plan.join(' · ') : 'girilmedi'}
          </span>
          {!isDoctor && <CerrahiActions item={item} klinikAdi={klinikAdi} onAction={onAction} />}
        </div>
      )}

      {item.gorevler.length > 0 && (
        <div className="space-y-1.5">
          {item.gorevler.map((g) => (
            <div key={`${g.tur}${g.kaynak}${g.dis}`} className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <GorevBadge gorev={g} />
                {g.dis && <span className="text-sm text-slate-600">Diş: <DisSemasi disNo={g.dis} size="xs" /></span>}
                {(g.tur === 'ust_yapi' || g.tur === 'implant') && (
                  <span className="text-xs sm:text-sm text-slate-500">
                    {g.elle
                      ? 'Tarih elle belirlendi'
                      : g.greftli
                      ? 'Kemik tozlu: 6 ay'
                      : 'En az 3 ay'}
                    {g.hepsiBaslikli
                      ? ' · Başlık takılı, doğrudan 1. ölçü'
                      : g.baslikli && g.basliksizDis
                      ? ` · Başlık açılacak: ${g.basliksizDis}`
                      : ''}
                  </span>
                )}
              </div>
              {!isDoctor && g.durum !== 'bekliyor' && (
                <CerrahiActions item={item} gorev={g} klinikAdi={klinikAdi} onAction={onAction} />
              )}
            </div>
          ))}
        </div>
      )}

      {item.kontrolFilmleri && (
        <KontrolFilmleri
          key={item.hasta}
          item={item}
          todayIso={todayIso}
          yazabilir={yazabilir}
          filmUrlCache={filmUrlCache}
          onEnsureFilmUrl={onEnsureFilmUrl}
          onOpenLightbox={onOpenLightbox}
          onAction={onAction}
        />
      )}

      {item.ameliyatlar.map((a) => (
        <div key={a.tarih} className="rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-3.5 py-2 bg-slate-50 text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
            <b className="text-slate-900 tabular-nums">{formatDateTR(a.tarih)}</b>
            <BilgiBadge bilgi={a.bilgi} onClick={isDoctor ? null : () => onAction('bilgi', item, { tarih: a.tarih })} />
            <span className="text-slate-600">
              {a.islemler
                .filter((i) => a.implantlar.length === 0 || !isImplantPlacementProcedure(i.islem))
                .map((i) => [i.islem, i.disNo && `(${formatDisNoFdi(i.disNo)})`].filter(Boolean).join(' '))
                .join(' · ')}
            </span>
          </div>
          {a.implantlar.length > 0 && <ImplantTablosu implantlar={a.implantlar} />}
        </div>
      ))}
      {eskiler.length > 0 && (
        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-3.5 py-2 bg-slate-50 text-sm flex flex-wrap items-center gap-x-2 gap-y-1">
            <b className="text-slate-900">Önceden yapılmış implantlar</b>
            <span className="text-slate-600">anamnez olarak girildi, takip edilmez</span>
            {yazabilir && eskiler.some((i) => i.tarihBelirsiz && !i.sokuldu) && (
              <button type="button" onClick={() => onAction('eskiTarih', item)} className={`${BTN_SADE} ml-auto`}>
                <CalendarDays className="w-4 h-4" />
                Tarih Gir
              </button>
            )}
          </div>
          <ImplantTablosu implantlar={eskiler} eski />
        </div>
      )}
      {item.not && <p className="text-sm text-slate-600">{item.not}</p>}
    </section>
  );
}
