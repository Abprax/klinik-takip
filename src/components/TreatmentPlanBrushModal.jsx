import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Eraser,
  Paintbrush,
  RotateCcw,
  Split,
  X,
} from 'lucide-react';
import { FDI_LOWER, FDI_PRIMARY_LOWER, FDI_PRIMARY_UPPER, FDI_UPPER } from '../lib/constants';
import { addTreatmentPlanItemsBatch } from '../lib/api';
import { planAltBasligi } from '../lib/paymentCard';
import { aktifSecenekler, kesinPlanlar, secenekEtiketi } from '../lib/teklifTakip';
import { buildProtezVakalari } from '../lib/protezVakalari';
import {
  formatDisNoFdi,
  computePatientOdontogram,
  computePlannedOdontogram,
  groupContiguousBridgeTeeth,
  setDestekTag,
  sortTeethFdi,
  toIsoDateLocal,
} from '../lib/utils';
import { IMPLANT_SOKUMU_ISLEM, KRON_KOPRU_SOKUMU_ISLEM } from '../lib/procedureCatalog';
import { ANAMNEZ_PROTEZ_GRUPLARI } from './AnamnezModal';
import DoctorSelect from './DoctorSelect';
import Odontogram from './Odontogram';
import { PLAN_GRUPLARI, PlanGrubuSecici, SECENEK_RENK, SecenekRozeti } from './PlanSecenek';
import { hareketliProtezCizimi } from './ProtezVakalariPanel';

// Sıra = plan kalemlerinin sırası: önce eski protez / implant sökülür, sonra çekim ve yeni tedaviler.
export const TREATMENT_PLAN_BRUSHES = [
  { id: 'kron_sokum', label: 'Kron / Köprü Sökümü', islem: KRON_KOPRU_SOKUMU_ISLEM, badge: 'Sök', colorCls: 'border-stone-300 bg-stone-50 text-stone-800', activeCls: 'border-stone-700 bg-stone-700 text-white ring-2 ring-stone-500/30' },
  { id: 'implant_sokum', label: 'İmplant Sökümü', islem: IMPLANT_SOKUMU_ISLEM, badge: 'İSk', colorCls: 'border-zinc-300 bg-zinc-50 text-zinc-800', activeCls: 'border-zinc-700 bg-zinc-700 text-white ring-2 ring-zinc-500/30' },
  { id: 'cekim', label: 'Çekim', islem: 'Çekim', badge: 'X', colorCls: 'border-rose-300 bg-rose-50 text-rose-800', activeCls: 'border-rose-600 bg-rose-600 text-white ring-2 ring-rose-500/30' },
  { id: 'gomulu_cekim', label: 'Gömülü Çekim', islem: 'Gömülü Diş Çekimi (Kemik Retansiyonlu)', badge: 'GÇ', colorCls: 'border-purple-300 bg-purple-50 text-purple-800', activeCls: 'border-purple-600 bg-purple-600 text-white ring-2 ring-purple-500/30' },
  { id: 'radix_cekim', label: 'Kök Artığı Çekimi', islem: 'Kök Artığı / Komplike Çekim', badge: 'KÇ', colorCls: 'border-amber-300 bg-amber-50 text-amber-800', activeCls: 'border-amber-700 bg-amber-700 text-white ring-2 ring-amber-500/30' },
  { id: 'dolgu', label: 'Dolgu', islem: 'Dolgu', badge: 'Dlg', colorCls: 'border-sky-300 bg-sky-50 text-sky-800', activeCls: 'border-sky-600 bg-sky-600 text-white ring-2 ring-sky-500/30' },
  { id: 'estetik_dolgu', label: 'Estetik Dolgu', islem: 'Estetik Dolgu', badge: 'Est', colorCls: 'border-cyan-300 bg-cyan-50 text-cyan-800', activeCls: 'border-cyan-600 bg-cyan-600 text-white ring-2 ring-cyan-500/30' },
  { id: 'kanal', label: 'Kanal Tedavisi', islem: 'Kanal Dolumu', badge: 'Knl', colorCls: 'border-red-300 bg-red-50 text-red-800', activeCls: 'border-red-600 bg-red-600 text-white ring-2 ring-red-500/30' },
  { id: 'retreatment', label: 'Kanal Yenileme', islem: 'Kanal Dolumu (RT)', badge: 'Ret', colorCls: 'border-orange-300 bg-orange-50 text-orange-800', activeCls: 'border-orange-600 bg-orange-600 text-white ring-2 ring-orange-500/30' },
  { id: 'post', label: 'Fiber Post', islem: 'Fiber Post / Vidalı Post Uygulaması', badge: 'Pst', colorCls: 'border-violet-300 bg-violet-50 text-violet-800', activeCls: 'border-violet-700 bg-violet-700 text-white ring-2 ring-violet-500/30' },
  { id: 'implant', label: 'İmplant', islem: 'İmplant Yerleştirme', badge: '🔩', colorCls: 'border-slate-300 bg-slate-50 text-slate-800', activeCls: 'border-slate-700 bg-slate-700 text-white ring-2 ring-slate-500/30' },
  { id: 'immediat', label: 'İmmediat İmplant', islem: 'İmmediat İmplant Yerleştirme', badge: 'İmm', colorCls: 'border-slate-300 bg-slate-50 text-slate-800', activeCls: 'border-slate-700 bg-slate-700 text-white ring-2 ring-slate-500/30' },
];

// Protez başlığı: türler AnamnezModal ile aynıdır (PROTEZ_3LEVEL malzeme adları), 4. grup "d) Diğer Protez İşlemleri"
const PROTEZ_BADGES = {
  porselen: 'Prs', zirkon: 'Zrk', monolitik: 'MZk', emax: 'Emx', lamine: 'Lam',
  implant_porselen: 'İÜP', implant_zirkon: 'İÜZ', implant_monolitik: 'İMZ', implant_hibrit: 'Hib',
  total: 'Tot', vakumlu_total: 'VTt', hbp: 'HBP', hassas: 'Has',
  gece_plagi: 'GPl', gecici_protez: 'GçP',
};

