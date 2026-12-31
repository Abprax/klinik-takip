import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { setTeklifFiyati } from '../lib/api';
import { computeOfferList, fiyatSatirlari, planAltBasligi } from '../lib/paymentCard';
import { fiyatOku, secenekEtiketi } from '../lib/teklifTakip';
import { formatTL } from '../lib/utils';
import TutarInput from './TutarInput';
import { SECENEK_RENK, SecenekRozeti } from './PlanSecenek';

const paraMetni = (n) => (n > 0 ? String(n) : '');

function KalemSatiri({ satir }) {
  return (
    <div className="px-3 py-2 flex items-center justify-between gap-3 text-sm">
      <span className="min-w-0 text-slate-800">
        <span className="font-semibold">{satir.islem}</span>
        {satir.disNo && <span className="block text-xs text-slate-600 truncate">{satir.disNo}</span>}
      </span>
      <span className="shrink-0 font-semibold text-slate-600 tabular-nums">× {satir.adet}</span>
    </div>
  );
}

function FiyatKutusu({ kod, deger, onChange, autoFocus }) {
  const id = `verilenFiyat${kod}`;
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm tabular-nums">
      <label htmlFor={id} className="block font-semibold text-slate-800 mb-1">
        Hastaya Verilen Fiyat (₺)
      </label>
      <TutarInput
        id={id}
        vurgulu={false}
        autoFocus={autoFocus}
        value={deger}
        onChange={onChange}
        className="w-full min-h-11 rounded-xl border-2 border-indigo-400 bg-white px-3 py-1.5 text-lg font-extrabold text-right text-slate-900 tabular-nums outline-none focus:border-indigo-600"
      />
    </div>
  );
}

/**
 * Muhasebenin fiyat penceresi: planlanan işlemler görülür, hastaya verilen tek toplam yazılır.
 * İki seçenek varsa ortak işlemler bir kez gösterilir; her seçeneğin fiyatı onları da kapsar.
 */
export default function TeklifFiyatModal({
  hastaAdi,
  teklif,
  teklifFiyat,
  plans,
  kartSatirlari,
  onClose,
  onSaved,
  showLoading,
  hideLoading,
  showToast,
}) {
  const bekleyenFiyat = teklif?.durum === 'bekliyor' ? teklifFiyat : null;
  const [fiyatlar, setFiyatlar] = useState(() => ({
    '': paraMetni(bekleyenFiyat?.fiyat),
    ...Object.fromEntries((bekleyenFiyat?.secenekler || []).map((s) => [s.kod, paraMetni(s.fiyat)])),
  }));

  const guncel = useMemo(
    () => computeOfferList({ treatmentPlans: plans, kartSatirlari, bekleyenFiyat }),
    [plans, kartSatirlari, bekleyenFiyat]
  );
  const satirlar = fiyatSatirlari(guncel.kalemler);
  const iki = guncel.secenekler.length > 1;
  const gruplar = iki ? guncel.secenekler : [{ kod: '', ...guncel }];
  const fiyatEksik = gruplar.some((g) => !fiyatOku(fiyatlar[g.kod]));

  const satirCiz = (s) => <KalemSatiri key={s.key} satir={s} />;
  const ortak = satirlar.filter((s) => !s.kod);
  const ozetCiz = (g, i) => (
    <FiyatKutusu
      kod={g.kod}
      deger={fiyatlar[g.kod] || ''}
      autoFocus={i === 0}
      onChange={(v) => setFiyatlar((prev) => ({ ...prev, [g.kod]: v }))}
    />
  );

  const kaydet = async (e) => {
    e.preventDefault();
    showLoading('Hastaya verilen fiyat kaydediliyor...');
    try {
      const res = await setTeklifFiyati({
        hasta: hastaAdi,
        fiyatlar: gruplar.map((g) => ({ kod: g.kod, fiyat: fiyatOku(fiyatlar[g.kod]), adet: g.adet })),
      });
      showToast(res.message, 'success');
      onClose();
      await onSaved?.();
    } catch (err) {
      showToast(err.message || 'Fiyat kaydedilemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2 sm:p-4 overflow-y-auto">
      <form
        onSubmit={kaydet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="fiyatVerBaslik"
        className={`w-full ${iki ? 'max-w-4xl' : 'max-w-xl'} bg-white rounded-2xl shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden`}
      >
        <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 id="fiyatVerBaslik" className="text-base sm:text-lg font-bold text-slate-900">
              Fiyat Ver · {hastaAdi}
            </h3>
            <p className="text-sm text-slate-600">Planlanan işlemleri kontrol edip hastaya verilecek toplam fiyatı yazın.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-rose-700 hover:bg-rose-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
          {guncel.kartToplam > 0 && (
            <p className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-950">
              Kartta {formatTL(guncel.kartToplam)} anlaşılan tutar var. Yalnızca ek tedavinin fiyatını yazın; kabul edilince
              toplama eklenir.
            </p>
          )}

          {!iki && (
            <>
              {satirlar.length > 0 && (
                <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                  {satirlar.map(satirCiz)}
                </div>
              )}
              {ozetCiz(gruplar[0], 0)}
            </>
          )}

          {iki && (
            <>
              {ortak.length > 0 && (
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="px-3 py-2 border-b border-slate-200 bg-slate-50 text-sm">
                    <strong className="text-slate-900">Ortak İşlemler</strong>
                    <span className="text-slate-600"> · İki seçeneğe de dahil</span>
                  </div>
                  <div className="divide-y divide-slate-100">{ortak.map(satirCiz)}</div>
                </div>
              )}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {gruplar.map((g, i) => (
                  <div key={g.kod} className={`rounded-xl border overflow-hidden flex flex-col ${SECENEK_RENK[g.kod].kenar}`}>
                    <div className={`px-3 py-2 border-b flex flex-wrap items-center gap-2 ${SECENEK_RENK[g.kod].baslik}`}>
                      <SecenekRozeti kod={g.kod} />
                      <span className="text-sm font-semibold text-slate-800">
                        {planAltBasligi(plans.filter((p) => p.secenek === g.kod))}
                      </span>
                    </div>
                    <div className="flex-1 divide-y divide-slate-100">
                      {ortak.length > 0 && (
                        <div className="px-3 py-2 text-sm text-slate-700 tabular-nums">
                          Ortak işlemler ({ortak.length} işlem) · Dahil
                        </div>
                      )}
                      {satirlar.filter((s) => s.kod === g.kod).map(satirCiz)}
                    </div>
                    <div className="p-3 border-t border-slate-100" aria-label={secenekEtiketi(g.kod)} role="group">
                      {ozetCiz(g, i)}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="shrink-0 px-4 sm:px-5 py-3 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center gap-2">
          <p className="flex-1 text-xs text-slate-600">
            {iki && fiyatEksik && <span className="font-semibold text-amber-900">İki seçeneğin de fiyatını girin.</span>}
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="min-h-10 px-3.5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl">
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={fiyatEksik}
              className="min-h-10 px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl disabled:bg-slate-300 disabled:text-slate-700 disabled:cursor-not-allowed"
            >
              Fiyatı Kaydet
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
