import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Eraser,
  Image as ImageIcon,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { FDI_LOWER, FDI_PRIMARY_LOWER, FDI_PRIMARY_UPPER, FDI_UPPER, KONSULTASYON_KAGIDI } from '../lib/constants';
import { addAnamnezRecords } from '../lib/api';
import { buildProtezVakalari } from '../lib/protezVakalari';
import {
  formatDisNoFdi,
  buildNoteWithTags,
  computePatientOdontogram,
  formatDateTR,
  formatDateTimeTR,
  groupContiguousBridgeTeeth,
  setDestekTag,
  sortTeethFdi,
  toIsoDateLocal,
} from '../lib/utils';
import Odontogram from './Odontogram';
import { hareketliProtezCizimi } from './ProtezVakalariPanel';
import XrayViewer from './XrayViewer';

const filmSortKey = (f) => `${f.filmTarihi || ''} ${f.filmSaati || ''}`;

export const ANAMNEZ_BRUSHES = [
  { id: 'cekim', label: 'Çekim', islem: 'Çekim', badge: 'X', colorCls: 'border-rose-300 bg-rose-50 text-rose-800', activeCls: 'border-rose-600 bg-rose-600 text-white ring-2 ring-rose-500/30' },
  { id: 'implant', label: 'İmplant', islem: 'İmplant Yerleştirme', implantBrand: 'Belirsiz', badge: '🔩', colorCls: 'border-slate-300 bg-slate-50 text-slate-800', activeCls: 'border-slate-700 bg-slate-700 text-white ring-2 ring-slate-500/30' },
  { id: 'kanal', label: 'Kanal Tedavisi', islem: 'Kanal Tedavisi (Anamnez)', badge: 'Knl', colorCls: 'border-red-300 bg-red-50 text-red-800', activeCls: 'border-red-600 bg-red-600 text-white ring-2 ring-red-500/30' },
  { id: 'post', label: 'Post', islem: 'Post', badge: 'Pst', colorCls: 'border-violet-300 bg-violet-50 text-violet-800', activeCls: 'border-violet-700 bg-violet-700 text-white ring-2 ring-violet-500/30' },
  { id: 'dolgu', label: 'Dolgu', islem: 'Dolgu (Anamnez)', badge: 'Dlg', colorCls: 'border-sky-300 bg-sky-50 text-sky-800', activeCls: 'border-sky-600 bg-sky-600 text-white ring-2 ring-sky-500/30' },
  { id: 'gomulu', label: 'Gömülü Diş', islem: 'Gömülü Diş', badge: 'Göm', colorCls: 'border-purple-300 bg-purple-50 text-purple-800', activeCls: 'border-purple-600 bg-purple-600 text-white ring-2 ring-purple-500/30' },
  { id: 'radix', label: 'Kök Artığı (Radix)', islem: 'Kök Artığı (Radix)', badge: 'Kök', colorCls: 'border-amber-300 bg-amber-50 text-amber-800', activeCls: 'border-amber-700 bg-amber-700 text-white ring-2 ring-amber-500/30' },
];