const DIGER_PROTEZ_GRUBU = {
  id: 'diger',
  title: '4. Diğer Protez',
  colorCls: 'border-amber-300 bg-amber-50 text-amber-900',
  activeCls: 'border-amber-600 bg-amber-600 text-white ring-2 ring-amber-500/30',
  items: [
    { id: 'gece_plagi', label: 'Gece Plağı', ozet: 'Gece Plağı / Bruksizm Splinti', islem: 'Gece Plağı / Bruksizm Splinti', digerCene: true },
    { id: 'gecici_protez', label: 'Geçici / İmmediat', ozet: 'Geçici / İmmediat Protez', islem: 'Geçici / İmmediat Protez', digerCene: true },
  ],
};

export const PLAN_PROTEZ_GRUPLARI = [...ANAMNEZ_PROTEZ_GRUPLARI, DIGER_PROTEZ_GRUBU].map((g) => ({
  ...g,
  items: g.items.map((it) => ({ ...it, badge: PROTEZ_BADGES[it.id] || 'Prt' })),
}));

// Sabit protezler dişe işaretlenir (bitişik dişler tek köprü kaydı olur); hareketliler ve diğerleri çeneye
const SABIT_PROTEZ_BRUSHES = PLAN_PROTEZ_GRUPLARI.filter((g) => g.id === 'sabit' || g.id === 'implant').flatMap((g) =>
  g.items.map((it) => ({ ...it, label: it.ozet, isProsthesis: true, colorCls: g.colorCls, activeCls: g.activeCls }))
);
const HAREKETLI_TURLERI = PLAN_PROTEZ_GRUPLARI.find((g) => g.id === 'hareketli').items;
const DIGER_TURLERI = PLAN_PROTEZ_GRUPLARI.find((g) => g.id === 'diger').items;
// Plan kalemi sırası: protez dışı işlemler, sonra sabit protezler
const DIS_BRUSHES = [...TREATMENT_PLAN_BRUSHES, ...SABIT_PROTEZ_BRUSHES];
const PROSTHESIS_BRUSH_IDS = SABIT_PROTEZ_BRUSHES.map((b) => b.id);
const hareketliTuru = (id) => HAREKETLI_TURLERI.find((t) => t.id === id) || null;
const digerTuru = (id) => DIGER_TURLERI.find((t) => t.id === id) || null;

// Detpol dişe işaretlenmez: düğmeye basınca iki çene birden tek seans olarak plana girer
const DETPOL = {
  id: 'detpol',
  label: 'Detpol',
  islem: 'Detpol (Diş Taşı Temizliği & Polisaj)',
  disNo: 'Tüm Çene (Alt + Üst)',
  badge: 'Det',
  colorCls: 'border-teal-300 bg-teal-50 text-teal-800',
  activeCls: 'border-teal-700 bg-teal-700 text-white ring-2 ring-teal-500/30',
};

const CENELER = [
  { id: 'ust', label: 'Üst Çene', teeth: FDI_UPPER },
  { id: 'alt', label: 'Alt Çene', teeth: FDI_LOWER },
];
const BOS_HAREKETLI = { ust: null, alt: null };
/**
 * Bir plan grubunun işaretlemeleri:
 *  hareketli: çene başına tek hareketli protez { turId, teeth, destek }. teeth boşsa protez çene olarak yazılır.
 *  digerProtez: çene bazlı "diğer protez" (gece plağı, geçici), 'ust:gece_plagi' biçiminde anahtarlar
 */
const BOS_GRUP = { draftMap: {}, hareketli: BOS_HAREKETLI, digerProtez: [], detpol: false };
const BOS_GRUPLAR = { '': BOS_GRUP, A: BOS_GRUP, B: BOS_GRUP };
const grupDolu = (g) => Object.keys(g.draftMap).length > 0 || Boolean(g.hareketli.ust || g.hareketli.alt) || g.digerProtez.length > 0 || g.detpol;

// İmmediat implant çekimi ve implantı birlikte içerir: aynı dişte ayrıca çekim ya da implant işaretlenmez
const IMMEDIAT_ICINDE = ['cekim', 'gomulu_cekim', 'radix_cekim', 'implant'];
/** Dişin fırçalarına yenisini ekler; aynı dişte birlikte olamayanları çıkarır. */
function fircaEkle(list, brushId) {
  const cakisir = (b) =>
    (PROSTHESIS_BRUSH_IDS.includes(brushId) && PROSTHESIS_BRUSH_IDS.includes(b)) ||
    (brushId === 'immediat' && IMMEDIAT_ICINDE.includes(b)) ||
    (b === 'immediat' && IMMEDIAT_ICINDE.includes(brushId));
  return [...list.filter((b) => b !== brushId && !cakisir(b)), brushId];
}

const ceneOf = (num) => CENELER.find((c) => c.teeth.includes(num))?.id || '';

function getAdjacentTooth(toothNum, delta) {
  for (const jaw of [FDI_UPPER, FDI_LOWER, FDI_PRIMARY_UPPER, FDI_PRIMARY_LOWER]) {
    const idx = jaw.indexOf(toothNum);
    if (idx !== -1) {
      const nextIdx = idx + delta;
      return nextIdx >= 0 && nextIdx < jaw.length ? jaw[nextIdx] : null;
    }
  }
  return null;
}

/** Kalemlerde hem çekimi hem implantı olan dişler: immediat implant ya da ayrı ayrı işaretlenmiş çekim + implant */
function cekimliImplantDisleri(items) {
  const disleri = (ids) => new Set(items.filter((it) => ids.includes(it.brushId)).flatMap((it) => it.teeth));
  const cekilen = disleri(['cekim', 'gomulu_cekim', 'radix_cekim', 'immediat']);
  return [...disleri(['implant', 'immediat'])].filter((num) => cekilen.has(num));
}

