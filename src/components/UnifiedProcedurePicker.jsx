import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Layers, ListChecks, MousePointerClick, Plus, Search, Sparkles, X } from 'lucide-react';
import {
  buildUnifiedProcedureCatalog,
  detectProcedureMeta,
  PROCEDURE_CATEGORIES,
  PROTEZ_3LEVEL,
  TOMOGRAFI_REFERRAL_NOTE,
  isImplantBrandTariffRow,
} from '../lib/procedureCatalog';
import { formatTL, getProcedureDefaultFee, getProcedureUnitPrim } from '../lib/utils';

const RECENT_PROCS_KEY = 'klinik_takip_recent_procs_v1';

// "2. Ölçü Postu ile Ölçü" → aşama no ayrı rozet, kayda yalnızca aşama adı yazılır
// (baştaki "2." kayıtta "2. ölçü" gibi okunmasın diye)
function splitStage(stage) {
  const m = String(stage || '').match(/^(\d+)\.\s+(.*)$/);
  return m ? { no: m[1], name: m[2] } : { no: '', name: String(stage || '') };
}

function StageBadge({ no, selected }) {
  return (
    <span
      className={`inline-block mr-1.5 px-1.5 py-px rounded-md text-[10px] font-extrabold uppercase tracking-wide align-[1px] ${
        selected ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-500'
      }`}
    >
      {no}. Aşama
    </span>
  );
}

