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
import {
  formatDisNoFdi,
  buildNoteWithTags,
  computePatientOdontogram,
  formatDateTR,
  formatDateTimeTR,
  groupContiguousBridgeTeeth,
  toIsoDateLocal,
} from '../lib/utils';
import Odontogram from './Odontogram';
import XrayViewer from './XrayViewer';

const filmSortKey = (f) => `${f.filmTarihi || ''} ${f.filmSaati || ''}`;

export const ANAMNEZ_BRUSHES = [
  { id: 'cekim', label: 'Çekim', islem: 'Çekim', badge: 'X', colorCls: 'border-rose-300 bg-rose-50 text-rose-800', activeCls: 'border-rose-600 bg-rose-600 text-white ring-2 ring-rose-500/30' },
  { id: 'implant', label: 'İmplant', islem: 'İmplant Yerleştirme', implantBrand: 'Belirsiz', badge: '🔩', colorCls: 'border-slate-300 bg-slate-50 text-slate-800', activeCls: 'border-slate-700 bg-slate-700 text-white ring-2 ring-slate-500/30' },
  { id: 'kanal', label: 'Kanal Tedavisi', islem: 'Kanal Tedavisi (Anamnez)', badge: 'Knl', colorCls: 'border-red-300 bg-red-50 text-red-800', activeCls: 'border-red-600 bg-red-600 text-white ring-2 ring-red-500/30' },
  { id: 'post', label: 'Post', islem: 'Post', badge: 'Pst', colorCls: 'border-violet-300 bg-violet-50 text-violet-800', activeCls: 'border-violet-700 bg-violet-700 text-white ring-2 ring-violet-500/30' },
  { id: 'dolgu', label: 'Dolgu', islem: 'Dolgu (Anamnez)', badge: 'Dlg', colorCls: 'border-sky-300 bg-sky-50 text-sky-800', activeCls: 'border-sky-600 bg-sky-600 text-white ring-2 ring-sky-500/30' },
  { id: 'porselen', label: 'Porselen Kron', islem: 'Porselen Kron / Köprü', isProsthesis: true, teslimDurumu: 'Teslim Edildi', badge: 'Prs', colorCls: 'border-blue-300 bg-blue-50 text-blue-800', activeCls: 'border-blue-600 bg-blue-600 text-white ring-2 ring-blue-500/30' },
  { id: 'zirkon', label: 'Zirkon Kron', islem: 'Zirkon Kron / Köprü', isProsthesis: true, teslimDurumu: 'Teslim Edildi', badge: 'Zrk', colorCls: 'border-indigo-300 bg-indigo-50 text-indigo-800', activeCls: 'border-indigo-600 bg-indigo-600 text-white ring-2 ring-indigo-500/30' },
  { id: 'implant_porselen', label: 'İmplant Üstü Porselen', islem: 'İmplant Üstü Porselen', isProsthesis: true, teslimDurumu: 'Teslim Edildi', badge: 'İÜP', colorCls: 'border-teal-300 bg-teal-50 text-teal-800', activeCls: 'border-teal-600 bg-teal-600 text-white ring-2 ring-teal-500/30' },
  { id: 'gomulu', label: 'Gömülü Diş', islem: 'Gömülü Diş', badge: 'Göm', colorCls: 'border-purple-300 bg-purple-50 text-purple-800', activeCls: 'border-purple-600 bg-purple-600 text-white ring-2 ring-purple-500/30' },
  { id: 'radix', label: 'Kök Artığı (Radix)', islem: 'Kök Artığı (Radix)', badge: 'Kök', colorCls: 'border-amber-300 bg-amber-50 text-amber-800', activeCls: 'border-amber-700 bg-amber-700 text-white ring-2 ring-amber-500/30' },
];

const PROSTHESIS_BRUSH_IDS = ['porselen', 'zirkon', 'implant_porselen'];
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
    ANAMNEZ_BRUSHES.forEach((brush) => {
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
    return items;
  }, [draftMap]);

  const previewOdontogramMap = useMemo(() => {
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
        isAnamnez: true,
        isTarihBelirsiz: true,
        implantBrand: it.implantBrand,
      }),
      teslimDurumu: it.teslimDurumu || '',
    }));
    return computePatientOdontogram([...existingRecords, ...syntheticRecords]);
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
    return ANAMNEZ_BRUSHES.filter((b) => (byBrush[b.id] || []).length > 0).map((b) => ({
      id: b.id,
      label: b.label,
      teeth: byBrush[b.id].sort((a, bNum) => a - bNum),
    }));
  }, [draftMap]);

  if (!open || !patientDetail) return null;

  const handleToggleTooth = (num) => {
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

  const handleCekimArchToggle = (archTeeth) => {
    setDraftMap((prev) => {
      const next = { ...prev };
      const allHave = archTeeth.every((t) => (next[t] || []).includes('cekim'));
      archTeeth.forEach((t) => {
        const cur = next[t] || [];
        if (allHave) {
          const filtered = cur.filter((b) => b !== 'cekim');
          if (filtered.length === 0) delete next[t];
          else next[t] = filtered;
        } else if (!cur.includes('cekim')) {
          next[t] = [...cur, 'cekim'];
        }
      });
      return next;
    });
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

  const draftToothNumbers = Object.keys(draftMap).map(Number);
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
            {draftToothNumbers.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setDraftMap({});
                  setShiftTargetTooth(null);
                }}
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
                  onClick={() => {
                    setActiveBrush(b.id);
                    setShiftTargetTooth(null);
                  }}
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
              onClick={() => { setActiveBrush('eraser'); setShiftTargetTooth(null); }}
              className={`px-2.5 py-2 rounded-xl border text-sm font-semibold transition flex items-center gap-2 ${
                activeBrush === 'eraser' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-slate-100 text-slate-700'
              }`}
            >
              <Eraser className="w-4 h-4 shrink-0" />
              <span>Silgi</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveBrush('shift')}
              className={`px-2.5 py-2 rounded-xl border text-sm font-semibold transition flex items-center gap-2 ${
                activeBrush === 'shift' ? 'border-violet-700 bg-violet-700 text-white' : 'border-violet-200 bg-violet-50 text-violet-800'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4 shrink-0" />
              <span>Kaydır</span>
            </button>
          </div>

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
            onSelectArch={(lbl) => {
              if (activeBrush !== 'cekim') return;
              if (lbl === 'Tüm Çene (Alt + Üst)') handleCekimArchToggle([...FDI_UPPER, ...FDI_LOWER]);
              else if (lbl === 'Üst Çene') handleCekimArchToggle(FDI_UPPER);
              else if (lbl === 'Alt Çene') handleCekimArchToggle(FDI_LOWER);
            }}
            onClearTeeth={() => { setDraftMap({}); setShiftTargetTooth(null); }}
          />
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-amber-950 flex-1">
            <div className="font-bold">Seçilen Anamnez Özeti</div>
            {summaryByBrush.length === 0 ? (
              <div className="text-amber-800/80">Henüz diş işaretlenmedi.</div>
            ) : (
              <div className="font-medium text-amber-900">
                {summaryByBrush.map((s) => `${s.label}: ${s.teeth.join(', ')}`).join(' | ')}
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
