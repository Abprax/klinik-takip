import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { setPlanListeUcretleri, setTeklifFiyati } from '../lib/api';
import { computeOfferList, fiyatSatirlari, planAltBasligi, ucretleriUygula } from '../lib/paymentCard';
import { fiyatOku, indirimHesapla, secenekEtiketi } from '../lib/teklifTakip';
import { formatTL } from '../lib/utils';
import { SECENEK_RENK, SecenekRozeti } from './PlanSecenek';

const paraMetni = (n) => (n > 0 ? String(n).replace('.', ',') : '');

/** Eksik ücret varken ara toplam tam fiyat gibi okunmasın: "23.000 ₺ + eksik", hiç ücret yoksa "—". */
export const listeMetni = (liste, eksik) => (!eksik ? formatTL(liste) : liste > 0 ? `${formatTL(liste)} + eksik` : '—');

/** "İndirim: 4.000 ₺ (%9,8)"; indirim yoksa hiçbir şey göstermez. */
export function IndirimMetni({ indirim }) {
  if (!indirim) return null;
  return (
    <span className="font-semibold text-emerald-800">
      İndirim: {formatTL(indirim.tutar)} (%{indirim.yuzde.toLocaleString('tr-TR', { maximumFractionDigits: 1 })})
    </span>
  );
}

function KalemSatiri({ satir, deger, birim, onChange }) {
  const eksik = !satir.ucretsiz && birim <= 0;
  const id = `listeUcreti-${satir.key}`;
  return (
    <div className="px-3 py-2 flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-1 text-sm">
      <label htmlFor={id} className="basis-full sm:basis-0 sm:flex-1 min-w-0 text-slate-800">
        <span className="font-semibold">{satir.islem}</span>
        <span className="text-slate-600"> × {satir.adet}</span>
        {satir.disNo && <span className="block text-xs text-slate-600 truncate">{satir.disNo}</span>}
      </label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={deger}
        onChange={(e) => onChange(e.target.value)}
        placeholder={satir.tarifeBirim > 0 ? paraMetni(satir.tarifeBirim) : satir.ucretsiz ? 'Ücretsiz' : 'Ücret girin'}
        className={`w-28 min-h-10 sm:min-h-9 rounded-lg border px-2.5 py-1 text-right tabular-nums outline-none focus:border-indigo-500 ${
          eksik ? 'border-amber-400 bg-amber-50/70 placeholder:text-amber-900' : 'border-slate-300 bg-white'
        }`}
      />
      <span className="ml-auto sm:ml-0 sm:w-24 text-right font-semibold text-slate-800 tabular-nums">
        {birim > 0 ? formatTL(birim * satir.adet) : '—'}
      </span>
    </div>
  );
}

/** yerTut: yan yana iki kartta fiyat kutuları aynı hizada kalsın diye boş satırların yeri korunur. */
function FiyatOzeti({ grup, kod, deger, onChange, autoFocus, yerTut = false, eksikYeri = false }) {
  const id = `verilenFiyat${kod}`;
  const indirim = grup.eksik ? null : indirimHesapla(grup.liste, fiyatOku(deger));
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3 text-sm tabular-nums">
      <div className="flex items-center justify-between gap-3 text-slate-700">
        <span>Normal Toplam</span>
        {grup.eksik > 0 ? (
          <span className="text-slate-500">—</span>
        ) : (
          <strong className="text-slate-900">{formatTL(grup.liste)}</strong>
        )}
      </div>
      {(grup.eksik > 0 || eksikYeri) && (
        <p className={`min-h-4 text-xs font-semibold text-amber-900 ${grup.eksik > 0 ? '' : 'hidden lg:block'}`}>
          {grup.eksik > 0 && `${grup.eksik} işlemin ücreti girilmedi · indirim hesaplanmaz`}
        </p>
      )}
      <div>
        <label htmlFor={id} className="block font-semibold text-slate-800 mb-1">
          Hastaya Verilen Fiyat (₺)
        </label>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          autoFocus={autoFocus}
          value={deger}
          onChange={(e) => onChange(e.target.value)}
          className="w-full min-h-11 rounded-xl border-2 border-indigo-400 bg-white px-3 py-1.5 text-lg font-extrabold text-right text-slate-900 tabular-nums outline-none focus:border-indigo-600"
        />
      </div>
      {(indirim || yerTut) && (
        <div className={`text-right min-h-5 ${indirim ? '' : 'hidden lg:block'}`}>
          <IndirimMetni indirim={indirim} />
        </div>
      )}
    </div>
  );
}

/**
 * Muhasebenin fiyat penceresi: kalemlerin liste ücretleri kontrol edilir, hastaya verilen tek toplam yazılır.
 * İki seçenek varsa ortak işlemler bir kez gösterilir ve iki seçeneğin toplamına da katılır.
 */
