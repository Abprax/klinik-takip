import { useEffect, useMemo, useRef, useState } from 'react';
import { Baby, ChevronDown, ChevronUp, Copy, Database, Pill, Search, ShieldAlert, Trash2, X } from 'lucide-react';
import { getPatientProfileByName } from '../lib/api';
import {
  DIS_ILAC_KATEGORILERI,
  KULLANIM_SECENEKLERI,
  NEDEN_SECENEKLERI,
  SISTEMIK_ILAC_KATEGORILERI,
  formatReceteText,
  getIlacGrubu,
  normalizeIlacAdi,
  normalizeIlacKategori,
  toReceteItem,
} from '../lib/receteData';
import { formatDateTR, formatDoctorName, toIsoDateLocal } from '../lib/utils';
import { getIlacUyarilari, getPatientAgeYears, getReceteGenelUyarilari } from '../lib/saglikUyari';
import AutocompleteInput from './AutocompleteInput';
import CocukDozuPanel from './CocukDozuPanel';
import DoctorSelect from './DoctorSelect';
import { SaglikKutusu, UyariListesi, useHastaSaglik } from './SaglikUyari';
import TitckIlacArama from './TitckIlacArama';

const inputCls =
  'w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-500 outline-none';
const smallInputBase =
  'rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-teal-500 outline-none';
const smallInputCls = `w-full ${smallInputBase}`;

function chipCls(active, size = 'md') {
  const pad = size === 'sm' ? 'py-1 px-2.5 text-xs' : 'py-1.5 px-3 text-xs sm:text-sm';
  return `${pad} rounded-lg border font-semibold transition ${
    active
      ? 'border-teal-600 bg-teal-600 text-white shadow-sm'
      : 'border-slate-300 bg-white text-slate-700 hover:border-teal-400'
  }`;
}

function SectionLabel({ children, hint }) {
  return (
    <span className="block text-sm font-semibold text-slate-600 mb-1">
      {children}
      {hint && <span className="font-normal text-slate-500"> {hint}</span>}
    </span>
  );
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }
}

export function printReceteDocument({ text = '', hasta = '', doktorAdi = '', tarihLabel = '', neden = '' }) {
  const w = window.open('', '_blank', 'width=720,height=860');
  if (!w) return false;
  const doc = w.document;
  doc.open();
  doc.write('<!doctype html><html><head><meta charset="utf-8"><title></title></head><body></body></html>');
  doc.close();
  doc.title = `Reçete - ${hasta || ''}`;

  const style = doc.createElement('style');
  style.textContent = `
    @page { size: A5; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; margin: 0; padding: 24px; line-height: 1.55; font-size: 13px; }
    .top { border-bottom: 2px solid #0f766e; padding-bottom: 10px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
    .top h1 { margin: 0; font-size: 17px; color: #0f766e; letter-spacing: 0.4px; }
    .top .sub { font-size: 11px; color: #475569; margin-top: 2px; }
    .top .date { font-size: 12px; font-weight: 600; color: #334155; }
    .box { border: 1px solid #cbd5e1; border-radius: 10px; padding: 16px; background: #fff; white-space: pre-wrap; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 13px; min-height: 260px; }
    .foot { margin-top: 28px; display: flex; justify-content: flex-end; }
    .sign { text-align: center; min-width: 190px; border-top: 1px solid #94a3b8; padding-top: 6px; font-size: 12px; color: #334155; }
  `;
  doc.head.appendChild(style);

  const top = doc.createElement('div');
  top.className = 'top';
  const left = doc.createElement('div');
  const h1 = doc.createElement('h1');
  h1.textContent = 'REÇETE / İLAÇ BİLGİ FORMU';
  const sub = doc.createElement('div');
  sub.className = 'sub';
  sub.textContent = [doktorAdi, neden].filter(Boolean).join(' · ') || 'Diş Hekimliği Kliniği';
  left.append(h1, sub);
  const dateDiv = doc.createElement('div');
  dateDiv.className = 'date';
  dateDiv.textContent = tarihLabel || '';
  top.append(left, dateDiv);

  const box = doc.createElement('div');
  box.className = 'box';
  box.textContent = text;

  const foot = doc.createElement('div');
  foot.className = 'foot';
  const sign = doc.createElement('div');
  sign.className = 'sign';
  sign.textContent = doktorAdi ? `${doktorAdi}\nKaşe / İmza` : 'Hekim Kaşe / İmza';
  sign.style.whiteSpace = 'pre-line';
  foot.appendChild(sign);

  doc.body.append(top, box, foot);
  w.focus();
  w.print();
  return true;
}

