import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CreditCard,
  Info,
  Link2,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  SlidersHorizontal,
  Trash2,
  Unlink,
  Users,
  X,
} from 'lucide-react';
import { PAYMENT_METHODS } from '../lib/constants';
import {
  addPayment,
  deleteOdemeSozu,
  deletePayment,
  linkSharedAccount,
  saveOdemeSozu,
  unlinkSharedAccount,
  updatePayment,
} from '../lib/api';
import {
  computePaymentCardLedger,
  computeRecommendedTotal,
  findPlanItemsAddedAfterTotal,
  formatPaymentDateLabel,
  formatPlanItems,
  groupPlanItems,
  monthEndIso,
  monthStartIso,
  printPaymentCardDocument,
  roundCurrency,
} from '../lib/paymentCard';
import { formatTL, toIsoDateLocal } from '../lib/utils';
import { useRole } from '../lib/role';
import { Soz, SozFormu } from './BorcSatiri';
import PaymentTotalPanel from './PaymentTotalPanel';
import { TeklifKararButonlari } from './TeklifHaberVerModal';
import {
  aktifSecenekler,
  isoToTr,
  kesinPlanlar,
  secenekEtiketi,
  sonHaberMetni,
  teklifGunFarki,
  teklifSeridiGorunur,
} from '../lib/teklifTakip';
import SettlementModal from './SettlementModal';
import TutarInput from './TutarInput';

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500';
const LABEL_CLASS = 'block text-sm font-semibold text-slate-600 mb-1';
const SECONDARY_BUTTON_CLASS =
  'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-sm font-semibold transition';

const sameName = (a, b) =>
  String(a || '').trim().toLocaleLowerCase('tr-TR') === String(b || '').trim().toLocaleLowerCase('tr-TR');

const formatPercent = (n) => `%${n.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}`;

// Satırın türü düzenleme formunda hangi alanların görüneceğini belirler.
const rowKind = (row) => (!row || row.toplamTutar === 0 ? 'payment' : row.tutar > 0 ? 'mixed' : 'total');

