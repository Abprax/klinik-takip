// Ana sayfa (Bugün) kuralları: randevu grupları, eski randevuların katlanması ve takip satırları.
// Saf modüldür (veritabanı / React bağımlılığı yoktur).
import { EVRE_KISA, evreMetni, evreSuresi } from './ortoDonem';
import { formatDateTR, formatDisNoFdi } from './utils';

const kucuk = (v) => String(v || '').trim().toLocaleLowerCase('tr-TR');

/** Aynı gün, saat, hasta ve hekimin işlem satırları tek randevudur (bkz. randevuIslemleri.js). Sıra korunur. */
export function randevuGruplari(appts = []) {
  const map = new Map();
  appts.forEach((a) => {
    const key = [a.tarih, a.baslangicSaati, kucuk(a.hasta), a.doktorId || ''].join('|');
    if (!map.has(key)) map.set(key, { key, bas: a.baslangicSaati, bit: '', hasta: a.hasta, doktorId: a.doktorId, islemler: [] });
    const g = map.get(key);
    g.islemler.push(a);
    if ((a.bitisSaati || '') > g.bit) g.bit = a.bitisSaati;
  });
  return [...map.values()].map((g) => ({
    ...g,
    durum: g.islemler.some((a) => a.durum === 'Planlandı')
      ? 'bekliyor'
      : g.islemler.every((a) => a.durum === 'İptal')
      ? 'iptal'
      : 'bitti',
  }));
}

/** Sayfa açılırken katlanacak randevular: şimdiden önce başlamış ve bitmiş olanlar. Bekleyen kalmadıysa katlanmaz. */
export function katlanacaklar(gruplar, simdi) {
  if (!gruplar.some((g) => g.durum === 'bekliyor')) return new Set();
  return new Set(gruplar.filter((g) => g.bas < simdi && g.durum !== 'bekliyor').map((g) => g.key));
}

export function katlamaOzeti(gruplar) {
  const say = (test) => gruplar.filter(test).length;
  const iptal = say((g) => g.durum === 'iptal');
  const gelmedi = say((g) => g.durum === 'bitti' && g.islemler.every((a) => a.durum !== 'Tamamlandı'));
  const tamam = gruplar.length - iptal - gelmedi;
  const dokum = [tamam && `${tamam} tamamlandı`, gelmedi && `${gelmedi} gelmedi`, iptal && `${iptal} iptal`].filter(Boolean);
  return `Önceki ${gruplar.length} randevu · ${dokum.join(', ')}`;
}

/** Listeyi katlanan / şimdiden önce / şimdiden sonra olarak böler. hekim: null = hepsi, '' = hekimi atanmamış. */
export function randevuBolumleri(gruplar, { simdi, katli = new Set(), hekim = null }) {
  const secilen = hekim !== null ? gruplar.filter((g) => g.doktorId === hekim) : gruplar;
  // Katlandıktan sonra yeniden "Planlandı" yapılan randevu listeye döner
  const katlanan = secilen.filter((g) => katli.has(g.key) && g.durum !== 'bekliyor');
  const acik = secilen.filter((g) => !katlanan.includes(g));
  const once = acik.filter((g) => g.bas < simdi);
  const sonra = acik.filter((g) => g.bas >= simdi);
  return { katlanan, once, sonra, cizgi: sonra.length > 0 && once.length + katlanan.length > 0 };
}

/** Süresi dolmuş ama Geldi / Gelmedi işaretlenmemiş randevu */
export const sonucuGirilmedi = (g, simdi) => g.durum === 'bekliyor' && (g.bit || g.bas) <= simdi;

/** Bugünden sonra randevusu olan ilk gün; yoksa null. upcoming: planlı randevular (tarih sırasında). */
export function sonrakiRandevuGunu(upcoming = [], todayIso = '') {
  const ileri = upcoming.filter((a) => a.tarih > todayIso);
  if (!todayIso || ileri.length === 0) return null;
  const { tarih } = ileri[0];
  const [y, m, d] = todayIso.split('-').map(Number);
  const yarin = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  return { tarih, yarin: tarih === yarin, gruplar: randevuGruplari(ileri.filter((a) => a.tarih === tarih)) };
}

