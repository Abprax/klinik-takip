import { useMemo, useState } from 'react';
import DisSemasi from './DisSemasi';
import { Download, Pencil, Search, Trash2 } from 'lucide-react';
import { MONTHS_TR } from '../lib/constants';
import { exportWorkbookToExcel } from '../lib/excelExport';
import { sistemOncesiOdeme, tahsilatToplami } from '../lib/odemeTakip';
import { formatPaymentDateLabel, isApproxPaymentDate } from '../lib/paymentCard';
import { PROCEDURE_CATEGORIES } from '../lib/procedureCatalog';
import {
  formatDisNoFdi,
  formatDateTR,
  formatDoctorName,
  formatTL,
  hasTarihBelirsizTag,
  parseNoteMetadata,
  parseTimeRange,
  timeToMinutes,
} from '../lib/utils';
import DoctorSelect, { DoctorBadge } from './DoctorSelect';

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

  // Ödemeler hekime bağlı değildir: hekim seçilse de klinik toplamı gösterilir (etikette belirtilir)
  const donemTahsilati = useMemo(() => tahsilatToplami(payments || []), [payments]);

  const handleExportExcel = async () => {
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
      'Diş No': formatDisNoFdi(r.disNo) || '-',
      Kategori: r.kategori || '-',
      İşlem: r.islem,
      Adet: r.adet,
      'Birim Prim (₺)': r.birimPrim,
      'Toplam Prim (₺)': r.toplamPrim,
      'Tahmini Liste Tutarı (₺)': r.toplamUcret,
      Not: r.not || '',
    }));

    const sheets = [{ name: 'Aylık Kayıtlar', rows }];

    if (payments.length > 0) {
      const payRows = payments.map((p) => ({
        Tarih: isApproxPaymentDate(p) ? `~ ${formatPaymentDateLabel(p)}` : formatDateTR(p.tarih),
        Hasta: p.hasta,
        'Kart Toplamı (₺)': p.toplamTutar || '',
        'Ödenen (₺)': p.tutar,
        Yöntem: p.tutar > 0 ? p.odemeYontemi : '-',
        Açıklama: p.aciklama || '',
        'Dönem Tahsilatına Dahil': sistemOncesiOdeme(p) ? 'Hayır (sistemden önce ödenmiş)' : 'Evet',
      }));
      sheets.push({ name: 'Tahsilatlar', rows: payRows });
    }

    try {
      await exportWorkbookToExcel({ fileName: `Klinik_Rapor_${MONTHS_TR[month - 1]}_${year}.xlsx`, sheets });
    } catch (err) {
      showToast?.(err?.message || 'Excel oluşturulamadı.', 'error');
    }
  };

  return (
    <section className="space-y-3">
      {/* Dönem ve Filtreler */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center gap-3">
          <div className="min-w-0 xl:shrink-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              Aylık Kayıtlar &amp; Finansal Rapor
            </h2>
            <p className="text-sm text-slate-500">
              Hekim, kategori ve hasta bazlı aylık işlem, prim ve tahsilat dökümü.
            </p>
          </div>

          <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <div className="sm:col-span-5 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchPatient}
                onChange={(e) => setSearchPatient(e.target.value)}
                placeholder="Hasta veya işlem ara..."
                className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
              />
            </div>
            <div className="sm:col-span-4">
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
            </div>
            <div className="sm:col-span-3">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:bg-white focus:border-teal-500 outline-none"
              >
                <option value="ALL">Tüm İşlem Kategorileri</option>
                {PROCEDURE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 xl:shrink-0">
            <select
              value={month}
              onChange={(e) => onPeriodChange(year, Number(e.target.value))}
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold outline-none"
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
              className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold outline-none"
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
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition"
            >
              <Download className="w-4 h-4" />
              Excel İndir
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="rounded-xl bg-teal-50 border border-teal-200 px-3.5 py-2.5">
            <div className="text-xs font-semibold text-teal-700">İşlem Adedi</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-teal-900 tabular-nums mt-0.5">
              {filteredTotals.adet}{' '}
              <span className="text-xs sm:text-sm font-medium text-teal-700">
                ({filteredRecords.length} satır)
              </span>
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5">
            <div className="text-xs font-semibold text-emerald-700">Toplam Prim</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-800 tabular-nums mt-0.5">
              {formatTL(filteredTotals.prim)}
            </div>
          </div>
          <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2.5">
            <div className="text-xs font-semibold text-sky-700">Tahmini Liste Tutarı</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-sky-900 tabular-nums mt-0.5">
              {formatTL(filteredTotals.ucret)}
            </div>
          </div>
          <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3.5 py-2.5">
            <div className="text-xs font-semibold text-indigo-700">
              Dönem Tahsilatı{doctorFilter !== 'ALL' ? ' (tüm klinik)' : ''}
            </div>
            <div className="text-2xl sm:text-3xl font-extrabold text-indigo-900 tabular-nums mt-0.5">
              {formatTL(donemTahsilati)}
            </div>
          </div>
        </div>
      </div>

      {/* Kayıt Listesi */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-800">
            İşlem Kayıtları ({filteredRecords.length})
          </h3>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSortOrder('desc')}
              className={`px-2.5 py-1 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                sortOrder === 'desc'
                  ? 'border-teal-600 bg-teal-600 text-white'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Yeniden Eskiye
            </button>
            <button
              type="button"
              onClick={() => setSortOrder('asc')}
              className={`px-2.5 py-1 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                sortOrder === 'asc'
                  ? 'border-teal-600 bg-teal-600 text-white'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              Eskiden Yeniye
            </button>
          </div>
        </div>

        {filteredRecords.length > 0 && (
          <div className="hidden lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1.65fr)_minmax(0,2.2fr)_minmax(0,0.9fr)_minmax(0,1.05fr)_auto] gap-4 px-5 py-1.5 bg-slate-50 border-b border-slate-100 text-xs font-bold uppercase tracking-wide text-slate-500">
            <span>Tarih / Saat</span>
            <span>Hasta / Hekim</span>
            <span>İşlem &amp; Detay</span>
            <span>Adet × Birim</span>
            <span className="text-right">Prim / Ücret</span>
            <span className="text-right">İşlem</span>
          </div>
        )}

        <div className="divide-y divide-slate-100">
          {filteredRecords.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">
              Seçili kriterlere uygun kayıt bulunmuyor.
            </div>
          ) : (
            filteredRecords.map((rec) => {
              const showTeslim =
                rec.teslimDurumu === 'Teslim Edildi' || rec.teslimDurumu === 'Kanal Tamamlandı';
              const meta = parseNoteMetadata(rec.not);
              const isRevised = Boolean(meta.revisedTo);
              const dateDisplay = formatDateTR(rec.tarih, rec.not);
              const isUnknownDate = dateDisplay === 'Tarih Belirsiz';

              return (
                <div
                  key={rec.id}
                  className={`px-4 sm:px-5 py-2 lg:py-2.5 hover:bg-slate-50/70 transition flex items-start justify-between gap-3 lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1.65fr)_minmax(0,2.2fr)_minmax(0,0.9fr)_minmax(0,1.05fr)_auto] lg:items-center lg:gap-4 ${
                    isRevised ? 'opacity-65 bg-slate-50/60' : ''
                  }`}
                >
                  {/* Sütun 1 (lg+): Tarih / Saat */}
                  <div className="hidden lg:flex flex-wrap items-center gap-1.5 min-w-0 tabular-nums">
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                        isUnknownDate
                          ? 'text-amber-800 bg-amber-100/80'
                          : 'text-teal-700 bg-teal-50'
                      }`}
                    >
                      {dateDisplay}
                    </span>
                    {rec.saat && !isUnknownDate && (
                      <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                        {rec.saat}
                      </span>
                    )}
                  </div>

                  {/* Sütun 2: Hasta / Hekim (+ mobil alt satır) */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span
                        className={`lg:hidden text-xs font-semibold px-2 py-0.5 rounded-md ${
                          isUnknownDate
                            ? 'text-amber-800 bg-amber-100/80'
                            : 'text-teal-700 bg-teal-50'
                        }`}
                      >
                        {dateDisplay}
                      </span>
                      {rec.saat && !isUnknownDate && (
                        <span className="lg:hidden text-xs font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                          {rec.saat}
                        </span>
                      )}
                      {onOpenPatient ? (
                        <button
                          type="button"
                          onClick={() => onOpenPatient(rec.hasta)}
                          className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-teal-700 truncate transition text-left"
                        >
                          {rec.hasta}
                        </button>
                      ) : (
                        <span className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 truncate">
                          {rec.hasta}
                        </span>
                      )}
                      <DoctorBadge doktorId={rec.doktorId} doctors={doctors} size="md" />
                    </div>

                    {/* Dar ekran (<lg): işlem ve rozetler 2. satırda */}
                    <div className="lg:hidden mt-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm text-slate-600">
                        <span
                          className={`font-semibold text-slate-800 ${
                            isRevised ? 'line-through text-slate-500' : ''
                          }`}
                        >
                          {rec.islem}
                        </span>
                        <span>•</span>
                        <span className="tabular-nums">
                          {rec.adet} × {formatTL(rec.birimPrim)}
                        </span>
                        {rec.disNo && (
                          <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700">
                            Diş: <DisSemasi disNo={rec.disNo} size="xs" />
                          </span>
                        )}
                        {meta.implantBrand && (
                          <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
                            {meta.implantBrand}
                          </span>
                        )}
                        {meta.isAnamnez && (
                          <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                            Anamnez
                          </span>
                        )}
                        {isRevised && (
                          <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-200 text-slate-700">
                            Revize (0 ₺) → {meta.revisedTo}
                          </span>
                        )}
                        {showTeslim && (
                          <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-100 text-emerald-800">
                            {rec.teslimDurumu}
                          </span>
                        )}
                        {rec.simantasyonDurumu && (
                          <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-sky-100 text-sky-800">
                            {rec.simantasyonDurumu}
                          </span>
                        )}
                      </div>
                      {meta.cleanNote && (
                        <p className="text-xs sm:text-sm text-slate-500">{meta.cleanNote}</p>
                      )}
                    </div>
                  </div>

                  {/* Sütun 3 (lg+): İşlem & Detay */}
                  <div className="hidden lg:flex flex-wrap items-center gap-1.5 min-w-0">
                    <span
                      className={`text-xs sm:text-sm font-semibold text-slate-800 ${
                        isRevised ? 'line-through text-slate-500' : ''
                      }`}
                    >
                      {rec.islem}
                    </span>
                    {rec.disNo && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700">
                        Diş: <DisSemasi disNo={rec.disNo} size="xs" />
                      </span>
                    )}
                    {meta.implantBrand && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-800 border border-indigo-200">
                        {meta.implantBrand}
                      </span>
                    )}
                    {meta.isAnamnez && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                        Anamnez
                      </span>
                    )}
                    {isRevised && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-200 text-slate-700">
                        Revize (0 ₺) → {meta.revisedTo}
                      </span>
                    )}
                    {showTeslim && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-100 text-emerald-800">
                        {rec.teslimDurumu}
                      </span>
                    )}
                    {rec.simantasyonDurumu && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-sky-100 text-sky-800">
                        {rec.simantasyonDurumu}
                      </span>
                    )}
                    {meta.cleanNote && (
                      <span
                        className="text-xs text-slate-500 truncate max-w-full"
                        title={meta.cleanNote}
                      >
                        — {meta.cleanNote}
                      </span>
                    )}
                  </div>

                  {/* Sütun 4 (lg+): Adet × Birim */}
                  <div className="hidden lg:block min-w-0 text-xs sm:text-sm text-slate-600 tabular-nums truncate">
                    {rec.adet} × {formatTL(rec.birimPrim)}
                  </div>

                  {/* Sütun 5: Prim / Ücret */}
                  <div className="text-right shrink-0 tabular-nums">
                    <div
                      className={`text-sm sm:text-[0.9375rem] font-bold ${
                        isRevised
                          ? 'text-slate-400 line-through'
                          : rec.toplamPrim > 0
                          ? 'text-emerald-700'
                          : 'text-slate-400'
                      }`}
                    >
                      {formatTL(rec.toplamPrim)}
                    </div>
                    {(Number(rec.toplamUcret) || 0) > 0 && (
                      <div
                        className={`text-xs font-semibold ${
                          isRevised ? 'line-through text-slate-400' : 'text-sky-700'
                        }`}
                      >
                        Tahmini: {formatTL(rec.toplamUcret)}
                      </div>
                    )}
                  </div>

                  {/* Sütun 6: İşlem Butonları */}
                  <div className="flex items-center justify-end gap-1 shrink-0">
                    {onEditRecord && (
                      <button
                        type="button"
                        onClick={() => onEditRecord(rec)}
                        title="Kaydı Düzenle"
                        className="p-1.5 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    )}
                    {onDeleteRecord && (
                      <button
                        type="button"
                        onClick={() => onDeleteRecord(rec)}
                        title="Kaydı Sil"
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