// Ödeme kartı hekimden bağımsızdır: satırlara hekim yazılmaz.
// Ortak hesapta (eşler / aile) üyelerin satırları tek kartta toplanır.
export default function PatientPaymentsPanel({
  hastaAdi,
  protokolNo = '',
  account = null,
  patientNames = [],
  ortoHastalar = [],
  onOpenPatient,
  recordsTotalUcret = 0,
  treatmentPlans: tumPlanlar = [],
  patientRecords = [],
  tarife = [],
  payments = [],
  patientProfile = null,
  onTeklifHaberVer,
  onTeklifKarar,
  odemeFormuIstendi = false,
  onOdemeFormuAcildi,
  // Borçlar sayfasındaki hesap (ödeme sözüyle); borcu yoksa ya da hasta listesi yüklenmediyse null
  borcHesabi = null,
  onSozDegisti,
  onChanged,
  showLoading,
  hideLoading,
  showToast,
}) {
  // Doktor hesabı ödeme kartını yalnızca görüntüler.
  const { isDoctor: readOnly } = useRole();
  const [showForm, setShowForm] = useState(false);
  const [editingRow, setEditingRow] = useState(null);
  // Toplam panelinin açılış değerleri ({ scope, amount, aciklama }); kapalıyken null
  const [totalPanel, setTotalPanel] = useState(null);
  const [showSettlement, setShowSettlement] = useState(false);
  const [newPlanNoticeHidden, setNewPlanNoticeHidden] = useState(false);
  const [sozAcik, setSozAcik] = useState(false);

  const [tarih, setTarih] = useState(() => toIsoDateLocal(new Date()));
  const [toplamTutar, setToplamTutar] = useState('');
  const [tutar, setTutar] = useState('');
  const [odemeYontemi, setOdemeYontemi] = useState('Nakit');
  // Ortak hesapta satırın kime ait olduğu (tedavi / ödeme kimin adına)
  const [rowHasta, setRowHasta] = useState(hastaAdi);
  const [aciklama, setAciklama] = useState('');
  const [showLink, setShowLink] = useState(false);
  const [linkName, setLinkName] = useState('');

  const isShared = Boolean(account && account.members?.length > 1);
  const accountMembers = isShared ? account.members : [hastaAdi];
  // Satırın kaydedileceği hasta; form başlığında da görünür ki yanlış kişiye ödeme girilmesin
  const odemeSahibi = isShared ? rowHasta || hastaAdi : hastaAdi;
  const cardTitle = isShared ? accountMembers.join(' – ') : hastaAdi;
  const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || n;
  // Düzenlenen toplam satırının yönü: 'reduction' = vazgeçilen tedavi / indirim (toplamı düşürür)
  const [entryType, setEntryType] = useState('normal');
  // Tarihi tam bilinmeyen ödeme: başlangıç–bitiş aralığı (ay veya gün olarak)
  const [approxDate, setApproxDate] = useState(false);
  const [approxUnit, setApproxUnit] = useState('month');
  const [tarihBitis, setTarihBitis] = useState('');
  // Kâğıt karttan geçirilen, günü hiç bilinmeyen satır: tarihi boş kaydedilir, kartta en üstte durur
  const [tarihBelirsiz, setTarihBelirsiz] = useState(false);

  // Satır orto tedavisine mi genel tedaviye mi ait? null = henüz seçilmedi ('' genel, 'orto', 'orto_devir')
  const [ortoSecim, setOrtoSecim] = useState('');

  const resetDateFields = () => {
    setTarih(toIsoDateLocal(new Date()));
    setApproxDate(false);
    setApproxUnit('month');
    setTarihBitis('');
    setTarihBelirsiz(false);
  };

  useEffect(() => {
    setShowForm(false);
    setEditingRow(null);
    setTotalPanel(null);
    setShowSettlement(false);
    setNewPlanNoticeHidden(false);
    setSozAcik(false);
    resetDateFields();
    setToplamTutar('');
    setTutar('');
    setOdemeYontemi('Nakit');
    setRowHasta(hastaAdi);
    setAciklama('');
    setEntryType('normal');
    setShowLink(false);
    setLinkName('');
  }, [hastaAdi]);

  const ledger = useMemo(
    () => computePaymentCardLedger({ payments, recordsTotalUcret }),
    [payments, recordsTotalUcret]
  );

  // Orto ücreti karta yazıldıysa plandaki orto işlemleri genel toplamla karşılaştırmaya ikinci kez girmez
  const excludeOrto = useMemo(
    () =>
      roundCurrency(
        payments
          .filter((p) => p.ortoTur && sameName(p.hasta, hastaAdi))
          .reduce((sum, p) => sum + (Number(p.toplamTutar) || 0), 0)
      ) !== 0,
    [payments, hastaAdi]
  );
  // Hasta iki seçenekten birini seçmediyse kart yalnızca kesin olan ortak kalemlerle hesap yapar
  const treatmentPlans = useMemo(() => kesinPlanlar(tumPlanlar), [tumPlanlar]);
  const planGroups = useMemo(() => groupPlanItems(treatmentPlans, tarife), [treatmentPlans, tarife]);
  const planAdet = planGroups.reduce((sum, g) => sum + g.adet, 0);
  const planTamamlanan = planGroups.reduce((sum, g) => sum + g.tamamlanan, 0);
  const recommendedTotal = useMemo(
    () =>
      roundCurrency(
        computeRecommendedTotal(treatmentPlans, tarife, { excludeOrto }) + (Number(account?.otherPlanTotal) || 0)
      ),
    [treatmentPlans, tarife, excludeOrto, account]
  );
  // Orto ayrı toplandığından anlaşılan / liste karşılaştırması genel toplam üzerinden yapılır
  const agreedDiff =
    ledger.hasCardTotal && recommendedTotal > 0 ? roundCurrency(ledger.cardTotal - recommendedTotal) : 0;
  const newPlanGroups = useMemo(
    () => groupPlanItems(findPlanItemsAddedAfterTotal({ treatmentPlans, tarife, ledger, excludeOrto }), tarife),
    [treatmentPlans, tarife, ledger, excludeOrto]
  );
  const newPlanTotal = roundCurrency(newPlanGroups.reduce((sum, g) => sum + g.toplam, 0));

  const isEditing = Boolean(editingRow);
  const isFormOpen = showForm || isEditing;
  const formKind = rowKind(editingRow);
  const isReductionEntry = formKind !== 'payment' && entryType === 'reduction';
  const ortoKartiVar = (ad) => ortoHastalar.some((i) => sameName(i.hasta, ad));
  const ortoSorulur = ortoKartiVar(isShared ? rowHasta : hastaAdi) || Boolean(editingRow?.ortoTur);
  const ortoTur = ortoSorulur ? ortoSecim : '';
  const doldurulacakKalan =
    ledger.ortoToplam === 0 ? ledger.bakiye : ortoTur === null ? 0 : ortoTur ? ledger.ortoKalan : ledger.genelKalan;
  // Formdaki tarih alanlarından kaydedilecek başlangıç / bitiş tarihi
  const effectiveTarih = tarihBelirsiz ? '' : approxDate && approxUnit === 'month' ? monthStartIso(tarih.slice(0, 7)) : tarih;
  const effectiveTarihBitis = !approxDate
    ? ''
    : approxUnit === 'month'
    ? monthEndIso((tarihBitis || tarih).slice(0, 7))
    : tarihBitis;

  const previewKalan = useMemo(() => {
    if (!showForm && !editingRow) return ledger.bakiye;
    const amount = formKind === 'payment' ? 0 : Math.max(0, Number(toplamTutar) || 0);
    const draft = {
      tarih: tarihBelirsiz ? '' : tarih,
      toplamTutar: isReductionEntry ? -amount : amount,
      tutar: formKind === 'total' ? 0 : Math.max(0, Number(tutar) || 0),
      ortoTur: ortoTur || '',
    };
    const simulatedPayments = editingRow
      ? payments.map((p) => (p.id === editingRow.id ? { ...p, ...draft } : p))
      : [...payments, { id: '__preview__', createdAt: '9999-12-31T23:59:59Z', ...draft }];
    return computePaymentCardLedger({ payments: simulatedPayments, recordsTotalUcret }).bakiye;
  }, [
    showForm,
    editingRow,
    formKind,
    payments,
    recordsTotalUcret,
    tarih,
    tarihBelirsiz,
    toplamTutar,
    tutar,
    isReductionEntry,
    ortoTur,
    ledger.bakiye,
  ]);

  const openAddForm = () => {
    setEditingRow(null);
    setTotalPanel(null);
    resetDateFields();
    setToplamTutar('');
    setTutar('');
    setOdemeYontemi('Nakit');
    setRowHasta(hastaAdi);
    setAciklama('');
    setEntryType('normal');
    // Yalnızca orto borcu kaldıysa orto seçili gelir; ikisi de mümkünse kullanıcı seçmeden kaydedilmez
    setOrtoSecim(ledger.genelKalan <= 0 && ledger.ortoKalan > 0 ? 'orto' : null);
    setShowForm(true);
  };

  // Finans > "Ödeme Al" ile gelindiyse form kendiliğinden açılır ve ekrana getirilir
  const formRef = useRef(null);
  const formaKaydirRef = useRef(false);
  useEffect(() => {
    if (!odemeFormuIstendi || readOnly) return;
    formaKaydirRef.current = true;
    openAddForm();
    onOdemeFormuAcildi();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [odemeFormuIstendi]);
  useEffect(() => {
    if (!showForm || !formaKaydirRef.current) return;
    formaKaydirRef.current = false;
    formRef.current?.scrollIntoView({ block: 'center' });
  }, [showForm]);

  const openEditForm = (row) => {
    setShowForm(false);
    setTotalPanel(null);
    setEditingRow(row);
    const bas = row.tarih || toIsoDateLocal(new Date());
    const bit = row.isApproxDate ? row.tarihBitis : '';
    setTarih(bas);
    setApproxDate(Boolean(bit));
    setTarihBitis(bit || '');
    setTarihBelirsiz(!row.tarih);
    setApproxUnit(
      bit && bas === monthStartIso(bas.slice(0, 7)) && bit === monthEndIso(bit.slice(0, 7)) ? 'month' : bit ? 'day' : 'month'
    );
    setOrtoSecim(row.ortoTur || '');
    setEntryType(row.toplamTutar < 0 ? 'reduction' : 'normal');
    setToplamTutar(row.toplamTutar !== 0 ? String(Math.abs(row.toplamTutar)) : '');
    setTutar(row.tutar > 0 ? String(row.tutar) : '');
    setOdemeYontemi(row.odemeYontemi || 'Nakit');
    setRowHasta(row.hasta || hastaAdi);
    setAciklama(row.aciklama || '');
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingRow(null);
  };

  const openTotalPanel = (initial = {}) => {
    closeForm();
    setTotalPanel(initial);
  };

  const handleSubmitRow = async (e) => {
    e.preventDefault();
    const amountVal = formKind === 'payment' || toplamTutar === '' ? 0 : Number(toplamTutar);
    const payVal = formKind === 'total' || tutar === '' ? 0 : Number(tutar);
    if (
      !Number.isFinite(amountVal) ||
      amountVal < 0 ||
      !Number.isFinite(payVal) ||
      payVal < 0 ||
      (amountVal <= 0 && payVal <= 0)
    ) {
      showToast(
        formKind === 'payment' ? 'Lütfen ödenen tutarı giriniz.' : 'Lütfen geçerli bir tutar giriniz.',
        'error'
      );
      return;
    }
    if (ortoTur === null) {
      showToast('Bu satır orto tedavisi için mi, genel tedavi için mi? Lütfen seçiniz.', 'error');
      return;
    }

    if (approxDate) {
      if (!effectiveTarih || !effectiveTarihBitis) {
        showToast('Lütfen tarih aralığının başlangıç ve bitişini seçiniz.', 'error');
        return;
      }
      if (effectiveTarihBitis < effectiveTarih) {
        showToast('Bitiş, başlangıçtan önce olamaz.', 'error');
        return;
      }
    }

    const fields = {
      hasta: odemeSahibi,
      tarih: effectiveTarih,
      tarihBitis: effectiveTarihBitis,
      tarihBelirsiz,
      toplamTutar: isReductionEntry ? -amountVal : amountVal,
      tutar: payVal,
      odemeYontemi,
      ortoTur,
      aciklama: isReductionEntry && !aciklama.trim() ? 'Vazgeçilen tedavi' : aciklama,
    };

    showLoading(editingRow ? 'Ödeme kartı güncelleniyor...' : 'Ödeme kartına kaydediliyor...');
    try {
      if (editingRow) {
        const res = await updatePayment(editingRow.id, fields);
        showToast(res.message || 'Ödeme kartı satırı güncellendi.', 'success');
      } else {
        const res = await addPayment(fields);
        showToast(res.message || 'Ödeme kartı satırı kaydedildi.', 'success');
      }
      closeForm();
      setToplamTutar('');
      setTutar('');
      setAciklama('');
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Kayıt kaydedilemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleDelete = async (row) => {
    let confirmMsg;
    const tarihTxt = row.tarih ? `${formatPaymentDateLabel(row)} tarihli` : 'Tarihi belirsiz';
    if (row.toplamTutar < 0) {
      confirmMsg = `${tarihTxt} ${formatTL(Math.abs(row.toplamTutar))} toplam düşüş satırını silmek istiyor musunuz? (Kart toplamı tekrar artar.)`;
    } else if (row.toplamTutar > 0 && row.tutar > 0) {
      confirmMsg = `${tarihTxt} (Toplam: ${formatTL(row.toplamTutar)}, Ödenen: ${formatTL(row.tutar)}) kart satırını silmek istiyor musunuz?`;
    } else if (row.toplamTutar > 0) {
      confirmMsg = `${tarihTxt} ${formatTL(row.toplamTutar)} toplam tutar satırını silmek istiyor musunuz?`;
    } else {
      confirmMsg = `${tarihTxt} ${formatTL(row.tutar)} ödemesini silmek istiyor musunuz?`;
    }

    if (!window.confirm(confirmMsg)) return;
    showLoading('Satır siliniyor...');
    try {
      await deletePayment(row.id);
      if (editingRow?.id === row.id) closeForm();
      showToast('Ödeme kartı satırı silindi.', 'success');
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Satır silinemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleLink = async (e) => {
    e.preventDefault();
    const other = linkName.trim();
    const match = patientNames.find(
      (n) => n.toLocaleLowerCase('tr-TR') === other.toLocaleLowerCase('tr-TR')
    );
    if (!match) {
      showToast('Listeden kayıtlı bir hasta seçiniz.', 'error');
      return;
    }
    showLoading('Ortak hesap oluşturuluyor...');
    try {
      const res = await linkSharedAccount(hastaAdi, match);
      showToast(res.message, 'success');
      setShowLink(false);
      setLinkName('');
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Ortak hesap oluşturulamadı.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleUnlink = async () => {
    if (
      !window.confirm(
        `${hastaAdi} ortak hesaptan çıkarılsın mı? ${hastaAdi} adına girilmiş satırlar onun kendi kartına geçer; diğer üyelerin satırları onlarda kalır.`
      )
    )
      return;
    showLoading('Ortak hesaptan çıkarılıyor...');
    try {
      const res = await unlinkSharedAccount(hastaAdi);
      showToast(res.message, 'success');
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'İşlem yapılamadı.', 'error');
    } finally {
      hideLoading();
    }
  };

  const sozGorunur = Boolean(borcHesabi) && ledger.bakiye > 0;
  const sozFormuAcik = sozGorunur && sozAcik && !readOnly;
  const sozRef = useRef(null);
  // Söz formu kapanınca odak kaybolmasın
  const oncekiSozAcik = useRef(sozAcik);
  useEffect(() => {
    if (oncekiSozAcik.current && !sozAcik) sozRef.current?.querySelector('button')?.focus({ preventScroll: true });
    oncekiSozAcik.current = sozAcik;
  }, [sozAcik]);
  const sozUygula = async (fn) => {
    try {
      const res = await fn();
      showToast(res.message, 'success');
      await onSozDegisti?.();
      setSozAcik(false);
    } catch (err) {
      showToast(err?.message || 'İşlem başarısız oldu.', 'error');
    }
  };

  const linkCandidates = useMemo(() => {
    const exclude = new Set(accountMembers.map((n) => n.toLocaleLowerCase('tr-TR')));
    return patientNames.filter((n) => !exclude.has(n.toLocaleLowerCase('tr-TR')));
  }, [patientNames, accountMembers]);

  const handlePrint = () => {
    const ok = printPaymentCardDocument({ hastaAdi: cardTitle, protokolNo, ledger, teklifTakip: teklif });
    if (!ok) {
      showToast?.('Yazdırma penceresi tarayıcı tarafından engellendi. Lütfen açılır pencerelere izin verin.', 'error');
    }
  };

  const hasAnyTotal = ledger.hasCardTotal || ledger.ortoToplam !== 0;
  // Teklif takibi (karar bekleyen hasta) — hasta notundaki gizli etiketten gelir.
  const teklif = patientProfile?.teklifTakip || null;
  const teklifFiyat = patientProfile?.teklifFiyat || null;
  // Karar düğmeleri tek yerde: plan panelinde fiyat şeridi varsa kart yalnızca bilgi verir
  const kararBurada = !readOnly && !teklifSeridiGorunur(teklifFiyat, tumPlanlar);
  const teklifTodayIso = toIsoDateLocal(new Date());
  const hasPlanlandi = tumPlanlar.some((p) => p.durum === 'Planlandı');
  const teklifKarar = (payload) => onTeklifKarar?.({ ...payload, hasta: hastaAdi });
  const paidPercent =
    ledger.effectiveTotal > 0 ? Math.min(100, (ledger.totalOdenen / ledger.effectiveTotal) * 100) : 0;

  // Yalnızca kullanıcının yapması gereken bir şey varsa gösterilen tek satırlık bilgi
  let notice = null;
  if (!totalPanel && !isFormOpen) {
    // Fiyat verilmişse anlaşılan tutarı plan panelindeki şerit yönetir
    if (!ledger.hasCardTotal && (teklifFiyat || aktifSecenekler(tumPlanlar).length > 1)) {
      notice = null;
    } else if (!ledger.hasCardTotal && recommendedTotal > 0) {
      notice = {
        text: `Tedavi planı hazır (tahmini ${formatTL(recommendedTotal)}); anlaşılan tutar henüz karta yazılmadı.`,
        action: 'Anlaşılan Tutarı Belirle',
        onAction: () => openTotalPanel({ scope: '' }),
      };
    } else if (ledger.missingTotalWarning) {
      notice = {
        text: 'Kartta anlaşılan tutar yok; kalan borç hesaplanamıyor.',
        action: 'Anlaşılan Tutarı Belirle',
        onAction: () => openTotalPanel({ scope: '' }),
      };
    } else if (!ledger.hasCardTotal && ledger.recordsTotalUcret > 0) {
      notice = {
        text: `Yapılan işlemlerin tavsiye edilen toplamı ${formatTL(ledger.recordsTotalUcret)}; anlaşılan tutar henüz karta yazılmadı.`,
        action: 'Anlaşılan Tutarı Belirle',
        onAction: () => openTotalPanel({ scope: '' }),
      };
    } else if (newPlanTotal > 0 && !newPlanNoticeHidden && !(teklifFiyat && teklif?.durum === 'bekliyor')) {
      const items = formatPlanItems(newPlanGroups);
      notice = {
        text: `Plana sonradan eklenen işlem karta yansımadı: ${items} (${formatTL(newPlanTotal)}).`,
        action: 'Karta Ekle',
        onAction: () => openTotalPanel({ scope: '', amount: newPlanTotal, aciklama: `Ek tedavi: ${items}` }),
        onDismiss: () => setNewPlanNoticeHidden(true),
      };
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
      {/* Üst Başlık */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-slate-500" />
          <h3 className="text-base sm:text-lg font-bold text-slate-900">Ödeme Kartı</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handlePrint} className={SECONDARY_BUTTON_CLASS}>
            <Printer className="w-4 h-4" />
            Kartı Yazdır
          </button>
          <button type="button" onClick={() => setShowSettlement(true)} className={SECONDARY_BUTTON_CLASS}>
            <ReceiptText className="w-4 h-4" />
            İade / Hesap Kesimi
          </button>
          {!readOnly && (
            <>
              <button
                type="button"
                aria-expanded={Boolean(totalPanel)}
                onClick={() => (totalPanel ? setTotalPanel(null) : openTotalPanel())}
                className={SECONDARY_BUTTON_CLASS}
              >
                <SlidersHorizontal className="w-4 h-4" />
                {hasAnyTotal ? 'Toplam Tutarı Düzenle' : 'Anlaşılan Tutarı Belirle'}
              </button>
              <button
                type="button"
                onClick={() => (isFormOpen ? closeForm() : openAddForm())}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
              >
                {isFormOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {isFormOpen ? 'Formu Kapat' : 'Ödeme Al'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Ortak Hesap (eşler / aile) */}
      {isShared ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Users className="w-4 h-4 text-slate-500 shrink-0" />
            <span className="font-semibold">Ortak hesap:</span>
            {accountMembers.map((n, i) => (
              <span key={n} className="inline-flex items-center gap-1">
                {i > 0 && <span className="text-slate-400">+</span>}
                {n === hastaAdi || !onOpenPatient ? (
                  <b>{n}</b>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenPatient(n)}
                    className="font-bold underline decoration-slate-300 hover:text-slate-900"
                  >
                    {n}
                  </button>
                )}
              </span>
            ))}
            <span className="text-xs text-slate-500">· Toplam, ödenen ve kalan hepsinin ortak toplamıdır.</span>
          </div>
          {!readOnly && (
            <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
              <button type="button" onClick={() => setShowLink((v) => !v)} className="hover:text-slate-900 hover:underline">
                + Kişi Ekle
              </button>
              <button
                type="button"
                onClick={handleUnlink}
                className="inline-flex items-center gap-1 hover:text-rose-700 hover:underline"
              >
                <Unlink className="w-3.5 h-3.5" />
                Hesaptan Çıkar
              </button>
            </div>
          )}
        </div>
      ) : (
        !readOnly &&
        !showLink && (
          <div className="-mt-1 flex justify-end">
            <button
              type="button"
              onClick={() => setShowLink(true)}
              title="Eşler / aile üyeleri tek ödeme kartını paylaşsın"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 hover:underline"
            >
              <Link2 className="w-3.5 h-3.5" />
              Ortak hesaba bağla (eş / aile)
            </button>
          </div>
        )
      )}

      {showLink && !readOnly && (
        <form
          onSubmit={handleLink}
          className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex flex-col sm:flex-row sm:items-center gap-2"
        >
          <span className="text-sm font-semibold text-slate-700 shrink-0">
            {isShared ? 'Ortak hesaba ekle:' : `${hastaAdi} ile ortak kart:`}
          </span>
          <input
            list="ortak-hesap-hastalar"
            autoFocus
            value={linkName}
            onChange={(e) => setLinkName(e.target.value)}
            placeholder="Hasta adı yazın ve listeden seçin"
            className={INPUT_CLASS}
          />
          <datalist id="ortak-hesap-hastalar">
            {linkCandidates.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <div className="flex gap-2 shrink-0">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold transition"
            >
              Bağla
            </button>
            <button
              type="button"
              onClick={() => {
                setShowLink(false);
                setLinkName('');
              }}
              className={SECONDARY_BUTTON_CLASS}
            >
              Vazgeç
            </button>
          </div>
        </form>
      )}

      {/* Tedavi Planı Özeti */}
      {planGroups.length > 0 && (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-slate-700">
          <span className="font-semibold text-slate-500">Plan Özeti</span>
          <span className="min-w-0">
            {planGroups.map((g, i) => (
              <span key={g.key}>
                {i > 0 && <span className="text-slate-400"> · </span>}
                <b className="tabular-nums">{g.adet}</b> {g.islem}
              </span>
            ))}
          </span>
          {planTamamlanan > 0 && (
            <span className="text-xs text-slate-500 tabular-nums">
              {planTamamlanan}/{planAdet} tamamlandı
            </span>
          )}
        </div>
      )}

      {/* Özet Şeridi */}
      <div className="rounded-xl bg-slate-50 p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
          <div>
            <div className="text-sm text-slate-600">{hasAnyTotal ? 'Anlaşılan Toplam' : 'Toplam'}</div>
            <div className="mt-0.5 text-2xl font-bold text-slate-900 tabular-nums">{formatTL(ledger.effectiveTotal)}</div>
            <div className="mt-1 space-y-0.5 text-xs text-slate-500 tabular-nums">
              {Math.abs(agreedDiff) >= 1 && (
                <div>
                  {ledger.ortoToplam !== 0 ? 'Genel Liste/Plan' : 'Liste/Plan'}: {formatTL(recommendedTotal)}
                  {agreedDiff < 0 &&
                    ` · −${formatTL(-agreedDiff)} (${formatPercent((-agreedDiff / recommendedTotal) * 100)} indirim)`}
                </div>
              )}
              {ledger.ortoToplam !== 0 && (
                <div>
                  Orto: {formatTL(ledger.ortoToplam)} · Genel: {formatTL(ledger.effectiveTotal - ledger.ortoToplam)}
                </div>
              )}
              {ledger.totalReduction < 0 && (
                <div>Vazgeçilen / düşülen: −{formatTL(Math.abs(ledger.totalReduction))}</div>
              )}
              {!hasAnyTotal && <div>Henüz belirlenmedi</div>}
            </div>
          </div>

          <div>
            <div className="text-sm text-slate-600">Ödenen</div>
            <div className="mt-0.5 text-2xl font-bold text-emerald-700 tabular-nums">{formatTL(ledger.totalOdenen)}</div>
            <div className="mt-1 text-xs text-slate-500 tabular-nums">{ledger.paidRowCount} ödeme</div>
          </div>

          <div>
            <div className="text-sm text-slate-600">{ledger.bakiye < 0 ? 'İade / Avans' : 'Kalan'}</div>
            <div
              className={`mt-0.5 text-2xl font-bold tabular-nums ${
                ledger.bakiye > 0 ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {formatTL(Math.abs(ledger.bakiye))}
            </div>
            <div className="mt-1 space-y-0.5 text-xs text-slate-500 tabular-nums">
              {ledger.bakiye < 0 && (
                <div>
                  {ledger.totalReduction < 0
                    ? 'Vazgeçilen tedavi sonrası fazla ödeme; iade / mahsup gerekiyor'
                    : 'Kart toplamı üzeri ödeme'}
                </div>
              )}
              {ledger.bakiye === 0 && ledger.effectiveTotal > 0 && <div>Borç kapandı</div>}
              {ledger.ortoToplam !== 0 && (
                <div>
                  Orto: {formatTL(ledger.ortoKalan)} · Genel: {formatTL(ledger.genelKalan)}
                </div>
              )}
            </div>
            {sozGorunur && (
              <div ref={sozRef} className="mt-2">
                <Soz
                  hesap={borcHesabi}
                  todayIso={teklifTodayIso}
                  acik={sozFormuAcik}
                  onToggle={() => setSozAcik((a) => !a)}
                  readOnly={readOnly}
                />
              </div>
            )}
          </div>
        </div>

        {sozFormuAcik && (
          <SozFormu
            hesap={borcHesabi}
            todayIso={teklifTodayIso}
            onKaydet={(hesap, { tarih: sozTarihi, not }) =>
              sozUygula(() =>
                saveOdemeSozu({ hastaId: hesap.uyeler[0].id, tarih: sozTarihi, not, mevcut: hesap.soz })
              )
            }
            onKaldir={(soz) => sozUygula(() => deleteOdemeSozu(soz.id))}
            onVazgec={() => setSozAcik(false)}
            className="rounded-xl border px-3"
          />
        )}

        {ledger.effectiveTotal > 0 && (
          <div className="flex items-center gap-3">
            <div
              role="progressbar"
              aria-label="Ödenen oran"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.floor(paidPercent)}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200"
            >
              <div className="h-full rounded-full bg-emerald-600" style={{ width: `${paidPercent}%` }} />
            </div>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">%{Math.floor(paidPercent)} ödendi</span>
          </div>
        )}
      </div>

      {/* Teklif / Karar Takibi */}
      {teklif?.durum === 'bekliyor' && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-sm">
          <div className="min-w-0">
            <span className="font-bold text-amber-900 tabular-nums">
              {!teklifFiyat
                ? 'Karar Bekliyor'
                : `Verilen teklif: ${
                    teklifFiyat.fiyat
                      ? formatTL(teklifFiyat.fiyat)
                      : teklifFiyat.secenekler.map((s) => `${secenekEtiketi(s.kod)} ${formatTL(s.fiyat)}`).join(' / ')
                  }`}
            </span>
            <span className="text-xs text-amber-900/80">
              {teklifFiyat ? ' · Karar bekliyor' : ''} · {teklifGunFarki(teklif.teklifTarihi, teklifTodayIso)} gün
              {teklif.teklifTarihi ? ` · Teklif: ${isoToTr(teklif.teklifTarihi)}` : ''}
              {teklif.sonHaberTarihi ? ` · Son haber: ${sonHaberMetni(teklif)}` : ''}
            </span>
          </div>
          {teklifFiyat && (
            <span className="px-2 py-0.5 rounded-md border border-amber-200 bg-white text-xs font-semibold text-amber-900">
              Borç değil · Kabul edilince işlenir
            </span>
          )}
          {kararBurada && (
            <TeklifKararButonlari
              teklif={teklif}
              planOnaySecenegi={hasPlanlandi}
              onHaberVer={onTeklifHaberVer ? () => onTeklifHaberVer() : undefined}
              onKarar={teklifKarar}
            />
          )}
        </div>
      )}
      {teklif?.durum === 'kabul' && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-sm text-emerald-700">
          <span>
            <span className="font-semibold">Teklif Kabul Tarihi:</span> {isoToTr(teklif.kararTarihi) || '—'}
          </span>
          {kararBurada && onTeklifKarar && (
            <TeklifKararButonlari teklif={teklif} planOnaySecenegi={hasPlanlandi} onKarar={teklifKarar} />
          )}
        </div>
      )}
      {teklif?.durum === 'red' && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-rose-200 bg-rose-50/60 px-3.5 py-2 text-sm">
          <div className="min-w-0 text-rose-800">
            <span className="font-semibold">Teklif Red Tarihi:</span> {isoToTr(teklif.kararTarihi) || '—'}
            {teklif.redNedeni && <span className="text-rose-700/80"> · {teklif.redNedeni}</span>}
          </div>
          {kararBurada && (
            <TeklifKararButonlari teklif={teklif} planOnaySecenegi={hasPlanlandi} onKarar={teklifKarar} />
          )}
        </div>
      )}
      {!teklif?.durum && !readOnly && onTeklifKarar && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => teklifKarar({ durum: 'bekliyor' })}
            className="text-xs font-semibold text-amber-800 px-2.5 py-1 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100"
          >
            Karar Bekliyor İşaretle
          </button>
        </div>
      )}

      {/* Bilgi Şeridi */}
      {notice && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-700">
          <span className="flex min-w-0 items-center gap-2">
            <Info className="w-4 h-4 shrink-0 text-slate-500" />
            {notice.text}
          </span>
          {!readOnly && (
            <span className="flex items-center gap-3">
              <button
                type="button"
                onClick={notice.onAction}
                className="font-semibold text-slate-900 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-900"
              >
                {notice.action}
              </button>
              {notice.onDismiss && (
                <button
                  type="button"
                  onClick={notice.onDismiss}
                  aria-label="Bilgiyi gizle"
                  className="p-1 rounded-md text-slate-500 hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </span>
          )}
        </div>
      )}

      {totalPanel && !readOnly && (
        <PaymentTotalPanel
          hastaAdi={hastaAdi}
          accountMembers={accountMembers}
          isShared={isShared}
          ortoKartiVar={ortoKartiVar}
          payments={payments}
          recordsTotalUcret={recordsTotalUcret}
          ledger={ledger}
          recommendedTotal={recommendedTotal}
          planGroups={planGroups}
          kararBekliyor={teklif?.durum === 'bekliyor'}
          tarife={tarife}
          initial={totalPanel}
          onClose={() => setTotalPanel(null)}
          onSaved={onChanged}
          showLoading={showLoading}
          hideLoading={hideLoading}
          showToast={showToast}
        />
      )}

      {/* Ödeme Alma / Satır Düzenleme Formu */}
      {isFormOpen && (
        <form
          ref={formRef}
          key={editingRow?.id || 'yeni'}
          onSubmit={handleSubmitRow}
          className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="min-w-0 text-base font-bold text-slate-900">
              {!isEditing ? (
                <>
                  Ödeme Al <span className="font-semibold text-teal-700">· {odemeSahibi}</span>
                </>
              ) : formKind === 'payment' ? (
                'Ödemeyi Düzenle'
              ) : formKind === 'total' ? (
                'Toplam Satırını Düzenle'
              ) : (
                'Satırı Düzenle'
              )}
            </h4>
            <span aria-live="polite" className="text-sm text-slate-600 tabular-nums">
              Yeni kalan:{' '}
              <b className="text-slate-900">
                {formatTL(Math.abs(previewKalan))}
                {previewKalan < 0 ? ' (İade / Avans)' : ''}
              </b>
            </span>
          </div>

          {ortoSorulur && (
            <div role="group" aria-label="Satır türü" className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-600">Bu satır:</span>
              {[
                ['', 'Genel Tedavi', ledger.genelKalan],
                ['orto', 'Ortodonti', ledger.ortoKalan],
                ...(editingRow ? [['orto_devir', 'Ortodonti (sistemden önce ödenmiş)', null]] : []),
              ].map(([val, lbl, kalan]) => (
                <button
                  key={val}
                  type="button"
                  aria-pressed={ortoTur === val}
                  onClick={() => setOrtoSecim(val)}
                  className={`px-3 py-1.5 rounded-lg border text-sm font-semibold transition ${
                    ortoTur === val
                      ? 'border-slate-800 bg-slate-800 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-slate-500'
                  }`}
                >
                  {lbl}
                  {!isEditing && kalan > 0 && ledger.ortoToplam !== 0 ? ` (kalan ${formatTL(kalan)})` : ''}
                </button>
              ))}
              {ortoTur === null && <span className="text-sm text-slate-600">Seçim yapın</span>}
            </div>
          )}

          <div className="flex flex-wrap items-end gap-3">
            {formKind === 'total' && (
              <label className="w-full sm:w-52">
                <span className={LABEL_CLASS}>Satır türü</span>
                <select value={entryType} onChange={(e) => setEntryType(e.target.value)} className={INPUT_CLASS}>
                  <option value="normal">Toplam / ekleme (+)</option>
                  <option value="reduction">Vazgeçilen / indirim (−)</option>
                </select>
              </label>
            )}
            {formKind !== 'payment' && (
              <label className="w-full sm:w-44">
                <span className={LABEL_CLASS}>{isReductionEntry ? 'Düşülecek tutar (₺)' : 'Toplam tutar (₺)'}</span>
                <TutarInput
                  required={formKind === 'total'}
                  autoFocus
                  value={toplamTutar}
                  onChange={setToplamTutar}
                  className={INPUT_CLASS}
                />
              </label>
            )}

            {formKind !== 'total' && (
              <>
                <div className="w-full sm:w-52">
                  <div className="flex items-baseline justify-between gap-2">
                    <label htmlFor="odenen-tutar" className={LABEL_CLASS}>
                      Ödenen (₺)
                    </label>
                    {!isEditing && doldurulacakKalan > 0 && (
                      <button
                        type="button"
                        onClick={() => setTutar(String(doldurulacakKalan))}
                        className="text-xs font-bold text-emerald-700 hover:underline"
                      >
                        Kalanı Doldur
                      </button>
                    )}
                  </div>
                  <TutarInput
                    id="odenen-tutar"
                    required={formKind === 'payment'}
                    autoFocus={formKind === 'payment'}
                    value={tutar}
                    onChange={setTutar}
                    placeholder="Örn: 20.000"
                    className={INPUT_CLASS}
                  />
                </div>
                <label className="w-full sm:w-44">
                  <span className={LABEL_CLASS}>Ödeme yöntemi</span>
                  <select
                    value={odemeYontemi}
                    onChange={(e) => setOdemeYontemi(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}

            {isShared && (
              <label className="w-full sm:w-48">
                <span className={LABEL_CLASS}>Kimin adına</span>
                <select value={rowHasta} onChange={(e) => setRowHasta(e.target.value)} className={INPUT_CLASS}>
                  {accountMembers.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {/* Tarih: kesin gün veya yaklaşık aralık */}
          <div className="flex flex-wrap items-end gap-3">
            {!approxDate ? (
              <label className="w-full sm:w-44">
                <span className={LABEL_CLASS}>Tarih</span>
                <input
                  type="date"
                  required
                  disabled={tarihBelirsiz}
                  value={tarihBelirsiz ? '' : tarih}
                  onChange={(e) => setTarih(e.target.value)}
                  className={`${INPUT_CLASS} disabled:opacity-50 disabled:bg-slate-100`}
                />
              </label>
            ) : (
              <>
                <label className="w-full sm:w-36">
                  <span className={LABEL_CLASS}>Aralık türü</span>
                  <select value={approxUnit} onChange={(e) => setApproxUnit(e.target.value)} className={INPUT_CLASS}>
                    <option value="month">Ay aralığı</option>
                    <option value="day">Gün aralığı</option>
                  </select>
                </label>
                <label className="w-[calc(50%-0.375rem)] sm:w-44">
                  <span className={LABEL_CLASS}>{approxUnit === 'month' ? 'Başlangıç ayı' : 'En erken'}</span>
                  <input
                    type={approxUnit === 'month' ? 'month' : 'date'}
                    required
                    value={approxUnit === 'month' ? tarih.slice(0, 7) : tarih}
                    onChange={(e) =>
                      setTarih(approxUnit === 'month' ? monthStartIso(e.target.value) : e.target.value)
                    }
                    className={INPUT_CLASS}
                  />
                </label>
                <label className="w-[calc(50%-0.375rem)] sm:w-44">
                  <span className={LABEL_CLASS}>{approxUnit === 'month' ? 'Bitiş ayı' : 'En geç'}</span>
                  <input
                    type={approxUnit === 'month' ? 'month' : 'date'}
                    required
                    value={approxUnit === 'month' ? (tarihBitis || tarih).slice(0, 7) : tarihBitis}
                    onChange={(e) =>
                      setTarihBitis(approxUnit === 'month' ? monthEndIso(e.target.value) : e.target.value)
                    }
                    className={INPUT_CLASS}
                  />
                </label>
              </>
            )}
            <label className="inline-flex items-center gap-2 sm:pb-2 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={tarihBelirsiz}
                onChange={(e) => {
                  setTarihBelirsiz(e.target.checked);
                  setApproxDate(false);
                }}
                className="w-4 h-4 accent-emerald-600"
              />
              Tarih belirsiz
            </label>
            {!tarihBelirsiz && (
              <button
                type="button"
                aria-pressed={approxDate}
                onClick={() => {
                  if (!approxDate && !tarihBitis) setTarihBitis(tarih);
                  setApproxDate(!approxDate);
                }}
                className="sm:pb-2.5 text-xs font-semibold text-slate-600 underline decoration-slate-300 underline-offset-4 hover:text-slate-900"
              >
                {approxDate ? 'Kesin tarih gir' : 'Tarih aralığı gir'}
              </button>
            )}
          </div>
          {tarihBelirsiz && (
            <p className="text-xs text-slate-500">Kartta en üstte görünür · aylık tahsilat raporlarına sayılmaz</p>
          )}
          {approxDate && effectiveTarih && effectiveTarihBitis && effectiveTarihBitis >= effectiveTarih && (
            <p className="text-xs text-slate-500">
              Kartta:{' '}
              <b className="text-slate-700">
                {formatPaymentDateLabel({ tarih: effectiveTarih, tarihBitis: effectiveTarihBitis })}
              </b>{' '}
              · raporlarda başlangıç ayına sayılır
            </p>
          )}

          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <label className="flex-1">
              <span className={LABEL_CLASS}>Açıklama</span>
              <input
                type="text"
                value={aciklama}
                onChange={(e) => setAciklama(e.target.value)}
                placeholder={isReductionEntry ? 'Örn: Vazgeçilen: 1 Dolgu' : 'Örn: 1. taksit, ön ödeme'}
                className={INPUT_CLASS}
              />
            </label>
            <div className="flex gap-2 shrink-0">
              {isEditing && (
                <button type="button" onClick={closeForm} className={SECONDARY_BUTTON_CLASS}>
                  Vazgeç
                </button>
              )}
              <button
                type="submit"
                className="flex-1 sm:flex-none px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
              >
                {isEditing ? 'Satırı Güncelle' : 'Ödemeyi Kaydet'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Hesap Ekstresi */}
      <div className="relative overflow-x-auto">
        <table className="w-full text-left min-w-[560px]">
          <thead>
            <tr className="border-b border-slate-200 text-xs sm:text-sm font-semibold text-slate-500">
              <th className="px-3 py-2">Tarih</th>
              <th className="px-3 py-2 text-right">Toplam</th>
              <th className="px-3 py-2 text-right">Ödenen</th>
              <th className="px-3 py-2 text-right">Kalan</th>
              {!readOnly && (
                <th className="w-20 px-2 py-2">
                  <span className="sr-only">İşlem</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm sm:text-[0.9375rem] tabular-nums">
            {ledger.rows.length === 0 && (
              <tr>
                <td colSpan={readOnly ? 4 : 5} className="px-3 py-8 text-center text-sm text-slate-500">
                  Ödeme kartında henüz kayıt bulunmuyor.
                </td>
              </tr>
            )}

            {ledger.rows.map((row) => {
              // İlk toplam dışında toplamı değiştiren her satırın altında güncel toplam yazılır
              const changesTotal = row.isReduction || (row.toplamTutar > 0 && row.runningToplam !== row.toplamTutar);
              const details = [
                isShared && row.hasta && firstName(row.hasta),
                row.ortoTur && 'Orto',
                row.tutar > 0 && row.odemeYontemi,
                row.aciklama,
              ].filter(Boolean);
              return (
                <tr
                  key={row.id}
                  className={editingRow?.id === row.id ? 'bg-slate-100' : 'hover:bg-slate-50'}
                >
                  <td className="px-3 py-2.5 align-top">
                    <div className="font-semibold text-slate-800">
                      {formatPaymentDateLabel(row)}
                      {row.isApproxDate && (
                        <span
                          title="Tarih tam bilinmiyor; bu aralıkta yapıldı. Raporlarda başlangıç ayına sayılır."
                          className="ml-1.5 text-xs font-normal text-slate-500"
                        >
                          (yaklaşık)
                        </span>
                      )}
                    </div>
                    {details.length > 0 && (
                      <div className="mt-0.5 text-xs sm:text-sm text-slate-500">{details.join(' · ')}</div>
                    )}
                  </td>

                  <td className="px-3 py-2.5 text-right align-top whitespace-nowrap">
                    {row.toplamTutar !== 0 && (
                      <div className={`font-semibold ${row.isReduction ? 'text-rose-700' : 'text-slate-900'}`}>
                        {row.isReduction ? '−' : changesTotal ? '+' : ''}
                        {formatTL(Math.abs(row.toplamTutar))}
                      </div>
                    )}
                    {changesTotal && (
                      <div className="mt-0.5 text-xs font-semibold text-slate-600">
                        Yeni toplam: {formatTL(row.runningToplam)}
                      </div>
                    )}
                  </td>

                  <td className="px-3 py-2.5 text-right font-semibold text-emerald-700 align-top whitespace-nowrap">
                    {row.tutar > 0 && formatTL(row.tutar)}
                  </td>

                  <td className="px-3 py-2.5 text-right font-semibold text-slate-900 align-top whitespace-nowrap">
                    {formatTL(Math.abs(row.runningKalan))}
                    {row.runningKalan < 0 && (
                      <div className="mt-0.5 text-xs font-normal text-slate-500">İade / Avans</div>
                    )}
                  </td>

                  {!readOnly && (
                    <td className="px-2 py-1.5 text-right align-top whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditForm(row)}
                        title="Satırı Düzenle"
                        aria-label="Satırı Düzenle"
                        className="p-1.5 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(row)}
                        title="Satırı Sil"
                        aria-label="Satırı Sil"
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>

          {ledger.rows.length > 0 && (
            <tfoot>
              <tr className="border-t border-slate-300 text-sm sm:text-[0.9375rem] font-bold text-slate-900 tabular-nums">
                <td className="px-3 py-2.5">Genel Toplam</td>
                <td className="px-3 py-2.5 text-right whitespace-nowrap">{formatTL(ledger.effectiveTotal)}</td>
                <td className="px-3 py-2.5 text-right text-emerald-700 whitespace-nowrap">
                  {formatTL(ledger.totalOdenen)}
                </td>
                <td className={`px-3 py-2.5 text-right whitespace-nowrap ${ledger.bakiye > 0 ? 'text-rose-700' : ''}`}>
                  {formatTL(Math.abs(ledger.bakiye))}
                  {ledger.bakiye < 0 ? ' (İade / Avans)' : ''}
                </td>
                {!readOnly && <td />}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {showSettlement && (
        <SettlementModal
          hastaAdi={hastaAdi}
          cardTitle={cardTitle}
          protokolNo={protokolNo}
          otherMembers={accountMembers.filter((n) => !sameName(n, hastaAdi))}
          patientRecords={patientRecords}
          payments={payments}
          recordsTotalUcret={recordsTotalUcret}
          ledger={ledger}
          tarife={tarife}
          readOnly={readOnly}
          onClose={() => setShowSettlement(false)}
          onSaved={onChanged}
          showLoading={showLoading}
          hideLoading={hideLoading}
          showToast={showToast}
        />
      )}
    </div>
  );
}