function IlacPicker({ ilaclar, selectedNames, onToggle, isRisky = () => false }) {
  const [sourceTab, setSourceTab] = useState('dis');
  const [query, setQuery] = useState('');
  const [kategori, setKategori] = useState('');

  const groupIlaclar = useMemo(
    () =>
      ilaclar.filter((i) =>
        sourceTab === 'sistemik' ? getIlacGrubu(i.kategori) === 'sistemik' : getIlacGrubu(i.kategori) === 'dis'
      ),
    [ilaclar, sourceTab]
  );

  const kategoriler = useMemo(() => {
    const base = sourceTab === 'sistemik' ? SISTEMIK_ILAC_KATEGORILERI : DIS_ILAC_KATEGORILERI;
    const present = new Set(groupIlaclar.map((i) => normalizeIlacKategori(i.kategori)));
    const ordered = base.filter((k) => present.has(k));
    const extras = [...present].filter((k) => !base.includes(k)).sort((a, b) => a.localeCompare(b, 'tr'));
    return [...ordered, ...extras];
  }, [groupIlaclar, sourceTab]);

  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return groupIlaclar
      .filter((i) => !kategori || normalizeIlacKategori(i.kategori) === kategori)
      .filter(
        (i) =>
          !q ||
          `${i.ad} ${i.etkenMadde} ${i.kategori} ${i.atcKodu || ''}`.toLocaleLowerCase('tr-TR').includes(q)
      )
      .sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
  }, [groupIlaclar, query, kategori]);

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={() => {
            setSourceTab('dis');
            setKategori('');
          }}
          className={`py-2 px-2.5 rounded-lg text-xs sm:text-sm font-bold border transition flex items-center justify-center gap-1.5 ${
            sourceTab === 'dis'
              ? 'border-teal-600 bg-teal-600 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300'
          }`}
        >
          <Pill className="w-4 h-4" />
          Diş İlaçları
        </button>
        <button
          type="button"
          onClick={() => {
            setSourceTab('titck');
            setKategori('');
          }}
          className={`py-2 px-2.5 rounded-lg text-xs sm:text-sm font-bold border transition flex items-center justify-center gap-1.5 ${
            sourceTab === 'titck'
              ? 'border-sky-600 bg-sky-600 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300'
          }`}
        >
          <Database className="w-4 h-4" />
          TİTCK (8.000+)
        </button>
        <button
          type="button"
          onClick={() => {
            setSourceTab('sistemik');
            setKategori('');
          }}
          className={`py-2 px-2.5 rounded-lg text-xs sm:text-sm font-bold border transition flex items-center justify-center gap-1.5 ${
            sourceTab === 'sistemik'
              ? 'border-indigo-600 bg-indigo-600 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
          }`}
        >
          Sistemik Liste
        </button>
      </div>

      {sourceTab === 'titck' ? (
        <TitckIlacArama
          onSelect={(item) =>
            onToggle({
              ad: item.ad,
              etkenMadde: item.etkenMadde,
              atcKodu: item.atcKodu,
              barkod: item.barkod,
              form: item.form,
              kategori: item.kategori,
              adet: 1,
              kullanim: '2x1',
              aciklama: '',
            })
          }
          selectedNames={selectedNames}
          placeholder="Sağlık Bakanlığı TİTCK listesinde herhangi bir ilaç veya etken madde ara..."
          allowFreeAdd
          compact
          isRisky={isRisky}
        />
      ) : groupIlaclar.length === 0 ? (
        <p className="text-xs sm:text-sm text-slate-600 bg-white rounded-xl p-3 border border-slate-200">
          Bu grupta kayıtlı ilaç yok. TİTCK (8.000+) sekmesinden doğrudan ekleyebilir veya İlaçlar sekmesinden hazır listeyi yükleyebilirsiniz.
        </p>
      ) : (
        <>
          <div className="relative">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="İlaç ya da etken madde ara..."
              className={`${inputCls} pl-9`}
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setKategori('')} className={chipCls(!kategori, 'sm')}>
              Tümü ({groupIlaclar.length})
            </button>
            {kategoriler.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKategori(kategori === k ? '' : k)}
                className={chipCls(kategori === k, 'sm')}
              >
                {k}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-[16rem] overflow-y-auto pr-1">
            {visible.length === 0 ? (
              <span className="text-xs sm:text-sm text-slate-500">Eşleşen ilaç yok.</span>
            ) : (
              visible.slice(0, 80).map((i) => {
                const active = selectedNames.has(normalizeIlacAdi(i.ad));
                const risky = isRisky(i);
                return (
                  <button
                    key={i.id || i.ad}
                    type="button"
                    onClick={() => onToggle(i)}
                    className={
                      risky && !active
                        ? 'py-1.5 px-3 text-xs sm:text-sm rounded-lg border font-semibold transition border-rose-400 bg-rose-50 text-rose-700 hover:border-rose-500'
                        : chipCls(active)
                    }
                  >
                    {active ? '✓ ' : risky ? '⚠ ' : '+ '}
                    {i.ad}
                  </button>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}

function ItemEditor({ item, index, total, uyarilar = [], onChange, onRemove, onMove }) {
  const tehlike = uyarilar.some((u) => u.seviye === 'tehlike');
  return (
    <div
      className={`rounded-xl border bg-white p-3 space-y-2.5 ${
        tehlike ? 'border-rose-400 ring-1 ring-rose-300' : 'border-slate-200'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm sm:text-[0.9375rem] font-bold text-slate-900">
            {index + 1}. {item.ad}
          </p>
          {(item.etkenMadde || item.form || item.atcKodu) && (
            <p className="text-xs text-slate-600">
              {[item.etkenMadde, item.form, item.atcKodu ? `ATC: ${item.atcKodu}` : ''].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            title="Yukarı Taşı"
            className="p-1.5 rounded-lg text-slate-400 hover:text-teal-700 hover:bg-teal-50 disabled:opacity-30 transition"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            title="Aşağı Taşı"
            className="p-1.5 rounded-lg text-slate-400 hover:text-teal-700 hover:bg-teal-50 disabled:opacity-30 transition"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            title="İlacı Kaldır"
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-[5.5rem_1fr] gap-2.5 items-start">
        <label className="block">
          <span className="block text-xs sm:text-sm font-semibold text-slate-600 mb-1">Kutu</span>
          <input
            type="number"
            min={1}
            value={item.adet}
            onChange={(e) => onChange({ adet: e.target.value })}
            onBlur={() => onChange({ adet: Math.max(1, Number.parseInt(item.adet, 10) || 1) })}
            className={smallInputCls}
          />
        </label>
        <div>
          <span className="block text-xs sm:text-sm font-semibold text-slate-600 mb-1">Kullanım</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {KULLANIM_SECENEKLERI.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => onChange({ kullanim: k })}
                className={chipCls(item.kullanim === k, 'sm')}
              >
                {k}
              </button>
            ))}
            <input
              type="text"
              value={KULLANIM_SECENEKLERI.includes(item.kullanim) ? '' : item.kullanim}
              onChange={(e) => onChange({ kullanim: e.target.value })}
              placeholder="Diğer (örn: 2x5 ml)"
              className={`w-36 ${smallInputBase}`}
            />
          </div>
        </div>
      </div>

      <UyariListesi uyarilar={uyarilar} />

      <label className="block">
        <span className="block text-xs sm:text-sm font-semibold text-slate-600 mb-1">
          Açıklama (süre, aç / tok vb.)
        </span>
        <input
          type="text"
          value={item.aciklama}
          onChange={(e) => onChange({ aciklama: e.target.value })}
          className={smallInputCls}
        />
      </label>
    </div>
  );
}

export default function ReceteFormModal({
  open,
  mode = 'recete',
  initial,
  doctors = [],
  patients = [],
  ilaclar = [],
  presetler = [],
  onClose,
  onSubmit,
}) {
  const isPreset = mode === 'preset';
  const [tarih, setTarih] = useState('');
  const [hasta, setHasta] = useState('');
  const [doktorId, setDoktorId] = useState('');
  const [neden, setNeden] = useState('');
  const [ad, setAd] = useState('');
  const [aciklama, setAciklama] = useState('');
  const [items, setItems] = useState([]);
  const [not, setNot] = useState('');
  const [error, setError] = useState('');
  const [copyState, setCopyState] = useState('');
  const [showCocuk, setShowCocuk] = useState(false);
  const [patientProfile, setPatientProfile] = useState(null);
  const [dangerConfirmed, setDangerConfirmed] = useState(false);
  const saglik = useHastaSaglik(hasta, { enabled: open && !isPreset });

  const doctorsRef = useRef(doctors);
  doctorsRef.current = doctors;

  // Sadece open veya initial değişince formu başlat (arka planda doctors güncellenirse form sıfırlanmaz!)
  useEffect(() => {
    if (!open) return;
    const init = initial || {};
    setTarih(init.tarih || toIsoDateLocal(new Date()));
    setHasta(init.hasta || '');
    setDoktorId(init.doktorId || doctorsRef.current.find((d) => d.aktif !== false)?.id || '');
    setNeden(init.neden || '');
    setAd(init.ad || '');
    setAciklama(init.aciklama || '');
    setItems((init.ilaclar || []).map(toReceteItem));
    setNot(init.not || '');
    setError('');
    setCopyState('');
    setShowCocuk(false);
    setDangerConfirmed(false);
  }, [open, initial]);

  useEffect(() => {
    if (!open || isPreset) {
      setPatientProfile(null);
      return undefined;
    }
    const name = String(hasta || '').trim();
    if (!name) {
      setPatientProfile(null);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const profile = await getPatientProfileByName(name).catch(() => null);
      if (!cancelled) setPatientProfile(profile);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, isPreset, hasta]);

  const patientAge = useMemo(() => getPatientAgeYears(patientProfile?.dogumTarihi), [patientProfile]);

  const selectedNames = useMemo(
    () => new Set(items.map((i) => normalizeIlacAdi(i.ad))),
    [items]
  );

  const selectedDocObj = useMemo(
    () => doctors.find((d) => d.id === doktorId) || null,
    [doctors, doktorId]
  );

  const previewText = useMemo(
    () =>
      formatReceteText({
        hasta: hasta.trim(),
        tcNo: patientProfile?.tcNo || '',
        dogumTarihi: patientProfile?.dogumTarihi ? formatDateTR(patientProfile.dogumTarihi) : '',
        doktorAdi: selectedDocObj ? formatDoctorName(selectedDocObj) : '',
        tarihLabel: tarih ? formatDateTR(tarih) : '',
        neden: neden.trim(),
        items,
        not: not.trim(),
      }),
    [hasta, patientProfile, selectedDocObj, tarih, neden, items, not]
  );

  if (!open) return null;

  const ilacUyarilari = (item) =>
    isPreset
      ? []
      : getIlacUyarilari(saglik.etiketler, item, {
          kullandigiIlaclar: saglik.kullandigiIlaclar,
          alerjikIlaclar: saglik.alerjikIlaclar,
          yas: patientAge,
        });
  const genelUyarilar = isPreset ? [] : getReceteGenelUyarilari(items);
  const isRisky = (ilac) => ilacUyarilari(ilac).some((u) => u.seviye === 'tehlike');
  const hasDanger =
    !isPreset &&
    (items.some((it) => ilacUyarilari(it).some((u) => u.seviye === 'tehlike')) ||
      genelUyarilar.some((u) => u.seviye === 'tehlike'));

  const addCocukDozu = (row) => {
    setItems((prev) => [
      ...prev.filter((i) => normalizeIlacAdi(i.ad) !== normalizeIlacAdi(row.ad)),
      toReceteItem(row),
    ]);
    setError('');
    setDangerConfirmed(false);
  };

  const toggleIlac = (ilac) => {
    const key = normalizeIlacAdi(ilac.ad);
    setItems((prev) =>
      prev.some((i) => normalizeIlacAdi(i.ad) === key)
        ? prev.filter((i) => normalizeIlacAdi(i.ad) !== key)
        : [...prev, toReceteItem({ ...ilac, ilacId: ilac.id })]
    );
    setError('');
    setDangerConfirmed(false);
  };

  const applyPreset = (preset) => {
    setItems((prev) => {
      const have = new Set(prev.map((i) => normalizeIlacAdi(i.ad)));
      const extra = preset.ilaclar.filter((i) => !have.has(normalizeIlacAdi(i.ad))).map(toReceteItem);
      return [...prev, ...extra];
    });
    if (!neden.trim() && preset.aciklama) setNeden(preset.aciklama);
    setError('');
    setDangerConfirmed(false);
  };

  const updateItem = (idx, patch) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  const moveItem = (idx, dir) =>
    setItems((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });

  const handleCopy = async () => {
    const ok = await copyText(previewText);
    setCopyState(ok ? 'Kopyalandı' : 'Kopyalanamadı');
    setTimeout(() => setCopyState(''), 2000);
  };

  const handleSubmit = () => {
    const cleanItems = items.map(toReceteItem).filter((i) => i.ad);
    if (isPreset) {
      if (!ad.trim()) return setError('Preset adını yazınız.');
      if (cleanItems.length === 0) return setError('Presete en az bir ilaç ekleyin.');
      onSubmit({ ad: ad.trim(), aciklama: aciklama.trim(), ilaclar: cleanItems });
      return;
    }
    if (!tarih) return setError('Reçete tarihini seçiniz.');
    if (!hasta.trim()) return setError('Hastayı seçiniz.');
    if (cleanItems.length === 0) return setError('Reçeteye en az bir ilaç ekleyin.');
    if (hasDanger && !dangerConfirmed) {
      return setError('Reçetede kritik sağlık/etkileşim uyarısı bulunuyor. Devam etmek için aşağıdaki onay kutusunu işaretleyin.');
    }
    onSubmit({
      tarih,
      hasta: hasta.trim(),
      doktorId,
      neden: neden.trim(),
      ilaclar: cleanItems,
      not: not.trim(),
    });
  };

  const title = isPreset
    ? initial?.id
      ? 'Preseti Düzenle'
      : 'Yeni Preset'
    : initial?.id
    ? 'Reçeteyi Düzenle'
    : 'Yeni Reçete';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-2.5">
      <div className="bg-white w-[98vw] max-w-[2200px] h-[95vh] flex flex-col overflow-hidden rounded-2xl shadow-2xl border border-slate-200">
        <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-200 bg-gradient-to-r from-teal-50/80 via-white to-white">
          <h3 className="text-lg sm:text-xl font-extrabold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            title="Kapat"
            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-3 sm:py-4">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 xl:gap-6 items-start">
            {/* Sol Sütun: Hasta / Preset Bilgileri, Tanı, Presetler ve İlaç Seçici */}
            <div className="space-y-3.5">
              {isPreset ? (
                <div className="grid gap-3">
                  <label className="block">
                    <SectionLabel>Preset Adı</SectionLabel>
                    <input
                      type="text"
                      value={ad}
                      onChange={(e) => setAd(e.target.value)}
                      placeholder="Örn: Üçlü Kuvvet"
                      className={inputCls}
                    />
                  </label>
                  <label className="block">
                    <SectionLabel hint="(opsiyonel)">Açıklama</SectionLabel>
                    <input
                      type="text"
                      value={aciklama}
                      onChange={(e) => setAciklama(e.target.value)}
                      placeholder="Örn: İmplant cerrahisi sonrası"
                      className={inputCls}
                    />
                  </label>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <label className="block">
                      <SectionLabel>Tarih</SectionLabel>
                      <input
                        type="date"
                        value={tarih}
                        onChange={(e) => setTarih(e.target.value)}
                        className={inputCls}
                      />
                    </label>
                    <div>
                      <SectionLabel>Hasta</SectionLabel>
                      <AutocompleteInput
                        value={hasta}
                        onChange={setHasta}
                        options={patients}
                        placeholder="Hasta adı..."
                        className={inputCls}
                      />
                    </div>
                    <DoctorSelect
                      id="receteDoctor"
                      label="Yazan Hekim"
                      value={doktorId}
                      onChange={setDoktorId}
                      doctors={doctors}
                    />
                  </div>

                  {patientAge !== null && patientAge < 16 && (
                    <div className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-sky-900">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <Baby className="w-4 h-4 text-sky-600" />
                        Çocuk hasta ({patientAge} yaş) — pediatrik doz hesaplayıcı kullanmanız önerilir.
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowCocuk(true)}
                        className="px-3 py-1 rounded-lg bg-sky-600 text-white text-xs sm:text-sm font-semibold hover:bg-sky-700 transition"
                      >
                        Çocuk Dozu Aç
                      </button>
                    </div>
                  )}

                  <SaglikKutusu saglik={saglik} />

                  <div>
                    <SectionLabel>Veriliş Nedeni</SectionLabel>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {NEDEN_SECENEKLERI.map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setNeden(neden === n ? '' : n)}
                          className={chipCls(neden === n, 'sm')}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={neden}
                      onChange={(e) => setNeden(e.target.value)}
                      placeholder="Listede yoksa yazın..."
                      className={inputCls}
                    />
                  </div>

                  {presetler.length > 0 && (
                    <div>
                      <SectionLabel hint="(ilaçları reçeteye ekler)">Preset</SectionLabel>
                      <div className="flex flex-wrap gap-1.5">
                        {presetler.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => applyPreset(p)}
                            className="py-1.5 px-3 rounded-lg border border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100 text-xs sm:text-sm font-semibold transition"
                          >
                            {p.ad} <span className="ml-1 text-violet-500">({p.ilaclar.length})</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              <div>
                <SectionLabel hint="(dokununca eklenir, tekrar dokununca çıkar)">İlaç Ekle</SectionLabel>
                <IlacPicker
                  ilaclar={ilaclar}
                  selectedNames={selectedNames}
                  onToggle={toggleIlac}
                  isRisky={isRisky}
                />
                {!isPreset && (
                  <div className="mt-2.5 space-y-2">
                    <button
                      type="button"
                      onClick={() => setShowCocuk((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                        showCocuk
                          ? 'border-sky-600 bg-sky-600 text-white'
                          : 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
                      }`}
                    >
                      <Baby className="w-4 h-4" />
                      Çocuk dozu hesapla
                    </button>
                    {showCocuk && <CocukDozuPanel onAdd={addCocukDozu} />}
                  </div>
                )}
              </div>
            </div>

            {/* Sağ Sütun: Seçilen İlaçlar, Not, Önizleme ve Onay */}
            <div className="space-y-3.5">
              <div className="space-y-2">
                <SectionLabel>
                  {isPreset ? 'Presetteki İlaçlar' : 'Reçetedeki İlaçlar'} ({items.length})
                </SectionLabel>
                {items.length === 0 ? (
                  <p className="text-xs sm:text-sm text-slate-500 border border-dashed border-slate-300 rounded-xl p-5 text-center">
                    Henüz ilaç eklenmedi. Sol taraftan ilaç veya preset seçebilirsiniz.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {items.map((item, idx) => (
                      <ItemEditor
                        key={item.ad || idx}
                        item={item}
                        index={idx}
                        total={items.length}
                        uyarilar={ilacUyarilari(item)}
                        onChange={(patch) => updateItem(idx, patch)}
                        onRemove={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                        onMove={(dir) => moveItem(idx, dir)}
                      />
                    ))}
                  </div>
                )}
                <UyariListesi uyarilar={genelUyarilar} />
              </div>

              {!isPreset && (
                <>
                  <label className="block">
                    <SectionLabel hint="(opsiyonel)">Not</SectionLabel>
                    <textarea
                      rows={2}
                      value={not}
                      onChange={(e) => setNot(e.target.value)}
                      placeholder="Örn: Penisilin alerjisi sorgulandı, yok"
                      className={`${inputCls} resize-y`}
                    />
                  </label>

                  {items.length > 0 && (
                    <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-teal-900">Reçete Önizleme</span>
                        <button
                          type="button"
                          onClick={handleCopy}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-teal-300 text-teal-800 hover:bg-teal-100 text-xs sm:text-sm font-semibold transition"
                        >
                          <Copy className="w-4 h-4" />
                          {copyState || 'Kopyala'}
                        </button>
                      </div>
                      <pre className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap font-mono leading-relaxed">
                        {previewText}
                      </pre>
                    </div>
                  )}
                </>
              )}

              {hasDanger && (
                <label className="flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs sm:text-sm text-rose-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dangerConfirmed}
                    onChange={(e) => {
                      setDangerConfirmed(e.target.checked);
                      if (e.target.checked) setError('');
                    }}
                    className="mt-0.5 w-4 h-4 rounded text-rose-600 shrink-0"
                  />
                  <span className="font-semibold inline-flex items-start gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    Yukarıdaki kritik alerji / etkileşim uyarılarını inceledim; klinik sorumluluk dahilinde reçeteyi kaydetmeyi onaylıyorum.
                  </span>
                </label>
              )}

              {error && (
                <p className="text-sm font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
                  {error}
                </p>
              )}
            </div>
          </div>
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
            onClick={handleSubmit}
            className="px-5 py-2.5 text-sm sm:text-base font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition"
          >
            {isPreset ? 'Preseti Kaydet' : 'Reçeteyi Kaydet'}
          </button>
        </div>
      </div>
    </div>
  );
}
