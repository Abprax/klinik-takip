import { useEffect, useMemo, useState } from 'react';
import { Info, Plus, RefreshCw, RotateCcw, Search, Trash2, X } from 'lucide-react';
import {
  buildCurrentTariffList,
  CEKIM_ANTERIOR_TARIFF,
  getImplantBrandList,
  IMPLANT_BRAND_CATEGORY,
  isHiddenMetaTariffRow,
  isImplantBrandTariffRow,
  isPrimsizCerrahi,
  PROCEDURE_CATEGORIES,
  TARIFF_CATEGORIES,
} from '../lib/procedureCatalog';
import {
  addTariffItem,
  deleteTariffItem,
  resetAllTariffPrices,
  syncTarifeWithProcedureList,
  updateTariffItem,
} from '../lib/api';

const fmtTL = (n) => `${Number(n || 0).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ₺`;

// Sayfa işlem listesi sırasıyla gösterilir
const LIST_ORDER = new Map(
  buildCurrentTariffList().map((r, i) => [r.islem_adi.trim().toLocaleLowerCase('tr-TR'), i])
);
const orderOf = (name) => {
  const i = LIST_ORDER.get(String(name || '').trim().toLocaleLowerCase('tr-TR'));
  return i === undefined ? 100000 : i;
};

const CERRAHI_KATEGORI = 'Cerrahi & İmplantoloji';

