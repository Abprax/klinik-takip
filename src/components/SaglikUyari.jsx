import { useEffect, useState } from 'react';
import { AlertTriangle, HeartPulse, ShieldAlert, X } from 'lucide-react';
import { getHastaSaglik, saveHastaSaglik } from '../lib/api';
import { ALERJI_ETIKETLERI, SAGLIK_GRUPLARI, getIslemUyarilari } from '../lib/saglikUyari';

const EMPTY = { etiketler: [], not: '', tableMissing: false };

export function useHastaSaglik(hasta, { enabled = true, refreshKey = 0 } = {}) {
  const [saglik, setSaglik] = useState(EMPTY);
  useEffect(() => {
    const name = String(hasta || '').trim();
    if (!enabled || !name) {
      setSaglik(EMPTY);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await getHastaSaglik(name);
        if (!cancelled) setSaglik(res);
      } catch {
        if (!cancelled) setSaglik(EMPTY);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [hasta, enabled, refreshKey]);
  return saglik;
}

export function SaglikEtiketleri({ etiketler = [], size = 'md' }) {
  if (!etiketler.length) return null;
  const pad = size === 'sm' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]';
  return (
    <div className="flex flex-wrap gap-1">
      {etiketler.map((t) => (
        <span
          key={t}
          className={`${pad} rounded-md border font-bold ${
            ALERJI_ETIKETLERI.has(t)
              ? 'bg-rose-50 border-rose-300 text-rose-800'
              : 'bg-amber-50 border-amber-300 text-amber-900'
          }`}
        >
          {t}
        </span>
      ))}
    </div>
  );
}

export function UyariListesi({ uyarilar = [] }) {
  if (!uyarilar.length) return null;
  return (
    <ul className="space-y-1">
      {uyarilar.map((u, idx) => (
        <li
          key={`${u.mesaj}-${idx}`}
          className={`flex items-start gap-1.5 text-xs font-semibold rounded-lg px-2 py-1.5 border ${
            u.seviye === 'tehlike'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {u.seviye === 'tehlike' ? (
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-px" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
          )}
          <span>{u.mesaj}</span>
        </li>
      ))}
    </ul>
  );
}

export function SaglikKutusu({ saglik, uyarilar = [], title = 'Hasta Sağlık Uyarısı' }) {
  const hasInfo = saglik?.etiketler?.length > 0 || saglik?.not;
  if (!hasInfo && uyarilar.length === 0) return null;
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-2.5 space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
        <HeartPulse className="w-4 h-4" />
        {title}
      </div>
      <SaglikEtiketleri etiketler={saglik?.etiketler || []} />
      {saglik?.not && <p className="text-xs text-slate-700 whitespace-pre-wrap">{saglik.not}</p>}
      <UyariListesi uyarilar={uyarilar} />
    </div>
  );
}

export function IslemSaglikUyarisi({ hasta, islem }) {
  const saglik = useHastaSaglik(hasta);
  const uyarilar = getIslemUyarilari(saglik.etiketler, islem);
  return <SaglikKutusu saglik={saglik} uyarilar={uyarilar} />;
}

export function SaglikModal({ open, hasta, initial, onClose, onSaved, showToast }) {
  const [etiketler, setEtiketler] = useState([]);
  const [not, setNot] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setEtiketler(initial?.etiketler || []);
    setNot(initial?.not || '');
  }, [open, initial]);

  if (!open) return null;

  const toggle = (t) =>
    setEtiketler((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await saveHastaSaglik(hasta, { etiketler, not });
      showToast?.('Sağlık bilgileri kaydedildi.', 'success');
      onSaved?.(res);
    } catch (err) {
      showToast?.(err?.message || 'Kaydedilemedi.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 py-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-5 border border-slate-100 space-y-4 my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Sağlık Bilgileri</h3>
            <p className="text-xs text-slate-500">{hasta}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {SAGLIK_GRUPLARI.map((g) => (
          <div key={g.baslik}>
            <span className="block text-xs font-bold text-slate-800 mb-1.5">{g.baslik}</span>
            <div className="flex flex-wrap gap-1.5">
              {g.etiketler.map((t) => {
                const active = etiketler.includes(t);
                const alerji = ALERJI_ETIKETLERI.has(t);
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => toggle(t)}
                    className={`py-1.5 px-2.5 rounded-lg border text-xs font-semibold transition ${
                      active
                        ? alerji
                          ? 'border-rose-600 bg-rose-600 text-white'
                          : 'border-amber-500 bg-amber-500 text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    {active ? '✓ ' : ''}
                    {t}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <label className="block">
          <span className="block text-xs font-bold text-slate-800 mb-1">
            Diğer notlar <span className="font-normal text-slate-500">(başka alerji, kullandığı ilaçlar vb.)</span>
          </span>
          <textarea
            rows={3}
            value={not}
            onChange={(e) => setNot(e.target.value)}
            placeholder="Örn: Sefalosporin alerjisi, Metformin kullanıyor"
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500 resize-y"
          />
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
          >
            Vazgeç
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-5 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-xl transition"
          >
            Kaydet
          </button>
        </div>
      </div>
    </div>
  );
}
