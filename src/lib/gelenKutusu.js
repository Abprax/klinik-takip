// WhatsApp gelen kutusunun kuralları: gruplama, zaman ve randevu metinleri, bildirim.
// Saf modüldür (veritabanı / React bağımlılığı yoktur).
import { normalizeTurkishPhoneToE164 } from './whatsappReminderUtils.js';

export const MESAJ_TURLERI = {
  foto: 'Fotoğraf',
  ses: 'Ses kaydı',
  video: 'Video',
  belge: 'Belge',
  konum: 'Konum',
  kisi: 'Kişi kartı',
  cikartma: 'Çıkartma',
  tepki: 'Tepki',
};

/** Hastanın birlikte bekleyen (ya da birlikte ilgilenilen) mesajları tek gruptur. Son mesajı yeni olan üstte. */
export function mesajGruplari(mesajlar = []) {
  const map = new Map();
  [...mesajlar]
    .sort((a, b) => a.gelisZamani.localeCompare(b.gelisZamani))
    .forEach((m) => {
      const key = `${m.hastaId}|${m.ilgilenildiAt}`;
      if (!map.has(key)) map.set(key, { ...m, key, mesajlar: [] });
      const g = map.get(key);
      g.mesajlar.push(m);
      g.sonZaman = m.gelisZamani;
      g.telefon = m.telefon;
    });
  return [...map.values()].sort((a, b) => b.sonZaman.localeCompare(a.sonZaman));
}

const iki = (n) => String(n).padStart(2, '0');

export function mesajZamani(iso, simdi = new Date()) {
  const d = new Date(iso);
  const saat = `${iki(d.getHours())}:${iki(d.getMinutes())}`;
  const gunBasi = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const fark = Math.round((gunBasi(simdi) - gunBasi(d)) / 86400000);
  if (fark <= 0) return saat;
  if (fark === 1) return `Dün ${saat}`;
  return `${iki(d.getDate())}.${iki(d.getMonth() + 1)} ${saat}`;
}

export function randevuMetni(randevu, todayIso, { hekim = true } = {}) {
  const [y, a, g] = todayIso.split('-').map(Number);
  const yarin = new Date(Date.UTC(y, a - 1, g + 1)).toISOString().slice(0, 10);
  const [, ay, gun] = randevu.tarih.split('-');
  const tarih = randevu.tarih === todayIso ? 'Bugün' : randevu.tarih === yarin ? 'Yarın' : `${gun}.${ay}`;
  return [`${tarih} ${randevu.saat}`.trim(), hekim && randevu.doktorAdi].filter(Boolean).join(' · ');
}

/** Aynı numarayı kullanan öteki hastaların adları */
export function numaraOrtaklari(telefon, hastalar, hastaId) {
  const ayni = (ham) => normalizeTurkishPhoneToE164(ham).normalized === telefon;
  return hastalar.filter((h) => h.id !== hastaId && (ayni(h.telefon) || ayni(h.telefon2))).map((h) => h.hastaAdi);
}

/** Ekranı bekleyen hastalar da görebilir: bildirimde mesajın içeriği yazılmaz. */
export function yeniMesajBildirimi(mesajlar) {
  const hastalar = [...new Map(mesajlar.map((m) => [m.hastaId, m.hasta])).values()];
  return hastalar.length === 1
    ? `${hastalar[0]} WhatsApp'tan mesaj gönderdi`
    : `${hastalar.length} hastadan yeni WhatsApp mesajı var`;
}
