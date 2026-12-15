import { useEffect, useMemo, useState } from 'react';
import { Database, Plus, Search } from 'lucide-react';
import { loadTitckCatalog, searchTitckCatalog } from '../lib/titckCatalog';
import { normalizeIlacAdi } from '../lib/receteData';

export default function TitckIlacArama({
  onSelect,
  selectedNames = new Set(),
  placeholder = 'TİTCK 8.000+ ilaçta ara (örn: Plavix, Cordarone, Beloc, Coumadin, Augmentin)...',
  grup = 'ALL',
  limit = 25,
  allowFreeAdd = false,
  compact = false,
  isRisky = () => false,
}) {
  const [catalog, setCatalog] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let alive = true;
    loadTitckCatalog()
      .then((cat) => {
        if (alive) {
          setCatalog(cat);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (alive) {
          setError(err?.message || 'TİTCK kataloğu yüklenemedi.');
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  const trimmed = query.trim();
  const results = useMemo(() => {
    if (!catalog || trimmed.length < 2) return [];
    return searchTitckCatalog(catalog, trimmed, { limit, grup });
  }, [catalog, trimmed, limit, grup]);

  const handlePick = (item) => {
    onSelect?.(item);
    setQuery('');
  };

  const handleFreeAdd = () => {
    if (!trimmed) return;
    onSelect?.({
      ad: trimmed,
      etkenMadde: '',
      atcKodu: '',
      barkod: '',
      form: '',
      kategori: grup === 'sistemik' ? 'Diğer Sistemik' : 'Topikal & Destekleyici',
      etiketOnerisi: '',
      bransOnerisi: '',
      custom: true,
    });
    setQuery('');
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          className={`w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 ${
            compact ? 'py-1.5 text-xs' : 'py-2 text-sm'
          } text-slate-900 focus:border-teal-500 outline-none`}
        />
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1">
          <Database className="w-3 h-3 text-teal-600" />
          {loading
            ? 'Sağlık Bakanlığı TİTCK ilaç kataloğu yükleniyor...'
            : error
            ? error
            : `TİTCK Aktif Katalog: ${catalog?.count?.toLocaleString('tr-TR') || 0} ilaç${
                catalog?.updatedAt ? ` (${catalog.updatedAt})` : ''
              }`}
        </span>
        {trimmed.length > 0 && trimmed.length < 2 && (
          <span className="text-slate-400">En az 2 karakter yazın...</span>
        )}
      </div>

      {trimmed.length >= 2 && (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 max-h-60 overflow-y-auto shadow-xs">
          {results.length === 0 ? (
            <div className="p-3 text-xs text-slate-500 flex items-center justify-between gap-2">
              <span>&ldquo;{trimmed}&rdquo; için TİTCK aktif listesinde sonuç bulunamadı.</span>
              {allowFreeAdd && (
                <button
                  type="button"
                  onClick={handleFreeAdd}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Serbest Ekle
                </button>
              )}
            </div>
          ) : (
            <>
              {results.map((item) => {
                const already = selectedNames.has(normalizeIlacAdi(item.ad));
                const risky = !already && isRisky(item);
                return (
                  <button
                    key={item.barkod || item.ad}
                    type="button"
                    onClick={() => handlePick(item)}
                    className={`w-full text-left px-3 py-2 flex items-start justify-between gap-2 transition ${
                      already
                        ? 'bg-teal-50/70 hover:bg-teal-50'
                        : risky
                        ? 'bg-rose-50/70 hover:bg-rose-50'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 leading-snug">
                        {already ? '✓ ' : ''}
                        {item.ad}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {[
                          item.etkenMadde,
                          item.atcKodu ? `ATC: ${item.atcKodu}` : '',
                          item.kategori,
                          item.receteTuru && item.receteTuru !== 'Normal' ? `${item.receteTuru} Reçete` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        already
                          ? 'bg-teal-600 text-white'
                          : risky
                          ? 'bg-rose-600 text-white'
                          : 'bg-teal-50 text-teal-800 border border-teal-200'
                      }`}
                    >
                      {already ? 'Eklendi' : risky ? '⚠ Alerji / Risk' : '+ Ekle'}
                    </span>
                  </button>
                );
              })}
              {allowFreeAdd && (
                <div className="px-3 py-2 bg-slate-50 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">Aradığınız tam isim yoksa:</span>
                  <button
                    type="button"
                    onClick={handleFreeAdd}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-[11px] font-semibold"
                  >
                    <Plus className="w-3 h-3" />
                    &ldquo;{trimmed}&rdquo; olarak ekle
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
