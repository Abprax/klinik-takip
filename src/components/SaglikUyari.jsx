import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, HeartPulse, Pill, ShieldAlert, X } from 'lucide-react';
import { getHastaSaglik, saveHastaSaglik } from '../lib/api';
import {
  ALERJI_ETIKETLERI,
  BULASICI_ETIKETLERI,
  SAGLIK_GRUPLARI,
  TUM_SAGLIK_ETIKETLERI,
  getBulasiciEtiketler,
  getIslemUyarilari,
  isBulasiciEtiket,
} from '../lib/saglikUyari';
import { normalizeIlacAdi } from '../lib/receteData';
import { foldTr, isSameSubstance } from '../lib/titckCatalog';
import TitckIlacArama from './TitckIlacArama';
import TitckEtkenArama from './TitckEtkenArama';

const EMPTY = { etiketler: [], kullandigiIlaclar: [], alerjikIlaclar: [], not: '', tableMissing: false };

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
  const pad = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs';
  return (
    <div className="flex flex-wrap gap-1.5">
      {etiketler.map((t) =>
        isBulasiciEtiket(t) ? (
          <span
            key={t}
            className={`${pad} inline-flex items-center gap-1 rounded-md border font-bold bg-red-600 border-red-700 text-white`}
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            {t}
          </span>
        ) : (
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
        )
      )}
    </div>
  );
}

// Bulaşıcı hastalık varsa gözden kaçmayacak yüksek kontrastlı uyarı bandı
export function BulasiciUyariBanner({ etiketler = [], compact = false }) {
  const bulasici = getBulasiciEtiketler(etiketler);
  if (!bulasici.length) return null;
  return (
    <div
      role="alert"
      className={`rounded-xl border-2 border-red-500 bg-red-50 text-red-950 shadow-sm ${
        compact ? 'px-3 py-2' : 'px-4 py-3'
      } flex items-start gap-3`}
    >
      <ShieldAlert className={`${compact ? 'w-6 h-6' : 'w-8 h-8'} shrink-0 text-red-600 mt-0.5`} />
      <div className="min-w-0 space-y-1.5">
        <div className={`${compact ? 'text-sm' : 'text-base'} font-extrabold tracking-wide text-red-700`}>
          BULAŞICI HASTALIK UYARISI
        </div>
        <div className="flex flex-wrap gap-1.5">
          {bulasici.map((t) => (
            <span
              key={t}
              className="px-2.5 py-0.5 rounded-md border border-red-300 bg-white text-red-700 text-xs sm:text-sm font-extrabold"
            >
              {t}
            </span>
          ))}
        </div>
        <p className={`${compact ? 'text-xs' : 'text-sm'} font-semibold text-red-900`}>
          Enfeksiyon kontrolü, KKD ve sterilizasyon önlemlerini uygulayınız.
        </p>
      </div>
    </div>
  );
}

