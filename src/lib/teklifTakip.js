// Teklif (fiyat verilmiş, karar bekleyen) hasta takibi.
// Veri, DB şeması değiştirilmeden hastalar.not_text içinde gizli bir etiketle saklanır:
//   [TeklifTakip:{"durum":"bekliyor",...}]
// Kullanıcıya görünen hasta notu (cleanNote) etiketten arındırılmış hâlidir.

export const TEKLIF_TAKIP_TUR = 'teklif_takip';

export const TEKLIF_DURUMLARI = ['bekliyor', 'kabul', 'red'];

export const DEFAULT_TEKLIF_WP_TEMPLATE =
  'Merhaba {hasta}, {klinik} olarak planladığımız tedavinizle ilgili sormak istediğiniz bir konu olursa memnuniyetle yardımcı olmak isteriz. Uygun olduğunuzda bize dönüş yapabilirsiniz. Sağlıklı günler dileriz.';

const TAG_RE = /\s*\[TeklifTakip:(\{[^\n]*?\})\]\s*/g;
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const HABER_TIPLERI = ['wp_oto', 'wp_manuel', 'arama'];

function isoOrEmpty(value) {
  const v = String(value ?? '').trim();
  return ISO_RE.test(v) ? v : '';
}

/** Ham nesneyi güvenli teklif nesnesine çevirir; durum yoksa null döner. */
export function normalizeTeklif(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const durum = TEKLIF_DURUMLARI.includes(raw.durum) ? raw.durum : null;
  if (!durum) return null;
  const sonHaberTipi = HABER_TIPLERI.includes(raw.sonHaberTipi) ? raw.sonHaberTipi : '';
  return {
    durum,
    teklifTarihi: isoOrEmpty(raw.teklifTarihi),
    kararTarihi: isoOrEmpty(raw.kararTarihi),
    redNedeni: String(raw.redNedeni ?? '').replace(/[[\]\n]/g, ' ').trim().slice(0, 200),
    sonHaberTarihi: isoOrEmpty(raw.sonHaberTarihi),
    sonHaberTipi,
    sonHaberNotu: String(raw.sonHaberNotu ?? '').replace(/[[\]\n]/g, ' ').trim().slice(0, 200),
    haberSayisi: Math.max(0, Math.floor(Number(raw.haberSayisi) || 0)),
  };
}

/** not_text → { cleanNote, teklif } */
export function parseTeklifTakip(notText) {
  const text = String(notText ?? '');
  if (!text.includes('[TeklifTakip:')) return { cleanNote: text.trim(), teklif: null };
  let teklif = null;
  const cleanNote = text
    .replace(TAG_RE, (_m, json) => {
      try {
        const parsed = normalizeTeklif(JSON.parse(json));
        if (parsed) teklif = parsed;
      } catch {
        // bozuk etiket yok sayılır
      }
      return ' ';
    })
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return { cleanNote, teklif };
}

/** Temiz not + teklif → not_text. teklif null ise etiket yazılmaz. */
export function buildNoteWithTeklifTakip(cleanNote, teklif) {
  // Not içinde (eski/çift) etiket kaldıysa temizlenir.
  const base = parseTeklifTakip(cleanNote).cleanNote;
  const norm = normalizeTeklif(teklif);
  if (!norm) return base;
  const tag = `[TeklifTakip:${JSON.stringify(norm)}]`;
  return base ? `${base} ${tag}` : tag;
}

