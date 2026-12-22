import { useMemo, useState } from 'react';
import { Ban, ChevronLeft, ChevronRight, Columns3, List, MessageCircle, Plus } from 'lucide-react';
import { DAYS_TR, HOUR_SLOTS, MONTHS_TR, SHIFT_TYPES } from '../lib/constants';

const SHIFT_SELECT_LABELS = {
  Sabahçı: 'Sabahçı (09:30-18:30)',
  Akşamcı: 'Akşamcı (12:00-21:00)',
  'Tam Gün': 'Tam Gün (09:00-21:00)',
  İzinli: 'İzinli (Çalışmıyor)',
};
import {
  formatDisNoFdi,
  addDaysIso,
  formatDateTR,
  formatDoctorName,
  getDoctorColorStyles,
  getMondayOfWeek,
  isHekimGunde,
  isHourOffHours,
  isUzmanHekim,
  parseIsoDateLocal,
  parseNoteMetadata,
  toIsoDateLocal,
} from '../lib/utils';

function apptNote(appt) {
  return String(parseNoteMetadata(appt?.not || '').cleanNote || '').trim();
}
import { useRole } from '../lib/role';
import { useDefter } from '../lib/gorunum';
import GunCizelgesi from './defter/GunCizelgesi';
import DoctorSelect, { DoctorBadge } from './DoctorSelect';

