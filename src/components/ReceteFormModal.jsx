import { useEffect, useMemo, useState } from 'react';
import { Baby, ChevronDown, ChevronUp, Copy, Search, Trash2, X } from 'lucide-react';
import {
  KULLANIM_SECENEKLERI,
  NEDEN_SECENEKLERI,
  formatReceteText,
  normalizeIlacAdi,
  toReceteItem,
} from '../lib/receteData';
import { formatDateTR, formatDoctorName, toIsoDateLocal } from '../lib/utils';
import { getIlacUyarilari, getReceteGenelUyarilari } from '../lib/saglikUyari';
import AutocompleteInput from './AutocompleteInput';
import CocukDozuPanel from './CocukDozuPanel';
import DoctorSelect from './DoctorSelect';
import { SaglikKutusu, UyariListesi, useHastaSaglik } from './SaglikUyari';

const inputCls =
  'w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-500 outline-none';
const smallInputBase =
  'rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 outline-none';
const smallInputCls = `w-full ${smallInputBase}`;

function chipCls(active, size = 'md') {
  const pad = size === 'sm' ? 'py-1 px-2 text-[11px]' : 'py-1.5 px-2.5 text-xs';
  return `${pad} rounded-lg border font-semibold transition ${
    active
      ? 'border-teal-600 bg-teal-600 text-white shadow-sm'
      : 'border-slate-300 bg-white text-slate-700 hover:border-teal-400'
  }`;
}

