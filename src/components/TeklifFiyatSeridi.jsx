import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { teklifiKartaIsle } from '../lib/api';
import { fiyatBekliyorMu, planAltBasligi } from '../lib/paymentCard';
import { isoToTr, secenekEtiketi, sonHaberMetni, teklifFiyatOzeti, teklifGunFarki } from '../lib/teklifTakip';
import { formatTL, toIsoDateLocal } from '../lib/utils';
import { SECENEK_RENK, SecenekRozeti } from './PlanSecenek';
import TeklifFiyatModal, { IndirimMetni, listeMetni } from './TeklifFiyatModal';
import { TeklifKararButonlari } from './TeklifHaberVerModal';

const SERIT_RENK = {
  fiyat: 'border-indigo-200 bg-indigo-50/50',
  bekliyor: 'border-amber-200 bg-amber-50/70',
  kabul: 'border-emerald-200 bg-emerald-50/60',
  red: 'border-rose-200 bg-rose-50/60',
};
const UYARI_CLASS = 'rounded-lg border px-2.5 py-1.5 text-xs flex flex-wrap items-center justify-between gap-2';
const FIYAT_VER_CLASS =
  'self-start sm:self-auto shrink-0 min-h-10 sm:min-h-0 px-3.5 py-2 sm:py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold';
const BAGLANTI_CLASS = 'self-start sm:self-auto shrink-0 min-h-10 sm:min-h-0 text-xs font-semibold text-indigo-700 hover:underline';

function EksikUcret({ sayi }) {
  if (!sayi) return null;
  return (
    <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
      {sayi} işlemin tarife ücreti eksik — indirim hesaplanmadı.
    </p>
  );
}

const ekSecti = { A: "A'yı", B: "B'yi" };

/**
 * Tedavi planının fiyat şeridi: normal liste, hastaya verilen fiyat (ya da iki seçeneğin fiyatı) ve hastanın kararı.
 * Verilen fiyat hasta kabul edene kadar borç değildir; kabulde ödeme kartına veritabanı işler.
 */
