import { useCallback, useMemo, useState } from 'react';
import { ClipboardList, FileSpreadsheet, ListPlus, RefreshCw, Search, Syringe, UserPlus } from 'lucide-react';
import {
  CERRAHI_RANDEVU_ISLEM_GRUPLARI,
  cerrahiAsama,
  cerrahiHastalari,
  cerrahiRandevuIslemGrubu,
  defterEtiketi,
  GOREV_TURLERI,
} from '../lib/cerrahi';
import { exportWorkbookToExcel } from '../lib/excelExport';
import { randevuIslemFiltrele } from '../lib/orto';
import { useRole } from '../lib/role';
import { formatDateTR, toIsoDateLocal } from '../lib/utils';
import { BilgiButonu, BilgiEksikBadge, BTN_SADE, CerrahiActions, CerrahiAsamaBadge, GorevBadge, gorevDurumu } from './CerrahiShared';
import CerrahiListesiModal from './CerrahiListesiModal';
import ExcelSheetModal from './ExcelSheetModal';
import { BorcFiltreleri, GenelBorcBilgisi, hastaBul, hastaHaritasi, odemeDurumuMetni } from './OdemeTakipKarti';
import { hekimAdi, IslemFiltresi, RandevuSatirlari } from './RandevuSatirlari';

const acil = (turler) => (i) => i.acilGorevler.some((g) => turler.includes(g.tur));
const FILTRELER = [
  { id: 'bugun', label: 'İlgilenilecek', test: (i) => i.acilGorevler.length > 0 || i.bilgiEksik.length > 0 },
  // Kartsız hastaları da içeren ayrı listeden gelir (randevuluHastalar)
  { id: 'randevulu', label: 'Randevulu Hastalar', test: (i) => i.randevular.length > 0 },
  { id: 'hazir', label: 'Ameliyat Bekleyen', test: (i) => i.asama === 'hazir' },
  { id: 'onhazirlik', label: 'Muayene / Tomo / Karar', test: (i) => ['muayene', 'tomo', 'karar'].includes(i.asama) },
  { id: 'dikis', label: 'Dikiş', test: acil(['dikis']) },
  { id: 'kontrol', label: 'Aylık Kontrol', test: acil(['kontrol']) },
  { id: 'filmeksik', label: 'Film Eksik', test: (i) => i.filmEksik },
  { id: 'ustyapi', label: 'Üst Yapı Zamanı', test: acil(['ust_yapi', 'implant']) },
  { id: 'iyilesen', label: 'İyileşme Bekleyen', test: (i) => i.gorevler.some((g) => ['ust_yapi', 'implant'].includes(g.tur)) },
  { id: 'bilgi', label: 'Bilgilendirme Verilmedi', test: (i) => i.bilgiEksik.length > 0 },
  { id: 'olcu', label: 'Ölçüsü Eksik', test: (i) => i.olcuEksik > 0 },
  { id: 'biten', label: 'Tamamlanan / Vazgeçen', test: (i) => ['bitti', 'birakti'].includes(i.asama) },
  { id: 'tumu', label: 'Tümü', test: () => true },
];

const GRID = 'xl:grid xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1.5fr)_minmax(0,1.9fr)_26rem] xl:gap-4 xl:items-center';
const TOMO = { istendi: 'tomo istendi', var: 'tomo var' };

const randevuMetni = (implantSayisi) => (r) =>
  [defterEtiketi(r, { implantSayisi }) || 'İşlem belirtilmemiş', r.disNo && `Diş ${r.disNo}`].filter(Boolean).join(' · ');

