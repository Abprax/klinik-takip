import { useMemo, useState } from 'react';
import { FileSpreadsheet, RefreshCw, Search } from 'lucide-react';
import { exportWorkbookToExcel } from '../lib/excelExport';
import { HAREKETSIZ_GUN, PROTEZ_AILELERI, PROTEZ_LISTELERI, protezListele, TESLIM_GUN } from '../lib/protezTakip';
import { useRole } from '../lib/role';
import { formatDateTR, toIsoDateLocal } from '../lib/utils';
import ExcelSheetModal from './ExcelSheetModal';
import { BorcFiltreleri, GenelBorcBilgisi, hastaBul, hastaHaritasi, odemeDurumuMetni } from './OdemeTakipKarti';
import { IsAdi, IsAsamasi, isDurumMetni, IsRozetleri, ProtezActions } from './ProtezShared';
import { hekimAdi, IslemFiltresi } from './RandevuSatirlari';

const BASLIKLAR = ['Hasta', 'Telefon', 'Protez', 'Diş', 'Son Adım', 'Son Tarih', 'Sıradaki', 'Durum', 'Bekleme (gün)', 'Randevu', 'Hekim', 'Genel Bakiye (₺)', 'Ödeme Durumu'];
const ACIKLAMA = {
  verilecek: 'İşi labda olmayan ve protez randevusu bulunmayan hastalar; en uzun bekleyen üstte.',
  olcu: 'Başlığı takılmış ya da dişi kesilmiş, henüz ölçüsü alınmamış hastalar.',
  teslim: `Son ${TESLIM_GUN} günde teslim edilen protezler.`,
};

