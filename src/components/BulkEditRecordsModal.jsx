import { useEffect, useMemo, useState } from 'react';
import { ListChecks, X } from 'lucide-react';
import { FULL_15MIN_SLOTS } from '../lib/constants';
import { bulkUpdateRecords } from '../lib/api';
import {
  formatDateTR,
  getDefaultEndForStart,
  getValidEndSlots,
  parseNoteMetadata,
  toIsoDateLocal,
} from '../lib/utils';
import DisSemasi from './DisSemasi';
import DoctorSelect from './DoctorSelect';
import UnifiedProcedurePicker from './UnifiedProcedurePicker';

// fill: xl+ ekranda açıkken bulunduğu sütunun kalan yüksekliğini doldurur (işlem seçici için)
function FieldToggle({ checked, onChange, title, hint, fill = false, children }) {
  const fillOpen = fill && checked;
  return (
    <div
      className={`min-w-0 rounded-xl border p-3 transition ${
        checked ? 'border-teal-400 bg-teal-50/40' : 'border-slate-200 bg-white'
      } ${fillOpen ? 'xl:flex-1 xl:min-h-0 xl:flex xl:flex-col' : ''}`}
    >
      <label className="shrink-0 flex items-center gap-2 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="w-4 h-4 accent-teal-600"
        />
        <span className="text-sm font-bold text-slate-800">{title}</span>
        {!checked && <span className="text-xs text-slate-400">(değişmez)</span>}
      </label>
      {hint && <p className="shrink-0 mt-1 ml-6 text-xs text-slate-500">{hint}</p>}
      {checked && <div className={`mt-3 min-w-0 ${fillOpen ? 'xl:flex-1 xl:min-h-0' : ''}`}>{children}</div>}
    </div>
  );
}

/**
 * Seçili işlem kayıtlarına ortak tarih / saat / hekim / işlem uygular.
 * Yalnız işaretlenen alanlar değişir; diğerleri her kayıtta olduğu gibi kalır.
 */
