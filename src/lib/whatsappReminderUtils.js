// WhatsApp randevu hatırlatma yardımcıları.
// Hem tarayıcı (React) hem Node.js (whatsapp-bridge) tarafından ortak kullanılır.
// Saf ESM modülüdür: harici bağımlılık yoktur.

export const DEFAULT_REMINDER_TEMPLATES = [
  'Merhaba {hasta}, {klinik} olarak {tarih} günü saat {saat} için planlanan randevunuzu ({doktor}) hatırlatmak isteriz. Değişiklik veya iptal isterseniz bu mesaja yanıt verebilirsiniz. Sağlıklı günler dileriz.',
  'Sayın {hasta}, {klinik} tarafından {tarih} günü saat {saat} için {doktor} ile planlanmış randevunuzu hatırlatmak isteriz. Randevunuzda bir değişiklik veya iptal olursa lütfen bu mesajı yanıtlayınız. Sağlıklı günler dileriz.',
  'İyi günler {hasta}, {klinik} randevunuz {tarih} günü saat {saat} olarak görünüyor ({doktor}). Gelemeyecekseniz ya da saati değiştirmek isterseniz bu mesajdan haber verebilirsiniz. Görüşmek üzere.',
  'Merhaba {hasta},\n{klinik} randevu hatırlatması:\nTarih: {tarih}\nSaat: {saat}\nHekim: {doktor}\nDeğişiklik veya iptal için bu mesajı yanıtlayabilirsiniz. Sağlıklı günler dileriz.',
];

export const DEFAULT_REMINDER_SETTINGS = {
  aktif: false,
  kanal: 'baileys',
  klinikAdi: 'Kliniğimiz',
  oncekiSaat: 24,
  gonderimBaslangicSaati: '09:00',
  gonderimBitisSaati: '20:30',
  gunlukLimit: 20,
  minAralikSn: 60,
  maxAralikSn: 180,
  sablonlar: DEFAULT_REMINDER_TEMPLATES,
};

const TR_MONTHS = [
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
  'Haziran',
  'Temmuz',
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
];
const TR_WEEKDAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

function invalidPhone(raw, reason) {
  return { valid: false, normalized: '', jid: '', display: String(raw ?? '').trim(), reason };
}

function validPhone(normalized) {
  const isTr = /^90\d{10}$/.test(normalized);
  const display = isTr
    ? `+90 ${normalized.slice(2, 5)} ${normalized.slice(5, 8)} ${normalized.slice(8, 10)} ${normalized.slice(10, 12)}`
    : `+${normalized}`;
  return {
    valid: true,
    normalized,
    jid: `${normalized}@s.whatsapp.net`,
    display,
    reason: '',
  };
}

// Türkiye cep numarası: 5 ile başlayan 10 hane (ulusal biçim).
function trMobileFromNational(ten, raw) {
  if (!/^\d{10}$/.test(ten)) {
    return invalidPhone(raw, 'Telefon numarası eksik veya fazla hane içeriyor.');
  }
  if (ten[0] !== '5') {
    return invalidPhone(raw, 'Sabit hat veya cep telefonu olmayan numara; WhatsApp mesajı gönderilemez.');
  }
  return validPhone(`90${ten}`);
}

export function normalizeTurkishPhoneToE164(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return invalidPhone(raw, 'Telefon numarası boş.');

  const hasPlus = text.startsWith('+');
  let digits = text.replace(/\D/g, '');
  if (!digits) return invalidPhone(raw, 'Telefon numarası rakam içermiyor.');

  let international = hasPlus;
  if (digits.startsWith('00')) {
    international = true;
    digits = digits.slice(2);
  }

  if (international) {
    if (digits.startsWith('90')) {
      if (digits.length !== 12) {
        return invalidPhone(raw, 'Türkiye numarası 10 haneli olmalıdır (ör. +90 5XX XXX XX XX).');
      }
      if (digits[2] !== '5') {
        return invalidPhone(raw, 'Sabit hat veya cep telefonu olmayan numara; WhatsApp mesajı gönderilemez.');
      }
      return validPhone(digits);
    }
    if (digits.length < 10 || digits.length > 15 || digits[0] === '0') {
      return invalidPhone(raw, 'Uluslararası numara geçersiz (10-15 haneli olmalıdır).');
    }
    return validPhone(digits);
  }

  if (digits.length === 11 && digits[0] === '0') return trMobileFromNational(digits.slice(1), raw);
  if (digits.length === 10) return trMobileFromNational(digits, raw);
  if (digits.length === 12 && digits.startsWith('90')) return trMobileFromNational(digits.slice(2), raw);

  return invalidPhone(raw, 'Telefon numarası biçimi tanınmadı (ör. 05XX XXX XX XX).');
}

