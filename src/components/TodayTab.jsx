import { useEffect, useMemo, useState } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { hekimeOzelTakipler, randevuGruplari, sonrakiRandevuGunu } from '../lib/anaSayfa';
import { DAYS_TR, MONTHS_TR } from '../lib/constants';
import { useRole } from '../lib/role';
import { formatDoctorName, isHekimGunde, isUzmanHekim, parseIsoDateLocal } from '../lib/utils';
import { BugunRandevular, SonrakiGun } from './BugunRandevular';
import { GelenMesajKarti } from './GelenMesajlar';
import LabNotlarKarti from './LabNotlarKarti';
import OzetSeridi, { TutarGozu, tutarYaz } from './OzetSeridi';
import TakiplerKarti from './TakiplerKarti';

const TUTAR_GIZLI_KEY = 'klinik_takip_tutar_gizli_v1';
/** Bugün en çok bu kadar randevu varsa sonraki günün listesi açık gelir */
const SAKIN_GUN = 6;

const saatDakika = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

function useSimdi() {
  const [simdi, setSimdi] = useState(saatDakika);
  useEffect(() => {
    const t = setInterval(() => setSimdi(saatDakika()), 30000);
    return () => clearInterval(t);
  }, []);
  return simdi;
}

/** Tutarların gizliliği cihazda hatırlanır; ilk açılışta görünür. */
function useTutarGizli() {
  const [gizli, setGizli] = useState(() => {
    try {
      return window.localStorage.getItem(TUTAR_GIZLI_KEY) === '1';
    } catch {
      return false;
    }
  });
  const degistir = () => {
    try {
      window.localStorage.setItem(TUTAR_GIZLI_KEY, gizli ? '0' : '1');
    } catch {
      /* depolama kapalıysa seçim yalnızca bu oturumda geçerlidir */
    }
    setGizli(!gizli);
  };
  return [gizli, degistir];
}

/** Uzman hekimin (orto / cerrahi) bugün klinikte olduğu günler */
function uzmanGunleri(doctors, vardiyalar, randevular) {
  return doctors
    .filter(
      (d) =>
        d.aktif !== false &&
        isUzmanHekim(d) &&
        isHekimGunde(d, vardiyalar[d.id]?.vardiyaTipi, randevular.some((a) => a.doktorId === d.id))
    )
    .map((doc) => {
      const uz = String(doc.uzmanlik || '').toLocaleLowerCase('tr-TR');
      const ad = uz.includes('ortodon') ? 'Orto' : uz.includes('cerrah') ? 'Cerrahi' : doc.uzmanlik;
      return { doc, label: `${ad} Günü` };
    });
}

