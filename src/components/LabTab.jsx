import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Send,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  addLabGelen,
  addLabGiden,
  deleteLabIs,
  getLabIsleri,
  markLabGeldi,
  revertLabGeldi,
  updateLabIs,
} from '../lib/api';
import { LAB_TARIH_BELIRSIZ, LABS, isLabTarihBelirsiz } from '../lib/labFlows';
import { MONTHS_TR } from '../lib/constants';
import { formatDateTR, formatDoctorName, parseIsoDateLocal, toIsoDateLocal } from '../lib/utils';
import DoctorSelect, { DoctorBadge } from './DoctorSelect';
import LabFormModal from './LabFormModal';
import { ConfirmModal } from './SharedUI';

const SECTIONS = [
  { id: 'beklenen', label: 'Beklenen', Icon: Clock },
  { id: 'giden', label: 'Giden', Icon: ArrowUpFromLine },
  { id: 'gelen', label: 'Gelen', Icon: ArrowDownToLine },
];

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

function daysBetween(fromIso, toIso) {
  if (!ISO_RE.test(fromIso || '') || !ISO_RE.test(toIso || '')) return null;
  return Math.round((parseIsoDateLocal(toIso) - parseIsoDateLocal(fromIso)) / 86400000);
}

function inPeriod(tarih, year, month) {
  if (isLabTarihBelirsiz(tarih)) return true;
  if (!ISO_RE.test(tarih || '')) return false;
  const [y, m] = tarih.split('-').map(Number);
  if (y !== year) return false;
  return month === 0 || m === month;
}