const GOREV_KISA = { dikis: 'Dikiş', kontrol: 'Aylık kontrol', ust_yapi: 'Üst yapı', implant: 'İmplant' };

function gorevMetni(g) {
  if (g.durum === 'gecmis') return `${g.gecikmeGun} gün geçti`;
  if (g.durum === 'yaklasan') return `${g.kalanGun} gün kaldı`;
  return g.erken ? 'bakılabilir' : 'zamanı geldi';
}

/** Dikişi, kontrolü, üst yapı ya da implant zamanı gelen; bilgilendirme formu verilmemiş hastalar */
const cerrahiSatirlari = (items) =>
  items
    .filter((i) => i.acilGorevler.length > 0 || i.bilgiEksik.length > 0)
    .map((i) => {
      const [gorev = null, ...diger] = i.acilGorevler;
      return {
        id: `cerrahi-${i.hasta}`,
        tur: 'Cerrahi',
        hasta: i.hasta,
        telefon: i.telefon,
        rozet: gorev ? `${GOREV_KISA[gorev.tur]} · ${gorevMetni(gorev)}` : 'Form verilmedi',
        acil: gorev?.durum === 'gecmis',
        ayrinti: [
          gorev?.dis && `Diş ${formatDisNoFdi(gorev.dis)}`,
          ...diger.map((g) => `${GOREV_KISA[g.tur]} ${gorevMetni(g)}`),
          !gorev && 'Ameliyat sonrası bilgilendirme',
        ].filter(Boolean).join(' · '),
        formTarihi: i.bilgiEksik[0] || '',
        item: i,
        gorev,
      };
    });

/** Protezi süren, işi labda olmayan ve randevusu bulunmayan işler; en uzun bekleyen üstte */
const protezSatirlari = (liste) =>
  liste
    .flatMap((h) => h.isler.filter((is) => is.randevuVerilecek).map((is) => ({ h, is })))
    .sort((a, b) => (b.is.beklemeGun ?? -1) - (a.is.beklemeGun ?? -1))
    .map(({ h, is }) => ({
      id: `protez-${h.hasta}-${is.id}`,
      tur: 'Protez',
      hasta: h.hasta,
      telefon: h.telefon,
      rozet: is.hareketsiz ? `${is.beklemeGun} gün hareketsiz` : 'Randevu yok',
      acil: Boolean(is.hareketsiz),
      ayrinti: [is.malzeme, is.bolge || (is.disler.length > 0 && `Diş ${is.disler.join(', ')}`), is.siradaki && `Sıradaki: ${is.siradaki}`]
        .filter(Boolean)
        .join(' · '),
      is,
    }));

/** Kontrolü geçen / yaklaşan, tedaviye başlayacak, plak bekleyen ve aşaması eskimiş orto hastaları; herkes bir kez */
function ortoSatirlari(items) {
  const rozetler = [
    [(i) => i.takip === 'gecmis', (i) => `${-i.kalanGun} gün geçti`],
    [(i) => i.takip === 'yaklasan', (i) => (i.kalanGun === 0 ? 'Kontrol günü bugün' : `${i.kalanGun} gün kaldı`)],
    [(i) => i.takip === 'belirsiz', () => 'Tarih belirsiz'],
    [(i) => i.asama === 'hazir' && !i.randevu && !i.plakBekliyor, () => 'Randevu bekliyor'],
    [(i) => i.plakBekliyor, () => 'Plak teslimi bekliyor'],
    [(i) => i.sokumVar, () => 'Tedavi bitti, aşama Aktif'],
  ];
  const evre = (i) => (i.evreler?.length ? i.evreler.map((e) => [EVRE_KISA[e.id], evreSuresi(e)].filter(Boolean).join(', ')).join(' + ') : evreMetni(i));
  return rozetler.flatMap(([test, metin], sira) =>
    items
      .filter((i) => rozetler.findIndex(([t]) => t(i)) === sira)
      .map((i) => ({
        id: `orto-${i.id}`,
        tur: 'Orto',
        hasta: i.hasta,
        telefon: i.telefon,
        rozet: metin(i),
        acil: i.takip === 'gecmis',
        ayrinti: [evre(i), i.randevu && `Randevu ${formatDateTR(i.randevu.tarih)}`].filter(Boolean).join(' · '),
        orto: i,
      }))
  );
}

