import { useState } from 'react';

/**
 * Excel'e hangi sayfaların çıkacağını seçtiren pencere.
 * sheets: [{ id, label, count }] · quick: { label, ids } kısayolu · selectAllId: seçilince tümünü seçen sayfa id'si
 */
export default function ExcelSheetModal({ sheets, quick, selectAllId = '', onClose, onDownload }) {
  const allIds = sheets.map((s) => s.id);
  const [selected, setSelected] = useState(allIds);
  const [busy, setBusy] = useState(false);

  const toggle = (id) => {
    setSelected((prev) => {
      const has = prev.includes(id);
      if (selectAllId && id === selectAllId) {
        if (!has) return allIds;
        return prev.length === allIds.length ? [] : prev.filter((x) => x !== id);
      }
      return has ? prev.filter((x) => x !== id) : [...prev, id];
    });
  };

  const download = async () => {
    setBusy(true);
    try {
      // Sayfalar listedeki sırayla çıkar
      await onDownload(allIds.filter((id) => selected.includes(id)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="excelSheetTitle"
        className="bg-white rounded-2xl shadow-xl max-w-sm w-full max-h-[95vh] overflow-y-auto p-5 border border-slate-100 space-y-4"
      >
        <div>
          <h3 id="excelSheetTitle" className="text-base font-semibold text-slate-900">
            Excel Dışa Aktar
          </h3>
          <p className="text-sm text-slate-600 mt-1">Excel dosyasına dahil edilecek sayfaları seçin.</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setSelected(allIds)}
            className="text-sm font-semibold text-teal-700 hover:text-teal-900"
          >
            Tümünü Seç
          </button>
          <button
            type="button"
            onClick={() => setSelected([])}
            className="text-sm font-semibold text-slate-600 hover:text-slate-900"
          >
            Temizle
          </button>
          <button
            type="button"
            onClick={() => setSelected(quick.ids)}
            className="text-sm font-semibold text-slate-600 hover:text-slate-900"
          >
            {quick.label}
          </button>
        </div>
        <div className="space-y-1.5">
          {sheets.map(({ id, label, count }) => (
            <label
              key={id}
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 px-3 py-2 cursor-pointer hover:bg-slate-50"
            >
              <input
                type="checkbox"
                checked={selected.includes(id)}
                onChange={() => toggle(id)}
                className="w-4 h-4 rounded text-teal-600"
              />
              <span className="flex-1 min-w-0 text-sm font-semibold text-slate-800">{label}</span>
              <span className="text-xs font-bold tabular-nums text-slate-600">{count}</span>
            </label>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
          >
            İptal
          </button>
          <button
            type="button"
            onClick={download}
            disabled={busy || selected.length === 0}
            className="px-4 py-2 text-sm font-semibold bg-teal-600 hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl transition"
          >
            {busy ? 'Hazırlanıyor...' : 'Excel İndir'}
          </button>
        </div>
      </div>
    </div>
  );
}
