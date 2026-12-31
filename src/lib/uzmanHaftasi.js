// Finans > Uzmanlar: haftada bir gelen uzman hekimlerin o hafta yaptığı iş ve alınan orto ödemesi.
// Saf modüldür (veritabanı / React bağımlılığı yoktur).
import { isSayimi } from './cerrahi.js';
import { MONTHS_TR } from './constants.js';
import { sistemOncesiOdeme, tahsilatToplami } from './odemeTakip.js';
import { gunEkle, isOrtoKategori } from './orto.js';
import { islemGunu } from './primListesi.js';
import { isUzmanHekim, parseNoteMetadata, parseSortTime } from './utils.js';

/** Günün haftası: pazartesi günü */
export function haftaBasi(gun) {
  return gunEkle(gun, -((new Date(`${gun}T00:00:00Z`).getUTCDay() + 6) % 7));
}

/** "5 – 11 Ocak 2027" / "28 Aralık – 3 Ocak 2027" */
export function haftaBasligi(hafta) {
  const [, a1, g1] = hafta.split('-').map(Number);
  const [y, a2, g2] = gunEkle(hafta, 6).split('-').map(Number);
  return `${g1}${a1 === a2 ? '' : ` ${MONTHS_TR[a1 - 1]}`} – ${g2} ${MONTHS_TR[a2 - 1]} ${y}`;
}

const grupla = (liste, anahtar) => {
  const map = new Map();
  liste.forEach((x) => {
    const k = anahtar(x);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(x);
  });
  return [...map];
};
const kucuk = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');

/** Haftalık döküme giren kayıtlar: günü belli, dönüştürülmemiş, klinikte yapılmış */
const sayilir = (k) => {
  const meta = parseNoteMetadata(k.not);
  return Boolean(islemGunu(k)) && !meta.revisedTo && !meta.isAnamnez;
};
// Tarih aralığı girilmiş ödeme yalnızca aralığın tamamı haftanın içindeyse o haftanındır
const ortoOdemesi = (p) => Boolean(p.ortoTur) && !sistemOncesiOdeme(p) && Number(p.tutar) > 0;

/**
 * Uzman başına haftanın dökümü. kayitlar: işlem kayıtları (mapRecordRow), odemeler: ödeme kartı satırları.
 * Dönen: [{ doktor, orto, isler: [{ ad, adet }], gunler: [{ gun, hastalar: [{ hasta, kayitlar }] }], islemSayisi,
 *   hastaSayisi, tahsilat, odemeSayisi, yontemler: [{ yontem, toplam }], odemeGunleri: [{ gun, toplam, odemeler }] }]
 */
export function uzmanHaftasi({ doctors = [], kayitlar = [], odemeler = [], hafta }) {
  const son = gunEkle(hafta, 6);
  const buHafta = kayitlar.filter((k) => sayilir(k) && islemGunu(k) >= hafta && islemGunu(k) <= son);
  const alinan = odemeler
    .filter((p) => ortoOdemesi(p) && p.tarih >= hafta && (p.tarihBitis || p.tarih) <= son)
    .sort((a, b) => a.tarih.localeCompare(b.tarih) || a.hasta.localeCompare(b.hasta, 'tr-TR'));

  return doctors
    .filter(isUzmanHekim)
    .map((doktor) => {
      const orto = isOrtoKategori(doktor.uzmanlik);
      const liste = buHafta
        .filter((k) => k.doktorId === doktor.id)
        .sort((a, b) => islemGunu(a).localeCompare(islemGunu(b)) || parseSortTime(a.saat) - parseSortTime(b.saat));
      const isler = isSayimi(liste);
      const odenen = orto ? alinan : [];
      return {
        doktor,
        orto,
        isler,
        islemSayisi: isler.reduce((top, i) => top + i.adet, 0),
        hastaSayisi: new Set(liste.map((k) => kucuk(k.hasta))).size,
        gunler: grupla(liste, islemGunu).map(([gun, g]) => ({
          gun,
          hastalar: grupla(g, (k) => kucuk(k.hasta)).map(([, h]) => ({ hasta: h[0].hasta, kayitlar: h })),
        })),
        tahsilat: tahsilatToplami(odenen),
        odemeSayisi: odenen.length,
        yontemler: grupla(odenen, (p) => p.odemeYontemi)
          .map(([yontem, l]) => ({ yontem, toplam: tahsilatToplami(l) }))
          .sort((a, b) => b.toplam - a.toplam),
        odemeGunleri: grupla(odenen, (p) => p.tarih).map(([gun, l]) => ({ gun, toplam: tahsilatToplami(l), odemeler: l })),
      };
    })
    .filter((u) => u.doktor.aktif !== false || u.islemSayisi > 0);
}

/** Uzman işlemi ya da orto ödemesi olan son hafta ('' = hiç yok) */
export function sonUzmanHaftasi({ doctors = [], kayitlar = [], odemeler = [] }) {
  const uzmanlar = new Set(doctors.filter(isUzmanHekim).map((d) => d.id));
  const son = [
    ...kayitlar.filter((k) => uzmanlar.has(k.doktorId) && sayilir(k)).map(islemGunu),
    ...odemeler.filter((p) => ortoOdemesi(p) && p.tarih).map((p) => p.tarih),
  ]
    .sort()
    .pop();
  return son ? haftaBasi(son) : '';
}
