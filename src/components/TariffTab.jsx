import { useEffect, useMemo, useState } from 'react';
import { Info, Plus, RefreshCw, RotateCcw, Search, Trash2, X } from 'lucide-react';
import {
  buildCurrentTariffList,
  CEKIM_ANTERIOR_TARIFF,
  getImplantBrandTariffRows,
  getOrtoPrimOrani,
  hesaplaOrtoPrim,
  IMPLANT_BRAND_CATEGORY,
  IMPLANT_BRAND_SUBCATEGORY,
  isHiddenMetaTariffRow,
  PROCEDURE_CATEGORIES,
  TARIFF_CATEGORIES,
} from '../lib/procedureCatalog';
import {
  addTariffItem,
  deleteTariffItem,
  resetAllTariffPrices,
  syncTarifeWithProcedureList,
  updateOrtoPrimOrani,
  updateTariffItem,
} from '../lib/api';

const fmtTL = (n) => `${Number(n || 0).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ₺`;

// Tarife sayfası işlem listesi sırasıyla gösterilir
const LIST_ORDER = new Map(
  buildCurrentTariffList().map((r, i) => [r.islem_adi.trim().toLocaleLowerCase('tr-TR'), i])
);
const orderOf = (name) => {
  const i = LIST_ORDER.get(String(name || '').trim().toLocaleLowerCase('tr-TR'));
  return i === undefined ? 100000 : i;
};

const IMPLANT_CARD_CATEGORY = 'Cerrahi & İmplantoloji';