/** Ana sayfadaki Takipler listesi: gecikenler önce; içinde Cerrahi, Protez, Orto sırası korunur. */
export function takipSatirlari({ cerrahi, protez, orto } = {}) {
  const hepsi = [...cerrahiSatirlari(cerrahi || []), ...protezSatirlari(protez || []), ...ortoSatirlari(orto || [])];
  return [...hepsi.filter((s) => s.acil), ...hepsi.filter((s) => !s.acil)];
}

const ISO_TARIH = /^\d{4}-\d{2}-\d{2}$/;

/** Tarihsiz not sürekli, tarihli not o günden itibaren hatırlatılır. Tarihi gelenler (eskisi önce) üstte, sonra tarihsizler. */
export function hatirlatilanNotlar(notlar = [], todayIso = '') {
  const tarihli = (n) => ISO_TARIH.test(n.tarih || '');
  return [
    ...notlar.filter((n) => tarihli(n) && n.tarih <= todayIso).sort((a, b) => a.tarih.localeCompare(b.tarih)),
    ...notlar.filter((n) => !tarihli(n)),
  ];
}

// Doktor hesabının ana sayfası: hekim = { doktorId, hastalar } (hastalar: sorumlusu olduğu hastaların küçük harfli adları)
const benimSatirim = (hekim) => (x) => Boolean(hekim.doktorId) && x.doktorId === hekim.doktorId;
const benimHastam = (hekim, ad) => hekim.hastalar.has(kucuk(ad));
export const hastaAdKumesi = (adlar) => new Set(adlar.map(kucuk));

const HEKIM_LISTELERI = [
  'todayAppointments',
  'upcomingAppointments',
  'pendingLabs',
  'delayedLabs',
  'arrivedTodayLabs',
  'waitingPickupLabs',
  'readyInClinicLabs',
];

/** Günlük özetten hekimin kendi randevu ve lab işleri, kendi notları ile genel klinik notları, kendi hastalarının teklif kararları */
export function hekimeOzelOzet(ozet, hekim) {
  return {
    ...ozet,
    ...Object.fromEntries(HEKIM_LISTELERI.map((k) => [k, (ozet[k] || []).filter(benimSatirim(hekim))])),
    hatirlatilanNotlar: (ozet.hatirlatilanNotlar || []).filter((n) => !n.doktorId || benimSatirim(hekim)(n)),
    kararBekleyenHastalar: (ozet.kararBekleyenHastalar || []).filter((k) => benimHastam(hekim, k.hastaAdi)),
  };
}

/** Takiplerden hekimin sorumlusu olduğu hastalar ve kendi yaptığı işler (ameliyat, protez, orto kartı) */
export function hekimeOzelTakipler({ cerrahi, protez, orto }, hekim) {
  const benim = benimSatirim(hekim);
  return {
    cerrahi: (cerrahi || []).filter((i) => benimHastam(hekim, i.hasta) || i.ameliyatlar.some(benim)),
    protez: (protez || [])
      .map((h) => (benimHastam(hekim, h.hasta) ? h : { ...h, isler: h.isler.filter(benim) }))
      .filter((h) => h.isler.length > 0),
    orto: (orto || []).filter((i) => benimHastam(hekim, i.hasta) || benim(i)),
  };
}