function readRecentProcedures() {
  try {
    const raw = localStorage.getItem(RECENT_PROCS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

function saveRecentProcedure(islemAdi) {
  if (!islemAdi) return;
  try {
    const prev = readRecentProcedures().filter((p) => p !== islemAdi);
    localStorage.setItem(RECENT_PROCS_KEY, JSON.stringify([islemAdi, ...prev].slice(0, 12)));
  } catch {
    // ignore storage errors
  }
}

const CAT_BADGE_COLORS = {
  sky: 'bg-sky-50 text-sky-900 border-sky-200',
  emerald: 'bg-emerald-50 text-emerald-900 border-emerald-200',
  teal: 'bg-teal-50 text-teal-900 border-teal-200',
  rose: 'bg-rose-50 text-rose-900 border-rose-200',
  lime: 'bg-lime-50 text-lime-900 border-lime-200',
  indigo: 'bg-indigo-50 text-indigo-900 border-indigo-200',
  amber: 'bg-amber-50 text-amber-900 border-amber-200',
  violet: 'bg-violet-50 text-violet-900 border-violet-200',
  fuchsia: 'bg-fuchsia-50 text-fuchsia-900 border-fuchsia-200',
  slate: 'bg-slate-100 text-slate-800 border-slate-200',
};

// Kategori rayındaki renk noktaları (tam statik sınıf adları)
const CAT_DOT_COLORS = {
  sky: 'bg-sky-500',
  emerald: 'bg-emerald-500',
  teal: 'bg-teal-500',
  rose: 'bg-rose-500',
  lime: 'bg-lime-500',
  indigo: 'bg-indigo-500',
  amber: 'bg-amber-500',
  violet: 'bg-violet-500',
  fuchsia: 'bg-fuchsia-500',
  slate: 'bg-slate-500',
};

const WORKSPACE_LIST_HEIGHT = 'h-[460px] sm:h-[520px] xl:h-[640px]';
// fillHeight: xl+ ekranda sabit yükseklik yerine üst kapsayıcının kalan yüksekliğini doldurur
const WORKSPACE_FILL_HEIGHT = 'h-[460px] sm:h-[520px] xl:h-auto xl:flex-1 xl:min-h-0';

export default function UnifiedProcedurePicker({
  value = '',
  onChange,
  tarife = [],
  label = 'İşlem Seçimi *',
  compact = false,
  collapsible = false,
  showPrices = true,
  allowCustom = true,
  listHeightClass = '',
  variant = 'default', // 'default' | 'workspace'
  fillHeight = false, // sadece workspace: xl+ ekranda kapsayıcı yüksekliğini doldur
}) {
  const isWs = variant === 'workspace';
  const [expanded, setExpanded] = useState(!collapsible || !value);
  const [activeCat, setActiveCat] = useState('ALL'); // 'ALL' | 'RECENT' | categoryId
  // Seçili kategorinin alt başlığı (null = kategorinin tamamı).
  // Protez: 'direct' | `mat:<materyal adı>` ; diğerleri: altKategori adı
  const [activeSub, setActiveSub] = useState(null);
  const [search, setSearch] = useState('');
  const listScrollRef = useRef(null);
  const [recentList, setRecentList] = useState(() => readRecentProcedures());

  const searchLower = search.trim().toLocaleLowerCase('tr-TR');

  // Katalog (PROCEDURE_TREE sırası) + özel prim/ücret kuralları (kanal, RT, kanal üstü dolgu…)
  const catalogByCategory = useMemo(() => {
    // İmplant marka fiyat satırları işlem değildir, listede gösterilmez
    const raw = buildUnifiedProcedureCatalog((tarife || []).filter((t) => !isImplantBrandTariffRow(t)));
    const priced = new Map();
    raw.forEach((items, cat) => {
      priced.set(
        cat,
        items.map((it) => ({
          ...it,
          birimPrim: getProcedureUnitPrim(it.val, tarife) ?? it.birimPrim,
          hastaUcreti: getProcedureDefaultFee(it.val, tarife) || it.hastaUcreti,
        }))
      );
    });
    return priced;
  }, [tarife]);

  const handleSelect = (val) => {
    const clean = String(val || '').trim();
    if (!clean) return;
    saveRecentProcedure(clean);
    setRecentList(readRecentProcedures());
    const meta = detectProcedureMeta(clean, tarife);
    onChange?.(clean, meta);
    setSearch('');
    if (collapsible) setExpanded(false);
  };

  // Protez: aşamalı malzemeler (PROTEZ_3LEVEL) + düz kalemler (d grubu alt başlıkları, tarifeden eklenenler)
  const protezDirectItems = useMemo(() => catalogByCategory.get('Protez') || [], [catalogByCategory]);

  // Kategori rayı için toplam kalem sayıları (arama yokken)
  const baseCatCounts = useMemo(() => {
    const counts = {};
    PROCEDURE_CATEGORIES.forEach((cat) => {
      if (cat.id === 'Protez') {
        const treeCount = PROTEZ_3LEVEL.reduce(
          (sum, sub) => sum + sub.materials.reduce((s, m) => s + m.stages.length, 0),
          0
        );
        counts[cat.id] = protezDirectItems.length + treeCount;
      } else {
        counts[cat.id] = (catalogByCategory.get(cat.id) || []).length;
      }
    });
    return counts;
  }, [catalogByCategory, protezDirectItems]);

  // Arama veya kategori filtresine göre filtrelenmiş bölümler
  const visibleSections = useMemo(() => {
    const catsToShow =
      activeCat === 'ALL' || searchLower
        ? PROCEDURE_CATEGORIES
        : PROCEDURE_CATEGORIES.filter((c) => c.id === activeCat);

    const sections = [];
    // Alt başlık filtresi yalnızca tek kategori seçiliyken ve arama yokken uygulanır
    const subFilter = !searchLower && activeCat !== 'ALL' && activeCat !== 'RECENT' ? activeSub : null;
    const subOk = (it) => !subFilter || (it.altKategori || 'Genel') === subFilter;
    const textHit = (it) =>
      it.label.toLocaleLowerCase('tr-TR').includes(searchLower) ||
      it.altKategori.toLocaleLowerCase('tr-TR').includes(searchLower);

    catsToShow.forEach((catMeta) => {
      const catMatch = Boolean(searchLower) && catMeta.label.toLocaleLowerCase('tr-TR').includes(searchLower);

      if (catMeta.id === 'Protez') {
        // Filtre anahtarları: 'grp:<grup>' tüm grup, 'mat:<malzeme>' tek malzeme, 'alt:<alt başlık>' düz alt başlık
        const fGrp = subFilter?.startsWith('grp:') ? subFilter.slice(4) : null;
        const fMat = subFilter?.startsWith('mat:') ? subFilter.slice(4) : null;
        const fAlt = subFilter?.startsWith('alt:') ? subFilter.slice(4) : null;

        const directFiltered = fMat
          ? []
          : protezDirectItems.filter(
              (it) =>
                (!fAlt || it.altKategori === fAlt) &&
                (!fGrp || it.protezGroup === fGrp) &&
                (!searchLower || catMatch || textHit(it))
            );

        const tree = PROTEZ_3LEVEL.filter((g) => !fGrp || g.sub === fGrp)
          .map((g) => {
            const grpMatch = Boolean(searchLower) && g.title.toLocaleLowerCase('tr-TR').includes(searchLower);
            const materials = fAlt
              ? []
              : g.materials
                  .filter((m) => !fMat || m.name === fMat)
                  .map((mat) => {
                    const matMatch =
                      Boolean(searchLower) &&
                      `${mat.name} ${mat.displayLabel || ''}`.toLocaleLowerCase('tr-TR').includes(searchLower);
                    const stages = mat.stages.filter(
                      (stage) =>
                        !searchLower ||
                        catMatch ||
                        grpMatch ||
                        matMatch ||
                        `${mat.name} — ${stage}`.toLocaleLowerCase('tr-TR').includes(searchLower)
                    );
                    return { ...mat, stages };
                  })
                  .filter((m) => m.stages.length > 0);
            const flatItems = directFiltered.filter((it) => it.protezGroup === g.sub);
            return { ...g, materials, flatItems };
          })
          .filter((g) => g.materials.length > 0 || g.flatItems.length > 0);

        const extraItems = directFiltered.filter((it) => !it.protezGroup);
        if (tree.length > 0 || extraItems.length > 0) {
          sections.push({ catMeta, type: 'protez', tree, extraItems });
        }
        return;
      }

      const items = catalogByCategory.get(catMeta.id) || [];
      const filtered = items.filter((it) => subOk(it) && (!searchLower || catMatch || textHit(it)));
      if (filtered.length > 0) {
        sections.push({ catMeta, type: 'flat', items: filtered });
      }
    });

    return sections;
  }, [activeCat, activeSub, searchLower, catalogByCategory, protezDirectItems]);

  // Seçili kategorinin alt başlıkları (kategori rayında kategorinin hemen altında açılır)
  // [{ group?: string, groupKey?: string, count?: number, subs: [{ key, label, count }] }]
  const subNavGroups = useMemo(() => {
    if (activeCat === 'ALL' || activeCat === 'RECENT') return [];
    if (activeCat === 'Protez') {
      const groups = PROTEZ_3LEVEL.map((g) => {
        const flatCounts = new Map();
        protezDirectItems
          .filter((it) => it.protezGroup === g.sub)
          .forEach((it) => flatCounts.set(it.altKategori, (flatCounts.get(it.altKategori) || 0) + 1));
        const subs = [
          ...g.materials.map((m) => ({ key: `mat:${m.name}`, label: m.displayLabel || m.name, count: m.stages.length })),
          ...Array.from(flatCounts, ([name, count]) => ({ key: `alt:${name}`, label: name, count })),
        ];
        return {
          group: g.title,
          groupKey: `grp:${g.sub}`,
          count: subs.reduce((a, s) => a + s.count, 0),
          subs,
        };
      });
      const extraCounts = new Map();
      protezDirectItems
        .filter((it) => !it.protezGroup)
        .forEach((it) => extraCounts.set(it.altKategori, (extraCounts.get(it.altKategori) || 0) + 1));
      if (extraCounts.size > 0) {
        groups.push({
          group: 'Tarifeden Eklenenler',
          subs: Array.from(extraCounts, ([name, count]) => ({ key: `alt:${name}`, label: name, count })),
        });
      }
      return groups;
    }
    const items = catalogByCategory.get(activeCat) || [];
    const counts = new Map();
    items.forEach((it) => {
      const sub = it.altKategori || 'Genel';
      counts.set(sub, (counts.get(sub) || 0) + 1);
    });
    if (counts.size < 2) return [];
    return [{ group: null, subs: Array.from(counts, ([key, count]) => ({ key, label: key, count })) }];
  }, [activeCat, catalogByCategory, protezDirectItems]);

  // Kategori / alt başlık değişince listeyi en üste kaydır
  useEffect(() => {
    if (listScrollRef.current) listScrollRef.current.scrollTop = 0;
  }, [activeCat, activeSub]);

  // Arama sırasında kategori başına eşleşme sayıları
  const searchCatCounts = useMemo(() => {
    if (!searchLower) return null;
    const counts = {};
    visibleSections.forEach((sec) => {
      if (sec.type === 'protez') {
        counts[sec.catMeta.id] =
          sec.extraItems.length +
          sec.tree.reduce(
            (sum, g) => sum + g.flatItems.length + g.materials.reduce((s, m) => s + m.stages.length, 0),
            0
          );
      } else {
        counts[sec.catMeta.id] = sec.items.length;
      }
    });
    return counts;
  }, [searchLower, visibleSections]);

  const recentItems = useMemo(() => {
    return recentList
      .filter((name) => !searchLower || name.toLocaleLowerCase('tr-TR').includes(searchLower))
      .map((name) => {
        const meta = detectProcedureMeta(name, tarife);
        return {
          val: name,
          label: name,
          altKategori: meta.kategori,
          birimPrim: getProcedureUnitPrim(name, tarife) ?? 0,
          hastaUcreti: getProcedureDefaultFee(name, tarife),
        };
      });
  }, [recentList, searchLower, tarife]);

  const renderPriceTags = (prim, fee) => {
    if (!showPrices) return null;
    if (isWs) {
      return (
        <div className="flex flex-col items-end gap-1 shrink-0 2xl:flex-row 2xl:items-center 2xl:gap-1.5">
          {fee > 0 && (
            <span className="inline-flex items-baseline gap-1 px-2 py-1 rounded-lg bg-slate-100 text-slate-900 text-xs sm:text-sm font-bold whitespace-nowrap">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Ücret</span>
              {formatTL(fee)}
            </span>
          )}
          {prim > 0 ? (
            <span className="inline-flex items-baseline gap-1 px-2 py-1 rounded-lg bg-teal-50 text-teal-800 ring-1 ring-teal-200 text-xs sm:text-sm font-bold whitespace-nowrap">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-teal-600">Prim</span>
              +{formatTL(prim)}
            </span>
          ) : (
            <span className="inline-flex items-baseline gap-1 px-2 py-1 rounded-lg bg-slate-50 text-slate-500 text-xs sm:text-sm font-medium whitespace-nowrap">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Prim</span>
              0 ₺
            </span>
          )}
        </div>
      );
    }
    return (
      <div className="flex items-center gap-1.5 shrink-0">
        {fee > 0 && (
          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-xs sm:text-sm font-semibold">
            {formatTL(fee)}
          </span>
        )}
        {prim > 0 ? (
          <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 text-xs sm:text-sm font-bold">
            +{formatTL(prim)}
          </span>
        ) : (
          <span className="text-xs sm:text-sm text-slate-500 font-medium">0 ₺ prim</span>
        )}
      </div>
    );
  };

  const getRowCls = (selected, leftPad = 'pl-4') =>
    isWs
      ? `w-full text-left ${leftPad} pr-4 py-3 text-[15px] sm:text-base leading-snug transition flex items-center justify-between gap-3 border-l-4 ${
          selected
            ? 'bg-teal-50 text-teal-950 font-bold border-l-teal-600'
            : 'border-l-transparent text-slate-800 hover:bg-teal-50/60 hover:border-l-teal-300 font-medium'
        }`
      : `w-full text-left ${leftPad} pr-4 py-2.5 sm:py-3 text-sm sm:text-[15px] transition flex items-center justify-between gap-2 ${
          selected
            ? 'bg-teal-50 text-teal-900 font-bold border-l-4 border-l-teal-600'
            : 'text-slate-800 hover:bg-teal-50/60 font-medium'
        }`;

  const rowLabelCls = isWs
    ? 'min-w-0 flex-1 flex items-start gap-2 break-words'
    : 'truncate flex items-center gap-2';

  const checkIcon = <Check className={isWs ? 'w-5 h-5 text-teal-600 shrink-0 mt-0.5' : 'w-4 h-4 text-teal-600 shrink-0'} />;

  const catHeaderCls = isWs
    ? 'sticky top-0 z-10 px-4 py-2.5 border-y font-extrabold text-sm uppercase tracking-wide shadow-xs'
    : 'px-4 py-2 border-y font-extrabold text-xs sm:text-sm uppercase tracking-wide';

  const subHeaderCls = isWs
    ? 'px-4 py-2 bg-slate-100 text-sm font-bold text-slate-700 border-b border-slate-200'
    : 'pl-4 pr-4 py-1.5 bg-slate-100/80 text-xs sm:text-sm font-bold text-slate-700 border-b border-slate-200/60';

  const selectedMeta = value ? detectProcedureMeta(value, tarife) : null;
  const selectedUnitFee = value ? getProcedureDefaultFee(value, tarife) : 0;
  const selectedUnitPrim = value ? getProcedureUnitPrim(value, tarife) ?? 0 : 0;

  const clearSelection = () => {
    onChange?.('', null);
    if (collapsible) setExpanded(true);
  };

  // ── Liste gövdesi (iki varyantta ortak) ─────────────────────────────
  const renderListBody = () => (
    <>
      {allowCustom && search.trim() && (
        <button
          type="button"
          onClick={() => handleSelect(search.trim())}
          className={`w-full text-left px-4 ${
            isWs ? 'py-3.5 text-[15px] sm:text-base' : 'py-3 text-sm sm:text-[15px]'
          } bg-amber-50/70 hover:bg-amber-100/80 text-amber-950 font-semibold flex items-center gap-2 transition`}
        >
          <Plus className="w-5 h-5 text-amber-700 shrink-0" />
          <span className={isWs ? 'min-w-0 break-words' : 'truncate'}>
            Özel işlem olarak seç: <strong>&quot;{search.trim()}&quot;</strong>
          </span>
        </button>
      )}

      {activeCat === 'RECENT' && !searchLower ? (
        recentItems.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500">Henüz sık kullanılan işlem yok.</div>
        ) : (
          <div>
            <div
              className={
                isWs
                  ? 'sticky top-0 z-10 bg-amber-50 text-amber-900 font-extrabold text-sm uppercase tracking-wide px-4 py-2.5 border-y border-amber-200 shadow-xs'
                  : 'bg-amber-50 text-amber-900 font-extrabold text-xs sm:text-sm uppercase tracking-wide px-4 py-2'
              }
            >
              Son &amp; Sık Kullanılan İşlemler
            </div>
            {recentItems.map((it) => {
              const selected = value === it.val;
              return (
                <button
                  key={it.val}
                  type="button"
                  onClick={() => handleSelect(it.val)}
                  className={getRowCls(selected, 'pl-4')}
                >
                  <span className={rowLabelCls}>
                    {selected && checkIcon}
                    <span>
                      {it.label}
                      {isWs ? (
                        <span className="ml-2 inline-block align-middle px-2 py-0.5 rounded-md bg-slate-100 text-xs font-semibold text-slate-600">
                          {it.altKategori}
                        </span>
                      ) : (
                        <span className="ml-2 text-xs text-slate-500">({it.altKategori})</span>
                      )}
                    </span>
                  </span>
                  {renderPriceTags(it.birimPrim, it.hastaUcreti)}
                </button>
              );
            })}
          </div>
        )
      ) : visibleSections.length === 0 ? (
        <div className="p-6 text-center text-sm sm:text-base text-slate-500">
          Aramanızla eşleşen işlem bulunamadı. Yukarıdan özel işlem olarak ekleyebilirsiniz.
        </div>
      ) : (
        visibleSections.map((sec) => {
          const badgeCls = CAT_BADGE_COLORS[sec.catMeta.color] || CAT_BADGE_COLORS.slate;
          if (sec.type === 'protez') {
            // Düz (aşamasız) kalemler: alt başlığa göre gruplu satırlar
            const renderFlatRows = (items) => {
              const bySub = new Map();
              items.forEach((it) => {
                if (!bySub.has(it.altKategori)) bySub.set(it.altKategori, []);
                bySub.get(it.altKategori).push(it);
              });
              return Array.from(bySub, ([subName, subItems]) => (
                <div key={subName} className={isWs ? 'divide-y divide-slate-100' : ''}>
                  <div className={subHeaderCls}>{subName}</div>
                  {subItems.map((it) => {
                    const selected = value === it.val;
                    return (
                      <button
                        key={it.val}
                        type="button"
                        onClick={() => handleSelect(it.val)}
                        className={getRowCls(selected, isWs ? 'pl-4' : 'pl-6')}
                      >
                        <span className={rowLabelCls}>
                          {selected && checkIcon}
                          <span>{it.label}</span>
                        </span>
                        {renderPriceTags(it.birimPrim, it.hastaUcreti)}
                      </button>
                    );
                  })}
                </div>
              ));
            };
            const groupHeaderCls = isWs
              ? 'px-4 py-2.5 bg-slate-200/70 text-slate-900 font-extrabold text-sm sm:text-[15px]'
              : 'pl-4 pr-4 py-2 bg-slate-200/70 text-slate-900 font-extrabold text-sm border-y border-slate-300/60';

            return (
              <div key={sec.catMeta.id}>
                <div className={`${catHeaderCls} ${badgeCls}`}>{sec.catMeta.label}</div>

                {sec.tree.map((g) => (
                  <div key={g.title} className={isWs ? 'border-t border-slate-200' : ''}>
                    <div className={groupHeaderCls}>{g.title}</div>
                    {g.materials.length > 0 &&
                      (isWs ? (
                        // Workspace: materyal kartları + büyük aşama butonları
                        <div className="p-3 sm:p-4 space-y-3 bg-slate-50/40">
                          {g.materials.map((mat) => (
                            <div
                              key={mat.name}
                              className="rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5 shadow-xs"
                            >
                              <div className="text-[15px] sm:text-base font-bold text-teal-900 mb-2.5 leading-snug">
                                {mat.displayLabel || mat.name}
                              </div>
                              {/* Sütun sayısı ekrana değil listenin gerçek genişliğine göre: dar modalda yazılar kırpılmaz */}
                              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,11rem),1fr))] gap-2">
                                {mat.stages.map((stage) => {
                                  const { no: stageNo, name: stageName } = splitStage(stage);
                                  const fullVal = `${mat.name} — ${stageName}`;
                                  const selected = value === fullVal || value === `${mat.name} — ${stage}`;
                                  const unitPrim = getProcedureUnitPrim(fullVal, tarife) ?? 0;
                                  const unitFee = getProcedureDefaultFee(fullVal, tarife);
                                  return (
                                    <button
                                      key={fullVal}
                                      type="button"
                                      onClick={() => handleSelect(fullVal)}
                                      className={`text-left px-3.5 py-2.5 rounded-xl border text-sm font-semibold leading-snug transition flex flex-col gap-1.5 ${
                                        selected
                                          ? 'border-teal-600 bg-teal-600 text-white shadow-sm'
                                          : 'border-slate-200 bg-white text-slate-800 hover:border-teal-400 hover:bg-teal-50/60'
                                      }`}
                                    >
                                      <span className="flex items-start gap-1.5">
                                        {selected && <Check className="w-4 h-4 shrink-0 mt-0.5" />}
                                        <span className="break-words">
                                          {stageNo && <StageBadge no={stageNo} selected={selected} />}
                                          {stageName}
                                        </span>
                                      </span>
                                      {showPrices && (
                                        <span
                                          className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold ${
                                            selected ? 'text-teal-50' : 'text-slate-500'
                                          }`}
                                        >
                                          {unitFee > 0 && <span>Ücret {formatTL(unitFee)}</span>}
                                          <span className={selected ? '' : unitPrim > 0 ? 'text-teal-700' : 'text-slate-400'}>
                                            Prim {unitPrim > 0 ? `+${formatTL(unitPrim)}` : '0 ₺'}
                                          </span>
                                        </span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        g.materials.map((mat) => (
                          <div key={mat.name}>
                            <div className="pl-6 pr-4 py-1.5 text-teal-900 bg-slate-50 font-bold text-xs sm:text-sm border-b border-slate-100">
                              {mat.displayLabel || mat.name}
                            </div>
                            {mat.stages.map((stage) => {
                              const { no: stageNo, name: stageName } = splitStage(stage);
                              const fullVal = `${mat.name} — ${stageName}`;
                              const selected = value === fullVal || value === `${mat.name} — ${stage}`;
                              const unitPrim = getProcedureUnitPrim(fullVal, tarife) ?? 0;
                              const unitFee = getProcedureDefaultFee(fullVal, tarife);
                              return (
                                <button
                                  key={fullVal}
                                  type="button"
                                  onClick={() => handleSelect(fullVal)}
                                  className={getRowCls(selected, 'pl-9')}
                                >
                                  <span className={rowLabelCls}>
                                    {selected && checkIcon}
                                    <span>
                                      {stageNo && <StageBadge no={stageNo} selected={selected} />}
                                      {stageName}
                                    </span>
                                  </span>
                                  {renderPriceTags(unitPrim, unitFee)}
                                </button>
                              );
                            })}
                          </div>
                        ))
                      ))}
                    {g.flatItems.length > 0 && renderFlatRows(g.flatItems)}
                  </div>
                ))}

                {sec.extraItems.length > 0 && (
                  <div className={isWs ? 'border-t border-slate-200' : ''}>
                    <div className={groupHeaderCls}>Tarifeden Eklenen Protez İşlemleri</div>
                    {renderFlatRows(sec.extraItems)}
                  </div>
                )}
              </div>
            );
          }

          // Alt kategorilere grupla
          const bySub = new Map();
          sec.items.forEach((it) => {
            const sub = it.altKategori || 'Genel';
            if (!bySub.has(sub)) bySub.set(sub, []);
            bySub.get(sub).push(it);
          });
          const subEntries = Array.from(bySub.entries());

          return (
            <div key={sec.catMeta.id}>
              <div className={`${catHeaderCls} ${badgeCls}`}>{sec.catMeta.label}</div>
              {subEntries.map(([subName, subItems]) => (
                <div key={subName} className={isWs ? 'divide-y divide-slate-100' : ''}>
                  {subEntries.length > 1 && <div className={subHeaderCls}>{subName}</div>}
                  {subItems.map((it) => {
                    const selected = value === it.val;
                    return (
                      <button
                        key={it.val}
                        type="button"
                        onClick={() => handleSelect(it.val)}
                        className={getRowCls(
                          selected,
                          isWs ? 'pl-4' : subEntries.length > 1 ? 'pl-6' : 'pl-4'
                        )}
                      >
                        <span className={rowLabelCls}>
                          {selected && checkIcon}
                          <span>{it.label}</span>
                        </span>
                        {renderPriceTags(it.birimPrim, it.hastaUcreti)}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          );
        })
      )}
    </>
  );

  const tomografiNote = selectedMeta?.isTomografiReferral && (
    <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs sm:text-sm text-amber-950 flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <span className="font-extrabold">ⓘ {TOMOGRAFI_REFERRAL_NOTE}</span>
      <span className="text-amber-800">
        (Klinikte CBCT cihazı bulunmadığı için dış görüntüleme merkezine yönlendirme notu eklendi.)
      </span>
    </div>
  );

  // ════════════════════════════════════════════════════════════════════
  // WORKSPACE VARYANTI — Kategori rayı + geniş okunaklı liste
  // ════════════════════════════════════════════════════════════════════
  if (isWs) {
    const railBtnCls = (active) =>
      `w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-left leading-snug transition ${
        active
          ? 'bg-teal-600 text-white shadow-sm'
          : 'text-slate-700 hover:bg-white hover:shadow-xs'
      }`;
    const countBadgeCls = (active, dim) =>
      `ml-auto shrink-0 min-w-[1.75rem] text-center px-1.5 py-0.5 rounded-md text-xs font-bold ${
        active
          ? 'bg-white/25 text-white'
          : dim
          ? 'bg-slate-100 text-slate-400'
          : 'bg-slate-200/80 text-slate-700'
      }`;
    const pickCategory = (id) => {
      setActiveCat(id);
      setActiveSub(null);
      setSearch('');
    };
    const pickSub = (key) => {
      setActiveSub((prev) => (prev === key ? null : key));
      setSearch('');
    };
    const subBtnCls = (active, indent = false) =>
      `w-full flex items-center gap-2 ${indent ? 'pl-5' : 'pl-3'} pr-2 py-2 rounded-lg text-[13px] 2xl:text-sm font-semibold text-left leading-snug transition ${
        active
          ? 'bg-teal-100 text-teal-900 ring-1 ring-teal-300'
          : 'text-slate-700 hover:bg-white hover:text-teal-800'
      }`;
    // Protez a/b/c/d grupları: alt başlıklar yalnızca gruba tıklanınca (veya içinden biri seçiliyken) açılır
    const isGroupOpen = (g) => activeSub === g.groupKey || g.subs.some((s) => s.key === activeSub);
    const renderSubNav = () =>
      subNavGroups.length > 0 && (
        <div className="ml-3 pl-2 border-l-2 border-teal-200 space-y-0.5 py-1">
          {subNavGroups.map((g, gi) => (
            <div key={g.group || `g${gi}`} className="space-y-0.5">
              {g.group &&
                (g.groupKey ? (
                  // Tıklanabilir grup başlığı (ör. Protez → a) Diş Destekli Sabit Protez)
                  <button
                    type="button"
                    onClick={() => pickSub(g.groupKey)}
                    className={`w-full flex items-center gap-2 px-2 pt-2 pb-1 rounded-lg text-[13px] 2xl:text-sm font-extrabold text-left leading-snug transition ${
                      activeSub === g.groupKey ? 'bg-teal-100 text-teal-900 ring-1 ring-teal-300' : 'text-slate-800 hover:bg-white'
                    }`}
                  >
                    {isGroupOpen(g) ? (
                      <ChevronDown className="w-3.5 h-3.5 shrink-0 text-teal-600" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    )}
                    <span className="min-w-0 break-words">{g.group}</span>
                    <span className="ml-auto shrink-0 text-[11px] font-bold text-slate-400">{g.count}</span>
                  </button>
                ) : (
                  <div className="px-2 pt-1.5 pb-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                    {g.group}
                  </div>
                ))}
              {(!g.groupKey || isGroupOpen(g)) && g.subs.map((s) => {
                const on = activeSub === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => pickSub(s.key)}
                    className={subBtnCls(on, Boolean(g.groupKey))}
                  >
                    <span className="min-w-0 break-words">{s.label}</span>
                    <span
                      className={`ml-auto shrink-0 text-[11px] font-bold ${on ? 'text-teal-700' : 'text-slate-400'}`}
                    >
                      {s.count}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      );
    const isCatActive = (id) => !searchLower && activeCat === id;
    const totalBaseCount = Object.values(baseCatCounts).reduce((a, b) => a + b, 0);
    const totalSearchCount = searchCatCounts
      ? Object.values(searchCatCounts).reduce((a, b) => a + b, 0)
      : 0;
    const paneHeight = fillHeight
      ? WORKSPACE_FILL_HEIGHT
      : listHeightClass || WORKSPACE_LIST_HEIGHT;

    return (
      <div className={fillHeight ? 'space-y-2 xl:h-full xl:flex xl:flex-col xl:min-h-0' : 'space-y-2'}>
        {/* Kompakt başlık satırı (etiket + seçim yoksa kısa ipucu) */}
        <div className="shrink-0 flex flex-wrap items-center gap-x-3 gap-y-1">
          <label className="text-sm font-bold text-slate-700 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-teal-600 shrink-0" />
            {label}
          </label>
          {!value && (
            <span className="inline-flex items-center gap-1 text-xs sm:text-sm text-slate-400">
              <MousePointerClick className="w-4 h-4 shrink-0" />
              Listeden işlem seçin veya arayın
            </span>
          )}
          {collapsible && value && (
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              className="ml-auto px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 transition"
            >
              {expanded ? 'Listeyi Gizle' : 'Listeyi Aç'}
            </button>
          )}
        </div>

        {/* Seçili işlem — tek satırlık ince çubuk */}
        {value && (
          <div className="shrink-0 rounded-xl border border-teal-400 bg-teal-50/70 pl-3 pr-1.5 py-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <Check className="w-4 h-4 text-teal-600 shrink-0" />
            <span className="min-w-0 flex-1 text-sm sm:text-[15px] font-extrabold text-teal-950 leading-snug break-words">
              {value}
            </span>
            {selectedMeta?.kategori && (
              <span className="px-2 py-0.5 rounded-md bg-white border border-teal-200 text-xs font-semibold text-teal-800">
                {selectedMeta.kategori}
              </span>
            )}
            {showPrices && selectedUnitFee > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-xs font-bold text-slate-800">
                Ücret {formatTL(selectedUnitFee)}
              </span>
            )}
            {showPrices && selectedUnitPrim > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-white border border-teal-200 text-xs font-bold text-teal-800">
                Prim +{formatTL(selectedUnitPrim)}
              </span>
            )}
            <button
              type="button"
              onClick={clearSelection}
              title="Seçimi Temizle"
              aria-label="Seçimi Temizle"
              className="p-1 rounded-md text-rose-500 hover:text-rose-700 hover:bg-rose-50 transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {tomografiNote}

        {expanded && (
          <div
            className={
              fillHeight
                ? 'rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden xl:flex-1 xl:min-h-0 xl:flex xl:flex-col'
                : 'rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden'
            }
          >
            {/* Arama Kutusu */}
            <div className="shrink-0 p-2.5 border-b border-slate-200 bg-slate-50/80 space-y-2.5">
              <div className="relative">
                <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="İşlem ara... (örn: dolgu, zirkon, gömülü, implant, kanal, beyazlatma)"
                  className="w-full rounded-xl border border-slate-300 bg-white pl-12 pr-12 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    title="Aramayı Temizle"
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>

              {/* Küçük ekran: sarılan kategori hapları */}
              <div className="flex flex-wrap items-center gap-2 md:hidden">
                <button
                  type="button"
                  onClick={() => pickCategory('ALL')}
                  className={`px-3 py-2 rounded-xl text-sm font-semibold transition ${
                    isCatActive('ALL') || searchLower
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  Tümü
                </button>
                {recentList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => pickCategory('RECENT')}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold transition ${
                      isCatActive('RECENT')
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-amber-800'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                    Sık Kullanılanlar
                  </button>
                )}
                {PROCEDURE_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => pickCategory(cat.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold transition ${
                      isCatActive(cat.id)
                        ? 'bg-teal-600 text-white shadow-xs'
                        : 'bg-white border border-slate-200 text-slate-700'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${CAT_DOT_COLORS[cat.color] || CAT_DOT_COLORS.slate}`} />
                    {cat.label}
                  </button>
                ))}
              </div>

              {/* Küçük ekran: seçili kategorinin alt başlıkları */}
              {!searchLower && subNavGroups.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 md:hidden pt-2 border-t border-slate-200">
                  {subNavGroups
                    .flatMap((g) =>
                      g.groupKey
                        ? [{ key: g.groupKey, label: g.group, isGroup: true }, ...(isGroupOpen(g) ? g.subs : [])]
                        : g.subs
                    )
                    .map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => pickSub(s.key)}
                      className={`px-2.5 py-1.5 rounded-lg text-[13px] transition ${
                        s.isGroup ? 'font-extrabold basis-full sm:basis-auto' : 'font-semibold'
                      } ${
                        activeSub === s.key
                          ? 'bg-teal-100 text-teal-900 ring-1 ring-teal-300'
                          : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Master-Detail: kategori rayı + işlem listesi */}
            <div className={`flex ${paneHeight}`}>
              <nav className="hidden md:flex md:flex-col w-52 lg:w-56 2xl:w-64 shrink-0 border-r border-slate-200 bg-slate-50/80 overflow-y-auto p-2 space-y-1">
                {searchLower && (
                  <div className="px-3 pt-1 pb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                    Arama sonuçları
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => pickCategory('ALL')}
                  className={railBtnCls(isCatActive('ALL'))}
                >
                  <ListChecks className="w-4 h-4 shrink-0" />
                  <span className="min-w-0">Tümü</span>
                  <span className={countBadgeCls(isCatActive('ALL'), false)}>
                    {searchLower ? totalSearchCount : totalBaseCount}
                  </span>
                </button>
                {recentList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => pickCategory('RECENT')}
                    className={
                      isCatActive('RECENT')
                        ? 'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-left leading-snug transition bg-amber-500 text-white shadow-sm'
                        : 'w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-left leading-snug transition text-amber-800 hover:bg-amber-50'
                    }
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span className="min-w-0">Sık Kullanılanlar</span>
                    <span className={countBadgeCls(isCatActive('RECENT'), false)}>{recentList.length}</span>
                  </button>
                )}
                <div className="my-1.5 border-t border-slate-200" />
                {PROCEDURE_CATEGORIES.map((cat) => {
                  const active = isCatActive(cat.id);
                  const count = searchCatCounts ? searchCatCounts[cat.id] || 0 : baseCatCounts[cat.id] || 0;
                  const dim = Boolean(searchCatCounts) && count === 0;
                  return (
                    <div key={cat.id}>
                      <button
                        type="button"
                        onClick={() => pickCategory(cat.id)}
                        className={`${railBtnCls(active)} ${dim ? 'opacity-50' : ''}`}
                      >
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ring-2 ${
                            active ? 'ring-white/60' : 'ring-white'
                          } ${CAT_DOT_COLORS[cat.color] || CAT_DOT_COLORS.slate}`}
                        />
                        <span className="min-w-0">{cat.label}</span>
                        <span className={countBadgeCls(active, dim)}>{count}</span>
                      </button>
                      {active && renderSubNav()}
                    </div>
                  );
                })}
              </nav>

              <div ref={listScrollRef} className="flex-1 min-w-0 overflow-y-auto">
                {renderListBody()}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ════════════════════════════════════════════════════════════════════
  // DEFAULT VARYANT — kompakt çağıranlar (Randevu, Tedavi Planı vb.)
  // ════════════════════════════════════════════════════════════════════
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-sm sm:text-base font-bold text-slate-800 flex items-center gap-2">
          <Layers className="w-4 h-4 sm:w-5 sm:h-5 text-teal-600 shrink-0" />
          {label}
        </label>

        {value ? (
          <div className="flex items-center gap-1.5 max-w-full">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-sm font-bold text-teal-900 max-w-[340px] sm:max-w-[540px]">
              <Check className="w-4 h-4 text-teal-600 shrink-0" />
              <span className="truncate">{value}</span>
              {selectedMeta && (
                <span className="hidden sm:inline text-xs font-semibold text-teal-700 bg-white/80 px-1.5 py-0.5 rounded">
                  {selectedMeta.kategori}
                </span>
              )}
              <button
                type="button"
                onClick={clearSelection}
                title="Seçimi Temizle"
                className="ml-0.5 text-teal-600 hover:text-rose-600 transition shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </span>
            {collapsible && (
              <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 transition"
              >
                {expanded ? 'Listeyi Gizle' : 'Listeyi Aç'}
              </button>
            )}
          </div>
        ) : (
          <span className="text-xs sm:text-sm font-medium text-slate-500">Aşağıdaki listeden seçin</span>
        )}
      </div>

      {tomografiNote}

      {expanded && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          {/* Arama Kutusu */}
          <div className="p-3 sm:p-3.5 border-b border-slate-100 bg-slate-50/80 space-y-2.5">
            <div className="relative">
              <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-3" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tüm kategorilerde ara... (örn: dolgu, zirkon, gömülü, implant, kanal, beyazlatma)"
                className="w-full rounded-xl border border-slate-300 bg-white pl-11 pr-10 py-2.5 text-sm sm:text-base text-slate-900 focus:border-teal-500 outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-3 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Kategori Sekmeleri */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveCat('ALL')}
                className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                  activeCat === 'ALL'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                Tümü
              </button>
              {recentList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveCat('RECENT')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                    activeCat === 'RECENT'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-amber-800 hover:bg-amber-50'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Sık Kullanılanlar
                </button>
              )}
              {PROCEDURE_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCat(cat.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                    activeCat === cat.id
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Kaydırılabilir Detaylı İşlem Listesi */}
          <div
            className={`${
              listHeightClass || (compact ? 'max-h-72 sm:max-h-80' : 'max-h-[420px] sm:max-h-[480px]')
            } overflow-y-auto divide-y divide-slate-100`}
          >
            {renderListBody()}
          </div>
        </div>
      )}
    </div>
  );
}