export default function TeklifFiyatSeridi({
  hastaAdi,
  teklif,
  teklifFiyat,
  plans,
  tarife,
  guncel,
  kartSatirlari,
  readOnly,
  onHaberVer,
  onKarar,
  onChanged,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [pencere, setPencere] = useState(false);
  const [secim, setSecim] = useState({ kod: '', n: 0 }); // "Hasta A'yı seçti" → karar formu o seçenekle açılır
  const ozet = teklifFiyatOzeti({ teklif, teklifFiyat, guncel, kartSatirlari });
  const { durum, fiyat, liste, secenekler } = ozet;
  const iki = secenekler.length > 0;
  const fiyatVar = fiyat > 0 || secenekler.some((s) => s.fiyat > 0);
  const kartlar = iki && fiyatVar && durum === 'bekliyor';
  const fiyatBekliyor = fiyatBekliyorMu({ teklif, teklifFiyat, plans, kartSatirlari });
  const renk = SERIT_RENK[durum || (fiyatBekliyor ? 'fiyat' : '')] || 'border-slate-200 bg-slate-50';
  const altBaslik = (kod) => planAltBasligi(plans.filter((p) => p.secenek === kod));
  const digerSecenek = ozet.secilen && teklifFiyat.secenekler.find((s) => s.kod !== ozet.secilen);

  const kartaEkle = async () => {
    showLoading('Ödeme kartına işleniyor...');
    try {
      const res = await teklifiKartaIsle(hastaAdi);
      showToast(res.message, 'success');
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Karta işlenemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const fiyatDugmesi = !readOnly && (
    <button type="button" onClick={() => setPencere(true)} className={fiyatVar ? BAGLANTI_CLASS : FIYAT_VER_CLASS}>
      {!fiyatVar ? 'Fiyat Ver' : durum === 'bekliyor' ? 'Fiyatı Değiştir' : 'Yeni Fiyat Ver'}
    </button>
  );
  const kararDugmeleri = !readOnly && onKarar && durum && (
    <TeklifKararButonlari
      key={secim.n}
      teklif={teklif}
      secenekler={secenekler}
      ilkSecenek={kartlar ? secim.kod : ''}
      kabulDugmesi={!kartlar}
      planOnaySecenegi={plans.some((p) => p.durum === 'Planlandı')}
      onHaberVer={onHaberVer}
      onKarar={async (payload) => {
        await onKarar(payload);
        setSecim((p) => ({ kod: '', n: p.n + 1 }));
      }}
      align="responsive"
    />
  );
  const bekliyorMetni = (
    <span>
      <b className="text-amber-900">Karar bekliyor</b>
      <span className="text-xs text-amber-900">
        {' '}
        · {teklifGunFarki(teklif?.teklifTarihi, toIsoDateLocal(new Date()))} gün
        {fiyatVar && ' · Borç değil'}
        {teklif?.sonHaberTarihi && ` · Son haber: ${sonHaberMetni(teklif)}`}
      </span>
    </span>
  );
  const degistiUyarisi = ozet.planDegisti && (
    <div className={`${UYARI_CLASS} border-amber-300 bg-amber-100/70 text-amber-950`}>
      <span>Plan değişti, fiyatı güncelleyin.</span>
      {!readOnly && (
        <button type="button" onClick={() => setPencere(true)} className="min-h-10 sm:min-h-0 font-semibold underline underline-offset-2">
          Fiyatı Güncelle
        </button>
      )}
    </div>
  );

  const ikiSecenek = kartlar && (
    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-3 text-sm tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {bekliyorMetni}
        {fiyatDugmesi}
      </div>
      {degistiUyarisi}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {secenekler.map((s) => (
          <div key={s.kod} className={`rounded-xl border bg-white p-3 flex flex-col gap-2 ${SECENEK_RENK[s.kod].kenar}`}>
            <div className="flex flex-wrap items-center gap-2">
              <SecenekRozeti kod={s.kod} />
              <span className="min-w-0 text-xs font-semibold text-slate-700">{altBaslik(s.kod)}</span>
            </div>
            {s.fiyat > 0 ? (
              <div className="text-lg font-extrabold text-slate-900">{formatTL(s.fiyat)}</div>
            ) : (
              <div className="text-sm font-semibold text-amber-900">Fiyat girilmedi</div>
            )}
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-700">
              {s.liste > 0 && <span>Liste: {listeMetni(s.liste, s.eksik)}</span>}
              <IndirimMetni indirim={s.indirim} />
            </div>
            <EksikUcret sayi={s.eksik} />
            {!readOnly && onKarar && (
              <button
                type="button"
                disabled={!s.fiyat}
                onClick={() => setSecim((p) => ({ kod: s.kod, n: p.n + 1 }))}
                className="mt-auto w-full min-h-10 px-3 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed"
              >
                Hasta {ekSecti[s.kod]} seçti
              </button>
            )}
          </div>
        ))}
      </div>
      {kararDugmeleri}
    </div>
  );

  const tekSerit = !kartlar && (
    <div className={`rounded-xl border px-3.5 py-2.5 space-y-2 text-sm tabular-nums ${renk}`}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700">
          {fiyatBekliyor && (
            <span className="px-2 py-0.5 rounded-md border border-indigo-300 bg-indigo-100 text-xs font-bold text-indigo-900">
              Fiyat bekliyor
            </span>
          )}
          {iki && !fiyatVar && <span>2 seçenek hazır · Fiyat girilmedi</span>}
          {iki &&
            fiyatVar &&
            secenekler.map((s) => (
              <span key={s.kod}>
                {secenekEtiketi(s.kod)}: <strong className="text-slate-900">{formatTL(s.fiyat)}</strong>
              </span>
            ))}
          {!iki && fiyat > 0 && (
            <span>
              {durum === 'kabul' ? 'Anlaşılan fiyat' : 'Hastaya verilen fiyat'}:{' '}
              <strong className="text-slate-900">{formatTL(fiyat)}</strong>
            </span>
          )}
          {!iki && liste > 0 && <span>Liste: {listeMetni(liste, ozet.eksik)}</span>}
          {!iki && <IndirimMetni indirim={ozet.indirim} />}
          {!fiyatVar && !iki && guncel.kartToplam > 0 && guncel.adet === 0 && (
            <span>Plan ödeme kartındaki anlaşmaya dahil.</span>
          )}
          {readOnly && fiyatBekliyor && <span>Muhasebe henüz fiyat vermedi</span>}
        </div>
        {fiyatDugmesi}
      </div>
      {!iki && fiyatVar && durum !== 'kabul' && <EksikUcret sayi={ozet.eksik} />}

      {durum && (
        <div className="border-t border-slate-900/10 pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="min-w-0 space-y-1">
            {durum === 'bekliyor' && bekliyorMetni}
            {durum === 'kabul' && (
              <>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <b className="text-emerald-800">Kabul edildi</b>
                  {ozet.secilen && <SecenekRozeti kod={ozet.secilen} />}
                  {ozet.secilen && <span className="text-xs font-semibold text-slate-700">{altBaslik(ozet.secilen)}</span>}
                  <span className="text-xs text-emerald-800">· {isoToTr(teklif.kararTarihi) || '—'}</span>
                </div>
                {digerSecenek && (
                  <div className="text-xs text-slate-700">
                    {secenekEtiketi(digerSecenek.kod)} ({formatTL(digerSecenek.fiyat)}) seçilmedi.
                  </div>
                )}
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
          {kararDugmeleri}
        </div>
      )}

      {degistiUyarisi}
      {ozet.kartaIslenmedi && (
        <div className={`${UYARI_CLASS} border-indigo-200 bg-indigo-50 text-indigo-950`}>
          <span>Kabul edilen {formatTL(fiyat)} ödeme kartına eklenmedi.</span>
          {!readOnly && (
            <button
              type="button"
              onClick={kartaEkle}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1 rounded-lg font-semibold"
            >
              Karta ekle
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {ikiSecenek}
      {tekSerit}
      {pencere && (
        <TeklifFiyatModal
          hastaAdi={hastaAdi}
          teklif={teklif}
          teklifFiyat={teklifFiyat}
          plans={plans}
          tarife={tarife}
          kartSatirlari={kartSatirlari}
          onClose={() => setPencere(false)}
          onSaved={onChanged}
          showLoading={showLoading}
          hideLoading={hideLoading}
          showToast={showToast}
        />
      )}
    </>
  );
}
