import { CheckCircle2, ClipboardList, Image as ImageIcon, X } from 'lucide-react';
import {
  computePatientOdontogram,
  formatDateTR,
  formatDateTimeTR,
  isImplantPlacementProcedure,
  parseNoteMetadata,
  parseRecordTeeth,
} from '../lib/utils';
import { implantOlcuMetni } from '../lib/cerrahi';
import { SecenekRozeti } from './PlanSecenek';
import { RecordItemCard } from './SharedUI';

const PROTEZ_DURUMU = { takildi: 'Takıldı', cikti: 'Çıktı', devam: 'Üst yapı devam ediyor' };

export default function ToothDetailModal({
  toothNum,
  patientDetail,
  implantlar = [], // cerrahi takibindeki implant ölçüleri (kayitId + diş)
  doctors = [],
  filmUrlCache = {},
  onClose,
  onEditRecord,
  onDeleteRecord,
  onOpenLightbox,
  // Aktif plan kaleminden normal "Yeni İşlem Ekle" penceresini açar: onCompletePlan(planItem, disNo)
  onCompletePlan,
}) {
  if (!toothNum || !patientDetail) return null;

  const toothStr = String(toothNum);
  const plannedItems = (patientDetail.treatmentPlans || []).filter(
    (p) =>
      (p.durum === 'Planlandı' || p.durum === 'Onaylandı') && parseRecordTeeth(p.disNo).includes(toothNum)
  );
  const recs = (patientDetail.records || []).filter((r) =>
    parseRecordTeeth(r.disNo).includes(toothNum)
  );
  const odoMap = computePatientOdontogram(patientDetail.records || []);
  const toothState = odoMap[toothNum] || null;
  const implantPlacements = recs.filter(
    (r) => isImplantPlacementProcedure(r.islem) && !parseNoteMetadata(r.not).revisedTo
  );
  const films = (patientDetail.films || []).filter((f) =>
    String(f.disNo || '')
      .split(',')
      .map((s) => s.trim())
      .includes(toothStr)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 py-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-5 border border-slate-100 space-y-4 my-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Diş {toothNum} — Tedavi &amp; Film Geçmişi
            </h3>
            <p className="text-xs text-slate-500">
              {patientDetail.hastaAdi} ({recs.length} işlem • {films.length} film)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto space-y-4">
          {toothState?.ponticType && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-semibold ${
                toothState.ponticType === 'G'
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <span>
                {toothState.ponticType === 'G'
                  ? 'İmplant Üstü Gövde (G)'
                  : 'İmplant Üstü Kanat (K)'}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[11px] font-extrabold text-white ${
                  toothState.ponticType === 'G' ? 'bg-indigo-600' : 'bg-amber-600'
                }`}
              >
                {toothState.ponticType}
              </span>
            </div>
          )}

          {implantPlacements.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                İmplant Bilgisi
              </div>
              {implantPlacements.map((imp) => {
                const meta = parseNoteMetadata(imp.not);
                const olcu = implantlar.find((i) => i.kayitId === imp.id && i.dis === toothStr);
                const satirlar = [
                  ['Marka', olcu?.marka || meta.implantBrand || 'Belirtilmemiş'],
                  ['Çap × Boy', olcu ? implantOlcuMetni(olcu) || 'girilmedi' : 'girilmedi'],
                  ['REF', olcu?.ref || '—'],
                  ['LOT', olcu?.lot || '—'],
                  ['Tarih', formatDateTR(imp.tarih, imp.not)],
                  ...(olcu?.sokuldu
                    ? [['Durum', 'Söküldü']]
                    : PROTEZ_DURUMU[olcu?.protez]
                    ? [['Protez', PROTEZ_DURUMU[olcu.protez]]]
                    : olcu?.baslik
                    ? [['Durum', 'İyileşme başlığı takılı']]
                    : []),
                ];
                return (
                  <dl key={imp.id} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm text-slate-700">
                    {satirlar.map(([ad, deger]) => (
                      <div key={ad} className="contents">
                        <dt className="font-semibold text-slate-500">{ad}</dt>
                        <dd className="font-semibold text-slate-900 tabular-nums break-words">{deger}</dd>
                      </div>
                    ))}
                  </dl>
                );
              })}
            </div>
          )}

          {plannedItems.length > 0 && (
            <div className="rounded-xl border border-dashed border-amber-400 dark:border-amber-500 bg-amber-50/70 px-3.5 py-2.5 space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5" />
                Planlanan İşlemler ({plannedItems.length})
              </div>
              {plannedItems.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-slate-800">
                      {p.islem}
                      {p.secenek && <SecenekRozeti kod={p.secenek} />}
                    </div>
                    <div className="text-xs text-slate-500">
                      {p.durum === 'Onaylandı' ? 'Hasta onayladı' : 'Planlandı'}
                      {p.disNo ? ` • Diş: ${p.disNo}` : ''}
                      {p.tarih ? ` • ${formatDateTR(p.tarih)}` : ''}
                    </div>
                    {p.not && <div className="text-xs text-slate-500">{p.not}</div>}
                  </div>
                  {onCompletePlan && (
                    <button
                      type="button"
                      onClick={() => onCompletePlan(p, toothStr)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition shrink-0"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Yapıldı İşle
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Tedavi Kayıtları ({recs.length})
            </div>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-100">
              {recs.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  Bu dişe ait işlem kaydı bulunmuyor.
                </div>
              ) : (
                recs.map((r) => (
                  <RecordItemCard
                    key={r.id}
                    rec={r}
                    doctors={doctors}
                    onEdit={onEditRecord}
                    onDelete={onDeleteRecord}
                  />
                ))
              )}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-sky-600" />
              Radyografi Filmleri ({films.length})
            </div>
            {films.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400 rounded-xl border border-slate-100">
                Bu dişi içeren kayıtlı film bulunmuyor.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {films.map((f) => {
                  const url = filmUrlCache[f.storagePath];
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onOpenLightbox && onOpenLightbox(f)}
                      className="text-left rounded-xl border border-slate-200 bg-slate-50 overflow-hidden hover:border-teal-400 hover:shadow-sm transition group"
                    >
                      <div className="relative h-28 bg-slate-900 flex items-center justify-center overflow-hidden">
                        {url ? (
                          <img
                            src={url}
                            alt={f.filmTuru}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                        ) : (
                          <span className="text-[11px] text-slate-300">Yükleniyor...</span>
                        )}
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-900/75 text-white">
                          {f.filmTuru}
                        </span>
                        <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-teal-600/90 text-white">
                          {formatDateTimeTR(f.filmTarihi, f.filmSaati)}
                        </span>
                      </div>
                      {f.not && (
                        <div className="p-2 text-[11px] text-slate-600 truncate bg-white">
                          {f.not}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
}