function ShiftPill({ tip }) {
  const defter = useDefter();
  if (defter) return <span className="text-xs">{tip || 'Vardiya yok'}</span>;
  if (!tip) return <span className="text-xs text-slate-400">Vardiya Yok</span>;
  if (tip === 'Sabahçı') {
    return (
      <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
        Sabahçı (09:30-18:30)
      </span>
    );
  }
  if (tip === 'Akşamcı') {
    return (
      <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
        Akşamcı (12:00-21:00)
      </span>
    );
  }
  if (tip === 'Tam Gün') {
    return (
      <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
        Tam Gün
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-slate-200 text-slate-700">
      İzinli
    </span>
  );
}

function StatusBadge({ durum }) {
  if (durum === 'Tamamlandı') {
    return <span className="px-1.5 py-0.5 rounded text-xs font-bold bg-emerald-100 text-emerald-800">Tamamlandı</span>;
  }
  if (durum === 'Gelmedi') {
    return <span className="px-1.5 py-0.5 rounded text-xs font-extrabold bg-rose-600 text-white uppercase">GELMEDİ</span>;
  }
  if (durum === 'İptal') {
    return <span className="px-1.5 py-0.5 rounded text-xs font-bold bg-rose-100 text-rose-800">İptal</span>;
  }
  return <span className="px-1.5 py-0.5 rounded text-xs font-bold bg-sky-100 text-sky-800">Planlandı</span>;
}

function WaReminderTag({ status }) {
  if (status === 'gonderildi') {
    return (
      <span className="px-1.5 py-0.5 rounded text-xs font-bold bg-emerald-100 text-emerald-800">
        WA Hatırlatıldı
      </span>
    );
  }
  if (status === 'bekliyor') {
    return (
      <span className="px-1.5 py-0.5 rounded text-xs font-bold bg-amber-100 text-amber-800">
        WA Kuyrukta
      </span>
    );
  }
  if (status === 'gonderiliyor') {
    return (
      <span className="px-1.5 py-0.5 rounded text-xs font-bold bg-sky-100 text-sky-800">
        WA Kuyrukta
      </span>
    );
  }
  if (status === 'hata') {
    return (
      <span className="px-1.5 py-0.5 rounded text-xs font-bold bg-rose-100 text-rose-800">
        WA Hata
      </span>
    );
  }
  return null;
}

function waStatusKey(appt) {
  return `${appt.id}|${appt.tarih}|${appt.baslangicSaati}`;
}

export default function ScheduleTab({
  scheduleView,
  scheduleDate,
  shifts = {},
  appointments = [],
  doctors = [],
  onChangeView,
  onNavigate,
  onGoToday,
  onJumpToDaily,
  onSaveShift,
  onOpenApptModal,
  onMarkNoShow,
  onAppointmentArrived,
  onDeleteAppt,
  onOpenPatient,
  waReminderSummary = null,
  waReminderStatusByAppt = {},
  onOpenWaReminders,
}) {
  const { isAdmin } = useRole();
  const defter = useDefter();
  const [doctorFilter, setDoctorFilter] = useState('ALL');

  const waDotClass =
    waReminderSummary?.bridgeOnline && waReminderSummary?.active
      ? 'bg-emerald-500'
      : waReminderSummary?.bridgeOnline
      ? 'bg-amber-400'
      : 'bg-slate-400';
  const waDotTitle =
    waReminderSummary?.bridgeOnline && waReminderSummary?.active
      ? 'Köprü bağlı, otomatik hatırlatma açık'
      : waReminderSummary?.bridgeOnline
      ? 'Köprü bağlı, otomatik hatırlatma kapalı'
      : 'Köprü çevrimdışı';
  const [dailyLayout, setDailyLayout] = useState('columns'); // 'columns' | 'list'

  const d = parseIsoDateLocal(scheduleDate);
  const periodTitle =
    scheduleView === 'daily'
      ? `${d.getDate()} ${MONTHS_TR[d.getMonth()]} ${d.getFullYear()} ${DAYS_TR[d.getDay()]}`
      : scheduleView === 'weekly'
      ? (() => {
          const mon = getMondayOfWeek(scheduleDate);
          const sun = addDaysIso(mon, 6);
          return `Haftalık Çizelge: ${formatDateTR(mon)} – ${formatDateTR(sun)}`;
        })()
      : `${MONTHS_TR[d.getMonth()]} ${d.getFullYear()} — Aylık Vardiya & Randevu Takvimi`;

  // "Bugün" butonu: seçili dönem bugünü içeriyorsa "Bugün", değilse seçili tarihi gösterir.
  const todayIso = toIsoDateLocal(new Date());
  const isTodayInView =
    scheduleView === 'daily'
      ? scheduleDate === todayIso
      : scheduleView === 'weekly'
      ? getMondayOfWeek(scheduleDate) === getMondayOfWeek(todayIso)
      : scheduleDate.slice(0, 7) === todayIso.slice(0, 7);
  const navButtonLabel = isTodayInView
    ? 'Bugün'
    : scheduleView === 'daily'
    ? `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')} ${DAYS_TR[d.getDay()]}`
    : scheduleView === 'weekly'
    ? `${formatDateTR(getMondayOfWeek(scheduleDate)).slice(0, 5)} haftası`
    : `${MONTHS_TR[d.getMonth()]} ${d.getFullYear()}`;

  const visibleAppts = useMemo(() => {
    if (doctorFilter === 'ALL') return appointments;
    return appointments.filter((a) => a.doktorId === doctorFilter);
  }, [appointments, doctorFilter]);

  const dayShifts = shifts[scheduleDate] || {};
  const dayAppts = visibleAppts.filter((a) => a.tarih === scheduleDate);

  const columnsToShow = useMemo(() => {
    if (doctorFilter !== 'ALL') {
      return (doctors || []).filter((doc) => doc.id === doctorFilter);
    }
    // Pasif hekim yalnızca randevusu varsa, uzman hekim yalnızca geldiği gün sütun olarak görünür.
    const withAppts = new Set(dayAppts.map((a) => a.doktorId));
    return (doctors || []).filter((doc) =>
      isHekimGunde(doc, dayShifts[doc.id]?.vardiyaTipi, withAppts.has(doc.id))
    );
  }, [doctors, doctorFilter, dayAppts, dayShifts]);

  const gelmeyenUzmanlar =
    isAdmin && scheduleView === 'daily' && doctorFilter === 'ALL'
      ? (doctors || []).filter((doc) => doc.aktif !== false && isUzmanHekim(doc) && !columnsToShow.includes(doc))
      : [];

  const weekDays = useMemo(() => {
    const mon = getMondayOfWeek(scheduleDate);
    return Array.from({ length: 7 }, (_, i) => addDaysIso(mon, i));
  }, [scheduleDate]);

  const monthCells = useMemo(() => {
    const first = new Date(d.getFullYear(), d.getMonth(), 1);
    const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    const startOffset = (first.getDay() + 6) % 7;
    const cells = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      cells.push(iso);
    }
    return cells;
  }, [d]);

  return (
    <section className="space-y-3">
      {/* Üst Kontroller */}
      {defter ? (
        <header className="pb-3 space-y-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <h1 className="df-baslik">
              {scheduleView === 'daily'
                ? `${d.getDate()} ${MONTHS_TR[d.getMonth()]} ${DAYS_TR[d.getDay()]}`
                : scheduleView === 'weekly'
                ? `${formatDateTR(weekDays[0]).slice(0, 5)} – ${formatDateTR(weekDays[6]).slice(0, 5)}`
                : `${MONTHS_TR[d.getMonth()]} ${d.getFullYear()}`}
            </h1>
            <div className="flex gap-1.5">
              <button type="button" className="df-cizgi min-w-11" aria-label="Önceki" onClick={() => onNavigate(-1)}>
                ‹
              </button>
              <button type="button" className="df-cizgi" onClick={onGoToday}>
                Bugün
              </button>
              <button type="button" className="df-cizgi min-w-11" aria-label="Sonraki" onClick={() => onNavigate(1)}>
                ›
              </button>
            </div>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <select
                aria-label="Hekim"
                className="df-secim"
                value={doctorFilter}
                onChange={(e) => setDoctorFilter(e.target.value)}
              >
                <option value="ALL">Tüm hekimler</option>
                {doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {formatDoctorName(doc)}
                  </option>
                ))}
              </select>
              <select
                aria-label="Görünüm"
                className="df-secim"
                value={scheduleView === 'daily' && dailyLayout === 'list' ? 'list' : scheduleView}
                onChange={(e) => {
                  const v = e.target.value;
                  setDailyLayout(v === 'list' ? 'list' : 'columns');
                  const hedef = v === 'list' ? 'daily' : v;
                  if (hedef !== scheduleView) onChangeView(hedef);
                }}
              >
                <option value="daily">Günlük</option>
                <option value="weekly">Haftalık</option>
                <option value="monthly">Aylık</option>
                <option value="list">Liste</option>
              </select>
              {onOpenWaReminders && (
                <button type="button" title={waDotTitle} onClick={onOpenWaReminders} className="df-cizgi gap-2">
                  WhatsApp hatırlatma
                  {!waReminderSummary?.bridgeOnline && <span className="text-sm df-amb">kapalı</span>}
                </button>
              )}
              <button
                type="button"
                className="df-dolu"
                onClick={() =>
                  onOpenApptModal({
                    editingAppt: null,
                    defaultDate: scheduleDate,
                    defaultStart: '09:00',
                    defaultDoktorId: doctorFilter !== 'ALL' ? doctorFilter : '',
                  })
                }
              >
                Randevu ver
              </button>
            </div>
          </div>
          {gelmeyenUzmanlar.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 text-[0.9375rem]">
              <span className="df-mut">Bu gün gelmeyen uzmanlar:</span>
              {gelmeyenUzmanlar.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  className="df-yazi"
                  title={`${doc.uzmanlik}, bu güne ekle`}
                  onClick={() => onSaveShift(scheduleDate, 'Tam Gün', doc.id)}
                >
                  {formatDoctorName(doc)} ekle
                </button>
              ))}
            </div>
          )}
        </header>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm space-y-2.5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">{periodTitle}</h2>
              <p className="text-sm text-slate-500">
                Hekim sütunlu günlük ajanda, vardiya yönetimi, haftalık ve aylık randevu takvimi.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                {[
                  { id: 'daily', label: 'Günlük' },
                  { id: 'weekly', label: 'Haftalık' },
                  { id: 'monthly', label: 'Aylık' },
                ].map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onChangeView(v.id)}
                    className={`px-3.5 py-1 rounded-lg text-sm font-semibold transition ${
                      scheduleView === v.id ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {v.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onNavigate(-1)}
                  className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onGoToday}
                  title={isTodayInView ? 'Bugün' : 'Bugüne dön'}
                  className={`px-3.5 py-1.5 rounded-xl border text-sm font-semibold whitespace-nowrap ${
                    isTodayInView
                      ? 'border-slate-200 hover:bg-slate-50'
                      : 'border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100'
                  }`}
                >
                  {navButtonLabel}
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(1)}
                  className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {onOpenWaReminders && (
                <button
                  type="button"
                  onClick={onOpenWaReminders}
                  title={waDotTitle}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 shadow-xs transition"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-600" />
                  WhatsApp Hatırlatma
                  <span className={`w-2 h-2 rounded-full ${waDotClass}`} />
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  onOpenApptModal({
                    editingAppt: null,
                    defaultDate: scheduleDate,
                    defaultStart: '09:00',
                    defaultDoktorId: doctorFilter !== 'ALL' ? doctorFilter : '',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow-xs transition"
              >
                <Plus className="w-4 h-4" />
                Randevu Ekle
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div className="w-full sm:w-72">
              <DoctorSelect
                id="scheduleDocFilter"
                label=""
                value={doctorFilter}
                onChange={setDoctorFilter}
                doctors={doctors}
                includeAllOption
                allLabel="Tüm Hekimler"
                onlyActive={false}
              />
            </div>

            {gelmeyenUzmanlar.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 sm:mr-auto">
                <span className="text-sm text-slate-600">Bu gün gelecek uzman:</span>
                {gelmeyenUzmanlar.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => onSaveShift(scheduleDate, 'Tam Gün', doc.id)}
                    title={`${doc.uzmanlik} — bu güne ekle`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:border-teal-400 hover:bg-teal-50 text-sm font-semibold text-slate-700 transition"
                  >
                    <Plus className="w-4 h-4" />
                    {formatDoctorName(doc)}
                  </button>
                ))}
              </div>
            )}

            {scheduleView === 'daily' && (
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setDailyLayout('columns')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-sm font-semibold ${
                    dailyLayout === 'columns' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Columns3 className="w-4 h-4" />
                  Doktor Sütunları
                </button>
                <button
                  type="button"
                  onClick={() => setDailyLayout('list')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-sm font-semibold ${
                    dailyLayout === 'list' ? 'bg-white text-teal-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <List className="w-4 h-4" />
                  Liste
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* GÜNLÜK GÖRÜNÜM */}
      {scheduleView === 'daily' && (
        defter && dailyLayout === 'columns' && columnsToShow.length > 0 ? (
          <GunCizelgesi
            tarih={scheduleDate}
            hekimler={columnsToShow}
            tumHekimler={doctors}
            randevular={dayAppts}
            vardiyalar={dayShifts}
            waDurumu={(appt) => waReminderStatusByAppt[waStatusKey(appt)]}
            onSaveShift={onSaveShift}
            onOpenApptModal={onOpenApptModal}
            onArrived={onAppointmentArrived}
            onNoShow={onMarkNoShow}
            onDelete={onDeleteAppt}
            onOpenPatient={onOpenPatient}
          />
        ) : dailyLayout === 'columns' && columnsToShow.length > 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-x-auto">
            <div
              className="min-w-[42rem] grid divide-x divide-slate-200"
              style={{
                gridTemplateColumns: `4.5rem repeat(${columnsToShow.length}, minmax(13rem, 1fr))`,
              }}
            >
              {/* Header Row */}
              <div className="px-2 py-2 bg-slate-50 border-b border-slate-200 text-xs sm:text-sm font-bold text-slate-500 flex items-center justify-center">
                Saat
              </div>
              {columnsToShow.map((doc) => {
                const st = getDoctorColorStyles(doc.renk);
                const docShift = dayShifts[doc.id]?.vardiyaTipi || '';
                return (
                  <div
                    key={doc.id}
                    className={`px-2.5 py-2 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center gap-1.5 xl:gap-2 ${st.bg}`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0 xl:flex-1">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${st.dot}`} />
                      <span className={`text-sm font-bold truncate ${st.text}`}>
                        {formatDoctorName(doc)}
                      </span>
                    </div>
                    <select
                      value={docShift}
                      onChange={(e) => onSaveShift(scheduleDate, e.target.value, doc.id)}
                      className="w-full xl:w-auto xl:max-w-[14rem] rounded-lg border border-slate-300/80 bg-white px-2 py-1 text-xs sm:text-sm font-semibold text-slate-700 outline-none"
                    >
                      <option value="">{isUzmanHekim(doc) && docShift ? 'Bu gün gelmiyor' : 'Vardiya Seç...'}</option>
                      {SHIFT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {SHIFT_SELECT_LABELS[t] || t}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}

              {/* Hour Rows */}
              {HOUR_SLOTS.map((hour) => {
                const hh = String(hour).padStart(2, '0');
                return (
                  <div key={hour} className="contents">
                    <div className="px-1 py-2 border-b border-slate-100 bg-slate-50/50 text-sm font-bold text-slate-600 tabular-nums flex items-start justify-center">
                      {hh}:00
                    </div>
                    {columnsToShow.map((doc) => {
                      const docShift = dayShifts[doc.id]?.vardiyaTipi || '';
                      const offHours = isHourOffHours(hour, docShift);
                      const isLeave = docShift === 'İzinli';
                      const slotAppts = dayAppts.filter((a) => {
                        if (a.doktorId !== doc.id) return false;
                        const h = parseInt((a.baslangicSaati || '').split(':')[0], 10);
                        return h === hour;
                      });
                      const st = getDoctorColorStyles(doc.renk);
                      const offHint = isLeave
                        ? 'Hekim bu gün izinli'
                        : docShift === 'Sabahçı'
                        ? "Sabahçı mesaisi 18:30'da biter"
                        : docShift === 'Akşamcı'
                        ? "Akşamcı mesaisi 12:00'de başlar"
                        : 'Mesai dışı saat';
                      const boundaryNote =
                        !offHours && docShift === 'Sabahçı'
                          ? hour === 9
                            ? "09:30'da başlar"
                            : hour === 18
                            ? "18:30'da biter"
                            : ''
                          : '';
                      const cellDefaultStart =
                        docShift === 'Sabahçı' && hour === 9 ? '09:30' : `${hh}:00`;

                      return (
                        <div
                          key={`${hour}-${doc.id}`}
                          className={`group p-1.5 border-b border-slate-100 min-h-[4.5rem] space-y-1 transition ${
                            isLeave
                              ? 'schedule-leave-hours'
                              : offHours
                              ? 'schedule-off-hours'
                              : 'bg-white'
                          }`}
                        >
                          {slotAppts.map((appt) => (
                            <div
                              key={appt.id}
                              className={`rounded-xl border px-2 py-1.5 text-xs sm:text-sm space-y-1 shadow-2xs ${st.bg} ${st.border}`}
                            >
                              {/* Satır 1: saat • hasta • durum (geniş sütunda tek satır) */}
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-bold text-slate-700 tabular-nums shrink-0">
                                  {appt.baslangicSaati}
                                  {appt.bitisSaati ? `-${appt.bitisSaati}` : ''}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onOpenPatient?.(appt.hasta)}
                                  title={appt.hasta}
                                  className="flex-1 min-w-0 font-bold text-slate-900 hover:text-teal-700 text-left truncate"
                                >
                                  {appt.hasta}
                                </button>
                                <span className="shrink-0 inline-flex items-center gap-1">
                                  <WaReminderTag status={waReminderStatusByAppt[waStatusKey(appt)]} />
                                  <StatusBadge durum={appt.durum} />
                                </span>
                              </div>
                              {/* Satır 2: işlem + diş (butonlardan bağımsız, tam genişlik) */}
                              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0">
                                <span className="min-w-0 text-xs sm:text-sm font-medium text-slate-800 leading-snug break-words">
                                  {appt.islem}
                                </span>
                                {appt.disNo && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-white/80 border border-slate-300/80 text-slate-800 text-xs font-bold">
                                    Diş: {formatDisNoFdi(appt.disNo)}
                                  </span>
                                )}
                              </div>
                              {/* Satır 3: not */}
                              {apptNote(appt) && (
                                <div
                                  className="text-xs text-amber-900 bg-amber-50 border border-amber-200/80 rounded-md px-1.5 py-0.5 break-words"
                                  title={apptNote(appt)}
                                >
                                  {defter ? '' : '📝 '}{apptNote(appt)}
                                </div>
                              )}
                              {/* Satır 4: aksiyonlar (sağa yaslı) */}
                              <div className="flex flex-wrap justify-end gap-1">
                                {appt.durum === 'Planlandı' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => onAppointmentArrived?.(appt)}
                                      className="px-1.5 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                                    >
                                      Geldi
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onMarkNoShow?.(appt)}
                                      className="px-1.5 py-0.5 rounded-md bg-rose-100 hover:bg-rose-200 text-rose-800 text-xs font-semibold"
                                    >
                                      Gelmedi
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => onOpenApptModal({ editingAppt: appt })}
                                  className="px-1.5 py-0.5 rounded-md bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold"
                                >
                                  Düzenle
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteAppt?.(appt)}
                                  className="px-1.5 py-0.5 rounded-md bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-semibold"
                                >
                                  Sil
                                </button>
                              </div>
                            </div>
                          ))}

                          {offHours ? (
                            <div className="flex flex-col items-center justify-center gap-1 py-1">
                              <span
                                title={offHint}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-bold ${
                                  isLeave
                                    ? 'border-rose-200 bg-rose-100/90 text-rose-700'
                                    : 'border-slate-300/80 bg-white/80 text-slate-500'
                                }`}
                              >
                                <Ban className="w-3.5 h-3.5" />
                                {isLeave ? 'İzinli' : 'Mesai Dışı'}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenApptModal({
                                    editingAppt: null,
                                    defaultDate: scheduleDate,
                                    defaultStart: `${hh}:00`,
                                    defaultDoktorId: doc.id,
                                  })
                                }
                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition text-xs font-medium text-slate-500 hover:text-teal-700"
                              >
                                + İstisna Ekle
                              </button>
                            </div>
                          ) : (
                            <>
                              {boundaryNote && (
                                <div className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200/80 text-xs font-semibold text-amber-800 text-center">
                                  {boundaryNote}
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenApptModal({
                                    editingAppt: null,
                                    defaultDate: scheduleDate,
                                    defaultStart: cellDefaultStart,
                                    defaultDoktorId: doc.id,
                                  })
                                }
                                className="w-full py-0.5 rounded-lg border border-dashed border-slate-200 hover:border-teal-400 hover:bg-teal-50/40 text-xs font-semibold text-slate-400 hover:text-teal-700 transition"
                              >
                                + Ekle
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Liste Günlük Görünüm */
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 flex items-center justify-between">
              <span className="text-base font-bold text-slate-800">
                {scheduleDate === toIsoDateLocal(new Date())
                  ? 'Bugünün Randevuları'
                  : `${formatDateTR(scheduleDate)} ${DAYS_TR[d.getDay()]} Randevuları`}{' '}
                ({dayAppts.length})
              </span>
            </div>
            {dayAppts.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                {scheduleDate === toIsoDateLocal(new Date())
                  ? 'Bugün için planlanmış randevu bulunmuyor.'
                  : `${formatDateTR(scheduleDate)} tarihi için planlanmış randevu bulunmuyor.`}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {dayAppts.map((appt) => (
                  <div
                    key={appt.id}
                    className="px-4 sm:px-5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 lg:gap-4 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      {/* 1. satır: saat • hasta • hekim • durum / WA */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md tabular-nums">
                          {appt.baslangicSaati}
                          {appt.bitisSaati ? ` - ${appt.bitisSaati}` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenPatient?.(appt.hasta)}
                          className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-teal-700"
                        >
                          {appt.hasta}
                        </button>
                        <DoctorBadge doktorId={appt.doktorId} doctors={doctors} size="md" />
                        <StatusBadge durum={appt.durum} />
                        <WaReminderTag status={waReminderStatusByAppt[waStatusKey(appt)]} />
                      </div>
                      {/* 2. satır: işlem • diş rozeti • not */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                        <span className="min-w-0 text-sm text-slate-700 font-medium break-words">
                          {appt.islem}
                        </span>
                        {appt.disNo && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-300/80 text-slate-800 text-xs font-bold">
                            Diş: {formatDisNoFdi(appt.disNo)}
                          </span>
                        )}
                        {apptNote(appt) && (
                          <span className="inline-block text-xs text-amber-900 bg-amber-50 border border-amber-200/80 rounded-md px-1.5 py-0.5 break-words">
                            {defter ? '' : '📝 '}{apptNote(appt)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {appt.durum === 'Planlandı' && (
                        <>
                          <button
                            type="button"
                            onClick={() => onAppointmentArrived?.(appt)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold"
                          >
                            Geldi / İşle
                          </button>
                          <button
                            type="button"
                            onClick={() => onMarkNoShow?.(appt)}
                            className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 text-xs sm:text-sm font-semibold"
                          >
                            Gelmedi
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenApptModal({ editingAppt: appt })}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Düzenle
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAppt?.(appt)}
                        className="px-2.5 py-1 rounded-lg border border-rose-200 text-xs sm:text-sm font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        Sil
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      )}

      {/* HAFTALIK GÖRÜNÜM */}
      {scheduleView === 'weekly' && (
        <div className="grid grid-cols-1 md:grid-cols-7 gap-2.5">
          {weekDays.map((iso) => {
            const dt = parseIsoDateLocal(iso);
            const isToday = iso === toIsoDateLocal(new Date());
            const list = visibleAppts.filter((a) => a.tarih === iso);
            const wDayShifts = Object.values(shifts[iso] || {});
            return (
              <div
                key={iso}
                className={`bg-white border rounded-2xl p-2.5 shadow-xs space-y-2 min-w-0 ${
                  isToday ? 'border-teal-500 ring-1 ring-teal-500/30' : 'border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onJumpToDaily(iso)}
                  className="w-full text-left flex items-center justify-between border-b border-slate-100 pb-1.5"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {dt.getDate()} {MONTHS_TR[dt.getMonth()].slice(0, 3)}
                    </div>
                    <div className="text-xs text-slate-500">{DAYS_TR[dt.getDay()]}</div>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-xs font-bold text-slate-700">
                    {list.length}
                  </span>
                </button>

                {wDayShifts.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {wDayShifts.map((sh) => {
                      const doc = doctors.find((x) => x.id === sh.doktorId);
                      return (
                        <div key={sh.doktorKey} className="text-xs text-slate-600">
                          {doc ? `${doc.adSoyad.split(' ')[0]}: ` : ''}
                          <ShiftPill tip={sh.vardiyaTipi} />
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-1 max-h-72 xl:max-h-[32rem] overflow-y-auto">
                  {list.length === 0 ? (
                    <p className="text-xs text-slate-400">Randevu yok</p>
                  ) : (
                    list.map((a) => {
                      const doc = doctors.find((x) => x.id === a.doktorId);
                      const st = getDoctorColorStyles(doc?.renk || 'teal');
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => onOpenApptModal({ editingAppt: a })}
                          className={`w-full text-left rounded-lg border px-1.5 py-1 text-xs xl:text-sm leading-snug ${st.bg} ${st.border}`}
                        >
                          <div className={`font-bold text-slate-800 ${defter ? '' : 'truncate'}`}>
                            {a.baslangicSaati}{defter ? '' : ' •'} {a.hasta}
                          </div>
                          <div className="text-slate-600 line-clamp-2 break-words">{a.islem}</div>
                          {a.disNo && (
                            <div className="mt-0.5 inline-flex items-center px-1 py-px rounded bg-white/80 border border-slate-300/80 text-slate-800 text-[11px] font-bold">
                              Diş: {formatDisNoFdi(a.disNo)}
                            </div>
                          )}
                          {apptNote(a) && (
                            <div className={defter ? 'df-mut' : 'text-amber-800 truncate'} title={apptNote(a)}>
                              {defter ? '' : '📝 '}{apptNote(a)}
                            </div>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* AYLIK GÖRÜNÜM */}
      {scheduleView === 'monthly' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 shadow-sm overflow-x-auto">
          <div className="min-w-[40rem] grid grid-cols-7 gap-1.5">
            {['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map((dn) => (
              <div key={dn} className="text-center text-sm font-bold text-slate-500 py-1">
                {dn}
              </div>
            ))}
            {monthCells.map((iso, idx) => {
              if (!iso) return <div key={`empty-${idx}`} className="min-h-[5.5rem] bg-slate-50/40 rounded-xl" />;
              const dayNum = Number(iso.split('-')[2]);
              const list = visibleAppts.filter((a) => a.tarih === iso);
              const isToday = iso === toIsoDateLocal(new Date());
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => onJumpToDaily(iso)}
                  className={`min-h-[5.5rem] text-left p-2 rounded-xl border transition flex flex-col justify-between min-w-0 ${
                    isToday
                      ? 'border-teal-500 bg-teal-50/40'
                      : 'border-slate-200 bg-white hover:border-teal-300'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-sm font-bold text-slate-800">{dayNum}</span>
                    {list.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-xs font-bold">
                        {list.length}
                      </span>
                    )}
                  </div>
                  <div className="space-y-0.5 w-full mt-1">
                    {list.slice(0, 2).map((a) => (
                      <div key={a.id} className="text-xs truncate text-slate-600 bg-slate-100 px-1 rounded">
                        {a.baslangicSaati} {a.hasta}
                      </div>
                    ))}
                    {list.length > 2 && (
                      <div className="text-xs text-teal-700 font-semibold">+{list.length - 2} daha</div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
