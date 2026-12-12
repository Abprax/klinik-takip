import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Layers, X } from 'lucide-react';
import { getProtezVakaVerisi, saveGecmisProtezAdimlari } from '../lib/api';
import { buildDonusumAdimlari, buildProtezVakalari } from '../lib/protezVakalari';
import { formatDateTR, toIsoDateLocal } from '../lib/utils';

// Vaka renkleri (diş şeması şeridi ve kart noktası)
export const VAKA_RENKLERI = ['#6366f1', '#f59e0b', '#e11d48', '#0891b2', '#65a30d', '#c026d3', '#ea580c', '#0d9488'];

/**
 * Hastanın protez vakalarını yükler. records verilirse (hasta sayfası) yeniden çekilmez;
 * records değişince (kayıt eklendi / silindi) lab ve randevular da tazelenir.
 */
export function useProtezVakalari(hastaAdi, records = null) {
  const [raw, setRaw] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    if (!hastaAdi) return;
    try {
      const res = await getProtezVakaVerisi(hastaAdi, { withRecords: !records });
      setRaw(res);
      setError('');
    } catch (err) {
      setError(err?.message || 'Protez vakaları yüklenemedi.');
    }
  }, [hastaAdi, records]);
  useEffect(() => {
    load();
  }, [load]);

  const data = useMemo(() => {
    if (!raw) return null;
    const res = buildProtezVakalari({
      records: records || raw.records || [],
      labItems: raw.labItems,
      appointments: raw.appointments,
      today: toIsoDateLocal(new Date()),
    });
    // Renkler kronolojik sırayla sabit kalsın (eski vaka hep aynı renk)
    const byStart = [...res.vakalar].sort((a, b) =>
      (a.baslangic || a.teslimTarihi || '9').localeCompare(b.baslangic || b.teslimTarihi || '9')
    );
    const colorOf = new Map(byStart.map((v, i) => [v.id, VAKA_RENKLERI[i % VAKA_RENKLERI.length]]));
    return { ...res, vakalar: res.vakalar.map((v) => ({ ...v, renk: colorOf.get(v.id) })) };
  }, [raw, records]);

  return { data, error, reload: load };
}

/** Diş şeması şeritleri: her dişte o dişin en güncel vakası (devam eden öncelikli). */
export function vakaToothMarkers(data) {
  const out = {};
  if (!data) return out;
  // vakalar: devam edenler önce, sonra en yeni teslim → ilk gelen kazanır
  for (const v of data.vakalar) {
    if (v.sokuldu) continue;
    for (const t of v.teeth) {
      if (out[t]) continue;
      out[t] = {
        color: v.renk,
        title: `${v.material || v.aileLabel} · ${v.teslim ? `Teslim ${formatDateTR(v.teslimTarihi) || ''}` : 'Devam ediyor'}`,
      };
    }
  }
  return out;
}

const EVENT_ICON = {
  cerrahi: '🔩',
  klinik: '🦷',
  'lab-gitti': '📦',
  'lab-gidecek': '📦',
  'lab-geldi': '📥',
  'lab-bekleniyor': '⏳',
  planli: '📅',
  sonrasi: '🔧',
};

function eventDate(e) {
  if (e.tarih) return formatDateTR(e.tarih);
  if (e.tur === 'lab-bekleniyor') return 'Bekleniyor';
  return 'Tarih belirsiz';
}

function sureText(gun) {
  if (gun == null || gun <= 0) return '';
  if (gun < 60) return `${gun} gün`;
  const ay = Math.round(gun / 30.4);
  return `${ay} ay`;
}

function ToothChips({ teeth, color }) {
  if (!teeth.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {teeth.map((t) => (
        <span
          key={t}
          className="px-1.5 py-0.5 rounded-md text-xs font-bold border"
          style={color ? { borderColor: color, color } : undefined}
        >
          {t}
        </span>
      ))}
    </span>
  );
}

const KLINIKTE_YAPILDI_BTN =
  'ml-1.5 px-1.5 py-0.5 rounded border border-indigo-200 bg-indigo-50 text-indigo-700 text-[11px] font-bold hover:bg-indigo-100 transition align-middle';