/** Bir grubun (ortak / A / B) işaretlemelerini plan kalemlerine çevirir. */
function grupKalemleri({ draftMap, hareketli, digerProtez, detpol }, secenek) {
  const byBrush = {};
  Object.entries(draftMap).forEach(([toothStr, brushes]) => {
    const num = Number(toothStr);
    (brushes || []).forEach((bId) => {
      if (!byBrush[bId]) byBrush[bId] = [];
      byBrush[bId].push(num);
    });
  });

  const items = [];
  DIS_BRUSHES.forEach((brush) => {
    const teeth = (byBrush[brush.id] || []).sort((a, b) => a - b);
    if (teeth.length === 0) return;

    if (brush.isProsthesis) {
      groupContiguousBridgeTeeth(teeth).forEach((grp) => {
        const itemKey = `${brush.id}-${grp.join('_')}`;
        items.push({
          itemKey,
          brushId: brush.id,
          badge: brush.badge,
          label: brush.label,
          islem: brush.islem,
          disNo: grp.join(', '),
          teeth: grp,
          adet: grp.length,
        });
      });
    } else {
      const itemKey = brush.id;
      items.push({
        itemKey,
        brushId: brush.id,
        badge: brush.badge,
        label: brush.label,
        islem: brush.islem,
        disNo: teeth.join(', '),
        teeth,
        adet: teeth.length,
      });
    }
  });

  // Hareketli protezler çeneye (HBP / hassas tutuculuda dişlere + destek dişlere) yazılır
  CENELER.forEach((cene) => {
    const h = hareketli[cene.id];
    const tur = hareketliTuru(h?.turId);
    if (!tur) return;
    const teeth = sortTeethFdi(h.teeth);
    items.push({
      itemKey: `hareketli-${cene.id}`,
      brushId: tur.id,
      badge: tur.badge,
      label: tur.ozet,
      islem: tur.islem,
      disNo: teeth.length ? teeth.join(', ') : cene.label,
      teeth,
      adet: 1,
      destek: sortTeethFdi(h.destek),
      removal: { type: 'hareketli', ceneId: cene.id },
    });
  });

  // Diğer protezler (gece plağı, geçici / immediat) çene bazlıdır; hareketli ya da sabit protezle birlikte olabilir
  DIGER_TURLERI.forEach((tur) => {
    CENELER.forEach((cene) => {
      const key = `${cene.id}:${tur.id}`;
      if (!digerProtez.includes(key)) return;
      items.push({
        itemKey: `diger-${cene.id}-${tur.id}`,
        brushId: tur.id,
        badge: tur.badge,
        label: tur.ozet,
        islem: tur.islem,
        disNo: cene.label,
        teeth: [],
        adet: 1,
        destek: [],
        removal: { type: 'diger', key },
      });
    });
  });

  if (detpol) {
    items.push({
      itemKey: DETPOL.id,
      brushId: DETPOL.id,
      badge: DETPOL.badge,
      label: DETPOL.label,
      islem: DETPOL.islem,
      disNo: DETPOL.disNo,
      teeth: [],
      adet: 1,
      removal: { type: 'detpol' },
    });
  }
  return items.map((it) => ({
    ...it,
    itemKey: `${secenek}|${it.itemKey}`,
    secenek,
  }));
}