export default function BulkEditRecordsModal({
  open,
  records = [],
  doctors = [],
  tarife = [],
  onClose,
  onSaved,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [useTarih, setUseTarih] = useState(false);
  const [tarih, setTarih] = useState(() => toIsoDateLocal(new Date()));
  const [tarihBelirsiz, setTarihBelirsiz] = useState(false);
  const [useSaat, setUseSaat] = useState(false);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [useDoktor, setUseDoktor] = useState(false);
  const [doktorId, setDoktorId] = useState('');
  const [useIslem, setUseIslem] = useState(false);
  const [islem, setIslem] = useState('');
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    setUseTarih(false);
    setTarih(toIsoDateLocal(new Date()));
    setTarihBelirsiz(false);
    setUseSaat(false);
    setStartTime('');
    setEndTime('');
    setUseDoktor(false);
    setDoktorId('');
    setUseIslem(false);
    setIslem('');
    setFormError('');
  }, [open]);

  const validEnds = useMemo(() => getValidEndSlots(startTime), [startTime]);
  const anamnezSayisi = useMemo(
    () => records.filter((r) => parseNoteMetadata(r.not).isAnamnez).length,
    [records]
  );

  if (!open) return null;

  const saatKapali = useTarih && tarihBelirsiz;

  const handleSave = async () => {
    setFormError('');
    const changes = {};
    if (useTarih) {
      if (!tarihBelirsiz && !/^\d{4}-\d{2}-\d{2}$/.test(tarih)) {
        setFormError('Lütfen geçerli bir tarih seçiniz.');
        return;
      }
      changes.tarih = tarihBelirsiz ? 'Belirsiz' : tarih;
    }
    if (useSaat && !saatKapali) {
      changes.saat = startTime ? (endTime ? `${startTime} - ${endTime}` : startTime) : '';
    }
    if (useDoktor) changes.doktorId = doktorId;
    if (useIslem) {
      if (!islem.trim()) {
        setFormError('Lütfen yeni işlemi seçiniz.');
        return;
      }
      changes.islem = islem.trim();
    }
    if (Object.keys(changes).length === 0) {
      setFormError('Değiştirilecek en az bir alanı işaretleyiniz.');
      return;
    }

    showLoading?.(`${records.length} kayıt güncelleniyor...`);
    try {
      const res = await bulkUpdateRecords(records, changes);
      hideLoading?.();
      showToast?.(
        res.errors?.length ? `${res.message} ${res.errors.slice(0, 2).join(' · ')}` : res.message,
        res.errors?.length ? 'error' : 'success'
      );
      if (!res.errors?.length) onClose?.();
      await onSaved?.(res);
    } catch (err) {
      hideLoading?.();
      setFormError(err.message || 'Kayıtlar güncellenemedi.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full sm:w-[96vw] max-w-[1480px] h-[94vh] sm:h-[92vh] flex flex-col overflow-hidden">
        <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-3 border-b border-slate-200 bg-gradient-to-r from-teal-50/80 via-white to-white">
          <div className="min-w-0">
            <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-teal-600" />
              Toplu Hızlı Düzenleme
            </h3>
            <p className="text-sm text-slate-600">
              {records.length} kayıt seçili — yalnız işaretlediğiniz alanlar değişir.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Kapat"
            className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sol: kompakt alanlar · Sağ: işlem seçici (kalan tüm genişlik). xl+ ekranda sütunlar gövde
            yüksekliğine oturur; kısa ekranda satır 32rem altına inmez, gövde kayar. */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 grid grid-cols-1 content-start xl:content-stretch lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[380px_minmax(0,1fr)] xl:grid-rows-[minmax(32rem,1fr)] gap-4">
          <div className="space-y-3 min-w-0 xl:min-h-0 xl:overflow-y-auto xl:pr-1">
            <FieldToggle checked={useTarih} onChange={setUseTarih} title="Tarih">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="date"
                  value={tarih}
                  disabled={tarihBelirsiz}
                  onChange={(e) => setTarih(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none disabled:opacity-50"
                />
                <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tarihBelirsiz}
                    onChange={(e) => setTarihBelirsiz(e.target.checked)}
                    className="w-4 h-4 accent-amber-600"
                  />
                  Tarih Belirsiz
                </label>
              </div>
            </FieldToggle>

            <FieldToggle
              checked={useSaat}
              onChange={setUseSaat}
              title="Saat"
              hint={
                saatKapali
                  ? 'Tarih belirsiz seçildiği için saat yazılmaz.'
                  : 'Tarihi belirsiz kalan ve anamnez kayıtlarına saat yazılmaz.'
              }
            >
              <div className="grid grid-cols-2 gap-3 max-w-sm">
                <select
                  value={startTime}
                  disabled={saatKapali}
                  onChange={(e) => {
                    setStartTime(e.target.value);
                    setEndTime(e.target.value ? getDefaultEndForStart(e.target.value, '') : '');
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-sm outline-none disabled:opacity-50"
                >
                  <option value="">Saat Yok</option>
                  {FULL_15MIN_SLOTS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <select
                  value={endTime}
                  disabled={!startTime || saatKapali}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-sm outline-none disabled:opacity-50"
                >
                  {!startTime ? (
                    <option value="">—</option>
                  ) : (
                    validEnds.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </FieldToggle>

            <FieldToggle
              checked={useDoktor}
              onChange={setUseDoktor}
              title="Hekim"
              hint={anamnezSayisi > 0 ? `Seçimdeki ${anamnezSayisi} anamnez kaydına hekim yazılmaz.` : ''}
            >
              <DoctorSelect
                id="bulkDoctor"
                label=""
                value={doktorId}
                onChange={setDoktorId}
                doctors={doctors}
                onlyActive={false}
                emptyLabel="Hekimsiz (Hekim Atanmadı)"
              />
            </FieldToggle>

            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <div className="text-xs font-bold text-slate-500 mb-2">Seçili kayıtlar</div>
              <ul className="max-h-60 xl:max-h-none overflow-y-auto divide-y divide-slate-200 text-sm">
                {records.map((r) => (
                  <li key={r.id} className="py-2 first:pt-0 last:pb-0 text-slate-700 space-y-1 min-w-0">
                    <div className="font-semibold leading-snug break-words">{r.islem}</div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-xs font-semibold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded">
                        {formatDateTR(r.tarih, r.not)}
                      </span>
                      {r.disNo && (
                        <span className="min-w-0 text-xs text-slate-500 break-words">
                          Diş <DisSemasi disNo={r.disNo} size="xs" />
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="min-w-0 flex flex-col xl:min-h-0">
            <FieldToggle
              fill
              checked={useIslem}
              onChange={setUseIslem}
              title="İşlem"
              hint="İşlem değişince prim tarifeden yeniden hesaplanır, hasta ücreti işlemin tarife ücretine döner (primsiz / anamnez kayıtlar 0 ₺ kalır)."
            >
              <UnifiedProcedurePicker
                variant="workspace"
                fillHeight
                value={islem}
                onChange={(val) => setIslem(val)}
                tarife={tarife}
                label="Yeni İşlem *"
              />
            </FieldToggle>
          </div>
        </div>

        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-t border-slate-200 bg-slate-50/60">
          <div className="text-sm font-medium text-rose-600 min-h-[1.25rem]">{formError}</div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl transition"
            >
              Vazgeç
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 text-sm font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition"
            >
              {records.length} Kaydı Güncelle
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