export function KronikIlacEtiketleri({ ilaclar = [], onRemove = null, size = 'md' }) {
  if (!ilaclar.length) return null;
  const pad = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs';
  return (
    <div className="flex flex-wrap gap-1.5">
      {ilaclar.map((m) => (
        <span
          key={m.ad}
          className={`inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 font-semibold ${pad}`}
          title={[m.etkenMadde, m.atcKodu ? `ATC: ${m.atcKodu}` : '', m.kategori].filter(Boolean).join(' · ')}
        >
          <Pill className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          <span>{m.ad}</span>
          {m.etkenMadde && (
            <span className="font-normal text-indigo-700/80 hidden sm:inline">({m.etkenMadde})</span>
          )}
          {onRemove && (
            <button
              type="button"
              onClick={() => onRemove(m.ad)}
              className="ml-0.5 p-0.5 rounded hover:bg-indigo-200/70 text-indigo-700 transition"
              title="Kaldır"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </span>
      ))}
    </div>
  );
}

// Alerjisi olan ilaçlar: kırmızı (rose) rozetler
export function AlerjikIlacEtiketleri({ ilaclar = [], onRemove = null, size = 'md' }) {
  if (!ilaclar.length) return null;
  const pad = size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs';
  return (
    <div className="flex flex-wrap gap-1.5">
      {ilaclar.map((m) => (
        <span
          key={m.ad}
          className={`inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 font-bold ${pad}`}
          title={[m.etkenMadde, m.atcKodu ? `ATC: ${m.atcKodu}` : ''].filter(Boolean).join(' · ') || 'Alerjisi olan ilaç'}
        >
          <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />
          <span>{m.ad}</span>
          {m.etkenMadde && foldTr(m.etkenMadde) !== foldTr(m.ad) && (
            <span className="font-normal text-rose-700/80 hidden sm:inline">({m.etkenMadde})</span>
          )}
          {onRemove && (
            <button
              type="button"
              onClick={() => onRemove(m.ad)}
              className="ml-0.5 p-0.5 rounded hover:bg-rose-200/70 text-rose-700 transition"
              title="Kaldır"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </span>
      ))}
    </div>
  );
}

export function toAlerjikIlac(med) {
  return { ad: String(med?.ad || '').trim(), etkenMadde: med?.etkenMadde || '', atcKodu: med?.atcKodu || '' };
}

// Etken madde araması sonucundan alerji kaydı üretir (alerji etken madde üzerinden tutulur)
export function toAlerjikFromSubstance(item) {
  if (item?.custom) {
    const t = String(item.ad || item.trAd || '').trim();
    return { ad: t, etkenMadde: t, atcKodu: '' };
  }
  const trAd = String(item?.trAd || item?.ad || '').trim();
  let ad = trAd;
  if (item?.eslesenMarka && !foldTr(trAd).includes(foldTr(item.eslesenMarka))) {
    ad = `${trAd} (${item.eslesenMarka})`;
  }
  return { ad, etkenMadde: item?.etkenMadde || trAd, atcKodu: item?.atcKodu || '' };
}

// "Alerjisi Olan İlaçlar" alanı: etken madde bazlı TİTCK araması (marka veya etken madde) + serbest ekleme
export function AlerjikIlacSecici({ value = [], onChange, compact = false }) {
  const add = (med) => {
    const item = toAlerjikFromSubstance(med);
    const key = normalizeIlacAdi(item.ad);
    if (!key) return;
    const existing = value.find((x) => isSameSubstance(x, item));
    if (existing) onChange(value.filter((x) => x !== existing));
    else onChange([...value, item]);
  };
  const isSelected = (med) => {
    const item = toAlerjikFromSubstance(med);
    return value.some((x) => isSameSubstance(x, item));
  };
  const remove = (ad) => {
    const key = normalizeIlacAdi(ad);
    onChange(value.filter((x) => normalizeIlacAdi(x.ad) !== key));
  };
  return (
    <div className={`rounded-xl border border-rose-200 bg-rose-50/40 ${compact ? 'p-3' : 'p-3.5'} space-y-2.5`}>
      <div>
        <span className="flex items-center gap-1.5 text-base font-bold text-rose-900">
          <ShieldAlert className="w-4 h-4" />
          Alerjisi Olan İlaçlar
        </span>
        <span className="block text-xs sm:text-sm text-rose-800/80">
          İlaç markası veya etken madde ile arayın; alerji etken madde üzerinden kaydedilir ve aynı etkenli tüm ilaçlarda uyarı verilir.
        </span>
      </div>
      <TitckEtkenArama
        onSelect={add}
        isSelected={isSelected}
        placeholder="Etken madde veya ilaç markası ara (örn: Apranax, Naproksen, Favipiravir, Augmentin)..."
        allowFreeAdd
        compact
      />
      {value.length > 0 ? (
        <AlerjikIlacEtiketleri ilaclar={value} onRemove={remove} />
      ) : (
        <span className="block text-xs text-rose-700/70">Kayıtlı ilaç alerjisi yok.</span>
      )}
    </div>
  );
}

export function UyariListesi({ uyarilar = [] }) {
  if (!uyarilar.length) return null;
  return (
    <ul className="space-y-1.5">
      {uyarilar.map((u, idx) => (
        <li
          key={`${u.mesaj}-${idx}`}
          className={`flex items-start gap-2 text-xs sm:text-sm font-semibold rounded-lg px-2.5 py-1.5 border ${
            u.seviye === 'tehlike'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {u.seviye === 'tehlike' ? (
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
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
    saglik?.alerjikIlaclar?.length > 0 ||
    saglik?.not;
  if (!hasInfo && uyarilar.length === 0) return null;
  return (
    <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3 space-y-2">
      <div className="flex items-center gap-1.5 text-sm font-bold text-rose-900">
        <HeartPulse className="w-4 h-4" />
        {title}
      </div>
      <BulasiciUyariBanner etiketler={saglik?.etiketler || []} compact />
      <SaglikEtiketleri etiketler={(saglik?.etiketler || []).filter((t) => !isBulasiciEtiket(t))} />
      {saglik?.alerjikIlaclar?.length > 0 && (
        <div className="space-y-1">
          <span className="block text-xs font-bold uppercase tracking-wide text-rose-800">
            Alerjisi Olan İlaçlar
          </span>
          <AlerjikIlacEtiketleri ilaclar={saglik.alerjikIlaclar} size="sm" />
        </div>
      )}
      {saglik?.kullandigiIlaclar?.length > 0 && (
        <div className="space-y-1">
          <span className="block text-xs font-bold uppercase tracking-wide text-indigo-800">
            Kullandığı İlaçlar
          </span>
          <KronikIlacEtiketleri ilaclar={saglik.kullandigiIlaclar} size="sm" />
        </div>
      )}
      {saglik?.not && <p className="text-xs sm:text-sm text-slate-700 whitespace-pre-wrap">{saglik.not}</p>}
      <UyariListesi uyarilar={uyarilar} />
    </div>
  );
}

export function IslemSaglikUyarisi({ hasta, islem }) {
  const saglik = useHastaSaglik(hasta);
  const uyarilar = getIslemUyarilari(saglik.etiketler, islem, saglik.kullandigiIlaclar, saglik.alerjikIlaclar);
  return <SaglikKutusu saglik={saglik} uyarilar={uyarilar} />;
}

export function SaglikModal({ open, hasta, initial, onClose, onSaved, showToast }) {
  const [etiketler, setEtiketler] = useState([]);
  const [kullandigiIlaclar, setKullandigiIlaclar] = useState([]);
  const [alerjikIlaclar, setAlerjikIlaclar] = useState([]);
  const [not, setNot] = useState('');
  const [saving, setSaving] = useState(false);
  const [ozelHastalik, setOzelHastalik] = useState('');

  useEffect(() => {
    if (!open) return;
    setOzelHastalik('');
    setEtiketler(initial?.etiketler || []);
    setKullandigiIlaclar(initial?.kullandigiIlaclar || []);
    setAlerjikIlaclar(initial?.alerjikIlaclar || []);
    setNot(initial?.not || '');
  }, [open, initial]);

  const selectedMedNames = useMemo(
    () => new Set(kullandigiIlaclar.map((m) => normalizeIlacAdi(m.ad))),
    [kullandigiIlaclar]
  );

  if (!open) return null;

  const toggleTag = (t) =>
    setEtiketler((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  const ozelEtiketler = etiketler.filter((t) => !TUM_SAGLIK_ETIKETLERI.includes(t));
  const addOzelHastalik = () => {
    const t = ozelHastalik.trim();
    if (!t) return;
    setEtiketler((prev) =>
      prev.some((x) => x.toLocaleLowerCase('tr-TR') === t.toLocaleLowerCase('tr-TR')) ? prev : [...prev, t]
    );
    setOzelHastalik('');
  };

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
      const res = await saveHastaSaglik(hasta, { etiketler, kullandigiIlaclar, alerjikIlaclar, not });
      showToast?.('Sağlık bilgileri kaydedildi.', 'success');
      onSaved?.(res);
    } catch (err) {
      showToast?.(err?.message || 'Kaydedilemedi.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-2.5">
      <div className="bg-white w-[98vw] max-w-[2200px] h-[95vh] flex flex-col overflow-hidden rounded-2xl shadow-2xl border border-slate-200">
        <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-200 bg-gradient-to-r from-teal-50/80 via-white to-white">
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Sağlık Bilgileri &amp; Kullandığı İlaçlar
            </h3>
            <p className="text-sm text-slate-600 font-medium truncate">{hasta}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Kapat"
            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-3 sm:py-4 space-y-4">
          {/* Kullandığı Düzenli / Kronik İlaçlar (TİTCK 8.000+ İlaç Araması) */}
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-3">
            <div>
              <span className="block text-base font-bold text-indigo-950">
                Hastanın Kullandığı Düzenli İlaçlar (TİTCK Ulusal İlaç Kataloğu)
              </span>
              <span className="block text-xs sm:text-sm text-indigo-800/80">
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
              <span className="block text-xs font-bold uppercase tracking-wide text-slate-600 mb-1.5">
                Sık Karşılaşılan Sistemik İlaçlar (Tek Tıkla Ekle)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {HIZLI_KRONIK_ILACLAR.map((m) => {
                  const active = selectedMedNames.has(normalizeIlacAdi(m.ad));
                  return (
                    <button
                      key={m.ad}
                      type="button"
                      onClick={() => addChronicMed(m)}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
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
              <div className="pt-2 border-t border-indigo-200/70 space-y-1.5">
                <span className="block text-xs sm:text-sm font-bold text-indigo-950">
                  Eklenen İlaçlar ({kullandigiIlaclar.length})
                </span>
                <KronikIlacEtiketleri ilaclar={kullandigiIlaclar} onRemove={removeChronicMed} />
              </div>
            )}
          </div>

          <AlerjikIlacSecici value={alerjikIlaclar} onChange={setAlerjikIlaclar} />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {SAGLIK_GRUPLARI.map((g) => {
              const bulasiciGrup = g.etiketler.every((t) => BULASICI_ETIKETLERI.has(t));
              const sistemikGrup = g.baslik === 'Sistemik Hastalıklar';
              return (
                <div
                  key={g.baslik}
                  className={`rounded-xl border p-3.5 ${
                    bulasiciGrup ? 'border-red-300 bg-red-50/60' : 'border-slate-200 bg-slate-50/50'
                  }`}
                >
                  <span
                    className={`flex items-center gap-1.5 text-base font-bold mb-2 ${
                      bulasiciGrup ? 'text-red-800' : 'text-slate-800'
                    }`}
                  >
                    {bulasiciGrup && <ShieldAlert className="w-4 h-4" />}
                    {g.baslik}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {g.etiketler.map((t) => {
                      const active = etiketler.includes(t);
                      const alerji = ALERJI_ETIKETLERI.has(t);
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => toggleTag(t)}
                          className={`py-1.5 px-3 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                            active
                              ? bulasiciGrup
                                ? 'border-red-600 bg-red-600 text-white'
                                : alerji
                                  ? 'border-rose-600 bg-rose-600 text-white'
                                  : 'border-amber-500 bg-amber-500 text-white'
                              : bulasiciGrup
                                ? 'border-red-200 bg-white text-red-800 hover:border-red-400'
                                : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                          }`}
                        >
                          {active ? '✓ ' : ''}
                          {t}
                        </button>
                      );
                    })}
                  </div>
                  {sistemikGrup && (
                    <div className="mt-3 pt-3 border-t border-slate-200 space-y-2">
                      <span className="block text-xs font-bold uppercase tracking-wide text-slate-600">
                        Listede yok mu? Özel hastalık ekle
                      </span>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={ozelHastalik}
                          onChange={(e) => setOzelHastalik(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addOzelHastalik();
                            }
                          }}
                          placeholder="Örn: Romatoid artrit, Tiroid hastalığı..."
                          className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-teal-500"
                        />
                        <button
                          type="button"
                          onClick={addOzelHastalik}
                          disabled={!ozelHastalik.trim()}
                          className="shrink-0 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold transition"
                        >
                          + Hastalık Ekle
                        </button>
                      </div>
                      {ozelEtiketler.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {ozelEtiketler.map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => toggleTag(t)}
                              title="Kaldır"
                              className={`inline-flex items-center gap-1 py-1 px-2.5 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                                isBulasiciEtiket(t)
                                  ? 'border-red-600 bg-red-600 text-white hover:bg-red-700'
                                  : 'border-amber-500 bg-amber-500 text-white hover:bg-amber-600'
                              }`}
                            >
                              {t}
                              <X className="w-3.5 h-3.5" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <label className="block">
            <span className="block text-sm font-semibold text-slate-600 mb-1">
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
        </div>

        <div className="shrink-0 px-3 sm:px-6 py-3 border-t border-slate-200 bg-slate-50/50 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 text-sm sm:text-base font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
          >
            Vazgeç
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-5 py-2.5 text-sm sm:text-base font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-xl transition"
          >
            Kaydet
          </button>
        </div>
      </div>
    </div>
  );
}
