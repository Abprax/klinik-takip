import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, HeartPulse, Pill, ShieldAlert, X } from 'lucide-react';
import { getHastaSaglik, saveHastaSaglik } from '../lib/api';
import { ALERJI_ETIKETLERI, SAGLIK_GRUPLARI, getIslemUyarilari } from '../lib/saglikUyari';
import { normalizeIlacAdi } from '../lib/receteData';
import TitckIlacArama from './TitckIlacArama';

const EMPTY = { etiketler: [], kullandigiIlaclar: [], not: '', tableMissing: false };

// Sık karşılaşılan kritik kronik ilaç kısayolları (tek tıkla ekleme)
const HIZLI_KRONIK_ILACLAR = [
  { ad: 'Coraspin 100 mg', etkenMadde: 'acetylsalicylic acid', atcKodu: 'B01AC06', kategori: 'Kan Sulandırıcı & Antiagregan', etiketOnerisi: 'Kan sulandırıcı (Coumadin, Xarelto, Coraspin vb.)' },
  { ad: 'Plavix 75 mg', etkenMadde: 'clopidogrel', atcKodu: 'B01AC04', kategori: 'Kan Sulandırıcı & Antiagregan', etiketOnerisi: 'Kan sulandırıcı (Coumadin, Xarelto, Coraspin vb.)' },
  { ad: 'Brilinta 90 mg', etkenMadde: 'ticagrelor', atcKodu: 'B01AC24', kategori: 'Kan Sulandırıcı & Antiagregan', etiketOnerisi: 'Kan sulandırıcı (Coumadin, Xarelto, Coraspin vb.)' },
  { ad: 'Coumadin / Warfmadin 5 mg', etkenMadde: 'warfarin', atcKodu: 'B01AA03', kategori: 'Kan Sulandırıcı & Antiagregan', etiketOnerisi: 'Kan sulandırıcı (Coumadin, Xarelto, Coraspin vb.)' },
  { ad: 'Xarelto 20 mg', etkenMadde: 'rivaroxaban', atcKodu: 'B01AF01', kategori: 'Kan Sulandırıcı & Antiagregan', etiketOnerisi: 'Kan sulandırıcı (Coumadin, Xarelto, Coraspin vb.)' },
  { ad: 'Eliquis 5 mg', etkenMadde: 'apixaban', atcKodu: 'B01AF02', kategori: 'Kan Sulandırıcı & Antiagregan', etiketOnerisi: 'Kan sulandırıcı (Coumadin, Xarelto, Coraspin vb.)' },
  { ad: 'Cordarone 200 mg', etkenMadde: 'amiodarone', atcKodu: 'C01BD01', kategori: 'Kalp & Ritim Düzenleyici', etiketOnerisi: 'Ritim bozukluğu (AF / Aritmi)' },
  { ad: 'Beloc ZOK 50 mg', etkenMadde: 'metoprolol', atcKodu: 'C07AB02', kategori: 'Kalp & Ritim Düzenleyici', etiketOnerisi: 'Kalp hastalığı / kalp yetmezliği' },
  { ad: 'Concor 5 mg', etkenMadde: 'bisoprolol', atcKodu: 'C07AB07', kategori: 'Kalp & Ritim Düzenleyici', etiketOnerisi: 'Kalp hastalığı / kalp yetmezliği' },
  { ad: 'Dideral 40 mg', etkenMadde: 'propranolol', atcKodu: 'C07AA05', kategori: 'Kalp & Ritim Düzenleyici', etiketOnerisi: 'Ritim bozukluğu (AF / Aritmi)' },
  { ad: 'Delix 5 mg', etkenMadde: 'ramipril', atcKodu: 'C09AA05', kategori: 'Tansiyon (Antihipertansif)', etiketOnerisi: 'Hipertansiyon' },
  { ad: 'Ator 40 mg', etkenMadde: 'atorvastatin', atcKodu: 'C10AA05', kategori: 'Kolesterol (Lipid Düşürücü)', etiketOnerisi: '' },
  { ad: 'Glucophage 1000 mg', etkenMadde: 'metformin', atcKodu: 'A10BA02', kategori: 'Diyabet (Antidiyabetik)', etiketOnerisi: 'Diyabet' },
  { ad: 'Prolia 60 mg', etkenMadde: 'denosumab', atcKodu: 'M05BX04', kategori: 'Kemik / Bifosfonat (MRONJ)', etiketOnerisi: 'Bifosfonat (osteoporoz / kanser tedavisi)' },
  { ad: 'Fosamax 70 mg', etkenMadde: 'alendronic acid', atcKodu: 'M05BA04', kategori: 'Kemik / Bifosfonat (MRONJ)', etiketOnerisi: 'Bifosfonat (osteoporoz / kanser tedavisi)' },
];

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
    }, 250);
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