function SectionLabel({ children, hint }) {
  return (
    <span className="block text-xs font-bold text-slate-800 mb-1.5">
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

function IlacPicker({ ilaclar, selectedNames, onToggle, isRisky = () => false }) {
  const [query, setQuery] = useState('');
  const [kategori, setKategori] = useState('');

  const kategoriler = useMemo(
    () => [...new Set(ilaclar.map((i) => i.kategori).filter(Boolean))],
    [ilaclar]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    return ilaclar
      .filter((i) => !kategori || i.kategori === kategori)
      .filter(
        (i) =>
          !q ||
          `${i.ad} ${i.etkenMadde} ${i.kategori}`.toLocaleLowerCase('tr-TR').includes(q)
      )
      .sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
  }, [ilaclar, query, kategori]);

  if (ilaclar.length === 0) {
    return (
      <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3">
        İlaç listesi boş. Reçete sekmesindeki İlaçlar bölümünden ilaç ekleyin.
      </p>
    );
  }

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-2.5">
      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="İlaç ya da etken madde ara..."
          className={`${smallInputCls} pl-7`}
        />
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2" />
      </div>
      <div className="flex flex-wrap gap-1">
        <button type="button" onClick={() => setKategori('')} className={chipCls(!kategori, 'sm')}>
          Tümü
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
      <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pr-1">
        {visible.length === 0 ? (
          <span className="text-xs text-slate-500">Eşleşen ilaç yok.</span>
        ) : (
          visible.map((i) => {
            const active = selectedNames.has(normalizeIlacAdi(i.ad));
            const risky = isRisky(i);
            return (
              <button
                key={i.id}
                type="button"
                onClick={() => onToggle(i)}
                className={
                  risky && !active
                    ? 'py-1.5 px-2.5 text-xs rounded-lg border font-semibold transition border-rose-400 bg-rose-50 text-rose-700 hover:border-rose-500'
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
    </div>
  );
}

function ItemEditor({ item, index, total, uyarilar = [], onChange, onRemove, onMove }) {
  const tehlike = uyarilar.some((u) => u.seviye === 'tehlike');
  return (
    <div
      className={`rounded-xl border bg-white p-2.5 space-y-2 ${
        tehlike ? 'border-rose-400 ring-1 ring-rose-300' : 'border-slate-200'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-900">
            {index + 1}. {item.ad}
          </p>
          {(item.etkenMadde || item.form) && (
            <p className="text-[11px] text-slate-500">
              {[item.etkenMadde, item.form].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            className="p-1 rounded-lg text-slate-400 hover:text-teal-700 disabled:opacity-30"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            className="p-1 rounded-lg text-slate-400 hover:text-teal-700 disabled:opacity-30"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRemove}
            className="p-1 rounded-lg text-slate-400 hover:text-rose-700"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-[4.5rem_1fr] gap-2 items-start">
        <label className="block">
          <span className="block text-[11px] font-semibold text-slate-600 mb-0.5">Kutu</span>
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
          <span className="block text-[11px] font-semibold text-slate-600 mb-0.5">Kullanım</span>
          <div className="flex flex-wrap items-center gap-1">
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
              placeholder="Diğer"
              className={`w-20 ${smallInputBase}`}
            />
          </div>
        </div>
      </div>

      <UyariListesi uyarilar={uyarilar} />

      <label className="block">
        <span className="block text-[11px] font-semibold text-slate-600 mb-0.5">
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
  const saglik = useHastaSaglik(hasta, { enabled: open && !isPreset });

  useEffect(() => {
    if (!open) return;
    const init = initial || {};
    setTarih(init.tarih || toIsoDateLocal(new Date()));
    setHasta(init.hasta || '');
    setDoktorId(init.doktorId || doctors.find((d) => d.aktif !== false)?.id || '');
    setNeden(init.neden || '');
    setAd(init.ad || '');
    setAciklama(init.aciklama || '');
    setItems((init.ilaclar || []).map(toReceteItem));
    setNot(init.not || '');
    setError('');
    setCopyState('');
    setShowCocuk(false);
  }, [open, initial, doctors]);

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
        doktorAdi: selectedDocObj ? formatDoctorName(selectedDocObj) : '',
        tarihLabel: tarih ? formatDateTR(tarih) : '',
        neden: neden.trim(),
        items,
        not: not.trim(),
      }),
    [hasta, selectedDocObj, tarih, neden, items, not]
  );

  if (!open) return null;

  const ilacUyarilari = (item) => (isPreset ? [] : getIlacUyarilari(saglik.etiketler, item));
  const genelUyarilar = isPreset ? [] : getReceteGenelUyarilari(items);
  const isRisky = (ilac) => ilacUyarilari(ilac).some((u) => u.seviye === 'tehlike');

  const addCocukDozu = (row) => {
    setItems((prev) => [
      ...prev.filter((i) => normalizeIlacAdi(i.ad) !== normalizeIlacAdi(row.ad)),
      toReceteItem(row),
    ]);
    setError('');
  };

  const toggleIlac = (ilac) => {
    const key = normalizeIlacAdi(ilac.ad);
    setItems((prev) =>
      prev.some((i) => normalizeIlacAdi(i.ad) === key)
        ? prev.filter((i) => normalizeIlacAdi(i.ad) !== key)
        : [...prev, toReceteItem({ ...ilac, ilacId: ilac.id })]
    );
    setError('');
  };

  const applyPreset = (preset) => {
    setItems((prev) => {
      const have = new Set(prev.map((i) => normalizeIlacAdi(i.ad)));
      const extra = preset.ilaclar.filter((i) => !have.has(normalizeIlacAdi(i.ad))).map(toReceteItem);
      return [...prev, ...extra];
    });
    setError('');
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 py-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full p-5 border border-slate-100 space-y-4 my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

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
                      className="py-1.5 px-3 rounded-lg border border-violet-300 bg-violet-50 text-violet-800 hover:bg-violet-100 text-xs font-semibold transition"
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
            <div className="mt-2 space-y-2">
              <button
                type="button"
                onClick={() => setShowCocuk((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                  showCocuk
                    ? 'border-sky-600 bg-sky-600 text-white'
                    : 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
                }`}
              >
                <Baby className="w-3.5 h-3.5" />
                Çocuk dozu hesapla
              </button>
              {showCocuk && <CocukDozuPanel onAdd={addCocukDozu} />}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <SectionLabel>
            {isPreset ? 'Presetteki İlaçlar' : 'Reçetedeki İlaçlar'} ({items.length})
          </SectionLabel>
          {items.length === 0 ? (
            <p className="text-xs text-slate-500 border border-dashed border-slate-300 rounded-xl p-3 text-center">
              Henüz ilaç eklenmedi.
            </p>
          ) : (
            items.map((item, idx) => (
              <ItemEditor
                key={`${item.ad}-${idx}`}
                item={item}
                index={idx}
                total={items.length}
                uyarilar={ilacUyarilari(item)}
                onChange={(patch) => updateItem(idx, patch)}
                onRemove={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                onMove={(dir) => moveItem(idx, dir)}
              />
            ))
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
              <div className="rounded-xl border border-teal-200 bg-teal-50/50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-teal-900">Reçete Önizleme</span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-teal-300 text-teal-800 hover:bg-teal-100 text-xs font-semibold transition"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copyState || 'Kopyala'}
                  </button>
                </div>
                <pre className="text-xs text-slate-800 whitespace-pre-wrap font-mono leading-relaxed">
                  {previewText}
                </pre>
              </div>
            )}
          </>
        )}

        {error && (
          <p className="text-sm font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="mt-3 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
          >
            Vazgeç
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className="mt-3 px-5 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition"
          >
            {isPreset ? 'Preseti Kaydet' : 'Reçeteyi Kaydet'}
          </button>
        </div>
      </div>
    </div>
  );
}