export default function LabTab({
  patients = [],
  doctors = [],
  showLoading,
  hideLoading,
  showToast,
}) {
  const now = new Date();
  const todayIso = toIsoDateLocal(now);
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [section, setSection] = useState('beklenen');
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [labFilter, setLabFilter] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('ALL');
  const [query, setQuery] = useState('');

  const [form, setForm] = useState({ open: false, mode: 'send', initial: null });
  const [geldiTarget, setGeldiTarget] = useState(null);
  const [geldiTarih, setGeldiTarih] = useState(todayIso);
  const [geldiNot, setGeldiNot] = useState('');
  const [geldiBelirsiz, setGeldiBelirsiz] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await getLabIsleri();
      setItems(res.items || []);
    } catch (err) {
      showToast?.(err?.message || 'Lab işleri yüklenemedi.', 'error');
    } finally {
      setLoaded(true);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const sentDateOf = useCallback((item) => byId.get(item.kaynakId)?.tarih || '', [byId]);

  const matchesFilters = useCallback(
    (i) => {
      if (labFilter && i.lab !== labFilter) return false;
      if (doctorFilter !== 'ALL' && i.doktorId !== doctorFilter) return false;
      const q = query.trim().toLocaleLowerCase('tr-TR');
      if (q) {
        const hay = `${i.hasta} ${i.isAdi} ${i.protezTuru} ${i.not}`.toLocaleLowerCase('tr-TR');
        if (!hay.includes(q)) return false;
      }
      return true;
    },
    [labFilter, doctorFilter, query]
  );

  const beklenen = useMemo(
    () =>
      items
        .filter((i) => i.yon === 'gelen' && i.durum === 'bekleniyor' && matchesFilters(i))
        .sort((a, b) => (sentDateOf(a) || '9').localeCompare(sentDateOf(b) || '9')),
    [items, matchesFilters, sentDateOf]
  );
  const giden = useMemo(
    () =>
      items
        .filter((i) => i.yon === 'giden' && inPeriod(i.tarih, year, month) && matchesFilters(i))
        .sort((a, b) => b.tarih.localeCompare(a.tarih) || b.createdAt.localeCompare(a.createdAt)),
    [items, year, month, matchesFilters]
  );
  const gelen = useMemo(
    () =>
      items
        .filter(
          (i) =>
            i.yon === 'gelen' && i.durum === 'geldi' && inPeriod(i.tarih, year, month) && matchesFilters(i)
        )
        .sort(
          (a, b) =>
            Number(isLabTarihBelirsiz(a.tarih)) - Number(isLabTarihBelirsiz(b.tarih)) ||
            b.tarih.localeCompare(a.tarih) ||
            b.createdAt.localeCompare(a.createdAt)
        ),
    [items, year, month, matchesFilters]
  );

  const counts = { beklenen: beklenen.length, giden: giden.length, gelen: gelen.length };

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

  const handleFormSubmit = async (data) => {
    const { mode, initial } = form;
    let ok = false;
    if (mode === 'send') {
      ok = await runAction('Gönderim kaydediliyor...', () => addLabGiden(data), 'Gönderim kaydedildi.');
      if (ok) setSection('beklenen');
    } else if (mode === 'gelen') {
      ok = await runAction('Kaydediliyor...', () => addLabGelen(data), 'Lab kaydı eklendi.');
      if (ok) setSection(data.durum === 'bekleniyor' ? 'beklenen' : 'gelen');
    } else {
      ok = await runAction('Güncelleniyor...', () => updateLabIs(initial.id, data), 'Kayıt güncellendi.');
    }
    if (ok) setForm((f) => ({ ...f, open: false }));
  };

  const confirmGeldi = async () => {
    if (!geldiTarget) return;
    if (!geldiBelirsiz && !geldiTarih) {
      showToast?.('Lütfen geliş tarihini seçiniz.', 'error');
      return;
    }
    const target = geldiTarget;
    const finalTarih = geldiBelirsiz ? LAB_TARIH_BELIRSIZ : geldiTarih;
    const ok = await runAction(
      'Kaydediliyor...',
      () => markLabGeldi(target.id, { tarih: finalTarih, not: geldiNot }),
      `${target.hasta} — ${target.isAdi} geldi olarak işaretlendi.`
    );
    if (ok) setGeldiTarget(null);
  };

  const handleExportExcel = () => {
    const list = section === 'beklenen' ? beklenen : section === 'giden' ? giden : gelen;
    if (list.length === 0) {
      showToast?.('Dışa aktarılacak kayıt yok.', 'error');
      return;
    }
    const getDocName = (id) => {
      const f = doctors.find((d) => d.id === id);
      return f ? formatDoctorName(f) : '-';
    };
    const rows = list.map((i) => ({
      Tarih: i.tarih ? (isLabTarihBelirsiz(i.tarih) ? 'Belirsiz' : formatDateTR(i.tarih)) : '-',
      Hasta: i.hasta,
      Hekim: getDocName(i.doktorId),
      'Protez Türü': i.protezTuru,
      İş: i.isAdi,
      Laboratuvar: i.lab,
      'Diş No': i.disNo || '-',
      Renk: i.renk || '-',
      Durum: i.durum,
      Not: i.not || '',
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Lab İşleri');
    XLSX.writeFile(wb, `Klinik_Lab_${section}_${todayIso}.xlsx`);
  };

  const yearOptions = useMemo(() => {
    const arr = [];
    for (let y = now.getFullYear() - 2; y <= now.getFullYear() + 1; y++) arr.push(y);
    return arr;
  }, [now]);

  const activeList = section === 'beklenen' ? beklenen : section === 'giden' ? giden : gelen;

  return (
    <section className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">Laboratuvar Takibi</h2>
            <p className="text-xs text-slate-500">Hekim bazlı giden, beklenen ve gelen protez/lab işleri.</p>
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
            <button
              type="button"
              onClick={() => setForm({ open: true, mode: 'gelen', initial: null })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-teal-800"
            >
              <Plus className="w-4 h-4" />
              Gelen İş Ekle
            </button>
            <button
              type="button"
              onClick={() => setForm({ open: true, mode: 'send', initial: null })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
            >
              <Send className="w-4 h-4" />
              Laba Gönder
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Hasta, iş veya protez ara..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm outline-none"
            />
          </div>
          <div className="sm:col-span-3">
            <DoctorSelect
              id="labDocFilter"
              label=""
              value={doctorFilter}
              onChange={setDoctorFilter}
              doctors={doctors}
              includeAllOption
              allLabel="Tüm Hekimler"
              onlyActive={false}
            />
          </div>
          <div className="sm:col-span-2">
            <select
              value={labFilter}
              onChange={(e) => setLabFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none"
            >
              <option value="">Tüm Lablar</option>
              {LABS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          {section !== 'beklenen' && (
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
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1">
          {SECTIONS.map(({ id, label, Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`py-2 px-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
                  active
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${active ? 'bg-white/20' : 'bg-white text-slate-600'}`}>
                  {counts[id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm divide-y divide-slate-100 overflow-hidden">
        {!loaded ? (
          <div className="p-8 text-center text-sm text-slate-400">Yükleniyor...</div>
        ) : activeList.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">Kayıt bulunmuyor.</div>
        ) : (
          activeList.map((item) => {
            const sentDate = sentDateOf(item);
            const waitDays = sentDate ? daysBetween(sentDate, todayIso) : null;
            return (
              <div key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-bold text-slate-900">{item.hasta}</span>
                    {item.doktorId && <DoctorBadge doktorId={item.doktorId} doctors={doctors} size="xs" />}
                    <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 text-xs font-bold">
                      {item.isAdi}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold">
                      {item.lab}
                    </span>
                    {item.renk && (
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[11px] font-semibold">
                        {item.renk}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap gap-x-3">
                    <span>{item.protezTuru}</span>
                    {item.disNo && <span>Diş: {item.disNo}</span>}
                    {item.tarih && <span>Tarih: {isLabTarihBelirsiz(item.tarih) ? 'Belirsiz' : formatDateTR(item.tarih)}</span>}
                    {waitDays !== null && item.durum === 'bekleniyor' && (
                      <span className={waitDays >= 5 ? 'text-rose-700 font-bold' : ''}>
                        {waitDays} gündür bekleniyor
                      </span>
                    )}
                  </div>
                  {item.not && <p className="text-xs text-slate-600">{item.not}</p>}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {item.yon === 'gelen' && item.durum === 'bekleniyor' && (
                    <button
                      type="button"
                      onClick={() => {
                        setGeldiTarget(item);
                        setGeldiTarih(todayIso);
                        setGeldiNot(item.not || '');
                        setGeldiBelirsiz(false);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Geldi
                    </button>
                  )}
                  {item.yon === 'gelen' && item.durum === 'geldi' && (
                    <button
                      type="button"
                      onClick={() => runAction('Geri alınıyor...', () => revertLabGeldi(item.id), 'Beklenenlere taşındı.')}
                      title="Beklenene Geri Al"
                      className="p-1.5 text-slate-400 hover:text-amber-700 rounded-lg"
                    >
                      <Undo2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setForm({ open: true, mode: 'edit', initial: item })}
                    className="p-1.5 text-slate-400 hover:text-teal-600 rounded-lg"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Geldi Onay Modalı */}
      {geldiTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">Labdan Geldi İşaretle</h3>
              <button type="button" onClick={() => setGeldiTarget(null)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              <strong>{geldiTarget.hasta}</strong> — {geldiTarget.isAdi}
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Geliş Tarihi</label>
              <input
                type="date"
                disabled={geldiBelirsiz}
                value={geldiTarih}
                onChange={(e) => setGeldiTarih(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
              />
              <label className="mt-1.5 inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={geldiBelirsiz}
                  onChange={(e) => setGeldiBelirsiz(e.target.checked)}
                  className="w-4 h-4 rounded text-teal-600"
                />
                Tarih Belirsiz
              </label>
            </div>
            <input
              type="text"
              value={geldiNot}
              onChange={(e) => setGeldiNot(e.target.value)}
              placeholder="Not (opsiyonel)..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setGeldiTarget(null)} className="px-3 py-1.5 text-xs bg-slate-100 rounded-xl">
                Vazgeç
              </button>
              <button type="button" onClick={confirmGeldi} className="px-4 py-1.5 text-xs font-semibold bg-emerald-600 text-white rounded-xl">
                Onayla
              </button>
            </div>
          </div>
        </div>
      )}

      <LabFormModal
        open={form.open}
        mode={form.mode}
        initial={form.initial}
        patients={patients}
        doctors={doctors}
        onClose={() => setForm((f) => ({ ...f, open: false }))}
        onSubmit={handleFormSubmit}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Lab Kaydını Sil"
        message={deleteTarget ? `"${deleteTarget.hasta} - ${deleteTarget.isAdi}" kaydını silmek istiyor musunuz?` : ''}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          const id = deleteTarget?.id;
          setDeleteTarget(null);
          if (id) await runAction('Siliniyor...', () => deleteLabIs(id), 'Lab kaydı silindi.');
        }}
      />
    </section>
  );
}
