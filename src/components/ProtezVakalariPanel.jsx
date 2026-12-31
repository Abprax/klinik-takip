import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Layers, Plus, X } from 'lucide-react';
import {
  getProtezVakaVerisi,
  saveGecmisLabHareketi,
  saveGecmisProtezAdimlari,
  saveProtezDestekDisleri,
  setProtezOlayTarihi,
} from '../lib/api';
import { implantOlcuMetni } from '../lib/cerrahi';
import { LABS } from '../lib/labFlows';
import { protezAsamaTipi } from '../lib/protezAsamaTipi';
import { buildProtezVakalari } from '../lib/protezVakalari';
import AnamnezKlinikSecimModal from './AnamnezKlinikSecimModal';
import { FDI_LOWER, FDI_UPPER } from '../lib/constants';
import { formatDateTR, parseRecordTeeth, sortTeethFdi, toIsoDateLocal } from '../lib/utils';
import DisSemasi from './DisSemasi';
import DoctorSelect from './DoctorSelect';
import ProtezAsamaIkon from './ProtezAsamaIkon';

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

// Hareketli protezin diş şemasındaki türü ve kısa adı. Eski adlar ("Parsiyel Protez", yanlış adlı
// "Hassas Bağlantılı Protez (HBP)") ve lab türü "Parsiyel Protez (HBP)" = Hareketli Bölümlü Protez (HBP).
const HAREKETLI_TUR = {
  'Total Protez': { tur: 'total', kisa: 'Total' },
  'Vakumlu Total Protez': { tur: 'vakumlu_total', kisa: 'Vakumlu Total' },
  'Geçici / İmmediat Protez': { tur: 'immediat', kisa: 'İmmediat' },
  'Hareketli Bölümlü Protez (HBP)': { tur: 'hbp', kisa: 'HBP' },
  'Parsiyel Protez': { tur: 'hbp', kisa: 'HBP' },
  'Hassas Bağlantılı Protez (HBP)': { tur: 'hbp', kisa: 'HBP' },
  'Parsiyel Protez (HBP)': { tur: 'hbp', kisa: 'HBP' },
  'Hassas Tutuculu Protez': { tur: 'hassas', kisa: 'Hassas Tutuculu' },
};
const HAREKETLI_KISA = Object.fromEntries(Object.entries(HAREKETLI_TUR).map(([k, v]) => [k, v.kisa]));
const TAM_CENE_TURLERI = new Set(['total', 'vakumlu_total', 'immediat']);
const UST_KADRAN = new Set([1, 2, 5, 6]);
const ustDis = (n) => UST_KADRAN.has(Math.floor(n / 10));
const VARSAYILAN_BITIS = { sag: 7, sol: 7 };

/** "6'da biter" / "Sağ 6 · Sol 7"; varsayılan 7 bitişte boş */
export function bitisEtiketi(bitis) {
  const b = bitis || VARSAYILAN_BITIS;
  if (b.sag === 7 && b.sol === 7) return '';
  if (b.sag === b.sol) return `${b.sag}'da biter`;
  return `Sağ ${b.sag} · Sol ${b.sol}`;
}

/** Destek dişinin eyere baktığı yön (şemadaki sıra: jaw dizisi soldan sağa) */
function eyerYonu(jaw, n, eyerSet) {
  const idx = jaw.indexOf(n);
  if (idx < 0) return 'both';
  const solKomsu = idx > 0 && eyerSet.has(jaw[idx - 1]);
  const sagKomsu = idx < jaw.length - 1 && eyerSet.has(jaw[idx + 1]);
  if (solKomsu && sagKomsu) return 'both';
  if (solKomsu) return 'left';
  if (sagKomsu) return 'right';
  const solMesafe = jaw.slice(0, idx).reverse().findIndex((t) => eyerSet.has(t));
  const sagMesafe = jaw.slice(idx + 1).findIndex((t) => eyerSet.has(t));
  if (solMesafe >= 0 && sagMesafe >= 0) return solMesafe === sagMesafe ? 'both' : solMesafe < sagMesafe ? 'left' : 'right';
  if (solMesafe >= 0) return 'left';
  if (sagMesafe >= 0) return 'right';
  return 'both';
}

