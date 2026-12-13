import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Layers, X } from 'lucide-react';
import { getProtezVakaVerisi, saveGecmisProtezAdimlari, saveProtezDestekDisleri, setProtezOlayTarihi } from '../lib/api';
import { implantOlcuMetni } from '../lib/cerrahi';
import { buildDonusumAdimlari, buildProtezVakalari } from '../lib/protezVakalari';
import { FDI_LOWER, FDI_UPPER } from '../lib/constants';
import { formatDateTR, sortTeethFdi, toIsoDateLocal } from '../lib/utils';
import DisSemasi from './DisSemasi';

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
    // Hareketli protez diş şeridiyle değil, çene bandıyla çizilir (hareketliProtezCizimi)
    if (v.sokuldu || v.bolge || v.aile === 'hareketli') continue;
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

// Hareketli protezin diş şemasındaki kısa adı
const HAREKETLI_KISA = {
  'Total Protez': 'Total',
  'Vakumlu Total Protez': 'Vakumlu Total',
  'Parsiyel Protez': 'Parsiyel',
  'Hassas Tutuculu (Çıtçıtlı) Protez': 'Çıtçıtlı',
  'Hassas Bağlantılı Protez (HBP)': 'HBP',
  'Geçici / İmmediat Protez': 'İmmediat',
};
const TAM_CENE = new Set(['Total Protez', 'Vakumlu Total Protez', 'Geçici / İmmediat Protez']);
const UST_KADRAN = new Set([1, 2, 5, 6]);
const ustDis = (n) => UST_KADRAN.has(Math.floor(n / 10));

/**
 * Diş şemasında hareketli protez çizimi: her çenede (devam eden ya da en son) hareketli protezin
 * kapladığı dişlerin altında renkli şerit + destek dişlerde işaret.
 * Total / immediat: bütün çene. Parsiyel / HBP: çekilmiş (köprü gövdesi / implant olmayan) dişler;
 * bilinmiyorsa kayıttaki dişler, o da yoksa bütün çene.
 * @returns { bantlar: { ust: [...], alt: [...] }, destek: { [dis]: { color, title } } }
 */