// Protez düğmesi altındaki türler. Yalnız protezin kendisi (malzeme adı) yazılır; işlem basamağı yoktur.
export const ANAMNEZ_PROTEZ_GRUPLARI = [
  {
    id: 'sabit',
    title: '1. Diş Destekli Sabit',
    colorCls: 'border-blue-300 bg-blue-50 text-blue-900',
    activeCls: 'border-blue-600 bg-blue-600 text-white ring-2 ring-blue-500/30',
    items: [
      { id: 'porselen', label: 'Porselen', ozet: 'Porselen Kron / Köprü', islem: 'Porselen Kron / Köprü' },
      { id: 'zirkon', label: 'Zirkon', ozet: 'Zirkon Kron / Köprü', islem: 'Zirkon Kron / Köprü' },
      { id: 'monolitik', label: 'Monolitik Zirkon', ozet: 'Monolitik Zirkon Kron / Köprü', islem: 'Monolitik Zirkon Kron / Köprü' },
      { id: 'emax', label: 'E-max / Tam Seramik', ozet: 'E-max / Tam Seramik', islem: 'E-max / Tam Seramik Kron' },
      { id: 'lamine', label: 'Lamine Veneer', ozet: 'Lamine Veneer', islem: 'Porselen Lamine Veneer' },
    ],
  },
  {
    id: 'implant',
    title: '2. İmplant Destekli Sabit',
    colorCls: 'border-teal-300 bg-teal-50 text-teal-900',
    activeCls: 'border-teal-600 bg-teal-600 text-white ring-2 ring-teal-500/30',
    items: [
      { id: 'implant_porselen', label: 'Porselen', ozet: 'İmplant Üstü Porselen', islem: 'İmplant Üstü Porselen' },
      { id: 'implant_zirkon', label: 'Zirkon', ozet: 'İmplant Üstü Zirkon', islem: 'İmplant Üstü Zirkon' },
      { id: 'implant_monolitik', label: 'Monolitik Zirkon', ozet: 'İmplant Üstü Monolitik Zirkon', islem: 'İmplant Üstü Monolitik Zirkon' },
      { id: 'implant_hibrit', label: 'Hibrit / All-on-4', ozet: 'İmplant Üstü Hibrit / All-on-4', islem: 'İmplant Üstü Hibrit / All-on-4' },
    ],
  },
  {
    id: 'hareketli',
    title: '3. Hareketli Protez',
    colorCls: 'border-pink-300 bg-pink-50 text-pink-900',
    activeCls: 'border-pink-600 bg-pink-600 text-white ring-2 ring-pink-500/30',
    items: [
      { id: 'total', label: 'Total', ozet: 'Total Protez', islem: 'Total Protez' },
      { id: 'vakumlu_total', label: 'Vakumlu Total', ozet: 'Vakumlu Total Protez', islem: 'Vakumlu Total Protez' },
      { id: 'hbp', label: 'HBP', ozet: 'HBP', islem: 'Hareketli Bölümlü Protez (HBP)', kismi: true },
      { id: 'hassas', label: 'Hassas Tutuculu', ozet: 'Hassas Tutuculu', islem: 'Hassas Tutuculu Protez', kismi: true },
    ],
  },
];

// Sabit protezler dişe işaretlenir (bitişik dişler tek köprü kaydı olur), hareketliler çeneye
const SABIT_PROTEZ_BRUSHES = ANAMNEZ_PROTEZ_GRUPLARI.filter((g) => g.id !== 'hareketli').flatMap((g) =>
  g.items.map((it) => ({ ...it, label: it.ozet, isProsthesis: true, teslimDurumu: 'Teslim Edildi' }))
);
const HAREKETLI_TURLERI = ANAMNEZ_PROTEZ_GRUPLARI.find((g) => g.id === 'hareketli').items;
const DIS_BRUSHES = [...ANAMNEZ_BRUSHES, ...SABIT_PROTEZ_BRUSHES];
const PROSTHESIS_BRUSH_IDS = SABIT_PROTEZ_BRUSHES.map((b) => b.id);
const hareketliTuru = (id) => HAREKETLI_TURLERI.find((t) => t.id === id) || null;

const CENELER = [
  { id: 'ust', label: 'Üst Çene', teeth: FDI_UPPER },
  { id: 'alt', label: 'Alt Çene', teeth: FDI_LOWER },
];
const BOS_HAREKETLI = { ust: null, alt: null };
const ceneOf = (num) => CENELER.find((c) => c.teeth.includes(num))?.id || '';

const AI_KEY_TO_BRUSH_ID = {
  cekim: 'cekim', implant: 'implant', kanal: 'kanal', post: 'post', dolgu: 'dolgu',
  porselen_kron: 'porselen', porselen: 'porselen', zirkon_kron: 'zirkon', zirkon: 'zirkon',
  implant_ustu_porselen: 'implant_porselen', implant_porselen: 'implant_porselen', gomulu: 'gomulu',
  kok_artigi: 'radix', radix: 'radix',
};

