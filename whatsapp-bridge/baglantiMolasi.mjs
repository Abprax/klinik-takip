// WhatsApp hesabı geçici engellediğinde (402) veya bağlantıyı reddettiğinde (403) köprü mola verir;
// hemen yeniden denemek engeli uzatabilir. Mola dosyada tutulur: köprü yeniden başlasa da sürer.

import fs from 'node:fs';

const SAAT_MS = 60 * 60 * 1000;

/** Bağlantı kapanma koduna göre molanın biteceği an (ms); mola gerekmiyorsa 0. */
export function molaBitisi(statusCode, data, now = Date.now()) {
  if (statusCode === 402) {
    const saniye = Number(data?.expire);
    return now + (saniye > 0 ? saniye * 1000 : 24 * SAAT_MS);
  }
  if (statusCode === 403) return now + 6 * SAAT_MS;
  return 0;
}

export function molaYaz(dosya, bitis) {
  fs.writeFileSync(dosya, JSON.stringify({ bitis }), 'utf8');
}

export function molaKalanMs(dosya, now = Date.now()) {
  try {
    return Math.max(0, Number(JSON.parse(fs.readFileSync(dosya, 'utf8')).bitis) - now) || 0;
  } catch {
    return 0; // dosya yok veya bozuk
  }
}
