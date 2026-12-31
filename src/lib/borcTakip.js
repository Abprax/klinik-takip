// Borçlar sayfası: borçlu hesapların tek listesi, süzgeçleri, sıralaması ve zaman çizgisi.
// Saf modüldür (veritabanı / React bağımlılığı yoktur).
import { roundMoney } from './money.js';
import { gunFarki } from './orto.js';
import { normalizeTurkishPhoneToE164, pickReminderPhoneRaw } from './whatsappReminderUtils.js';

export const ODEME_MESAJ_TUR = 'odeme';
export const ODEME_ARAMA_TUR = 'odeme_arama';
/** Son mesajın üstünden bu kadar gün geçmeden toplu gönderime alınmaz. */
export const MESAJ_BEKLEME_GUN = 7;

// Numara bir yakınına ait olabilir: mesajda borç tutarı yazmaz.
export const DEFAULT_ODEME_MESAJI =
  'Merhaba {hasta}, {klinik} olarak tedavi ödemenizle ilgili nazikçe hatırlatma yapmak istedik. Bilgi almak veya uygun bir ödeme günü belirlemek için bize bu numaradan dönüş yapabilirsiniz. Sağlıklı günler dileriz.';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const key = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');

/** Zaman damgasını yerel güne çevirir ("2026-12-25T22:30Z" gece yarısını geçtiyse 26'sıdır). */
export function yerelGun(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function renderOdemeMesaji(template, { hasta, klinik } = {}) {
  const degerler = { hasta: String(hasta ?? '').trim(), klinik: String(klinik ?? '').trim() || 'kliniğimiz' };
  return String(template ?? '')
    .replace(/\{(hasta|klinik)\}/g, (_, k) => degerler[k])
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/** Hesabın mesaj gidecek numarası: geçerli numarası olan ilk üye. Yoksa numara ilk üyeye kaydedilir. */
function hesapTelefonu(uyeler) {
  for (const u of uyeler) {
    const pick = pickReminderPhoneRaw({
      telefon: u.telefon,
      telefon2: u.telefon2,
      hatirlatma_iletisim: u.hatirlatmaIletisim === true,
    });
    const info = normalizeTurkishPhoneToE164(pick.raw);
    if (info.valid) {
      return { gecerli: true, raw: pick.raw, normalized: info.normalized, display: info.display, sahip: u.hastaAdi, iletisim: pick.iletisim };
    }
  }
  return { gecerli: false, raw: uyeler[0]?.telefon || '', normalized: '', display: '', sahip: uyeler[0]?.hastaAdi || '', iletisim: false };
}

const iletisimZamani = (l) => l.gonderimZamani || l.createdAt || '';

/** Ödeme mesajı / arama kayıtlarından hesabın iletişim durumu. */
export function iletisimDurumu(loglar, todayIso) {
  const sirali = [...loglar].sort((a, b) => iletisimZamani(b).localeCompare(iletisimZamani(a)));
  const ozet = (l) => {
    if (!l) return null;
    const tarih = yerelGun(iletisimZamani(l));
    return { id: l.id, tarih, gun: gunFarki(tarih, todayIso), arama: l.tur === ODEME_ARAMA_TUR, manuel: l.kanal === 'manuel' };
  };
  const mesajlar = sirali.filter((l) => l.tur === ODEME_MESAJ_TUR);
  const giden = mesajlar.find((l) => l.durum === 'gonderildi');
  const sirada = mesajlar.find((l) => l.durum === 'bekliyor' || l.durum === 'gonderiliyor');
  // Hata, yalnızca ondan sonra ulaşılamadıysa gösterilir ('iptal' = kullanıcı çıkardı ya da hasta ödedi)
  const hata = mesajlar.find((l) => l.durum === 'hata' || l.durum === 'atlandi');
  const son = sirali.find((l) => l.durum === 'gonderildi');
  return {
    son: ozet(son),
    sonMesaj: ozet(giden),
    sirada: sirada ? { id: sirada.id, gonderiliyor: sirada.durum === 'gonderiliyor' } : null,
    hata: hata && !sirada && (!son || iletisimZamani(hata) > iletisimZamani(son)) ? { id: hata.id, mesaj: hata.hataMesaji || '' } : null,
  };
}

/** Toplu gönderime neden alınamadığı; alınabiliyorsa boş metin. */
export function secilemezNedeni(hesap) {
  if (!hesap.telefon.gecerli) return 'Telefon numarası yok';
  if (hesap.iletisim.sirada) return 'Sırada bekleyen mesaj var';
  const gun = hesap.iletisim.sonMesaj?.gun;
  if (gun !== null && gun !== undefined && gun < MESAJ_BEKLEME_GUN) return `Son ${MESAJ_BEKLEME_GUN} günde mesaj gönderildi`;
  return '';
}

/**
 * Hasta listesinden (getPatientsOverview) borçlu hesapları çıkarır; ortak hesap tek satırdır.
 *  loglar: ödeme mesajı ve arama kayıtları (mapWaLogRow biçimi)
 */
export function buildBorcHesaplari({ patients = [], loglar = [], todayIso }) {
  const ayBasi = `${todayIso.slice(0, 7)}-01`;
  const uyelerByHesap = new Map();
  patients.forEach((p) => {
    if (!(p.bakiye > 0)) return;
    const k = p.ortakHesap || key(p.hastaAdi);
    if (!uyelerByHesap.has(k)) uyelerByHesap.set(k, []);
    uyelerByHesap.get(k).push(p);
  });
  const logByAd = new Map();
  loglar.forEach((l) => {
    const k = key(l.hasta);
    if (!logByAd.has(k)) logByAd.set(k, []);
    logByAd.get(k).push(l);
  });

  return [...uyelerByHesap.entries()].map(([id, liste]) => {
    const uyeler = [...liste].sort((a, b) => a.hastaAdi.localeCompare(b.hastaAdi, 'tr-TR'));
    const { odemeTakip: takip, bakiye, toplamTutar, toplamOdenen } = uyeler[0];
    const odemeler = uyeler.flatMap((u) => (u.odemeHareketleri || []).map((o) => ({ ...o, hasta: u.hastaAdi, gun: odemeGunu(o) })));
    const sozler = uyeler.flatMap((u) => (u.odemeSozleri || []).map((s) => ({ ...s, hasta: u.hastaAdi })));
    const hesapLoglari = uyeler.flatMap((u) => logByAd.get(key(u.hastaAdi)) || []);
    const buAyOdenen = roundMoney(
      odemeler.filter((o) => !o.devir && o.gun >= ayBasi).reduce((t, o) => t + o.tutar, 0)
    );
    const hesap = {
      id,
      ad: uyeler.map((u) => u.hastaAdi).join(' + '),
      uyeler: uyeler.map((u) => ({ id: u.id, hastaAdi: u.hastaAdi })),
      telefon: hesapTelefonu(uyeler),
      kalan: bakiye,
      toplam: toplamTutar,
      odenen: toplamOdenen,
      takip,
      soz: takip.soz,
      sonOdeme: odemeler.filter((o) => !o.devir).sort((a, b) => b.gun.localeCompare(a.gun))[0] || null,
      buAyOdenen,
      buAyOdemedi: buAyOdenen <= 0,
      yeni: Boolean(takip.borcTarihi) && takip.borcTarihi >= ayBasi,
      iletisim: iletisimDurumu(hesapLoglari, todayIso),
      odemeler,
      sozler,
      loglar: hesapLoglari,
    };
    return { ...hesap, secilemez: secilemezNedeni(hesap) };
  });
}

const odemeGunu = (o) => (ISO.test(o.tarihBitis || '') && o.tarihBitis > (o.tarih || '') ? o.tarihBitis : o.tarih || '');

export const BORC_SUZGECLERI = [
  { id: 'tumu', label: 'Tümü', test: () => true, bos: 'Borcu olan hasta yok.' },
  { id: 'buay', label: 'Bu ay ödemeyen', test: (h) => h.buAyOdemedi, bos: 'Bu ay ödeme yapmayan borçlu hesap yok.' },
  { id: 'soz', label: 'Söz günü geçen', test: (h) => Boolean(h.soz?.gecti), bos: 'Söz günü geçen hesap yok.' },
  {
    id: 'mesajsiz',
    label: 'Mesaj atılmamış',
    test: (h) => !h.iletisim.sonMesaj && !h.iletisim.sirada,
    bos: 'Mesaj atılmamış borçlu hesap yok.',
  },
  { id: 'telefonsuz', label: 'Telefonsuz', test: (h) => !h.telefon.gecerli, bos: 'Tüm borçlu hesapların telefon numarası kayıtlı.' },
];

const SIRALAMA = {
  borc: (a, b) => b.kalan - a.kalan,
  // Tarihi bilinmeyen borç en eski sayılır
  sure: (a, b) => (b.takip.gecenGun ?? Infinity) - (a.takip.gecenGun ?? Infinity) || 0,
  // Hiç mesaj almayanlar en üstte
  mesaj: (a, b) => (a.iletisim.sonMesaj?.tarih || '').localeCompare(b.iletisim.sonMesaj?.tarih || ''),
};

/** Söz günü geçen hesaplar her sıralamada en üsttedir. */
export function siralaHesaplar(hesaplar, siralama = 'borc') {
  const kural = SIRALAMA[siralama] || SIRALAMA.borc;
  return [...hesaplar].sort(
    (a, b) =>
      Number(Boolean(b.soz?.gecti)) - Number(Boolean(a.soz?.gecti)) ||
      kural(a, b) ||
      b.kalan - a.kalan ||
      a.ad.localeCompare(b.ad, 'tr-TR')
  );
}

/**
 * Hastanın Borçlar listesindeki hesabı (ortak hesapta bütün üyelerle); borcu yoksa null.
 * Ödeme kartı sözü buradan okur ve aynı üyeye kaydeder; böylece iki ekran hep aynı sözü gösterir.
 */
export function hastaninBorcHesabi(patients, hastaAdi, todayIso) {
  const hasta = patients.find((p) => key(p.hastaAdi) === key(hastaAdi));
  if (!hasta) return null;
  const uyeler = hasta.ortakHesap ? patients.filter((p) => p.ortakHesap === hasta.ortakHesap) : [hasta];
  return buildBorcHesaplari({ patients: uyeler, todayIso })[0] || null;
}

/** Ödeme, mesaj, arama ve sözler tek listede; en yeni üstte. */
export function zamanCizgisi(hesap) {
  const acikSozId = hesap.soz?.id;
  const sonSoz = [...hesap.sozler].sort((a, b) => b.verilis.localeCompare(a.verilis) || b.tarih.localeCompare(a.tarih))[0];
  const sozDurumu = (s) => {
    if (s.id === acikSozId) return hesap.soz.gecti ? 'gecti' : 'aktif';
    return s.id === sonSoz?.id ? 'tutuldu' : 'ertelendi';
  };
  return [
    ...hesap.odemeler.map((o) => ({
      id: `odeme-${o.id}`, tip: 'odeme', gun: o.gun, zaman: o.gun,
      tutar: o.tutar, yontem: o.yontem || '', devir: o.devir, hasta: o.hasta,
    })),
    ...hesap.loglar
      .filter((l) => l.durum !== 'iptal')
      .map((l) => ({
        id: `log-${l.id}`, logId: l.id, tip: l.tur === ODEME_ARAMA_TUR ? 'arama' : 'mesaj',
        gun: yerelGun(iletisimZamani(l)), zaman: iletisimZamani(l), durum: l.durum,
        manuel: l.kanal === 'manuel', metin: l.mesajMetni || '', hata: l.hataMesaji || '',
      })),
    ...hesap.sozler.map((s) => ({
      id: `soz-${s.id}`, tip: 'soz', gun: s.verilis, zaman: s.verilis, hedef: s.tarih, durum: sozDurumu(s), metin: s.not || '',
    })),
  ].sort((a, b) => b.gun.localeCompare(a.gun) || b.zaman.localeCompare(a.zaman) || b.id.localeCompare(a.id));
}