function normalizeInitialFindings(initialFindings) {
  const map = {};
  if (!initialFindings || typeof initialFindings !== 'object') return map;
  Object.keys(initialFindings).forEach((catKey) => {
    const brushId = AI_KEY_TO_BRUSH_ID[catKey];
    const teeth = initialFindings[catKey];
    if (!brushId || !Array.isArray(teeth)) return;
    teeth.forEach((n) => {
      const num = Number(n);
      if (!Number.isNaN(num)) {
        let prev = map[num] || [];
        if (PROSTHESIS_BRUSH_IDS.includes(brushId)) {
          prev = prev.filter((b) => !PROSTHESIS_BRUSH_IDS.includes(b));
        }
        if (!prev.includes(brushId)) map[num] = [...prev, brushId];
      }
    });
  });
  return map;
}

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

export default function AnamnezModal({
  open,
  patientDetail,
  initialFindings = null,
  xrayImageUrl = '',
  xrayFilmId = null,
  aiResult = null,
  patientFilms = [],
  filmUrlCache = {},
  onEnsureFilmUrl = null,
  onAnalyzeFilm = null,
  onClose,
  onSaved,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [activeBrush, setActiveBrush] = useState('cekim');
  const [draftMap, setDraftMap] = useState({});
  // Çene başına tek hareketli protez: { turId, teeth, destek }. teeth boşsa protez çene olarak yazılır.
  const [hareketli, setHareketli] = useState(BOS_HAREKETLI);
  const [destekModu, setDestekModu] = useState(false);
  const [showPrimaryTeeth, setShowPrimaryTeeth] = useState(false);
  const [shiftTargetTooth, setShiftTargetTooth] = useState(null);
  const [showAiBanner, setShowAiBanner] = useState(true);
  const [selectedFilmId, setSelectedFilmId] = useState('');
  const [viewerFilmId, setViewerFilmId] = useState('');
  const [viewerUrl, setViewerUrl] = useState('');
  const [showFilm, setShowFilm] = useState(true);
  const filmUrlCacheRef = useRef(filmUrlCache);
  filmUrlCacheRef.current = filmUrlCache;

  // Anamnez için bakılabilecek filmler (konsültasyon kâğıdı hariç), yeniden eskiye
  const viewableFilms = useMemo(
    () =>
      (patientFilms || [])
        .filter((f) => f && f.storagePath && f.filmTuru !== KONSULTASYON_KAGIDI)
        .sort((a, b) => filmSortKey(b).localeCompare(filmSortKey(a))),
    [patientFilms]
  );
  const viewableFilmsRef = useRef(viewableFilms);
  viewableFilmsRef.current = viewableFilms;

  useEffect(() => {
    if (!open) return;
    setActiveBrush('cekim');
    setDraftMap(normalizeInitialFindings(initialFindings));
    setHareketli(BOS_HAREKETLI);
    setDestekModu(false);
    setShiftTargetTooth(null);
    setShowAiBanner(Boolean(aiResult));
    setSelectedFilmId('');
  }, [open, initialFindings, aiResult, xrayImageUrl]);

  // Pencere açılınca: AI'ın baktığı film, yoksa en yeni panoramik, yoksa en yeni film
  useEffect(() => {
    if (!open) return;
    const films = viewableFilmsRef.current;
    const fromAi = xrayFilmId != null ? films.find((f) => String(f.id) === String(xrayFilmId)) : null;
    const pick = fromAi || films.find((f) => f.filmTuru === 'Panoramik') || films[0] || null;
    setViewerFilmId(pick ? String(pick.id) : '');
    setShowFilm(true);
  }, [open, xrayFilmId]);

  // Seçilen filmin tam çözünürlüklü adresini getir (önce küçük önizleme gösterilir)
  useEffect(() => {
    if (!open) return undefined;
    const film = viewableFilmsRef.current.find((f) => String(f.id) === String(viewerFilmId));
    if (!film) {
      setViewerUrl(xrayImageUrl || '');
      return undefined;
    }
    if (xrayImageUrl && xrayFilmId != null && String(film.id) === String(xrayFilmId)) {
      setViewerUrl(xrayImageUrl);
      return undefined;
    }
    let cancelled = false;
    setViewerUrl((film.thumbPath && filmUrlCacheRef.current[film.thumbPath]) || '');
    Promise.resolve(onEnsureFilmUrl ? onEnsureFilmUrl(film) : filmUrlCacheRef.current[film.storagePath])
      .then((u) => {
        if (!cancelled && u) setViewerUrl(u);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, viewerFilmId, xrayImageUrl, xrayFilmId, onEnsureFilmUrl]);

  const groupedPayloadItems = useMemo(() => {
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
          items.push({
            brushId: brush.id,
            label: brush.label,
            islem: brush.islem,
            disNo: grp.join(', '),
            teeth: grp,
            adet: grp.length,
            implantBrand: '',
            teslimDurumu: brush.teslimDurumu || '',
          });
        });
      } else {
        items.push({
          brushId: brush.id,
          label: brush.label,
          islem: brush.islem,
          disNo: teeth.join(', '),
          teeth,
          adet: teeth.length,
          implantBrand: brush.implantBrand || '',
          teslimDurumu: '',
        });
      }
    });
    CENELER.forEach((cene) => {
      const h = hareketli[cene.id];
      const tur = hareketliTuru(h?.turId);
      if (!tur) return;
      const teeth = sortTeethFdi(h.teeth);
      items.push({
        brushId: tur.id,
        label: tur.ozet,
        islem: tur.islem,
        disNo: teeth.length ? teeth.join(', ') : cene.label,
        teeth,
        adet: 1,
        implantBrand: '',
        teslimDurumu: 'Teslim Edildi',
        not: setDestekTag('', h.destek),
      });
    });
    return items;
  }, [draftMap, hareketli]);

  const { previewOdontogramMap, hareketliCizim } = useMemo(() => {
    const existingRecords = patientDetail?.records || [];
    const today = toIsoDateLocal(new Date());
    const syntheticRecords = groupedPayloadItems.map((it, idx) => ({
      id: `draft-${idx}-${it.brushId}`,
      tarih: today,
      saat: '',
      hasta: patientDetail?.hastaAdi || '',
      disNo: it.disNo,
      islem: it.islem,
      adet: it.adet,
      birimPrim: 0,
      toplamPrim: 0,
      not: buildNoteWithTags({
        not: it.not || '',
        isAnamnez: true,
        isTarihBelirsiz: true,
        implantBrand: it.implantBrand,
      }),
      teslimDurumu: it.teslimDurumu || '',
    }));
    const records = [...existingRecords, ...syntheticRecords];
    const map = computePatientOdontogram(records);
    return {
      previewOdontogramMap: map,
      hareketliCizim: hareketliProtezCizimi(buildProtezVakalari({ records }), map),
    };
  }, [patientDetail, groupedPayloadItems]);

  const summaryByBrush = useMemo(() => {
    const byBrush = {};
    Object.entries(draftMap).forEach(([toothStr, brushes]) => {
      const num = Number(toothStr);
      (brushes || []).forEach((bId) => {
        if (!byBrush[bId]) byBrush[bId] = [];
        byBrush[bId].push(num);
      });
    });
    const disler = DIS_BRUSHES.filter((b) => (byBrush[b.id] || []).length > 0).map(
      (b) => `${b.label}: ${byBrush[b.id].sort((a, bNum) => a - bNum).join(', ')}`
    );
    const protezler = CENELER.filter((c) => hareketli[c.id]).map((c) => {
      const h = hareketli[c.id];
      const yer = h.teeth.length ? sortTeethFdi(h.teeth).join(', ') : c.label;
      return `${hareketliTuru(h.turId)?.ozet}: ${yer}${h.destek.length ? ` (destek ${h.destek.join(', ')})` : ''}`;
    });
    return [...disler, ...protezler];
  }, [draftMap, hareketli]);

  if (!open || !patientDetail) return null;

  const aktifHareketli = hareketliTuru(activeBrush);
  const protezAcik =
    activeBrush === 'protez' || PROSTHESIS_BRUSH_IDS.includes(activeBrush) || Boolean(aktifHareketli);

  const selectBrush = (id) => {
    setActiveBrush(id);
    setShiftTargetTooth(null);
    setDestekModu(false);
  };

  const clearDraft = () => {
    setDraftMap({});
    setHareketli(BOS_HAREKETLI);
    setShiftTargetTooth(null);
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

  // Silgi: dişteki işareti, dişte işaret yoksa o çenedeki protezi kaldırır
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

  const handleToggleTooth = (num) => {
    if (activeBrush === 'protez') {
      showToast?.('Önce protez türünü seçin.', 'error');
      return;
    }
    if (aktifHareketli) {
      toggleHareketliDis(num);
      return;
    }
    if (activeBrush === 'eraser' && !(draftMap[num] || []).length) eraseHareketli(num);
    if (activeBrush === 'shift') {
      if ((draftMap[num] || []).length === 0) {
        showToast?.(`Diş ${num} üzerinde kaydırılacak taslak bulgu yok.`, 'error');
        setShiftTargetTooth(null);
        return;
      }
      setShiftTargetTooth(num);
      return;
    }

    setShiftTargetTooth(null);
    setDraftMap((prev) => {
      const next = { ...prev };
      if (activeBrush === 'eraser') {
        delete next[num];
        return next;
      }
      const current = next[num] || [];
      if (current.includes(activeBrush)) {
        const filtered = current.filter((b) => b !== activeBrush);
        if (filtered.length === 0) delete next[num];
        else next[num] = filtered;
        return next;
      }
      let updated = [...current];
      if (PROSTHESIS_BRUSH_IDS.includes(activeBrush)) {
        updated = updated.filter((b) => !PROSTHESIS_BRUSH_IDS.includes(b));
      }
      updated.push(activeBrush);
      next[num] = updated;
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
        if (PROSTHESIS_BRUSH_IDS.includes(bId)) {
          merged = merged.filter((m) => !PROSTHESIS_BRUSH_IDS.includes(m));
        }
        if (!merged.includes(bId)) merged.push(bId);
      });
      next[targetTooth] = merged;
      return next;
    });
    setShiftTargetTooth(targetTooth);
  };

  const handleArchToggle = (archTeeth) => {
    const sabitProtez = PROSTHESIS_BRUSH_IDS.includes(activeBrush);
    setDraftMap((prev) => {
      const next = { ...prev };
      const allHave = archTeeth.every((t) => (next[t] || []).includes(activeBrush));
      archTeeth.forEach((t) => {
        const cur = next[t] || [];
        if (allHave) {
          const filtered = cur.filter((b) => b !== activeBrush);
          if (filtered.length === 0) delete next[t];
          else next[t] = filtered;
        } else if (!cur.includes(activeBrush)) {
          next[t] = [...(sabitProtez ? cur.filter((b) => !PROSTHESIS_BRUSH_IDS.includes(b)) : cur), activeBrush];
        }
      });
      return next;
    });
  };

  const handleSelectArch = (lbl) => {
    const ceneler =
      lbl === 'Tüm Çene (Alt + Üst)' ? CENELER : CENELER.filter((c) => c.label === lbl);
    if (ceneler.length === 0) return;
    if (activeBrush === 'protez') {
      showToast?.('Önce protez türünü seçin.', 'error');
    } else if (aktifHareketli) {
      toggleHareketliCene(ceneler.map((c) => c.id));
    } else if (activeBrush === 'cekim') {
      handleArchToggle(ceneler.flatMap((c) => c.teeth));
    } else if (PROSTHESIS_BRUSH_IDS.includes(activeBrush)) {
      // Tam çene sabit protez 7'de biter; 8'ler gerekiyorsa tek tek işaretlenir
      handleArchToggle(ceneler.flatMap((c) => c.teeth).filter((n) => n % 10 !== 8));
    }
  };

  const handleSave = async () => {
    if (groupedPayloadItems.length === 0) {
      showToast?.('Lütfen şemadan en az bir diş/bulgu işaretleyin.', 'error');
      return;
    }
    showLoading?.('Anamnez bulguları kaydediliyor...');
    try {
      const res = await addAnamnezRecords(
        patientDetail.hastaAdi,
        groupedPayloadItems,
        patientDetail.profile?.doktorId || ''
      );
      hideLoading?.();
      showToast?.(res.message || 'Anamnez kayıtları eklendi.', 'success');
      await onSaved?.();
      onClose?.();
    } catch (err) {
      hideLoading?.();
      showToast?.(err.message || 'Anamnez kayıtları eklenemedi.', 'error');
    }
  };

  const draftToothNumbers = [
    ...new Set([
      ...Object.keys(draftMap).map(Number),
      ...CENELER.flatMap((c) => [...(hareketli[c.id]?.teeth || []), ...(hareketli[c.id]?.destek || [])]),
    ]),
  ];
  const viewerFilm = viewableFilms.find((f) => String(f.id) === String(viewerFilmId)) || null;
  const filmPanelVisible = showFilm && (viewableFilms.length > 0 || Boolean(xrayImageUrl));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-2.5 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-[98vw] max-w-[2200px] p-4 sm:p-6 border border-slate-200 my-auto h-[95vh] overflow-y-auto xl:overflow-hidden flex flex-col gap-4">
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
              {patientDetail.hastaAdi} — Mevcut Ağız Durumu (Anamnez)
            </h3>
            <p className="text-sm text-slate-500">
              Önce fırçayı seçin, ardından dişlere dokunun. Tüm kayıtlar 0 ₺ ve Tarih Belirsiz işlenir.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(viewableFilms.length > 0 || xrayImageUrl) && (
              <button
                type="button"
                onClick={() => setShowFilm((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                  showFilm
                    ? 'border-slate-800 bg-slate-800 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ImageIcon className="w-4 h-4" />
                {showFilm ? 'Filmi Gizle' : 'Filmi Göster'}
              </button>
            )}
            {patientFilms.length > 0 && onAnalyzeFilm && (
              <select
                value={selectedFilmId}
                onChange={(e) => {
                  const fId = e.target.value;
                  setSelectedFilmId(fId);
                  const found = patientFilms.find((f) => String(f.id) === String(fId));
                  if (found) onAnalyzeFilm(found);
                }}
                className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-800 outline-none"
              >
                <option value="">✨ Kayıtlı Filmden AI ile Doldur</option>
                {patientFilms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.filmTuru} ({formatDateTimeTR(f.filmTarihi, f.filmSaati)})
                  </option>
                ))}
              </select>
            )}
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

        <div className="flex flex-col xl:flex-row gap-4 xl:flex-1 xl:min-h-0">
        {filmPanelVisible && (
          <div className="always-dark shrink-0 xl:w-[46%] h-[55vh] sm:h-[60vh] xl:h-auto flex flex-col rounded-2xl border border-slate-300 overflow-hidden bg-slate-950">
            {viewableFilms.length > 1 && (
              <div className="shrink-0 flex gap-1.5 overflow-x-auto px-2 py-1.5 bg-slate-900 border-b border-slate-800">
                {viewableFilms.map((f) => {
                  const active = String(f.id) === String(viewerFilmId);
                  const thumb = filmUrlCache[f.thumbPath || f.storagePath] || '';
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setViewerFilmId(String(f.id))}
                      className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-xs font-semibold transition ${
                        active ? 'bg-teal-500 text-slate-950' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {thumb ? (
                        <img src={thumb} alt="" className="w-8 h-6 object-cover rounded" draggable={false} />
                      ) : (
                        <ImageIcon className="w-4 h-4" />
                      )}
                      <span className="whitespace-nowrap">
                        {f.filmTuru}
                        {f.disNo ? ` (${formatDisNoFdi(f.disNo)})` : ''} · {formatDateTR(f.filmTarihi)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            <XrayViewer
              src={viewerUrl}
              calibrationKey={viewerFilm?.storagePath || ''}
              filmType={viewerFilm?.filmTuru || ''}
              film={viewerFilm}
              onEnsureFilmUrl={onEnsureFilmUrl}
              className="flex-1 min-h-0"
              emptyText={viewerFilm || xrayImageUrl ? 'Film yükleniyor...' : 'Film seçilmedi'}
            />
          </div>
        )}

        <div className="flex-1 min-w-0 space-y-4 xl:overflow-y-auto xl:pr-1">
        {aiResult && showAiBanner && (
          <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-sky-950">
                <Sparkles className="w-4 h-4 text-sky-600 shrink-0" />
                <span>AI Taslağı Hazır — Diş numaralarını kontrol edip onaylayın</span>
              </div>
              <button type="button" onClick={() => setShowAiBanner(false)} className="text-sky-600 p-0.5">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {aiResult.summary && <p className="text-sm text-sky-900">{aiResult.summary}</p>}
            {Array.isArray(aiResult.warnings) && aiResult.warnings.length > 0 && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 space-y-0.5">
                <div className="text-xs font-bold text-amber-900 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                  Dikkat Edilmesi Gereken Bölgeler:
                </div>
                {aiResult.warnings.map((w, idx) => (
                  <div key={idx} className="text-xs text-amber-900">• {w}</div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold uppercase tracking-wider text-slate-500">Fırça Paleti</span>
            {groupedPayloadItems.length > 0 && (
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

          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
            {ANAMNEZ_BRUSHES.map((b) => {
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
                  <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-extrabold shrink-0 ${isActive ? 'bg-white/20 text-white' : 'bg-white/90 text-slate-800'}`}>
                    {b.badge}
                  </span>
                  <span className="truncate">{b.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => { if (!protezAcik) selectBrush('protez'); }}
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
                activeBrush === 'eraser' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-slate-100 text-slate-700'
              }`}
            >
              <Eraser className="w-4 h-4 shrink-0" />
              <span>Silgi</span>
            </button>
            <button
              type="button"
              onClick={() => selectBrush('shift')}
              className={`px-2.5 py-2 rounded-xl border text-sm font-semibold transition flex items-center gap-2 ${
                activeBrush === 'shift' ? 'border-violet-700 bg-violet-700 text-white' : 'border-violet-200 bg-violet-50 text-violet-800'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4 shrink-0" />
              <span>Kaydır</span>
            </button>
          </div>

          {protezAcik && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {ANAMNEZ_PROTEZ_GRUPLARI.map((g) => (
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
                  <span className="text-sm font-bold text-violet-950">Diş {shiftTargetTooth} seçili:</span>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => handleShiftTooth(-1)} className="px-2.5 py-1 rounded-lg bg-white border border-violet-300 text-sm font-semibold inline-flex items-center gap-1">
                      <ArrowLeft className="w-3.5 h-3.5" /> Sola Al
                    </button>
                    <button type="button" onClick={() => handleShiftTooth(1)} className="px-2.5 py-1 rounded-lg bg-white border border-violet-300 text-sm font-semibold inline-flex items-center gap-1">
                      Sağa Al <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              ) : (
                <span className="text-sm text-violet-900">Kaydırmak istediğiniz taslak bulgulu dişe tıklayın.</span>
              )}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4">
          <Odontogram
            mode="interactive"
            size="lg"
            odontogramMap={previewOdontogramMap}
            selectedTeeth={draftToothNumbers}
            showPrimaryTeeth={showPrimaryTeeth}
            onTogglePrimary={() => setShowPrimaryTeeth((v) => !v)}
            onToggleTooth={handleToggleTooth}
            protezBantlari={hareketliCizim.bantlar}
            destekIsaretleri={hareketliCizim.destek}
            onSelectArch={handleSelectArch}
            onClearTeeth={clearDraft}
          />
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-amber-950 flex-1">
            <div className="font-bold">Seçilen Anamnez Özeti</div>
            {summaryByBrush.length === 0 ? (
              <div className="text-amber-800/80">Henüz diş işaretlenmedi.</div>
            ) : (
              <div className="font-medium text-amber-900">
                {summaryByBrush.join(' | ')}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button type="button" onClick={onClose} className="px-5 py-2.5 text-sm sm:text-base font-medium text-slate-700 bg-white border border-slate-200 rounded-xl">
              Vazgeç
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={groupedPayloadItems.length === 0}
              className={`px-5 py-2.5 text-sm sm:text-base font-semibold text-white rounded-xl inline-flex items-center gap-1.5 ${
                groupedPayloadItems.length === 0 ? 'bg-slate-300 cursor-not-allowed' : 'bg-amber-600 hover:bg-amber-700'
              }`}
            >
              <Check className="w-4 h-4" />
              Anamnez Olarak Kaydet (0 ₺)
            </button>
          </div>
        </div>
        </div>
        </div>
      </div>
    </div>
  );
}