export default function CerrahiTab({
  cerrahiData,
  error = '',
  loading = false,
  onRefresh,
  onOpenPatient,
  onAction,
  patientsOverview = [],
  doctors = [],
  showToast,
}) {
  const { isDoctor } = useRole();
  const [secilen, setSecilen] = useState(null);
  const [arama, setArama] = useState('');
  const [onlyDebtors, setOnlyDebtors] = useState(false);
  const [onlyOdemeyen, setOnlyOdemeyen] = useState(false);
  const [excelAcik, setExcelAcik] = useState(false);
  const [listeAcik, setListeAcik] = useState(false);
  const [islemGrubu, setIslemGrubu] = useState('tumu');
  const items = useMemo(() => cerrahiHastalari(cerrahiData?.items), [cerrahiData]);
  const randevulular = useMemo(() => cerrahiData?.randevuluHastalar || [], [cerrahiData]);
  const yazabilir = !isDoctor && cerrahiData?.tabloHazir;
  const cari = useMemo(() => hastaHaritasi(patientsOverview), [patientsOverview]);
  const borclu = useCallback((i) => (Number(hastaBul(cari, i.hasta)?.bakiye) || 0) > 0, [cari]);
  const odemeyen = useCallback((i) => Boolean(hastaBul(cari, i.hasta)?.odemeTakip?.gecikti), [cari]);

  const sayilar = useMemo(
    () => ({ ...Object.fromEntries(FILTRELER.map((f) => [f.id, items.filter(f.test).length])), randevulu: randevulular.length }),
    [items, randevulular]
  );
  const islemGruplari = useMemo(
    () =>
      CERRAHI_RANDEVU_ISLEM_GRUPLARI.map((g) => ({
        ...g,
        sayi: randevuIslemFiltrele(randevulular, cerrahiRandevuIslemGrubu, g.id).length,
      })),
    [randevulular]
  );
  // Yenilemede seçili grubun randevusu kalmadıysa tümüne dönülür
  const seciliGrup = islemGruplari.some((g) => g.id === islemGrubu && g.sayi > 0) ? islemGrubu : 'tumu';
  const filtre = secilen || ['bugun', 'hazir'].find((id) => sayilar[id] > 0) || 'tumu';
  const liste = useMemo(() => {
    const q = arama.trim().toLocaleLowerCase('tr-TR');
    const ara = (list) => list.filter((i) => i.hasta.toLocaleLowerCase('tr-TR').includes(q));
    let temel;
    if (filtre === 'randevulu') {
      temel = ara(randevuIslemFiltrele(randevulular, cerrahiRandevuIslemGrubu, seciliGrup));
    } else {
      temel = q ? ara(items) : items.filter(FILTRELER.find((f) => f.id === filtre).test);
    }
    return temel.filter((i) => (!onlyDebtors || borclu(i)) && (!onlyOdemeyen || odemeyen(i)));
  }, [items, randevulular, seciliGrup, filtre, arama, onlyDebtors, onlyOdemeyen, borclu, odemeyen]);

  const RANDEVU_BASLIKLARI = ['Hasta', 'Telefon', 'Aşama', 'Kart', 'Randevu', 'İşlem', 'Hekim', 'Genel Bakiye (₺)', 'Ödeme Durumu'];
  const randevuSatiri = (i) => {
    const hasta = hastaBul(cari, i.hasta);
    const metin = randevuMetni(i.implantSayisi);
    return {
      Hasta: i.hasta,
      Telefon: i.telefon || '',
      Aşama: i.kartsiz ? '' : cerrahiAsama(i.asama).label,
      Kart: i.kartsiz ? 'Kart yok' : '',
      Randevu: i.randevular.map((r) => `${formatDateTR(r.tarih)} ${r.baslangicSaati}`.trim()).join('\n'),
      İşlem: i.randevular.map(metin).join('\n'),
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
    const implant = i.implantSayisi || i.implantlar.filter((x) => !x.sokuldu).length;
    return {
      Hasta: i.hasta,
      Telefon: i.telefon || '',
      Aşama: cerrahiAsama(i.asama).label,
      'Plan / İmplant': [i.planlanan, implant ? `${implant} implant` : ''].filter(Boolean).join(' · '),
      Marka: i.marka || '',
      'Son Ameliyat': formatDateTR(i.sonAmeliyat),
      'Sıradaki İşler': i.gorevler.map((g) => `${GOREV_TURLERI[g.tur]}: ${gorevDurumu(g)[0]}`).join('\n'),
      Randevu: i.randevu ? `${formatDateTR(i.randevu.tarih)} ${i.randevu.baslangicSaati || ''}`.trim() : '',
      'Ölçü Eksik': i.olcuEksik || '',
      Bilgilendirme: i.bilgiEksik.length ? `Verilmedi (${i.bilgiEksik.map((t) => formatDateTR(t)).join(', ')})` : '',
      'Genel Bakiye (₺)': hasta ? hasta.bakiye : '',
      'Ödeme Durumu': odemeDurumuMetni(hasta),
    };
  };

  const excelIndir = async (ids) => {
    try {
      const secilenler = excelSayfalari.filter((s) => ids.includes(s.id));
      await exportWorkbookToExcel({
        fileName: `Klinik_Cerrahi_${toIsoDateLocal(new Date())}.xlsx`,
        sheets: secilenler.map((s) => ({
          name: s.label,
          rows: s.liste.map(s.satir || excelSatiri),
          emptyHeaders: s.basliklar || ['Hasta', 'Telefon', 'Aşama', 'Plan / İmplant', 'Marka', 'Son Ameliyat', 'Sıradaki İşler', 'Randevu', 'Ölçü Eksik', 'Bilgilendirme', 'Genel Bakiye (₺)', 'Ödeme Durumu'],
        })),
      });
      setExcelAcik(false);
    } catch (err) {
      showToast?.(err?.message || 'Excel oluşturulamadı.', 'error');
    }
  };

  return (
    <section className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">Cerrahi Hastaları</h2>
            <p className="text-sm text-slate-500">Ameliyat bekleyenler, dikiş, aylık kontrol, iyileşme süresi ve implant bilgileri</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
            <button
              type="button"
              onClick={() => setListeAcik(true)}
              disabled={!cerrahiData}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 text-indigo-800 text-sm font-semibold transition"
            >
              <ClipboardList className="w-4 h-4" />
              Cerrahi Listesi
            </button>
            {yazabilir && (
              <>
                <button
                  type="button"
                  onClick={() => onAction('toplu')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-sm font-semibold transition"
                >
                  <ListPlus className="w-4 h-4" />
                  Kayıtlı Hastalardan Aktar
                </button>
                <button
                  type="button"
                  onClick={() => onAction('kart')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
                >
                  <UserPlus className="w-4 h-4" />
                  Cerrahi Hastası Ekle
                </button>
              </>
            )}
          </div>
        </div>

        {cerrahiData && !cerrahiData.tabloHazir && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
            Cerrahi tabloları henüz kurulmadı. Liste işlem kayıtlarından hazırlanıyor; kart açma ve implant ölçüsü girme
            kurulumdan sonra çalışacak.
          </div>
        )}

        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={arama}
              onChange={(e) => setArama(e.target.value)}
              placeholder="Cerrahi hastası ara..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm outline-none focus:bg-white focus:border-indigo-500"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FILTRELER.filter((f) => sayilar[f.id] > 0 || ['bugun', 'randevulu', 'hazir', 'tumu'].includes(f.id)).map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filtre === f.id}
                onClick={() => {
                  setArama('');
                  setIslemGrubu('tumu');
                  setSecilen(f.id);
                }}
                className={`px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                  filtre === f.id && (!arama || filtre === 'randevulu')
                    ? 'border-indigo-600 bg-indigo-600 text-white'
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
            aktifCls="border-indigo-600 bg-indigo-50 text-indigo-800"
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
        ) : !cerrahiData ? (
          <div className="p-8 text-center text-sm text-slate-400">Cerrahi hastaları yükleniyor...</div>
        ) : liste.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            {items.length === 0 && filtre !== 'randevulu' ? 'Henüz cerrahi hastası yok.' : 'Bu listede hasta yok.'}
          </div>
        ) : (
          <>
            <div className={`hidden ${GRID} px-5 py-1.5 bg-slate-50 border-b border-slate-100 text-xs font-bold text-slate-500`}>
              <span>Hasta</span>
              <span>{filtre === 'randevulu' ? 'Randevu' : 'Plan / Ameliyat'}</span>
              <span>{filtre === 'randevulu' ? '' : 'Sıradaki İşler'}</span>
              <span />
            </div>
            <div className="divide-y divide-slate-100">
              {liste.map((i) => {
                if (filtre === 'randevulu') {
                  return (
                    <div key={i.hasta} className={`px-4 sm:px-5 py-2.5 space-y-2 xl:space-y-0 hover:bg-slate-50/70 ${GRID}`}>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <button
                            type="button"
                            onClick={() => onOpenPatient(i.hasta)}
                            className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-indigo-700 text-left"
                          >
                            {i.hasta}
                          </button>
                          {i.kartsiz ? (
                            <span className="inline-flex px-2 py-0.5 rounded-md border bg-slate-100 text-slate-600 border-slate-200 text-xs font-bold whitespace-nowrap">
                              Kart yok
                            </span>
                          ) : (
                            <CerrahiAsamaBadge asama={i.asama} />
                          )}
                        </div>
                        {i.telefon && <div className="text-xs sm:text-sm text-slate-500 tabular-nums">{i.telefon}</div>}
                        <GenelBorcBilgisi patient={hastaBul(cari, i.hasta)} />
                      </div>
                      <div className="min-w-0 xl:col-span-2">
                        <RandevuSatirlari randevular={i.randevular} doctors={doctors} islemMetni={randevuMetni(i.implantSayisi)} />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {yazabilir && i.kartsiz && (
                          <button type="button" onClick={() => onAction('kart', null, { hasta: i.hasta })} className={BTN_SADE}>
                            <UserPlus className="w-4 h-4" />
                            Kart Aç
                          </button>
                        )}
                      </div>
                    </div>
                  );
                }
                // Zamanı gelmemiş iş için randevu / mesaj düğmesi çıkmaz
                const gorev = i.acilGorevler[0] || null;
                return (
                  <div key={i.hasta} className={`px-4 sm:px-5 py-2.5 space-y-2 xl:space-y-0 hover:bg-slate-50/70 ${GRID}`}>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <button
                          type="button"
                          onClick={() => onOpenPatient(i.hasta)}
                          className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-indigo-700 text-left"
                        >
                          {i.hasta}
                        </button>
                        <CerrahiAsamaBadge asama={i.asama} />
                      </div>
                      {i.telefon && <div className="text-xs sm:text-sm text-slate-500 tabular-nums">{i.telefon}</div>}
                      <GenelBorcBilgisi patient={hastaBul(cari, i.hasta)} />
                    </div>
                    <div className="text-sm text-slate-700 min-w-0 space-y-0.5">
                      {i.bekleyenAsama && (
                        <div>
                          {[
                            i.planlanan || (i.implantSayisi ? '' : 'Plan girilmedi'),
                            i.implantSayisi && `${i.implantSayisi} implant`,
                            i.marka,
                            TOMO[i.tomo],
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      )}
                      {i.sonAmeliyat && (
                        <div className="text-slate-500">
                          Son ameliyat: <span className="tabular-nums">{formatDateTR(i.sonAmeliyat)}</span>
                          {i.implantlar.length > 0 && ` · ${i.implantlar.filter((x) => !x.sokuldu).length} implant`}
                          {i.olcuEksik > 0 && <span className="text-amber-700 font-semibold"> · {i.olcuEksik} ölçü eksik</span>}
                        </div>
                      )}
                      {!i.sonAmeliyat && i.implantlar.length > 0 && (
                        <div className="text-slate-500">
                          Önceden yapılmış {i.implantlar.length} implant
                          {i.olcuEksik > 0 && <span className="text-amber-700 font-semibold"> · {i.olcuEksik} ölçü eksik</span>}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1 min-w-0">
                      {i.bekleyenAsama && i.randevu && (
                        <span className="inline-flex px-2 py-0.5 rounded-md border bg-emerald-50 text-emerald-800 border-emerald-200 text-xs font-bold tabular-nums">
                          Randevu {formatDateTR(i.randevu.tarih)} {i.randevu.baslangicSaati}
                        </span>
                      )}
                      {i.bilgiEksik.length > 0 && <BilgiEksikBadge />}
                      {i.gorevler.map((g) => (
                        <GorevBadge key={`${g.tur}${g.kaynak}${g.dis}`} gorev={g} />
                      ))}
                    </div>
                    {isDoctor ? (
                      <span />
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {(gorev || i.bekleyenAsama) && (
                          <CerrahiActions item={i} gorev={gorev} klinikAdi={cerrahiData.klinikAdi} onAction={onAction} />
                        )}
                        {i.bilgiEksik.length > 0 && (
                          <BilgiButonu onClick={() => onAction('bilgi', i, { tarih: i.bilgiEksik[0] })} />
                        )}
                        {yazabilir && i.bekleyenAsama && (
                          <button type="button" onClick={() => onAction('ameliyat', i)} className={BTN_SADE}>
                            <Syringe className="w-4 h-4" />
                            Ameliyat İşle
                          </button>
                        )}
                        {yazabilir && i.bekleyenAsama && (
                          <button type="button" onClick={() => onAction('kart', i)} className={BTN_SADE}>
                            Düzenle
                          </button>
                        )}
                        {yazabilir && i.olcuEksik > 0 && (
                          <button type="button" onClick={() => onAction('olcu', i)} className={BTN_SADE}>
                            Ölçüleri Gir
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {listeAcik && (
        <CerrahiListesiModal
          cerrahiData={cerrahiData}
          doctors={doctors}
          randevuEklenebilir={!isDoctor}
          onRandevuEkle={(ek) => onAction('listeRandevu', null, ek)}
          onClose={() => setListeAcik(false)}
          showToast={showToast}
        />
      )}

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
