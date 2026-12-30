import { useState } from 'react';
import { setTeklifFiyati, teklifiKartaIsle } from '../lib/api';
import { fiyatOku, indirimHesapla, isoToTr, sonHaberMetni, teklifFiyatOzeti, teklifGunFarki } from '../lib/teklifTakip';
import { formatTL, toIsoDateLocal } from '../lib/utils';
import { TeklifKararButonlari } from './TeklifHaberVerModal';

const SERIT_RENK = {
  bekliyor: 'border-amber-200 bg-amber-50/70',
  kabul: 'border-emerald-200 bg-emerald-50/60',
  red: 'border-rose-200 bg-rose-50/60',
};
const UYARI_CLASS = 'rounded-lg border px-2.5 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2';

/** Kartta anlaşma varken bütün planın fiyatı yazılırsa borç iki kez sayılır: yalnızca ek tedavi yazılmalı. */
export function EkTedaviUyarisi({ kartToplam }) {
  if (!(kartToplam > 0)) return null;
  return (
    <p className="text-xs text-amber-900">
      Kartta {formatTL(kartToplam)} anlaşılan tutar var. Yalnızca ek tedavinin fiyatını yazın; kabul edilince toplama eklenir.
    </p>
  );
}

/** "İndirim: 4.000 ₺ (%9,8)"; indirim yoksa hiçbir şey göstermez. */
export function IndirimMetni({ indirim }) {
  if (!indirim) return null;
  return (
    <span className="font-semibold text-emerald-800">
      İndirim: {formatTL(indirim.tutar)} (%{indirim.yuzde.toLocaleString('tr-TR', { maximumFractionDigits: 1 })})
    </span>
  );
}

/**
 * Tedavi planının fiyat şeridi: liste toplamı, hastaya verilen fiyat ve hastanın kararı.
 * Verilen fiyat hasta kabul edene kadar borç değildir; kabulde ödeme kartına veritabanı işler.
 */