function isoToUtcDays(iso) {
  const v = String(iso ?? '').trim();
  if (!ISO_RE.test(v)) return null;
  const [y, m, d] = v.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

/** Teklif tarihinden bugüne geçen gün sayısı (>= 0). */
export function teklifGunFarki(teklifTarihi, todayIso) {
  const a = isoToUtcDays(teklifTarihi);
  const b = isoToUtcDays(todayIso);
  if (a == null || b == null) return 0;
  return Math.max(0, b - a);
}

/** Son `gun` gün içinde (bugün dahil) haber verildiyse true. */
export function sonHaberYakinMi(teklif, todayIso, gun = 3) {
  const a = isoToUtcDays(teklif?.sonHaberTarihi);
  const b = isoToUtcDays(todayIso);
  if (a == null || b == null) return false;
  return b - a >= 0 && b - a < gun;
}

export const HABER_TIPI_ETIKET = {
  wp_oto: 'WP',
  wp_manuel: 'WP (manuel)',
  arama: 'Arandı',
};

export function renderTeklifWpMessage(template, { hasta, klinik } = {}) {
  return String(template ?? '')
    .replace(/\{hasta\}/g, String(hasta ?? '').trim())
    .replace(/\{klinik\}/g, String(klinik ?? '').trim() || 'kliniğimiz')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function buildWaMeUrl(phoneE164, text) {
  const phone = String(phoneE164 ?? '').replace(/\D/g, '');
  if (!/^\d{10,15}$/.test(phone)) return '';
  return `https://wa.me/${phone}?text=${encodeURIComponent(String(text ?? ''))}`;
}

/** Gün sayısına göre rozet sınıfı: 0–5 amber, 6–14 turuncu, 15+ kırmızı. */
export function teklifGunRenk(gun) {
  if (gun >= 15) return 'bg-red-100 text-red-700 border-red-200';
  if (gun >= 6) return 'bg-orange-100 text-orange-700 border-orange-200';
  return 'bg-amber-100 text-amber-800 border-amber-200';
}

/** "GG.AA.YYYY" */
export function isoToTr(iso) {
  const v = String(iso ?? '').trim();
  if (!ISO_RE.test(v)) return '';
  const [y, m, d] = v.split('-');
  return `${d}.${m}.${y}`;
}

export function sonHaberMetni(teklif) {
  if (!teklif?.sonHaberTarihi) return 'Henüz haber verilmedi';
  const tip = HABER_TIPI_ETIKET[teklif.sonHaberTipi] || 'Haber verildi';
  return `${isoToTr(teklif.sonHaberTarihi)} · ${tip}`;
}

const kurus = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** Elle yazılan fiyatı okur: "37.000", "37 000 ₺", "37000,50" → sayı. Okunamazsa 0. */
export function fiyatOku(metin) {
  let v = String(metin ?? '').replace(/[\s₺]/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d*)?$/.test(v)) v = v.replace(/\./g, '');
  const n = Number(v.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? kurus(n) : 0;
}

/** Plan panelindeki fiyat şeridi görünür mü? Görünürse karar düğmeleri ödeme kartında tekrarlanmaz. */
export function teklifSeridiGorunur(teklifFiyat, plans = []) {
  return Boolean(teklifFiyat) || plans.some((p) => p.durum === 'Planlandı' || p.durum === 'Onaylandı');
}

/** Listeye göre indirim { tutar, yuzde }; liste yoksa ya da fiyat listeden düşük değilse null. */
export function indirimHesapla(liste, fiyat) {
  const tutar = kurus(kurus(liste) - kurus(fiyat));
  if (!(kurus(liste) > 0) || !(kurus(fiyat) > 0) || tutar < 1) return null;
  return { tutar, yuzde: (tutar / kurus(liste)) * 100 };
}

/**
 * Hastaya verilen fiyatın plan ve ödeme kartı karşısındaki durumu.
 *  teklifFiyat: { fiyat, listeToplami, kartToplami, odemeId } (hasta kartından) | null
 *  guncelListe: planın bugünkü liste toplamı
 *  kartSatirlari: hastanın kendi ödeme kartı satırları
 * Kabul / redden sonra liste, fiyatın verildiği andaki listedir: tamamlanan kalemler indirimi değiştirmez.
 */
export function teklifFiyatOzeti({ teklif = null, teklifFiyat = null, guncelListe = 0, kartSatirlari = [] } = {}) {
  const durum = teklif?.durum || '';
  const fiyat = kurus(teklifFiyat?.fiyat);
  const guncel = kurus(guncelListe);
  const verilen = kurus(teklifFiyat?.listeToplami);
  const kararVerildi = durum === 'kabul' || durum === 'red';
  const liste = fiyat > 0 && kararVerildi ? verilen : guncel;
  const genel = kartSatirlari.filter((p) => !p.ortoTur);
  const kartArtisi = kurus(genel.reduce((t, p) => t + (Number(p.toplamTutar) || 0), 0) - kurus(teklifFiyat?.kartToplami));
  const satirVar = Boolean(teklifFiyat?.odemeId) && genel.some((p) => p.id === teklifFiyat.odemeId);
  return {
    durum,
    fiyat,
    liste,
    indirim: indirimHesapla(liste, fiyat),
    planDegisti: durum === 'bekliyor' && fiyat > 0 && Math.abs(guncel - verilen) >= 1,
    kartaIslenmedi: durum === 'kabul' && fiyat > 0 && !satirVar && kartArtisi < fiyat,
  };
}
