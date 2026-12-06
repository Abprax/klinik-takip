import { useMemo, useState } from 'react';
import { Check, Layers, Plus, Search, Sparkles, X } from 'lucide-react';
import {
  buildUnifiedProcedureCatalog,
  detectProcedureMeta,
  ENDO_STEPS,
  PROCEDURE_CATEGORIES,
  PROTEZ_3LEVEL,
  TOMOGRAFI_REFERRAL_NOTE,
} from '../lib/procedureCatalog';
import { formatTL, getProcedureDefaultFee, getProcedureUnitPrim } from '../lib/utils';

const RECENT_PROCS_KEY = 'klinik_takip_recent_procs_v1';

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

export default function UnifiedProcedurePicker({
  value = '',
  onChange,
  tarife = [],
  label = 'İşlem Seçimi *',
  compact = false,
  collapsible = false,
  showPrices = true,
  allowCustom = true,
}) {
  const [expanded, setExpanded] = useState(!collapsible || !value);
  const [activeCat, setActiveCat] = useState('ALL'); // 'ALL' | 'RECENT' | categoryId
  const [search, setSearch] = useState('');
  const [recentList, setRecentList] = useState(() => readRecentProcedures());

  const searchLower = search.trim().toLocaleLowerCase('tr-TR');
  const catalogByCategory = useMemo(() => buildUnifiedProcedureCatalog(tarife), [tarife]);

  const kanalUnitPrim = useMemo(() => {
    const p = getProcedureUnitPrim('Kanal', tarife);
    return p !== null ? p : 400;
  }, [tarife]);

  const kanalUnitFee = useMemo(() => getProcedureDefaultFee('Kanal', tarife), [tarife]);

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

  // Endodonti birleşik liste (seans aşamaları + tarife kalemleri)
  const endoItems = useMemo(() => {
    const base = catalogByCategory.get('Endodonti') || [];
    const byLower = new Map();

    ENDO_STEPS.forEach((st) => {
      const prim = st.paid ? (getProcedureUnitPrim(st.name, tarife) ?? kanalUnitPrim) : 0;
      const fee = st.paid ? (getProcedureDefaultFee(st.name, tarife) || kanalUnitFee) : 0;
      byLower.set(st.name.toLocaleLowerCase('tr-TR'), {
        val: st.name,
        label: st.label || st.name,
        altKategori: st.paid ? 'Tedavi & Tamamlama' : 'Seans Aşaması (Primsiz)',
        birimPrim: prim,
        hastaUcreti: fee,
      });
    });

    base.forEach((item) => {
      const k = item.val.toLocaleLowerCase('tr-TR');
      if (!byLower.has(k)) {
        byLower.set(k, item);
      } else {
        const prev = byLower.get(k);
        byLower.set(k, {
          ...prev,
          birimPrim: item.birimPrim || prev.birimPrim,
          hastaUcreti: item.hastaUcreti || prev.hastaUcreti,
        });
      }
    });

    return Array.from(byLower.values());
  }, [catalogByCategory, tarife, kanalUnitPrim, kanalUnitFee]);

  // Protez 3 seviyeli + tarife direkt kalemleri
  const protezDirectItems = useMemo(() => catalogByCategory.get('Protez') || [], [catalogByCategory]);

  // Arama veya kategori filtresine göre filtrelenmiş bölümler
  const visibleSections = useMemo(() => {
    const catsToShow =
      activeCat === 'ALL' || searchLower
        ? PROCEDURE_CATEGORIES
        : PROCEDURE_CATEGORIES.filter((c) => c.id === activeCat);

    const sections = [];

    catsToShow.forEach((catMeta) => {
      const catMatch = Boolean(searchLower) && catMeta.label.toLocaleLowerCase('tr-TR').includes(searchLower);

      if (catMeta.id === 'Endodonti') {
        const filtered = endoItems.filter(
          (it) =>
            !searchLower ||
            catMatch ||
            it.label.toLocaleLowerCase('tr-TR').includes(searchLower) ||
            it.val.toLocaleLowerCase('tr-TR').includes(searchLower) ||
            it.altKategori.toLocaleLowerCase('tr-TR').includes(searchLower)
        );
        if (filtered.length > 0) {
          sections.push({ catMeta, type: 'flat', items: filtered });
        }
        return;
      }

      if (catMeta.id === 'Protez') {
        const directFiltered = protezDirectItems.filter(
          (it) =>
            !searchLower ||
            catMatch ||
            it.label.toLocaleLowerCase('tr-TR').includes(searchLower) ||
            it.altKategori.toLocaleLowerCase('tr-TR').includes(searchLower)
        );
        const treeFiltered = PROTEZ_3LEVEL.map((subSec) => {
          const subMatch = Boolean(searchLower) && subSec.title.toLocaleLowerCase('tr-TR').includes(searchLower);
          const materials = subSec.materials
            .map((mat) => {
              const matMatch = Boolean(searchLower) && mat.name.toLocaleLowerCase('tr-TR').includes(searchLower);
              const stages = mat.stages.filter((stage) => {
                const fullVal = `${mat.name} — ${stage}`;
                return (
                  !searchLower ||
                  catMatch ||
                  subMatch ||
                  matMatch ||
                  fullVal.toLocaleLowerCase('tr-TR').includes(searchLower)
                );
              });
              return { ...mat, stages };
            })
            .filter((m) => m.stages.length > 0);
          return { ...subSec, materials };
        }).filter((sg) => sg.materials.length > 0);

        if (directFiltered.length > 0 || treeFiltered.length > 0) {
          sections.push({ catMeta, type: 'protez', directItems: directFiltered, tree: treeFiltered });
        }
        return;
      }

      const items = catalogByCategory.get(catMeta.id) || [];
      const filtered = items.filter(
        (it) =>
          !searchLower ||
          catMatch ||
          it.label.toLocaleLowerCase('tr-TR').includes(searchLower) ||
          it.altKategori.toLocaleLowerCase('tr-TR').includes(searchLower)
      );
      if (filtered.length > 0) {
        sections.push({ catMeta, type: 'flat', items: filtered });
      }
    });

    return sections;
  }, [activeCat, searchLower, catalogByCategory, endoItems, protezDirectItems]);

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
    return (
      <div className="flex items-center gap-1.5 shrink-0">
        {fee > 0 && (
          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold">
            {formatTL(fee)}
          </span>
        )}
        {prim > 0 ? (
          <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 text-[11px] font-bold">
            +{formatTL(prim)}
          </span>
        ) : (
          <span className="text-[10px] text-slate-400">0 ₺ prim</span>
        )}
      </div>
    );
  };

  const selectedMeta = value ? detectProcedureMeta(value, tarife) : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-teal-600" />
          {label}
        </label>

        {value ? (
          <div className="flex items-center gap-1.5 max-w-full">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-xs font-bold text-teal-900 max-w-[300px] sm:max-w-[420px]">
              <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              <span className="truncate">{value}</span>
              {selectedMeta && (
                <span className="hidden sm:inline text-[10px] font-medium text-teal-700 bg-white/80 px-1.5 py-0.5 rounded">
                  {selectedMeta.kategori}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  onChange?.('', null);
                  if (collapsible) setExpanded(true);
                }}
                title="Seçimi Temizle"
                className="ml-0.5 text-teal-600 hover:text-rose-600 transition shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </span>
            {collapsible && (
              <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition"
              >
                {expanded ? 'Listeyi Gizle' : 'Listeyi Aç'}
              </button>
            )}
          </div>
        ) : (
          <span className="text-[11px] text-slate-400">Aşağıdaki listeden seçin</span>
        )}
      </div>

      {selectedMeta?.isTomografiReferral && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-extrabold">ⓘ {TOMOGRAFI_REFERRAL_NOTE}</span>
          <span className="text-amber-800">
            (Klinikte CBCT cihazı bulunmadığı için dış görüntüleme merkezine yönlendirme notu eklendi.)
          </span>
        </div>
      )}

      {expanded && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
          {/* Arama Kutusu */}
          <div className="p-2.5 border-b border-slate-100 bg-slate-50/80 space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tüm kategorilerde ara... (örn: dolgu, zirkon, gömülü, implant, kanal, beyazlatma)"
                className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-8 py-2 text-xs sm:text-sm text-slate-900 focus:border-teal-500 outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Kategori Sekmeleri */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setActiveCat('ALL')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition ${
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
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition ${
                    activeCat === 'RECENT'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-amber-800 hover:bg-amber-50'
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  Sık Kullanılanlar
                </button>
              )}
              {PROCEDURE_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCat(cat.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition ${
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
          <div className={`${compact ? 'max-h-56' : 'max-h-72'} overflow-y-auto divide-y divide-slate-100`}>
            {allowCustom && search.trim() && (
              <button
                type="button"
                onClick={() => handleSelect(search.trim())}
                className="w-full text-left px-3.5 py-2.5 text-xs sm:text-sm bg-amber-50/70 hover:bg-amber-100/80 text-amber-950 font-semibold flex items-center gap-2 transition"
              >
                <Plus className="w-4 h-4 text-amber-700 shrink-0" />
                <span className="truncate">
                  Özel işlem olarak seç: <strong>&quot;{search.trim()}&quot;</strong>
                </span>
              </button>
            )}

            {activeCat === 'RECENT' && !searchLower ? (
              recentItems.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">Henüz sık kullanılan işlem yok.</div>
              ) : (
                <div>
                  <div className="bg-amber-50 text-amber-900 font-bold text-[11px] uppercase tracking-wide px-3.5 py-1.5">
                    Son &amp; Sık Kullanılan İşlemler
                  </div>
                  {recentItems.map((it) => {
                    const selected = value === it.val;
                    return (
                      <button
                        key={it.val}
                        type="button"
                        onClick={() => handleSelect(it.val)}
                        className={`w-full text-left px-3.5 py-2 text-xs sm:text-sm transition flex items-center justify-between gap-2 ${
                          selected ? 'bg-teal-50 text-teal-900 font-bold' : 'text-slate-700 hover:bg-teal-50/60'
                        }`}
                      >
                        <span className="truncate flex items-center gap-1.5">
                          {selected && <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />}
                          <span>{it.label}</span>
                          <span className="text-[10px] text-slate-400">({it.altKategori})</span>
                        </span>
                        {renderPriceTags(it.birimPrim, it.hastaUcreti)}
                      </button>
                    );
                  })}
                </div>
              )
            ) : visibleSections.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                Aramanızla eşleşen işlem bulunamadı. Yukarıdan özel işlem olarak ekleyebilirsiniz.
              </div>
            ) : (
              visibleSections.map((sec) => {
                const badgeCls = CAT_BADGE_COLORS[sec.catMeta.color] || CAT_BADGE_COLORS.slate;
                if (sec.type === 'protez') {
                  return (
                    <div key={sec.catMeta.id}>
                      <div className={`px-3.5 py-1.5 border-y font-extrabold text-[11px] uppercase tracking-wide ${badgeCls}`}>
                        {sec.catMeta.label}
                      </div>

                      {sec.directItems.length > 0 && (
                        <div>
                          <div className="pl-4 pr-3 py-1 bg-slate-100/80 text-[11px] font-bold text-slate-600">
                            Sabit Tarife &amp; Genel Protez İşlemleri
                          </div>
                          {sec.directItems.map((it) => {
                            const selected = value === it.val;
                            return (
                              <button
                                key={it.val}
                                type="button"
                                onClick={() => handleSelect(it.val)}
                                className={`w-full text-left pl-5 pr-3.5 py-2 text-xs sm:text-sm transition flex items-center justify-between gap-2 ${
                                  selected
                                    ? 'bg-teal-50 text-teal-900 font-bold'
                                    : 'text-slate-700 hover:bg-teal-50/60'
                                }`}
                              >
                                <span className="truncate flex items-center gap-1.5">
                                  {selected && <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />}
                                  {it.label}
                                </span>
                                {renderPriceTags(it.birimPrim, it.hastaUcreti)}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {sec.tree.map((subSec) => (
                        <div key={subSec.title}>
                          <div className="pl-4 pr-3 py-1.5 bg-slate-200/70 text-slate-900 font-extrabold text-xs border-y border-slate-300/60">
                            {subSec.title}
                          </div>
                          {subSec.materials.map((mat) => (
                            <div key={mat.name}>
                              <div className="pl-6 pr-3 py-1 text-teal-900 bg-slate-50 font-bold text-xs border-b border-slate-100">
                                {mat.displayLabel || mat.name}
                              </div>
                              {mat.stages.map((stage) => {
                                const fullVal = `${mat.name} — ${stage}`;
                                const selected = value === fullVal;
                                const unitPrim = getProcedureUnitPrim(fullVal, tarife) ?? 0;
                                const unitFee = getProcedureDefaultFee(fullVal, tarife);
                                return (
                                  <button
                                    key={fullVal}
                                    type="button"
                                    onClick={() => handleSelect(fullVal)}
                                    className={`w-full text-left pl-9 pr-3.5 py-2 text-xs sm:text-sm transition flex items-center justify-between gap-2 ${
                                      selected
                                        ? 'bg-teal-50 text-teal-900 font-bold'
                                        : 'text-slate-700 hover:bg-teal-50/60'
                                    }`}
                                  >
                                    <span className="truncate flex items-center gap-1.5">
                                      {selected && <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />}
                                      {stage}
                                    </span>
                                    {renderPriceTags(unitPrim, unitFee)}
                                  </button>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      ))}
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
                    <div className={`px-3.5 py-1.5 border-y font-extrabold text-[11px] uppercase tracking-wide ${badgeCls}`}>
                      {sec.catMeta.label}
                    </div>
                    {subEntries.map(([subName, subItems]) => (
                      <div key={subName}>
                        {subEntries.length > 1 && (
                          <div className="pl-4 pr-3 py-1 bg-slate-50 text-[11px] font-bold text-slate-500 border-b border-slate-100">
                            {subName}
                          </div>
                        )}
                        {subItems.map((it) => {
                          const selected = value === it.val;
                          return (
                            <button
                              key={it.val}
                              type="button"
                              onClick={() => handleSelect(it.val)}
                              className={`w-full text-left ${subEntries.length > 1 ? 'pl-6' : 'pl-4'} pr-3.5 py-2 text-xs sm:text-sm transition flex items-center justify-between gap-2 ${
                                selected
                                  ? 'bg-teal-50 text-teal-900 font-bold'
                                  : 'text-slate-700 hover:bg-teal-50/60'
                              }`}
                            >
                              <span className="truncate flex items-center gap-1.5">
                                {selected && <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />}
                                {it.label}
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
          </div>
        </div>
      )}
    </div>
  );
}