/**
 * Diş şemasında hareketli protez çizimi: her çenede (devam eden ya da en son) hareketli protezin
 * eyer (protez dişi) dişleri + destek dişlerdeki tutucu.
 * - Tam çene (total, vakumlu total, immediat): bütün çene, serbest son bitiş dişine kadar (varsayılan 7; 8'ler hariç).
 * - Kısmi (HBP, hassas tutuculu): çene / bölge ile girildiyse çekilmiş (köprü gövdesi / implant olmayan) dişler;
 *   serbest sonlu uzantıda bitiş dişinden distaldekiler hariç (ara boşluklar kesilmez). Diş numarasıyla
 *   girildiyse yalnız kayıttaki dişler. Destek dişleri hiçbir zaman eyere girmez.
 * @returns { bantlar: { ust: [...], alt: [...] }, destek: { [dis]: { tur, color, title, saddleSide } } }
 */
export function hareketliProtezCizimi(data, odoMap = {}) {
  const bantlar = { ust: [], alt: [] };
  const destek = {};
  if (!data) return { bantlar, destek };
  const adaylar = [
    ...data.vakalar
      .filter((v) => v.aile === 'hareketli' && !v.sokuldu)
      .map((v) => ({
        material: v.material,
        teeth: v.teeth,
        bolge: v.bolge,
        destekDisler: v.destekDisler || [],
        bitis: v.bitis,
        color: v.renk,
        anamnez: false,
        durum: v.teslim ? `teslim ${formatDateTR(v.teslimTarihi) || ''}`.trim() : 'devam ediyor',
      })),
    ...(data.mevcutProtezler || [])
      .filter((m) => m.aile === 'hareketli' && !m.oncekiProtez)
      .map((m) => ({
        material: m.material,
        teeth: m.teeth,
        bolge: m.bolge,
        destekDisler: m.destekDisler || [],
        bitis: m.bitis,
        color: '#64748b',
        anamnez: true,
        durum: 'anamnez (ağızda)',
      })),
  ];
  for (const a of adaylar) {
    const tanim = HAREKETLI_TUR[a.material];
    if (!tanim) continue;
    const { tur, kisa } = tanim;
    const bitis = a.bitis || VARSAYILAN_BITIS;
    // Sağ taraf (1. / 4. bölge) ve sol taraf (2. / 3. bölge) ayrı bitebilir
    const maxUnit = (n) => {
      const q = Math.floor(n / 10);
      return q === 1 || q === 4 ? bitis.sag : bitis.sol;
    };
    // Çenesi yazılmamış tam protez (eski / eksik kayıt): dişsiz çenelere, dişsiz çene yoksa ikisine de çizilir
    const cenesiz = a.teeth.length === 0 && TAM_CENE_TURLERI.has(tur);
    const dissiz = (jaw) => jaw.every((n) => n % 10 === 8 || (odoMap[n]?.extracted && !odoMap[n]?.implant));
    const dissizVar = cenesiz && (dissiz(FDI_UPPER) || dissiz(FDI_LOWER));
    for (const [cene, jaw] of [['ust', FDI_UPPER], ['alt', FDI_LOWER]]) {
      if (bantlar[cene].length) continue; // çenede ilk gelen (devam eden / en yeni) çizilir
      const vakaDisleri = a.teeth.filter((n) => ustDis(n) === (cene === 'ust'));
      if (cenesiz ? dissizVar && !dissiz(jaw) : vakaDisleri.length === 0) continue;
      const ceneDestek = a.destekDisler.filter((n) => ustDis(n) === (cene === 'ust'));
      const destekSet = new Set(ceneDestek);
      let kapsanan;
      if (TAM_CENE_TURLERI.has(tur)) {
        kapsanan = jaw.filter((n) => n % 10 <= maxUnit(n));
      } else if (a.bolge) {
        const bos = (n) => Boolean(odoMap[n]?.extracted && !odoMap[n]?.pontic && !odoMap[n]?.implant) && !destekSet.has(n);
        const eksik = jaw.filter(bos);
        if (eksik.length === 0) {
          kapsanan = jaw.filter((n) => n % 10 <= maxUnit(n) && !destekSet.has(n));
        } else {
          // Her yarı çenede en distaldeki mevcut dişin arkası serbest sondur; orada bitiş dişinden
          // distaldekiler eyere girmez. Ara boşluklar (iki mevcut diş arası) olduğu gibi kalır.
          const serbestSonHaric = new Set();
          const yarilar = [jaw.slice(0, 8), jaw.slice(8).reverse()]; // her ikisi distalden orta hatta
          for (const yari of yarilar) {
            const ilkMevcut = yari.findIndex((n) => !bos(n));
            const serbestSon = ilkMevcut < 0 ? yari : yari.slice(0, ilkMevcut);
            serbestSon.forEach((n) => {
              if (n % 10 > maxUnit(n)) serbestSonHaric.add(n);
            });
          }
          kapsanan = eksik.filter((n) => !serbestSonHaric.has(n));
        }
      } else {
        kapsanan = vakaDisleri.filter((n) => !destekSet.has(n));
      }
      const eyerSet = new Set(kapsanan);
      const bitisLabel = bitisEtiketi(bitis);
      bantlar[cene].push({
        tur,
        color: a.color,
        label: kisa,
        bitisLabel,
        title: `${a.material} · ${a.durum}${ceneDestek.length ? ` · destek ${ceneDestek.join(', ')}` : ''}${
          bitisLabel ? ` · ${bitisLabel}` : ''
        }${cenesiz ? ' · kayıtta çene seçilmemiş' : ''}`,
        teeth: eyerSet,
        bitis,
        anamnez: a.anamnez,
      });
      ceneDestek.forEach((n) => {
        destek[n] = {
          tur,
          color: a.color,
          title: `${n}: ${kisa} destek dişi${tur === 'hassas' ? ' (erkek–dişi tutucu)' : tur === 'hbp' ? ' (kroşe + tırnak)' : ''}`,
          saddleSide: eyerYonu(jaw, n, eyerSet),
        };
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
  'lab-eksik-gitti': '📦',
  'lab-eksik-geldi': '📥',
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

// Zaman çizelgesi satırındaki düğmeler boşluğu kapsayıcıdan alır (gap); satır içinde kullanılanlar ml-1.5 ile
const SATIR_BTN =
  'px-1.5 py-0.5 rounded border border-indigo-200 bg-indigo-50 text-indigo-700 text-[11px] font-bold hover:bg-indigo-100 transition align-middle';
const KLINIKTE_YAPILDI_BTN = `ml-1.5 ${SATIR_BTN}`;

/** "37, 45, 47: OMNIcon Ø4,3 × 8 mm" — aynı ölçüdekiler birlikte */
function implantBilgisi(list) {
  const gruplar = new Map();
  list.forEach((i) => {
    const k = [i.marka, implantOlcuMetni(i)].filter(Boolean).join(' ');
    if (!k) return;
    gruplar.set(k, [...(gruplar.get(k) || []), i.dis]);
  });
  const baslikli = sortTeethFdi(list.filter((i) => i.baslik).map((i) => Number(i.dis)));
  return [
    ...[...gruplar].map(([k, d]) => `${sortTeethFdi(d.map(Number)).join(', ')}: ${k}`),
    ...(baslikli.length ? [`${baslikli.join(', ')}: iyileşme başlığı ameliyatta takıldı`] : []),
  ].join(' · ');
}

function EventRow({ e, aile = '', vakaTeeth = [], vakaBolge = '', onConvert = null, onTarih = null, implantlar = [] }) {
  const bilgi = implantBilgisi(implantlar);
  // Lab hareketlerinde dişler her zaman yazılır; diğer adımlarda yalnız adım vakanın dişlerinden
  // bir kısmında yapıldıysa
  const evTeeth = parseRecordTeeth(e.disNo);
  const isLabEvent = String(e.tur || '').startsWith('lab-');
  const kismiDis =
    !vakaBolge &&
    vakaTeeth.length > 1 &&
    evTeeth.length > 0 &&
    evTeeth.length < vakaTeeth.length &&
    evTeeth.every((t) => vakaTeeth.includes(t));
  let disMetni = '';
  if (isLabEvent) {
    if (evTeeth.length > 0) disMetni = sortTeethFdi(evTeeth).join(', ');
    else disMetni = vakaBolge || (vakaTeeth.length > 0 ? sortTeethFdi(vakaTeeth).join(', ') : '');
  } else if (kismiDis) {
    disMetni = sortTeethFdi(evTeeth).join(', ');
  }
  const ikonTipi = protezAsamaTipi(e, aile);
  // Klinik kaydı her zaman düzenlenebilir; lab satırı yalnız tarihi eksikse
  const duzenlenebilir = !e.anamnez && Boolean(e.recordId || (!e.tarih && (e.eksikLab || (e.labId && e.tarihBelirsiz))));
  const muted = e.tur === 'planli' || e.bekliyor || e.eksikLab;
  const isTeslim = e.teslimAdimi;
  const aksiyonVar = Boolean(e.eksikLab || e.anamnez || (duzenlenebilir && onTarih));
  const gunFarki = e.oncekindenGun != null && e.oncekindenGun > 0 ? `+${e.oncekindenGun} g` : '';
  // Her satır aynı sabit sütunları kullanır: tarih · ikon · işlem · diş · durum/aksiyon · gün farkı.
  // Boş hücreler sm ve üstünde yerini korur; telefonda diş ve aksiyon işlem adının altına iner.
  return (
    <li className="grid grid-cols-[5.5rem_1.25rem_minmax(0,1fr)_auto] sm:grid-cols-[6.5rem_1.25rem_minmax(0,1fr)_5.5rem_9rem_3.5rem] lg:grid-cols-[6.5rem_1.25rem_minmax(0,1fr)_8rem_13rem_3.5rem] items-start gap-x-2 sm:gap-x-2.5 gap-y-1 py-1">
      <span className="text-xs sm:text-sm font-semibold text-slate-500 tabular-nums whitespace-nowrap pt-0.5">
        {eventDate(e)}
      </span>
      <span className="w-5 h-5 flex items-center justify-center text-base leading-5">
        {ikonTipi ? <ProtezAsamaIkon tip={ikonTipi} /> : EVENT_ICON[e.tur] || '•'}
      </span>
      <span className="min-w-0 break-words">
        <span
          className={`text-sm ${isTeslim ? 'font-bold text-emerald-700' : muted ? 'text-slate-500 italic' : 'text-slate-800'}`}
        >
          {e.label}
        </span>
        {e.saat && <span className="text-xs text-slate-500"> · {e.saat}</span>}
        {bilgi && <span className="text-xs sm:text-sm text-slate-500"> · {bilgi}</span>}
        {e.labdaGun != null && e.labdaGun >= 0 && (
          <span className="ml-1.5 text-xs text-slate-500">(labda {e.labdaGun} gün)</span>
        )}
      </span>
      <span className={`min-w-0 sm:text-right max-sm:col-start-3 max-sm:col-span-2 ${disMetni ? '' : 'max-sm:hidden'}`}>
        {disMetni && (
          <span
            className="inline-block px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-semibold tabular-nums"
            title={isLabEvent ? 'Bu lab işinin dişleri' : 'Bu adımın dişleri'}
          >
            {disMetni}
          </span>
        )}
      </span>
      <span
        className={`min-w-0 flex flex-wrap items-center sm:justify-end gap-1.5 max-sm:col-start-3 max-sm:col-span-2 ${
          aksiyonVar ? '' : 'max-sm:hidden'
        }`}
      >
        {e.eksikLab && (
          <span
            className="px-1.5 py-0.5 rounded border border-dashed border-slate-300 text-slate-500 text-[11px] font-semibold"
            title="Bu adımın laboratuvar hareketi kaydedilmemiş"
          >
            Lab kaydı yok
          </span>
        )}
        {e.anamnez && (
          <span
            className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[11px] font-semibold"
            title="Klinik öncesi / başka yerde yapılmış (anamnez kaydı)"
          >
            {e.tarih ? 'klinik öncesi' : 'anamnez'}
          </span>
        )}
        {e.anamnez && e.recordId && onConvert && (
          <button
            type="button"
            onClick={() => onConvert(e.recordId)}
            className={SATIR_BTN}
            title="Bu adım klinikte yapıldıysa klinik kaydına çevirin (primsiz, laba işlenmez)"
          >
            Klinikte yapılanları seç
          </button>
        )}
        {duzenlenebilir && onTarih && (
          <button
            type="button"
            onClick={() => onTarih(e)}
            className={SATIR_BTN}
            title={
              e.eksikLab
                ? 'Laba veriliş / labdan geliş tarihlerini girin'
                : e.recordId
                ? 'Kaydın hekimini, tarihini ve bilgilerini düzenleyin'
                : 'Bu adımın tarihi girilmemiş; tarihini girin'
            }
          >
            Düzenle
          </button>
        )}
      </span>
      <span
        className={`text-right text-xs text-slate-400 tabular-nums whitespace-nowrap pt-0.5 max-sm:col-start-4 max-sm:row-start-1 ${
          gunFarki ? '' : 'max-sm:hidden'
        }`}
      >
        {gunFarki}
      </span>
    </li>
  );
}

// Lab kaydı olmayan adıma veriliş / geliş tarihi girme penceresi
function labGecmisSpec(ev, v) {
  const gidenEksik = ev.tur === 'lab-eksik-gitti' || Boolean(ev.gidenEksik);
  const gelenEksik = ev.tur === 'lab-eksik-geldi' || Boolean(ev.gelenEksik) || Boolean(ev.gelenTarihiBos);
  return {
    mode: 'lab-gecmis',
    title: 'Lab tarihlerini gir',
    lab: v.labs[0] || ev.defaultLab,
    rows: [
      gidenEksik && { key: 'gidenTarih', label: 'Laba veriliş', isAdi: ev.gidenIsAdi },
      gelenEksik && { key: 'gelenTarih', label: 'Labdan geliş', isAdi: ev.gelenIsAdi },
    ].filter(Boolean),
    kayit: {
      doktorId: ev.doktorId || '',
      protezTuru: ev.protezTuru,
      disNo: ev.disNo || v.bolge || sortTeethFdi(v.teeth).join(', '),
      gidenIsAdi: ev.gidenIsAdi,
      gelenIsAdi: ev.gelenIsAdi,
      existingGelenId: ev.existingGelenId || '',
      existingGidenId: ev.existingGidenId || '',
    },
  };
}

// Tarihi girilmemiş klinik / lab olayına tarih verme penceresi
function tarihSpec(ev, v) {
  if (ev.eksikLab) return labGecmisSpec(ev, v);
  return {
    mode: 'tarih',
    title: ev.recordId ? 'Kaydı düzenle' : 'Tarih gir',
    aciklama: ev.labId
      ? 'Lab işinin tarihini girin (laba veriliş / labdan geliş).'
      : 'Kaydın tarihini ve hekimini girin. Prim ve ücret tutarı değişmez.',
    rows: [
      {
        key: ev.recordId || ev.labId,
        label: ev.label,
        recordId: ev.recordId || '',
        labId: ev.labId || '',
        required: true,
        defaultTarih: ev.tarih || '',
        defaultDoktorId: ev.doktorId || '',
      },
    ],
  };
}

export function VakaCard({
  v,
  defaultOpen = false,
  onGecmis = null,
  onKlinikSec = null,
  onDestek = null,
  onEditRecord = null,
  records = [],
  onAddForVaka = null,
  implantlar = [],
}) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => setOpen(defaultOpen), [defaultOpen]);
  const title = [v.material || v.labTurleri[0] || `${v.aileLabel} Protez`, v.birlikteMalzeme].filter(Boolean).join(' + ');
  const sure = sureText(v.sureGun);
  // Klinik kaydı tam düzenleme penceresinde açılır; o yoksa (Lab sayfası) tarih / hekim penceresi
  const duzenleSatiri = (ev) => {
    const kayit = onEditRecord && ev.recordId ? (records || []).find((r) => r.id === ev.recordId) : null;
    if (kayit) onEditRecord(kayit);
    else onGecmis(tarihSpec(ev, v));
  };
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
        {BITISLI_MALZEMELER.has(v.material) && bitisEtiketi(v.bitis) && (
          <span
            className="px-1.5 py-0.5 rounded-md border border-rose-200 bg-rose-50 text-rose-700 text-[11px] sm:text-xs font-bold"
            title="Serbest sonlu protezin bittiği diş (varsayılan 7)"
          >
            {bitisEtiketi(v.bitis)}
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
          ) : v.deliveredTeeth?.length > 0 && v.kalanTeeth?.length > 0 ? (
            <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-teal-50 text-teal-700 border border-teal-200 tabular-nums">
              {/* Çene / bölge ile girilen protezde diş listesi yazılmaz */}
              {v.bolge ? 'Kısmi teslim' : `Kısmi teslim (${v.deliveredTeeth.join(', ')}) · Kalan: ${v.kalanTeeth.join(', ')}`}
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
                key={`${e.recordId || e.labId || e.appointmentId || e.tur}-${i}`}
                e={e}
                aile={v.aile}
                vakaTeeth={v.teeth}
                vakaBolge={v.bolge}
                implantlar={e.tur === 'cerrahi' ? implantlar.filter((i) => i.kayitId === e.recordId && v.teeth.includes(Number(i.dis))) : []}
                onConvert={onKlinikSec}
                onTarih={onGecmis ? duzenleSatiri : null}
              />
            ))}
          </ol>
          {onAddForVaka && (
            <button
              type="button"
              onClick={() => onAddForVaka(v)}
              title="Bu vakanın dişleri seçili olarak yeni işlem ekleyin"
              className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50 text-teal-700 text-xs sm:text-sm font-bold hover:bg-teal-100 transition"
            >
              <Plus className="w-4 h-4" />
              İşlem Ekle
            </button>
          )}
          {onDestek && DESTEKLI_MALZEMELER.has(v.material) && (
            <p className="mt-2 text-xs sm:text-sm text-slate-500">
              {v.destekDisler?.length ? <>Destek dişleri: <b className="tabular-nums">{v.destekDisler.join(', ')}</b></> : 'Destek dişleri girilmedi'}
              {' · '}Serbest son bitişi: <b>{bitisEtiketi(v.bitis) || '7 (varsayılan)'}</b>
              <button type="button" className={KLINIKTE_YAPILDI_BTN} onClick={() => onDestek(v)}>
                {v.destekDisler?.length ? 'Destek & bitiş ayarları' : 'Destek dişlerini seç'}
              </button>
            </p>
          )}
          {onDestek && BITISLI_MALZEMELER.has(v.material) && !DESTEKLI_MALZEMELER.has(v.material) && (
            <p className="mt-2 text-xs sm:text-sm text-slate-500">
              Protez bitiş dişi: <b>{bitisEtiketi(v.bitis) || '7 (varsayılan)'}</b>
              <button type="button" className={KLINIKTE_YAPILDI_BTN} onClick={() => onDestek(v)}>
                {bitisEtiketi(v.bitis) ? 'Bitiş ayarları' : 'Bitiş dişi: 7'}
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
                            : v.bolge || sortTeethFdi(v.anaDisler).join(', '),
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
                  <EventRow key={`s-${e.recordId || e.labId || ''}-${i}`} e={e} aile={v.aile} vakaTeeth={v.teeth} vakaBolge={v.bolge} onTarih={onGecmis ? duzenleSatiri : null} />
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
  doctors = [],
  onChanged,
  showLoading,
  hideLoading,
  showToast,
}) {
  const { data, error, reload } = useProtezVakalari(hasta, null);
  const duzenle = useVakaDuzenleme({
    hastaAdi: hasta,
    doktorId,
    doctors,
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
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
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
function GecmisAdimModal({ mode = 'gecmis', title, aciklama = '', rows, doctors = [], onClose, onSave }) {
  const [state, setState] = useState(() =>
    Object.fromEntries(
      rows.map((r) => [
        r.key,
        { checked: r.required || Boolean(r.defaultChecked), tarih: r.defaultTarih || '', doktorId: r.defaultDoktorId || '' },
      ])
    )
  );
  const today = toIsoDateLocal(new Date());
  const set = (key, patch) => setState((s) => ({ ...s, [key]: { ...s[key], ...patch } }));
  const submit = () => {
    const chosen = rows.filter((r) => state[r.key]?.checked);
    if (!chosen.length) return onSave(null, 'En az bir adım seçiniz.');
    const eksik = chosen.find((r) => !state[r.key].tarih);
    if (eksik) return onSave(null, `"${eksik.label}" için tarih seçiniz.`);
    const items = chosen.map((r) => ({ ...r, tarih: state[r.key].tarih, doktorId: state[r.key].doktorId }));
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
                  {mode === 'tarih' && r.recordId && (
                    <div className="w-full">
                      <DoctorSelect
                        id={`vakaHekim-${r.key}`}
                        value={st.doktorId || ''}
                        onChange={(doktorId) => set(r.key, { doktorId })}
                        doctors={doctors}
                        emptyLabel="Hekimi değiştirme"
                        onlyActive={false}
                      />
                    </div>
                  )}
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

// Kaydı olmayan lab hareketi: lab seçimi + eksik veriliş / geliş tarihleri (en az biri)
function LabGecmisModal({ spec, onClose, onSave }) {
  const [lab, setLab] = useState(spec.lab);
  const [tarihler, setTarihler] = useState({});
  const today = toIsoDateLocal(new Date());
  const submit = () => {
    if (!spec.rows.some((r) => tarihler[r.key])) return onSave(null, 'En az bir tarih giriniz.');
    return onSave({ lab, ...tarihler });
  };
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-2 sm:p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md max-h-[90vh] flex flex-col overflow-hidden"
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
          <p className="text-sm text-slate-600">{spec.kayit.protezTuru}</p>
          <label className="block">
            <span className="block text-xs font-bold uppercase tracking-wide text-slate-400 mb-1">Laboratuvar</span>
            <select
              value={lab}
              onChange={(e) => setLab(e.target.value)}
              className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm bg-white"
            >
              {(LABS.includes(spec.lab) ? LABS : [spec.lab, ...LABS]).map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          {spec.rows.map((r) => (
            <label
              key={r.key}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-900">{r.label}</span>
                <span className="block text-xs sm:text-sm text-slate-500">{r.isAdi}</span>
              </span>
              <input
                type="date"
                value={tarihler[r.key] || ''}
                max={today}
                onChange={(e) => setTarihler((s) => ({ ...s, [r.key]: e.target.value }))}
                className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-sm bg-white"
              />
            </label>
          ))}
          <p className="text-xs sm:text-sm text-slate-500">
            Geçmiş kayıt olarak girilir; labdan beklenen iş açılmaz. Bilmediğiniz tarihi boş bırakabilirsiniz.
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

// Destek dişi seçilebilen hareketli protezler (HBP: kroşe + tırnak; hassas tutuculu: erkek–dişi ataçman).
// Eski adlı kayıtlar ("Parsiyel Protez", "Hassas Bağlantılı Protez (HBP)") HBP sayılır.
const DESTEKLI_MALZEMELER = new Set(
  Object.entries(HAREKETLI_TUR)
    .filter(([, t]) => t.tur === 'hbp' || t.tur === 'hassas')
    .map(([k]) => k)
);
// Serbest son bitiş dişi (7 / 6) seçilebilen hareketli protezler: tam çene + destekliler
const BITISLI_MALZEMELER = new Set(Object.keys(HAREKETLI_TUR));

function BitisSecici({ bitis, onChange }) {
  const btn = (aktif) =>
    `px-3 py-1.5 rounded-lg border text-sm font-bold transition ${
      aktif ? 'border-rose-600 bg-rose-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-rose-400'
    }`;
  const taraf = (key, label) => (
    <div className="flex items-center gap-1.5">
      <span className="text-sm text-slate-600 w-24">{label}</span>
      {[7, 6].map((d) => (
        <button key={d} type="button" aria-pressed={bitis[key] === d} className={btn(bitis[key] === d)} onClick={() => onChange({ ...bitis, [key]: d })}>
          {d}
        </button>
      ))}
    </div>
  );
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn(bitis.sag === 7 && bitis.sol === 7)} onClick={() => onChange({ sag: 7, sol: 7 })}>
          7&apos;de Bitir (Varsayılan)
        </button>
        <button type="button" className={btn(bitis.sag === 6 && bitis.sol === 6)} onClick={() => onChange({ sag: 6, sol: 6 })}>
          6&apos;da Bitir
        </button>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1.5">
        {taraf('sag', 'Sağ (1/4):')}
        {taraf('sol', 'Sol (2/3):')}
      </div>
    </div>
  );
}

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
  const [bitis, setBitis] = useState(() => ({ ...(spec.bitis || VARSAYILAN_BITIS) }));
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
          {spec.destekli && (
            <>
              <div className="text-xs font-bold uppercase tracking-wide text-slate-400">Destek dişleri</div>
              <p className="text-sm text-slate-600">
                Protezin tutunduğu dişleri seçin. Diş şemasında HBP&apos;de döküm kroşe ve oklüzal tırnak, Hassas
                Tutuculu&apos;da erkek–dişi ataçman olarak çizilir.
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
            </>
          )}
          <div className={spec.destekli ? 'pt-3 border-t border-slate-100 space-y-2' : 'space-y-2'}>
            <div className="text-xs font-bold uppercase tracking-wide text-slate-400">
              {spec.destekli ? 'Serbest son bitiş dişi' : 'Protez bitiş dişi'}
            </div>
            <p className="text-sm text-slate-600">
              8 numaralar protezde yer almaz; protez varsayılan olarak 7 numarada biter. Gerekirse 6 numarada
              (sağ / sol ayrı) bitirin.
            </p>
            <BitisSecici bitis={bitis} onChange={setBitis} />
          </div>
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
            onClick={() => onSave(spec.destekli ? { teeth: [...secili], bitis } : { bitis })}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
          >
            Kaydet
          </button>
        </div>
      </div>
    </div>
  );
}

/** Vaka kartından destek dişi / bitiş ayarı penceresini açar */
function destekSpec(v, data) {
  const destekli = DESTEKLI_MALZEMELER.has(v.material);
  return {
    mode: 'destek',
    destekli,
    title: `${HAREKETLI_KISA[v.material] || v.material} — ${destekli ? 'Destek Dişleri & Bitiş' : 'Bitiş Dişi'}`,
    recordIds: [...v.events, ...v.sonrasi].filter((e) => e.recordId && e.tur !== 'cerrahi').map((e) => e.recordId),
    mevcut: v.destekDisler || [],
    bitis: v.bitis || VARSAYILAN_BITIS,
    oneri: destekli ? destekOnerisi(data, v) : [],
    ust: v.teeth.some(ustDis),
    alt: v.teeth.some((n) => !ustDis(n)),
  };
}

/**
 * Vaka düzenleme (geçmiş adım ekleme / anamnezi dönüştürme / tarih girme) penceresi ve kaydı.
 * open(spec): spec = { mode: 'gecmis' | 'tarih' | 'lab-gecmis' | 'destek', title, aciklama, rows }
 */
function useVakaDuzenleme({ hastaAdi, doktorId, doctors = [], onChanged, showLoading, hideLoading, showToast }) {
  const [spec, setSpec] = useState(null);
  const save = async (payload, err) => {
    if (err) {
      showToast?.(err, 'error');
      return;
    }
    const tarihModu = spec?.mode === 'tarih';
    const destekModu = spec?.mode === 'destek';
    const labModu = spec?.mode === 'lab-gecmis';
    showLoading?.(
      destekModu
        ? 'Protez ayarları kaydediliyor...'
        : tarihModu || labModu
        ? 'Kaydediliyor...'
        : 'Geçmiş adımlar kaydediliyor...'
    );
    try {
      let message = '';
      if (destekModu) {
        message = (
          await saveProtezDestekDisleri({ recordIds: spec.recordIds, teeth: payload.teeth, bitis: payload.bitis })
        ).message;
      } else if (labModu) {
        const res = await saveGecmisLabHareketi({
          ...spec.kayit,
          hasta: hastaAdi,
          doktorId: spec.kayit.doktorId || doktorId,
          ...payload,
        });
        message = res.message;
      } else if (tarihModu) {
        for (const it of [...payload.convert, ...payload.add]) {
          const res = await setProtezOlayTarihi({
            recordId: it.recordId,
            labId: it.labId,
            tarih: it.tarih,
            doktorId: it.recordId ? it.doktorId : '',
          });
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
  ) : spec?.mode === 'lab-gecmis' ? (
    <LabGecmisModal spec={spec} onClose={() => setSpec(null)} onSave={save} />
  ) : spec ? (
    <GecmisAdimModal
      mode={spec.mode}
      title={spec.title}
      aciklama={spec.aciklama}
      rows={spec.rows}
      doctors={doctors}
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
  records = [],
  odontogramMap = {},
  doctors = [],
  onEditRecord = null,
  onAddForVaka = null,
  onChanged,
  showLoading,
  hideLoading,
  showToast,
}) {
  const duzenle = useVakaDuzenleme({ hastaAdi, doktorId, doctors, onChanged, showLoading, hideLoading, showToast });
  const setGecmis = duzenle.open;
  const [secKaydi, setSecKaydi] = useState(null);
  const openKlinikSec = (recordId) => setSecKaydi((records || []).find((r) => r.id === recordId) || null);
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
              onKlinikSec={editable ? openKlinikSec : null}
              onDestek={onGecmis ? (vaka) => onGecmis(destekSpec(vaka, data)) : null}
              onEditRecord={onEditRecord}
              records={records}
              onAddForVaka={onAddForVaka}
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
                  <button type="button" onClick={() => openKlinikSec(m.recordId)} className={KLINIKTE_YAPILDI_BTN}>
                    Klinikte yapılanları seç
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
                  <button type="button" onClick={() => openKlinikSec(a.recordId)} className={KLINIKTE_YAPILDI_BTN}>
                    Klinikte yapılanları seç
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {duzenle.modal}
      {secKaydi && (
        <AnamnezKlinikSecimModal
          open
          record={secKaydi}
          odontogramMap={odontogramMap}
          hareketliCizim={hareketliProtezCizimi(data, odontogramMap)}
          hastaAdi={hastaAdi}
          defaultDoktorId={doktorId}
          doctors={doctors}
          onClose={() => setSecKaydi(null)}
          onSaved={onChanged}
          showLoading={showLoading}
          hideLoading={hideLoading}
          showToast={showToast}
        />
      )}
    </div>
  );
}
