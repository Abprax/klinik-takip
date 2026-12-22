import {
  AlertTriangle,
  CalendarClock,
  Check,
  FlaskConical,
  Hourglass,
  Plus,
  RefreshCw,
  Stethoscope,
  StickyNote,
  UserCheck,
  UserX,
} from 'lucide-react';
import { DAYS_TR, MONTHS_TR } from '../lib/constants';
import { formatDisNoFdi, formatDateTR, formatDoctorName, formatTL, isHekimGunde, isUzmanHekim, parseIsoDateLocal, parseNoteMetadata } from '../lib/utils';
import { DoctorBadge } from './DoctorSelect';
import { TeklifKararButonlari } from './TeklifHaberVerModal';
import { sonHaberMetni, teklifGunRenk } from '../lib/teklifTakip';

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
  onTeklifHaberVer,
  onTeklifKarar,
  takipSlot = null,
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
  const overdueNotes = dashboardData?.overdueNotes || [];
  const kararBekleyenler = dashboardData?.kararBekleyenHastalar || [];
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

  // Uzman hekimin (orto / cerrahi) bugün klinikte olduğu günler
  const uzmanGunleri = doctors
    .filter(
      (d) =>
        d.aktif !== false &&
        isUzmanHekim(d) &&
        isHekimGunde(d, todayShifts[d.id]?.vardiyaTipi, todayAppts.some((a) => a.doktorId === d.id))
    )
    .map((doc) => {
      const uz = String(doc.uzmanlik || '').toLocaleLowerCase('tr-TR');
      const isOrto = uz.includes('ortodon');
      const isCerrahi = uz.includes('cerrah');
      return {
        doc,
        label: isOrto ? 'Orto Günü' : isCerrahi ? 'Cerrahi Günü' : `${doc.uzmanlik} Günü`,
        cls: isOrto
          ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
          : 'bg-violet-50 border-violet-300 text-violet-900 hover:bg-violet-100',
        count: todayAppts.filter((a) => a.doktorId === doc.id).length,
      };
    });

  return (
    <section className="space-y-3">
      {/* Üst Özet */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3.5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">{dateLabel}</h2>
            <p className="text-sm text-slate-500">Klinik günlük özet, randevular ve hatırlatmalar</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-sm font-semibold text-slate-700 transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Yenile
            </button>
            <button
              type="button"
              onClick={() => onSwitchTab('ekle')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition"
            >
              <Plus className="w-4 h-4" />
              Hızlı İşlem
            </button>
          </div>
        </div>

        {/* Günlük ve Aylık KPI */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          <div className="rounded-xl bg-teal-50 border border-teal-200 px-3.5 py-3">
            <div className="text-xs sm:text-sm font-semibold text-teal-700">Bugünkü İşlemler</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-teal-900 mt-0.5 tabular-nums">{todayStats.recordsCount}</div>
            <div className="text-xs sm:text-sm text-teal-700 mt-0.5">
              Prim: {formatTL(todayStats.prim)}
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-3">
            <div className="text-xs sm:text-sm font-semibold text-emerald-700">Bugünkü Tahsilat</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-emerald-800 mt-0.5 tabular-nums">
              {formatTL(todayStats.collected)}
            </div>
            <div className="text-xs sm:text-sm text-emerald-700 mt-0.5">
              Tahmini liste tutarı: {formatTL(todayStats.ucret)}
            </div>
          </div>
          <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-3">
            <div className="text-xs sm:text-sm font-semibold text-sky-700">{monthLabel} Tahsilat</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-sky-900 mt-0.5 tabular-nums">
              {formatTL(monthSummary.monthlyCollected)}
            </div>
            <div className="text-xs sm:text-sm text-sky-700 mt-0.5">
              Tahmini liste tutarı: {formatTL(monthSummary.totalUcret)}
            </div>
          </div>
          <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3.5 py-3">
            <div className="text-xs sm:text-sm font-semibold text-indigo-700">{monthLabel} Toplam Prim</div>
            <div className="text-2xl sm:text-3xl font-extrabold text-indigo-900 mt-0.5 tabular-nums">
              {formatTL(monthSummary.totalPrim)}
            </div>
            <div className="text-xs sm:text-sm text-indigo-700 mt-0.5">
              {monthSummary.totalCount} işlem adedi
            </div>
          </div>
        </div>

        {/* Orto / cerrahi günü uyarısı: uzman hekim bugün klinikteyse */}
        {uzmanGunleri.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {uzmanGunleri.map(({ doc, label, cls, count }) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => onSwitchTab('randevu')}
                className={`inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 px-3.5 py-2 rounded-xl border text-sm text-left ${cls}`}
              >
                <Stethoscope className="w-5 h-5 shrink-0" />
                <span className="font-extrabold uppercase tracking-wide">Bugün {label}</span>
                <span className="font-semibold">{formatDoctorName(doc)}</span>
                <span className="text-xs sm:text-sm opacity-80">({count} randevu)</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {takipSlot}

      {/* Karar Bekleyen Hastalar: fiyat verilmiş, henüz karar vermemiş hastalar */}
      {kararBekleyenler.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Hourglass className="w-5 h-5 text-amber-600" />
              <h3 className="text-base font-bold text-slate-900">Karar Bekleyen Hastalar ({kararBekleyenler.length})</h3>
            </div>
            <span className="text-xs sm:text-sm text-slate-500 tabular-nums">
              Toplam {formatTL(kararBekleyenler.reduce((s, k) => s + (Number(k.bekleyenTutar) || 0), 0))}
            </span>
          </div>
          <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
            {kararBekleyenler.map((k) => (
              <div
                key={k.hastaAdi}
                className="px-4 sm:px-5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/70"
              >
                <div className="min-w-0 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <button
                    type="button"
                    onClick={() => onOpenPatient?.(k.hastaAdi)}
                    className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-teal-700"
                  >
                    {k.hastaAdi}
                  </button>
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded-md border tabular-nums ${teklifGunRenk(k.gecenGun)}`}
                  >
                    {k.gecenGun} gün
                  </span>
                  {k.bekleyenTutar > 0 && (
                    <span className="text-sm font-semibold text-slate-700 tabular-nums">{formatTL(k.bekleyenTutar)}</span>
                  )}
                  <span className="text-xs text-slate-500">{sonHaberMetni(k.teklifTakip)}</span>
                </div>
                <TeklifKararButonlari
                  teklif={k.teklifTakip}
                  onHaberVer={() => onTeklifHaberVer?.(k)}
                  onKarar={(payload) => onTeklifKarar?.({ ...payload, hasta: k.hastaAdi })}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Geniş ekran: solda randevular, sağda lab / notlar */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] gap-3 items-start">
        {/* Bugünkü Randevular */}
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-5 h-5 text-teal-600" />
              <h3 className="text-base font-bold text-slate-900">Bugünkü Randevular ({todayAppts.length})</h3>
            </div>
            <button
              type="button"
              onClick={() => onOpenApptModal?.({ editingAppt: null, defaultDate: todayIso, defaultStart: '09:00' })}
              className="text-sm font-semibold text-teal-700 hover:underline"
            >
              + Randevu Ekle
            </button>
          </div>

          {todayAppts.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-400">
              Bugün için planlanmış randevu bulunmuyor.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {todayAppts.map((appt) => (
                <div
                  key={appt.id}
                  className="px-4 sm:px-5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 lg:gap-4 hover:bg-slate-50/70"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    {/* 1. satır: saat • hasta • hekim • durum */}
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
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                        {appt.durum}
                      </span>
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
                      {parseNoteMetadata(appt.not || '').cleanNote && (
                        <span className="inline-block text-xs text-amber-900 bg-amber-50 border border-amber-200/80 rounded-md px-1.5 py-0.5 break-words">
                          📝 {parseNoteMetadata(appt.not || '').cleanNote}
                        </span>
                      )}
                    </div>
                  </div>

                  {appt.durum === 'Planlandı' && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onAppointmentArrived?.(appt)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold"
                      >
                        <UserCheck className="w-4 h-4" />
                        Geldi
                      </button>
                      <button
                        type="button"
                        onClick={() => onMarkNoShow?.(appt)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs sm:text-sm font-semibold"
                      >
                        <UserX className="w-4 h-4" />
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
        <div className="grid grid-cols-1 lg:grid-cols-3 xl:grid-cols-1 gap-3">
          <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                <FlaskConical className="w-5 h-5 text-amber-600" />
                Laboratuvar ({waitingPickupLabs.length + pendingLabs.length})
              </h3>
              <button type="button" onClick={() => onSwitchTab('lab')} className="text-sm font-semibold text-teal-700">
                Tümü →
              </button>
            </div>
            {waitingPickupLabs.length === 0 && pendingLabs.length === 0 && readyInClinicLabs.length === 0 ? (
              <p className="text-sm text-slate-400">Aktif lab hareketi yok.</p>
            ) : (
              <div className="space-y-2.5 max-h-72 xl:max-h-[26rem] overflow-y-auto">
                {waitingPickupLabs.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-amber-800 uppercase tracking-wide">
                      Gönderim Bekleyen ({waitingPickupLabs.length})
                    </div>
                    {waitingPickupLabs.slice(0, 4).map((lab) => (
                      <div
                        key={lab.id}
                        className="px-2.5 py-1.5 rounded-xl border border-amber-200 bg-amber-50/50 text-sm flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0 2xl:flex 2xl:items-baseline 2xl:gap-2">
                          <div className="font-bold text-slate-800 truncate">{lab.hasta}</div>
                          <div className="text-xs sm:text-sm text-slate-600 truncate">{lab.isAdi} ({lab.lab})</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onMarkLabSent?.(lab)}
                          className="px-2 py-1 rounded-lg bg-teal-600 text-white text-xs font-semibold shrink-0"
                        >
                          Laba Verildi
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {pendingLabs.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                      Labdan Beklenen ({pendingLabs.length})
                    </div>
                    {pendingLabs.slice(0, 5).map((lab) => (
                      <div
                        key={lab.id}
                        className={`px-2.5 py-1.5 rounded-xl border text-sm flex items-center justify-between gap-2 ${
                          lab.isDelayed ? 'border-rose-200 bg-rose-50/50' : 'border-slate-200 bg-slate-50/50'
                        }`}
                      >
                        <div className="min-w-0 2xl:flex 2xl:items-baseline 2xl:gap-2">
                          <div className="font-bold text-slate-800 truncate">{lab.hasta}</div>
                          <div className="text-xs sm:text-sm text-slate-600 truncate">{lab.isAdi} ({lab.lab})</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onMarkLabArrived?.(lab)}
                          className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold shrink-0"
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
                    className="w-full text-left px-2.5 py-2 rounded-xl border border-teal-200 bg-teal-50/70 text-sm font-semibold text-teal-800 hover:bg-teal-100/70 transition"
                  >
                    Klinikte Hazır (Haber / Sonraki Aşama Bekleyen): {readyInClinicLabs.length} iş →
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                <StickyNote className="w-5 h-5 text-amber-500" />
                Bugünkü &amp; Geciken Notlar ({overdueNotes.length + todayNotes.length})
              </h3>
              <button type="button" onClick={() => onSwitchTab('notlar')} className="text-sm font-semibold text-teal-700">
                Pano →
              </button>
            </div>
            {overdueNotes.length + todayNotes.length === 0 ? (
              <p className="text-sm text-slate-400">Bugün tarihli not bulunmuyor.</p>
            ) : (
              <div className="space-y-1.5 max-h-64 xl:max-h-80 overflow-y-auto">
                {[...overdueNotes, ...todayNotes].slice(0, 6).map((n) => (
                  <div key={n.id} className="px-2.5 py-1.5 rounded-xl border border-amber-200 bg-amber-50/60 text-sm flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      {n.tarih < todayIso && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
                          <AlertTriangle className="w-3.5 h-3.5" /> Gecikti ({formatDateTR(n.tarih)})
                        </span>
                      )}
                      <div className="font-bold text-slate-900 truncate">{n.baslik || 'Not'}</div>
                      <div className="text-xs sm:text-sm text-slate-600 line-clamp-2">{n.icerik}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCompleteNote?.(n)}
                      title="Tamamlandı"
                      className="p-1 rounded-lg bg-white border border-amber-300 text-emerald-700 hover:bg-emerald-50 shrink-0"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
