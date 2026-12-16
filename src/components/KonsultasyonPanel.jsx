import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  HeartPulse,
  Pencil,
  Printer,
  RefreshCw,
  Save,
  ShieldAlert,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import {
  addKonsultasyon,
  deleteKonsultasyon,
  getHastaSaglik,
  getKonsultasyonKagitlari,
  getKonsultasyonlar,
  getPatientProfileByName,
  isGecerliKonsultasyonTarihi,
  linkKagitToKonsultasyon,
  saveHastaSaglik,
  syncKonsultasyonTarihSatiri,
  updateKonsultasyon,
  updateKonsultasyonTarih,
} from '../lib/api';
import { useRole } from '../lib/role';
import KonsultasyonCevapBolumu, { KonsultasyonSonucRozeti } from './KonsultasyonCevapBolumu';
import {
  ANESTEZI_SECENEKLERI,
  KONSULTASYON_BRANSLARI,
  KONSULTASYON_ISLEMLERI,
  generateKonsultasyonMetni,
  printKonsultasyonDocument,
  suggestBrans,
} from '../lib/konsultasyonData';
import { normalizeIlacAdi } from '../lib/receteData';
import { SAGLIK_GRUPLARI, TUM_SAGLIK_ETIKETLERI, getPatientAgeYears, isBulasiciEtiket } from '../lib/saglikUyari';
import { formatDateTR, formatDoctorName, toIsoDateLocal } from '../lib/utils';
import AutocompleteInput from './AutocompleteInput';
import DoctorSelect, { DoctorBadge } from './DoctorSelect';
import { copyText } from './ReceteFormModal';
import { AlerjikIlacSecici, KronikIlacEtiketleri } from './SaglikUyari';
import { ConfirmModal } from './SharedUI';
import TitckIlacArama from './TitckIlacArama';

const inputCls =
  'w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-500 outline-none';

const HIZLI_KONS_ILACLAR = [
  { ad: 'Coraspin 100 mg', etkenMadde: 'acetylsalicylic acid', atcKodu: 'B01AC06' },
  { ad: 'Plavix 75 mg', etkenMadde: 'clopidogrel', atcKodu: 'B01AC04' },
  { ad: 'Brilinta 90 mg', etkenMadde: 'ticagrelor', atcKodu: 'B01AC24' },
  { ad: 'Coumadin / Warfmadin 5 mg', etkenMadde: 'warfarin', atcKodu: 'B01AA03' },
  { ad: 'Xarelto 20 mg', etkenMadde: 'rivaroxaban', atcKodu: 'B01AF01' },
  { ad: 'Eliquis 5 mg', etkenMadde: 'apixaban', atcKodu: 'B01AF02' },
  { ad: 'Cordarone 200 mg', etkenMadde: 'amiodarone', atcKodu: 'C01BD01' },
  { ad: 'Beloc ZOK 50 mg', etkenMadde: 'metoprolol', atcKodu: 'C07AB02' },
  { ad: 'Dideral 40 mg', etkenMadde: 'propranolol', atcKodu: 'C07AA05' },
  { ad: 'Prolia 60 mg', etkenMadde: 'denosumab', atcKodu: 'M05BX04' },
  { ad: 'Fosamax 70 mg', etkenMadde: 'alendronic acid', atcKodu: 'M05BA04' },
  { ad: 'Glucophage 1000 mg', etkenMadde: 'metformin', atcKodu: 'A10BA02' },
];

const BULASICI_ETIKETLER = SAGLIK_GRUPLARI.filter((g) => g.baslik === 'Bulaşıcı Hastalıklar').flatMap(
  (g) => g.etiketler
);
const SISTEMIK_ETIKETLER = SAGLIK_GRUPLARI.filter(
  (g) => g.baslik !== 'Alerjiler' && g.baslik !== 'Bulaşıcı Hastalıklar'
).flatMap((g) => g.etiketler);