export default function TeklifFiyatModal({
  hastaAdi,
  teklif,
  teklifFiyat,
  plans,
  tarife,
  kartSatirlari,
  onClose,
  onSaved,
  showLoading,
  hideLoading,
  showToast,
}) {
  const bekleyenFiyat = teklif?.durum === 'bekliyor' ? teklifFiyat : null;
  const [ucretler, setUcretler] = useState({}); // satır anahtarı → yazılan birim ücret
  const [fiyatlar, setFiyatlar] = useState(() => ({
    '': paraMetni(bekleyenFiyat?.fiyat),
    ...Object.fromEntries((bekleyenFiyat?.secenekler || []).map((s) => [s.kod, paraMetni(s.fiyat)])),
  }));

  const liste = (kalemler) => computeOfferList({ treatmentPlans: kalemler, tarife, kartSatirlari, bekleyenFiyat });
  const satirlar = useMemo(
    () => fiyatSatirlari(computeOfferList({ treatmentPlans: plans, tarife, kartSatirlari, bekleyenFiyat }).kalemler, tarife),
    [plans, tarife, kartSatirlari, bekleyenFiyat]
  );
  const metin = (s) => ucretler[s.key] ?? paraMetni(s.birim);
  const birim = (s) => (ucretler[s.key] === undefined ? s.birim : fiyatOku(ucretler[s.key]) || s.tarifeBirim);

  // Yalnızca değişen ya da tarifeden gelip henüz kaleme yazılmamış ücretler kaydedilir
  const degisenler = satirlar.flatMap((s) =>
    s.kalemler
      .filter((k) => (birim(s) !== s.birim ? true : k.yazilmadi && birim(s) > 0))
      .map((k) => ({ id: k.id, adet: k.adet, birimUcret: birim(s) }))
  );
  const guncel = liste(ucretleriUygula(plans, degisenler));
  const iki = guncel.secenekler.length > 1;
  const gruplar = iki ? guncel.secenekler : [{ kod: '', ...guncel }];
  const eksikVar = gruplar.some((g) => g.eksik > 0);
  const fiyatEksik = gruplar.some((g) => !fiyatOku(fiyatlar[g.kod]));

  const satirCiz = (s) => (
    <KalemSatiri
      key={s.key}
      satir={s}
      deger={metin(s)}
      birim={birim(s)}
      onChange={(v) => setUcretler((prev) => ({ ...prev, [s.key]: v }))}
    />
  );
  const satirToplami = (list) => list.reduce((t, s) => t + birim(s) * s.adet, 0);
  const ortak = satirlar.filter((s) => !s.kod);
  const ortakMetni = listeMetni(satirToplami(ortak), ortak.filter((s) => !s.ucretsiz && birim(s) <= 0).length);
  const ozetCiz = (g, i) => (
    <FiyatOzeti
      grup={g}
      kod={g.kod}
      deger={fiyatlar[g.kod] || ''}
      autoFocus={i === 0}
      yerTut={iki}
      eksikYeri={iki && eksikVar}
      onChange={(v) => setFiyatlar((prev) => ({ ...prev, [g.kod]: v }))}
    />
  );

  const kaydet = async (e) => {
    e.preventDefault();
    const okunamayan = satirlar.find((s) => String(ucretler[s.key] || '').trim() && !fiyatOku(ucretler[s.key]));
    if (okunamayan) {
      showToast(`${okunamayan.islem} ücreti okunamadı. Örnek: 1500`, 'error');
      return;
    }
    showLoading('Hastaya verilen fiyat kaydediliyor...');
    try {
      await setPlanListeUcretleri(degisenler);
      const res = await setTeklifFiyati({
        hasta: hastaAdi,
        fiyatlar: gruplar.map((g) => ({
          kod: g.kod,
          fiyat: fiyatOku(fiyatlar[g.kod]),
          liste: g.liste,
          eksik: g.eksik,
          adet: g.adet,
          tutar: g.tutar,
        })),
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
        className={`w-full ${iki ? 'max-w-5xl' : 'max-w-2xl'} bg-white rounded-2xl shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden`}
      >
        <div className="shrink-0 px-4 sm:px-5 py-3 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 id="fiyatVerBaslik" className="text-base sm:text-lg font-bold text-slate-900">
              Fiyat Ver · {hastaAdi}
            </h3>
            <p className="text-sm text-slate-600">İşlem ücretlerini kontrol edip hastaya verilecek toplam fiyatı yazın.</p>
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
                  <div className="px-3 py-2 border-t border-slate-200 bg-slate-50 flex justify-between text-sm tabular-nums">
                    <span className="text-slate-700">Ortak toplam</span>
                    <strong className="text-slate-900">{ortakMetni}</strong>
                  </div>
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
                        <div className="px-3 py-2 flex justify-between gap-3 text-sm text-slate-700 tabular-nums">
                          <span>Ortak işlemler ({ortak.length} işlem) · Dahil</span>
                          <span className="font-semibold">{ortakMetni}</span>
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
            {iki && fiyatEksik ? (
              <span className="font-semibold text-amber-900">İki seçeneğin de fiyatını girin.</span>
            ) : (
              eksikVar && 'İpucu: Tarife sekmesinden eklenen ücretler sonraki planlarda otomatik gelir.'
            )}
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
