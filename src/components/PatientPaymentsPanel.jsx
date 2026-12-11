import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CreditCard,
  Info,
  Link2,
  MinusCircle,
  Pencil,
  Plus,
  Printer,
  Trash2,
  Unlink,
  Users,
  X,
} from 'lucide-react';
import { PAYMENT_METHODS } from '../lib/constants';
import {
  addPayment,
  deletePayment,
  linkSharedAccount,
  unlinkSharedAccount,
  updatePayment,
} from '../lib/api';
import {
  computePaymentCardLedger,
  formatPaymentDateLabel,
  monthEndIso,
  monthStartIso,
  printPaymentCardDocument,
} from '../lib/paymentCard';
import { formatDateTR, formatTL, toIsoDateLocal } from '../lib/utils';
import { useRole } from '../lib/role';

// Ödeme kartı hekimden bağımsızdır: satırlara hekim yazılmaz.
// Ortak hesapta (eşler / aile) üyelerin satırları tek kartta toplanır.
export default function PatientPaymentsPanel({
  hastaAdi,
  protokolNo = '',
  account = null,
  patientNames = [],
  ortoHastalar = [],
  onOpenPatient,
  totalUcret: _totalUcret = 0,
  cardTotal: _cardTotal = 0,
  recordsTotalUcret = 0,
  treatmentPlanTotal = 0,
  totalOdenen: _totalOdenen = 0,
  bakiye: _bakiye = 0,
  payments = [],
  onChanged,
  showLoading,
  hideLoading,
  showToast,
}) {
  // Doktor hesabı ödeme kartını yalnızca görüntüler.
  const { isDoctor: readOnly } = useRole();
  const [showForm, setShowForm] = useState(false);
  const [editingRow, setEditingRow] = useState(null);
  const [showQuickTotal, setShowQuickTotal] = useState(false);
  const [quickTotalInput, setQuickTotalInput] = useState('');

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
  const cardTitle = isShared ? accountMembers.join(' – ') : hastaAdi;
  const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || n;
  // 'normal' = toplam ve/veya ödeme; 'reduction' = vazgeçilen tedavi / indirim (toplamı düşürür)
  const [entryType, setEntryType] = useState('normal');
  // Tarihi tam bilinmeyen ödeme: başlangıç–bitiş aralığı (ay veya gün olarak)
  const [approxDate, setApproxDate] = useState(false);
  const [approxUnit, setApproxUnit] = useState('month');
  const [tarihBitis, setTarihBitis] = useState('');

  // Satır orto tedavisine mi genel tedaviye mi ait? null = henüz seçilmedi ('' genel, 'orto', 'orto_devir')
  const [ortoSecim, setOrtoSecim] = useState('');

  const toplamInputRef = useRef(null);

  const resetDateFields = () => {
    setTarih(toIsoDateLocal(new Date()));
    setApproxDate(false);
    setApproxUnit('month');
    setTarihBitis('');
  };

  useEffect(() => {
    setShowForm(false);
    setEditingRow(null);
    setShowQuickTotal(false);
    setQuickTotalInput('');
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

  const isReductionEntry = entryType === 'reduction';
  const ortoKartiVar = (ad) =>
    ortoHastalar.some((i) => i.hasta.trim().toLocaleLowerCase('tr-TR') === String(ad || '').trim().toLocaleLowerCase('tr-TR'));
  const ortoSorulur = ortoKartiVar(isShared ? rowHasta : hastaAdi) || Boolean(editingRow?.ortoTur);
  const ortoTur = ortoSorulur ? ortoSecim : '';
  const doldurulacakKalan =
    ledger.ortoToplam === 0 ? ledger.bakiye : ortoTur === null ? 0 : ortoTur ? ledger.ortoKalan : ledger.genelKalan;
  // Formdaki tarih alanlarından kaydedilecek başlangıç / bitiş tarihi
  const effectiveTarih = approxDate && approxUnit === 'month' ? monthStartIso(tarih.slice(0, 7)) : tarih;
  const effectiveTarihBitis = !approxDate
    ? ''
    : approxUnit === 'month'
    ? monthEndIso((tarihBitis || tarih).slice(0, 7))
    : tarihBitis;

  const previewKalan = useMemo(() => {
    if (!showForm && !editingRow) return ledger.bakiye;
    const amount = Math.max(0, Number(toplamTutar) || 0);
    const draftToplam = isReductionEntry ? -amount : amount;
    const draftOdenen = isReductionEntry ? 0 : Math.max(0, Number(tutar) || 0);
    const simulatedPayments = editingRow
      ? (payments || []).map((p) =>
          p.id === editingRow.id
            ? { ...p, tarih, toplamTutar: draftToplam, tutar: draftOdenen, ortoTur: ortoTur || '' }
            : p
        )
      : [
          ...(payments || []),
          {
            id: '__preview__',
            createdAt: '9999-12-31T23:59:59Z',
            tarih,
            toplamTutar: draftToplam,
            tutar: draftOdenen,
            ortoTur: ortoTur || '',
          },
        ];
    return computePaymentCardLedger({ payments: simulatedPayments, recordsTotalUcret }).bakiye;
  }, [
    showForm,
    editingRow,
    payments,
    recordsTotalUcret,
    tarih,
    toplamTutar,
    tutar,
    isReductionEntry,
    ortoTur,
    ledger.bakiye,
  ]);

  const openAddForm = ({ focusToplam = false, prefillOdenen = '', type = 'normal' } = {}) => {
    setEditingRow(null);
    setShowQuickTotal(false);
    resetDateFields();
    setToplamTutar('');
    setTutar(prefillOdenen);
    setOdemeYontemi('Nakit');
    setRowHasta(hastaAdi);
    setAciklama('');
    setEntryType(type);
    // Yalnızca orto borcu kaldıysa orto seçili gelir; ikisi de mümkünse kullanıcı seçmeden kaydedilmez
    setOrtoSecim(ledger.genelKalan <= 0 && ledger.ortoKalan > 0 ? 'orto' : null);
    setShowForm(true);
    if (focusToplam || type === 'reduction') {
      setTimeout(() => toplamInputRef.current?.focus(), 0);
    }
  };

  const openEditForm = (row) => {
    setShowForm(false);
    setShowQuickTotal(false);
    setEditingRow(row);
    const bas = row.tarih || toIsoDateLocal(new Date());
    const bit = row.isApproxDate ? row.tarihBitis : '';
    setTarih(bas);
    setApproxDate(Boolean(bit));
    setTarihBitis(bit || '');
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

  const handleSaveQuickTotal = async (e) => {
    e.preventDefault();
    const val = Number(quickTotalInput);
    if (!Number.isFinite(val) || val <= 0) {
      showToast('Lütfen geçerli bir toplam tutar giriniz.', 'error');
      return;
    }

    showLoading('Toplam tutar kaydediliyor...');
    try {
      const firstRow = ledger.rows.find((r) => !r.ortoTur);
      if (!ledger.hasCardTotal && firstRow) {
        await updatePayment(firstRow.id, {
          tarih: firstRow.tarih,
          tarihBitis: firstRow.tarihBitis || '',
          toplamTutar: val,
          tutar: firstRow.tutar,
          odemeYontemi: firstRow.odemeYontemi || 'Nakit',
          aciklama: firstRow.aciklama || '',
        });
      } else {
        await addPayment({
          hasta: hastaAdi,
          tarih: toIsoDateLocal(new Date()),
          toplamTutar: val,
          tutar: 0,
          odemeYontemi: 'Nakit',
          aciklama: 'Toplam tedavi tutarı',
        });
      }
      showToast(`Toplam tutar (${formatTL(val)}) karta kaydedildi.`, 'success');
      setShowQuickTotal(false);
      setQuickTotalInput('');
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Toplam tutar kaydedilemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const planTotal = Math.round((Number(treatmentPlanTotal) || 0) * 100) / 100;
  const planDiff =
    ledger.hasCardTotal && ledger.cardTotal > 0 && planTotal > 0 && Math.abs(planTotal - ledger.cardTotal) >= 1
      ? Math.round((planTotal - ledger.cardTotal) * 100) / 100
      : 0;

  // Plandan işlem çıkarıldıysa / iptal edildiyse farkı karttan düş.
  const handleReducePlanDiff = async () => {
    if (planDiff >= 0) return;
    const amount = Math.abs(planDiff);
    if (
      !window.confirm(
        `Kart toplamı tedavi planından ${formatTL(amount)} fazla. Bu tutar vazgeçilen tedavi olarak karttan düşülsün mü?`
      )
    )
      return;
    showLoading('Kart toplamı düşürülüyor...');
    try {
      await addPayment({
        hasta: hastaAdi,
        tarih: toIsoDateLocal(new Date()),
        toplamTutar: -amount,
        tutar: 0,
        odemeYontemi: 'Nakit',
        aciklama: 'Vazgeçilen tedavi (plandan çıkarıldı)',
      });
      showToast(`Kart toplamından ${formatTL(amount)} düşüldü.`, 'success');
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Kart toplamı güncellenemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleAddPlanDiff = async () => {
    if (planDiff <= 0) return;
    if (!window.confirm(`Tedavi planındaki ${formatTL(planDiff)} fark kart toplamına eklensin mi?`)) return;
    showLoading('Kart toplamı güncelleniyor...');
    try {
      await addPayment({
        hasta: hastaAdi,
        tarih: toIsoDateLocal(new Date()),
        toplamTutar: planDiff,
        tutar: 0,
        odemeYontemi: 'Nakit',
        aciklama: 'Tedavi planına eklenen işlemler',
      });
      showToast(`Kart toplamına ${formatTL(planDiff)} eklendi.`, 'success');
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Kart toplamı güncellenemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleSubmitRow = async (e) => {
    e.preventDefault();
    const amountVal = toplamTutar === '' ? 0 : Number(toplamTutar);
    const payVal = isReductionEntry ? 0 : tutar === '' ? 0 : Number(tutar);
    if (isReductionEntry) {
      if (!Number.isFinite(amountVal) || amountVal <= 0) {
        showToast('Lütfen karttan düşülecek tutarı giriniz.', 'error');
        return;
      }
    } else if (
      !Number.isFinite(amountVal) ||
      amountVal < 0 ||
      !Number.isFinite(payVal) ||
      payVal < 0 ||
      (amountVal <= 0 && payVal <= 0)
    ) {
      showToast('Lütfen en az bir geçerli tutar (Toplam veya Ödenen) giriniz.', 'error');
      return;
    }
    if (ortoTur === null) {
      showToast('Bu satır orto tedavisi için mi, genel tedavi için mi? Lütfen seçiniz.', 'error');
      return;
    }
    const topVal = isReductionEntry ? -amountVal : amountVal;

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
      hasta: isShared ? rowHasta || hastaAdi : hastaAdi,
      tarih: effectiveTarih,
      tarihBitis: effectiveTarihBitis,
      toplamTutar: topVal,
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
    const tarihTxt = formatPaymentDateLabel(row);
    if (row.toplamTutar < 0) {
      confirmMsg = `${tarihTxt} tarihli ${formatTL(Math.abs(row.toplamTutar))} toplam düşüş satırını silmek istiyor musunuz? (Kart toplamı tekrar artar.)`;
    } else if (row.toplamTutar > 0 && row.tutar > 0) {
      confirmMsg = `${tarihTxt} tarihli (Toplam: ${formatTL(row.toplamTutar)}, Ödenen: ${formatTL(row.tutar)}) kart satırını silmek istiyor musunuz?`;
    } else if (row.toplamTutar > 0) {
      confirmMsg = `${tarihTxt} tarihli ${formatTL(row.toplamTutar)} toplam tutar satırını silmek istiyor musunuz?`;
    } else {
      confirmMsg = `${tarihTxt} tarihli ${formatTL(row.tutar)} ödemesini silmek istiyor musunuz?`;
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

  const linkCandidates = useMemo(() => {
    const exclude = new Set(accountMembers.map((n) => n.toLocaleLowerCase('tr-TR')));
    return patientNames.filter((n) => !exclude.has(n.toLocaleLowerCase('tr-TR')));
  }, [patientNames, accountMembers]);

  const handlePrint = () => {
    const ok = printPaymentCardDocument({ hastaAdi: cardTitle, protokolNo, ledger });
    if (!ok) {
      showToast?.('Yazdırma penceresi tarayıcı tarafından engellendi. Lütfen açılır pencerelere izin verin.', 'error');
    }
  };

  const isEditing = Boolean(editingRow);
  const isFormOpen = showForm || isEditing;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
      {/* Üst Başlık */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-emerald-600" />
          <h3 className="text-base sm:text-lg font-bold text-slate-900">Ödeme Kartı</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-sm font-semibold transition"
          >
            <Printer className="w-4 h-4" />
            Kartı Yazdır
          </button>
          {!readOnly && ledger.effectiveTotal > 0 && !(isFormOpen && isReductionEntry) && (
            <button
              type="button"
              onClick={() => openAddForm({ type: 'reduction' })}
              title="Hasta bir tedaviden vazgeçti veya indirim yapıldı: kart toplamını düşür"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-semibold transition"
            >
              <MinusCircle className="w-4 h-4" />
              Tedaviden Vazgeçildi
            </button>
          )}
          <button
            type="button" hidden={readOnly}
            onClick={() => {
              if (isFormOpen) {
                closeForm();
              } else {
                openAddForm();
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
          >
            {isFormOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {isFormOpen ? 'Formu Kapat' : 'Satır / Ödeme Ekle'}
          </button>
        </div>
      </div>

      {/* Ortak Hesap (eşler / aile) */}
      {isShared ? (
        <div className="rounded-xl border border-violet-200 bg-violet-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-violet-900">
            <Users className="w-4 h-4 text-violet-600 shrink-0" />
            <span className="font-semibold">Ortak hesap:</span>
            {accountMembers.map((n, i) => (
              <span key={n} className="inline-flex items-center gap-1">
                {i > 0 && <span className="text-violet-400">+</span>}
                {n === hastaAdi || !onOpenPatient ? (
                  <b>{n}</b>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenPatient(n)}
                    className="font-bold underline decoration-violet-300 hover:text-violet-700"
                  >
                    {n}
                  </button>
                )}
              </span>
            ))}
            <span className="text-xs text-violet-700">· Toplam, ödenen ve kalan hepsinin ortak toplamıdır.</span>
          </div>
          <div className="flex items-center gap-2" hidden={readOnly}>
            <button
              type="button"
              onClick={() => setShowLink((v) => !v)}
              className="text-xs font-bold text-violet-700 hover:text-violet-900 bg-white border border-violet-200 px-2 py-1 rounded-md transition"
            >
              + Kişi Ekle
            </button>
            <button
              type="button"
              onClick={handleUnlink}
              className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-rose-700 bg-white border border-slate-200 px-2 py-1 rounded-md transition"
            >
              <Unlink className="w-3.5 h-3.5" />
              Hesaptan Çıkar
            </button>
          </div>
        </div>
      ) : (
        !readOnly &&
        !showLink && (
          <div className="-mt-1 flex justify-end">
            <button
              type="button"
              onClick={() => setShowLink(true)}
              title="Eşler / aile üyeleri tek ödeme kartını paylaşsın"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 hover:text-violet-900 hover:underline"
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
          className="rounded-xl border border-violet-200 bg-violet-50/50 p-3 flex flex-col sm:flex-row sm:items-center gap-2"
        >
          <span className="text-sm font-semibold text-violet-900 shrink-0">
            {isShared ? 'Ortak hesaba ekle:' : `${hastaAdi} ile ortak kart:`}
          </span>
          <input
            list="ortak-hesap-hastalar"
            autoFocus
            value={linkName}
            onChange={(e) => setLinkName(e.target.value)}
            placeholder="Hasta adı yazın ve listeden seçin"
            className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-violet-500"
          />
          <datalist id="ortak-hesap-hastalar">
            {linkCandidates.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          <div className="flex gap-2 shrink-0">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition"
            >
              Bağla
            </button>
            <button
              type="button"
              onClick={() => {
                setShowLink(false);
                setLinkName('');
              }}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-sm font-semibold transition"
            >
              Vazgeç
            </button>
          </div>
        </form>
      )}

      {/* 3 Özet Kutusu */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-col justify-between gap-2">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-500">Toplam Tutar</span>
              {!ledger.hasCardTotal ? (
                <button
                  type="button" hidden={readOnly}
                  onClick={() => {
                    setShowForm(false);
                    setEditingRow(null);
                    setQuickTotalInput(
                      treatmentPlanTotal > 0
                        ? String(treatmentPlanTotal)
                        : recordsTotalUcret > 0
                        ? String(recordsTotalUcret)
                        : ''
                    );
                    setShowQuickTotal((v) => !v);
                  }}
                  className="text-xs font-bold text-teal-700 hover:text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 px-2 py-0.5 rounded-md transition"
                >
                  {ledger.ortoToplam !== 0 ? 'Genel Toplam Gir' : 'Toplam Gir'}
                </button>
              ) : (
                <button
                  type="button" hidden={readOnly}
                  onClick={() => openAddForm({ focusToplam: true })}
                  className="text-xs font-bold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 px-2 py-0.5 rounded-md transition"
                >
                  + Ek Toplam
                </button>
              )}
            </div>
            <div className="text-lg sm:text-xl font-extrabold text-slate-900 mt-0.5 tabular-nums">
              {formatTL(ledger.effectiveTotal)}
            </div>
          </div>
          <div className="text-xs text-slate-500 leading-tight">
            {ledger.ortoToplam !== 0 && (
              <span className="block font-semibold tabular-nums">
                Orto: {formatTL(ledger.ortoToplam)} · Genel: {formatTL(ledger.effectiveTotal - ledger.ortoToplam)}
              </span>
            )}
            {ledger.hasCardTotal ? (
              <>
                Ödeme kartı toplamı
                {ledger.totalReduction < 0 && (
                  <span className="block text-rose-600 font-semibold">
                    Vazgeçilen / düşülen: −{formatTL(Math.abs(ledger.totalReduction))}
                  </span>
                )}
                {recordsTotalUcret > 0 && recordsTotalUcret !== ledger.cardTotal && (
                  <span className="block text-slate-400">
                    İşlem kayıtları: {formatTL(recordsTotalUcret)}
                  </span>
                )}
              </>
            ) : ledger.usesRecordsFallback ? (
              'İşlem kayıtlarından (otomatik)'
            ) : ledger.ortoToplam !== 0 ? null : (
              'Henüz belirlenmedi'
            )}
          </div>
        </div>

        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex flex-col justify-between gap-2">
          <div>
            <div className="text-sm font-semibold text-emerald-700">Toplam Ödenen</div>
            <div className="text-lg sm:text-xl font-extrabold text-emerald-800 mt-0.5 tabular-nums">
              {formatTL(ledger.totalOdenen)}
            </div>
          </div>
          <div className="text-xs text-emerald-700">
            {ledger.paidRowCount} ödeme
          </div>
        </div>

        <div
          className={`rounded-xl border p-3 flex flex-col justify-between gap-2 ${
            ledger.bakiye > 0
              ? 'bg-rose-50 border-rose-200'
              : ledger.bakiye < 0
              ? 'bg-sky-50 border-sky-200'
              : 'bg-teal-50 border-teal-200'
          }`}
        >
          <div>
            <div
              className={`text-sm font-semibold ${
                ledger.bakiye > 0
                  ? 'text-rose-700'
                  : ledger.bakiye < 0
                  ? 'text-sky-700'
                  : 'text-teal-700'
              }`}
            >
              {ledger.bakiye > 0
                ? 'Kalan'
                : ledger.bakiye < 0
                ? 'Fazla Ödeme / Avans'
                : ledger.effectiveTotal > 0
                ? 'Kalan (Ödendi)'
                : 'Kalan'}
            </div>
            <div
              className={`text-lg sm:text-xl font-extrabold mt-0.5 tabular-nums ${
                ledger.bakiye > 0
                  ? 'text-rose-800'
                  : ledger.bakiye < 0
                  ? 'text-sky-800'
                  : 'text-teal-800'
              }`}
            >
              {formatTL(Math.abs(ledger.bakiye))}
            </div>
          </div>
          <div
            className={`text-xs ${
              ledger.bakiye > 0
                ? 'text-rose-700'
                : ledger.bakiye < 0
                ? 'text-sky-700'
                : 'text-teal-700'
            }`}
          >
            {ledger.bakiye > 0
              ? 'Tahsil edilecek bakiye'
              : ledger.bakiye < 0
              ? ledger.totalReduction < 0
                ? 'Vazgeçilen tedavi sonrası fazla ödeme — iade / mahsup gerekiyor'
                : 'Kart toplamı üzeri ödeme'
              : ledger.effectiveTotal > 0
              ? 'Borç kapandı'
              : '—'}
            {ledger.ortoToplam !== 0 && (
              <span className="block font-semibold tabular-nums">
                Orto: {formatTL(ledger.ortoKalan)} · Genel: {formatTL(ledger.genelKalan)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Uyarı / Bilgi Şeridi */}
      {ledger.missingTotalWarning && !showQuickTotal && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Kartta toplam tutar girilmemiş. Kalan tutarın doğru hesaplanması için toplam tutarı girin.
            </span>
          </div>
          <button
            type="button" hidden={readOnly}
            onClick={() => {
              setQuickTotalInput(treatmentPlanTotal > 0 ? String(treatmentPlanTotal) : '');
              setShowQuickTotal(true);
            }}
            className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition shrink-0"
          >
            Toplam Tutar Gir
          </button>
        </div>
      )}

      {ledger.usesRecordsFallback && !showQuickTotal && (
        <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm text-sky-900">
            <Info className="w-4 h-4 text-sky-600 shrink-0" />
            <span>
              Kartta sabit toplam yok; yapılan işlemlerin toplamı ({formatTL(recordsTotalUcret)}) baz alınıyor.
              {planTotal > 0 && ` Hastayla anlaşılan tutar tedavi planındaysa (${formatTL(planTotal)}) onu sabitleyin.`}
            </span>
          </div>
          <button
            type="button" hidden={readOnly}
            onClick={() => {
              setQuickTotalInput(String(planTotal > 0 ? planTotal : recordsTotalUcret));
              setShowQuickTotal(true);
            }}
            className="px-3 py-1 rounded-lg bg-white hover:bg-sky-100 text-sky-800 border border-sky-300 text-xs font-semibold transition shrink-0"
          >
            {planTotal > 0 ? 'Plan Toplamını Karta Yaz' : 'Kart Toplamı Olarak Sabitle'}
          </button>
        </div>
      )}

      {!ledger.hasCardTotal &&
        !ledger.usesRecordsFallback &&
        !ledger.missingTotalWarning &&
        planTotal > 0 &&
        !showQuickTotal && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm text-indigo-900">
              <Info className="w-4 h-4 text-indigo-600 shrink-0" />
              <span>
                Tedavi planı hazır ({formatTL(planTotal)}). Hastayla anlaşılan toplamı karta yazın; kalan borç buna göre hesaplanır.
              </span>
            </div>
            <button
              type="button" hidden={readOnly}
              onClick={() => {
                setQuickTotalInput(String(planTotal));
                setShowQuickTotal(true);
              }}
              className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition shrink-0"
            >
              Plan Toplamını Karta Yaz
            </button>
          </div>
        )}

      {planDiff > 0 && !showQuickTotal && !isFormOpen && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Tedavi planı toplamı ({formatTL(planTotal)}) kart toplamından ({formatTL(ledger.cardTotal)}){' '}
              <b>{formatTL(planDiff)}</b> fazla. Plana yeni işlem eklendiyse farkı karta ekleyin.
            </span>
          </div>
          <button
            type="button" hidden={readOnly}
            onClick={handleAddPlanDiff}
            className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition shrink-0"
          >
            Farkı Karta Ekle (+{formatTL(planDiff)})
          </button>
        </div>
      )}

      {planDiff < 0 && !showQuickTotal && !isFormOpen && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm text-slate-700">
            <Info className="w-4 h-4 text-slate-500 shrink-0" />
            <span>
              Kart toplamı ({formatTL(ledger.cardTotal)}) tedavi planı toplamından ({formatTL(planTotal)}){' '}
              <b>{formatTL(-planDiff)}</b> fazla. Hasta bir tedaviden vazgeçtiyse veya fiyat düştüyse farkı karttan düşün.
            </span>
          </div>
          <button
            type="button" hidden={readOnly}
            onClick={handleReducePlanDiff}
            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition shrink-0"
          >
            Farkı Karttan Düş (−{formatTL(-planDiff)})
          </button>
        </div>
      )}

      {/* Hızlı Toplam Tutar Belirleme Kutusu */}
      {showQuickTotal && (
        <form
          onSubmit={handleSaveQuickTotal}
          className="rounded-xl border border-teal-200 bg-teal-50/50 p-3.5 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-teal-900">
              Ödeme Kartı Toplam Tutarı Belirle
            </span>
            <button
              type="button"
              onClick={() => setShowQuickTotal(false)}
              className="text-xs text-slate-500 hover:text-slate-700"
            >
              Kapat
            </button>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="number"
              min={1}
              step="any"
              required
              autoFocus
              value={quickTotalInput}
              onChange={(e) => setQuickTotalInput(e.target.value)}
              placeholder="Örn: 49000"
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-teal-500"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold transition shrink-0"
            >
              Toplamı Kaydet
            </button>
          </div>
          {(treatmentPlanTotal > 0 || recordsTotalUcret > 0) && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium">Hızlı doldur:</span>
              {treatmentPlanTotal > 0 && (
                <button
                  type="button"
                  onClick={() => setQuickTotalInput(String(treatmentPlanTotal))}
                  className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-700 font-semibold hover:bg-indigo-50 transition"
                >
                  Tedavi Planından Al ({formatTL(treatmentPlanTotal)})
                </button>
              )}
              {recordsTotalUcret > 0 && (
                <button
                  type="button"
                  onClick={() => setQuickTotalInput(String(recordsTotalUcret))}
                  className="px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-sky-700 font-semibold hover:bg-sky-50 transition"
                >
                  Yapılan İşlemlerden Al ({formatTL(recordsTotalUcret)})
                </button>
              )}
            </div>
          )}
        </form>
      )}

      {/* Satır Ekleme / Düzenleme Formu */}
      {isFormOpen && (
        <form
          onSubmit={handleSubmitRow}
          className={`rounded-xl border p-3.5 space-y-3 ${
            isEditing
              ? 'border-amber-200 bg-amber-50/40'
              : isReductionEntry
              ? 'border-rose-200 bg-rose-50/40'
              : 'border-emerald-200 bg-emerald-50/40'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-slate-800">
                {isEditing ? 'Ödeme Kartı Satırını Düzenle' : 'Ödeme Kartına Yeni Satır Ekle'}
              </span>
              <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setEntryType('normal')}
                  className={`px-2.5 py-1 transition ${
                    !isReductionEntry ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Toplam / Ödeme
                </button>
                <button
                  type="button"
                  onClick={() => setEntryType('reduction')}
                  disabled={isEditing && editingRow?.tutar > 0}
                  title={
                    isEditing && editingRow?.tutar > 0
                      ? 'Ödeme içeren satır düşüş satırına çevrilemez; yeni bir düşüş satırı ekleyin.'
                      : undefined
                  }
                  className={`px-2.5 py-1 border-l border-slate-300 transition disabled:opacity-40 disabled:cursor-not-allowed ${
                    isReductionEntry ? 'bg-rose-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Toplamı Düşür (Vazgeçilen Tedavi)
                </button>
              </div>
            </div>
            <span
              className={`text-xs font-bold px-2.5 py-0.5 rounded-lg border tabular-nums ${
                previewKalan > 0
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : previewKalan < 0
                  ? 'bg-sky-50 border-sky-200 text-sky-700'
                  : 'bg-teal-50 border-teal-200 text-teal-700'
              }`}
            >
              Yeni Kalan:{' '}
              {previewKalan < 0
                ? `${formatTL(Math.abs(previewKalan))} (Avans)`
                : formatTL(previewKalan)}
            </span>
          </div>

          {isReductionEntry && (
            <div className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              Hasta bir tedaviden vazgeçtiyse veya indirim yapıldıysa düşülecek tutarı girin. Kartta Toplam sütununda
              eksi olarak görünür; eski satırlar değişmez. Kalan eksiye düşerse fazla ödeme (iade / mahsup) olarak gösterilir.
            </div>
          )}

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
                      ? 'border-violet-600 bg-violet-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-violet-400'
                  }`}
                >
                  {lbl}
                  {!isEditing && kalan > 0 && ledger.ortoToplam !== 0 ? ` (kalan ${formatTL(kalan)})` : ''}
                </button>
              ))}
              {ortoTur === null && <span className="text-sm text-amber-800">Seçim yapın</span>}
            </div>
          )}

          {/* Tarih: kesin gün veya yaklaşık aralık */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={approxDate}
                  onChange={(e) => {
                    const on = e.target.checked;
                    setApproxDate(on);
                    if (on && !tarihBitis) setTarihBitis(tarih);
                  }}
                  className="w-4 h-4 accent-teal-600"
                />
                Tarih tam bilinmiyor (aralık gir)
              </label>
              {approxDate && (
                <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden text-xs font-semibold">
                  {[
                    ['month', 'Ay aralığı'],
                    ['day', 'Gün aralığı'],
                  ].map(([val, lbl], i) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setApproxUnit(val)}
                      className={`px-2.5 py-1 transition ${i ? 'border-l border-slate-300' : ''} ${
                        approxUnit === val ? 'bg-teal-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-3">
              {!approxDate ? (
                <div className="w-full sm:w-48">
                  <label className="block text-sm font-semibold text-slate-600 mb-1">Tarih *</label>
                  <input
                    type="date"
                    required
                    value={tarih}
                    onChange={(e) => setTarih(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
                  />
                </div>
              ) : (
                <>
                  <div className="w-[calc(50%-0.375rem)] sm:w-48">
                    <label className="block text-sm font-semibold text-slate-600 mb-1">
                      {approxUnit === 'month' ? 'Başlangıç ayı *' : 'En erken *'}
                    </label>
                    <input
                      type={approxUnit === 'month' ? 'month' : 'date'}
                      required
                      value={approxUnit === 'month' ? tarih.slice(0, 7) : tarih}
                      onChange={(e) =>
                        setTarih(approxUnit === 'month' ? monthStartIso(e.target.value) : e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
                    />
                  </div>
                  <div className="w-[calc(50%-0.375rem)] sm:w-48">
                    <label className="block text-sm font-semibold text-slate-600 mb-1">
                      {approxUnit === 'month' ? 'Bitiş ayı *' : 'En geç *'}
                    </label>
                    <input
                      type={approxUnit === 'month' ? 'month' : 'date'}
                      required
                      value={approxUnit === 'month' ? (tarihBitis || tarih).slice(0, 7) : tarihBitis}
                      onChange={(e) =>
                        setTarihBitis(approxUnit === 'month' ? monthEndIso(e.target.value) : e.target.value)
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
                    />
                  </div>
                  {effectiveTarih && effectiveTarihBitis && effectiveTarihBitis >= effectiveTarih && (
                    <div className="text-xs text-slate-500 pb-2.5">
                      Kartta:{' '}
                      <b className="text-slate-700">
                        {formatPaymentDateLabel({ tarih: effectiveTarih, tarihBitis: effectiveTarihBitis })}
                      </b>{' '}
                      · raporlarda başlangıç ayına sayılır
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label
                className={`block text-sm font-semibold mb-1 ${isReductionEntry ? 'text-rose-700' : 'text-slate-600'}`}
              >
                {isReductionEntry ? (
                  'Düşülecek Tutar (₺) *'
                ) : (
                  <>
                    Toplam Tutar (₺){' '}
                    <span className="font-normal text-slate-400">
                      {!ledger.hasCardTotal && !isEditing && !ortoTur ? '(önerilen)' : '(opsiyonel)'}
                    </span>
                  </>
                )}
              </label>
              <input
                ref={toplamInputRef}
                type="number"
                min={0}
                step="any"
                required={isReductionEntry}
                value={toplamTutar}
                onChange={(e) => setToplamTutar(e.target.value)}
                placeholder={isReductionEntry ? 'Örn: 8000' : 'Örn: 49000'}
                className={`w-full rounded-xl border bg-white px-3 py-2 text-sm font-bold outline-none focus:border-teal-500 ${
                  isReductionEntry
                    ? 'border-rose-300 text-rose-700'
                    : !ledger.hasCardTotal && !isEditing && !ortoTur
                    ? 'border-teal-400 ring-1 ring-teal-200'
                    : 'border-slate-300'
                }`}
              />
            </div>

            <div hidden={isReductionEntry}>
              <div className="flex items-center justify-between gap-1 mb-1">
                <label className="block text-sm font-semibold text-slate-600">Ödenen (₺)</label>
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
              <input
                type="number"
                min={0}
                step="any"
                value={tutar}
                onChange={(e) => setTutar(e.target.value)}
                placeholder="Örn: 20000"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold outline-none focus:border-teal-500"
              />
            </div>

            <div hidden={isReductionEntry}>
              <label className="block text-sm font-semibold text-slate-600 mb-1">Yöntem</label>
              <select
                value={odemeYontemi}
                onChange={(e) => setOdemeYontemi(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            {isShared && (
              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-1">Kimin Adına</label>
                <select
                  value={rowHasta}
                  onChange={(e) => setRowHasta(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
                >
                  {accountMembers.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {!ledger.hasCardTotal && !isReductionEntry && !isEditing && !ortoTur && (treatmentPlanTotal > 0 || recordsTotalUcret > 0) && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 font-medium">Toplamı hızlı doldur:</span>
              {treatmentPlanTotal > 0 && (
                <button
                  type="button"
                  onClick={() => setToplamTutar(String(treatmentPlanTotal))}
                  className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-indigo-700 font-semibold hover:bg-indigo-50 transition"
                >
                  Tedavi Planı: {formatTL(treatmentPlanTotal)}
                </button>
              )}
              {recordsTotalUcret > 0 && (
                <button
                  type="button"
                  onClick={() => setToplamTutar(String(recordsTotalUcret))}
                  className="px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-sky-700 font-semibold hover:bg-sky-50 transition"
                >
                  Yapılan İşlemler: {formatTL(recordsTotalUcret)}
                </button>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={aciklama}
              onChange={(e) => setAciklama(e.target.value)}
              placeholder={
                isReductionEntry
                  ? 'Neden? (örn: Köprüden vazgeçti, 36 implant iptal, indirim...)'
                  : 'Açıklama (örn: İmplant 1. taksit, ek tedavi, ön ödeme...)'
              }
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
            {isEditing && (
              <button
                type="button"
                onClick={closeForm}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-sm font-semibold transition shrink-0"
              >
                Vazgeç
              </button>
            )}
            <button
              type="submit"
              className={`px-5 py-2 rounded-xl text-white text-sm font-semibold transition shrink-0 ${
                isEditing
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : isReductionEntry
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {isEditing ? 'Satırı Güncelle' : isReductionEntry ? 'Karttan Düş' : 'Karta Kaydet'}
            </button>
          </div>
        </form>
      )}

      {/* Fiziksel Ödeme Kartı Görünümlü Tablo */}
      <div className="rounded-xl border-2 border-slate-300 bg-white overflow-hidden">
        {/* Kart Başlığı */}
        <div className="bg-slate-50 border-b-2 border-slate-300 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <div className="text-sm sm:text-base text-slate-700 flex items-baseline gap-1.5 min-w-0">
            <span className="font-semibold text-slate-500 shrink-0">Adı Soyadı:</span>
            <span className="font-bold text-slate-900 truncate">{cardTitle}</span>
          </div>
          <div className="text-sm sm:text-base text-slate-700 flex items-baseline gap-1.5">
            <span className="font-semibold text-slate-500">Protokol No:</span>
            <span className="font-bold text-slate-900 tabular-nums">{protokolNo || '—'}</span>
          </div>
        </div>

        {/* 4 Sütunlu Kart Tablosu */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[560px]">
            <thead>
              <tr className="bg-slate-100/80 border-b border-slate-300 text-xs sm:text-sm font-bold text-slate-700">
                <th className="px-3.5 py-2 border-r border-slate-200">Tarih</th>
                <th className="px-3.5 py-2 border-r border-slate-200 text-right">Toplam</th>
                <th className="px-3.5 py-2 border-r border-slate-200 text-right">Ödenen</th>
                <th className="px-3.5 py-2 border-r border-slate-200 text-right">Kalan</th>
                <th className="px-2.5 py-2 text-center w-20">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm sm:text-[0.9375rem] tabular-nums">
              {ledger.usesRecordsFallback && (
                <tr className="bg-sky-50/40 text-slate-600 italic">
                  <td className="px-3.5 py-2 border-r border-slate-200">
                    İşlem Kayıtları Toplamı
                  </td>
                  <td className="px-3.5 py-2 border-r border-slate-200 text-right font-semibold text-slate-700">
                    {formatTL(ledger.recordsTotalUcret)}
                  </td>
                  <td className="px-3.5 py-2 border-r border-slate-200 text-right text-slate-400">
                    —
                  </td>
                  <td className="px-3.5 py-2 border-r border-slate-200 text-right font-semibold text-slate-700">
                    {formatTL(ledger.recordsTotalUcret)}
                  </td>
                  <td className="px-2.5 py-2" />
                </tr>
              )}

              {ledger.rows.length === 0 && !ledger.usesRecordsFallback ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-sm text-slate-500">
                    <p>Ödeme kartında henüz kayıt bulunmuyor.</p>
                    <button
                      type="button" hidden={readOnly}
                      onClick={() => openAddForm({ focusToplam: true })}
                      className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-semibold transition"
                    >
                      <Plus className="w-4 h-4" />
                      İlk Satırı / Toplam Tutarı Ekle
                    </button>
                  </td>
                </tr>
              ) : (
                ledger.rows.map((row) => (
                  <tr
                    key={row.id}
                    className={`hover:bg-slate-50/80 transition ${
                      editingRow?.id === row.id
                        ? 'bg-amber-50/60'
                        : row.isReduction
                        ? 'bg-rose-50/40'
                        : 'bg-white'
                    }`}
                  >
                    <td className="px-3.5 py-2 border-r border-slate-200 align-top">
                      <div className="font-semibold text-slate-800 flex flex-wrap items-center gap-1.5">
                        <span>{formatPaymentDateLabel(row)}</span>
                        {row.isApproxDate && (
                          <span
                            title="Tarih tam bilinmiyor; bu aralıkta yapıldı. Raporlarda başlangıç ayına sayılır."
                            className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200"
                          >
                            Yaklaşık
                          </span>
                        )}
                      </div>
                      {(row.tutar > 0 || isShared || row.aciklama || row.ortoTur) && (
                        <div className="mt-0.5 flex flex-wrap items-center gap-1">
                          {isShared && row.hasta && (
                            <span
                              title={row.hasta}
                              className="text-xs font-semibold text-violet-700 bg-violet-50 border border-violet-200 px-1.5 py-0.5 rounded"
                            >
                              {firstName(row.hasta)}
                            </span>
                          )}
                          {row.ortoTur && (
                            <span className="text-xs font-semibold text-white bg-violet-600 px-1.5 py-0.5 rounded">Orto</span>
                          )}
                          {row.tutar > 0 && (
                            <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                              {row.odemeYontemi}
                            </span>
                          )}
                          {row.aciklama && (
                            <span className={`text-xs ${row.isReduction ? 'text-rose-700 font-medium' : 'text-slate-500'}`}>
                              {row.aciklama}
                            </span>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="px-3.5 py-2 border-r border-slate-200 text-right font-bold text-slate-900 align-top whitespace-nowrap">
                      {row.isReduction ? (
                        <span className="inline-flex items-center gap-1 text-rose-700">
                          <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                            Düşüş
                          </span>
                          −{formatTL(Math.abs(row.toplamTutar))}
                        </span>
                      ) : row.toplamTutar > 0 ? (
                        <span className="inline-flex items-center gap-1">
                          {row.isExtraTotal && (
                            <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                              Ek
                            </span>
                          )}
                          {formatTL(row.toplamTutar)}
                        </span>
                      ) : (
                        <span className="text-slate-300 font-normal">—</span>
                      )}
                    </td>

                    <td className="px-3.5 py-2 border-r border-slate-200 text-right font-extrabold text-emerald-700 align-top whitespace-nowrap">
                      {row.tutar > 0 ? (
                        formatTL(row.tutar)
                      ) : (
                        <span className="text-slate-300 font-normal">—</span>
                      )}
                    </td>

                    <td
                      className={`px-3.5 py-2 border-r border-slate-200 text-right font-extrabold align-top whitespace-nowrap ${
                        row.runningKalan > 0
                          ? 'text-rose-700'
                          : row.runningKalan < 0
                          ? 'text-sky-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      <span>{formatTL(Math.abs(row.runningKalan))}</span>
                      {row.runningKalan < 0 && (
                        <span className="ml-1 text-xs font-semibold bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded">
                          Avans
                        </span>
                      )}
                    </td>

                    <td className="px-2.5 py-2 text-center align-top">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button" hidden={readOnly}
                          onClick={() => openEditForm(row)}
                          title="Satırı Düzenle"
                          className="p-1.5 text-slate-400 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button" hidden={readOnly}
                          onClick={() => handleDelete(row)}
                          title="Satırı Sil"
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>

            {(ledger.rows.length > 0 || ledger.usesRecordsFallback) && (
              <tfoot>
                <tr className="bg-slate-50 border-t-2 border-slate-300 text-sm sm:text-[0.9375rem] font-extrabold tabular-nums">
                  <td className="px-3.5 py-2 border-r border-slate-200 text-slate-700">
                    Genel Toplam
                  </td>
                  <td className="px-3.5 py-2 border-r border-slate-200 text-right text-slate-900 whitespace-nowrap">
                    {formatTL(ledger.effectiveTotal)}
                  </td>
                  <td className="px-3.5 py-2 border-r border-slate-200 text-right text-emerald-700 whitespace-nowrap">
                    {formatTL(ledger.totalOdenen)}
                  </td>
                  <td
                    className={`px-3.5 py-2 border-r border-slate-200 text-right whitespace-nowrap ${
                      ledger.bakiye > 0
                        ? 'text-rose-700'
                        : ledger.bakiye < 0
                        ? 'text-sky-700'
                        : 'text-teal-700'
                    }`}
                  >
                    {formatTL(Math.abs(ledger.bakiye))}
                    {ledger.bakiye < 0 ? ' (Avans)' : ''}
                  </td>
                  <td className="px-2.5 py-2" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