function ImplantBrandPriceCard({ tarife, onTariffUpdated, showLoading, hideLoading, showToast }) {
  const rows = useMemo(() => getImplantBrandTariffRows(tarife), [tarife]);
  const [drafts, setDrafts] = useState({});
  const [newBrand, setNewBrand] = useState('');
  const [newBrandFee, setNewBrandFee] = useState('');

  useEffect(() => {
    const map = {};
    rows.forEach((r) => {
      map[r.marka] = String(r.hastaUcreti ?? 0);
    });
    setDrafts(map);
  }, [rows]);

  const run = async (label, fn) => {
    showLoading(label);
    try {
      const res = await fn();
      if (res?.tarife) onTariffUpdated(res.tarife);
      if (res?.message) showToast(res.message, 'success');
    } catch (err) {
      showToast(err.message || 'İşlem başarısız.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleSave = (row) => {
    const fee = Number(drafts[row.marka]);
    if (Number.isNaN(fee) || fee < 0) {
      showToast('Geçerli bir hasta ücreti giriniz.', 'error');
      return;
    }
    run('İmplant marka fiyatı kaydediliyor...', async () => {
      const res = row.id
        ? await updateTariffItem({ id: row.id, islemAdi: row.marka, birimPrim: 0, hastaUcreti: fee })
        : await addTariffItem({
            islemAdi: row.marka,
            kategori: IMPLANT_BRAND_CATEGORY,
            altKategori: IMPLANT_BRAND_SUBCATEGORY,
            birimPrim: 0,
            hastaUcreti: fee,
          });
      return { ...res, message: `${row.marka} implant fiyatı ${fmtTL(fee)} olarak kaydedildi.` };
    });
  };

  const handleDelete = (row) => {
    if (!row.id) return;
    if (!window.confirm(`"${row.marka}" implant markasını fiyat listesinden silmek istiyor musunuz?`)) return;
    run('İmplant markası siliniyor...', () => deleteTariffItem(row.id, row.marka));
  };

  const handleAdd = (e) => {
    e.preventDefault();
    const marka = newBrand.trim();
    const fee = Number(newBrandFee || 0);
    if (!marka) {
      showToast('Lütfen marka adı giriniz.', 'error');
      return;
    }
    if (rows.some((r) => r.marka.toLocaleLowerCase('tr-TR') === marka.toLocaleLowerCase('tr-TR'))) {
      showToast(`"${marka}" markası listede zaten var.`, 'error');
      return;
    }
    if (Number.isNaN(fee) || fee < 0) {
      showToast('Geçerli bir hasta ücreti giriniz.', 'error');
      return;
    }
    run('İmplant markası ekleniyor...', async () => {
      const res = await addTariffItem({
        islemAdi: marka,
        kategori: IMPLANT_BRAND_CATEGORY,
        altKategori: IMPLANT_BRAND_SUBCATEGORY,
        birimPrim: 0,
        hastaUcreti: fee,
      });
      setNewBrand('');
      setNewBrandFee('');
      return { ...res, message: `${marka} implant markası ${fmtTL(fee)} fiyatıyla eklendi.` };
    });
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
      <div className="bg-gradient-to-r from-slate-800 to-slate-700 px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-extrabold text-white tracking-wide">🔩 İmplant Marka Fiyatları</h3>
          <p className="text-xs text-slate-300">
            İmplant Yerleştirme seçildiğinde markaya göre tavsiye edilen fiyat otomatik gelir (implant başına).
          </p>
        </div>
        <span className="text-xs font-bold text-slate-200">{rows.length} marka</span>
      </div>

      <div className="divide-y divide-slate-100">
        {rows.map((row) => (
          <div
            key={row.marka}
            className="px-4 sm:px-5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70"
          >
            <div className="min-w-0 flex flex-wrap items-center gap-2">
              <span className="text-sm sm:text-[0.9375rem] font-bold text-slate-900">{row.marka}</span>
              {row.isDefault && (
                <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold">
                  Varsayılan
                </span>
              )}
              {row.aciklama && !row.isDefault && (
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-xs text-slate-600 font-medium">
                  {row.aciklama}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs sm:text-sm text-slate-600 flex items-center gap-1.5">
                <span className="font-medium">Tavsiye Edilen Fiyat (₺):</span>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={drafts[row.marka] ?? ''}
                  onChange={(e) => setDrafts((p) => ({ ...p, [row.marka]: e.target.value }))}
                  className="w-32 lg:w-40 rounded-lg border border-slate-300 bg-slate-50/60 focus:bg-white focus:border-teal-500 px-2.5 py-1 text-xs sm:text-sm font-bold tabular-nums text-sky-800 outline-none"
                />
              </label>
              <button
                type="button"
                onClick={() => handleSave(row)}
                className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold transition"
              >
                Kaydet
              </button>
              <button
                type="button"
                onClick={() => handleDelete(row)}
                disabled={row.isBuiltIn || !row.id}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-slate-400 disabled:cursor-not-allowed"
                title={row.isBuiltIn ? 'Varsayılan marka silinemez; fiyatını değiştirebilirsiniz' : 'Sil'}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <form
        onSubmit={handleAdd}
        className="border-t border-slate-200 bg-slate-50/70 px-4 sm:px-5 py-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
      >
        <div className="sm:col-span-12">
          <span className="text-xs font-bold uppercase tracking-wide text-slate-500">Yeni İmplant Markası Ekle</span>
        </div>
        <div className="sm:col-span-6">
          <label className="block text-sm font-semibold text-slate-600 mb-1">Marka Adı *</label>
          <input
            type="text"
            value={newBrand}
            onChange={(e) => setNewBrand(e.target.value)}
            placeholder="Örn: Straumann"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
          />
        </div>
        <div className="sm:col-span-4">
          <label className="block text-sm font-semibold text-slate-600 mb-1">Tavsiye Edilen Fiyat (₺)</label>
          <input
            type="number"
            min={0}
            step="any"
            value={newBrandFee}
            onChange={(e) => setNewBrandFee(e.target.value)}
            placeholder="0"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums outline-none focus:border-teal-500"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold inline-flex items-center justify-center gap-1 transition"
          >
            <Plus className="w-4 h-4" />
            Ekle
          </button>
        </div>
      </form>
    </div>
  );
}

const ORTO_CATEGORY = 'Ortodonti';

const TABS = [
  { id: 'all', label: 'Tüm İşlemler', sub: null },
  { id: 'cerrahi', label: 'Cerrahi', sub: 'Kenan Hoca' },
  { id: 'ortodonti', label: 'Ortodonti', sub: 'Arda Hoca' },
];

function OrtoPrimOraniCard({ oran, onTariffUpdated, showLoading, hideLoading, showToast }) {
  const [input, setInput] = useState(String(oran));

  useEffect(() => {
    setInput(String(oran));
  }, [oran]);

  const handleSave = async () => {
    const v = Number(input);
    if (input.trim() === '' || !Number.isFinite(v) || v < 0 || v > 100) {
      showToast('Oran 0 ile 100 arasında geçerli bir sayı olmalıdır.', 'error');
      return;
    }
    showLoading('Ortodonti prim oranı kaydediliyor...');
    try {
      const res = await updateOrtoPrimOrani(v);
      onTariffUpdated(res.tarife);
      showToast(res.message || 'Ortodonti primleri güncellendi.', 'success');
    } catch (err) {
      showToast(err.message || 'Oran kaydedilemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  return (
    <div className="bg-white border border-violet-200 rounded-2xl shadow-sm overflow-hidden">
      <div className="bg-gradient-to-r from-violet-700 to-indigo-600 px-4 sm:px-5 py-2.5">
        <h3 className="text-sm sm:text-base font-extrabold text-white tracking-wide">Ortodonti Prim Oranı (%)</h3>
        <p className="text-xs text-violet-100">
          Yeni Orto kartları da bu oranla açılır. Oranı kaydedince tüm Ortodonti tarife primleri hasta ücretine göre yeniden hesaplanır.
        </p>
      </div>
      <div className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
        <label className="text-sm text-slate-700 flex items-center gap-2">
          <span className="font-semibold">Prim oranı (%):</span>
          <input
            type="number"
            min={0}
            max={100}
            step="any"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="55"
            className="w-28 rounded-lg border border-slate-300 bg-slate-50/60 focus:bg-white focus:border-violet-500 px-2.5 py-1.5 text-sm font-bold tabular-nums text-violet-800 outline-none"
          />
        </label>
        <button
          type="button"
          onClick={handleSave}
          className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition"
        >
          Oranı Kaydet ve Ortodonti Primlerini Güncelle
        </button>
        <span className="text-xs text-slate-500">Geçerli oran: %{oran}</span>
      </div>
    </div>
  );
}

export default function TariffTab({
  tarife = [],
  onTariffUpdated,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [activeTab, setActiveTab] = useState('all');
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState(TARIFF_CATEGORIES[0]);
  const [newPrim, setNewPrim] = useState('');
  const [newFee, setNewFee] = useState('');
  const [newSessionOnly, setNewSessionOnly] = useState(false);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [drafts, setDrafts] = useState({});
  const [syncPlan, setSyncPlan] = useState(null);

  useEffect(() => {
    const map = {};
    (tarife || []).forEach((t) => {
      map[t.id] = {
        birimPrim: String(t.birimPrim ?? 0),
        hastaUcreti: String(t.hastaUcreti ?? 0),
      };
    });
    setDrafts(map);
  }, [tarife]);

  const ortoOran = useMemo(() => getOrtoPrimOrani(tarife), [tarife]);

  // Gizli sistem satırları (implant marka fiyatları, ortodonti prim oranı) işlem listesinde gösterilmez
  const visibleTarife = useMemo(() => (tarife || []).filter((t) => !isHiddenMetaTariffRow(t)), [tarife]);
  const tabCounts = useMemo(
    () => ({
      all: visibleTarife.length,
      cerrahi: visibleTarife.filter((t) => t.kategori === IMPLANT_CARD_CATEGORY).length,
      ortodonti: visibleTarife.filter((t) => t.kategori === ORTO_CATEGORY).length,
    }),
    [visibleTarife]
  );

  // Sekme değişince yeni işlem formunun varsayılan kategorisi sekmeye uyar
  const switchTab = (id) => {
    setActiveTab(id);
    if (id === 'cerrahi') setNewCat(IMPLANT_CARD_CATEGORY);
    else if (id === 'ortodonti') setNewCat(ORTO_CATEGORY);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return visibleTarife.filter((t) => {
      if (activeTab === 'cerrahi' && t.kategori !== IMPLANT_CARD_CATEGORY) return false;
      if (activeTab === 'ortodonti' && t.kategori !== ORTO_CATEGORY) return false;
      if (activeTab === 'all' && catFilter !== 'ALL' && t.kategori !== catFilter) return false;
      if (q && !t.islemAdi.toLocaleLowerCase('tr-TR').includes(q)) return false;
      return true;
    });
  }, [visibleTarife, search, catFilter, activeTab]);

  // Hasta ücreti değişince Ortodonti satırının primi anında ücret × oran / 100 olur (elle de değiştirilebilir)
  const setRowFee = (item, d, value) => {
    setDrafts((p) => ({
      ...p,
      [item.id]: {
        ...d,
        hastaUcreti: value,
        ...(item.kategori === ORTO_CATEGORY ? { birimPrim: String(hesaplaOrtoPrim(value, ortoOran)) } : {}),
      },
    }));
  };

  const handleNewFeeChange = (value) => {
    setNewFee(value);
    if (newCat === ORTO_CATEGORY) setNewPrim(String(hesaplaOrtoPrim(value, ortoOran)));
  };

  const handleNewCatChange = (value) => {
    setNewCat(value);
    if (value === ORTO_CATEGORY && newFee !== '') setNewPrim(String(hesaplaOrtoPrim(newFee, ortoOran)));
  };

  const grouped = useMemo(() => {
    const map = new Map();
    PROCEDURE_CATEGORIES.forEach((c) => map.set(c.id, []));
    filtered.forEach((t) => {
      if (!map.has(t.kategori)) map.set(t.kategori, []);
      map.get(t.kategori).push(t);
    });
    map.forEach((items) => items.sort((a, b) => orderOf(a.islemAdi) - orderOf(b.islemAdi)));
    return Array.from(map.entries()).filter(([, items]) => items.length > 0);
  }, [filtered]);

  const handleSaveRow = async (item) => {
    const d = drafts[item.id] || {};
    const prim = Number(d.birimPrim);
    const fee = Number(d.hastaUcreti);
    if (Number.isNaN(prim) || prim < 0 || Number.isNaN(fee) || fee < 0) {
      showToast('Geçerli prim ve hasta ücreti giriniz.', 'error');
      return;
    }

    showLoading('Tarife güncelleniyor...');
    try {
      const res = await updateTariffItem({
        id: item.id,
        islemAdi: item.islemAdi,
        birimPrim: prim,
        hastaUcreti: fee,
      });
      onTariffUpdated(res.tarife);
      showToast(res.message || 'Güncellendi.', 'success');
    } catch (err) {
      showToast(err.message || 'Tarife güncellenemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleAddTariff = async (e) => {
    e.preventDefault();
    if (!newName.trim()) {
      showToast('Lütfen işlem adı giriniz.', 'error');
      return;
    }
    showLoading('Yeni işlem ekleniyor...');
    try {
      const res = await addTariffItem({
        islemAdi: newName.trim(),
        kategori: newCat,
        birimPrim: Number(newPrim || 0),
        hastaUcreti: Number(newFee || 0),
        seansBazli: newSessionOnly,
      });
      setNewName('');
      setNewPrim('');
      setNewFee('');
      setNewSessionOnly(false);
      onTariffUpdated(res.tarife);
      showToast(res.message || 'İşlem eklendi.', 'success');
    } catch (err) {
      showToast(err.message || 'İşlem eklenemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleSyncPreview = async () => {
    showLoading('Tarife işlem listesiyle karşılaştırılıyor...');
    try {
      const plan = await syncTarifeWithProcedureList({ apply: false });
      if (plan.toAdd.length + plan.toUpdate.length + plan.toRemove.length === 0) {
        showToast(`Tarife işlem listesiyle zaten birebir aynı (${plan.listCount} işlem).`, 'success');
        return;
      }
      setSyncPlan(plan);
    } catch (err) {
      showToast(err.message || 'Karşılaştırma yapılamadı.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleSyncApply = async () => {
    setSyncPlan(null);
    showLoading('Tarife işlem listesiyle eşitleniyor...');
    try {
      const res = await syncTarifeWithProcedureList({ apply: true });
      onTariffUpdated(res.tarife);
      showToast(
        `Tarife eşitlendi: ${res.toAdd.length} eklendi, ${res.toRemove.length} çıkarıldı, ${res.toUpdate.length} kategori düzeltildi.`,
        'success'
      );
    } catch (err) {
      showToast(err.message || 'Eşitleme başarısız.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleResetAllPrices = async () => {
    if (
      !window.confirm(
        'Tarifedeki tüm işlemlerin birim prim ve hasta ücreti tutarları 0 ₺ olarak sıfırlanacak. Devam etmek istiyor musunuz?'
      )
    ) {
      return;
    }
    showLoading('Tüm ücret ve primler sıfırlanıyor...');
    try {
      const res = await resetAllTariffPrices();
      onTariffUpdated(res.tarife);
      showToast(res.message || 'Tüm ücret ve primler sıfırlandı.', 'success');
    } catch (err) {
      showToast(err.message || 'Sıfırlama başarısız.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleDeleteRow = async (item) => {
    if (!window.confirm(`"${item.islemAdi}" işlemini tarifeden silmek istiyor musunuz?`)) return;
    showLoading('Tarifeden siliniyor...');
    try {
      const res = await deleteTariffItem(item.id, item.islemAdi);
      onTariffUpdated(res.tarife);
      showToast(res.message || 'Silindi.', 'success');
    } catch (err) {
      showToast(err.message || 'Silinemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  return (
    <section className="space-y-3">
      {/* Başlık, Arama/Filtre ve Katalog İşlemleri */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center gap-3">
          <div className="min-w-0 xl:shrink-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">Tarife &amp; Prim Ayarları</h2>
            <p className="text-sm text-slate-500">
              İşlem kataloğu, sabit birim prim ve tavsiye edilen fiyat yönetimi.
            </p>
          </div>

          <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tarifede işlem ara..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-teal-500 outline-none"
              />
            </div>
            {activeTab === 'all' ? (
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:bg-white focus:border-teal-500 outline-none"
              >
                <option value="ALL">Tüm Kategoriler ({visibleTarife.length})</option>
                {TARIFF_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            ) : (
              <div className="w-full rounded-xl border border-slate-200 bg-slate-100/70 px-3 py-2 text-sm text-slate-600 font-medium truncate">
                {activeTab === 'cerrahi' ? IMPLANT_CARD_CATEGORY : ORTO_CATEGORY} ({tabCounts[activeTab]})
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
            <button
              type="button"
              onClick={handleSyncPreview}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 hover:bg-teal-100 text-sm font-semibold transition"
            >
              <RefreshCw className="w-4 h-4" />
              İşlem Listesiyle Eşitle
            </button>
            <button
              type="button"
              onClick={handleResetAllPrices}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 text-sm font-semibold transition"
            >
              <RotateCcw className="w-4 h-4" />
              Tüm Ücret &amp; Primleri Sıfırla
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-teal-50/70 border border-teal-200/80 px-3.5 py-2 flex items-center gap-2.5">
          <Info className="w-4 h-4 text-teal-600 shrink-0" />
          <p className="text-xs sm:text-sm text-teal-900">
            Buradan eklenen veya güncellenen tüm işlemler <strong>tüm işlem listelerinde</strong>{' '}
            (Hızlı İşlem, Düzenleme, Randevu, Tedavi Planı) anında görünür. Prim tutarları tüm
            hekimler için sabittir.
          </p>
        </div>
      </div>

      {/* Sekmeler: üçü de aynı tarife / taslak / kaydet state'ini kullanır → anlık senkron */}
      <div
        role="tablist"
        className="bg-white border border-slate-200 rounded-2xl p-1.5 shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-1.5"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          const activeCls =
            tab.id === 'ortodonti'
              ? 'bg-violet-600 text-white shadow'
              : tab.id === 'cerrahi'
                ? 'bg-indigo-600 text-white shadow'
                : 'bg-teal-600 text-white shadow';
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(tab.id)}
              className={`px-4 py-2.5 rounded-xl text-sm sm:text-base font-bold transition flex items-center justify-center gap-2 ${
                active ? activeCls : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>{tab.label}</span>
              {tab.sub && (
                <span className={`text-xs font-semibold ${active ? 'text-white/80' : 'text-slate-500'}`}>
                  ({tab.sub})
                </span>
              )}
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                  active ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {tabCounts[tab.id]}
              </span>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm text-amber-900">
          Tavsiye edilen fiyatlar tahmini referanstır; ödeme kartına anlaşılan tutar yazılmadıkça hastaya borç
          oluşturmaz.
        </p>
      </div>

      {activeTab === 'cerrahi' && (
        <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3.5 py-2.5 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-indigo-900">
            <strong>Cerrahi &amp; İmplantoloji Tarifesi — Kenan Hoca:</strong> Buraya girilen primler cerrahi hekimi
            Kenan Hoca ile ilgilidir. Tüm İşlemler sekmesiyle anlık senkrondur.
          </p>
        </div>
      )}

      {activeTab === 'ortodonti' && (
        <>
          <div className="rounded-xl bg-violet-50 border border-violet-200 px-3.5 py-2.5 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-violet-900">
              <strong>Ortodonti Tarifesi — Arda Hoca:</strong> Arda Hoca&apos;nın primi yaptığı işlemin hasta ücretinin
              yüzdesi olarak hesaplanır (varsayılan %55). Tüm İşlemler sekmesiyle anlık senkrondur.
            </p>
          </div>
          <OrtoPrimOraniCard
            oran={ortoOran}
            onTariffUpdated={onTariffUpdated}
            showLoading={showLoading}
            hideLoading={hideLoading}
            showToast={showToast}
          />
        </>
      )}

      {/* Yeni İşlem Ekleme */}
      <form
        onSubmit={handleAddTariff}
        className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm space-y-2.5"
      >
        <h3 className="text-base font-bold text-slate-900">Tarifeye Yeni İşlem Ekle</h3>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-4">
            <label className="block text-sm font-semibold text-slate-600 mb-1">İşlem Adı *</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Örn: Zirkonyum İnley"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-sm font-semibold text-slate-600 mb-1">Kategori *</label>
            <select
              value={newCat}
              onChange={(e) => handleNewCatChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:bg-white focus:border-teal-500 outline-none"
            >
              {TARIFF_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm font-semibold text-slate-600 mb-1">Birim Prim (₺)</label>
            <input
              type="number"
              min={0}
              step="any"
              value={newPrim}
              onChange={(e) => setNewPrim(e.target.value)}
              placeholder="0"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:bg-white focus:border-teal-500 outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm font-semibold text-slate-600 mb-1">Tavsiye Edilen Fiyat (₺)</label>
            <input
              type="number"
              min={0}
              step="any"
              value={newFee}
              onChange={(e) => handleNewFeeChange(e.target.value)}
              placeholder="0"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm tabular-nums focus:bg-white focus:border-teal-500 outline-none"
            />
          </div>
          <div className="sm:col-span-1">
            <button
              type="submit"
              className="w-full py-2 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1 transition"
              title="Ekle"
            >
              <Plus className="w-4 h-4" />
              <span className="sm:hidden xl:inline">Ekle</span>
            </button>
          </div>
        </div>
        <label className="inline-flex items-center gap-2 cursor-pointer text-xs sm:text-sm text-slate-700">
          <input
            type="checkbox"
            checked={newSessionOnly}
            onChange={(e) => setNewSessionOnly(e.target.checked)}
            className="w-4 h-4 rounded text-teal-600"
          />
          Seans bazlı işlem (çoklu diş seçilse bile adet varsayılan olarak 1 kalır)
        </label>
      </form>

      {((activeTab === 'all' && (catFilter === 'ALL' || catFilter === IMPLANT_CARD_CATEGORY)) ||
        activeTab === 'cerrahi') && (
        <ImplantBrandPriceCard
          tarife={tarife}
          onTariffUpdated={onTariffUpdated}
          showLoading={showLoading}
          hideLoading={hideLoading}
          showToast={showToast}
        />
      )}

      {/* Kategori Gruplu Tarife Listesi */}
      <div className="space-y-3">
        {grouped.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-400 shadow-sm">
            Arama kriterine uygun tarife kalemi bulunamadı.
          </div>
        ) : (
          grouped.map(([cat, items]) => (
            <div
              key={cat}
              className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden"
            >
              <div className="bg-slate-100/90 px-4 sm:px-5 py-2 text-xs sm:text-sm font-extrabold text-slate-800 uppercase tracking-wide flex items-center justify-between">
                <span>{cat}</span>
                <span className="text-xs font-bold text-slate-600">{items.length} kalem</span>
              </div>

              <div className="hidden lg:grid lg:grid-cols-[minmax(0,2.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-4 px-5 py-1.5 bg-slate-50 border-b border-slate-100 text-xs font-bold uppercase tracking-wide text-slate-500">
                <span>İşlem Adı</span>
                <span>Birim Prim (₺)</span>
                <span>Tavsiye Edilen Fiyat (₺)</span>
                <span className="text-right">İşlem</span>
              </div>

              <div className="divide-y divide-slate-100">
                {items.map((item) => {
                  const d = drafts[item.id] || { birimPrim: '0', hastaUcreti: '0' };
                  const isAnteriorRow = item.islemAdi === CEKIM_ANTERIOR_TARIFF;
                  const isCekimRow = item.islemAdi === 'Çekim';
                  return (
                    <div
                      key={item.id}
                      className="px-4 sm:px-5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 lg:grid lg:grid-cols-[minmax(0,2.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center lg:gap-4 bg-white hover:bg-slate-50/70 transition"
                    >
                      <div className="min-w-0 flex flex-wrap items-center gap-2">
                        {isAnteriorRow ? (
                          <span className="pl-4 text-sm font-semibold text-slate-700">
                            ↳ Ön Diş (Anterior) Çekim Primi
                            <span className="block text-xs font-normal text-slate-500">
                              11-13, 21-23, 31-33, 41-43 ve süt ön dişler · ayrı işlem değildir, sadece prim
                            </span>
                          </span>
                        ) : (
                          <span className="text-sm sm:text-[0.9375rem] font-bold text-slate-900">
                            {item.islemAdi}
                            {isCekimRow && (
                              <span className="ml-1.5 text-xs font-semibold text-slate-500">(prim: arka diş)</span>
                            )}
                          </span>
                        )}
                        {item.altKategori && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-xs text-slate-600 font-medium">
                            {item.altKategori}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 lg:contents">
                        <label className="text-xs sm:text-sm text-slate-600 flex items-center gap-1.5">
                          <span className="lg:hidden font-medium">Prim:</span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={d.birimPrim}
                            onChange={(e) =>
                              setDrafts((p) => ({
                                ...p,
                                [item.id]: { ...d, birimPrim: e.target.value },
                              }))
                            }
                            className="w-24 lg:w-36 rounded-lg border border-slate-300 bg-slate-50/60 focus:bg-white focus:border-teal-500 px-2.5 py-1 text-xs sm:text-sm font-bold tabular-nums text-emerald-700 outline-none"
                          />
                        </label>

                        <label
                          className={`text-xs sm:text-sm text-slate-600 flex items-center gap-1.5 ${
                            isAnteriorRow ? 'invisible' : ''
                          }`}
                        >
                          <span className="lg:hidden font-medium">Tavsiye Edilen:</span>
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={d.hastaUcreti}
                            onChange={(e) => setRowFee(item, d, e.target.value)}
                            className="w-28 lg:w-40 rounded-lg border border-slate-300 bg-slate-50/60 focus:bg-white focus:border-teal-500 px-2.5 py-1 text-xs sm:text-sm font-bold tabular-nums text-sky-800 outline-none"
                          />
                        </label>

                        <div className="flex items-center justify-end gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSaveRow(item)}
                            className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold transition"
                          >
                            Kaydet
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRow(item)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                            title="Sil"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
      {syncPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-[96vw] max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-200">
              <div className="min-w-0">
                <h3 className="text-lg font-extrabold text-slate-900">Tarifeyi İşlem Listesiyle Eşitle</h3>
                <p className="text-sm text-slate-500">
                  Güncel işlem listesi: {syncPlan.listCount} işlem. Onaylamadan önce değişiklikleri kontrol edin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSyncPlan(null)}
                className="shrink-0 p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-rose-600 hover:bg-rose-50"
                title="Kapat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-3 space-y-4 text-sm">
              {syncPlan.toAdd.length > 0 && (
                <div>
                  <h4 className="font-bold text-emerald-800 mb-1.5">Eklenecek ({syncPlan.toAdd.length})</h4>
                  <ul className="rounded-xl border border-emerald-200 bg-emerald-50/50 divide-y divide-emerald-100">
                    {syncPlan.toAdd.map((r) => (
                      <li key={r.islem_adi} className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                        <span className="font-semibold text-slate-900">
                          {r.islem_adi} <span className="font-normal text-slate-500">· {r.kategori}</span>
                        </span>
                        <span className="text-xs text-slate-600">
                          {r.copiedFrom
                            ? `"${r.copiedFrom}" satırından: prim ${fmtTL(r.birim_prim)}, ücret ${fmtTL(r.hasta_ucreti)}`
                            : 'prim 0 ₺, ücret 0 ₺'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {syncPlan.toRemove.length > 0 && (
                <div>
                  <h4 className="font-bold text-rose-800 mb-1.5">Çıkarılacak ({syncPlan.toRemove.length})</h4>
                  <ul className="rounded-xl border border-rose-200 bg-rose-50/50 divide-y divide-rose-100">
                    {syncPlan.toRemove.map((r) => (
                      <li key={r.id} className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                        <span className="font-semibold text-slate-900">
                          {r.islemAdi}{' '}
                          <span className="font-normal text-slate-500">
                            · {r.kategori}
                            {r.duplicate ? ' (tekrarlanan satır)' : ''}
                          </span>
                        </span>
                        <span className="text-xs text-slate-600">
                          prim {fmtTL(r.birimPrim)}, ücret {fmtTL(r.hastaUcreti)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {syncPlan.toUpdate.length > 0 && (
                <div>
                  <h4 className="font-bold text-sky-800 mb-1.5">Kategorisi Düzeltilecek ({syncPlan.toUpdate.length})</h4>
                  <ul className="rounded-xl border border-sky-200 bg-sky-50/50 divide-y divide-sky-100">
                    {syncPlan.toUpdate.map((r) => (
                      <li key={r.id} className="px-3 py-1.5">
                        <span className="font-semibold text-slate-900">{r.islemAdi}</span>
                        <span className="block text-xs text-slate-600">
                          {r.from} → {r.to}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-xs text-slate-500">
                Geçmiş işlem kayıtları silinmez. Eski adlı kayıtların prim/ücreti, yerini alan yeni satırdan okunur.
              </p>
            </div>
            <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSyncPlan(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-100"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleSyncApply}
                className="px-5 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl"
              >
                Eşitle
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
