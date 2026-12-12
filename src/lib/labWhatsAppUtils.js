// Laboratuvara gönderilen günlük WhatsApp iş listesi (hem arayüz hem whatsapp-bridge kullanır).
// BAĞIMSIZ saf ESM: hiçbir dosyayı içe aktarmaz. whatsapp-bridge (Node) bu dosyayı doğrudan yükler;
// uzantısız içe aktarmalar (ör. labFlows -> './procedureCatalog') Node'da köprüyü çökertir.

// utils.js formatDisNoFdi'nin bağımsız kopyası: dişler FDI okuma sırasıyla
// (üst sağ 18→11, üst sol 21→28, alt sağ 48→41, alt sol 31→38; süt dişleri kendi kadranında)
function formatDisNoFdi(disNo) {
  const raw = String(disNo || '').trim();
  const teeth = [];
  const etiketler = [];
  raw
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((tok) => {
      const p = tok.split(/\s+/);
      const ok = p.every((x) => {
        if (!/^\d{2}$/.test(x)) return false;
        const q = Math.floor(Number(x) / 10);
        const i = Number(x) % 10;
        return i >= 1 && ((q >= 1 && q <= 4 && i <= 8) || (q >= 5 && q <= 8 && i <= 5));
      });
      if (ok) p.forEach((x) => teeth.push(Number(x)));
      else etiketler.push(tok);
    });
  if (teeth.length === 0) return raw;
  const konum = (n) => {
    const q = Math.floor(n / 10);
    const sut = q >= 5;
    const kadran = sut ? q - 4 : q;
    const poz = (n % 10) - (sut ? 0.5 : 0);
    // okuma sırası: kadran 1 (ters), 2, 4 (ters), 3
    const blok = { 1: 0, 2: 1, 4: 2, 3: 3 }[kadran];
    return blok * 100 + (kadran === 1 || kadran === 4 ? 10 - poz : poz);
  };
  const sirali = [...new Set(teeth)].sort((a, b) => konum(a) - konum(b));
  return [...etiketler, sirali.join(', ')].join(', ');
}

const LAB_TARIH_BELIRSIZ = 'Belirsiz';
const isLabTarihBelirsiz = (tarih) => tarih === LAB_TARIH_BELIRSIZ;
// labFlows.js'teki LAB_NOTE_TAG_RE ile aynı: lab notundaki sistem etiketlerini temizler.
const LAB_NOTE_TAG_RE = /\s*\[(?:LabBeklenen|HastaBilgilendirildi|SonrakiAsama|TeslimEdildi|OtoKayit|LabKarari)(?::[^\]]*)?\]/gi;
// labFlows.js'teki LAB_KARARI_ITEM ile aynı: RPT'de dönüş aşamasına lab karar verir.
const LAB_KARARI_ITEM = 'Aşama Belirsiz (Lab Kararı)';
const LAB_KARARI_TEXT = 'Revizyon – dönüş aşamasına siz karar veriniz';

function waitsLabDecision(rawNot) {
  const m = String(rawNot || '').match(/\[LabBeklenen:\s*([^\]]*)\]/i);
  return Boolean(m && m[1].split('|').some((s) => s.trim() === LAB_KARARI_ITEM));
}

function cleanLabNote(rawNot) {
  return String(rawNot || '')
    .replace(LAB_NOTE_TAG_RE, '')
    .replace(/\s*\n+\s*/g, ' ')
    .trim();
}

export const LAB_DIGEST_DEFAULTS = {
  aktif: false,
  saat: '09:00',
  // JS getDay(): 0 = Pazar ... 6 = Cumartesi. Varsayılan Pazartesi-Cumartesi.
  gunler: [1, 2, 3, 4, 5, 6],
};

export const LAB_DIGEST_WEEKDAYS = [
  { id: 1, short: 'Pzt' },
  { id: 2, short: 'Sal' },
  { id: 3, short: 'Çar' },
  { id: 4, short: 'Per' },
  { id: 5, short: 'Cum' },
  { id: 6, short: 'Cmt' },
  { id: 0, short: 'Paz' },
];

export const LAB_DIGEST_TUR_GUNLUK = 'lab_gunluk';
export const LAB_DIGEST_TUR_MANUEL = 'lab_manuel';
export const LAB_DIGEST_EMPTY_MESSAGE = 'Bu laba bildirilecek bekleyen iş yoktu; mesaj gönderilmedi.';