// Hatırlatmanın gideceği numara (hastalar satırı: telefon, telefon2, hatirlatma_iletisim).
// İletişim kişisi seçiliyse ve numarası geçerliyse ona; değilse hastaya. Hastanın geçerli
// cep numarası yoksa iletişim kişisinin numarası yedek olarak kullanılır.
export function pickReminderPhoneRaw(row) {
  const own = String(row?.telefon || '').trim();
  const contact = String(row?.telefon2 || '').trim();
  const contactValid = contact && normalizeTurkishPhoneToE164(contact).valid;
  if (contactValid && row?.hatirlatma_iletisim === true) return { raw: contact, iletisim: true };
  if (own && normalizeTurkishPhoneToE164(own).valid) return { raw: own, iletisim: false };
  if (contactValid) return { raw: contact, iletisim: true };
  return { raw: own, iletisim: false };
}

// Ulusal biçim: 0XXX XXX XX XX (4-3-2-2). Sonda asla fazladan boşluk bırakmaz.
function groupTurkishNational(digits) {
  const d = digits.slice(0, 11);
  return [d.slice(0, 4), d.slice(4, 7), d.slice(7, 9), d.slice(9, 11)].filter(Boolean).join(' ');
}

// "90" sonrası kalan rakamlardan ulusal biçim üretir (varsa fazladan baştaki 0 atılır).
function nationalFromTrRest(rest) {
  const clean = rest.startsWith('0') ? rest.slice(1) : rest;
  return groupTurkishNational(`0${clean}`);
}

// Kullanıcı yazarken/yapıştırırken telefon girişini düzenli gösterir.
export function formatTurkishPhoneInput(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return '';

  const digits = text.replace(/\D/g, '');

  if (text.startsWith('+')) {
    if (!digits) return '+';
    if (digits.startsWith('90')) {
      const rest = digits.slice(2);
      if (!rest) return `+${digits}`; // "+9", "+90": kullanıcıyı bölme
      return nationalFromTrRest(rest);
    }
    return `+${digits.slice(0, 15)}`;
  }

  if (!digits) return '';

  if (digits.startsWith('00')) {
    const rest = digits.slice(2);
    if (!rest) return '00'; // henüz sadece "00"
    if (rest.startsWith('90')) {
      const trRest = rest.slice(2);
      if (!trRest) return '+90';
      return nationalFromTrRest(trRest);
    }
    return `+${rest.slice(0, 15)}`;
  }

  if (digits.length === 12 && digits.startsWith('905')) {
    return groupTurkishNational(`0${digits.slice(2)}`);
  }
  if (digits.startsWith('5')) return groupTurkishNational(`0${digits}`);
  if (digits.startsWith('0')) return groupTurkishNational(digits);

  // Tanınmayan başlangıç: gruplamadan olduğu gibi (en fazla 11 rakam) bırak.
  return digits.slice(0, 11);
}

function parseIsoDateParts(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate ?? '').trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const probe = new Date(Date.UTC(y, mo - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) {
    return null;
  }
  return { y, mo, d, weekday: probe.getUTCDay() };
}

export function formatTurkishAppointmentDate(isoDate) {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return isoDate || '';
  return `${parts.d} ${TR_MONTHS[parts.mo - 1]} ${TR_WEEKDAYS[parts.weekday]}`;
}

