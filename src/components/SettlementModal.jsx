import { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { addPayment, getPatientDetail } from '../lib/api';
import {
  buildSettlementItems,
  buildSettlementRows,
  computePaymentCardLedger,
  computeSettlement,
  printSettlementDocument,
  settlementEksik,
  SETTLEMENT_LABELS,
} from '../lib/paymentCard';
import { formatTL, toIsoDateLocal } from '../lib/utils';
import TutarInput from './TutarInput';

/**
 * İade / hesap kesimi: şimdiye kadar yapılan tedaviler ile ödenen tutarı karşılaştırır.
 * Ortak hesapta ödemeler tüm üyelerin olduğundan diğer üyelerin yapılan tedavileri de listeye katılır.
 */
export default function SettlementModal({
  hastaAdi,
  cardTitle,
  protokolNo,
  otherMembers = [],
  patientRecords,
  payments,
  ledger,
  readOnly,
  onClose,
  onSaved,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [items, setItems] = useState(() => buildSettlementItems(patientRecords, hastaAdi));
  const [loadState, setLoadState] = useState(otherMembers.length ? 'loading' : 'ready');
  const isShared = otherMembers.length > 0;

  // Pencere açılırken bir kez okunur; açıkken kullanıcının düzenlediği tutarlar korunur.
  useEffect(() => {
    if (otherMembers.length === 0) return undefined;
    let cancelled = false;
    Promise.all(otherMembers.map((name) => getPatientDetail(name)))
      .then((details) => {
        if (cancelled) return;
        const extra = details.flatMap((d, i) => buildSettlementItems(d.records, otherMembers[i]));
        setItems((prev) => [...prev, ...extra]);
        setLoadState('ready');
      })
      .catch(() => {
        if (!cancelled) setLoadState('error');
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const ready = loadState === 'ready';
  const { yapilanToplam, odenen, net, durum } = computeSettlement(items, ledger.totalOdenen);
  // Tutarı yazılmamış kalem 0 sayılıp kartı yanlışlıkla düşürmesin
  const eksik = settlementEksik(items);
  const canTrimCard = ready && !readOnly && eksik === 0 && ledger.effectiveTotal > yapilanToplam;

  const updateItem = (id, patch) => setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const handlePrint = () => {
    const ok = printSettlementDocument({
      hastaAdi: cardTitle,
      protokolNo,
      tarih: toIsoDateLocal(new Date()),
      items,
      totalOdenen: ledger.totalOdenen,
      showHasta: isShared,
    });
    if (!ok) {
      showToast('Yazdırma penceresi tarayıcı tarafından engellendi. Lütfen açılır pencerelere izin verin.', 'error');
    }
  };

  const handleTrimCard = async () => {
    const tarih = toIsoDateLocal(new Date());
    const rows = buildSettlementRows({ items, ledger, hastaAdi }).map((row) => ({ ...row, tarih }));
    const after = computePaymentCardLedger({
      payments: [
        ...payments,
        ...rows.map((row, i) => ({ ...row, id: `__kesim_${i}`, createdAt: '9999-12-31T23:59:59Z' })),
      ],
    });
    if (rows.length === 0 || Math.abs(after.effectiveTotal - yapilanToplam) >= 0.01) {
      showToast('Kart toplamı yapılan tedavilere çekilemedi. Önce anlaşılan tutarı belirleyin.', 'error');
      return;
    }
    const sonuc =
      after.bakiye < 0
        ? `Kartta ${formatTL(Math.abs(after.bakiye))} iade / avans görünecek.`
        : `Kalan borç ${formatTL(after.bakiye)} olacak.`;
    if (
      !window.confirm(
        `Kart toplamı ${formatTL(ledger.effectiveTotal)} yerine ${formatTL(yapilanToplam)} yapılsın mı? ${sonuc}`
      )
    )
      return;
    showLoading('Hesap kesimi karta işleniyor...');
    try {
      for (const row of rows) await addPayment({ ...row, odemeYontemi: 'Nakit' });
      showToast(`Kart toplamı ${formatTL(yapilanToplam)} olarak güncellendi.`, 'success');
    } catch (err) {
      showToast(err.message || 'Hesap kesimi karta işlenemedi. Kart satırlarını kontrol edin.', 'error');
    } finally {
      onClose();
      try {
        await onSaved?.();
      } finally {
        hideLoading();
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="hesap-kesimi-baslik"
        className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[94vh] flex flex-col overflow-hidden"
      >
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-200">
          <div className="min-w-0">
            <h3 id="hesap-kesimi-baslik" className="text-lg font-bold text-slate-900">
              İade / Hesap Kesimi
            </h3>
            <p className="text-sm text-slate-600 truncate">{cardTitle}</p>
          </div>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            aria-label="Kapat"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 py-3">
          <p className="text-sm text-slate-600">
            Yapılan tedavilerin tutarını girin. İşaretini kaldırdığınız kalem hesaba katılmaz; tutarlar yalnızca bu hesap için
            geçerlidir, işlem kayıtları etkilenmez.
          </p>
          {loadState === 'loading' && (
            <p className="mt-3 text-sm text-slate-600">Ortak hesaptaki diğer kişilerin tedavileri yükleniyor...</p>
          )}
          {loadState === 'error' && (
            <p role="alert" className="mt-3 text-sm font-semibold text-rose-700">
              Ortak hesaptaki diğer kişilerin tedavileri okunamadı. Ödemeler ortak olduğu için hesap kesilemez; pencereyi
              kapatıp tekrar deneyin.
            </p>
          )}
          {ready && items.length === 0 && (
            <p className="py-8 text-center text-sm text-slate-500">Bu hastaya yapılmış tedavi kaydı yok.</p>
          )}
          <ul className="mt-2 divide-y divide-slate-100">
            {items.map((i) => (
              <li key={i.id} className={`flex items-center gap-3 py-2.5 ${i.dahil ? '' : 'opacity-60'}`}>
                <label className="flex flex-1 min-w-0 items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={i.dahil}
                    onChange={(e) => updateItem(i.id, { dahil: e.target.checked })}
                    className="mt-0.5 w-4 h-4 shrink-0 accent-emerald-600"
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-900">{i.islem}</span>
                    <span className="block text-xs text-slate-500">
                      {[
                        i.tarihMetni,
                        isShared && i.hasta,
                        i.disNo && `Diş ${i.disNo}`,
                        `${i.adet} adet`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                </label>
                <span className="flex shrink-0 items-center gap-1.5 text-sm text-slate-500">
                  <TutarInput
                    vurgulu={false}
                    value={i.tutar}
                    onChange={(v) => updateItem(i.id, { tutar: v })}
                    aria-label={`${i.islem} tutarı`}
                    placeholder="Tutar"
                    className={`w-28 rounded-lg border px-2 py-1.5 text-right text-sm font-semibold text-slate-900 tabular-nums outline-none focus:border-emerald-500 ${
                      settlementEksik([i]) ? 'border-amber-400 bg-amber-50/70 placeholder:text-amber-900' : 'border-slate-300 bg-white'
                    }`}
                  />
                  ₺
                </span>
              </li>
            ))}
          </ul>
        </div>

        {ready && (
          <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-4 sm:px-5 py-3 space-y-3">
            <dl className="space-y-1 text-sm text-slate-600 tabular-nums">
              <div className="flex justify-between gap-3">
                <dt>Yapılan tedaviler toplamı</dt>
                <dd className={`font-semibold ${eksik ? 'text-slate-500' : 'text-slate-900'}`}>{eksik ? '—' : formatTL(yapilanToplam)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt>Hastanın toplam ödemesi</dt>
                <dd className="font-semibold text-slate-900">{formatTL(odenen)}</dd>
              </div>
              {!eksik && (
                <div
                  className={`flex justify-between gap-3 pt-1 text-lg font-bold ${
                    durum === 'alacak' ? 'text-rose-700' : 'text-slate-900'
                  }`}
                >
                  <dt>{SETTLEMENT_LABELS[durum]}</dt>
                  <dd>{durum === 'denk' ? '' : formatTL(Math.abs(net))}</dd>
                </div>
              )}
            </dl>
            {eksik > 0 && (
              <p className="text-sm font-semibold text-amber-900 tabular-nums">
                {eksik} işlemin tutarı girilmedi — sonuç hesaplanmadı.
              </p>
            )}
            <div className="flex flex-col sm:flex-row sm:justify-end gap-2">
              {canTrimCard && (
                <button
                  type="button"
                  onClick={handleTrimCard}
                  title="Kart toplamı yapılan tedavilerin tutarına iner; fazla ödeme iade / avans olarak görünür"
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-sm font-semibold transition"
                >
                  Kalan Tedavileri İptal Et (Kartı Yapılanlara Çek)
                </button>
              )}
              <button
                type="button"
                onClick={handlePrint}
                disabled={eksik > 0}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Printer className="w-4 h-4" />
                Dökümü Yazdır
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
