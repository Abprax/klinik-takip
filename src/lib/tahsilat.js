// Finans > Tahsilatlar: ay özeti, gün grupları, 12 aylık çubuklar ve ödeme alınacak hasta araması.
// Saf modüldür (veritabanı / React bağımlılığı yoktur).
import { MONTHS_TR } from './constants.js';
import { sistemOncesiOdeme, tahsilatToplami } from './odemeTakip.js';
import { isApproxPaymentDate } from './paymentCard.js';

const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const HASTA_SINIRI = 10;

/** Ödeme, ana sayfa ve raporla aynı kuralla tarihinin (aralıkta başlangıcının) ayına yazılır. */
const ayi = (p) => p.tarih.slice(0, 7);

/** "2026-12", -1 → "2026-11" */
export function ayKaydir(ay, fark) {
  const [y, a] = ay.split('-').map(Number);
  return new Date(Date.UTC(y, a - 1 + fark, 1)).toISOString().slice(0, 7);
}

export function ayAdi(ay) {
  const [y, a] = ay.split('-').map(Number);
  return `${MONTHS_TR[a - 1]} ${y}`;
}

/**
 * Ayın tahsilatı. Sistemden önce ödenen devirler kasaya o ay girmediği için sayılmaz, yalnızca adedi döner.
 *  yontem: yalnızca listeyi süzer; ayın toplamı ve yöntem dökümü değişmez.
 */
export function ayOzeti(odemeler, ay, yontem = '') {
  const aydakiler = odemeler.filter((p) => ayi(p) === ay);
  const tahsilatlar = aydakiler.filter((p) => !sistemOncesiOdeme(p));

  const yontemler = [...new Set(tahsilatlar.map((p) => p.odemeYontemi))]
    .map((ad) => {
      const bunlar = tahsilatlar.filter((p) => p.odemeYontemi === ad);
      return { yontem: ad, toplam: tahsilatToplami(bunlar), adet: bunlar.length };
    })
    .sort((a, b) => b.toplam - a.toplam);

  // Aralıklı ödemenin günü bilinmez: '' grubunda, en altta toplanır
  const gunler = new Map();
  tahsilatlar
    .filter((p) => !yontem || p.odemeYontemi === yontem)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .forEach((p) => {
      const gun = isApproxPaymentDate(p) ? '' : p.tarih;
      if (!gunler.has(gun)) gunler.set(gun, []);
      gunler.get(gun).push(p);
    });

  return {
    toplam: tahsilatToplami(tahsilatlar),
    adet: tahsilatlar.length,
    orto: tahsilatToplami(tahsilatlar.filter((p) => p.ortoTur === 'orto')),
    devirAdet: aydakiler.length - tahsilatlar.length,
    yontemler,
    gruplar: [...gunler.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([gun, liste]) => ({ gun, toplam: tahsilatToplami(liste), odemeler: liste })),
  };
}

/** Bu ayla biten 12 ay; seçili ay daha eskiyse pencere onunla biter, ilerideyse ona uzanır. */
export function son12Ay(odemeler, seciliAy, buAy) {
  const ilk = ayKaydir(buAy, -11);
  const son = seciliAy < ilk || seciliAy > buAy ? seciliAy : buAy;
  return Array.from({ length: 12 }, (_, i) => {
    const ay = ayKaydir(son, i - 11);
    const { toplam, adet } = ayOzeti(odemeler, ay);
    return { ay, toplam, adet };
  });
}

export function sonTahsilatAyi(odemeler) {
  return odemeler.filter((p) => !sistemOncesiOdeme(p)).map(ayi).sort().pop() || '';
}

export function gunBasligi(gun, todayIso) {
  if (!gun) return 'Tarih aralığı belirtilenler';
  const [y, a, g] = gun.split('-').map(Number);
  const utc = Date.UTC(y, a - 1, g);
  const metin = `${g} ${MONTHS_TR[a - 1]} ${y}`;
  const fark = (Date.parse(`${todayIso}T00:00:00Z`) - utc) / 86400000;
  if (fark === 0) return `Bugün · ${metin}`;
  if (fark === 1) return `Dün · ${metin}`;
  return `${metin}, ${GUNLER[new Date(utc).getUTCDay()]}`;
}

const kucuk = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
// "IŞIK" ile "Işık", "irem" ile "İrem" eşleşsin; klavyede ı/i karıştırılsa da bulunsun
const aranan = (s) => kucuk(s).replace(/ı/g, 'i');

/** Arama boşken en çok borcu olanlar (borçlu yoksa bütün hastalar), doluyken adı eşleşen bütün hastalar. */
export function odemeAlHastalari(hastalar, arama) {
  const q = aranan(arama);
  const adla = (a, b) => a.hastaAdi.localeCompare(b.hastaAdi, 'tr-TR');
  if (q) return hastalar.filter((h) => aranan(h.hastaAdi).includes(q)).sort(adla).slice(0, HASTA_SINIRI * 5);
  const borclular = hastalar.filter((h) => h.bakiye > 0).sort((a, b) => b.bakiye - a.bakiye || adla(a, b));
  return (borclular.length > 0 ? borclular : [...hastalar].sort(adla)).slice(0, HASTA_SINIRI);
}

export function bakiyeMetni({ bakiye, toplamTutar }, tutar) {
  if (bakiye > 0) return `Kalan: ${tutar(bakiye)}`;
  if (bakiye < 0) return `Avans: ${tutar(-bakiye)}`;
  return toplamTutar > 0 ? 'Borç yok' : 'Tutar girilmemiş';
}