/** İşlem ve ameliyat pencerelerindeki implant markası seçenekleri. Sabit markalar silinemez. */
function ImplantMarkalari({ tarife, onEkle, onSil }) {
  const [yeni, setYeni] = useState('');
  const eklenenler = new Map(tarife.filter(isImplantBrandTariffRow).map((r) => [r.islemAdi.trim(), r]));
  const sabitler = getImplantBrandList();
  const markalar = getImplantBrandList(tarife);

  const ekle = async (e) => {
    e.preventDefault();
    if (await onEkle(yeni.trim(), markalar)) setYeni('');
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm space-y-2.5">
      <h3 className="text-base font-bold text-slate-900">İmplant Markaları</h3>
      <ul className="flex flex-wrap gap-1.5">
        {markalar.map((marka) => (
          <li key={marka} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-sm font-semibold text-slate-800">
            {marka}
            {eklenenler.has(marka) && !sabitler.includes(marka) && (
              <button
                type="button"
                onClick={() => onSil(eklenenler.get(marka))}
                aria-label={`${marka} markasını sil`}
                className="inline-flex items-center justify-center min-w-11 min-h-11 -my-2 -mr-2.5 sm:min-w-0 sm:min-h-0 sm:my-0 sm:-mr-1 p-1 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={ekle} className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={yeni}
          onChange={(e) => setYeni(e.target.value)}
          aria-label="Yeni implant markası"
          placeholder="Yeni marka"
          className="w-full sm:w-64 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
        />
        <button
          type="submit"
          disabled={!yeni.trim()}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          Marka Ekle
        </button>
      </form>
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
  const [newName, setNewName] = useState('');
  const [newCat, setNewCat] = useState(TARIFF_CATEGORIES[0]);
  const [newPrim, setNewPrim] = useState('');
  const [newSessionOnly, setNewSessionOnly] = useState(false);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [drafts, setDrafts] = useState({});
  const [syncPlan, setSyncPlan] = useState(null);

  useEffect(() => {
    const map = {};
    (tarife || []).forEach((t) => {
      map[t.id] = String(t.birimPrim ?? 0);
    });
    setDrafts(map);
  }, [tarife]);

  // Gizli sistem satırları (implant markaları, eski ortodonti oranı) işlem listesinde gösterilmez
  const visibleTarife = useMemo(() => (tarife || []).filter((t) => !isHiddenMetaTariffRow(t)), [tarife]);
  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return visibleTarife.filter((t) => {
      if (catFilter !== 'ALL' && t.kategori !== catFilter) return false;
      if (q && !t.islemAdi.toLocaleLowerCase('tr-TR').includes(q)) return false;
      return true;
    });
  }, [visibleTarife, search, catFilter]);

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
    const prim = Number(drafts[item.id]);
    if (Number.isNaN(prim) || prim < 0) {
      showToast('Geçerli bir prim tutarı giriniz.', 'error');
      return;
    }

    showLoading('Prim güncelleniyor...');
    try {
      const res = await updateTariffItem({
        id: item.id,
        islemAdi: item.islemAdi,
        birimPrim: prim,
      });
      onTariffUpdated(res.tarife);
      showToast(res.message || 'Güncellendi.', 'success');
    } catch (err) {
      showToast(err.message || 'Prim güncellenemedi.', 'error');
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
        birimPrim: isPrimsizCerrahi(newName) ? 0 : Number(newPrim || 0),
        seansBazli: newSessionOnly,
      });
      setNewName('');
      setNewPrim('');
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
    showLoading('Prim listesi işlem listesiyle karşılaştırılıyor...');
    try {
      const plan = await syncTarifeWithProcedureList({ apply: false });
      if (plan.toAdd.length + plan.toUpdate.length + plan.toRemove.length === 0) {
        showToast(`Prim listesi işlem listesiyle zaten birebir aynı (${plan.listCount} işlem).`, 'success');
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
    showLoading('Prim listesi işlem listesiyle eşitleniyor...');
    try {
      const res = await syncTarifeWithProcedureList({ apply: true });
      onTariffUpdated(res.tarife);
      showToast(
        `Liste eşitlendi: ${res.toAdd.length} eklendi, ${res.toRemove.length} çıkarıldı, ${res.toUpdate.length} kategori düzeltildi.`,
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
        'Listedeki tüm işlemlerin birim primi 0 ₺ olarak sıfırlanacak. Devam etmek istiyor musunuz?'
      )
    ) {
      return;
    }
    showLoading('Tüm primler sıfırlanıyor...');
    try {
      const res = await resetAllTariffPrices();
      onTariffUpdated(res.tarife);
      showToast(res.message || 'Tüm primler sıfırlandı.', 'success');
    } catch (err) {
      showToast(err.message || 'Sıfırlama başarısız.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleDeleteRow = async (item) => {
    if (!window.confirm(`"${item.islemAdi}" işlemini listeden silmek istiyor musunuz?`)) return;
    showLoading('Listeden siliniyor...');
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

  const handleMarkaEkle = async (marka, markalar) => {
    if (markalar.some((m) => m.toLocaleLowerCase('tr-TR') === marka.toLocaleLowerCase('tr-TR'))) {
      showToast(`"${marka}" markası listede zaten var.`, 'error');
      return false;
    }
    showLoading('İmplant markası ekleniyor...');
    try {
      const res = await addTariffItem({ islemAdi: marka, kategori: IMPLANT_BRAND_CATEGORY, altKategori: 'Marka', birimPrim: 0 });
      onTariffUpdated(res.tarife);
      showToast(`"${marka}" markası eklendi.`, 'success');
      return true;
    } catch (err) {
      showToast(err.message || 'Marka eklenemedi.', 'error');
      return false;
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
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">Prim Ayarları</h2>
            <p className="text-sm text-slate-500">
              İşlem listesi ve hekimlere ödenen sabit birim primler.
            </p>
          </div>

          <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="İşlem ara..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:bg-white focus:border-teal-500 outline-none"
              />
            </div>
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
              Tüm Primleri Sıfırla
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-teal-50/70 border border-teal-200/80 px-3.5 py-2 flex items-center gap-2.5">
          <Info className="w-4 h-4 text-teal-600 shrink-0" />
          <p className="text-xs sm:text-sm text-teal-900">
            Buradan eklenen veya güncellenen tüm işlemler <strong>tüm işlem listelerinde</strong>{' '}
            (Hızlı İşlem, Düzenleme, Randevu, Tedavi Planı) anında görünür. Prim tutarları genel
            hekimler için sabittir; uzman hekimlere prim hesaplanmaz.
          </p>
        </div>
      </div>

      {/* Yeni İşlem Ekleme */}
      <form
        onSubmit={handleAddTariff}
        className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm space-y-2.5"
      >
        <h3 className="text-base font-bold text-slate-900">Yeni İşlem Ekle</h3>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-6">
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
              onChange={(e) => setNewCat(e.target.value)}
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
              value={isPrimsizCerrahi(newName) ? 0 : newPrim}
              disabled={isPrimsizCerrahi(newName)}
              onChange={(e) => setNewPrim(e.target.value)}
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

      {(catFilter === 'ALL' || catFilter === CERRAHI_KATEGORI) && (
        <ImplantMarkalari
          tarife={tarife}
          onEkle={handleMarkaEkle}
          onSil={handleDeleteRow}
        />
      )}

      {/* Kategori Gruplu Prim Listesi */}
      <div className="space-y-3">
        {grouped.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-400 shadow-sm">
            Arama kriterine uygun işlem bulunamadı.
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

              <div className="hidden lg:grid lg:grid-cols-[minmax(0,2.5fr)_minmax(0,1fr)_8rem] gap-4 px-5 py-1.5 bg-slate-50 border-b border-slate-100 text-xs font-bold uppercase tracking-wide text-slate-500">
                <span>İşlem Adı</span>
                <span>Birim Prim (₺)</span>
                <span className="text-right">İşlem</span>
              </div>

              <div className="divide-y divide-slate-100">
                {items.map((item) => {
                  const primsiz = isPrimsizCerrahi(item.islemAdi);
                  const isAnteriorRow = item.islemAdi === CEKIM_ANTERIOR_TARIFF;
                  const isCekimRow = item.islemAdi === 'Çekim';
                  return (
                    <div
                      key={item.id}
                      className="px-4 sm:px-5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 lg:grid lg:grid-cols-[minmax(0,2.5fr)_minmax(0,1fr)_8rem] lg:items-center lg:gap-4 bg-white hover:bg-slate-50/70 transition"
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
                        {primsiz ? (
                          <span className="text-xs sm:text-sm font-semibold text-slate-600">Prim yok</span>
                        ) : (
                          <label className="text-xs sm:text-sm text-slate-600 flex items-center gap-1.5">
                            <span className="lg:hidden font-medium">Prim:</span>
                            <input
                              type="number"
                              min={0}
                              step="any"
                              aria-label={`${item.islemAdi} birim primi (₺)`}
                              value={drafts[item.id] ?? '0'}
                              onChange={(e) => setDrafts((p) => ({ ...p, [item.id]: e.target.value }))}
                              className="w-24 lg:w-36 rounded-lg border border-slate-300 bg-slate-50/60 focus:bg-white focus:border-teal-500 px-2.5 py-1 text-xs sm:text-sm font-bold tabular-nums text-emerald-700 outline-none"
                            />
                          </label>
                        )}

                        <div className="flex items-center justify-end gap-1.5 shrink-0">
                          {!primsiz && (
                            <button
                              type="button"
                              onClick={() => handleSaveRow(item)}
                              className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold transition"
                            >
                              Kaydet
                            </button>
                          )}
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
                <h3 className="text-lg font-extrabold text-slate-900">Prim Listesini İşlem Listesiyle Eşitle</h3>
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
                            ? `"${r.copiedFrom}" satırından: prim ${fmtTL(r.birim_prim)}`
                            : 'prim 0 ₺'}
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
                          prim {fmtTL(r.birimPrim)}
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
                Geçmiş işlem kayıtları silinmez. Eski adlı kayıtların primi, yerini alan yeni satırdan okunur.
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