export default function TodayTab({
  dashboardData,
  gelenKutusu,
  onOpenGelenMesajlar,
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
  odemeHastalari,
  cerrahiData,
  protezListe,
  protezKlinikAdi,
  ortoData,
  onCerrahiAction,
  onProtezRandevu,
  onOrtoRandevu,
}) {
  const { isDoctor } = useRole();
  const simdi = useSimdi();
  const [gizli, gizliDegistir] = useTutarGizli();
  const [yenileme, setYenileme] = useState(0);
  const tutar = tutarYaz(gizli);

  const todayIso = dashboardData?.todayIso || '';
  const gun = todayIso ? parseIsoDateLocal(todayIso) : new Date();
  const doctors = dashboardData?.doctors || [];
  const gruplar = useMemo(() => randevuGruplari(dashboardData?.todayAppointments), [dashboardData]);
  const sonrakiGun = useMemo(() => sonrakiRandevuGunu(dashboardData?.upcomingAppointments, todayIso), [dashboardData, todayIso]);
  const sayilan = gruplar.filter((g) => g.durum !== 'iptal');
  const bekleyen = gruplar.filter((g) => g.durum === 'bekliyor').length;
  // Doktor hesabı ana sayfada yalnızca kendisiyle ilgili olanı görür
  const uzmanlar = isDoctor ? [] : uzmanGunleri(doctors, dashboardData?.todayShiftsByDoctor || {}, dashboardData?.todayAppointments || []);
  const hekim = dashboardData?.hekim;
  const takipler = useMemo(() => {
    const hepsi = { cerrahi: cerrahiData?.items, protez: protezListe, orto: ortoData?.items };
    return hekim ? hekimeOzelTakipler(hepsi, hekim) : hepsi;
  }, [cerrahiData, protezListe, ortoData, hekim]);

  const yenile = async () => {
    // Veri gelmediyse (null) liste olduğu gibi kalır; geldiyse biten eski randevular yeniden katlanır
    if (await onRefresh()) setYenileme((n) => n + 1);
  };

  const ayAdi = dashboardData && MONTHS_TR[dashboardData.currentMonthSummary.month - 1];
  const ayPrimi = dashboardData?.currentMonthSummary.totalPrim || 0;
  const bugunPrim = dashboardData?.todayStats.prim || 0;

  return (
    <section className="max-w-[1560px] mx-auto space-y-4">
      <div className="flex items-start sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 id="bugun-baslik" tabIndex={-1} className="outline-none text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            {gun.getDate()} {MONTHS_TR[gun.getMonth()]} {gun.getFullYear()}, {DAYS_TR[gun.getDay()]}
          </h2>
          {dashboardData && (
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-500 tabular-nums">
              <span>
                {sayilan.length} randevu{bekleyen > 0 && ` · ${bekleyen} bekliyor`}
              </span>
              {uzmanlar.map(({ doc, label }) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onSwitchTab('randevu')}
                  className="px-2.5 py-0.5 rounded-full border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-teal-800 transition"
                >
                  {label}: {formatDoctorName(doc)} ({sayilan.filter((g) => g.doktorId === doc.id).length})
                </button>
              ))}
              {isDoctor && (ayPrimi > 0 || bugunPrim > 0) && (
                <span className="w-max sm:w-auto shrink-0 flex items-start sm:items-center gap-1 whitespace-nowrap sm:border-l sm:border-slate-200 sm:pl-2.5">
                  <span>
                    {ayAdi} primim <b className="font-semibold text-slate-900">{tutar(ayPrimi)}</b>
                    {bugunPrim > 0 && (
                      <span className="block sm:inline">
                        <span className="hidden sm:inline"> · bugün </span>
                        <span className="sm:hidden">Bugün </span>
                        <b className="font-semibold text-slate-900">{tutar(bugunPrim)}</b>
                      </span>
                    )}
                  </span>
                  <TutarGozu gizli={gizli} onToggle={gizliDegistir} className="w-11 h-11 -my-3 sm:w-7 sm:h-7 sm:my-0" />
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={yenile}
            disabled={loading}
            aria-label="Yenile"
            className="inline-flex items-center justify-center gap-1.5 min-w-11 min-h-11 sm:min-h-0 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Yenile</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenApptModal?.({ editingAppt: null, defaultDate: todayIso, defaultStart: '09:00' })}
            aria-label="Randevu Ekle"
            className="inline-flex items-center justify-center gap-1.5 min-h-11 sm:min-h-0 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Randevu</span> Ekle
          </button>
        </div>
      </div>

      {!dashboardData ? (
        <p className="py-10 text-center text-sm text-slate-500">
          Günlük özet yükleniyor… Uzun sürerse Yenile düğmesine basın.
        </p>
      ) : (
        <>
          {!isDoctor && (
            <OzetSeridi
              bugun={dashboardData.todayStats}
              ay={dashboardData.currentMonthSummary}
              ayAdi={ayAdi}
              hastalar={odemeHastalari}
              todayIso={todayIso}
              tutar={tutar}
              gizli={gizli}
              onToggle={gizliDegistir}
              onOpenBorclar={() => onSwitchTab('borclar')}
            />
          )}
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] gap-4 items-start">
            <div className="grid grid-cols-1 gap-4">
              <BugunRandevular
                key={`${todayIso}-${yenileme}`}
                gruplar={gruplar}
                doctors={doctors}
                simdi={simdi}
                onOpenPatient={onOpenPatient}
                onArrived={onAppointmentArrived}
                onNoShow={onMarkNoShow}
                onTakvim={() => onSwitchTab('randevu')}
              />
              <SonrakiGun
                gun={sonrakiGun}
                bugunSakin={sayilan.length <= SAKIN_GUN}
                doctors={doctors}
                onOpenPatient={onOpenPatient}
                onTakvim={() => onSwitchTab('randevu')}
              />
            </div>
            <div className="grid grid-cols-1 gap-4">
              <GelenMesajKarti kutu={gelenKutusu} onOpenPatient={onOpenPatient} onGecmis={onOpenGelenMesajlar} />
              <LabNotlarKarti
                notlar={dashboardData.hatirlatilanNotlar}
                todayIso={todayIso}
                gidecek={dashboardData.waitingPickupLabs}
                beklenen={dashboardData.pendingLabs}
                hazirSayisi={dashboardData.readyInClinicLabs.length}
                onCompleteNote={onCompleteNote}
                onMarkLabSent={onMarkLabSent}
                onMarkLabArrived={onMarkLabArrived}
                onSwitchTab={onSwitchTab}
              />
              <TakiplerKarti
                takipler={takipler}
                cerrahiData={cerrahiData}
                protezKlinikAdi={protezKlinikAdi}
                ortoData={ortoData}
                kararlar={dashboardData.kararBekleyenHastalar}
                tutar={tutar}
                onOpenPatient={onOpenPatient}
                onSwitchTab={onSwitchTab}
                onCerrahiAction={onCerrahiAction}
                onProtezRandevu={onProtezRandevu}
                onOrtoRandevu={onOrtoRandevu}
                onHaberVer={onTeklifHaberVer}
                onKarar={onTeklifKarar}
              />
            </div>
          </div>
        </>
      )}
    </section>
  );
}
