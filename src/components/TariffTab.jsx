import { useEffect, useMemo, useState } from 'react';
import { Info, Plus, RotateCcw, Search, Sparkles, Trash2 } from 'lucide-react';
import { PROCEDURE_CATEGORIES, TARIFF_CATEGORIES } from '../lib/procedureCatalog';
import {
  addTariffItem,
  deleteTariffItem,
  resetAllTariffPrices,
  seedMissingDefaultTarife,
  updateTariffItem,
} from '../lib/api';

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
  const [newFee, setNewFee] = useState('');
  const [newSessionOnly, setNewSessionOnly] = useState(false);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [drafts, setDrafts] = useState({});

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

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return (tarife || []).filter((t) => {
      if (catFilter !== 'ALL' && t.kategori !== catFilter) return false;
      if (q && !t.islemAdi.toLocaleLowerCase('tr-TR').includes(q)) return false;
      return true;
    });
  }, [tarife, search, catFilter]);

  const grouped = useMemo(() => {
    const map = new Map();
    PROCEDURE_CATEGORIES.forEach((c) => map.set(c.id, []));
    filtered.forEach((t) => {
      if (!map.has(t.kategori)) map.set(t.kategori, []);
      map.get(t.kategori).push(t);
    });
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

  const handleSeedMissing = async () => {
    showLoading('Standart katalog kontrol ediliyor...');
    try {
      const res = await seedMissingDefaultTarife();
      onTariffUpdated(res.tarife);
      showToast(
        res.added > 0
          ? `${res.added} eksik standart işlem tarifeye eklendi.`
          : 'Tüm standart işlemler tarifede zaten mevcut.',
        'success'
      );
    } catch (err) {
      showToast(err.message || 'İşlem başarısız.', 'error');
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
    <section className="space-y-4">
      <div className="bg-teal-50 border border-teal-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-teal-600 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-teal-900">
            Buradan eklenen veya güncellenen tüm işlemler <strong>tüm işlem listelerinde</strong>{' '}
            (Hızlı İşlem, Düzenleme, Randevu, Tedavi Planı) anında görünür. Prim tutarları tüm
            hekimler için sabittir.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSeedMissing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-teal-300 text-teal-800 hover:bg-teal-100 text-xs font-semibold shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Eksik Standart İşlemleri Tamamla
          </button>
          <button
            type="button"
            onClick={handleResetAllPrices}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-semibold shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Tüm Ücret &amp; Primleri Sıfırla
          </button>
        </div>
      </div>

      {/* Yeni İşlem Ekleme */}
      <form
        onSubmit={handleAddTariff}
        className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3"
      >
        <h3 className="text-sm sm:text-base font-bold text-slate-900">Tarifeye Yeni İşlem Ekle</h3>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-4">
            <label className="block text-xs font-semibold text-slate-600 mb-1">İşlem Adı *</label>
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
            <label className="block text-xs font-semibold text-slate-600 mb-1">Kategori *</label>
            <select
              value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none"
            >
              {TARIFF_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Birim Prim (₺)</label>
            <input
              type="number"
              min={0}
              step="any"
              value={newPrim}
              onChange={(e) => setNewPrim(e.target.value)}
              placeholder="0"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Hasta Ücreti (₺)</label>
            <input
              type="number"
              min={0}
              step="any"
              value={newFee}
              onChange={(e) => setNewFee(e.target.value)}
              placeholder="0"
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none"
            />
          </div>
          <div className="sm:col-span-1">
            <button
              type="submit"
              className="w-full py-2 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold flex items-center justify-center"
              title="Ekle"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
        <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-slate-700">
          <input
            type="checkbox"
            checked={newSessionOnly}
            onChange={(e) => setNewSessionOnly(e.target.checked)}
            className="w-4 h-4 rounded text-teal-600"
          />
          Seans bazlı işlem (çoklu diş seçilse bile adet varsayılan olarak 1 kalır)
        </label>
      </form>

      {/* Filtre & Liste */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tarifede işlem ara..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm outline-none"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none"
          >
            <option value="ALL">Tüm Kategoriler ({tarife.length})</option>
            {TARIFF_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-4">
          {grouped.map(([cat, items]) => (
            <div key={cat} className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-3.5 py-2 text-xs font-extrabold text-slate-800 uppercase tracking-wide flex justify-between">
                <span>{cat}</span>
                <span>{items.length} kalem</span>
              </div>
              <div className="divide-y divide-slate-100">
                {items.map((item) => {
                  const d = drafts[item.id] || { birimPrim: '0', hastaUcreti: '0' };
                  return (
                    <div
                      key={item.id}
                      className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white hover:bg-slate-50/70"
                    >
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-slate-800">{item.islemAdi}</div>
                        {item.altKategori && (
                          <div className="text-[11px] text-slate-400">{item.altKategori}</div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <label className="text-[11px] text-slate-500 flex items-center gap-1">
                          Prim:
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
                            className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold text-emerald-700 outline-none"
                          />
                        </label>
                        <label className="text-[11px] text-slate-500 flex items-center gap-1">
                          Ücret:
                          <input
                            type="number"
                            min={0}
                            step="any"
                            value={d.hastaUcreti}
                            onChange={(e) =>
                              setDrafts((p) => ({
                                ...p,
                                [item.id]: { ...d, hastaUcreti: e.target.value },
                              }))
                            }
                            className="w-24 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold text-sky-800 outline-none"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => handleSaveRow(item)}
                          className="px-3 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                        >
                          Kaydet
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(item)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                          title="Sil"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