const TR_WEEKDAY_NAMES = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** baseLabs: arayüzde labFlows.LABS verilir; telefon kaydı olan diğer labler sona eklenir. */
export function getLabDigestLabNames(phones = {}, baseLabs = []) {
  const base = [...baseLabs];
  const extra = Object.keys(phones || {}).filter((k) => !base.includes(k));
  return [...base, ...extra];
}

export function normalizeLabDigestDays(raw) {
  if (!Array.isArray(raw)) return [...LAB_DIGEST_DEFAULTS.gunler];
  const days = [...new Set(raw.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))];
  return days.sort((a, b) => a - b);
}

export function normalizeLabPhones(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [lab, tel] of Object.entries(raw)) {
    const key = String(lab || '').trim();
    const val = String(tel ?? '').trim();
    if (key && val) out[key] = val;
  }
  return out;
}

function formatDateDots(iso) {
  const m = ISO_RE.exec(String(iso || ''));
  if (!m) return '';
  return `${m[3]}.${m[2]}.${m[1]}`;
}

function daysBetweenIso(fromIso, toIso) {
  const a = ISO_RE.exec(String(fromIso || ''));
  const b = ISO_RE.exec(String(toIso || ''));
  if (!a || !b) return null;
  const da = Date.UTC(+a[1], +a[2] - 1, +a[3]);
  const db = Date.UTC(+b[1], +b[2] - 1, +b[3]);
  return Math.round((db - da) / 86400000);
}

function weekdayName(iso) {
  const m = ISO_RE.exec(String(iso || ''));
  if (!m) return '';
  return TR_WEEKDAY_NAMES[new Date(+m[1], +m[2] - 1, +m[3]).getDay()];
}

/** Supabase satırını (snake_case) veya arayüz nesnesini (camelCase) ortak biçime çevirir. */
export function toLabDigestItem(row) {
  if (!row) return null;
  return {
    id: row.id,
    hasta: String(row.hasta || '').trim(),
    lab: String(row.lab || '').trim(),
    yon: row.yon || '',
    durum: row.durum || '',
    isAdi: String(row.isAdi ?? row.is_adi ?? '').trim(),
    protezTuru: String(row.protezTuru ?? row.protez_turu ?? '').trim(),
    disNo: String(row.disNo ?? row.dis_no ?? '').trim(),
    renk: String(row.renk || '').trim(),
    not: String(row.not ?? row.not_text ?? ''),
    tarih: String(row.tarih || ''),
    kaynakId: row.kaynakId ?? row.kaynak_id ?? null,
    doktorId: row.doktorId ?? row.doktor_id ?? null,
    createdAt: String(row.createdAt ?? row.created_at ?? ''),
    randevuSaati: String(row.randevuSaati ?? row.randevu_saati ?? ''),
    islemTarihi: String(row.islemTarihi || ''),
  };
}

const RANDEVU_HARIC_DURUMLAR = new Set(['İptal', 'Gelmedi']);

function labHastaKey(hasta) {
  return String(hasta || '').trim().toLocaleLowerCase('tr-TR');
}