export function hareketliProtezCizimi(data, odoMap = {}) {
  const bantlar = { ust: [], alt: [] };
  const destek = {};
  if (!data) return { bantlar, destek };
  const adaylar = [
    ...data.vakalar
      .filter((v) => v.aile === 'hareketli' && !v.sokuldu)
      .map((v) => ({ material: v.material, teeth: v.teeth, bolge: v.bolge, destekDisler: v.destekDisler || [], color: v.renk, durum: v.teslim ? `teslim ${formatDateTR(v.teslimTarihi) || ''}`.trim() : 'devam ediyor' })),
    ...(data.mevcutProtezler || [])
      .filter((m) => m.aile === 'hareketli' && !m.oncekiProtez)
      .map((m) => ({ material: m.material, teeth: m.teeth, bolge: m.bolge, destekDisler: m.destekDisler || [], color: '#64748b', durum: 'anamnez (ağızda)' })),
  ];
  for (const a of adaylar) {
    const kisa = HAREKETLI_KISA[a.material];
    if (!kisa) continue;
    for (const [cene, jaw] of [['ust', FDI_UPPER], ['alt', FDI_LOWER]]) {
      if (bantlar[cene].length) continue; // çenede ilk gelen (devam eden / en yeni) çizilir
      const vakaDisleri = a.teeth.filter((n) => ustDis(n) === (cene === 'ust'));
      if (vakaDisleri.length === 0) continue;
      let kapsanan = jaw;
      if (!TAM_CENE.has(a.material)) {
        const eksik = jaw.filter((n) => odoMap[n]?.extracted && !odoMap[n]?.pontic && !odoMap[n]?.implant);
        kapsanan = eksik.length ? eksik : a.bolge ? jaw : vakaDisleri;
      }
      const ceneDestek = a.destekDisler.filter((n) => ustDis(n) === (cene === 'ust'));
      bantlar[cene].push({
        color: a.color,
        label: kisa,
        title: `${a.material} · ${a.durum}${ceneDestek.length ? ` · destek ${ceneDestek.join(', ')}` : ''}`,
        teeth: new Set(kapsanan),
      });
      ceneDestek.forEach((n) => {
        destek[n] = { color: a.color, title: `${n}: ${kisa} destek dişi` };
      });
    }
  }
  return { bantlar, destek };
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

function BolgeChip({ bolge, color }) {
  return (
    <span className="px-2 py-0.5 rounded-md border text-xs sm:text-sm font-semibold" style={{ color, borderColor: color }}>
      {bolge}
    </span>
  );
}

function ToothChips({ teeth, color }) {
  if (!teeth.length) return null;
  return <DisSemasi teeth={teeth} color={color} />;
}

const KLINIKTE_YAPILDI_BTN =
  'ml-1.5 px-1.5 py-0.5 rounded border border-indigo-200 bg-indigo-50 text-indigo-700 text-[11px] font-bold hover:bg-indigo-100 transition align-middle';

/** "37, 45, 47: OMNIcon Ø4,3 × 8 mm" — aynı ölçüdekiler birlikte */
function implantBilgisi(list) {
  const gruplar = new Map();
  list.forEach((i) => {
    const k = [i.marka, implantOlcuMetni(i)].filter(Boolean).join(' ');
    if (!k) return;
    gruplar.set(k, [...(gruplar.get(k) || []), i.dis]);
  });
  return [...gruplar].map(([k, d]) => `${sortTeethFdi(d.map(Number)).join(', ')}: ${k}`).join(' · ');
}

function EventRow({ e, onConvert = null, onTarih = null, implantlar = [] }) {
  const bilgi = implantBilgisi(implantlar);
  const tarihGirilebilir = !e.anamnez && !e.tarih && (e.recordId || (e.labId && e.tarihBelirsiz));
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
        {bilgi && <span className="text-xs sm:text-sm text-slate-500"> · {bilgi}</span>}
        {e.anamnez && (
          <span
            className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[11px] font-semibold align-middle"
            title="Klinik öncesi / başka yerde yapılmış (anamnez kaydı)"
          >
            {e.tarih ? 'klinik öncesi' : 'anamnez'}
          </span>
        )}
        {e.anamnez && e.recordId && onConvert && (
          <button
            type="button"
            onClick={() => onConvert(e)}
            className={KLINIKTE_YAPILDI_BTN}
            title="Bu adım klinikte yapıldıysa klinik kaydına çevirin (primsiz, laba işlenmez)"
          >
            {e.tarih ? 'Klinikte yapıldıysa çevir' : 'Klinikte yapıldıysa tarih gir'}
          </button>
        )}
        {tarihGirilebilir && onTarih && (
          <button
            type="button"
            onClick={() => onTarih(e)}
            className={KLINIKTE_YAPILDI_BTN}
            title="Bu adımın tarihi girilmemiş; tarihini girin"
          >
            Tarih gir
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

// Anamnez olayını klinik kaydına çevirme penceresi
function donusturSpec(ev) {
  return {
    mode: 'gecmis',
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
  };
}

// Tarihi girilmemiş klinik / lab olayına tarih verme penceresi
function tarihSpec(ev) {
  return {
    mode: 'tarih',
    title: 'Tarih gir',
    aciklama: ev.labId
      ? 'Lab işinin tarihini girin (laba veriliş / labdan geliş).'
      : 'Kaydın tarihini girin. Prim ve ücret değişmez.',
    rows: [
      {
        key: ev.recordId || ev.labId,
        label: ev.label,
        recordId: ev.recordId || '',
        labId: ev.labId || '',
        required: true,
      },
    ],
  };
}

export function VakaCard({ v, defaultOpen = false, onGecmis = null, onDestek = null, implantlar = [] }) {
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
        {v.bolge ? <BolgeChip bolge={v.bolge} color={v.renk} /> : <ToothChips teeth={v.teeth} color={v.renk} />}
        {v.destekDisler?.length > 0 && (
          <span className="text-xs sm:text-sm text-slate-600">
            destek <b className="tabular-nums">{v.destekDisler.join(' ')}</b>
          </span>
        )}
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
                implantlar={e.tur === 'cerrahi' ? implantlar.filter((i) => i.kayitId === e.recordId && v.teeth.includes(Number(i.dis))) : []}
                onConvert={onGecmis ? (ev) => onGecmis(donusturSpec(ev)) : null}
                onTarih={onGecmis ? (ev) => onGecmis(tarihSpec(ev)) : null}
              />
            ))}
          </ol>
          {onDestek && DESTEKLI_MALZEMELER.has(v.material) && (
            <p className="mt-2 text-xs sm:text-sm text-slate-500">
              {v.destekDisler?.length ? <>Destek dişleri: <b className="tabular-nums">{v.destekDisler.join(', ')}</b></> : 'Destek dişleri girilmedi'}
              <button type="button" className={KLINIKTE_YAPILDI_BTN} onClick={() => onDestek(v)}>
                {v.destekDisler?.length ? 'Destek dişlerini düzenle' : 'Destek dişlerini seç'}
              </button>
            </p>
          )}
          {(v.eksikAdimlar.length > 0 || (onGecmis && v.eklenebilirAdimlar.length > 0)) && (
            <p className="mt-2 text-xs sm:text-sm text-slate-400">
              {v.eksikAdimlar.length > 0 && <>Kaydı olmayan adımlar: {v.eksikAdimlar.map((m) => m.stage).join(', ')}</>}
              {onGecmis && v.eklenebilirAdimlar.length > 0 && (
                <button
                  type="button"
                  className={KLINIKTE_YAPILDI_BTN}
                  title="Kaydı olmayan adımları geçmiş tarihle ekleyin (primsiz, laba işlenmez)"
                  onClick={() =>
                    onGecmis({
                      mode: 'gecmis',
                      title: 'Geçmiş adım ekle',
                      aciklama: 'Eklemek istediğiniz adımları işaretleyip tarihlerini girin.',
                      rows: v.eklenebilirAdimlar.map((m) => ({
                        key: m.islem,
                        label: m.stage,
                        islem: m.islem,
                        recordId: '',
                        // Tırnak yuvası destek dişlere açılır
                        disNo:
                          m.islem.includes('Tırnak Yuvası') && v.destekDisler?.length
                            ? v.destekDisler.join(', ')
                            : v.bolge || sortTeethFdi(v.teeth).join(', '),
                        teslim: Boolean(m.teslim),
                        required: false,
                        defaultChecked: m.eksik,
                      })),
                    })
                  }
                >
                  + Adım ekle
                </button>
              )}
            </p>
          )}
          {v.sonrasi.length > 0 && (
            <div className="mt-2.5 pt-2 border-t border-dashed border-slate-200">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-400 mb-1">Teslim sonrası</div>
              <ol>
                {v.sonrasi.map((e, i) => (
                  <EventRow key={`s-${e.recordId || e.labId || ''}-${i}`} e={e} onTarih={onGecmis ? (ev) => onGecmis(tarihSpec(ev)) : null} />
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
export function VakaModal({
  hasta,
  labId = '',
  onClose,
  editable = false,
  doktorId = '',
  onChanged,
  showLoading,
  hideLoading,
  showToast,
}) {
  const { data, error, reload } = useProtezVakalari(hasta, null);
  const duzenle = useVakaDuzenleme({
    hastaAdi: hasta,
    doktorId,
    onChanged: async () => {
      await reload();
      await onChanged?.();
    },
    showLoading,
    hideLoading,
    showToast,
  });
  const onGecmis = editable ? duzenle.open : null;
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
                <VakaCard
                  key={v.id}
                  v={v}
                  defaultOpen={ait.length > 0 || !v.teslim}
                  onGecmis={onGecmis}
                  onDestek={onGecmis ? (vaka) => onGecmis(destekSpec(vaka, data)) : null}
                />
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
      {/* Alt pencerenin tıklamaları vaka penceresini kapatmasın */}
      {duzenle.modal && <div onClick={(e) => e.stopPropagation()}>{duzenle.modal}</div>}
    </div>
  );
}

/**
 * Geçmiş protez adımlarını girme penceresi. Her satır: tarih (+ isteğe bağlı adımlar için seçim kutusu).
 * recordId olan satır mevcut anamnez kaydını dönüştürür, olmayan yeni kayıt ekler. Hepsi primsiz, laba işlenmez.
 */
function GecmisAdimModal({ mode = 'gecmis', title, aciklama = '', rows, onClose, onSave }) {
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
                    {mode !== 'tarih' && r.recordId && (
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
          {mode !== 'tarih' && (
            <p className="text-xs sm:text-sm text-slate-500">
              Kayıtlar primsiz girilir, lab listesine ve randevulara işlenmez.
            </p>
          )}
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

// Destek dişi seçilebilen hareketli protezler (kroşeli parsiyel, çıtçıtlı, HBP)
const DESTEKLI_MALZEMELER = new Set(['Parsiyel Protez', 'Hassas Tutuculu (Çıtçıtlı) Protez', 'Hassas Bağlantılı Protez (HBP)']);

/**
 * Destek dişi önerisi: vakanın çenelerindeki sabit (kron / köprü / implant üstü) protez gruplarının uç dişleri.
 * Ör. üstte 14–24 köprüsü, altta 34–44 köprüsü → 14, 24, 34, 44.
 */
function destekOnerisi(data, v) {
  if (!data) return [];
  const ust = v.teeth.some(ustDis);
  const alt = v.teeth.some((n) => !ustDis(n));
  const sabit = new Set();
  data.vakalar
    .filter((x) => x.aile !== 'hareketli' && !x.sokuldu)
    .forEach((x) => x.teeth.forEach((n) => sabit.add(n)));
  (data.mevcutProtezler || [])
    .filter((m) => m.aile !== 'hareketli' && !m.oncekiProtez)
    .forEach((m) => m.teeth.forEach((n) => sabit.add(n)));
  const out = new Set();
  for (const [jaw, var_] of [[FDI_UPPER, ust], [FDI_LOWER, alt]]) {
    if (!var_) continue;
    // Çenedeki kesintisiz gruplar; her grubun iki ucu
    let grup = [];
    jaw.forEach((n, i) => {
      if (sabit.has(n)) grup.push(n);
      if (grup.length && (!sabit.has(n) || i === jaw.length - 1)) {
        out.add(grup[0]);
        out.add(grup[grup.length - 1]);
        grup = [];
      }
    });
  }
  return sortTeethFdi([...out]);
}

function DestekModal({ spec, onClose, onSave }) {
  const [secili, setSecili] = useState(() => new Set(spec.mevcut.length ? spec.mevcut : spec.oneri));
  const toggle = (n) =>
    setSecili((s) => {
      const x = new Set(s);
      if (x.has(n)) x.delete(n);
      else x.add(n);
      return x;
    });
  const rows = [spec.ust && FDI_UPPER, spec.alt && FDI_LOWER].filter(Boolean);
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-2 sm:p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-100">
          <h3 className="text-base sm:text-lg font-bold text-slate-900">{spec.title}</h3>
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
          <p className="text-sm text-slate-600">
            Protezin tutunduğu dişleri seçin (bağlantı / çıtçıt ya da kroşe olan dişler). Diş şemasında "D" ile işaretlenir.
          </p>
          {spec.oneri.length > 0 && (
            <p className="text-sm text-slate-600">
              Öneri (köprü / kron uçları): <b>{spec.oneri.join(', ')}</b>{' '}
              <button
                type="button"
                onClick={() => setSecili(new Set(spec.oneri))}
                className="ml-1 px-2 py-0.5 rounded border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100"
              >
                Öneriyi uygula
              </button>
            </p>
          )}
          <div className="space-y-1 overflow-x-auto pb-1">
            {rows.map((sira) => (
              <div key={sira[0]} className="grid gap-1 min-w-[34rem]" style={{ gridTemplateColumns: 'repeat(16, minmax(0, 1fr))' }}>
                {sira.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={secili.has(n)}
                    onClick={() => toggle(n)}
                    className={`py-1.5 rounded-lg border text-sm font-bold tabular-nums transition ${
                      secili.has(n)
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : spec.oneri.includes(n)
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-900 hover:border-indigo-500'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <p className="text-sm text-slate-700">
            Seçili: <b>{secili.size ? sortTeethFdi([...secili]).join(', ') : 'yok'}</b>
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
            onClick={() => onSave({ teeth: [...secili] })}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
          >
            Kaydet
          </button>
        </div>
      </div>
    </div>
  );
}

/** Vaka kartından destek dişi penceresini açar */
function destekSpec(v, data) {
  return {
    mode: 'destek',
    title: `${HAREKETLI_KISA[v.material] || v.material} — Destek Dişleri`,
    recordIds: [...v.events, ...v.sonrasi].filter((e) => e.recordId && e.tur !== 'cerrahi').map((e) => e.recordId),
    mevcut: v.destekDisler || [],
    oneri: destekOnerisi(data, v),
    ust: v.teeth.some(ustDis),
    alt: v.teeth.some((n) => !ustDis(n)),
  };
}

/**
 * Vaka düzenleme (geçmiş adım ekleme / anamnezi dönüştürme / tarih girme) penceresi ve kaydı.
 * open(spec): spec = { mode: 'gecmis' | 'tarih', title, aciklama, rows }
 */
function useVakaDuzenleme({ hastaAdi, doktorId, onChanged, showLoading, hideLoading, showToast }) {
  const [spec, setSpec] = useState(null);
  const save = async (payload, err) => {
    if (err) {
      showToast?.(err, 'error');
      return;
    }
    const tarihModu = spec?.mode === 'tarih';
    const destekModu = spec?.mode === 'destek';
    showLoading?.(destekModu ? 'Destek dişleri kaydediliyor...' : tarihModu ? 'Tarih kaydediliyor...' : 'Geçmiş adımlar kaydediliyor...');
    try {
      let message = '';
      if (destekModu) {
        message = (await saveProtezDestekDisleri({ recordIds: spec.recordIds, teeth: payload.teeth })).message;
      } else if (tarihModu) {
        for (const it of [...payload.convert, ...payload.add]) {
          const res = await setProtezOlayTarihi({ recordId: it.recordId, labId: it.labId, tarih: it.tarih });
          message = res.message;
        }
      } else {
        const res = await saveGecmisProtezAdimlari({ hasta: hastaAdi, doktorId, ...payload });
        message = res.message;
      }
      setSpec(null);
      showToast?.(message, 'success');
      await onChanged?.();
    } catch (e) {
      showToast?.(e.message || 'Kaydedilemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };
  const modal = spec?.mode === 'destek' ? (
    <DestekModal spec={spec} onClose={() => setSpec(null)} onSave={save} />
  ) : spec ? (
    <GecmisAdimModal
      mode={spec.mode}
      title={spec.title}
      aciklama={spec.aciklama}
      rows={spec.rows}
      onClose={() => setSpec(null)}
      onSave={save}
    />
  ) : null;
  return { open: setSpec, modal };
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
  implantlar = [],
  onChanged,
  showLoading,
  hideLoading,
  showToast,
}) {
  const duzenle = useVakaDuzenleme({ hastaAdi, doktorId, onChanged, showLoading, hideLoading, showToast });
  const setGecmis = duzenle.open;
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

  const openDonusum = (m) =>
    setGecmis({
      mode: 'gecmis',
      title: `${m.material} · ${m.bolge || sortTeethFdi(m.teeth).join(' ') || '—'} — klinikte yapıldı`,
      aciklama:
        'Hatırladığınız adımların tarihini girin, diğerlerinin işaretini kaldırın. Teslim tarihi zorunlu; anamnez kaydı teslim adımına dönüşür.',
      rows: buildDonusumAdimlari({
        material: m.material,
        teeth: m.teeth,
        protezRecordId: m.recordId,
        anamnezKayitlari,
      }).map((r) => ({ ...r, key: `${r.key}-${r.islem}`, disNo: m.bolge || sortTeethFdi(m.teeth).join(', '), defaultChecked: Boolean(r.recordId) })),
    });

  const openTekKayit = (a) =>
    setGecmis({
      mode: 'gecmis',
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
            <VakaCard
              key={v.id}
              v={v}
              defaultOpen={toothFilter !== null || !v.teslim}
              onGecmis={onGecmis}
              onDestek={onGecmis ? (vaka) => onGecmis(destekSpec(vaka, data)) : null}
              implantlar={implantlar}
            />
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
                  {m.material} · {m.bolge || (m.teeth.length ? <DisSemasi teeth={m.teeth} size="xs" /> : '—')}
                </span>
                {m.oncekiProtez && <span> (önceki)</span>}
                {editable && m.anamnez && !m.oncekiProtez && (
                  <button type="button" onClick={() => openDonusum(m)} className={KLINIKTE_YAPILDI_BTN}>
                    Klinikte yapıldıysa tarih gir
                  </button>
                )}
              </span>
            ))}
            {shownAnamnez.map((a) => (
              <span
                key={a.recordId}
                className="px-2.5 py-1 rounded-lg text-xs sm:text-sm border bg-slate-50 text-slate-700 border-slate-200"
              >
                {a.islem} · {a.teeth.length ? <DisSemasi teeth={a.teeth} size="xs" /> : '—'}
                {editable && a.anamnez && (
                  <button type="button" onClick={() => openTekKayit(a)} className={KLINIKTE_YAPILDI_BTN}>
                    Klinikte yapıldıysa tarih gir
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {duzenle.modal}
    </div>
  );
}
