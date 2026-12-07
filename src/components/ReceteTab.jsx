import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Copy,
  FileSpreadsheet,
  Layers,
  ListPlus,
  Pencil,
  Pill,
  Plus,
  Printer,
  Repeat,
  ScrollText,
  Search,
  Trash2,
} from 'lucide-react';
import {
  addIlac,
  addPreset,
  addRecete,
  deleteIlac,
  deletePreset,
  deleteRecete,
  getReceteData,
  seedReceteDefaults,
  updateIlac,
  updatePreset,
  updateRecete,
} from '../lib/api';
import { ILAC_KATEGORILERI, formatReceteItemLines, formatReceteText } from '../lib/receteData';
import { MONTHS_TR } from '../lib/constants';
import { formatDateTR, formatDoctorName } from '../lib/utils';
import DoctorSelect, { DoctorBadge } from './DoctorSelect';
import IlacFormModal from './IlacFormModal';
import ReceteFormModal, { copyText } from './ReceteFormModal';
import { ConfirmModal } from './SharedUI';

const SECTIONS = [
  { id: 'receteler', label: 'Reçeteler', Icon: ScrollText },
  { id: 'presetler', label: 'Presetler', Icon: Layers },
  { id: 'ilaclar', label: 'İlaçlar', Icon: Pill },
];

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function inPeriod(tarih, year, month) {
  if (!ISO_RE.test(tarih || '')) return false;
  const [y, m] = tarih.split('-').map(Number);
  if (y !== year) return false;
  return month === 0 || m === month;
}