export default function KonsultasyonPanel({
  patients = [],
  doctors = [],
  lockedHasta = '',
  defaultDoktorId = '',
  showLoading,
  hideLoading,
  showToast,
  compact = false,
  onSaglikSaved,
}) {
  const [tarih, setTarih] = useState(() => toIsoDateLocal(new Date()));
  const [hasta, setHasta] = useState(lockedHasta || '');
  const [doktorId, setDoktorId] = useState(
    () => defaultDoktorId || doctors.find((d) => d.aktif !== false)?.id || ''
  );
  const [patientProfile, setPatientProfile] = useState(null);
  const [hastaliklar, setHastaliklar] = useState([]);
  const [ilaclar, setIlaclar] = useState([]);
  const [alerjikIlaclar, setAlerjikIlaclar] = useState([]);
  const [saglikSaving, setSaglikSaving] = useState(false);
  const [ozelHastalik, setOzelHastalik] = useState('');
  const [islemler, setIslemler] = useState(['Basit diş çekimi']);
  const [customIslem, setCustomIslem] = useState('');
  const [disNo, setDisNo] = useState('');
  const [anestezi, setAnestezi] = useState(ANESTEZI_SECENEKLERI[0]);
  const [brans, setBrans] = useState('Kardiyoloji');
  const [bransManual, setBransManual] = useState(false);
  const [ekBilgi, setEkBilgi] = useState('');
  const [metin, setMetin] = useState('');
  const [metinEdited, setMetinEdited] = useState(false);
  // Konsültasyon metni yalnızca "Konsültasyon Oluştur" düğmesiyle üretilir (açılışta taslak oluşmaz)
  const [olusturuldu, setOlusturuldu] = useState(false);

  const [history, setHistory] = useState([]);
  const [localOnly, setLocalOnly] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [tarihEdit, setTarihEdit] = useState(null); // { id, value }: listede tarihi düzenlenen kayıt
  const [metinEdit, setMetinEdit] = useState(null); // { id, value }: listede metni düzenlenen kayıt
  const [papers, setPapers] = useState({ items: [], urls: {} });
  const role = useRole();

  useEffect(() => {
    if (lockedHasta) setHasta(lockedHasta);
  }, [lockedHasta]);

  useEffect(() => {
    if (defaultDoktorId) setDoktorId(defaultDoktorId);
  }, [defaultDoktorId]);

  const loadHistory = useCallback(async () => {
    const papersPromise = getKonsultasyonKagitlari(lockedHasta)
      .then(setPapers)
      .catch(() => setPapers({ items: [], urls: {} }));
    try {
      const res = await getKonsultasyonlar();
      const list = lockedHasta
        ? res.items.filter(
            (x) => x.hasta.toLocaleLowerCase('tr-TR') === lockedHasta.toLocaleLowerCase('tr-TR')
          )
        : res.items;
      setHistory(list);
      setLocalOnly(Boolean(res.localOnly));
    } catch {
      setHistory([]);
    }
    await papersPromise;
  }, [lockedHasta]);

  const historyIds = useMemo(() => new Set(history.map((k) => k.id)), [history]);
  const unlinkedPapers = useMemo(
    () => papers.items.filter((p) => !p.konsultasyonId || !historyIds.has(p.konsultasyonId)),
    [papers.items, historyIds]
  );

  const handleLinkPaper = async (filmId, konsId) => {
    if (!konsId) return;
    showLoading?.('Kağıt konsültasyona bağlanıyor...');
    try {
      await linkKagitToKonsultasyon(filmId, konsId);
      await loadHistory();
      showToast?.('Kağıt konsültasyona bağlandı.', 'success');
    } catch (err) {
      showToast?.(err?.message || 'Bağlanamadı.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // Hasta seçilince kayıtlı sağlık bilgisi (hastalık + kronik ilaçlar) ve profili (TC, doğum tarihi) otomatik çek
  useEffect(() => {
    const name = String(hasta || '').trim();
    if (!name) {
      setPatientProfile(null);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const [saglik, profile] = await Promise.all([
          getHastaSaglik(name).catch(() => null),
          getPatientProfileByName(name).catch(() => null),
        ]);
        if (cancelled) return;
        setPatientProfile(profile);
        if (profile?.doktorId && !defaultDoktorId) {
          setDoktorId(profile.doktorId);
        }
        // Bu ekrandan sağlık bilgisi kaydedildiği için önceki hastanın bilgileri yeni hastaya taşınmaz
        if (saglik) {
          setHastaliklar(saglik.etiketler || []);
          setIlaclar(saglik.kullandigiIlaclar || []);
          setAlerjikIlaclar(saglik.alerjikIlaclar || []);
          setEkBilgi(saglik.not || '');
        }
      } catch {
        // ignore
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [hasta, defaultDoktorId]);

  // Branşı otomatik öner (kullanıcı elle değiştirmediyse)
  useEffect(() => {
    if (!bransManual) {
      setBrans(suggestBrans({ hastaliklar, ilaclar }));
    }
  }, [hastaliklar, ilaclar, bransManual]);

  const selectedDocObj = useMemo(
    () => doctors.find((d) => d.id === doktorId) || null,
    [doctors, doktorId]
  );

  const generatedText = useMemo(
    () =>
      generateKonsultasyonMetni({
        tarihLabel: tarih ? formatDateTR(tarih) : '',
        hasta: hasta.trim(),
        tcNo: patientProfile?.tcNo || '',
        dogumTarihi: patientProfile?.dogumTarihi || '',
        yas: getPatientAgeYears(patientProfile?.dogumTarihi),
        doktorAdi: selectedDocObj ? formatDoctorName(selectedDocObj) : '',
        brans: brans.trim(),
        hastaliklar,
        ilaclar,
        alerjikIlaclar,
        islemler,
        disNo: disNo.trim(),
        anestezi,
        ekBilgi: ekBilgi.trim(),
      }),
    [tarih, hasta, patientProfile, selectedDocObj, brans, hastaliklar, ilaclar, alerjikIlaclar, islemler, disNo, anestezi, ekBilgi]
  );

  // Oluşturulduktan sonra elle düzenlenmediyse seçimler değiştikçe metin güncel tutulur
  useEffect(() => {
    if (olusturuldu && !metinEdited) {
      setMetin(generatedText);
    }
  }, [generatedText, metinEdited, olusturuldu]);

  const handleOlustur = () => {
    if (!hasta.trim()) {
      showToast?.('Lütfen hasta seçiniz.', 'error');
      return;
    }
    setMetinEdited(false);
    setOlusturuldu(true);
    setMetin(generatedText);
  };

  // Sağlık bilgileri (ilaçlar, alerjiler, sistemik hastalıklar, not) konsültasyon oluşturmadan kaydedilir
  const handleSaveSaglik = async () => {
    const name = hasta.trim();
    if (!name) {
      showToast?.('Lütfen hasta seçiniz.', 'error');
      return;
    }
    setSaglikSaving(true);
    try {
      const res = await saveHastaSaglik(name, {
        etiketler: hastaliklar,
        kullandigiIlaclar: ilaclar,
        alerjikIlaclar,
        not: ekBilgi,
      });
      showToast?.('Sağlık bilgileri kaydedildi (konsültasyon oluşturulmadı).', 'success');
      onSaglikSaved?.(res);
    } catch (err) {
      showToast?.(err?.message || 'Sağlık bilgileri kaydedilemedi.', 'error');
    } finally {
      setSaglikSaving(false);
    }
  };

  const selectedMedNames = useMemo(
    () => new Set(ilaclar.map((m) => normalizeIlacAdi(m.ad))),
    [ilaclar]
  );

  const toggleItem = (list, setList, val) => {
    setList((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
  };

  const toggleIlac = (med) => {
    const key = normalizeIlacAdi(med.ad);
    if (!key) return;
    setIlaclar((prev) =>
      prev.some((x) => normalizeIlacAdi(x.ad) === key)
        ? prev.filter((x) => normalizeIlacAdi(x.ad) !== key)
        : [
            ...prev,
            {
              ad: med.ad,
              etkenMadde: med.etkenMadde || '',
              atcKodu: med.atcKodu || '',
              barkod: med.barkod || '',
              kategori: med.kategori || '',
            },
          ]
    );
    if (med.etiketOnerisi) {
      setHastaliklar((prev) => (prev.includes(med.etiketOnerisi) ? prev : [...prev, med.etiketOnerisi]));
    }
  };

  // Hazır listede olmayan, serbest yazılmış hastalıklar
  const ozelHastaliklar = hastaliklar.filter((t) => !TUM_SAGLIK_ETIKETLERI.includes(t));
  const addOzelHastalik = () => {
    const clean = ozelHastalik.trim();
    if (!clean) return;
    setHastaliklar((prev) =>
      prev.some((x) => x.toLocaleLowerCase('tr-TR') === clean.toLocaleLowerCase('tr-TR')) ? prev : [...prev, clean]
    );
    setOzelHastalik('');
  };

  const addCustomProcedure = () => {
    const clean = customIslem.trim();
    if (!clean) return;
    if (!islemler.includes(clean)) setIslemler((prev) => [...prev, clean]);
    setCustomIslem('');
  };

  const handleCopy = async (textToCopy = metin) => {
    const ok = await copyText(textToCopy);
    showToast?.(ok ? 'Konsültasyon metni panoya kopyalandı.' : 'Kopyalanamadı.', ok ? 'success' : 'error');
  };

  const handlePrint = (docObj = null) => {
    const textToPrint = docObj ? docObj.metin : metin;
    const ok = printKonsultasyonDocument({
      metin: textToPrint,
      brans: docObj ? docObj.brans : brans,
      hasta: docObj ? docObj.hasta : hasta,
      doktorAdi: docObj
        ? (() => {
            const d = doctors.find((x) => x.id === docObj.doktorId);
            return d ? formatDoctorName(d) : '';
          })()
        : selectedDocObj
        ? formatDoctorName(selectedDocObj)
        : '',
      tarihLabel: formatDateTR(docObj ? docObj.tarih : tarih),
    });
    if (!ok) {
      showToast?.('Yazdırma penceresi tarayıcı tarafından engellendi. Lütfen açılır pencerelere izin verin.', 'error');
    }
  };

  // Elle düzenlenmiş metin yeniden üretilmediği için "Tarih:" satırı burada güncellenir
  const handleTarihChange = (value) => {
    setTarih(value);
    if (metinEdited && isGecerliKonsultasyonTarihi(value)) {
      setMetin((prev) => syncKonsultasyonTarihSatiri(prev, value));
    }
  };

  const handleSaveTarih = async () => {
    if (!tarihEdit) return;
    if (!isGecerliKonsultasyonTarihi(tarihEdit.value)) {
      showToast?.('Geçerli bir konsültasyon tarihi seçiniz.', 'error');
      return;
    }
    showLoading?.('Konsültasyon tarihi güncelleniyor...');
    try {
      await updateKonsultasyonTarih(tarihEdit.id, tarihEdit.value);
      // Açık bir metin taslağı kaydedilirken eski "Tarih:" satırını geri yazmasın
      setMetinEdit((prev) =>
        prev?.id === tarihEdit.id
          ? { ...prev, value: syncKonsultasyonTarihSatiri(prev.value, tarihEdit.value) }
          : prev
      );
      setTarihEdit(null);
      await loadHistory();
      showToast?.('Konsültasyon tarihi güncellendi.', 'success');
    } catch (err) {
      showToast?.(err?.message || 'Tarih güncellenemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  const handleSaveMetin = async () => {
    if (!metinEdit) return;
    if (!metinEdit.value.trim()) {
      showToast?.('Konsültasyon metni boş olamaz.', 'error');
      return;
    }
    showLoading?.('Konsültasyon metni güncelleniyor...');
    try {
      await updateKonsultasyon(metinEdit.id, { metin: metinEdit.value });
      setMetinEdit(null);
      await loadHistory();
      showToast?.('Konsültasyon metni güncellendi.', 'success');
    } catch (err) {
      showToast?.(err?.message || 'Metin güncellenemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  const handleSave = async () => {
    if (!hasta.trim()) {
      showToast?.('Lütfen hasta seçiniz.', 'error');
      return;
    }
    if (!isGecerliKonsultasyonTarihi(tarih)) {
      showToast?.('Geçerli bir konsültasyon tarihi seçiniz.', 'error');
      return;
    }
    if (!metin.trim()) {
      showToast?.('Konsültasyon metni boş olamaz.', 'error');
      return;
    }
    showLoading?.('Konsültasyon kaydediliyor...');
    try {
      const res = await addKonsultasyon({
        hasta: hasta.trim(),
        doktorId,
        tarih,
        brans: brans.trim(),
        hastaliklar,
        ilaclar,
        islemler,
        metin: metin.trim(),
        not: ekBilgi.trim(),
      });
      await loadHistory();
      showToast?.(
        res.localOnly
          ? 'Konsültasyon yerel olarak kaydedildi (Supabase tablosu oluşturulunca buluta aktarılır).'
          : 'Konsültasyon kaydedildi.',
        'success'
      );
    } catch (err) {
      showToast?.(err?.message || 'Konsültasyon kaydedilemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  const handleDelete = async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!target) return;
    showLoading?.('Siliniyor...');
    try {
      await deleteKonsultasyon(target.id);
      setMetinEdit((prev) => (prev?.id === target.id ? null : prev));
      await loadHistory();
      showToast?.('Konsültasyon silindi.', 'success');
    } catch (err) {
      showToast?.(err?.message || 'Silinemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">İlaçlar ve Konsültasyon</h3>
              <p className="text-xs sm:text-sm text-slate-500">
                Kullandığı ilaçları, alerjilerini, sistemik ve bulaşıcı hastalıklarını kaydedin; &quot;Sağlık Bilgilerini Kaydet&quot; konsültasyon oluşturmadan kaydeder. Konsültasyon gerekirse işlemi seçip &quot;Konsültasyon Oluştur&quot;a basın.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSaveSaglik}
            disabled={saglikSaving || !hasta.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <HeartPulse className="w-4 h-4" />
            {saglikSaving ? 'Kaydediliyor...' : 'Sağlık Bilgilerini Kaydet'}
          </button>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 xl:gap-6 items-start">
          {/* Sol Sütun: Hasta, Branş, İlaçlar, Öykü ve İşlemler */}
          <div className="xl:col-span-7 space-y-4">
            {/* Temel Bilgiler */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="block text-sm font-semibold text-slate-600 mb-1">Tarih</span>
                <input type="date" value={tarih} onChange={(e) => handleTarihChange(e.target.value)} className={inputCls} />
              </label>
              <div>
                <span className="block text-sm font-semibold text-slate-600 mb-1">Hasta</span>
                <AutocompleteInput
                  value={hasta}
                  onChange={setHasta}
                  options={patients}
                  disabled={Boolean(lockedHasta)}
                  placeholder="Hasta adı (sağlık bilgileri otomatik gelir)..."
                  className={inputCls}
                />
              </div>
              <DoctorSelect
                id="konsDoctor"
                label="İsteyen Hekim"
                value={doktorId}
                onChange={setDoktorId}
                doctors={doctors}
              />
            </div>

            {/* İlgili Branş */}
            <div>
              <span className="block text-sm font-semibold text-slate-600 mb-1.5">
                İlgili Branş <span className="font-normal text-slate-500">(ilaç ve hastalığa göre otomatik önerilir)</span>
              </span>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {KONSULTASYON_BRANSLARI.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => {
                      setBrans(b);
                      setBransManual(true);
                    }}
                    className={`py-1.5 px-3 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                      brans === b
                        ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={brans}
                onChange={(e) => {
                  setBrans(e.target.value);
                  setBransManual(true);
                }}
                placeholder="Farklı bir branş yazın..."
                className={inputCls}
              />
            </div>

            {/* Kullandığı İlaçlar */}
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2.5">
              <div>
                <span className="block text-sm font-bold text-indigo-950">
                  Hastanın Kullandığı İlaçlar ({ilaclar.length})
                </span>
                <span className="block text-xs text-indigo-800/80">
                  Hasta kayıtlıysa kronik ilaçları otomatik dolar; TİTCK 8.000+ ilaçtan yenisini ekleyebilirsiniz.
                </span>
              </div>

              <TitckIlacArama
                onSelect={toggleIlac}
                selectedNames={selectedMedNames}
                placeholder="Kullandığı ilacı ara (örn: Plavix, Brilinta, Cordarone, Beloc, Coumadin, Xarelto, Prolia)..."
                allowFreeAdd
                compact
              />

              <div className="flex flex-wrap gap-1.5">
                {HIZLI_KONS_ILACLAR.map((m) => {
                  const active = selectedMedNames.has(normalizeIlacAdi(m.ad));
                  return (
                    <button
                      key={m.ad}
                      type="button"
                      onClick={() => toggleIlac(m)}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                        active
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-400'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {m.ad}
                    </button>
                  );
                })}
              </div>

              {ilaclar.length > 0 && (
                <div className="pt-1.5 border-t border-indigo-200/70">
                  <KronikIlacEtiketleri
                    ilaclar={ilaclar}
                    onRemove={(ad) =>
                      setIlaclar((prev) => prev.filter((x) => normalizeIlacAdi(x.ad) !== normalizeIlacAdi(ad)))
                    }
                  />
                </div>
              )}
            </div>

            {/* Alerjisi Olan İlaçlar */}
            <AlerjikIlacSecici value={alerjikIlaclar} onChange={setAlerjikIlaclar} compact />

            {/* Bulaşıcı Hastalıklar */}
            <div className="rounded-xl border-2 border-red-300 bg-red-50/60 p-3 space-y-2">
              <span className="flex items-center gap-1.5 text-sm font-bold text-red-800">
                <ShieldAlert className="w-4 h-4" />
                Bulaşıcı Hastalıklar ({hastaliklar.filter((t) => BULASICI_ETIKETLER.includes(t)).length})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {BULASICI_ETIKETLER.map((t) => {
                  const active = hastaliklar.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleItem(hastaliklar, setHastaliklar, t)}
                      className={`py-1.5 px-3 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                        active
                          ? 'border-red-600 bg-red-600 text-white'
                          : 'border-red-200 bg-white text-red-800 hover:border-red-400'
                      }`}
                    >
                      {active ? '✓ ' : ''}
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Sistemik Hastalık / Geçmiş */}
            <div>
              <span className="block text-sm font-semibold text-slate-600 mb-1.5">
                Sistemik Hastalık / Öykü ({hastaliklar.filter((t) => !BULASICI_ETIKETLER.includes(t)).length})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SISTEMIK_ETIKETLER.map((t) => {
                  const active = hastaliklar.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleItem(hastaliklar, setHastaliklar, t)}
                      className={`py-1.5 px-3 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                        active
                          ? 'border-amber-500 bg-amber-500 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-amber-400'
                      }`}
                    >
                      {active ? '✓ ' : ''}
                      {t}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex gap-1.5">
                <input
                  type="text"
                  value={ozelHastalik}
                  onChange={(e) => setOzelHastalik(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addOzelHastalik();
                    }
                  }}
                  placeholder="Listede yoksa özel hastalık yazın (örn: Romatoid artrit, Tiroid hastalığı)..."
                  className={inputCls}
                />
                <button
                  type="button"
                  onClick={addOzelHastalik}
                  disabled={!ozelHastalik.trim()}
                  className="px-3.5 rounded-xl border border-teal-600 bg-teal-600 hover:bg-teal-700 text-sm font-semibold text-white shrink-0 transition disabled:opacity-50"
                >
                  + Hastalık Ekle
                </button>
              </div>
              {ozelHastaliklar.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ozelHastaliklar.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleItem(hastaliklar, setHastaliklar, t)}
                      title="Kaldır"
                      className={`inline-flex items-center gap-1 py-1 px-2.5 rounded-lg border text-xs sm:text-sm font-semibold text-white transition ${
                        isBulasiciEtiket(t)
                          ? 'border-red-600 bg-red-600 hover:bg-red-700'
                          : 'border-amber-500 bg-amber-500 hover:bg-amber-600'
                      }`}
                    >
                      {t}
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Yapılacak İşlem */}
            <div className="space-y-2">
              <span className="block text-sm font-semibold text-slate-600">
                Yapılacak Dental İşlem(ler) ({islemler.length})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {KONSULTASYON_ISLEMLERI.map((p) => {
                  const active = islemler.includes(p.ad);
                  return (
                    <button
                      key={p.ad}
                      type="button"
                      onClick={() => toggleItem(islemler, setIslemler, p.ad)}
                      className={`py-1.5 px-3 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                        active
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-teal-400'
                      }`}
                    >
                      {active ? '✓ ' : ''}
                      {p.ad}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={customIslem}
                    onChange={(e) => setCustomIslem(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomProcedure();
                      }
                    }}
                    placeholder="Özel işlem ekle..."
                    className={inputCls}
                  />
                  <button
                    type="button"
                    onClick={addCustomProcedure}
                    className="px-3.5 rounded-xl border border-slate-300 bg-slate-100 hover:bg-slate-200 text-sm font-semibold text-slate-700 shrink-0 transition"
                  >
                    Ekle
                  </button>
                </div>
                <input
                  type="text"
                  value={disNo}
                  onChange={(e) => setDisNo(e.target.value)}
                  placeholder="Diş no / bölge (örn: 46, 48 gömülü)"
                  className={inputCls}
                />
                <select
                  value={anestezi}
                  onChange={(e) => setAnestezi(e.target.value)}
                  className={inputCls}
                >
                  {ANESTEZI_SECENEKLERI.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Ek Klinik Bilgi */}
            <label className="block">
              <span className="block text-sm font-semibold text-slate-600 mb-1">
                Ek Öykü / Not <span className="font-normal text-slate-500">(hastanın sağlık notu olarak da kaydedilir — örn. M.I. tarihi, stent sayısı, son INR)</span>
              </span>
              <textarea
                rows={2}
                value={ekBilgi}
                onChange={(e) => setEkBilgi(e.target.value)}
                placeholder="Örn: 8 ay önce M.I. sonrası 2 ilaç salınımlı stent takılmış."
                className={`${inputCls} resize-y`}
              />
            </label>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveSaglik}
                disabled={saglikSaving || !hasta.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Save className="w-4 h-4" />
                {saglikSaving ? 'Kaydediliyor...' : 'Sağlık Bilgilerini Kaydet'}
              </button>
              <span className="self-center ml-2 text-xs text-slate-500">Konsültasyon oluşturmadan kaydeder.</span>
            </div>
          </div>

          {/* Sağ Sütun: Oluşturulan Konsültasyon Metni */}
          <div className="xl:col-span-5 rounded-2xl border border-teal-200 bg-teal-50/40 p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm sm:text-base font-bold text-teal-950 inline-flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-teal-700" />
                Konsültasyon Metni
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleOlustur}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold transition"
                >
                  <Stethoscope className="w-4 h-4" />
                  {olusturuldu ? 'Yeniden Oluştur' : 'Konsültasyon Oluştur'}
                </button>
                {olusturuldu && metinEdited && (
                  <button
                    type="button"
                    onClick={() => {
                      setMetinEdited(false);
                      setMetin(generatedText);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs sm:text-sm font-semibold transition"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Otomatik Yenile
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleCopy(metin)}
                  disabled={!metin.trim()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Copy className="w-4 h-4" />
                  Kopyala
                </button>
                <button
                  type="button"
                  onClick={() => handlePrint()}
                  disabled={!metin.trim()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-teal-300 bg-white hover:bg-teal-50 text-teal-800 text-xs sm:text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Printer className="w-4 h-4" />
                  A4 Yazdır (Yanıt Formlu)
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!metin.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Save className="w-4 h-4" />
                  Konsültasyonu Kaydet
                </button>
              </div>
            </div>

            {!olusturuldu && !metin && (
              <p className="text-xs sm:text-sm text-teal-900/80 rounded-xl border border-dashed border-teal-300 bg-white/70 px-3 py-2">
                Henüz konsültasyon oluşturulmadı. Yapılacak işlemi ve branşı seçip &quot;Konsültasyon Oluştur&quot;a basın; yalnızca sağlık bilgisi girecekseniz &quot;Sağlık Bilgilerini Kaydet&quot; yeterli.
              </p>
            )}
            <textarea
              rows={compact ? 15 : 19}
              value={metin}
              placeholder="Konsültasyon metni burada oluşturulur..."
              onChange={(e) => {
                setMetin(e.target.value);
                setMetinEdited(true);
              }}
              className="w-full rounded-xl border border-teal-200 bg-white p-3 text-sm text-slate-800 font-sans leading-relaxed outline-none focus:border-teal-500 resize-y"
            />
          </div>
        </div>
      </div>

      {/* Kayıtlı Konsültasyon Geçmişi */}
      {history.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-base font-bold text-slate-800">
              Kayıtlı Konsültasyonlar ({history.length})
            </h4>
            {localOnly && (
              <span className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-md">
                Yerel kayıt modu (SQL güncellenince buluta geçer)
              </span>
            )}
          </div>
          <div className="divide-y divide-slate-100">
            {history.map((k) => (
              <div key={k.id} className="px-4 sm:px-5 py-2.5 space-y-2 hover:bg-slate-50/50 transition">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {!role.canWrite(k.doktorId) ? (
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 text-xs font-bold tabular-nums">
                        {formatDateTR(k.tarih)}
                      </span>
                    ) : tarihEdit?.id === k.id ? (
                      <span className="inline-flex items-center gap-1">
                        <input
                          type="date"
                          autoFocus
                          aria-label="Konsültasyon tarihi"
                          value={tarihEdit.value}
                          onChange={(e) => setTarihEdit({ id: k.id, value: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveTarih();
                            } else if (e.key === 'Escape') {
                              // Panel bir pencere içindeyse Escape pencereyi de kapatmasın
                              e.preventDefault();
                              e.stopPropagation();
                              setTarihEdit(null);
                            }
                          }}
                          className="rounded-lg border border-indigo-300 bg-white px-2 py-0.5 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={handleSaveTarih}
                          title="Tarihi kaydet"
                          className="p-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white transition"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setTarihEdit(null)}
                          title="Vazgeç"
                          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setTarihEdit({ id: k.id, value: k.tarih })}
                        title="Tarihi değiştir"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold tabular-nums transition"
                      >
                        {formatDateTR(k.tarih)}
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}
                    <span className="text-sm sm:text-[0.9375rem] font-bold text-slate-900">{k.hasta}</span>
                    {k.brans && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                        {k.brans}
                      </span>
                    )}
                    {k.doktorId && <DoctorBadge doktorId={k.doktorId} doctors={doctors} size="xs" />}
                    <KonsultasyonSonucRozeti sonuc={k.cevap?.sonuc} />
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handlePrint(k)}
                      title="Yazdır"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-slate-700 hover:text-teal-800 bg-white hover:bg-teal-50 border border-slate-200 hover:border-teal-200 rounded-lg text-xs sm:text-sm font-semibold transition"
                    >
                      <Printer className="w-4 h-4" />
                      <span className="hidden sm:inline">Yazdır</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy(k.metin)}
                      title="Kopyala"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-slate-700 hover:text-teal-800 bg-white hover:bg-teal-50 border border-slate-200 hover:border-teal-200 rounded-lg text-xs sm:text-sm font-semibold transition"
                    >
                      <Copy className="w-4 h-4" />
                      <span className="hidden sm:inline">Kopyala</span>
                    </button>
                    {role.canWrite(k.doktorId) && metinEdit?.id !== k.id && (
                      <button
                        type="button"
                        onClick={() => setMetinEdit({ id: k.id, value: k.metin })}
                        // Başka bir kaydın kaydedilmemiş metni sessizce kaybolmasın
                        disabled={Boolean(metinEdit) && historyIds.has(metinEdit.id)}
                        title={
                          metinEdit && historyIds.has(metinEdit.id)
                            ? 'Önce açık olan düzenlemeyi kaydedin veya vazgeçin'
                            : 'Metni düzenle'
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-slate-700 hover:text-teal-800 bg-white hover:bg-teal-50 border border-slate-200 hover:border-teal-200 rounded-lg text-xs sm:text-sm font-semibold transition disabled:opacity-40 disabled:pointer-events-none"
                      >
                        <Pencil className="w-4 h-4" />
                        <span className="hidden sm:inline">Düzenle</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(k)}
                      title="Sil"
                      hidden={!role.canWrite(k.doktorId)}
                      className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {metinEdit?.id === k.id && role.canWrite(k.doktorId) ? (
                  <div className="space-y-2">
                    <textarea
                      rows={compact ? 12 : 16}
                      autoFocus
                      aria-label="Konsültasyon metni"
                      value={metinEdit.value}
                      onChange={(e) => setMetinEdit({ id: k.id, value: e.target.value })}
                      className="w-full rounded-xl border border-teal-200 bg-white p-3 text-sm text-slate-800 font-sans leading-relaxed outline-none focus:border-teal-500 resize-y"
                    />
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setMetinEdit(null)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
                      >
                        <X className="w-4 h-4" />
                        Vazgeç
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveMetin}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition"
                      >
                        <Save className="w-4 h-4" />
                        Kaydet
                      </button>
                    </div>
                  </div>
                ) : (
                  <pre className="text-xs sm:text-sm text-slate-700 whitespace-pre-wrap font-sans bg-slate-50 rounded-xl px-3 py-2 border border-slate-100 max-h-[10rem] overflow-y-auto">
                    {k.metin}
                  </pre>
                )}
                {!String(k.id).startsWith('local_') && (
                  <KonsultasyonCevapBolumu
                    kons={k}
                    papers={papers.items.filter((p) => p.konsultasyonId === k.id)}
                    urls={papers.urls}
                    canEdit={role.canWrite(k.doktorId)}
                    onChanged={loadHistory}
                    showLoading={showLoading}
                    hideLoading={hideLoading}
                    showToast={showToast}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Film arşivinden yüklenip henüz bir konsültasyona bağlanmamış kağıtlar */}
      {unlinkedPapers.length > 0 && (
        <div className="bg-white border border-amber-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 sm:px-5 py-2.5 border-b border-amber-100 bg-amber-50/60">
            <h4 className="text-base font-bold text-amber-950">
              Bağlanmamış Konsültasyon Kağıtları ({unlinkedPapers.length})
            </h4>
            <p className="text-xs text-amber-900/80">
              Hastanın o sırada kayıtlı konsültasyonu olmadığı için otomatik bağlanamadı. Uygun konsültasyonu seçerek bağlayabilirsiniz.
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {unlinkedPapers.map((p) => {
              const options = history.filter(
                (k) =>
                  !String(k.id).startsWith('local_') &&
                  k.hasta.toLocaleLowerCase('tr-TR') === p.hasta.toLocaleLowerCase('tr-TR')
              );
              const full = papers.urls[p.storagePath];
              const thumb = papers.urls[p.thumbPath] || full;
              return (
                <div key={p.id} className="px-4 sm:px-5 py-2.5 flex flex-wrap items-center gap-3">
                  <a
                    href={full || undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="block w-16 h-20 rounded-lg border border-slate-200 bg-slate-50 overflow-hidden shrink-0"
                  >
                    {thumb && <img src={thumb} alt="Konsültasyon kağıdı" className="w-full h-full object-cover" />}
                  </a>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-slate-900">{p.hasta}</div>
                    <div className="text-xs text-slate-500">
                      {formatDateTR(p.filmTarihi)}
                      {p.not ? ` · ${p.not}` : ''}
                    </div>
                  </div>
                  {options.length > 0 && role.canWrite(p.doktorId) ? (
                    <select
                      defaultValue=""
                      onChange={(e) => handleLinkPaper(p.id, e.target.value)}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-teal-500"
                    >
                      <option value="" disabled>
                        Konsültasyona bağla...
                      </option>
                      {options.map((k) => (
                        <option key={k.id} value={k.id}>
                          {formatDateTR(k.tarih)}
                          {k.brans ? ` — ${k.brans}` : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-xs text-slate-500">
                      {options.length === 0 ? 'Bu hastanın kayıtlı konsültasyonu yok' : 'Başka hekime ait'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Konsültasyonu Sil"
        message="Bu konsültasyon kaydını silmek istediğinize emin misiniz?"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export function KonsultasyonModal({ open, onClose, ...props }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-2.5">
      <div className="bg-white w-[98vw] max-w-[2200px] h-[95vh] flex flex-col overflow-hidden rounded-2xl shadow-2xl border border-slate-200">
        <div className="shrink-0 flex items-center justify-between gap-4 px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-200 bg-gradient-to-r from-teal-50/80 via-white to-white">
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 truncate">
              İlaçlar ve Konsültasyon{props.lockedHasta ? ` — ${props.lockedHasta}` : ''}
            </h3>
            <p className="text-xs sm:text-sm text-slate-500">
              Kullandığı ilaçlar, ilaç alerjileri, sistemik hastalıklar ve not; gerekirse resmi konsültasyon formu
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            title="Kapat"
            className="p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
          >
            <X className="w-6 h-6" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-3 sm:py-4 bg-slate-50/50">
          <KonsultasyonPanel {...props} compact />
        </div>
        <div className="shrink-0 px-3 sm:px-6 py-3 border-t border-slate-200 bg-white flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 text-sm sm:text-base font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
          >
            Kapat
          </button>
        </div>
      </div>
    </div>
  );
}
