import { Plus, X } from 'lucide-react';

// Birlikte kaydedilecek işlemler: her işlem bir sekmedir, "Başka işlem ekle" yeni boş işlem açar.
// Tek işlem varken yalnızca ekleme düğmesi görünür. children: satırın sonuna eklenen açıklama.
export default function IslemSekmeleri({ baslik, islemler, aktif, onSec, onCikar, onEkle, cikarilabilir = () => true, cikarEtiketi, children }) {
  const cok = islemler.length > 1;
  return (
    <div className="shrink-0 flex flex-wrap items-center gap-2">
      {cok && <span className="text-sm font-semibold text-slate-600">{baslik}</span>}
      {cok &&
        islemler.map((t, i) => (
          <span
            key={t.id || `yeni-${i}`}
            className={`inline-flex items-center max-w-full rounded-xl border text-sm font-semibold ${
              i === aktif
                ? 'border-teal-600 bg-teal-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400'
            }`}
          >
            <button
              type="button"
              aria-pressed={i === aktif}
              onClick={() => onSec(i)}
              className="min-w-0 truncate py-1.5 pl-3 pr-1.5"
            >
              {i + 1}. {t.islem || 'İşlem seçin'}
              {t.disNo ? ` · ${t.disNo}` : ''}
            </button>
            {cikarilabilir(t) && (
              <button
                type="button"
                title={`İşlemi ${cikarEtiketi}`}
                aria-label={`${t.islem || 'Boş işlem'}: ${cikarEtiketi}`}
                onClick={() => onCikar(i)}
                className={`shrink-0 p-1 mr-1 rounded-lg ${i === aktif ? 'hover:bg-teal-700' : 'text-slate-400 hover:bg-rose-50 hover:text-rose-600'}`}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </span>
        ))}
      <button
        type="button"
        onClick={onEkle}
        className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-teal-400 bg-teal-50/50 px-3 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-100 transition"
      >
        <Plus className="w-4 h-4" />
        Başka işlem ekle
      </button>
      {children}
    </div>
  );
}
