import { vi } from 'vitest';
import { createReminderWorker } from '../../../whatsapp-bridge/reminderWorker.mjs';

const AYAR = {
  id: 'a', user_id: 'u', aktif: false, kanal: 'baileys', gunluk_limit: 2, min_aralik_sn: 60, max_aralik_sn: 60,
  gonderim_baslangic_saati: '09:00', gonderim_bitis_saati: '20:30',
};

/** Köprünün kullandığı zincirleri bellekteki satırlara uygulayan küçük Supabase taklidi. */
export function sahteSupabase(loglar, randevular = []) {
  const from = (tablo) => {
    const filtre = [];
    let patch = null;
    let tek = false;
    let say = false;
    let limit = Infinity;
    const q = {
      select: (_c, o) => { say = Boolean(o?.count); return q; },
      update: (p) => { patch = p; return q; },
      upsert: () => q,
      insert: () => q,
      eq: (k, v) => { filtre.push((r) => r[k] === v); return q; },
      neq: (k, v) => { filtre.push((r) => r[k] !== v); return q; },
      is: (k, v) => { filtre.push((r) => (r[k] ?? null) === v); return q; },
      not: (k, op, v) => {
        filtre.push(op === 'is' ? (r) => (r[k] ?? null) !== v : (r) => !String(r[k]).startsWith(v.replace('%', '')));
        return q;
      },
      gte: (k, v) => { filtre.push((r) => (r[k] || '') >= v); return q; },
      lt: (k, v) => { filtre.push((r) => (r[k] || '') < v); return q; },
      order: () => q,
      limit: (n) => { limit = n; return q; },
      maybeSingle: () => { tek = true; return q; },
      then: (ok, red) => {
        const kaynak = { wa_hatirlatma_loglari: loglar, randevular }[tablo] || [AYAR];
        const rows = kaynak.filter((r) => filtre.every((f) => f(r))).slice(0, limit);
        if (patch && tablo === 'wa_hatirlatma_loglari') rows.forEach((r) => Object.assign(r, patch));
        return Promise.resolve({ data: tek ? rows[0] || null : rows, count: say ? rows.length : null, error: null }).then(ok, red);
      },
    };
    return q;
  };
  return { from };
}

export const satir = (id, tur, ek = {}) => ({
  id, user_id: 'u', tur, durum: 'bekliyor', kanal: 'baileys', randevu_id: null, hasta: id,
  telefon: '905321112233', mesaj_metni: 'm', gonderim_zamani: null, created_at: '2026-12-25T00:00:00Z', ...ek,
});

/** Köprüyü 25 Aralık 2026'da verilen saatte çalıştırır; gönderim zamanlarını döndürür. */
export async function calistir(saat, loglar, sureMs = 20000, { randevular = [], sendMessage } = {}) {
  vi.setSystemTime(new Date(2026, 11, 25, saat, 0, 0));
  const gonderilen = [];
  const w = createReminderWorker({
    supabase: sahteSupabase(loglar, randevular),
    ensureSupabaseUser: async () => ({ id: 'u' }),
    pollIntervalMs: 15000,
  });
  w.attachSocket({
    ws: { isOpen: true },
    onWhatsApp: async (jid) => [{ exists: true, jid }],
    sendPresenceUpdate: async () => {},
    sendMessage: async () => {
      gonderilen.push(Date.now());
      if (sendMessage) await sendMessage();
      return { key: { id: 'x' } };
    },
  });
  await vi.advanceTimersByTimeAsync(sureMs);
  w.stop();
  return gonderilen;
}