/** Zaman damgasının yerel (klinik saatiyle) YYYY-MM-DD günü. */
function localIsoDay(ts) {
  const d = new Date(String(ts || ''));
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/**
 * Laba giden işin (giden) klinikteki işlem günü. Gönderim bekleyen işte tarih işlem günüdür;
 * laba verilmiş işte tarih veriliş günü olduğundan işlem günü kaydın oluştuğu gündür
 * (otomatik işler işlem tamamlanınca oluşur).
 */
function labIslemTarihi(row) {
  const tarih = String(row?.tarih || '');
  if (row?.durum === 'bekleniyor' && ISO_RE.test(tarih)) return tarih;
  return localIsoDay(row?.createdAt ?? row?.created_at);
}

/** Giden işlerin işlem günleri — o günlerin randevularını çekmek için. minDate verilirse daha eskiler atlanır. */
export function labAppointmentDates(rows = [], { minDate = '', onlyOpen = false } = {}) {
  const list = rows || [];
  const openSourceIds = new Set(
    list
      .filter((r) => r?.yon === 'gelen' && r?.durum === 'bekleniyor')
      .map((r) => r.kaynakId ?? r.kaynak_id)
      .filter(Boolean)
  );
  const dates = new Set();
  for (const r of list) {
    if (r?.yon !== 'giden') continue;
    if (onlyOpen && r.durum !== 'bekleniyor' && !openSourceIds.has(r.id)) continue;
    const day = labIslemTarihi(r);
    if (ISO_RE.test(day) && (!minDate || day >= minDate)) dates.add(day);
  }
  return [...dates].sort();
}

/**
 * Giden işlere işlem günü (islemTarihi) ve hastanın o gündeki (iptal/gelmedi olmayan) en erken
 * randevu saatini (randevuSaati) ekler. appointmentRows: randevular satırları
 * ({ hasta, tarih, baslangic_saati|baslangicSaati, durum }).
 */
export function attachLabAppointmentTimes(rows = [], appointmentRows = []) {
  const earliest = new Map();
  for (const a of appointmentRows || []) {
    if (RANDEVU_HARIC_DURUMLAR.has(String(a?.durum || '').trim())) continue;
    const saat = String(a?.baslangicSaati ?? a?.baslangic_saati ?? '').slice(0, 5);
    if (!saat) continue;
    const key = `${labHastaKey(a.hasta)}|${a.tarih}`;
    const prev = earliest.get(key);
    if (!prev || saat < prev) earliest.set(key, saat);
  }
  return (rows || []).map((r) => {
    if (r?.yon !== 'giden') return r;
    const islemTarihi = labIslemTarihi(r);
    const saat = earliest.get(`${labHastaKey(r.hasta)}|${islemTarihi}`) || '';
    return { ...r, islemTarihi, randevuSaati: saat };
  });
}

/**
 * Aynı güne düşen giden işlerin sırası: işlem günü, o günün randevu listesindeki saat
 * (randevusu olmayan iş o günün sonunda), sonra giriş sırası.
 */
export function compareLabByAppointment(a, b) {
  const ia = String(a?.islemTarihi || labIslemTarihi(a) || '9999-99-99');
  const ib = String(b?.islemTarihi || labIslemTarihi(b) || '9999-99-99');
  if (ia !== ib) return ia.localeCompare(ib);
  const sa = String(a?.randevuSaati ?? a?.randevu_saati ?? '') || '99:99';
  const sb = String(b?.randevuSaati ?? b?.randevu_saati ?? '') || '99:99';
  if (sa !== sb) return sa.localeCompare(sb);
  return String(a?.createdAt ?? a?.created_at ?? '').localeCompare(String(b?.createdAt ?? b?.created_at ?? ''));
}

/** Gönderim bekleyen / laba giden sırası: tarih eskiden yeniye; aynı gün randevu saatine göre. */
export function compareLabGidecek(a, b) {
  const ta = String(a?.tarih || '') || '9999-99-99';
  const tb = String(b?.tarih || '') || '9999-99-99';
  if (ta !== tb) return ta.localeCompare(tb);
  return compareLabByAppointment(a, b);
}

/**
 * Labdan beklenen sırası: laba veriliş günü eskiden yeniye; aynı gün, kaynak (giden) işin randevu
 * saatine göre. sourceOf(item) kaynak giden kaydı döner.
 */
export function compareLabBeklenen(a, b, sourceOf) {
  const srcA = sourceOf(a);
  const srcB = sourceOf(b);
  const da = String(srcA?.tarih || '') || '9999-99-99';
  const db = String(srcB?.tarih || '') || '9999-99-99';
  if (da !== db) return da.localeCompare(db);
  if (srcA && srcB && srcA !== srcB) {
    const c = compareLabByAppointment(srcA, srcB);
    if (c) return c;
  }
  return String(a?.createdAt ?? a?.created_at ?? '').localeCompare(String(b?.createdAt ?? b?.created_at ?? ''));
}

/**
 * Lab bazında "Gönderilmeyi Bekleyen" (giden/bekleniyor) ve "Labdan Beklenen" (gelen/bekleniyor) işleri ayırır.
 * @param items  toLabDigestItem biçiminde tüm lab kayıtları (kaynak kayıtlar dahil olabilir)
 * @returns Map<lab, { gidecek: [], beklenen: [] }>
 */
export function groupLabDigestItems(items = []) {
  const list = (items || []).map(toLabDigestItem).filter(Boolean);
  const byId = new Map(list.map((i) => [i.id, i]));
  const groups = new Map();
  const get = (lab) => {
    if (!groups.has(lab)) groups.set(lab, { gidecek: [], beklenen: [] });
    return groups.get(lab);
  };
  for (const item of list) {
    if (!item.lab || item.durum !== 'bekleniyor') continue;
    if (item.yon === 'giden') get(item.lab).gidecek.push(item);
    else if (item.yon === 'gelen') {
      const source = item.kaynakId ? byId.get(item.kaynakId) : null;
      get(item.lab).beklenen.push({ ...item, sentDate: source?.tarih || '' });
    }
  }
  const sourceOf = (item) => (item.kaynakId ? byId.get(item.kaynakId) : null);
  for (const g of groups.values()) {
    g.gidecek.sort(compareLabGidecek);
    g.beklenen.sort((a, b) => compareLabBeklenen(a, b, sourceOf));
  }
  return groups;
}

function itemDetailLine(item, doctorName, extra = []) {
  const parts = [];
  if (item.protezTuru) parts.push(item.protezTuru);
  if (item.disNo) parts.push(`Diş: ${formatDisNoFdi(item.disNo)}`);
  if (item.renk) parts.push(`Renk: ${item.renk}`);
  if (doctorName) parts.push(`Hekim: ${doctorName}`);
  parts.push(...extra);
  return parts.join(' • ');
}

/** "Osman Abi" -> "Merhaba Osman Bey"; "Ayşe Abla" -> "Merhaba Ayşe Hanım"; diğerleri -> "Merhaba". */
export function labGreeting(lab) {
  const words = String(lab || '').trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const title = words[words.length - 1].toLocaleLowerCase('tr-TR');
    const name = words.slice(0, -1).join(' ');
    if (title === 'abi' || title === 'bey') return `Merhaba ${name} Bey`;
    if (title === 'abla' || title === 'hanım') return `Merhaba ${name} Hanım`;
  }
  return 'Merhaba';
}

