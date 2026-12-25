// Ödeme takibi: borcu olduğu halde 1 aydan uzun süredir ödeme yapmayan hastalar.
// Saf modüldür (veritabanı / React bağımlılığı yoktur).
import { roundMoney } from './money.js';
import { aralikEkle, gunFarki } from './orto.js';

export const ODEME_SINIRI = '1a';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const round2 = roundMoney;

/** Sistemden önce ödenmiş, dosyadan aktarılan tutar mı? Hastanın borcundan düşer ama kasaya bugün girmemiştir. */
export const sistemOncesiOdeme = (p) => p?.ortoTur === 'orto_devir';

/** Dönem / gün tahsilatı: kasaya gerçekten giren ödemelerin toplamı (sistemden önceki devirler hariç). */
export function tahsilatToplami(payments = []) {
  return round2(payments.reduce((s, p) => (sistemOncesiOdeme(p) ? s : s + (Number(p.tutar) || 0)), 0));
}

/**
 * Hastanın (ortak hesapta: bütün üyelerin) borç ve ödeme hareketlerinden ödeme durumunu çıkarır.
 *  borclar : [{ tarih, tutar }]  (tarihi bilinmeyen borçta tarih boş)
 *  odemeler: [{ tarih, tarihBitis, tutar, devir }]  devir = sistemden önce ödenen toplu tutar
 *
 * Süre son ödemeden sayılır. Hiç ödeme yoksa ya da son ödemeden sonra borcu bitip yeni tedaviyle
 * tekrar borçlandıysa, borcun başladığı günden sayılır; böylece yeni başlayan hasta listeye düşmez.
 *
 *  sozler: [{ id, verilis, tarih, not }]  "şu gün öderim" sözleri; en son verilen geçerlidir.
 * Söz günü gelene kadar hasta geciken sayılmaz; günü geçip ödeme yoksa süreye bakılmadan gecikendir.
 */
export function hesaplaOdemeDurumu({ borclar = [], odemeler = [], sozler = [], todayIso }) {
  const tarihi = (t) => (ISO.test(t || '') ? t : '');
  const odenenler = odemeler
    .filter((p) => round2(p.tutar) > 0)
    .map((p) => {
      const bas = tarihi(p.tarih);
      const bit = tarihi(p.tarihBitis);
      return { tarih: bit > bas ? bit : bas, tutar: round2(p.tutar), devir: Boolean(p.devir) };
    });

  const hareketler = [
    ...borclar.map((b) => ({ tarih: tarihi(b.tarih), tutar: round2(b.tutar) })),
    ...odenenler.map((p) => ({ tarih: p.tarih, tutar: -p.tutar })),
  ]
    .filter((h) => h.tutar !== 0)
    .sort((a, b) => a.tarih.localeCompare(b.tarih) || b.tutar - a.tutar);

  let kalan = 0;
  let borcTarihi = '';
  hareketler.forEach((h) => {
    const onceki = kalan;
    kalan = round2(kalan + h.tutar);
    if (onceki <= 0 && kalan > 0) borcTarihi = h.tarih;
  });

  const enSon = (list) => list.map((p) => p.tarih).filter(Boolean).sort().pop() || '';
  const sonOdeme = enSon(odenenler.filter((p) => !p.devir));
  const sayacBasi = [enSon(odenenler), borcTarihi].sort().pop() || '';
  const borclu = kalan > 0;
  const soz = borclu ? acikSoz({ sozler, odenenler, borcTarihi, todayIso }) : null;
  return {
    borclu,
    hicOdemedi: odenenler.length === 0,
    sonOdeme,
    borcTarihi,
    sayacBasi,
    gecenGun: borclu ? gunFarki(sayacBasi, todayIso) : null,
    // Tarihi hiç bilinmeyen borç da takip edilmeli
    gecikti: borclu && (soz ? soz.gecti : !sayacBasi || aralikEkle(sayacBasi, ODEME_SINIRI) < todayIso),
    soz,
  };
}

/**
 * Henüz tutulmamış son söz. Sözden sonra ödeme gelince söz kapanır; sözün verildiği gün yapılan ödeme
 * kapatmaz (hasta bir kısmını ödeyip kalanı için söz vermiş olabilir), söz günündeki ödeme kapatır.
 */
function acikSoz({ sozler, odenenler, borcTarihi, todayIso }) {
  const son = sozler
    .filter((s) => ISO.test(s.verilis || '') && ISO.test(s.tarih || ''))
    .sort((a, b) => a.verilis.localeCompare(b.verilis) || a.tarih.localeCompare(b.tarih))
    .pop();
  if (!son) return null;
  const odendi = odenenler.some((p) => !p.devir && (p.tarih > son.verilis || (p.tarih && p.tarih >= son.tarih)));
  // Sözden sonra eski borç kapanıp yenisi başladıysa söz eski borca aittir
  if (odendi || borcTarihi > son.verilis) return null;
  return { ...son, gecti: son.tarih < todayIso, gun: gunFarki(todayIso, son.tarih) };
}
