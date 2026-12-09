import { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import * as XLSX from 'xlsx';
import { MONTHS_TR } from '../lib/constants';
import { PROCEDURE_CATEGORIES } from '../lib/procedureCatalog';
import { formatDateTR, formatDoctorName, formatTL, hasTarihBelirsizTag, parseTimeRange, timeToMinutes } from '../lib/utils';
import DoctorSelect from './DoctorSelect';
import { RecordItemCard } from './SharedUI';

function getRecordStartMinutes(saatStr) {
  const { start } = parseTimeRange(saatStr);
  const mins = timeToMinutes(start);
  return Number.isNaN(mins) ? null : mins;
}

function compareRecords(a, b, order = 'desc') {
  const aBel = a?.tarih === 'Belirsiz' || hasTarihBelirsizTag(a?.not);
  const bBel = b?.tarih === 'Belirsiz' || hasTarihBelirsizTag(b?.not);
  const da = !aBel && /^\d{4}-\d{2}-\d{2}$/.test(String(a?.tarih || '').trim()) ? a.tarih.trim() : '';
  const db = !bBel && /^\d{4}-\d{2}-\d{2}$/.test(String(b?.tarih || '').trim()) ? b.tarih.trim() : '';
  if (da !== db) {
    if (!da) return order === 'desc' ? 1 : -1;
    if (!db) return order === 'desc' ? -1 : 1;
    return order === 'desc' ? db.localeCompare(da) : da.localeCompare(db);
  }
  const ta = getRecordStartMinutes(a?.saat);
  const tb = getRecordStartMinutes(b?.saat);
  if (ta !== tb) {
    if (ta === null) return 1;
    if (tb === null) return -1;
    return order === 'desc' ? tb - ta : ta - tb;
  }
  return 0;
}

export default function ReportTab({
  year,
  month,
  records = [],
  payments = [],
  doctors = [],
  onPeriodChange,
  onEditRecord,
  onDeleteRecord,
  onOpenPatient,
  showToast,
}) {
  const [searchPatient, setSearchPatient] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState('desc');

  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(() => {
    const arr = [];
    for (let y = currentYear - 3; y <= currentYear + 1; y++) arr.push(y);
    return arr;
  }, [currentYear]);

  const filteredRecords = useMemo(() => {
    const q = searchPatient.trim().toLocaleLowerCase('tr-TR');
    const list = (records || []).filter((r) => {
      if (doctorFilter !== 'ALL' && r.doktorId !== doctorFilter) return false;
      if (categoryFilter !== 'ALL' && r.kategori !== categoryFilter) return false;
      if (q && !r.hasta.toLocaleLowerCase('tr-TR').includes(q) && !r.islem.toLocaleLowerCase('tr-TR').includes(q)) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => compareRecords(a, b, sortOrder));
  }, [records, searchPatient, doctorFilter, categoryFilter, sortOrder]);

  const filteredTotals = useMemo(() => {
    return filteredRecords.reduce(
      (acc, r) => {
        acc.prim += r.toplamPrim;
        acc.ucret += r.toplamUcret;
        acc.adet += r.adet;
        return acc;
      },
      { prim: 0, ucret: 0, adet: 0 }
    );
  }, [filteredRecords]);

  const filteredPaymentsTotal = useMemo(() => {
    return (payments || [])
      .filter((p) => doctorFilter === 'ALL' || p.doktorId === doctorFilter)
      .reduce((s, p) => s + p.tutar, 0);
  }, [payments, doctorFilter]);

  const handleExportExcel = () => {
    if (!filteredRecords.length) {
      showToast('Dışa aktarılacak kayıt bulunmuyor.', 'error');
      return;
    }

    const getDocName = (id) => {
      const found = doctors.find((d) => d.id === id);
      return found ? formatDoctorName(found) : 'Atanmamış';
    };

    const rows = filteredRecords.map((r) => ({
      Tarih: formatDateTR(r.tarih),
      Saat: r.saat || '-',
      Hekim: getDocName(r.doktorId),
      Hasta: r.hasta,
      'Diş No': r.disNo || '-',
      Kategori: r.kategori || '-',
      İşlem: r.islem,
      Adet: r.adet,
      'Birim Prim (₺)': r.birimPrim,
      'Toplam Prim (₺)': r.toplamPrim,
      'Hasta Ücreti (₺)': r.toplamUcret,
      Not: r.not || '',
    }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Aylık Kayıtlar');

    if (payments.length > 0) {
      const payRows = payments.map((p) => ({
        Tarih: formatDateTR(p.tarih),
        Hasta: p.hasta,
        Hekim: getDocName(p.doktorId),
        'Kart Toplamı (₺)': p.toplamTutar || '',
        'Ödenen (₺)': p.tutar,
        Yöntem: p.tutar > 0 ? p.odemeYontemi : '-',
        Açıklama: p.aciklama || '',
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(payRows), 'Tahsilatlar');
    }

    XLSX.writeFile(wb, `Klinik_Rapor_${MONTHS_TR[month - 1]}_${year}.xlsx`);
  };

  return (
    <section className="space-y-4">
      {/* Dönem ve Filtreler */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Aylık Kayıtlar &amp; Finansal Rapor
            </h2>
            <p className="text-xs text-slate-500">
              Hekim, kategori ve hasta bazlı aylık işlem, prim ve tahsilat dökümü.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={month}
              onChange={(e) => onPeriodChange(year, Number(e.target.value))}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold outline-none"
            >
              {MONTHS_TR.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={year}
              onChange={(e) => onPeriodChange(Number(e.target.value), month)}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold outline-none"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition"
            >
              <Download className="w-4 h-4" />
              Excel İndir
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchPatient}
              onChange={(e) => setSearchPatient(e.target.value)}
              placeholder="Hasta veya işlem ara..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
            />
          </div>
          <DoctorSelect
            id="reportDocFilter"
            label=""
            value={doctorFilter}
            onChange={setDoctorFilter}
            doctors={doctors}
            includeAllOption
            allLabel="Tüm Hekimler"
            onlyActive={false}
          />
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none"
          >
            <option value="ALL">Tüm İşlem Kategorileri</option>
            {PROCEDURE_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-teal-50 border border-teal-200 p-3">
            <div className="text-[11px] font-semibold text-teal-700">İşlem Adedi</div>
            <div className="text-lg font-extrabold text-teal-900">
              {filteredTotals.adet} <span className="text-xs font-normal">({filteredRecords.length} satır)</span>
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
            <div className="text-[11px] font-semibold text-emerald-700">Toplam Prim</div>
            <div className="text-lg font-extrabold text-emerald-800">{formatTL(filteredTotals.prim)}</div>
          </div>
          <div className="rounded-xl bg-sky-50 border border-sky-200 p-3">
            <div className="text-[11px] font-semibold text-sky-700">Üretilen Hasta Ücreti</div>
            <div className="text-lg font-extrabold text-sky-900">{formatTL(filteredTotals.ucret)}</div>
          </div>
          <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3">
            <div className="text-[11px] font-semibold text-indigo-700">Dönem Tahsilatı</div>
            <div className="text-lg font-extrabold text-indigo-900">{formatTL(filteredPaymentsTotal)}</div>
          </div>
        </div>
      </div>

      {/* Kayıt Listesi */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-800">
            İşlem Kayıtları ({filteredRecords.length})
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSortOrder('desc')}
              className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                sortOrder === 'desc' ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-200 text-slate-600'
              }`}
            >
              Yeniden Eskiye
            </button>
            <button
              type="button"
              onClick={() => setSortOrder('asc')}
              className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${
                sortOrder === 'asc' ? 'border-teal-600 bg-teal-600 text-white' : 'border-slate-200 text-slate-600'
              }`}
            >
              Eskiden Yeniye
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredRecords.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Seçili kriterlere uygun kayıt bulunmuyor.
            </div>
          ) : (
            filteredRecords.map((rec) => (
              <RecordItemCard
                key={rec.id}
                rec={rec}
                doctors={doctors}
                onEdit={onEditRecord}
                onDelete={onDeleteRecord}
                onOpenPatient={onOpenPatient}
              />
            ))
          )}
        </div>
      </div>
    </section>
  );
}
