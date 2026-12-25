import { useCallback, useMemo, useState } from 'react';
import { FileSpreadsheet, Pencil, RefreshCw, Search, UserPlus } from 'lucide-react';
import { exportWorkbookToExcel } from '../lib/excelExport';
import {
  ORTO_RANDEVU_ISLEM_GRUPLARI,
  ortoPekistirmeOzet,
  ortoRandevuIslemGrubu,
  randevuIslemFiltrele,
} from '../lib/orto';
import { evreMetni, ORTO_EKSIK_LABEL } from '../lib/ortoDonem';
import { useRole } from '../lib/role';
import { formatDateTR, formatDoctorName, formatTL, toIsoDateLocal } from '../lib/utils';
import ExcelSheetModal from './ExcelSheetModal';
import { BorcFiltreleri, GenelBorcBilgisi, hastaBul, hastaHaritasi, odemeDurumuMetni } from './OdemeTakipKarti';
import { hekimAdi, IslemFiltresi, RandevuSatirlari } from './RandevuSatirlari';
import { EksikRozeti, EvreRozetleri, OrtoActions, TakipBadge, takipDurumu } from './OrtoShared';

const RANDEVU_BEKLEYEN = (i) =>
  ['gecmis', 'yaklasan', 'belirsiz'].includes(i.takip) || (i.asama === 'hazir' && !i.randevu);

const evrede = (id) => (i) => i.evreler.some((e) => e.id === id);
// Tedavinin neresinde: bir çenesi aktif, diğeri pekiştirmede olan hasta iki evrede de görünür
const EVRE_FILTRELERI = [
  { id: 'baslamamis', label: 'Henüz Başlamamış', cls: 'border-sky-600 bg-sky-600', test: (i) => !i.asamaBelirsiz && ['ilk_muayene', 'on_tedavi', 'hazir'].includes(i.asama) },
  { id: 'aktif', label: 'Aktif Tedavi', cls: 'border-violet-600 bg-violet-600', test: evrede('aktif') },
  { id: 'plak_bekleyen', label: 'Plak Teslimi Bekliyor', cls: 'border-amber-600 bg-amber-600', test: evrede('plak') },
  { id: 'pekistirme', label: 'Pekiştirme', cls: 'border-teal-600 bg-teal-600', test: evrede('pekistirme') },
  { id: 'biten', label: 'Biten / Bırakan', cls: 'border-slate-600 bg-slate-600', test: (i) => i.asama === 'bitti' || i.asama === 'birakti' },
];
const TAKIP_FILTRELERI = [
  { id: 'tumu', label: 'Tümü', test: () => true },
  { id: 'bekleyen', label: 'Randevu Bekleyen', test: RANDEVU_BEKLEYEN },
  // Kartsız hastaları da içeren ayrı listeden gelir (randevuluHastalar)
  { id: 'randevulu', label: 'Randevulu Hastalar', test: (i) => Boolean(i.randevu) },
  { id: 'eksik', label: 'Bilgi Eksik', test: (i) => i.eksikler.length > 0 },
  { id: 'borclu', label: 'Orto Borcu Olan', test: (i) => i.kalan > 0 },
];
const FILTRELER = [...EVRE_FILTRELERI, ...TAKIP_FILTRELERI];

const GRID =
  'xl:grid xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1.8fr)_minmax(0,1.3fr)_minmax(0,1fr)_20rem] xl:gap-4 xl:items-center';

const eksikMetni = (i) => (i.eksikler || []).map((e) => ORTO_EKSIK_LABEL[e]).join(', ');
const randevuMetni = (r) => [r.islem || 'İşlem belirtilmemiş', r.disNo].filter(Boolean).join(' · ');
const RANDEVU_BASLIKLARI = ['Hasta', 'Telefon', 'Aşama', 'Kart', 'Randevu', 'İşlem', 'Hekim', 'Genel Bakiye (₺)', 'Ödeme Durumu'];