export default function TreatmentPlanBrushModal({
  open,
  hastaAdi,
  defaultDoktorId = '',
  doctors = [],
  patientRecords = [],
  plans = [],
  onClose,
  onSaved,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [activeBrush, setActiveBrush] = useState('dolgu');
  // İşaretlemeler gruba yazılır. Tek planda yalnızca ortak grup ('') kullanılır.
  const [gruplar, setGruplar] = useState(BOS_GRUPLAR);
  const [secenekli, setSecenekli] = useState(false);
  const [aktifGrup, setAktifGrup] = useState('');
  const [destekModu, setDestekModu] = useState(false);
  const [showPrimaryTeeth, setShowPrimaryTeeth] = useState(false);
  const [showExistingMouth, setShowExistingMouth] = useState(true);
  const [shiftTargetTooth, setShiftTargetTooth] = useState(null);
  const [doktorId, setDoktorId] = useState(defaultDoktorId || '');
  const [tarih, setTarih] = useState('');
  const [durum, setDurum] = useState('Planlandı');
  const [not, setNot] = useState('');

  const { draftMap, hareketli, detpol } = gruplar[aktifGrup];
  const alanYaz = (kod, alan, deger) =>
    setGruplar((prev) => ({
      ...prev,
      [kod]: { ...prev[kod], [alan]: typeof deger === 'function' ? deger(prev[kod][alan]) : deger },
    }));
  const setDraftMap = (v) => alanYaz(aktifGrup, 'draftMap', v);
  const setHareketli = (v) => alanYaz(aktifGrup, 'hareketli', v);
  const setDigerProtez = (v) => alanYaz(aktifGrup, 'digerProtez', v);
  const setDetpol = (v) => alanYaz(aktifGrup, 'detpol', v);

  // Hastaya zaten iki seçenek sunulduysa ekran seçenekli açılır
  const kayitliSecenekler = useMemo(() => aktifSecenekler(plans), [plans]);
  const ikiSecenekKayitli = kayitliSecenekler.length > 1;

  useEffect(() => {
    if (!open) return;
    setActiveBrush('dolgu');
    setGruplar(BOS_GRUPLAR);
    setSecenekli(ikiSecenekKayitli);
    setAktifGrup('');
    setDestekModu(false);
    setShiftTargetTooth(null);
    setDoktorId(defaultDoktorId || '');
    setTarih('');
    setDurum('Planlandı');
    setNot('');
  }, [open, defaultDoktorId, ikiSecenekKayitli]);

  const resolvedPlanItems = useMemo(
    () => (secenekli ? PLAN_GRUPLARI : ['']).flatMap((kod) => grupKalemleri(gruplar[kod], kod)),
    [gruplar, secenekli]
  );

  const { previewOdontogramMap, hareketliCizim } = useMemo(() => {
    const today = toIsoDateLocal(new Date());

    // Diğer protezler (gece plağı, geçici) ve detpol şemada bir şey boyamaz; önizlemeye girmez
    // Şemada ortak kalemler ile yalnızca üzerinde çalışılan seçenek görünür
    const cizilecek = resolvedPlanItems.filter(
      (it) => (!it.secenek || it.secenek === aktifGrup) && !['diger', 'detpol'].includes(it.removal?.type)
    );
    const syntheticDraftRecords = cizilecek.map((it, idx) => ({
      // Sıfır dolgulu sıra: önizlemede söküm, aynı günkü yeni protezden önce işlensin
      id: `draft-plan-${String(idx).padStart(3, '0')}-${it.itemKey}`,
      tarih: today,
      saat: '',
      hasta: hastaAdi,
      disNo: it.disNo,
      islem: it.islem,
      adet: it.adet,
      birimPrim: 0,
      toplamPrim: 0,
      not: it.destek?.length ? setDestekTag('[Plan]', it.destek) : '[Plan]',
      teslimDurumu: '',
    }));

    const combined = showExistingMouth
      ? [...(patientRecords || []), ...syntheticDraftRecords]
      : syntheticDraftRecords;

    const map = computePatientOdontogram(combined);
    return {
      previewOdontogramMap: map,
      hareketliCizim: hareketliProtezCizimi(buildProtezVakalari({ records: combined }), map),
    };
  }, [patientRecords, resolvedPlanItems, aktifGrup, showExistingMouth, hastaAdi]);

  // Kayıtlı aktif planlar ana şemadaki gibi kesikli "plan" katmanıyla gösterilir
  const savedPlannedMap = useMemo(
    () =>
      showExistingMouth
        ? computePlannedOdontogram(
            secenekli ? plans.filter((p) => !p.secenek || p.secenek === aktifGrup) : kesinPlanlar(plans),
            computePatientOdontogram(patientRecords || [])
          )
        : {},
    [plans, patientRecords, showExistingMouth, secenekli, aktifGrup]
  );

  // Hastanın mevcut ağız durumu: gömülü (impacted) dişe "Çekim" fırçası gömülü çekime çevrilir
  const existingOdontogramMap = useMemo(
    () => computePatientOdontogram(patientRecords || []),
    [patientRecords]
  );

  // Taslakta çekimle birlikte implant işaretli dişte yalnız implant çizilir; planlanan çekimin X'i üstüne eklenir
  const plannedMap = useMemo(() => {
    const map = { ...savedPlannedMap };
    cekimliImplantDisleri(resolvedPlanItems.filter((it) => !it.secenek || it.secenek === aktifGrup)).forEach((num) => {
      const agiz = showExistingMouth ? existingOdontogramMap[num] : null;
      if (!agiz?.extracted && !agiz?.implant) map[num] = { ...map[num], extracted: true };
    });
    return map;
  }, [savedPlannedMap, resolvedPlanItems, aktifGrup, showExistingMouth, existingOdontogramMap]);

  if (!open) return null;

  const isImpactedTooth = (num) => Boolean(existingOdontogramMap?.[num]?.impacted);
  // Diş için gerçekte uygulanacak fırça: düz çekim + gömülü diş → gömülü çekim
  const resolveBrushForTooth = (brushId, num) =>
    brushId === 'cekim' && isImpactedTooth(num) ? 'gomulu_cekim' : brushId;

  const aktifHareketli = hareketliTuru(activeBrush);
  const aktifDiger = digerTuru(activeBrush);
  const protezAcik =
    activeBrush === 'protez' || PROSTHESIS_BRUSH_IDS.includes(activeBrush) || Boolean(aktifHareketli) || Boolean(aktifDiger);

  const selectBrush = (id) => {
    setActiveBrush(id);
    setShiftTargetTooth(null);
    setDestekModu(false);
  };

  const grupSec = (kod) => {
    setAktifGrup(kod);
    setShiftTargetTooth(null);
    setDestekModu(false);
  };

  // Yazılmış işaretlemeler ortak grupta kalır
  const secenekleriAc = () => {
    setSecenekli(true);
    grupSec('A');
  };

  const tekPlanaDon = () => {
    const dolu = grupDolu(gruplar.A) || grupDolu(gruplar.B);
    if (dolu && !window.confirm('Seçenek A ve B için işaretledikleriniz silinsin mi? Ortak işlemler kalır.')) return;
    setGruplar((prev) => ({ ...prev, A: BOS_GRUP, B: BOS_GRUP }));
    setSecenekli(false);
    grupSec('');
  };

  const clearDraft = () => {
    setGruplar(BOS_GRUPLAR);
    setShiftTargetTooth(null);
    setDestekModu(false);
  };

  // Seçili hareketli protezi çene(ler)e koyar; hepsinde zaten varsa kaldırır
  const toggleHareketliCene = (ceneIds) => {
    setHareketli((prev) => {
      const next = { ...prev };
      const hepsiVar = ceneIds.every((c) => prev[c]?.turId === activeBrush && prev[c].teeth.length === 0);
      ceneIds.forEach((c) => {
        if (hepsiVar) next[c] = null;
        else next[c] = { turId: activeBrush, teeth: [], destek: prev[c]?.turId === activeBrush ? prev[c].destek : [] };
      });
      return next;
    });
  };

  // HBP / hassas tutuculu: dişe dokununca protezdeki diş ya da destek dişi işaretlenir
  const toggleHareketliDis = (num) => {
    const cene = ceneOf(num);
    if (!cene) return;
    if (!aktifHareketli.kismi) {
      toggleHareketliCene([cene]);
      return;
    }
    setHareketli((prev) => {
      const h = prev[cene]?.turId === activeBrush ? prev[cene] : { turId: activeBrush, teeth: [], destek: [] };
      const toggle = (list) => (list.includes(num) ? list.filter((n) => n !== num) : [...list, num]);
      const teeth = destekModu ? h.teeth.filter((n) => n !== num) : toggle(h.teeth);
      const destek = destekModu ? toggle(h.destek) : h.destek.filter((n) => n !== num);
      // Destek işareti kaldırılınca çene olarak girilmiş protez silinmez
      const kalsin = teeth.length || destek.length || (destekModu && prev[cene]?.turId === activeBrush);
      return { ...prev, [cene]: kalsin ? { turId: activeBrush, teeth, destek } : null };
    });
  };

  // Silgi: dişteki işareti, dişte işaret yoksa o çenedeki hareketli protezi kaldırır
  const eraseHareketli = (num) => {
    const cene = ceneOf(num);
    setHareketli((prev) => {
      const h = prev[cene];
      if (!h) return prev;
      if (h.teeth.includes(num) || h.destek.includes(num)) {
        const teeth = h.teeth.filter((n) => n !== num);
        const destek = h.destek.filter((n) => n !== num);
        const bos = h.teeth.length > 0 ? teeth.length === 0 : false;
        return { ...prev, [cene]: bos ? null : { ...h, teeth, destek } };
      }
      return h.teeth.length === 0 ? { ...prev, [cene]: null } : prev;
    });
  };

  // Gece plağı / geçici protez: çene(ler)e koyar; hepsinde zaten varsa kaldırır
  const toggleDigerCene = (ceneIds) => {
    const keys = ceneIds.map((c) => `${c}:${activeBrush}`);
    setDigerProtez((prev) =>
      keys.every((k) => prev.includes(k)) ? prev.filter((k) => !keys.includes(k)) : [...prev, ...keys.filter((k) => !prev.includes(k))]
    );
  };

  const removePlanItem = ({ removal, secenek }) => {
    if (!removal) return;
    if (removal.type === 'hareketli') alanYaz(secenek, 'hareketli', (prev) => ({ ...prev, [removal.ceneId]: null }));
    else if (removal.type === 'diger') alanYaz(secenek, 'digerProtez', (prev) => prev.filter((k) => k !== removal.key));
    else if (removal.type === 'detpol') alanYaz(secenek, 'detpol', false);
  };

  const handleToggleTooth = (num) => {
    if (activeBrush === 'protez') {
      showToast?.('Önce protez türünü seçin.', 'error');
      return;
    }
    if (aktifHareketli) {
      toggleHareketliDis(num);
      return;
    }
    if (aktifDiger) {
      const cene = ceneOf(num);
      if (cene) toggleDigerCene([cene]);
      return;
    }
    if (activeBrush === 'eraser' && !(draftMap[num] || []).length) {
      eraseHareketli(num);
      return;
    }
    if (activeBrush === 'shift') {
      if ((draftMap[num] || []).length === 0) {
        showToast?.(`Diş ${num} üzerinde kaydırılacak taslak işlem yok.`, 'error');
        setShiftTargetTooth(null);
        return;
      }
      setShiftTargetTooth(num);
      return;
    }

    setShiftTargetTooth(null);
    const brushId = activeBrush === 'eraser' ? activeBrush : resolveBrushForTooth(activeBrush, num);
    if (brushId !== activeBrush && !(draftMap[num] || []).includes(brushId)) {
      showToast?.(`Diş ${num} gömülü: "Gömülü Diş Çekimi (Kemik Retansiyonlu)" olarak planlandı.`, 'info');
    }
    setDraftMap((prev) => {
      const next = { ...prev };
      if (brushId === 'eraser') {
        delete next[num];
        return next;
      }
      const current = next[num] || [];
      if (current.includes(brushId)) {
        const filtered = current.filter((b) => b !== brushId);
        if (filtered.length === 0) delete next[num];
        else next[num] = filtered;
        return next;
      }
      next[num] = fircaEkle(current, brushId);
      return next;
    });
  };

  const handleShiftTooth = (delta) => {
    if (!shiftTargetTooth) return;
    const targetTooth = getAdjacentTooth(shiftTargetTooth, delta);
    if (!targetTooth) {
      showToast?.('Bu yönde komşu diş bulunmuyor.', 'error');
      return;
    }
    setDraftMap((prev) => {
      const sourceBrushes = prev[shiftTargetTooth] || [];
      if (sourceBrushes.length === 0) return prev;
      const next = { ...prev };
      delete next[shiftTargetTooth];
      let merged = [...(next[targetTooth] || [])];
      sourceBrushes.forEach((bId) => {
        merged = fircaEkle(merged, bId);
      });
      next[targetTooth] = merged;
      return next;
    });
    setShiftTargetTooth(targetTooth);
  };

  const handleArchToggle = (archTeeth) => {
    if (activeBrush === 'shift') {
      showToast?.('Kaydır aracı çene kısayoluyla kullanılamaz.', 'error');
      return;
    }
    setShiftTargetTooth(null);
    if (activeBrush === 'cekim') {
      const gomululer = archTeeth.filter(isImpactedTooth);
      const allHaveNow = archTeeth.every((t) =>
        (draftMap[t] || []).includes(resolveBrushForTooth(activeBrush, t))
      );
      if (gomululer.length > 0 && !allHaveNow) {
        showToast?.(
          `Gömülü diş${gomululer.length > 1 ? 'ler' : ''} (${gomululer.join(', ')}) "Gömülü Diş Çekimi (Kemik Retansiyonlu)" olarak planlandı.`,
          'info'
        );
      }
    }
    setDraftMap((prev) => {
      const next = { ...prev };
      if (activeBrush === 'eraser') {
        archTeeth.forEach((t) => {
          delete next[t];
        });
        return next;
      }
      const allHave = archTeeth.every((t) => (next[t] || []).includes(resolveBrushForTooth(activeBrush, t)));
      archTeeth.forEach((t) => {
        const brushId = resolveBrushForTooth(activeBrush, t);
        const cur = next[t] || [];
        if (allHave) {
          const filtered = cur.filter((b) => b !== brushId);
          if (filtered.length === 0) delete next[t];
          else next[t] = filtered;
        } else {
          next[t] = fircaEkle(cur, brushId);
        }
      });
      return next;
    });
  };

  const handleSelectArch = (lbl) => {
    const ceneler = lbl === 'Tüm Çene (Alt + Üst)' ? CENELER : CENELER.filter((c) => c.label === lbl);
    if (ceneler.length === 0) return;
    if (activeBrush === 'protez') {
      showToast?.('Önce protez türünü seçin.', 'error');
    } else if (aktifHareketli) {
      toggleHareketliCene(ceneler.map((c) => c.id));
    } else if (aktifDiger) {
      toggleDigerCene(ceneler.map((c) => c.id));
    } else {
      handleArchToggle(ceneler.flatMap((c) => c.teeth));
    }
  };

  const handleSave = async () => {
    if (resolvedPlanItems.length === 0) {
      showToast?.('Lütfen diş şemasından en az bir işlem işaretleyin.', 'error');
      return;
    }
    if (eksikSecenek) return;
    const effectiveDoctorId = doktorId || '';
    const effectiveTarih = tarih || '';
    const cleanNote = not.trim();

    showLoading?.('Tedavi planı kalemleri kaydediliyor...');
    try {
      const payloadItems = resolvedPlanItems.map((it) => ({
        hasta: hastaAdi,
        doktorId: effectiveDoctorId,
        tarih: effectiveTarih,
        disNo: it.disNo,
        islem: it.islem,
        adet: it.adet,
        durum: secenekli ? 'Planlandı' : durum,
        secenek: it.secenek,
        not: it.destek?.length ? setDestekTag(cleanNote, it.destek) : cleanNote,
      }));
      const res = await addTreatmentPlanItemsBatch(payloadItems);
      hideLoading?.();
      showToast?.(res.message || 'Tedavi planı kaydedildi.', 'success');
      await onSaved?.();
      onClose?.();
    } catch (err) {
      hideLoading?.();
      showToast?.(err.message || 'Tedavi planı kaydedilemedi.', 'error');
    }
  };

  const draftToothNumbers = [
    ...new Set([
      ...Object.keys(draftMap).map(Number),
      ...CENELER.flatMap((c) => [...(hareketli[c.id]?.teeth || []), ...(hareketli[c.id]?.destek || [])]),
    ]),
  ];
  const hasDraft = PLAN_GRUPLARI.some((kod) => grupDolu(gruplar[kod]));
  const grupListesi = (kod) => resolvedPlanItems.filter((it) => it.secenek === kod);
  // Hastaya iki seçenek sunulur: ikisinde de (yeni ya da kayıtlı) işlem olmalı
  const eksikSecenek =
    secenekli && ['A', 'B'].some((kod) => grupListesi(kod).length === 0 && !kayitliSecenekler.includes(kod));

  // Plan kalem listesinde yer gösterimi: çene etiketi olduğu gibi, dişler FDI sırasıyla (+ destek dişler)
  const formatItemYer = (it) =>
    `${formatDisNoFdi(it.disNo)}${it.destek?.length ? ` · Destek: ${it.destek.join(', ')}` : ''}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-2.5 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-[98vw] max-w-[2200px] p-4 sm:p-6 border border-slate-200 space-y-4 my-auto h-[95vh] overflow-y-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <Paintbrush className="w-6 h-6 text-indigo-600" />
              {hastaAdi} — Şemadan Hızlı Tedavi Planlama
            </h3>
            <p className="text-sm text-slate-500">
              Yapılacak işlem fırçasını seçip dişlere dokunun. Bitişik kron/köprü dişleri otomatik köprü grubu olur.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowExistingMouth((v) => !v)}
              className={`px-3 py-2 rounded-xl border text-sm font-semibold transition ${
                showExistingMouth
                  ? 'border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100'
                  : 'border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
              }`}
            >
              {showExistingMouth ? 'Mevcut + Plan Gösteriliyor' : 'Sadece Yeni Plan Taslağı'}
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Kapat"
              className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Fırça Paleti */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold uppercase tracking-wider text-slate-500">
              Planlama Fırça Paleti
            </span>
            {hasDraft && (
              <button
                type="button"
                onClick={clearDraft}
                className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-rose-600"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Taslağı Temizle
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 2xl:grid-cols-8 gap-2">
            {TREATMENT_PLAN_BRUSHES.map((b) => {
              const isActive = activeBrush === b.id;
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => selectBrush(b.id)}
                  className={`px-2.5 py-2 rounded-xl border text-sm font-semibold transition flex items-center gap-2 text-left ${
                    isActive ? b.activeCls : `${b.colorCls} hover:opacity-90`
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${
                      isActive ? 'bg-white/20 text-white' : 'bg-white/90 text-slate-800'
                    }`}
                  >
                    {b.badge}
                  </span>
                  <span className="truncate">{b.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setDetpol((v) => !v)}
              aria-pressed={detpol}
              title="Alt ve üst çene birlikte plana eklenir"
              className={`px-2.5 py-2 rounded-xl border text-sm font-semibold transition flex items-center gap-2 text-left ${
                detpol ? DETPOL.activeCls : `${DETPOL.colorCls} hover:opacity-90`
              }`}
            >
              <span
                className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${
                  detpol ? 'bg-white/20 text-white' : 'bg-white/90 text-slate-800'
                }`}
              >
                {DETPOL.badge}
              </span>
              <span className="truncate">{DETPOL.label}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!protezAcik) selectBrush('protez');
              }}
              aria-expanded={protezAcik}
              className={`px-2.5 py-2 rounded-xl border text-sm font-semibold transition flex items-center gap-2 text-left ${
                protezAcik
                  ? 'border-pink-600 bg-pink-600 text-white ring-2 ring-pink-500/30'
                  : 'border-pink-300 bg-pink-50 text-pink-800 hover:opacity-90'
              }`}
            >
              <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${protezAcik ? 'bg-white/20 text-white' : 'bg-white/90 text-slate-800'}`}>
                Prt
              </span>
              <span className="truncate">Protez</span>
            </button>

            <button
              type="button"
              onClick={() => selectBrush('eraser')}
              className={`px-2.5 py-2 rounded-xl border text-sm font-semibold transition flex items-center gap-2 ${
                activeBrush === 'eraser'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-300 bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Eraser className="w-4 h-4 shrink-0" />
              <span>Silgi</span>
            </button>

            <button
              type="button"
              onClick={() => selectBrush('shift')}
              className={`px-2.5 py-2 rounded-xl border text-sm font-semibold transition flex items-center gap-2 ${
                activeBrush === 'shift'
                  ? 'border-violet-700 bg-violet-700 text-white'
                  : 'border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4 shrink-0" />
              <span>Kaydır</span>
            </button>
          </div>

          {protezAcik && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                {PLAN_PROTEZ_GRUPLARI.map((g) => (
                  <div key={g.id} className="rounded-xl border border-slate-200 bg-white p-2.5 space-y-2">
                    <div className="text-sm font-bold text-slate-800">{g.title}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {g.items.map((it) => (
                        <button
                          key={it.id}
                          type="button"
                          onClick={() => selectBrush(it.id)}
                          className={`px-3 py-1.5 rounded-lg border text-sm font-semibold transition ${
                            activeBrush === it.id ? g.activeCls : `${g.colorCls} hover:opacity-90`
                          }`}
                        >
                          {it.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                {aktifHareketli?.kismi && (
                  <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden">
                    {[[false, 'Protezdeki dişler'], [true, 'Destek dişler']].map(([v, lbl]) => (
                      <button
                        key={lbl}
                        type="button"
                        onClick={() => setDestekModu(v)}
                        className={`px-3 py-1.5 text-sm font-semibold ${
                          destekModu === v ? 'bg-slate-800 text-white' : 'text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                )}
                <span>
                  {activeBrush === 'protez'
                    ? 'Protez türünü seçin.'
                    : aktifDiger
                    ? 'Çenedeki bir dişe ya da Üst Çene / Alt Çene / Tüm Çene düğmesine basın (diğer protezlerle birlikte olabilir).'
                    : !aktifHareketli
                    ? 'Protezli dişlere dokunun ya da çene düğmesini kullanın.'
                    : aktifHareketli.kismi
                    ? destekModu
                      ? 'Protezin tutunduğu destek dişlere dokunun.'
                      : 'Protezin tamamladığı dişlere dokunun ya da çeneyi seçin (çekilmiş dişleri kaplar).'
                    : 'Üst Çene, Alt Çene ya da Tüm Çene düğmesine basın.'}
                </span>
              </div>
            </div>
          )}

          {activeBrush === 'shift' && (
            <div className="rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 flex items-center justify-between gap-2">
              {shiftTargetTooth ? (
                <>
                  <span className="text-sm font-bold text-violet-950">
                    Diş {shiftTargetTooth} seçili:
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleShiftTooth(-1)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-violet-300 text-sm font-semibold inline-flex items-center gap-1"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Sola Al
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShiftTooth(1)}
                      className="px-2.5 py-1 rounded-lg bg-white border border-violet-300 text-sm font-semibold inline-flex items-center gap-1"
                    >
                      Sağa Al <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              ) : (
                <span className="text-sm text-violet-900">
                  Kaydırmak istediğiniz taslak işlemli dişe tıklayın.
                </span>
              )}
            </div>
          )}
        </div>

        {/* İnteraktif Odontogram */}
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            {secenekli ? (
              <>
                <PlanGrubuSecici
                  value={aktifGrup}
                  onChange={grupSec}
                  sayilar={Object.fromEntries(PLAN_GRUPLARI.map((kod) => [kod, grupListesi(kod).length]))}
                  etiket="İşaretlenen plan grubu"
                />
                <span className="text-sm text-slate-700 sm:flex-1">
                  İşaretlenen grup: <strong>{secenekEtiketi(aktifGrup)}</strong>
                  {aktifGrup && ` (Ortak + ${aktifGrup} görünür)`}
                </span>
                {!ikiSecenekKayitli && (
                  <button
                    type="button"
                    onClick={tekPlanaDon}
                    className="self-start sm:self-auto min-h-10 px-2.5 text-xs font-semibold text-slate-600 hover:text-rose-700"
                  >
                    Tek Plana Dön
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={secenekleriAc}
                title="Hastaya iki ayrı çözüm sunulacaksa (örn. kaplama ya da implant)"
                className="sm:ml-auto min-h-10 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-indigo-50 hover:border-indigo-300 text-slate-800 text-sm font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Split className="w-4 h-4" />
                Seçenekli Plan (A / B)
              </button>
            )}
          </div>
          <div className={`rounded-2xl border p-3 sm:p-4 ${secenekli ? SECENEK_RENK[aktifGrup].sema : 'border-indigo-200 bg-indigo-50/30'}`}>
            <Odontogram
              mode="interactive"
              size="lg"
              odontogramMap={previewOdontogramMap}
              plannedOdontogramMap={plannedMap}
              selectedTeeth={draftToothNumbers}
              showPrimaryTeeth={showPrimaryTeeth}
              onTogglePrimary={() => setShowPrimaryTeeth((v) => !v)}
              onToggleTooth={handleToggleTooth}
              protezBantlari={hareketliCizim.bantlar}
              destekIsaretleri={hareketliCizim.destek}
              onSelectArch={handleSelectArch}
              onClearTeeth={() => {
                // Şemadaki "Temizle" yalnızca üzerinde çalışılan grubu boşaltır
                setGruplar((prev) => ({ ...prev, [aktifGrup]: BOS_GRUP }));
                setShiftTargetTooth(null);
                setDestekModu(false);
              }}
            />
          </div>
        </div>

        {/* Oluşturulacak kalemler. Ücret burada sorulmaz; fiyat plan panelinden verilir. */}
        {(resolvedPlanItems.length > 0 || secenekli) && (
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-50 px-3.5 py-2 border-b border-slate-200 text-sm font-bold text-slate-700">
              Oluşturulacak Plan Kalemleri ({resolvedPlanItems.length})
            </div>
            <div className="max-h-64 xl:max-h-[32vh] overflow-y-auto">
              {(secenekli ? PLAN_GRUPLARI : ['']).map((kod) => {
                const kalemler = grupListesi(kod);
                if (secenekli && !kod && kalemler.length === 0) return null;
                return (
                  <div key={kod || 'ortak'}>
                    {secenekli && (
                      <div className={`px-3.5 py-1.5 border-b flex flex-wrap items-center gap-2 ${SECENEK_RENK[kod].baslik}`}>
                        <SecenekRozeti kod={kod} />
                        <span className="text-xs font-semibold text-slate-700">{planAltBasligi(kalemler)}</span>
                      </div>
                    )}
                    {kalemler.length === 0 && (
                      <div className="px-3.5 py-1.5 flex items-center gap-3 text-sm text-slate-600">
                        {kayitliSecenekler.includes(kod) ? 'Kayıtlı kalemler var, yeni işlem eklenmedi.' : 'Henüz işlem eklenmedi.'}
                        {aktifGrup !== kod && (
                          <button
                            type="button"
                            onClick={() => grupSec(kod)}
                            className="min-h-10 sm:min-h-0 text-xs font-semibold text-indigo-700 hover:underline"
                          >
                            Bu gruba geç
                          </button>
                        )}
                      </div>
                    )}
                    <div className="divide-y divide-slate-100">
                      {kalemler.map((it) => (
                        <div key={it.itemKey} className="px-3.5 py-1.5 flex items-center justify-between gap-2 bg-white text-sm">
                          <div className="min-w-0 flex items-center gap-2">
                            <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-extrabold text-xs shrink-0">
                              {it.badge}
                            </span>
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate">{it.islem}</div>
                              <div className="text-xs text-slate-500">
                                {it.removal ? 'Yer' : 'Dişler'}: <strong className="text-slate-700">{formatItemYer(it)}</strong> ({it.adet} adet)
                              </div>
                            </div>
                          </div>
                          {it.removal && (
                            <button
                              type="button"
                              onClick={() => removePlanItem(it)}
                              title="Kalemi kaldır"
                              className="shrink-0 p-1 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Hekim, Durum, Not */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3">
            <DoctorSelect
              id="brushPlanDoctor"
              label="Planlayan Hekim"
              value={doktorId}
              onChange={setDoktorId}
              doctors={doctors}
              emptyLabel="Hekim Yok (Belirsiz)"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="brushPlanTarih" className="block text-sm font-semibold text-slate-600 mb-1">
              Tarih (Opsiyonel)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="brushPlanTarih"
                type="date"
                value={tarih}
                onChange={(e) => setTarih(e.target.value)}
                className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
              />
              {tarih && (
                <button
                  type="button"
                  onClick={() => setTarih('')}
                  title="Tarihi temizle (tarihsiz plan)"
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:text-rose-600 hover:bg-rose-50"
                >
                  <X className="w-3.5 h-3.5" />
                  Temizle
                </button>
              )}
            </div>
          </div>
          {!secenekli && <div className="sm:col-span-2">
            <label htmlFor="brushPlanDurum" className="block text-sm font-semibold text-slate-600 mb-1">
              Başlangıç Durumu
            </label>
            <select
              id="brushPlanDurum"
              value={durum}
              onChange={(e) => setDurum(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
            >
              <option value="Planlandı">Planlandı</option>
              <option value="Onaylandı">Hasta Onayladı</option>
            </select>
          </div>}
          <div className={secenekli ? 'sm:col-span-6' : 'sm:col-span-4'}>
            <label htmlFor="brushPlanNot" className="block text-sm font-semibold text-slate-600 mb-1">
              Plan Notu (Opsiyonel)
            </label>
            <input
              id="brushPlanNot"
              type="text"
              value={not}
              onChange={(e) => setNot(e.target.value)}
              placeholder="Örn: Alt çene önce tamamlanacak..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
            />
          </div>
        </div>

        {/* Alt Özet & Kaydet */}
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="text-sm text-indigo-950 flex-1">
            <div className="font-bold">Seçilen Tedavi Planı Özeti</div>
            {resolvedPlanItems.length === 0 ? (
              <div className="text-indigo-800/80">
                Henüz diş işaretlenmedi. Yukarıdan fırça seçip şemaya dokunun.
              </div>
            ) : (
              <div className="font-medium text-indigo-900">
                {resolvedPlanItems
                  .map((it) => `${it.secenek ? `${it.secenek} · ` : ''}${it.label}: ${formatItemYer(it)}`)
                  .join(' | ')}
              </div>
            )}
            {eksikSecenek && (
              <div className="mt-1 text-xs font-semibold text-amber-900">
                Seçenekli plan için Seçenek A ve Seçenek B'de en az birer işlem olmalı.
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 px-4 sm:px-5 py-2.5 text-sm sm:text-base font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
            >
              Vazgeç
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={resolvedPlanItems.length === 0 || eksikSecenek}
              className={`flex-1 sm:flex-none justify-center px-4 sm:px-5 py-2.5 text-sm sm:text-base font-semibold text-white rounded-xl inline-flex items-center gap-1.5 transition ${
                resolvedPlanItems.length === 0 || eksikSecenek
                  ? 'bg-slate-300 cursor-not-allowed'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              <Check className="w-4 h-4" />
              Tedavi Planına Kaydet ({resolvedPlanItems.length} Kalem)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
