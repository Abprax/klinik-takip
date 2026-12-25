import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createReminderWorker } from '../../../whatsapp-bridge/reminderWorker.mjs';

const AYAR = {
  id: 'a', user_id: 'u', aktif: false, kanal: 'baileys', gunluk_limit: 2, min_aralik_sn: 60, max_aralik_sn: 60,
  gonderim_baslangic_saati: '09:00', gonderim_bitis_saati: '20:30',
};

/** Köprünün kullandığı zincirleri bellekteki satırlara uygulayan küçük Supabase taklidi. */
function sahteSupabase(loglar) {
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
        const kaynak = tablo === 'wa_hatirlatma_loglari' ? loglar : [AYAR];
        const rows = kaynak.filter((r) => filtre.every((f) => f(r))).slice(0, limit);
        if (patch && tablo === 'wa_hatirlatma_loglari') rows.forEach((r) => Object.assign(r, patch));
        return Promise.resolve({ data: tek ? rows[0] || null : rows, count: say ? rows.length : null, error: null }).then(ok, red);
      },
    };
    return q;
  };
  return { from };
}

const satir = (id, tur, ek = {}) => ({
  id, user_id: 'u', tur, durum: 'bekliyor', kanal: 'baileys', randevu_id: null, hasta: id,
  telefon: '905321112233', mesaj_metni: 'm', gonderim_zamani: null, created_at: '2026-12-25T00:00:00Z', ...ek,
});

async function calistir(saat, loglar, sureMs = 20000) {
  vi.setSystemTime(new Date(2026, 11, 25, saat, 0, 0));
  const gonderilen = [];
  const w = createReminderWorker({
    supabase: sahteSupabase(loglar),
    ensureSupabaseUser: async () => ({ id: 'u' }),
    pollIntervalMs: 15000,
  });
  w.attachSocket({
    ws: { isOpen: true },
    onWhatsApp: async (jid) => [{ exists: true, jid }],
    sendPresenceUpdate: async () => {},
    sendMessage: async () => { gonderilen.push(Date.now()); return { key: { id: 'x' } }; },
  });
  await vi.advanceTimersByTimeAsync(sureMs);
  w.stop();
  return gonderilen;
}

describe('köprü: ödeme mesajı sırası', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('gönderim saatinde gider', async () => {
    const loglar = [satir('A', 'odeme')];
    expect(await calistir(10, loglar)).toHaveLength(1);
    expect(loglar[0].durum).toBe('gonderildi');
  });

  it('gece gitmez, sırada bekler; öteki mesajları da bekletmez', async () => {
    const loglar = [satir('A', 'odeme'), satir('T', 'test')];
    expect(await calistir(22, loglar)).toHaveLength(1);
    expect(loglar.map((l) => l.durum)).toEqual(['bekliyor', 'gonderildi']);
  });

  it('günlük sınır dolduysa bekler; telefonla arama sınıra sayılmaz', async () => {
    const giden = (id, tur) => satir(id, tur, { durum: 'gonderildi', gonderim_zamani: new Date(2026, 11, 25, 9, 0).toISOString() });
    const dolu = [giden('1', 'odeme'), giden('2', 'randevu'), satir('A', 'odeme')];
    expect(await calistir(12, dolu)).toHaveLength(0);
    const aramali = [giden('1', 'odeme'), giden('2', 'odeme_arama'), satir('A', 'odeme')];
    expect(await calistir(12, aramali)).toHaveLength(1);
  });

  it('iki ödeme mesajı arasında ayardaki süre kadar beklenir', async () => {
    const loglar = [satir('A', 'odeme'), satir('B', 'odeme')];
    const zaman = await calistir(10, loglar, 120000);
    expect(zaman).toHaveLength(2);
    expect(zaman[1] - zaman[0]).toBeGreaterThanOrEqual(60000);
  });
});