export default function ReceteTab({
  patients = [],
  doctors = [],
  showLoading,
  hideLoading,
  showToast,
}) {
  const now = new Date();
  const [data, setData] = useState({ ilaclar: [], presetler: [], receteler: [] });
  const [loaded, setLoaded] = useState(false);
  const [section, setSection] = useState('receteler');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(0);
  const [doctorFilter, setDoctorFilter] = useState('ALL');
  const [ilacCatFilter, setIlacCatFilter] = useState('ALL');
  const [query, setQuery] = useState('');

  const [receteForm, setReceteForm] = useState({ open: false, mode: 'recete', initial: null });
  const [ilacForm, setIlacForm] = useState({ open: false, initial: null });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const seedTried = useRef(false);

  const load = useCallback(async () => {
    try {
      let res = await getReceteData();
      if (
        !seedTried.current &&
        res.ilaclar.length === 0 &&
        res.presetler.length === 0 &&
        res.receteler.length === 0
      ) {
        seedTried.current = true;
        const seeded = await seedReceteDefaults();
        if (seeded.ilacCount || seeded.presetCount) {
          showToast?.(`Hazır listeden ${seeded.ilacCount} ilaç ve ${seeded.presetCount} preset eklendi.`, 'success');
        }
        res = await getReceteData();
      }
      setData(res);
    } catch (err) {
      showToast?.(err?.message || 'Reçete verileri yüklenemedi.', 'error');
    } finally {
      setLoaded(true);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const q = query.trim().toLocaleLowerCase('tr-TR');
  const matches = useCallback((text) => !q || text.toLocaleLowerCase('tr-TR').includes(q), [q]);

  const receteler = useMemo(
    () =>
      data.receteler
        .filter((r) => inPeriod(r.tarih, year, month))
        .filter((r) => doctorFilter === 'ALL' || r.doktorId === doctorFilter)
        .filter((r) => matches(`${r.hasta} ${r.neden} ${r.not} ${r.ilaclar.map((i) => i.ad).join(' ')}`))
        .sort((a, b) => b.tarih.localeCompare(a.tarih) || b.createdAt.localeCompare(a.createdAt)),
    [data.receteler, year, month, doctorFilter, matches]
  );

  const presetler = useMemo(
    () =>
      data.presetler
        .filter((p) => matches(`${p.ad} ${p.aciklama} ${p.ilaclar.map((i) => i.ad).join(' ')}`))
        .sort((a, b) => a.ad.localeCompare(b.ad, 'tr')),
    [data.presetler, matches]
  );

  const ilacKategorileri = useMemo(() => {
    const present = new Set(data.ilaclar.map((i) => i.kategori || 'Diğer'));
    const ordered = ILAC_KATEGORILERI.filter((k) => present.has(k));
    const extras = [...present].filter((k) => !ILAC_KATEGORILERI.includes(k)).sort((a, b) => a.localeCompare(b, 'tr'));
    return [...ordered, ...extras];
  }, [data.ilaclar]);

  const ilaclar = useMemo(
    () =>
      data.ilaclar
        .filter((i) => ilacCatFilter === 'ALL' || (i.kategori || 'Diğer') === ilacCatFilter)
        .filter((i) => matches(`${i.ad} ${i.etkenMadde} ${i.kategori}`))
        .sort((a, b) => a.kategori.localeCompare(b.kategori, 'tr') || a.ad.localeCompare(b.ad, 'tr')),
    [data.ilaclar, ilacCatFilter, matches]
  );

  const groupedIlaclar = useMemo(() => {
    const map = new Map();
    ilacKategorileri.forEach((k) => map.set(k, []));
    ilaclar.forEach((i) => {
      const cat = i.kategori || 'Diğer';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(i);
    });
    return Array.from(map.entries()).filter(([, items]) => items.length > 0);
  }, [ilaclar, ilacKategorileri]);

  const runAction = async (message, fn, success) => {
    showLoading?.(message);
    try {
      await fn();
      await load();
      if (success) showToast?.(success, 'success');
      return true;
    } catch (err) {
      showToast?.(err?.message || 'İşlem başarısız oldu.', 'error');
      return false;
    } finally {
      hideLoading?.();
    }
  };

  const handleReceteSubmit = async (payload) => {
    const { mode, initial } = receteForm;
    let ok;
    if (mode === 'preset') {
      ok = initial?.id
        ? await runAction('Preset güncelleniyor...', () => updatePreset(initial.id, payload), 'Preset güncellendi.')
        : await runAction('Preset kaydediliyor...', () => addPreset(payload), 'Preset eklendi.');
    } else {
      ok = initial?.id
        ? await runAction('Reçete güncelleniyor...', () => updateRecete(initial.id, payload), 'Reçete güncellendi.')
        : await runAction('Reçete kaydediliyor...', () => addRecete(payload), 'Reçete kaydedildi.');
      if (ok && !initial?.id) setSection('receteler');
    }
    if (ok) setReceteForm((f) => ({ ...f, open: false }));
  };

  const handleIlacSubmit = async (payload) => {
    const { initial } = ilacForm;
    const ok = initial?.id
      ? await runAction('İlaç güncelleniyor...', () => updateIlac(initial.id, payload), 'İlaç güncellendi.')
      : await runAction('İlaç ekleniyor...', () => addIlac(payload), 'İlaç eklendi.');
    if (ok) setIlacForm((f) => ({ ...f, open: false }));
  };

  const getReceteText = (r) => {
    const doc = doctors.find((d) => d.id === r.doktorId);
    return formatReceteText({
      hasta: r.hasta,
      doktorAdi: doc ? formatDoctorName(doc) : '',
      tarihLabel: formatDateTR(r.tarih),
      neden: r.neden,
      items: r.ilaclar,
      not: r.not,
    });
  };

  const handleCopy = async (r) => {
    const ok = await copyText(getReceteText(r));
    showToast?.(ok ? 'Reçete panoya kopyalandı.' : 'Kopyalanamadı.', ok ? 'success' : 'error');
  };

  const handlePrint = (r) => {
    const text = getReceteText(r);
    const w = window.open('', '_blank', 'width=640,height=720');
    if (!w) return;
    // Hasta adı / reçete metni kullanıcı (veya WhatsApp) kaynaklı olabilir: HTML olarak yorumlanmamalı.
    const doc = w.document;
    doc.open();
    doc.write('<!doctype html><html><head><meta charset="utf-8"><title></title></head><body></body></html>');
    doc.close();
    doc.title = `Reçete - ${r.hasta || ''}`;
    const style = doc.createElement('style');
    style.textContent =
      'body{font-family:monospace;padding:32px;white-space:pre-wrap;font-size:14px;line-height:1.6;}';
    doc.head.appendChild(style);
    doc.body.textContent = text;
    w.focus();
    w.print();
  };

  const handleDelete = async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!target) return;
    if (target.kind === 'recete') await runAction('Siliniyor...', () => deleteRecete(target.item.id), 'Reçete silindi.');
    if (target.kind === 'preset') await runAction('Siliniyor...', () => deletePreset(target.item.id), 'Preset silindi.');
    if (target.kind === 'ilac') await runAction('Siliniyor...', () => deleteIlac(target.item.id), 'İlaç silindi.');
  };

  const handleExportExcel = () => {
    if (receteler.length === 0) {
      showToast?.('Dışa aktarılacak reçete yok.', 'error');
      return;
    }
    const rows = receteler.map((r) => {
      const doc = doctors.find((d) => d.id === r.doktorId);
      return {
        Tarih: formatDateTR(r.tarih),
        Hasta: r.hasta,
        Hekim: doc ? formatDoctorName(doc) : '-',
        Neden: r.neden || '-',
        İlaçlar: r.ilaclar.map((i) => `${i.ad} (${i.adet} kutu) ${i.kullanim}`).join(' | '),
        Not: r.not || '',
      };
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Reçeteler');
    XLSX.writeFile(wb, `Klinik_Receteler_${year}.xlsx`);
  };

  return (
    <section className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">Reçete &amp; İlaç Yönetimi</h2>
            <p className="text-xs text-slate-500">Hekim bazlı reçeteler, hazır reçete presetleri ve klinik ilaç listesi.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel
            </button>
            {section === 'presetler' && (
              <button
                type="button"
                onClick={() => setReceteForm({ open: true, mode: 'preset', initial: null })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                Yeni Preset
              </button>
            )}
            {section === 'ilaclar' && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    runAction('Hazır liste kontrol ediliyor...', () => seedReceteDefaults({ includePresets: false }), 'Eksik ilaçlar eklendi.')
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                >
                  <ListPlus className="w-4 h-4" />
                  Hazır Listeyi Tamamla
                </button>
                <button
                  type="button"
                  onClick={() => setIlacForm({ open: true, initial: null })}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  Yeni İlaç
                </button>
              </>
            )}
            {section === 'receteler' && (
              <button
                type="button"
                onClick={() => setReceteForm({ open: true, mode: 'recete', initial: null })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                Reçete Yaz
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Hasta, ilaç veya tanı ara..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm outline-none"
            />
          </div>
          {section === 'receteler' && (
            <>
              <div className="sm:col-span-4">
                <DoctorSelect
                  id="receteDocFilter"
                  label=""
                  value={doctorFilter}
                  onChange={setDoctorFilter}
                  doctors={doctors}
                  includeAllOption
                  allLabel="Tüm Hekimler"
                  onlyActive={false}
                />
              </div>
              <div className="sm:col-span-3 flex gap-2">
                <select
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-2 py-2 text-xs font-semibold outline-none"
                >
                  <option value={0}>Tüm Yıl</option>
                  {MONTHS_TR.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
                <select
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="w-20 rounded-xl border border-slate-300 bg-slate-50 px-2 py-2 text-xs font-semibold outline-none"
                >
                  {[year - 1, year, year + 1].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {SECTIONS.map(({ id, label, Icon }) => {
            const active = section === id;
            const cnt = id === 'receteler' ? receteler.length : id === 'presetler' ? presetler.length : ilaclar.length;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`py-2 px-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
                  active ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${active ? 'bg-white/20' : 'bg-white text-slate-600'}`}>
                  {cnt}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {!loaded ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-400">
          Yükleniyor...
        </div>
      ) : section === 'receteler' ? (
        <div className="space-y-3">
          {receteler.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-400">
              Reçete bulunmuyor.
            </div>
          ) : (
            receteler.map((r) => (
              <div key={r.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 text-xs font-bold">
                      {formatDateTR(r.tarih)}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{r.hasta}</span>
                    {r.doktorId && <DoctorBadge doktorId={r.doktorId} doctors={doctors} size="xs" />}
                    {r.neden && <span className="text-xs font-semibold text-sky-800">{r.neden}</span>}
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => handlePrint(r)} title="Yazdır" className="p-1.5 text-slate-500 hover:text-teal-700 rounded-lg">
                      <Printer className="w-4 h-4" />
                    </button>
                    <button type="button" onClick={() => handleCopy(r)} title="Kopyala" className="p-1.5 text-slate-500 hover:text-teal-700 rounded-lg">
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceteForm({ open: true, mode: 'recete', initial: { hasta: r.hasta, doktorId: r.doktorId, neden: r.neden, ilaclar: r.ilaclar } })}
                      title="Tekrar Yaz"
                      className="p-1.5 text-slate-500 hover:text-teal-700 rounded-lg"
                    >
                      <Repeat className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceteForm({ open: true, mode: 'recete', initial: r })}
                      title="Düzenle"
                      className="p-1.5 text-slate-500 hover:text-teal-700 rounded-lg"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ kind: 'recete', item: r })}
                      title="Sil"
                      className="p-1.5 text-slate-500 hover:text-rose-700 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <pre className="text-xs text-slate-800 whitespace-pre-wrap font-mono bg-slate-50 rounded-xl p-3 border border-slate-100">
                  {r.ilaclar.flatMap((i, idx) => formatReceteItemLines(i, idx)).join('\n')}
                </pre>
                {r.not && <p className="text-xs text-slate-500">Not: {r.not}</p>}
              </div>
            ))
          )}
        </div>
      ) : section === 'presetler' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {presetler.map((p) => (
            <div key={p.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">{p.ad}</h4>
                  {p.aciklama && <p className="text-xs text-slate-500">{p.aciklama}</p>}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setReceteForm({ open: true, mode: 'recete', initial: { neden: p.aciklama, ilaclar: p.ilaclar } })}
                    className="px-2 py-1 rounded-lg bg-teal-50 text-teal-800 text-xs font-semibold"
                  >
                    Kullan
                  </button>
                  <button
                    type="button"
                    onClick={() => setReceteForm({ open: true, mode: 'preset', initial: p })}
                    className="p-1.5 text-slate-500 hover:text-teal-700"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ kind: 'preset', item: p })}
                    className="p-1.5 text-slate-500 hover:text-rose-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <ul className="text-xs text-slate-700 space-y-1">
                {p.ilaclar.map((i, idx) => (
                  <li key={idx}>• {i.ad} ({i.adet} kutu) — {i.kullanim}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setIlacCatFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                ilacCatFilter === 'ALL'
                  ? 'border-teal-600 bg-teal-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300'
              }`}
            >
              Tümü ({data.ilaclar.length})
            </button>
            {ilacKategorileri.map((cat) => {
              const cnt = data.ilaclar.filter((i) => (i.kategori || 'Diğer') === cat).length;
              const active = ilacCatFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setIlacCatFilter(active ? 'ALL' : cat)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                    active
                      ? 'border-teal-600 bg-teal-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300'
                  }`}
                >
                  {cat} ({cnt})
                </button>
              );
            })}
          </div>

          {groupedIlaclar.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-400">
              Eşleşen ilaç bulunmuyor.
            </div>
          ) : (
            groupedIlaclar.map(([cat, items]) => (
              <div key={cat} className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                <div className="bg-slate-50 border-b border-slate-200 px-4 py-2 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">{cat}</span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 text-[11px] font-semibold">
                    {items.length} ilaç
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  {items.map((i) => (
                    <div key={i.id} className="px-4 py-3 flex items-center justify-between gap-2 hover:bg-slate-50/70">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">{i.ad}</span>
                          {i.kategori && (
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              {i.kategori}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500">
                          {[i.etkenMadde, i.form, i.kullanim, i.aciklama].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button type="button" onClick={() => setIlacForm({ open: true, initial: i })} className="p-1.5 text-slate-500 hover:text-teal-700">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget({ kind: 'ilac', item: i })} className="p-1.5 text-slate-500 hover:text-rose-700">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <ReceteFormModal
        open={receteForm.open}
        mode={receteForm.mode}
        initial={receteForm.initial}
        doctors={doctors}
        patients={patients}
        ilaclar={data.ilaclar}
        presetler={data.presetler}
        onClose={() => setReceteForm((f) => ({ ...f, open: false }))}
        onSubmit={handleReceteSubmit}
      />

      <IlacFormModal
        open={ilacForm.open}
        initial={ilacForm.initial}
        ilaclar={data.ilaclar}
        onClose={() => setIlacForm((f) => ({ ...f, open: false }))}
        onSubmit={handleIlacSubmit}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Kaydı Sil"
        message="Bu kaydı silmek istediğinize emin misiniz?"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </section>
  );
}