/**
 * Bir lab için WhatsApp mesaj metnini üretir. Hiç iş yoksa boş string döner.
 */
export function buildLabDigestMessage({
  lab,
  klinik = '',
  gidecek = [],
  beklenen = [],
  todayIso,
  doctorNameById = new Map(),
} = {}) {
  if (gidecek.length === 0 && beklenen.length === 0) return '';
  const doctorOf = (id) => (id && doctorNameById.get(id)) || '';
  const lines = [];
  const clinic = String(klinik || '').trim();
  const genericClinic = !clinic || clinic.toLocaleLowerCase('tr-TR') === 'kliniğimiz';
  const greeting = labGreeting(lab);
  lines.push(
    genericClinic ? `${greeting}, güncel iş listemiz:` : `${greeting}, *${clinic}* güncel iş listesi:`
  );
  lines.push(`📅 ${formatDateDots(todayIso)} ${weekdayName(todayIso)}`.trim());

  if (gidecek.length > 0) {
    lines.push('');
    lines.push(`📦 *Klinikte gönderilmeyi bekleyen işler (${gidecek.length})*`);
    gidecek.forEach((item, idx) => {
      lines.push(`${idx + 1}. *${item.hasta}* – ${item.isAdi}`);
      const extra = [];
      if (item.tarih && !isLabTarihBelirsiz(item.tarih) && formatDateDots(item.tarih)) {
        extra.push(`Hazırlık: ${formatDateDots(item.tarih)}`);
      }
      if (waitsLabDecision(item.not)) extra.push('Dönüş aşamasına siz karar veriniz');
      const detail = itemDetailLine(item, doctorOf(item.doktorId), extra);
      if (detail) lines.push(`   ${detail}`);
      const note = cleanLabNote(item.not);
      if (note) lines.push(`   Not: ${note}`);
    });
  }

  if (beklenen.length > 0) {
    lines.push('');
    lines.push(`⏳ *Sizden beklenen işler (${beklenen.length})*`);
    beklenen.forEach((item, idx) => {
      lines.push(`${idx + 1}. *${item.hasta}* – ${item.isAdi === LAB_KARARI_ITEM ? LAB_KARARI_TEXT : item.isAdi}`);
      const extra = [];
      if (item.sentDate && formatDateDots(item.sentDate)) {
        const days = daysBetweenIso(item.sentDate, todayIso);
        const ago = days === 0 ? ' (bugün)' : days > 0 ? ` (${days} gün)` : '';
        extra.push(`Veriliş: ${formatDateDots(item.sentDate)}${ago}`);
      }
      const detail = itemDetailLine(item, doctorOf(item.doktorId), extra);
      if (detail) lines.push(`   ${detail}`);
    });
  }

  lines.push('');
  lines.push('İyi çalışmalar.');
  return lines.join('\n');
}

export function labDigestLogTitle(lab) {
  return `Lab: ${lab}`;
}

/** "HH:MM" -> dakika; geçersizse fallback. */
export function labDigestTimeToMinutes(value, fallback = 9 * 60) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(value ?? '').trim());
  if (!m) return fallback;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return fallback;
  return h * 60 + mi;
}
