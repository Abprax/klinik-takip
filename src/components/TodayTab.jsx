import {
  AlertTriangle,
  CalendarClock,
  Check,
  Clock,
  FlaskConical,
  Plus,
  RefreshCw,
  Stethoscope,
  StickyNote,
  UserCheck,
  UserX,
} from 'lucide-react';
import { DAYS_TR, MONTHS_TR } from '../lib/constants';
import { formatDateTR, formatDoctorName, formatTL, getDoctorColorStyles, parseIsoDateLocal } from '../lib/utils';
import { DoctorBadge } from './DoctorSelect';

export default function TodayTab({
  dashboardData,
  loading = false,
  onRefresh,
  onSwitchTab,
  onOpenPatient,
  onOpenApptModal,
  onAppointmentArrived,
  onMarkNoShow,
  onCompleteNote,
  onMarkLabSent,
  onMarkLabArrived,
}) {
  const now = new Date();
  const todayIso = dashboardData?.todayIso || '';
  const dateObj = todayIso ? parseIsoDateLocal(todayIso) : now;
  const dateLabel = `${dateObj.getDate()} ${MONTHS_TR[dateObj.getMonth()]} ${dateObj.getFullYear()} ${
    DAYS_TR[dateObj.getDay()]
  }`;

  const doctors = dashboardData?.doctors || [];
  const todayShifts = dashboardData?.todayShiftsByDoctor || {};
  const todayAppts = dashboardData?.todayAppointments || [];
  const waitingPickupLabs = dashboardData?.waitingPickupLabs || [];
  const pendingLabs = dashboardData?.pendingLabs || [];
  const readyInClinicLabs = dashboardData?.readyInClinicLabs || [];
  const implantFollowups = dashboardData?.implantFollowups || [];
  const overdueNotes = dashboardData?.overdueNotes || [];
  const todayNotes = dashboardData?.todayNotes || [];
  const todayStats = dashboardData?.todayStats || { recordsCount: 0, prim: 0, ucret: 0, collected: 0 };
  const monthSummary = dashboardData?.currentMonthSummary || {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    totalPrim: 0,
    totalUcret: 0,
    monthlyCollected: 0,
    totalCount: 0,
  };
  const monthLabel = `${MONTHS_TR[(monthSummary.month || now.getMonth() + 1) - 1]} ${
    monthSummary.year || now.getFullYear()
  }`;

  const activeDoctors = doctors.filter((d) => d.aktif !== false);

  return (
    <section className="space-y-4">
      {/* Üst Özet */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">{dateLabel}</h2>
            <p className="text-xs text-slate-500">Klinik günlük özet, aktif hekimler, randevular ve hatırlatmalar</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Yenile
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab('ekle')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition"
            >
              <Plus className="w-3.5 h-3.5" />
              Hızlı İşlem
            </button>
          </div>
        </div>

        {/* Günlük ve Aylık KPI */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-teal-50 border border-teal-200 p-3.5">
            <div className="text-[11px] font-semibold text-teal-700">Bugünkü İşlemler</div>
            <div className="text-xl font-extrabold text-teal-900 mt-0.5">{todayStats.recordsCount}</div>
            <div className="text-[11px] text-teal-700 mt-0.5">
              Prim: {formatTL(todayStats.prim)}
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
            <div className="text-[11px] font-semibold text-emerald-700">Bugünkü Tahsilat</div>
            <div className="text-xl font-extrabold text-emerald-800 mt-0.5">
              {formatTL(todayStats.collected)}
            </div>
            <div className="text-[11px] text-emerald-700 mt-0.5">
              Üretilen Ücret: {formatTL(todayStats.ucret)}
            </div>
          </div>
          <div className="rounded-xl bg-sky-50 border border-sky-200 p-3.5">
            <div className="text-[11px] font-semibold text-sky-700">{monthLabel} Klinik Ciro</div>
            <div className="text-xl font-extrabold text-sky-900 mt-0.5">
              {formatTL(monthSummary.totalUcret)}
            </div>
            <div className="text-[11px] text-sky-700 mt-0.5">
              Tahsilat: {formatTL(monthSummary.monthlyCollected)}
            </div>
          </div>
          <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-3.5">
            <div className="text-[11px] font-semibold text-indigo-700">{monthLabel} Toplam Prim</div>
            <div className="text-xl font-extrabold text-indigo-900 mt-0.5">
              {formatTL(monthSummary.totalPrim)}
            </div>
            <div className="text-[11px] text-indigo-700 mt-0.5">
              {monthSummary.totalCount} işlem adedi
            </div>
          </div>
        </div>

        {/* Doktorların Bugünkü Durumu */}
        <div className="pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Stethoscope className="w-3.5 h-3.5 text-teal-600" />
              Bugün Görevli Hekimler ({activeDoctors.length})
            </span>
            <button
              type="button"
              onClick={() => onSwitchTab('doktorlar')}
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              Doktor Takip Ekranı →
            </button>
          </div>
          {activeDoctors.length === 0 ? (
            <p className="text-xs text-slate-400">
              Henüz doktor tanımlanmadı. &quot;Doktor Takip&quot; sekmesinden klinik hekimlerini ekleyebilirsiniz.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {activeDoctors.map((doc) => {
                const sh = todayShifts[doc.id];
                const st = getDoctorColorStyles(doc.renk);
                const docApptsCount = todayAppts.filter((a) => a.doktorId === doc.id).length;
                return (
                  <div
                    key={doc.id}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs ${st.bg} ${st.border}`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full ${st.dot}`} />
                    <span className={`font-bold ${st.text}`}>{formatDoctorName(doc)}</span>
                    <span className="text-[11px] bg-white/80 px-1.5 py-0.5 rounded font-semibold text-slate-700">
                      {sh?.vardiyaTipi || 'Vardiya Belirsiz'}
                    </span>
                    <span className="text-[11px] text-slate-600">({docApptsCount} randevu)</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bugünkü Randevular */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-teal-600" />
            <h3 className="text-sm font-bold text-slate-900">Bugünkü Randevular ({todayAppts.length})</h3>
          </div>
          <button
            type="button"
            onClick={() => onOpenApptModal?.({ editingAppt: null, defaultDate: todayIso, defaultStart: '09:00' })}
            className="text-xs font-semibold text-teal-700 hover:underline"
          >
            + Randevu Ekle
          </button>
        </div>

        {todayAppts.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            Bugün için planlanmış randevu bulunmuyor.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {todayAppts.map((appt) => (
              <div
                key={appt.id}
                className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md">
                      {appt.baslangicSaati}
                      {appt.bitisSaati ? ` - ${appt.bitisSaati}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenPatient?.(appt.hasta)}
                      className="text-sm font-bold text-slate-900 hover:text-teal-700"
                    >
                      {appt.hasta}
                    </button>
                    <DoctorBadge doktorId={appt.doktorId} doctors={doctors} size="xs" />
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {appt.durum}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    {appt.islem}
                    {appt.disNo ? ` • Diş: ${appt.disNo}` : ''}
                  </div>
                </div>

                {appt.durum === 'Planlandı' && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onAppointmentArrived?.(appt)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Geldi
                    </button>
                    <button
                      type="button"
                      onClick={() => onMarkNoShow?.(appt)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      Gelmedi
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Laboratuvar, İmplant Takibi ve Notlar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <FlaskConical className="w-4 h-4 text-amber-600" />
              Laboratuvar ({waitingPickupLabs.length + pendingLabs.length})
            </h3>
            <button type="button" onClick={() => onSwitchTab('lab')} className="text-xs font-semibold text-teal-700">
              Tümü →
            </button>
          </div>
          {waitingPickupLabs.length === 0 && pendingLabs.length === 0 && readyInClinicLabs.length === 0 ? (
            <p className="text-xs text-slate-400">Aktif lab hareketi yok.</p>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto">
              {waitingPickupLabs.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wide">
                    Gönderim Bekleyen ({waitingPickupLabs.length})
                  </div>
                  {waitingPickupLabs.slice(0, 4).map((lab) => (
                    <div
                      key={lab.id}
                      className="p-2.5 rounded-xl border border-amber-200 bg-amber-50/50 text-xs flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 truncate">{lab.hasta}</div>
                        <div className="text-slate-600 truncate">{lab.isAdi} ({lab.lab})</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onMarkLabSent?.(lab)}
                        className="px-2 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-semibold shrink-0"
                      >
                        Laba Verildi
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {pendingLabs.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                    Labdan Beklenen ({pendingLabs.length})
                  </div>
                  {pendingLabs.slice(0, 5).map((lab) => (
                    <div
                      key={lab.id}
                      className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                        lab.isDelayed ? 'border-rose-200 bg-rose-50/50' : 'border-slate-200 bg-slate-50/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 truncate">{lab.hasta}</div>
                        <div className="text-slate-600 truncate">{lab.isAdi} ({lab.lab})</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onMarkLabArrived?.(lab)}
                        className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold shrink-0"
                      >
                        Geldi
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {readyInClinicLabs.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSwitchTab('lab')}
                  className="w-full text-left px-2.5 py-2 rounded-xl border border-teal-200 bg-teal-50/70 text-xs font-semibold text-teal-800 hover:bg-teal-100/70 transition"
                >
                  Klinikte Hazır (Haber / Sonraki Aşama Bekleyen): {readyInClinicLabs.length} iş →
                </button>
              )}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-indigo-600" />
            İmplant Üstü Kontrolü ({implantFollowups.length})
          </h3>
          {implantFollowups.length === 0 ? (
            <p className="text-xs text-slate-400">Bekleyen implant kontrolü yok.</p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {implantFollowups.slice(0, 6).map((imp) => (
                <button
                  key={imp.id}
                  type="button"
                  onClick={() => onOpenPatient?.(imp.hasta)}
                  className="w-full text-left p-2.5 rounded-xl border border-indigo-200 bg-indigo-50/40 text-xs hover:bg-indigo-50 transition"
                >
                  <div className="font-bold text-slate-900">{imp.hasta}</div>
                  <div className="text-slate-600">
                    Diş: {imp.disNo || '-'} • Hedef: {formatDateTR(imp.targetDate)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <StickyNote className="w-4 h-4 text-amber-500" />
              Bugünkü &amp; Geciken Notlar ({overdueNotes.length + todayNotes.length})
            </h3>
            <button type="button" onClick={() => onSwitchTab('notlar')} className="text-xs font-semibold text-teal-700">
              Pano →
            </button>
          </div>
          {overdueNotes.length + todayNotes.length === 0 ? (
            <p className="text-xs text-slate-400">Bugün tarihli not bulunmuyor.</p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {[...overdueNotes, ...todayNotes].slice(0, 6).map((n) => (
                <div key={n.id} className="p-2.5 rounded-xl border border-amber-200 bg-amber-50/60 text-xs flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    {n.tarih < todayIso && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-700">
                        <AlertTriangle className="w-3 h-3" /> Gecikti ({formatDateTR(n.tarih)})
                      </span>
                    )}
                    <div className="font-bold text-slate-900 truncate">{n.baslik || 'Not'}</div>
                    <div className="text-slate-600 line-clamp-2">{n.icerik}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onCompleteNote?.(n)}
                    title="Tamamlandı"
                    className="p-1 rounded-lg bg-white border border-amber-300 text-emerald-700 hover:bg-emerald-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