export default function ProtezTab({
  liste,
  klinikAdi,
  error = '',
  loading = false,
  onRefresh,
  onOpenPatient,
  onRandevu,
  patientsOverview = [],
  doctors = [],
  showToast,
}) {
  const { isDoctor } = useRole();
  const [secilen, setSecilen] = useState('verilecek');
  const [aile, setAile] = useState('tumu');
  const [arama, setArama] = useState('');
  const [onlyDebtors, setOnlyDebtors] = useState(false);
  const [onlyOdemeyen, setOnlyOdemeyen] = useState(false);
  const [excelAcik, setExcelAcik] = useState(false);
  const cari = useMemo(() => hastaHaritasi(patientsOverview), [patientsOverview]);
  const tum = useMemo(() => liste || [], [liste]);

  // Sayılar hasta sayısıdır ve seçili türe göre değişir
  const sayilar = useMemo(
    () => Object.fromEntries(PROTEZ_LISTELERI.map((l) => [l.id, protezListele(tum, l.id, aile).length])),
    [tum, aile]
  );
  const aileler = useMemo(() => PROTEZ_AILELERI.map((a) => ({ ...a, sayi: protezListele(tum, secilen, a.id).length })), [tum, secilen]);
  const q = arama.trim().toLocaleLowerCase('tr-TR');
  const satirlar = useMemo(
    () =>
      // Arama bütün protez hastalarında yapılır
      (q ? protezListele(tum).filter((h) => h.hasta.toLocaleLowerCase('tr-TR').includes(q)) : protezListele(tum, secilen, aile)).filter((h) => {
        const hasta = hastaBul(cari, h.hasta);
        return (!onlyDebtors || Number(hasta?.bakiye) > 0) && (!onlyOdemeyen || Boolean(hasta?.odemeTakip?.gecikti));
      }),
    [tum, secilen, aile, q, onlyDebtors, onlyOdemeyen, cari]
  );

  const excelSayfalari = PROTEZ_LISTELERI.map((l) => {
    const hastalar = protezListele(tum, l.id);
    return { id: l.id, label: l.label, hastalar, count: hastalar.length };
  });
  const excelSatirlari = (h) => {
    const hasta = hastaBul(cari, h.hasta);
    return h.isler.map((is) => ({
      Hasta: h.hasta,
      Telefon: h.telefon,
      Protez: is.malzeme,
      Diş: is.bolge || is.disler.join(', '),
      'Son Adım': is.son.label,
      'Son Tarih': formatDateTR(is.son.tarih),
      Sıradaki: is.siradaki,
      Durum: isDurumMetni(is),
      'Bekleme (gün)': is.beklemeGun ?? '',
      Randevu: is.randevu ? `${formatDateTR(is.randevu.tarih)} ${is.randevu.baslangicSaati}`.trim() : '',
      Hekim: hekimAdi(doctors, is.doktorId),
      'Genel Bakiye (₺)': hasta ? hasta.bakiye : '',
      'Ödeme Durumu': odemeDurumuMetni(hasta),
    }));
  };
  const excelIndir = async (ids) => {
    try {
      await exportWorkbookToExcel({
        fileName: `Klinik_Protez_${toIsoDateLocal(new Date())}.xlsx`,
        sheets: excelSayfalari
          .filter((s) => ids.includes(s.id))
          .map((s) => ({ name: s.label, rows: s.hastalar.flatMap(excelSatirlari), emptyHeaders: BASLIKLAR })),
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
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">Protez Hastaları</h2>
            <p className="text-sm text-slate-500">
              Liste işlem, lab ve randevu kayıtlarından kendiliğinden oluşur. {HAREKETSIZ_GUN} gündür hareketi olmayan iş ayrıca işaretlenir.
            </p>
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
              disabled={tum.length === 0 || patientsOverview.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-sm font-semibold text-slate-700 transition"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={arama}
              onChange={(e) => setArama(e.target.value)}
              aria-label="Protez hastası ara"
              placeholder="Protez hastası ara..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PROTEZ_LISTELERI.map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={!q && secilen === l.id}
                onClick={() => {
                  setArama('');
                  setSecilen(l.id);
                }}
                className={`px-2.5 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                  !q && secilen === l.id
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-600'
                }`}
              >
                {l.label} ({sayilar[l.id]})
              </button>
            ))}
          </div>
        </div>
        <IslemFiltresi
          baslik="Tür"
          gruplar={aileler.slice(1)}
          toplam={aileler[0].sayi}
          tumuLabel={aileler[0].label}
          secili={aile}
          onSec={(id) => {
            setArama('');
            setAile(id);
          }}
          aktifCls="border-teal-600 bg-teal-50 text-teal-800"
        />
        <BorcFiltreleri
          onlyDebtors={onlyDebtors}
          onDebtors={setOnlyDebtors}
          onlyOdemeyen={onlyOdemeyen}
          onOdemeyen={setOnlyOdemeyen}
        />
        {!q && ACIKLAMA[secilen] && <p className="text-sm text-slate-500">{ACIKLAMA[secilen]}</p>}
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {error ? (
          <div className="p-8 text-center text-sm text-rose-700">{error}</div>
        ) : !liste ? (
          <div className="p-8 text-center text-sm text-slate-400">Protez hastaları yükleniyor...</div>
        ) : satirlar.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">Bu listede hasta yok.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {satirlar.map((h) => (
              <div
                key={h.hasta}
                className="px-4 sm:px-5 py-2.5 hover:bg-slate-50/70 xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,4fr)] xl:gap-4 space-y-2 xl:space-y-0"
              >
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenPatient(h.hasta)}
                    className="text-sm sm:text-[0.9375rem] font-bold text-slate-900 hover:text-teal-700 text-left"
                  >
                    {h.hasta}
                  </button>
                  {h.telefon && <div className="text-xs sm:text-sm text-slate-500 tabular-nums">{h.telefon}</div>}
                  <GenelBorcBilgisi patient={hastaBul(cari, h.hasta)} />
                </div>
                <div className="min-w-0 space-y-2.5">
                  {h.isler.map((is) => (
                    <div
                      key={is.id}
                      className="space-y-1.5 md:space-y-0 md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.6fr)_minmax(0,1.4fr)_15rem] md:gap-4 md:items-center"
                    >
                      <IsAdi is={is} />
                      <IsAsamasi is={is} />
                      <IsRozetleri is={is} />
                      {isDoctor ? (
                        <span />
                      ) : (
                        <ProtezActions hasta={h.hasta} telefon={h.telefon} is={is} klinikAdi={klinikAdi} onRandevu={onRandevu} />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {excelAcik && (
        <ExcelSheetModal
          sheets={excelSayfalari}
          selectAllId="tumu"
          quick={{ label: 'Sadece Bu Sekme', ids: [secilen] }}
          onClose={() => setExcelAcik(false)}
          onDownload={excelIndir}
        />
      )}
    </section>
  );
}