export default function OrtoTab({
  ortoData,
  error = '',
  loading = false,
  doctors = [],
  onRefresh,
  onOpenPatient,
  onNewKart,
  onRandevu,
  onSeans,
  patientsOverview = [],
  showToast,
}) {
  const { isDoctor } = useRole();
  const [secilen, setSecilen] = useState(null);
  const [arama, setArama] = useState('');
  const [onlyDebtors, setOnlyDebtors] = useState(false);
  const [onlyOdemeyen, setOnlyOdemeyen] = useState(false);
  const [excelAcik, setExcelAcik] = useState(false);
  const [islemGrubu, setIslemGrubu] = useState('tumu');
  const items = useMemo(() => ortoData?.items || [], [ortoData]);
  const randevulular = useMemo(() => ortoData?.randevuluHastalar || [], [ortoData]);
  // Genel cari (bütün tedaviler): orto kartındaki borçtan ayrı
  const cari = useMemo(() => hastaHaritasi(patientsOverview), [patientsOverview]);
  const borclu = useCallback((i) => (Number(hastaBul(cari, i.hasta)?.bakiye) || 0) > 0, [cari]);
  const odemeyen = useCallback((i) => Boolean(hastaBul(cari, i.hasta)?.odemeTakip?.gecikti), [cari]);

  const sayilar = useMemo(
    () => ({ ...Object.fromEntries(FILTRELER.map((f) => [f.id, items.filter(f.test).length])), randevulu: randevulular.length }),
    [items, randevulular]
  );
  const islemGruplari = useMemo(
    () =>
      ORTO_RANDEVU_ISLEM_GRUPLARI.map((g) => ({
        ...g,
        sayi: randevuIslemFiltrele(randevulular, ortoRandevuIslemGrubu, g.id).length,
      })),
    [randevulular]
  );
  // Yenilemede seçili grubun randevusu kalmadıysa tümüne dönülür
  const seciliGrup = islemGruplari.some((g) => g.id === islemGrubu && g.sayi > 0) ? islemGrubu : 'tumu';
  // Seçim yapılmadıysa: bekleyen varsa onlar, yoksa herkes
  const filtre = secilen || (sayilar.bekleyen > 0 ? 'bekleyen' : 'tumu');
  const liste = useMemo(() => {
    const q = arama.trim().toLocaleLowerCase('tr-TR');
    const test = FILTRELER.find((f) => f.id === filtre).test;
    const ara = (list) => list.filter((i) => i.hasta.toLocaleLowerCase('tr-TR').includes(q));
    // Randevulu sekmesi dışında arama bütün orto hastalarında yapılır
    let temel;
    if (filtre === 'randevulu') temel = ara(randevuIslemFiltrele(randevulular, ortoRandevuIslemGrubu, seciliGrup));
    else temel = q ? ara(items) : items.filter(test);
    return temel.filter((i) => (!onlyDebtors || borclu(i)) && (!onlyOdemeyen || odemeyen(i)));
  }, [items, randevulular, seciliGrup, filtre, arama, onlyDebtors, onlyOdemeyen, borclu, odemeyen]);

  const randevuSatiri = (i) => {
    const hasta = hastaBul(cari, i.hasta);
    return {
      Hasta: i.hasta,
      Telefon: i.telefon || hasta?.telefon || '',
      Aşama: i.kartsiz ? '' : evreMetni(i),
      Kart: i.kartsiz ? 'Kartsız' : '',
      Randevu: i.randevular.map((r) => `${formatDateTR(r.tarih)} ${r.baslangicSaati}`.trim()).join('\n'),
      İşlem: i.randevular.map(randevuMetni).join('\n'),
      Hekim: i.randevular.map((r) => hekimAdi(doctors, r.doktorId)).join('\n'),
      'Genel Bakiye (₺)': hasta ? hasta.bakiye : '',
      'Ödeme Durumu': odemeDurumuMetni(hasta),
    };
  };

  const tumuFiltre = FILTRELER.find((f) => f.id === 'tumu');
  const excelSayfalari = [
    ...(tumuFiltre ? [{ id: tumuFiltre.id, label: tumuFiltre.label, liste: items.filter(tumuFiltre.test) }] : []),
    ...FILTRELER.filter((f) => f.id !== 'tumu').map((f) =>
      f.id === 'randevulu'
        ? { id: f.id, label: f.label, liste: randevulular, satir: randevuSatiri, basliklar: RANDEVU_BASLIKLARI }
        : { id: f.id, label: f.label, liste: items.filter(f.test) }
    ),
    { id: 'genel_borclu', label: 'Borçlu', liste: items.filter(borclu) },
    { id: 'genel_odemeyen', label: '1 Aydır Ödemeyen', liste: items.filter(odemeyen) },
  ].map((s) => ({ ...s, count: s.liste.length }));

  const excelSatiri = (i) => {
    const hasta = hastaBul(cari, i.hasta);
    return {
      Hasta: i.hasta,
      Telefon: i.telefon || '',
      Aşama: evreMetni(i),
      Tedavi: i.tedaviOzet || '',
      Pekiştirme: ortoPekistirmeOzet(i),
      'Eksik Bilgi': eksikMetni(i),
      'Takip Durumu': takipDurumu(i)[0],
      'Son Kontrol': formatDateTR(i.sonKontrol),
      'Sonraki Kontrol': formatDateTR(i.sonrakiKontrol),
      Randevu: i.randevu ? `${formatDateTR(i.randevu.tarih)} ${i.randevu.baslangicSaati || ''}`.trim() : '',
      'Orto Anlaşılan (₺)': i.anlasilan,
      'Orto Ödenen (₺)': i.odenen,
      'Orto Kalan (₺)': i.anlasilan > 0 ? i.kalan : '',
      'Genel Bakiye (₺)': hasta ? hasta.bakiye : '',
      'Ödeme Durumu': odemeDurumuMetni(hasta),
      'Son Ödeme': formatDateTR(i.sonOdeme),
    };
  };

  const excelIndir = async (ids) => {
    try {
      const secilenler = excelSayfalari.filter((s) => ids.includes(s.id));
      await exportWorkbookToExcel({
        fileName: `Klinik_Orto_${toIsoDateLocal(new Date())}.xlsx`,
        sheets: secilenler.map((s) => ({
          name: s.label,
          rows: s.liste.map(s.satir || excelSatiri),
          emptyHeaders: s.basliklar || ['Hasta', 'Telefon', 'Aşama', 'Tedavi', 'Pekiştirme', 'Eksik Bilgi', 'Takip Durumu', 'Son Kontrol', 'Sonraki Kontrol', 'Randevu', 'Orto Anlaşılan (₺)', 'Orto Ödenen (₺)', 'Orto Kalan (₺)', 'Genel Bakiye (₺)', 'Ödeme Durumu', 'Son Ödeme'],
        })),
      });
      setExcelAcik(false);
    } catch (err) {
      showToast?.(err?.message || 'Excel oluşturulamadı.', 'error');
    }
  };

  // Gün sonunda hekime verilecek tutar: bugün alınan orto ödemelerindeki payı
  const bugun = useMemo(() => {
    const paylar = new Map();
    let alinan = 0;
    items.forEach((i) => {
      if (!i.bugunOdenen) return;
      alinan += i.bugunOdenen;
      paylar.set(i.doktorId, (paylar.get(i.doktorId) || 0) + (i.hekimBugun || 0));
    });
    return { alinan, paylar: Array.from(paylar) };
  }, [items]);
  const filtreSec = (id) => {
    setArama('');
    setIslemGrubu('tumu');
    setSecilen(id);
  };
  const filtreAcik = (id) => filtre === id && (!arama || filtre === 'randevulu');

  return (
    <section className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">Ortodonti Hastaları</h2>
            <p className="text-sm text-slate-500">
              {items.length} orto hastası · Orto işlemi veya randevusu olan hasta listeye kendiliğinden girer.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Yenile"
              className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setExcelAcik(true)}
              disabled={(items.length === 0 && randevulular.length === 0) || patientsOverview.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-sm font-semibold text-slate-700 transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel
            </button>
            {!isDoctor && (
              <button
                type="button"
                onClick={() => onNewKart('')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition"
              >
                <UserPlus className="w-4 h-4" />
                Orto Hastası Ekle
              </button>
            )}
          </div>
        </div>

        {!isDoctor && bugun.alinan > 0 && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 flex flex-wrap gap-x-6 gap-y-1 text-sm text-emerald-900">
            <span>
              Bugün alınan orto ödemesi: <b className="tabular-nums">{formatTL(bugun.alinan)}</b>
            </span>
            {bugun.paylar.map(([id, pay]) => {
              const doc = doctors.find((d) => d.id === id);
              return (
                <span key={id}>
                  {doc ? formatDoctorName(doc) : 'Hekim seçilmemiş'} payı: <b className="tabular-nums">{formatTL(pay)}</b>
                </span>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2" role="group" aria-label="Tedavi aşaması">
          {EVRE_FILTRELERI.map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filtre === f.id}
              onClick={() => filtreSec(f.id)}
              className={`rounded-xl border-2 px-3 py-2 text-left transition ${
                filtreAcik(f.id) ? `${f.cls} text-white` : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              <span className="block text-xl font-extrabold tabular-nums">{sayilar[f.id]}</span>
              <span className="block text-xs sm:text-sm font-semibold">{f.label}</span>
            </button>
          ))}
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={arama}
              onChange={(e) => setArama(e.target.value)}
              placeholder="Orto hastası ara..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm outline-none focus:bg-white focus:border-violet-500"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TAKIP_FILTRELERI.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filtre === f.id}
                onClick={() => filtreSec(f.id)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                  filtreAcik(f.id)
                    ? 'border-violet-600 bg-violet-600 text-white'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                }`}
              >
                {f.label} ({sayilar[f.id]})
              </button>
            ))}
          </div>
        </div>
        {filtre === 'randevulu' && (
          <IslemFiltresi
            gruplar={islemGruplari}
            toplam={randevulular.length}
            secili={seciliGrup}
            onSec={setIslemGrubu}
            aktifCls="border-violet-600 bg-violet-50 text-violet-800"
          />
        )}
        <BorcFiltreleri
          onlyDebtors={onlyDebtors}
          onDebtors={setOnlyDebtors}
          onlyOdemeyen={onlyOdemeyen}
          onOdemeyen={setOnlyOdemeyen}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {error ? (
          <div className="p-8 text-center text-sm text-rose-700">{error}</div>
        ) : !ortoData ? (
          <div className="p-8 text-center text-sm text-slate-400">Orto hastaları yükleniyor...</div>
        ) : items.length === 0 && filtre !== 'randevulu' ? (
          <div className="p-8 text-center space-y-1">
            <p className="text-base font-semibold text-slate-700">Henüz orto hastası yok</p>
            <p className="text-sm text-slate-500">
              {isDoctor
                ? 'Orto hastalarını klinik yöneticisi ekler.'
                : 'Orto işlemi veya randevusu girilen hasta burada görünür. Dosyadaki hastaları "Orto Hastası Ekle" ile girebilirsiniz.'}
            </p>
          </div>
        ) : liste.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">Bu listede hasta yok.</div>
        ) : (
          <>
            <div className={`hidden ${GRID} px-5 py-1.5 bg-slate-50 border-b border-slate-100 text-xs font-bold text-slate-500`}>
              <span>Hasta</span>
              <span>Aşama</span>
              <span>{filtre === 'randevulu' ? 'Randevu' : 'Kontrol'}</span>
              <span>Orto Borcu</span>
              <span />
            </div>
            <div className="divide-y divide-slate-100">
              {liste.map((i) => (
                <div key={i.id} className={`px-4 sm:px-5 py-2.5 space-y-2 xl:space-y-0 hover:bg-slate-50/70 ${GRID}`}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <button
                        type="button"
                        onClick={() => onOpenPatient(i.hasta)}
                        className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-violet-700 text-left"
                      >
                        {i.hasta}
                      </button>
                      {i.kartsiz && (
                        <span className="inline-flex px-2 py-0.5 rounded-md border bg-slate-100 text-slate-600 border-slate-200 text-xs font-bold whitespace-nowrap">
                          Kartsız
                        </span>
                      )}
                    </div>
                    {(i.telefon || hastaBul(cari, i.hasta)?.telefon) && (
                      <div className="text-xs sm:text-sm text-slate-500 tabular-nums">
                        {i.telefon || hastaBul(cari, i.hasta)?.telefon}
                      </div>
                    )}
                    <GenelBorcBilgisi patient={hastaBul(cari, i.hasta)} />
                  </div>
                  <div className="text-sm text-slate-700 min-w-0">
                    {i.kartsiz ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      <div className="flex flex-col items-start gap-1">
                        <EvreRozetleri item={i} />
                        <EksikRozeti item={i} />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    {filtre === 'randevulu' ? (
                      <RandevuSatirlari randevular={i.randevular} doctors={doctors} islemMetni={randevuMetni} />
                    ) : (
                      <TakipBadge item={i} />
                    )}
                    {(i.sonKontrol || i.sonrakiKontrol) && (
                      <div className="text-xs text-slate-500 tabular-nums">
                        {i.sonKontrol && `Son: ${formatDateTR(i.sonKontrol)}`}
                        {i.sonKontrol && i.sonrakiKontrol && ' · '}
                        {i.sonrakiKontrol && `Sonraki: ${formatDateTR(i.sonrakiKontrol)}`}
                      </div>
                    )}
                  </div>
                  <div className="text-sm min-w-0 tabular-nums">
                    <span className={`font-bold ${i.kalan > 0 ? 'text-rose-700' : 'text-slate-700'}`}>
                      {i.anlasilan > 0 ? formatTL(i.kalan) : i.odenen > 0 ? 'Ücret girilmemiş' : '—'}
                    </span>
                    <div className="text-xs text-slate-500">
                      {i.sonOdeme ? `Son ödeme: ${formatDateTR(i.sonOdeme)}` : i.anlasilan > 0 ? 'Yeni ödeme yok' : ''}
                    </div>
                  </div>
                  {isDoctor ? (
                    <span />
                  ) : i.kartsiz ? (
                    <div>
                      <button
                        type="button"
                        onClick={() => onNewKart(i.hasta)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold whitespace-nowrap transition"
                      >
                        <UserPlus className="w-4 h-4" />
                        Kart Aç
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <OrtoActions item={i} klinikAdi={ortoData.klinikAdi} onRandevu={onRandevu} onSeans={onSeans} />
                      {i.eksikler.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onNewKart(i.hasta, i)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-50 text-amber-900 text-xs font-semibold whitespace-nowrap transition"
                        >
                          <Pencil className="w-4 h-4" />
                          Bilgileri Tamamla
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {excelAcik && (
        <ExcelSheetModal
          sheets={excelSayfalari}
          selectAllId="tumu"
          quick={{ label: 'Sadece Bu Sekme', ids: [filtre] }}
          onClose={() => setExcelAcik(false)}
          onDownload={excelIndir}
        />
      )}
    </section>
  );
}