function EventRow({ e, onConvert = null }) {
  const muted = e.tur === 'planli' || e.bekliyor;
  const isTeslim = e.teslimAdimi;
  return (
    <li className="flex items-start gap-2.5 py-1">
      <span className="w-24 shrink-0 text-xs sm:text-sm font-semibold text-slate-500 tabular-nums pt-0.5">
        {eventDate(e)}
      </span>
      <span className="shrink-0 text-base leading-5">{isTeslim ? '✅' : EVENT_ICON[e.tur] || '•'}</span>
      <span className="min-w-0 flex-1">
        <span
          className={`text-sm ${isTeslim ? 'font-bold text-emerald-700' : muted ? 'text-slate-500 italic' : 'text-slate-800'}`}
        >
          {e.label}
        </span>
        {e.saat && <span className="text-xs text-slate-500"> · {e.saat}</span>}
        {e.anamnez && (
          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[11px] font-semibold align-middle">
            anamnez
          </span>
        )}
        {e.anamnez && e.recordId && onConvert && (
          <button
            type="button"
            onClick={() => onConvert(e)}
            className={KLINIKTE_YAPILDI_BTN}
            title="Bu adım klinikte yapıldıysa tarihini girip klinik kaydına çevirin (primsiz, laba işlenmez)"
          >
            Klinikte yapıldı
          </button>
        )}
        {e.labdaGun != null && e.labdaGun >= 0 && (
          <span className="ml-1.5 text-xs text-slate-500">(labda {e.labdaGun} gün)</span>
        )}
      </span>
      {e.oncekindenGun != null && e.oncekindenGun > 0 && (
        <span className="shrink-0 text-xs text-slate-400 tabular-nums pt-0.5">+{e.oncekindenGun} g</span>
      )}
    </li>
  );
}