export function KronikIlacEtiketleri({ ilaclar = [], onRemove = null, size = 'md' }) {
  if (!ilaclar.length) return null;
  const pad = size === 'sm' ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-1 text-[11px]';
  return (
    <div className="flex flex-wrap gap-1.5">
      {ilaclar.map((m) => (
        <span
          key={m.ad}
          className={`inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 font-semibold ${pad}`}
          title={[m.etkenMadde, m.atcKodu ? `ATC: ${m.atcKodu}` : '', m.kategori].filter(Boolean).join(' · ')}
        >
          <Pill className="w-3 h-3 text-indigo-600 shrink-0" />
          <span>{m.ad}</span>
          {m.etkenMadde && (
            <span className="font-normal text-indigo-700/80 hidden sm:inline">({m.etkenMadde})</span>
          )}
          {onRemove && (
            <button
              type="button"
              onClick={() => onRemove(m.ad)}
              className="ml-0.5 p-0.5 rounded hover:bg-indigo-200/70 text-indigo-700"
              title="Kaldır"
            >
              <X className="w-3 h-3" />
            </button>
          )}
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
  const hasInfo =
    saglik?.etiketler?.length > 0 ||
    saglik?.kullandigiIlaclar?.length > 0 ||
    saglik?.not;
  if (!hasInfo && uyarilar.length === 0) return null;
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-2.5 space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
        <HeartPulse className="w-4 h-4" />
        {title}
      </div>
      <SaglikEtiketleri etiketler={saglik?.etiketler || []} />
      {saglik?.kullandigiIlaclar?.length > 0 && (
        <div className="space-y-1">
          <span className="block text-[10px] font-bold uppercase tracking-wide text-indigo-800">
            Kullandığı İlaçlar
          </span>
          <KronikIlacEtiketleri ilaclar={saglik.kullandigiIlaclar} size="sm" />
        </div>
      )}
      {saglik?.not && <p className="text-xs text-slate-700 whitespace-pre-wrap">{saglik.not}</p>}
      <UyariListesi uyarilar={uyarilar} />
    </div>
  );
}

export function IslemSaglikUyarisi({ hasta, islem }) {
  const saglik = useHastaSaglik(hasta);
  const uyarilar = getIslemUyarilari(saglik.etiketler, islem, saglik.kullandigiIlaclar);
  return <SaglikKutusu saglik={saglik} uyarilar={uyarilar} />;
}

export function SaglikModal({ open, hasta, initial, onClose, onSaved, showToast }) {
  const [etiketler, setEtiketler] = useState([]);
  const [kullandigiIlaclar, setKullandigiIlaclar] = useState([]);
  const [not, setNot] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setEtiketler(initial?.etiketler || []);
    setKullandigiIlaclar(initial?.kullandigiIlaclar || []);
    setNot(initial?.not || '');
  }, [open, initial]);

  const selectedMedNames = useMemo(
    () => new Set(kullandigiIlaclar.map((m) => normalizeIlacAdi(m.ad))),
    [kullandigiIlaclar]
  );

  if (!open) return null;

  const toggleTag = (t) =>
    setEtiketler((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  const addChronicMed = (med) => {
    const key = normalizeIlacAdi(med.ad);
    if (!key) return;
    setKullandigiIlaclar((prev) => {
      if (prev.some((x) => normalizeIlacAdi(x.ad) === key)) {
        return prev.filter((x) => normalizeIlacAdi(x.ad) !== key);
      }
      return [
        ...prev,
        {
          ad: med.ad,
          etkenMadde: med.etkenMadde || '',
          atcKodu: med.atcKodu || '',
          barkod: med.barkod || '',
          kategori: med.kategori || '',
          dozNot: '',
        },
      ];
    });
    // TİTCK ATC koduna göre otomatik risk etiketi önerisi varsa ekle
    if (med.etiketOnerisi && !selectedMedNames.has(key)) {
      setEtiketler((prev) => (prev.includes(med.etiketOnerisi) ? prev : [...prev, med.etiketOnerisi]));
    }
  };

  const removeChronicMed = (ad) => {
    const key = normalizeIlacAdi(ad);
    setKullandigiIlaclar((prev) => prev.filter((x) => normalizeIlacAdi(x.ad) !== key));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await saveHastaSaglik(hasta, { etiketler, kullandigiIlaclar, not });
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
      <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full p-5 border border-slate-100 space-y-4 my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Sağlık Bilgileri &amp; Kullandığı İlaçlar</h3>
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

        {/* Kullandığı Düzenli / Kronik İlaçlar (TİTCK 8.000+ İlaç Araması) */}
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2.5">
          <div>
            <span className="block text-xs font-bold text-indigo-950">
              Hastanın Kullandığı Düzenli İlaçlar (TİTCK Ulusal İlaç Kataloğu)
            </span>
            <span className="block text-[11px] text-indigo-800/80">
              Kalp, ritim düzenleyici, kan sulandırıcı, tansiyon, diyabet, bifosfonat vb. herhangi bir ilacı aratın; ilgili risk etiketi otomatik işaretlenir.
            </span>
          </div>

          <TitckIlacArama
            onSelect={addChronicMed}
            selectedNames={selectedMedNames}
            placeholder="İlaç veya etken madde ara (örn: Plavix, Cordarone, Beloc, Coumadin, Xarelto, Prolia)..."
            allowFreeAdd
            compact
          />

          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500 mb-1">
              Sık Karşılaşılan Sistemik İlaçlar (Tek Tıkla Ekle)
            </span>
            <div className="flex flex-wrap gap-1">
              {HIZLI_KRONIK_ILACLAR.map((m) => {
                const active = selectedMedNames.has(normalizeIlacAdi(m.ad));
                return (
                  <button
                    key={m.ad}
                    type="button"
                    onClick={() => addChronicMed(m)}
                    className={`px-2 py-1 rounded-lg border text-[11px] font-semibold transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {m.ad}
                  </button>
                );
              })}
            </div>
          </div>

          {kullandigiIlaclar.length > 0 && (
            <div className="pt-1 border-t border-indigo-200/70 space-y-1">
              <span className="block text-[11px] font-bold text-indigo-950">
                Eklenen İlaçlar ({kullandigiIlaclar.length})
              </span>
              <KronikIlacEtiketleri ilaclar={kullandigiIlaclar} onRemove={removeChronicMed} />
            </div>
          )}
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
                    onClick={() => toggleTag(t)}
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
            Diğer notlar <span className="font-normal text-slate-500">(M.I. / stent tarihi, son INR değeri, başka alerji vb.)</span>
          </span>
          <textarea
            rows={3}
            value={not}
            onChange={(e) => setNot(e.target.value)}
            placeholder="Örn: 2024'te M.I. geçirdi, 2 stent mevcut. Sefalosporin alerjisi var."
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