function cleanupRenderedText(text) {
  return text
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([,.!?;:])/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function renderReminderMessage(template, { hasta, tarih, saat, doktor, klinik } = {}) {
  let text = String(template ?? '');
  const doctor = String(doktor ?? '').trim();

  if (!doctor) {
    text = text
      // "Hekim: {doktor}" gibi yalnızca etiket + doktor içeren satır
      .replace(/(^|\n)[^\n{]*:[ \t]*\{doktor\}[ \t]*(?=\n|$)/g, '')
      // " ({doktor})"
      .replace(/[ \t]*\([ \t]*\{doktor\}[ \t]*\)/g, '')
      // "{doktor} ile "
      .replace(/\{doktor\}[ \t]+ile[ \t]*/g, '')
      .replace(/\{doktor\}/g, '');
  }

  const values = {
    hasta: String(hasta ?? '').trim(),
    tarih: formatTurkishAppointmentDate(tarih),
    saat: String(saat ?? '').trim(),
    doktor: doctor,
    klinik: String(klinik ?? '').trim(),
  };
  text = text.replace(/\{(hasta|tarih|saat|doktor|klinik)\}/g, (_, key) => values[key]);

  return cleanupRenderedText(text);
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pickTemplateForAppointment(templates, seedKey = '') {
  let list = Array.isArray(templates)
    ? templates.filter((t) => typeof t === 'string' && t.trim())
    : [];
  if (list.length === 0) list = DEFAULT_REMINDER_TEMPLATES;
  const seed = String(seedKey ?? '');
  const idx = seed ? hashString(seed) % list.length : Math.floor(Math.random() * list.length);
  return list[idx];
}

export function buildWaMeUrl(normalizedPhone, messageText) {
  const phone = String(normalizedPhone ?? '').trim();
  if (!/^\d{10,15}$/.test(phone)) return '';
  return `https://wa.me/${phone}?text=${encodeURIComponent(String(messageText ?? ''))}`;
}

export function parseAppointmentDateTimeLocal(tarih, baslangicSaati) {
  const dm = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(tarih ?? '').trim());
  const tm = /^(\d{1,2}):(\d{2})/.exec(String(baslangicSaati ?? '').trim());
  if (!dm || !tm) return null;
  const [y, mo, d] = [Number(dm[1]), Number(dm[2]), Number(dm[3])];
  const [h, mi] = [Number(tm[1]), Number(tm[2])];
  if (h > 23 || mi > 59) return null;
  const date = new Date(y, mo - 1, d, h, mi, 0, 0);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== y ||
    date.getMonth() !== mo - 1 ||
    date.getDate() !== d
  ) {
    return null;
  }
  return date;
}

function hhmmToMinutes(value, fallback) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(value ?? '').trim());
  if (!m) return fallback;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return fallback;
  return h * 60 + mi;
}

export function isWithinSendWindow(nowDate, startHHMM = '09:00', endHHMM = '20:30') {
  const now = nowDate instanceof Date && !Number.isNaN(nowDate.getTime()) ? nowDate : new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const start = hhmmToMinutes(startHHMM, 9 * 60);
  const end = hhmmToMinutes(endHHMM, 20 * 60 + 30);
  if (start <= end) return cur >= start && cur <= end;
  // Gece yarısını aşan pencere (ör. 22:00 - 06:00)
  return cur >= start || cur <= end;
}

export function computeReminderWindow(tarih, baslangicSaati, oncekiSaat = 24, nowDate = new Date()) {
  const apptDate = parseAppointmentDateTimeLocal(tarih, baslangicSaati);
  if (!apptDate) {
    return { apptDate: null, triggerDate: null, isPast: true, isTooClose: true, isEligible: false };
  }
  const hours = Number(oncekiSaat);
  const lead = Number.isFinite(hours) && hours > 0 ? hours : 24;
  const triggerDate = new Date(apptDate.getTime() - lead * 60 * 60 * 1000);
  const isPast = apptDate.getTime() <= nowDate.getTime();
  const isTooClose = apptDate.getTime() - nowDate.getTime() < 60 * 60 * 1000;
  const isEligible = !isPast && !isTooClose && nowDate.getTime() >= triggerDate.getTime();
  return { apptDate, triggerDate, isPast, isTooClose, isEligible };
}

export function isBridgeOnline(kopruDurumu, kopruSonGorulme, nowMs = Date.now(), maxStaleMs = 3 * 60 * 1000) {
  if (kopruDurumu !== 'bagli' || !kopruSonGorulme) return false;
  const ts = kopruSonGorulme instanceof Date ? kopruSonGorulme.getTime() : new Date(kopruSonGorulme).getTime();
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts <= maxStaleMs;
}