export function VakaCard({ v, defaultOpen = false, onGecmis = null }) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => setOpen(defaultOpen), [defaultOpen]);
  const title = v.material || v.labTurleri[0] || `${v.aileLabel} Protez`;
  const sure = sureText(v.sureGun);
  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex flex-wrap items-center gap-x-2.5 gap-y-1.5 px-3 sm:px-4 py-2.5 text-left hover:bg-slate-50 transition"
      >
        {open ? (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        )}
        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: v.renk }} />
        <span className="font-bold text-slate-900 text-sm sm:text-[0.9375rem]">{title}</span>
        <ToothChips teeth={v.teeth} color={v.renk} />
        {v.labs.length > 0 && <span className="text-xs sm:text-sm text-slate-500">{v.labs.join(', ')}</span>}
        <span className="ml-auto flex items-center gap-2">
          {sure && <span className="text-xs text-slate-500">{sure}</span>}
          {v.sokuldu ? (
            <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
              Söküldü
            </span>
          ) : v.teslim ? (
            <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Teslim {v.teslimTarihi ? formatDateTR(v.teslimTarihi) : ''}
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
              Devam ediyor
            </span>
          )}
        </span>
      </button>
      {open && (
        <div className="px-3 sm:px-4 pb-3 pt-1 border-t border-slate-100">
          <ol className="divide-y divide-slate-50">
            {v.events.map((e, i) => (
              <EventRow
                key={`${e.recordId || e.labId || e.appointmentId || ''}-${i}`}
                e={e}
                onConvert={
                  onGecmis
                    ? (ev) =>
                        onGecmis({
                          title: 'Anamnez kaydı klinikte yapıldı',
                          rows: [
                            {
                              key: ev.recordId,
                              label: ev.islem,
                              islem: ev.islem,
                              recordId: ev.recordId,
                              teslim: Boolean(ev.teslimAdimi),
                              required: true,
                              defaultTarih: ev.tarih || '',
                            },
                          ],
                        })
                    : null
                }
              />
            ))}
          </ol>
          {v.eksikAdimlar.length > 0 && (
            <p className="mt-2 text-xs sm:text-sm text-slate-400">
              Kaydı olmayan adımlar: {v.eksikAdimlar.map((m) => m.stage).join(', ')}
              {onGecmis && (
                <button
                  type="button"
                  className={KLINIKTE_YAPILDI_BTN}
                  onClick={() =>
                    onGecmis({
                      title: 'Kaydı olmayan adımları ekle',
                      rows: v.eksikAdimlar.map((m) => ({
                        key: m.islem,
                        label: m.stage,
                        islem: m.islem,
                        recordId: '',
                        disNo: v.teeth.join(', '),
                        teslim: false,
                        required: false,
                        defaultChecked: true,
                      })),
                    })
                  }
                >
                  Geçmişe ekle
                </button>
              )}
            </p>
          )}
          {v.sonrasi.length > 0 && (
            <div className="mt-2.5 pt-2 border-t border-dashed border-slate-200">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-400 mb-1">Teslim sonrası</div>
              <ol>
                {v.sonrasi.map((e, i) => (
                  <EventRow key={`s-${e.recordId || e.labId || ''}-${i}`} e={e} />
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Lab sayfasından açılan vaka penceresi: lab kaydının ait olduğu vaka (bulunamazsa hastanın tüm vakaları). */
export function VakaModal({ hasta, labId = '', onClose }) {
  const { data, error } = useProtezVakalari(hasta, null);
  const vakalar = data?.vakalar || [];
  const ait = labId
    ? vakalar.filter((v) => [...v.events, ...v.sonrasi].some((e) => e.labId === labId))
    : [];
  const shown = ait.length ? ait : vakalar;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2 sm:p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-100">
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="w-5 h-5 text-indigo-600 shrink-0" />
            <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">{hasta} — Protez Vakası</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Kapat"
            className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-2">
          {error ? (
            <p className="text-sm text-rose-600">{error}</p>
          ) : !data ? (
            <p className="text-sm text-slate-400">Yükleniyor...</p>
          ) : shown.length === 0 ? (
            <p className="text-sm text-slate-400">Bu hasta için protez vakası bulunamadı.</p>
          ) : (
            <>
              {labId && !ait.length && (
                <p className="text-sm text-slate-500">Bu lab kaydı bir vakaya bağlanamadı; hastanın tüm vakaları:</p>
              )}
              {shown.map((v) => (
                <VakaCard key={v.id} v={v} defaultOpen={ait.length > 0 || !v.teslim} />
              ))}
              {ait.length > 0 && vakalar.length > ait.length && (
                <p className="pt-1 text-xs sm:text-sm text-slate-400">
                  Hastanın diğer {vakalar.length - ait.length} vakası hasta sayfasındaki Protezler bölümünde.
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Geçmiş protez adımlarını girme penceresi. Her satır: tarih (+ isteğe bağlı adımlar için seçim kutusu).
 * recordId olan satır mevcut anamnez kaydını dönüştürür, olmayan yeni kayıt ekler. Hepsi primsiz, laba işlenmez.
 */
function GecmisAdimModal({ title, aciklama = '', rows, onClose, onSave }) {
  const [state, setState] = useState(() =>
    Object.fromEntries(
      rows.map((r) => [r.key, { checked: r.required || Boolean(r.defaultChecked), tarih: r.defaultTarih || '' }])
    )
  );
  const today = toIsoDateLocal(new Date());
  const set = (key, patch) => setState((s) => ({ ...s, [key]: { ...s[key], ...patch } }));
  const submit = () => {
    const chosen = rows.filter((r) => state[r.key]?.checked);
    if (!chosen.length) return onSave(null, 'En az bir adım seçiniz.');
    const eksik = chosen.find((r) => !state[r.key].tarih);
    if (eksik) return onSave(null, `"${eksik.label}" için tarih seçiniz.`);
    const items = chosen.map((r) => ({ ...r, tarih: state[r.key].tarih }));
    return onSave({
      convert: items.filter((r) => r.recordId),
      add: items.filter((r) => !r.recordId),
    });
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-2 sm:p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-100">
          <h3 className="text-base sm:text-lg font-bold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            title="Kapat"
            className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3">
          {aciklama && <p className="text-sm text-slate-600">{aciklama}</p>}
          <div className="space-y-2">
            {rows.map((r) => {
              const st = state[r.key] || {};
              return (
                <div
                  key={r.key}
                  className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2 ${
                    st.checked ? 'border-indigo-200 bg-indigo-50/40' : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(st.checked)}
                      disabled={r.required}
                      onChange={(e) => set(r.key, { checked: e.target.checked })}
                      className="w-4 h-4 accent-indigo-600"
                    />
                    <span className={`text-sm ${st.checked ? 'text-slate-900 font-semibold' : 'text-slate-500'}`}>
                      {r.label}
                    </span>
                    {r.recordId && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[11px] font-semibold">
                        anamnez kaydı
                      </span>
                    )}
                    {r.teslim && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[11px] font-semibold">
                        teslim
                      </span>
                    )}
                  </label>
                  <input
                    type="date"
                    value={st.tarih || ''}
                    max={today}
                    disabled={!st.checked}
                    onChange={(e) => set(r.key, { tarih: e.target.value })}
                    className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-sm disabled:opacity-40"
                  />
                </div>
              );
            })}
          </div>
          <p className="text-xs sm:text-sm text-slate-500">
            Kayıtlar primsiz girilir, lab listesine ve randevulara işlenmez.
          </p>
        </div>
        <div className="flex justify-end gap-2 px-4 sm:px-5 py-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={submit}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
          >
            Kaydet
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Hasta sayfası "Protezler" bölümü. toothFilter verilirse yalnız o dişi içeren vakalar (açık) gösterilir.
 * editable: anamnez kayıtlarını klinik kaydına çevirme ve eksik adımları geçmiş tarihle ekleme (yönetici).
 */
export default function ProtezVakalariPanel({
  data,
  error = '',
  toothFilter = null,
  editable = false,
  hastaAdi = '',
  doktorId = '',
  onChanged,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [gecmis, setGecmis] = useState(null);
  if (error) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm text-sm text-rose-600">{error}</div>
    );
  }
  if (!data) return null;
  const { vakalar, mevcutProtezler, anamnezKayitlari } = data;
  if (vakalar.length === 0 && mevcutProtezler.length === 0 && anamnezKayitlari.length === 0) return null;

  const hasTooth = (teeth) => toothFilter === null || teeth.includes(toothFilter);
  const shownVakalar = vakalar.filter((v) => hasTooth(v.teeth));
  const shownMevcut = mevcutProtezler.filter((m) => hasTooth(m.teeth));
  const shownAnamnez = anamnezKayitlari.filter((a) => hasTooth(a.teeth));
  if (toothFilter !== null && !shownVakalar.length && !shownMevcut.length && !shownAnamnez.length) return null;

  const devam = vakalar.filter((v) => !v.teslim).length;
  const onGecmis = editable ? setGecmis : null;

  const saveGecmis = async (payload, err) => {
    if (err) {
      showToast?.(err, 'error');
      return;
    }
    showLoading?.('Geçmiş adımlar kaydediliyor...');
    try {
      const res = await saveGecmisProtezAdimlari({ hasta: hastaAdi, doktorId, ...payload });
      setGecmis(null);
      showToast?.(res.message, 'success');
      await onChanged?.();
    } catch (e) {
      showToast?.(e.message || 'Geçmiş adımlar kaydedilemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  const openDonusum = (m) =>
    setGecmis({
      title: `${m.material} · ${m.teeth.join(' ') || '—'} — klinikte yapıldı`,
      aciklama:
        'Hatırladığınız adımların tarihini girin, diğerlerinin işaretini kaldırın. Teslim tarihi zorunlu; anamnez kaydı teslim adımına dönüşür.',
      rows: buildDonusumAdimlari({
        material: m.material,
        teeth: m.teeth,
        protezRecordId: m.recordId,
        anamnezKayitlari,
      }).map((r) => ({ ...r, key: `${r.key}-${r.islem}`, disNo: m.teeth.join(', '), defaultChecked: Boolean(r.recordId) })),
    });

  const openTekKayit = (a) =>
    setGecmis({
      title: 'Anamnez kaydı klinikte yapıldı',
      rows: [
        {
          key: a.recordId,
          label: a.islem,
          islem: a.islem,
          recordId: a.recordId,
          teslim: false,
          required: true,
          defaultTarih: a.tarih || '',
        },
      ],
    });

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Layers className="w-5 h-5 text-indigo-600" />
        <h3 className="text-base font-bold text-slate-900">
          {toothFilter !== null ? `Diş ${toothFilter} — Protezler` : 'Protezler'}
        </h3>
        <span className="text-sm text-slate-500">
          {vakalar.length} vaka{devam ? ` · ${devam} devam ediyor` : ''}
        </span>
      </div>

      {shownVakalar.length > 0 && (
        <div className="space-y-2">
          {shownVakalar.map((v) => (
            <VakaCard key={v.id} v={v} defaultOpen={toothFilter !== null || !v.teslim} onGecmis={onGecmis} />
          ))}
        </div>
      )}

      {(shownMevcut.length > 0 || shownAnamnez.length > 0) && (
        <div className="pt-1 space-y-1.5">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-400">Anamnezden (klinik öncesi)</div>
          <div className="flex flex-wrap gap-1.5">
            {shownMevcut.map((m) => (
              <span
                key={m.recordId}
                className={`px-2.5 py-1 rounded-lg text-xs sm:text-sm border ${
                  m.oncekiProtez
                    ? 'bg-slate-50 text-slate-400 border-slate-200'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
                title={m.oncekiProtez ? 'Önceki protez: aynı dişlere sonradan yeni protez yapıldı' : 'Ağızda mevcut protez'}
              >
                <span className={m.oncekiProtez ? 'line-through decoration-slate-300' : ''}>
                  {m.material} · {m.teeth.join(' ') || '—'}
                </span>
                {m.oncekiProtez && <span> (önceki)</span>}
                {editable && m.anamnez && !m.oncekiProtez && (
                  <button type="button" onClick={() => openDonusum(m)} className={KLINIKTE_YAPILDI_BTN}>
                    Klinikte yapıldı
                  </button>
                )}
              </span>
            ))}
            {shownAnamnez.map((a) => (
              <span
                key={a.recordId}
                className="px-2.5 py-1 rounded-lg text-xs sm:text-sm border bg-slate-50 text-slate-700 border-slate-200"
              >
                {a.islem} · {a.teeth.join(' ') || '—'}
                {editable && a.anamnez && (
                  <button type="button" onClick={() => openTekKayit(a)} className={KLINIKTE_YAPILDI_BTN}>
                    Klinikte yapıldı
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {gecmis && (
        <GecmisAdimModal
          title={gecmis.title}
          aciklama={gecmis.aciklama}
          rows={gecmis.rows}
          onClose={() => setGecmis(null)}
          onSave={saveGecmis}
        />
      )}
    </div>
  );
}