export default function TeklifFiyatSeridi({
  hastaAdi,
  teklif,
  teklifFiyat,
  listeToplami,
  kartToplam = 0,
  kartSatirlari,
  planOnaySecenegi,
  readOnly,
  onHaberVer,
  onKarar,
  onChanged,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [taslak, setTaslak] = useState(null); // null = okuma modu, metin = düzenleme
  const ozet = teklifFiyatOzeti({ teklif, teklifFiyat, guncelListe: listeToplami, kartSatirlari });
  const { durum, fiyat, liste } = ozet;
  const duzenleniyor = taslak !== null;
  const fiyatDugmesi = !fiyat ? 'Fiyat Ver' : durum === 'bekliyor' ? 'Fiyatı Değiştir' : 'Yeni Fiyat Ver';
  const duzenlemeyiAc = () => setTaslak(durum === 'bekliyor' && fiyat ? String(fiyat) : '');

  const calistir = async (yukleniyor, islem) => {
    showLoading(yukleniyor);
    try {
      const res = await islem();
      showToast(res.message, 'success');
      setTaslak(null);
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Fiyat kaydedilemedi.', 'error');
    } finally {
      hideLoading();
    }
  };
  const kaydet = (e) => {
    e.preventDefault();
    calistir('Hastaya verilen fiyat kaydediliyor...', () =>
      setTeklifFiyati({ hasta: hastaAdi, fiyat: fiyatOku(taslak), listeToplami })
    );
  };

  // Düzenlerken karşılaştırma her zaman planın bugünkü listesiyledir
  const gorunenListe = duzenleniyor ? listeToplami : liste;

  return (
    <div className={`rounded-xl border px-3.5 py-2.5 space-y-2 text-sm tabular-nums ${SERIT_RENK[durum] || 'border-slate-200 bg-slate-50'}`}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700">
          {gorunenListe > 0 ? (
            <span>Liste: {formatTL(gorunenListe)}</span>
          ) : (
            !fiyat && !duzenleniyor && <span className="text-slate-600">Liste fiyatı girilmedi</span>
          )}
          {!duzenleniyor && fiyat > 0 && (
            <span>
              Hastaya verilen fiyat: <strong className="text-slate-900">{formatTL(fiyat)}</strong>
            </span>
          )}
          {!duzenleniyor && <IndirimMetni indirim={ozet.indirim} />}
          {!fiyat && readOnly && <span className="text-slate-600">Henüz fiyat verilmedi</span>}
        </div>
        {!readOnly && !duzenleniyor && (
          <button
            type="button"
            onClick={duzenlemeyiAc}
            className={
              fiyat
                ? 'self-start sm:self-auto text-xs font-semibold text-indigo-700 hover:underline'
                : 'self-start sm:self-auto px-3 py-1 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-700 text-xs font-semibold'
            }
          >
            {fiyatDugmesi}
          </button>
        )}
        {!readOnly && duzenleniyor && (
          <form onSubmit={kaydet} className="flex flex-wrap items-center gap-2">
            <label htmlFor="planVerilenFiyat" className="font-semibold text-slate-700">
              Hastaya verilen fiyat (₺)
            </label>
            <input
              id="planVerilenFiyat"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              autoFocus
              value={taslak}
              onChange={(e) => setTaslak(e.target.value)}
              className="w-full sm:w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm font-bold text-right tabular-nums outline-none focus:border-indigo-500"
            />
            <IndirimMetni indirim={indirimHesapla(listeToplami, fiyatOku(taslak))} />
            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1 rounded-lg text-xs font-semibold"
            >
              Kaydet
            </button>
            <button type="button" onClick={() => setTaslak(null)} className="text-xs font-semibold text-slate-600">
              Vazgeç
            </button>
          </form>
        )}
      </div>
      {duzenleniyor && <EkTedaviUyarisi kartToplam={kartToplam} />}

      {durum && (
        <div className="border-t border-slate-900/10 pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="min-w-0">
            {durum === 'bekliyor' && (
              <>
                <b className="text-amber-900">Karar bekliyor</b>
                <span className="text-xs text-amber-900/80">
                  {' '}
                  · {teklifGunFarki(teklif.teklifTarihi, toIsoDateLocal(new Date()))} gün
                  {fiyat > 0 && ' · Borç değil'}
                  {teklif.sonHaberTarihi && ` · Son haber: ${sonHaberMetni(teklif)}`}
                </span>
              </>
            )}
            {durum === 'kabul' && (
              <>
                <b className="text-emerald-800">Kabul edildi</b>
                <span className="text-xs text-emerald-800"> · {isoToTr(teklif.kararTarihi) || '—'}</span>
              </>
            )}
            {durum === 'red' && (
              <>
                <b className="text-rose-800">Reddedildi</b>
                <span className="text-xs text-rose-800">
                  {' '}
                  · {isoToTr(teklif.kararTarihi) || '—'}
                  {teklif.redNedeni && ` · ${teklif.redNedeni}`}
                </span>
              </>
            )}
          </div>
          {!readOnly && onKarar && (
            <TeklifKararButonlari
              teklif={teklif}
              planOnaySecenegi={planOnaySecenegi}
              onHaberVer={onHaberVer}
              onKarar={onKarar}
              align="responsive"
            />
          )}
        </div>
      )}

      {ozet.planDegisti && !duzenleniyor && (
        <div className={`${UYARI_CLASS} border-amber-300 bg-amber-100/70 text-amber-950`}>
          <span>Plan değişti, fiyatı güncelleyin.</span>
          {!readOnly && (
            <button type="button" onClick={duzenlemeyiAc} className="font-semibold underline underline-offset-2">
              Fiyatı Güncelle
            </button>
          )}
        </div>
      )}
      {ozet.kartaIslenmedi && (
        <div className={`${UYARI_CLASS} border-indigo-200 bg-indigo-50 text-indigo-950`}>
          <span>Kabul edilen {formatTL(fiyat)} ödeme kartına eklenmedi.</span>
          {!readOnly && (
            <button
              type="button"
              onClick={() => calistir('Ödeme kartına işleniyor...', () => teklifiKartaIsle(hastaAdi))}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1 rounded-lg font-semibold"
            >
              Karta ekle
            </button>
          )}
        </div>
      )}
    </div>
  );
}
