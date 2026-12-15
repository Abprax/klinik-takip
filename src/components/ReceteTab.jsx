import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { exportWorkbookToExcel } from '../lib/excelExport';
import {
  Copy,
  Database,
  FileSpreadsheet,
  HeartPulse,
  Layers,
  ListPlus,
  Pencil,
  Pill,
  Plus,
  Printer,
  Repeat,
  RotateCcw,
  ScrollText,
  Search,
  Stethoscope,
  Trash2,
  Upload,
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
import {
  DIS_ILAC_KATEGORILERI,
  SISTEMIK_ILAC_KATEGORILERI,
  formatReceteItemLines,
  formatReceteText,
  getIlacGrubu,
  normalizeIlacAdi,
  normalizeIlacKategori,
} from '../lib/receteData';
import {
  importTitckExcelFile,
  loadTitckCatalog,
  resetCustomTitckCatalog,
  searchTitckCatalog,
} from '../lib/titckCatalog';
import { MONTHS_TR } from '../lib/constants';
import { formatDateTR, formatDoctorName } from '../lib/utils';
import DoctorSelect, { DoctorBadge } from './DoctorSelect';
import IlacFormModal from './IlacFormModal';
import KonsultasyonPanel from './KonsultasyonPanel';
import ReceteFormModal, { copyText, printReceteDocument } from './ReceteFormModal';
import { ConfirmModal } from './SharedUI';

const SECTIONS = [
  { id: 'receteler', label: 'Reçeteler', Icon: ScrollText },
  { id: 'konsultasyon', label: 'İlaçlar ve Konsültasyon', Icon: Stethoscope },
  { id: 'presetler', label: 'Presetler', Icon: Layers },
  { id: 'ilaclar', label: 'İlaçlar', Icon: Pill },
];

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function inPeriod(tarih, year, month) {
  if (year === 0) return true;
  if (!ISO_RE.test(tarih || '')) return false;
  const [y, m] = tarih.split('-').map(Number);
  if (y !== year) return false;
  return month === 0 || m === month;
}

export default function ReceteTab({
  patients = [],
  doctors = [],
  onPatientMutated,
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
  const [ilacGroupTab, setIlacGroupTab] = useState('dis'); // 'dis' | 'sistemik' | 'titck'
  const [ilacCatFilter, setIlacCatFilter] = useState('ALL');
  const [queries, setQueries] = useState({ receteler: '', presetler: '', ilaclar: '' });

  // TİTCK Ulusal Katalog state
  const [titckCatalog, setTitckCatalog] = useState(null);
  const [titckLoading, setTitckLoading] = useState(false);
  const [titckGrupFilter, setTitckGrupFilter] = useState('ALL');
  const titckUploadRef = useRef(null);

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

  // TİTCK sekmesine geçilince kataloğu lazy-load et
  useEffect(() => {
    if (section !== 'ilaclar' || ilacGroupTab !== 'titck' || titckCatalog) return;
    let alive = true;
    setTitckLoading(true);
    loadTitckCatalog()
      .then((cat) => {
        if (alive) setTitckCatalog(cat);
      })
      .catch((err) => {
        if (alive) showToast?.(err?.message || 'TİTCK kataloğu yüklenemedi.', 'error');
      })
      .finally(() => {
        if (alive) setTitckLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [section, ilacGroupTab, titckCatalog, showToast]);

  const currentQuery = queries[section] || '';
  const setCurrentQuery = (val) => setQueries((prev) => ({ ...prev, [section]: val }));

  const qRecete = (queries.receteler || '').trim().toLocaleLowerCase('tr-TR');
  const qPreset = (queries.presetler || '').trim().toLocaleLowerCase('tr-TR');
  const qIlac = (queries.ilaclar || '').trim().toLocaleLowerCase('tr-TR');

  const availableYears = useMemo(() => {
    const set = new Set([now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]);
    data.receteler.forEach((r) => {
      if (ISO_RE.test(r.tarih || '')) set.add(Number(r.tarih.slice(0, 4)));
    });
    return [...set].sort((a, b) => b - a);
  }, [data.receteler]);

  const receteler = useMemo(
    () =>
      data.receteler
        .filter((r) => inPeriod(r.tarih, year, month))
        .filter((r) => doctorFilter === 'ALL' || r.doktorId === doctorFilter)
        .filter((r) => {
          if (!qRecete) return true;
          const hay = `${r.hasta} ${r.neden} ${r.not} ${r.ilaclar.map((i) => `${i.ad} ${i.etkenMadde || ''}`).join(' ')}`;
          return hay.toLocaleLowerCase('tr-TR').includes(qRecete);
        })
        .sort((a, b) => b.tarih.localeCompare(a.tarih) || b.createdAt.localeCompare(a.createdAt)),
    [data.receteler, year, month, doctorFilter, qRecete]
  );

  const presetler = useMemo(
    () =>
      data.presetler
        .filter((p) => {
          if (!qPreset) return true;
          const hay = `${p.ad} ${p.aciklama} ${p.ilaclar.map((i) => `${i.ad} ${i.etkenMadde || ''}`).join(' ')}`;
          return hay.toLocaleLowerCase('tr-TR').includes(qPreset);
        })
        .sort((a, b) => a.ad.localeCompare(b.ad, 'tr')),
    [data.presetler, qPreset]
  );

  const disIlaclarAll = useMemo(
    () => data.ilaclar.filter((i) => getIlacGrubu(i.kategori) === 'dis'),
    [data.ilaclar]
  );
  const sistemikIlaclarAll = useMemo(
    () => data.ilaclar.filter((i) => getIlacGrubu(i.kategori) === 'sistemik'),
    [data.ilaclar]
  );

  const activeGroupIlaclar = ilacGroupTab === 'sistemik' ? sistemikIlaclarAll : disIlaclarAll;

  const ilacKategorileri = useMemo(() => {
    const base = ilacGroupTab === 'sistemik' ? SISTEMIK_ILAC_KATEGORILERI : DIS_ILAC_KATEGORILERI;
    const countMap = new Map();
    activeGroupIlaclar.forEach((i) => {
      const cat = normalizeIlacKategori(i.kategori);
      countMap.set(cat, (countMap.get(cat) || 0) + 1);
    });
    const ordered = base.filter((k) => countMap.has(k));
    const extras = [...countMap.keys()].filter((k) => !base.includes(k)).sort((a, b) => a.localeCompare(b, 'tr'));
    return [...ordered, ...extras].map((cat) => ({ cat, count: countMap.get(cat) || 0 }));
  }, [activeGroupIlaclar, ilacGroupTab]);

  const filteredClinicIlaclar = useMemo(
    () =>
      activeGroupIlaclar
        .filter((i) => ilacCatFilter === 'ALL' || normalizeIlacKategori(i.kategori) === ilacCatFilter)
        .filter((i) => {
          if (!qIlac) return true;
          const hay = `${i.ad} ${i.etkenMadde} ${i.kategori} ${i.atcKodu || ''} ${i.aciklama || ''}`;
          return hay.toLocaleLowerCase('tr-TR').includes(qIlac);
        })
        .sort((a, b) => a.ad.localeCompare(b.ad, 'tr')),
    [activeGroupIlaclar, ilacCatFilter, qIlac]
  );

  const groupedIlaclar = useMemo(() => {
    const map = new Map();
    ilacKategorileri.forEach(({ cat }) => map.set(cat, []));
    filteredClinicIlaclar.forEach((i) => {
      const cat = normalizeIlacKategori(i.kategori);
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(i);
    });
    return Array.from(map.entries()).filter(([, items]) => items.length > 0);
  }, [filteredClinicIlaclar, ilacKategorileri]);

  const clinicIlacNamesSet = useMemo(
    () => new Set(data.ilaclar.map((i) => normalizeIlacAdi(i.ad))),
    [data.ilaclar]
  );

  const titckResults = useMemo(() => {
    if (section !== 'ilaclar' || ilacGroupTab !== 'titck' || !titckCatalog) return [];
    return searchTitckCatalog(titckCatalog, queries.ilaclar || '', {
      limit: 60,
      grup: titckGrupFilter,
    });
  }, [section, ilacGroupTab, titckCatalog, queries.ilaclar, titckGrupFilter]);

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
      if (ok) {
        onPatientMutated?.();
        if (!initial?.id) setSection('receteler');
      }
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

  const handleAddTitckToClinic = async (item) => {
    if (clinicIlacNamesSet.has(normalizeIlacAdi(item.ad))) {
      showToast?.('Bu ilaç klinik listenizde zaten mevcut.', 'error');
      return;
    }
    await runAction(
      'Kliniğe ekleniyor...',
      () =>
        addIlac({
          ad: item.ad,
          etkenMadde: item.etkenMadde,
          atcKodu: item.atcKodu,
          barkod: item.barkod,
          kategori: item.kategori,
          form: item.form,
          adet: 1,
          kullanim: item.grup === 'dis' ? '2x1' : '1x1',
          aciklama: item.firma ? `Ruhsat: ${item.firma}` : '',
        }),
      `"${item.ad}" klinik ilaç listesine eklendi.`
    );
  };

  const handleTitckExcelUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    showLoading?.('TİTCK Excel dosyası işleniyor...');
    try {
      const updated = await importTitckExcelFile(file);
      setTitckCatalog(updated);
      showToast?.(`TİTCK listesi güncellendi (${updated.count.toLocaleString('tr-TR')} aktif ilaç).`, 'success');
    } catch (err) {
      showToast?.(err?.message || 'Excel okunamadı.', 'error');
    } finally {
      hideLoading?.();
      if (titckUploadRef.current) titckUploadRef.current.value = '';
    }
  };

  const handleResetTitckCatalog = async () => {
    resetCustomTitckCatalog();
    showLoading?.('Varsayılan TİTCK listesi yükleniyor...');
    try {
      const fresh = await loadTitckCatalog({ force: true });
      setTitckCatalog(fresh);
      showToast?.('Uygulama içi TİTCK listesine dönüldü.', 'success');
    } catch (err) {
      showToast?.(err?.message || 'Yüklenemedi.', 'error');
    } finally {
      hideLoading?.();
    }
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
    const doc = doctors.find((d) => d.id === r.doktorId);
    const ok = printReceteDocument({
      text: getReceteText(r),
      hasta: r.hasta,
      doktorAdi: doc ? formatDoctorName(doc) : '',
      tarihLabel: formatDateTR(r.tarih),
      neden: r.neden,
    });
    if (!ok) {
      showToast?.('Yazdırma penceresi tarayıcı tarafından engellendi. Lütfen açılır pencerelere izin verin.', 'error');
    }
  };

  const handleDelete = async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!target) return;
    if (target.kind === 'recete') await runAction('Siliniyor...', () => deleteRecete(target.item.id), 'Reçete silindi.');
    if (target.kind === 'preset') await runAction('Siliniyor...', () => deletePreset(target.item.id), 'Preset silindi.');
    if (target.kind === 'ilac') await runAction('Siliniyor...', () => deleteIlac(target.item.id), 'İlaç silindi.');
  };

  const downloadSheet = async (fileName, name, rows) => {
    try {
      await exportWorkbookToExcel({ fileName, sheets: [{ name, rows }] });
    } catch (err) {
      showToast?.(err?.message || 'Excel oluşturulamadı.', 'error');
    }
  };

  const handleExportExcel = async () => {
    if (section === 'ilaclar') {
      const list = ilacGroupTab === 'titck' ? titckResults : filteredClinicIlaclar;
      if (list.length === 0) {
        showToast?.('Dışa aktarılacak ilaç yok.', 'error');
        return;
      }
      const rows = list.map((i) => ({
        'İlaç Adı': i.ad,
        'Etken Madde': i.etkenMadde || '',
        'ATC Kodu': i.atcKodu || '',
        Barkod: i.barkod || '',
        Kategori: normalizeIlacKategori(i.kategori),
        Form: i.form || '',
        Kullanım: i.kullanim || '',
        Açıklama: i.aciklama || i.firma || '',
      }));
      await downloadSheet(`Klinik_Ilaclar_${ilacGroupTab}.xlsx`, 'İlaçlar', rows);
      return;
    }

    if (section === 'presetler') {
      if (presetler.length === 0) {
        showToast?.('Dışa aktarılacak preset yok.', 'error');
        return;
      }
      const rows = presetler.map((p) => ({
        'Preset Adı': p.ad,
        Açıklama: p.aciklama || '',
        İlaçlar: p.ilaclar.map((i) => `${i.ad} (${i.adet} kutu) ${i.kullanim}`).join(' | '),
      }));
      await downloadSheet('Klinik_Recete_Presetleri.xlsx', 'Presetler', rows);
      return;
    }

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
    await downloadSheet(`Klinik_Receteler_${year || 'TumYillar'}.xlsx`, 'Reçeteler', rows);
  };

  return (
    <section className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              Reçete, Konsültasyon &amp; İlaç Yönetimi
            </h2>
            <p className="text-sm text-slate-500">
              Hekim bazlı reçeteler, otomatik tıbbi konsültasyon aracı, presetler ve TİTCK ulusal ilaç kataloğu.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {section !== 'konsultasyon' && (
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-700 transition"
              >
                <FileSpreadsheet className="w-4 h-4" />
                Excel
              </button>
            )}
            {section === 'presetler' && (
              <button
                type="button"
                onClick={() => setReceteForm({ open: true, mode: 'preset', initial: null })}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition"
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
                    runAction(
                      'Liste güncelleniyor ve kategoriler düzenleniyor...',
                      () => seedReceteDefaults({ includePresets: false, normalizeCategories: true }),
                      'Kategoriler düzenlendi ve eksik hazır ilaçlar eklendi.'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 transition"
                >
                  <ListPlus className="w-4 h-4" />
                  Listeyi Düzenle &amp; Tamamla
                </button>
                <button
                  type="button"
                  onClick={() => setIlacForm({ open: true, initial: null })}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition"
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
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition"
              >
                <Plus className="w-4 h-4" />
                Reçete Yaz
              </button>
            )}
          </div>
        </div>

        {/* Ana Alt Sekmeler */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {SECTIONS.map(({ id, label, Icon }) => {
            const active = section === id;
            const cnt =
              id === 'receteler'
                ? receteler.length
                : id === 'presetler'
                ? presetler.length
                : id === 'ilaclar'
                ? data.ilaclar.length
                : null;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`py-2 px-3 rounded-xl border text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
                  active
                    ? id === 'konsultasyon'
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-teal-600 bg-teal-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-300'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
                {cnt !== null && (
                  <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${active ? 'bg-white/20 text-white' : 'bg-white text-slate-600'}`}>
                    {cnt}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Arama ve Filtre Çubuğu (Konsültasyon hariç) */}
        {section !== 'konsultasyon' && (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className={`${section === 'receteler' ? 'sm:col-span-5' : 'sm:col-span-12'} relative`}>
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={currentQuery}
                onChange={(e) => setCurrentQuery(e.target.value)}
                placeholder={
                  section === 'receteler'
                    ? 'Hasta, ilaç, etken madde veya tanı ara...'
                    : section === 'presetler'
                    ? 'Preset adı veya içindeki ilacı ara...'
                    : ilacGroupTab === 'titck'
                    ? 'TİTCK 8.000+ ilaçta ara (örn: Plavix, Cordarone, Beloc, Coumadin, Augmentin, ATC veya barkod)...'
                    : 'İlaç adı, etken madde veya ATC kodu ara...'
                }
                className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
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
                    disabled={year === 0}
                    onChange={(e) => setMonth(Number(e.target.value))}
                    className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold outline-none disabled:opacity-50"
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
                    onChange={(e) => {
                      const nextY = Number(e.target.value);
                      setYear(nextY);
                      if (nextY === 0) setMonth(0);
                    }}
                    className="w-28 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold outline-none"
                  >
                    <option value={0}>Tümü</option>
                    {availableYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {section === 'konsultasyon' ? (
        <KonsultasyonPanel
          patients={patients}
          doctors={doctors}
          showLoading={showLoading}
          hideLoading={hideLoading}
          showToast={showToast}
        />
      ) : !loaded ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-400">
          Yükleniyor...
        </div>
      ) : section === 'receteler' ? (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          {receteler.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Reçete bulunmuyor.
            </div>
          ) : (
            <>
              <div className="hidden lg:grid lg:grid-cols-[minmax(0,1.7fr)_minmax(0,2.8fr)_auto] gap-4 px-5 py-2 bg-slate-50 border-b border-slate-100 text-xs font-bold uppercase tracking-wide text-slate-500">
                <span>Tarih / Hasta / Hekim</span>
                <span>Yazılan İlaçlar &amp; Kullanım</span>
                <span className="text-right">İşlemler</span>
              </div>
              <div className="divide-y divide-slate-100">
                {receteler.map((r) => (
                  <div
                    key={r.id}
                    className="px-4 sm:px-5 py-2 lg:py-2.5 hover:bg-slate-50/70 transition space-y-1.5 lg:space-y-0 lg:grid lg:grid-cols-[minmax(0,1.7fr)_minmax(0,2.8fr)_auto] lg:items-center lg:gap-4"
                  >
                    <div className="min-w-0 flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 text-xs font-bold tabular-nums shrink-0">
                        {formatDateTR(r.tarih)}
                      </span>
                      <span className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 truncate">
                        {r.hasta}
                      </span>
                      {r.doktorId && <DoctorBadge doktorId={r.doktorId} doctors={doctors} size="xs" />}
                      {r.neden && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-100 text-sky-800 text-xs font-semibold">
                          {r.neden}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {r.ilaclar.map((i, idx) => (
                          <span
                            key={`${i.ad}-${idx}`}
                            title={formatReceteItemLines(i, idx).join('\n')}
                            className="inline-flex flex-wrap items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700"
                          >
                            <strong className="font-semibold text-slate-900">{i.ad}</strong>
                            <span className="text-xs sm:text-sm text-slate-600">
                              ({i.adet} kutu{i.kullanim ? ` · ${i.kullanim}` : ''}{i.aciklama ? ` · ${i.aciklama}` : ''})
                            </span>
                          </span>
                        ))}
                      </div>
                      {r.not && <p className="text-xs sm:text-sm text-slate-600">Not: {r.not}</p>}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handlePrint(r)}
                        title="Yazdır"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 hover:border-teal-200 text-slate-700 hover:text-teal-800 text-xs sm:text-sm font-semibold transition"
                      >
                        <Printer className="w-4 h-4" />
                        <span className="hidden xl:inline">Yazdır</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(r)}
                        title="Kopyala"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 hover:border-teal-200 text-slate-700 hover:text-teal-800 text-xs sm:text-sm font-semibold transition"
                      >
                        <Copy className="w-4 h-4" />
                        <span className="hidden xl:inline">Kopyala</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setReceteForm({ open: true, mode: 'recete', initial: { hasta: r.hasta, doktorId: r.doktorId, neden: r.neden, ilaclar: r.ilaclar } })}
                        title="Tekrar Yaz"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 hover:border-teal-200 text-slate-700 hover:text-teal-800 text-xs sm:text-sm font-semibold transition"
                      >
                        <Repeat className="w-4 h-4" />
                        <span className="hidden xl:inline">Tekrar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setReceteForm({ open: true, mode: 'recete', initial: r })}
                        title="Düzenle"
                        className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-lg transition"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'recete', item: r })}
                        title="Sil"
                        className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      ) : section === 'presetler' ? (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          {presetler.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Preset bulunmuyor.
            </div>
          ) : (
            <>
              <div className="hidden lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,2.8fr)_auto] gap-4 px-5 py-2 bg-slate-50 border-b border-slate-100 text-xs font-bold uppercase tracking-wide text-slate-500">
                <span>Preset / Açıklama</span>
                <span>İçerdiği İlaçlar</span>
                <span className="text-right">İşlemler</span>
              </div>
              <div className="divide-y divide-slate-100">
                {presetler.map((p) => (
                  <div
                    key={p.id}
                    className="px-4 sm:px-5 py-2 lg:py-2.5 hover:bg-slate-50/70 transition space-y-1.5 lg:space-y-0 lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,2.8fr)_auto] lg:items-center lg:gap-4"
                  >
                    <div className="min-w-0">
                      <h4 className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 truncate">{p.ad}</h4>
                      {p.aciklama && <p className="text-xs sm:text-sm text-slate-600 truncate">{p.aciklama}</p>}
                    </div>
                    <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                      {p.ilaclar.map((i, idx) => (
                        <span
                          key={`${i.ad}-${idx}`}
                          className="inline-flex flex-wrap items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-700"
                        >
                          <strong className="font-semibold text-slate-900">{i.ad}</strong>
                          <span className="text-slate-600">
                            ({i.adet} kutu{i.kullanim ? ` · ${i.kullanim}` : ''})
                          </span>
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center justify-end gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setReceteForm({ open: true, mode: 'recete', initial: { neden: p.aciklama, ilaclar: p.ilaclar } })}
                        className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-xs sm:text-sm font-semibold hover:bg-teal-100 transition"
                      >
                        Kullan
                      </button>
                      <button
                        type="button"
                        onClick={() => setReceteForm({ open: true, mode: 'preset', initial: p })}
                        title="Düzenle"
                        className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-lg transition"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'preset', item: p })}
                        title="Sil"
                        className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        /* İLAÇLAR SEKMESİ: 3 Temiz Grup (Diş Hekimliği | Sistemik/Kronik | TİTCK 8.000+) */
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setIlacGroupTab('dis');
                setIlacCatFilter('ALL');
              }}
              className={`px-4 py-2.5 rounded-2xl border text-left transition flex items-center justify-between gap-2 ${
                ilacGroupTab === 'dis'
                  ? 'border-teal-600 bg-teal-50/70 ring-1 ring-teal-500'
                  : 'border-slate-200 bg-white hover:border-teal-300'
              }`}
            >
              <div>
                <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Pill className="w-4 h-4 text-teal-600" />
                  Diş Hekimliği Reçete İlaçları
                </div>
                <div className="text-xs text-slate-600">Antibiyotik, ağrı kesici, gargara, steroid</div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-teal-600 text-white text-xs font-bold">
                {disIlaclarAll.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIlacGroupTab('sistemik');
                setIlacCatFilter('ALL');
              }}
              className={`px-4 py-2.5 rounded-2xl border text-left transition flex items-center justify-between gap-2 ${
                ilacGroupTab === 'sistemik'
                  ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-500'
                  : 'border-slate-200 bg-white hover:border-indigo-300'
              }`}
            >
              <div>
                <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <HeartPulse className="w-4 h-4 text-indigo-600" />
                  Sistemik / Kronik Hasta İlaçları
                </div>
                <div className="text-xs text-slate-600">Kan sulandırıcı, kalp, ritim, diyabet, kemik</div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-xs font-bold">
                {sistemikIlaclarAll.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIlacGroupTab('titck')}
              className={`px-4 py-2.5 rounded-2xl border text-left transition flex items-center justify-between gap-2 ${
                ilacGroupTab === 'titck'
                  ? 'border-sky-600 bg-sky-50/70 ring-1 ring-sky-500'
                  : 'border-slate-200 bg-white hover:border-sky-300'
              }`}
            >
              <div>
                <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-sky-600" />
                  TİTCK Ulusal İlaç Kataloğu
                </div>
                <div className="text-xs text-slate-600">Sağlık Bakanlığı SKRS tüm aktif ilaçlar</div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-sky-600 text-white text-xs font-bold">
                {titckCatalog ? titckCatalog.count.toLocaleString('tr-TR') : '8.000+'}
              </span>
            </button>
          </div>

          {ilacGroupTab === 'titck' ? (
            <div className="space-y-3">
              <div className="bg-white border border-sky-200 rounded-2xl px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="text-sm sm:text-base font-bold text-sky-950">
                    {titckCatalog?.source || 'T.C. Sağlık Bakanlığı TİTCK SKRS Aktif İlaç Listesi'}
                  </div>
                  <div className="text-xs sm:text-sm text-slate-600">
                    {titckCatalog
                      ? `${titckCatalog.count.toLocaleString('tr-TR')} aktif ürün · Güncelleme: ${titckCatalog.updatedAt}${
                          titckCatalog.period ? ` · ${titckCatalog.period}` : ''
                        }`
                      : 'Katalog yükleniyor...'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={titckUploadRef}
                    type="file"
                    accept=".xlsx,.xls"
                    onChange={handleTitckExcelUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => titckUploadRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-900 text-xs sm:text-sm font-semibold transition"
                  >
                    <Upload className="w-4 h-4" />
                    TİTCK Excel (.xlsx) Yükle
                  </button>
                  {titckCatalog?.isCustom && (
                    <button
                      type="button"
                      onClick={handleResetTitckCatalog}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs sm:text-sm font-semibold transition"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Varsayılana Dön
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'ALL', label: 'Tüm İlaçlar' },
                  { id: 'dis', label: 'Diş Hekimliği Sınıfları' },
                  { id: 'sistemik', label: 'Sistemik / Kronik Sınıflar' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTitckGrupFilter(f.id)}
                    className={`px-3 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                      titckGrupFilter === f.id
                        ? 'border-sky-600 bg-sky-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-sky-300'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-5 py-2.5 flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-bold text-slate-800">
                    {queries.ilaclar?.trim()
                      ? `"${queries.ilaclar.trim()}" arama sonuçları (ilk ${titckResults.length})`
                      : `TİTCK Kataloğu Önizleme (ilk ${titckResults.length} — aramak için yukarıya yazın)`}
                  </span>
                </div>
                {titckLoading ? (
                  <div className="p-8 text-center text-sm text-slate-400">TİTCK veritabanı yükleniyor...</div>
                ) : titckResults.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-400">Eşleşen TİTCK ilacı bulunamadı.</div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {titckResults.map((item) => {
                      const inClinic = clinicIlacNamesSet.has(normalizeIlacAdi(item.ad));
                      return (
                        <div
                          key={item.barkod || item.ad}
                          className="px-4 sm:px-5 py-2 lg:py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2 lg:gap-4 hover:bg-slate-50/70 transition"
                        >
                          <div className="min-w-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1.4fr)] lg:items-center lg:gap-4 space-y-0.5 lg:space-y-0">
                            <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                              <span className="text-sm sm:text-[0.9375rem] font-bold text-slate-900">{item.ad}</span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-xs font-semibold ${
                                  item.grup === 'dis'
                                    ? 'bg-teal-50 text-teal-800'
                                    : 'bg-indigo-50 text-indigo-800'
                                }`}
                              >
                                {item.kategori}
                              </span>
                              {item.atcKodu && (
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-mono">
                                  {item.atcKodu}
                                </span>
                              )}
                              {item.receteTuru && item.receteTuru !== 'Normal' && (
                                <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold">
                                  {item.receteTuru}
                                </span>
                              )}
                            </div>
                            <div className="text-xs sm:text-sm text-slate-600 truncate">
                              {[item.etkenMadde, item.firma, item.barkod ? `Barkod: ${item.barkod}` : '']
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={inClinic}
                            onClick={() => handleAddTitckToClinic(item)}
                            className={`shrink-0 self-end lg:self-auto px-2.5 py-1 rounded-lg text-xs sm:text-sm font-semibold transition ${
                              inClinic
                                ? 'bg-slate-100 text-slate-400 cursor-default'
                                : 'bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200'
                            }`}
                          >
                            {inClinic ? 'Listede Var' : '+ Kliniğe Ekle'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setIlacCatFilter('ALL')}
                  className={`px-3 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                    ilacCatFilter === 'ALL'
                      ? ilacGroupTab === 'sistemik'
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-teal-600 bg-teal-600 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300'
                  }`}
                >
                  Tümü ({activeGroupIlaclar.length})
                </button>
                {ilacKategorileri.map(({ cat, count }) => {
                  const active = ilacCatFilter === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setIlacCatFilter(active ? 'ALL' : cat)}
                      className={`px-3 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                        active
                          ? ilacGroupTab === 'sistemik'
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300'
                      }`}
                    >
                      {cat} ({count})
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
                    <div
                      className={`border-b px-4 sm:px-5 py-2.5 flex items-center justify-between ${
                        ilacGroupTab === 'sistemik'
                          ? 'bg-indigo-50/60 border-indigo-100'
                          : 'bg-teal-50/50 border-teal-100'
                      }`}
                    >
                      <span
                        className={`text-base font-bold ${
                          ilacGroupTab === 'sistemik' ? 'text-indigo-950' : 'text-teal-950'
                        }`}
                      >
                        {cat}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 text-xs font-semibold">
                        {items.length} ilaç
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {items.map((i) => (
                        <div
                          key={i.id}
                          className="px-4 sm:px-5 py-2 lg:py-2.5 flex items-center justify-between gap-3 lg:gap-4 hover:bg-slate-50/70 transition"
                        >
                          <div className="min-w-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.8fr)] lg:items-center lg:gap-4 space-y-0.5 lg:space-y-0">
                            <div className="min-w-0 flex flex-wrap items-center gap-2">
                              <span className="text-sm sm:text-[0.9375rem] font-bold text-slate-900">{i.ad}</span>
                              {i.atcKodu && (
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-xs font-mono">
                                  {i.atcKodu}
                                </span>
                              )}
                            </div>
                            <div className="text-xs sm:text-sm text-slate-600 truncate">
                              {[i.etkenMadde, i.form, i.kullanim, i.aciklama].filter(Boolean).join(' · ')}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setIlacForm({ open: true, initial: i })}
                              title="Düzenle"
                              className="p-1.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-lg transition"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ kind: 'ilac', item: i })}
                              title="Sil"
                              className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </>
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
