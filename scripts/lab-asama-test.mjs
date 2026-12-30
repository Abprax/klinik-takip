// Lab gönderimlerinin aşama testi: api.js sahte (bellekte) veritabanıyla çalışır, gerçek veriye dokunmaz.
// Kullanım: node scripts/lab-asama-test.mjs
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const db = {};
let no = 0;
let yazma = 0;
globalThis.__sahteSupabase = {
  from(tablo) {
    const rows = (db[tablo] ||= []);
    const suz = [];
    let is = 'select';
    let veri = null;
    let tek = false;
    let aralik = null;
    const calistir = () => {
      const uyan = () => rows.filter((r) => suz.every((f) => f(r)));
      let data;
      if (is === 'insert') {
        data = [].concat(veri).map((v) => ({ id: `${tablo}-${++no}`, ...v }));
        rows.push(...data);
      } else if (is === 'update') data = uyan().map((r) => Object.assign(r, veri));
      else if (is === 'delete') {
        data = uyan();
        db[tablo] = rows.filter((r) => !data.includes(r));
      } else data = uyan();
      if (is !== 'select') yazma += 1;
      if (aralik) data = data.slice(aralik[0], aralik[1] + 1);
      data = structuredClone(data);
      return { data: tek ? data[0] || null : data, error: null };
    };
    const q = {
      select: () => q,
      insert: (v) => ((is = 'insert'), (veri = v), q),
      upsert: (v) => ((is = 'insert'), (veri = v), q),
      update: (v) => ((is = 'update'), (veri = v), q),
      delete: () => ((is = 'delete'), q),
      eq: (k, v) => (suz.push((r) => r[k] === v), q),
      neq: (k, v) => (suz.push((r) => r[k] !== v), q),
      in: (k, v) => (suz.push((r) => v.includes(r[k])), q),
      ilike: (k, v) => (suz.push((r) => String(r[k]).toLowerCase() === v.toLowerCase()), q),
      order: () => q,
      limit: () => q,
      range: (a, b) => ((aralik = [a, b]), q),
      single: () => ((tek = true), q),
      maybeSingle: () => ((tek = true), q),
      then: (ok, hata) => Promise.resolve().then(calistir).then(ok, hata),
    };
    return q;
  },
  auth: { getUser: async () => ({ data: { user: { id: 'u' } }, error: null }) },
};

const vite = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true },
  plugins: [
    {
      name: 'sahte-supabase',
      enforce: 'pre',
      load: (id) => (id.split('?')[0].endsWith('/src/lib/supabase.js') ? 'export const supabase = globalThis.__sahteSupabase;' : null),
    },
  ],
});
try {
  const A = await vite.ssrLoadModule('/src/lib/api.js');
  const IMP = 'İmplant Üstü Porselen — ';
  const METAL = { islem: `${IMP}Metal Altyapı Provası`, tarih: '2026-12-19', action: 'done' };
  const DENTIN = { islem: `${IMP}Dentin Provası`, tarih: '2026-12-29', action: 'rpt:Dentin Prova (Glazesiz)' };
  const ALTYAPI = 'Metal Altyapı (Prova Sonrası)';
  const REVIZYON = 'Revizyon / Tekrar Gönderim';
  // Klinik kaydı yazar, ardından uygulamadaki gibi lab otomasyonunu çalıştırır
  const isle = async (hasta, disNo, { islem, tarih, action }) => {
    (db.kayitlar ||= []).push({ id: `k-${++no}`, hasta, islem, tarih, dis_no: disNo, not_text: '' });
    await A.applyLabAutomation({ hasta, islem, disNo, tarih, action });
  };
  const isler = (hasta) => (db.lab_isleri || []).filter((r) => r.hasta === hasta).map((r) => [r.is_adi, r.durum]);

  // Altyapı provası sonradan, dentin provası ardından girildi: yalnız son gönderim bekler
  await isle('Sıralı Hasta', '15, 16', METAL);
  assert.deepEqual(isler('Sıralı Hasta'), [[ALTYAPI, 'bekleniyor']]);
  await isle('Sıralı Hasta', '15, 16', DENTIN);
  assert.deepEqual(isler('Sıralı Hasta'), [[ALTYAPI, 'gitti'], [REVIZYON, 'bekleniyor']]);

  // Önce dentin, sonra geçmiş tarihli altyapı girildi: eski gönderim hiç açılmaz
  await isle('Ters Hasta', '15, 16', DENTIN);
  await isle('Ters Hasta', '15, 16', METAL);
  assert.deepEqual(isler('Ters Hasta'), [[REVIZYON, 'bekleniyor']]);

  // Üyelerin bir kısmı ilerledi: kalan üye için gönderim açık kalır
  await isle('Eksik Hasta', '15, 16, 46', METAL);
  await isle('Eksik Hasta', '15, 16', DENTIN);
  assert.deepEqual(isler('Eksik Hasta'), [[ALTYAPI, 'bekleniyor'], [REVIZYON, 'bekleniyor']]);

  // Eskiden açık kalmış gönderimi Lab sekmesinin eşitlemesi kapatır, güncel gönderime ve eksik üyeye dokunmaz
  db.lab_isleri.find((r) => r.hasta === 'Sıralı Hasta' && r.is_adi === ALTYAPI).durum = 'bekleniyor';
  assert.equal((await A.syncLabWithClinicRecords()).syncedCount, 1);
  assert.deepEqual(isler('Sıralı Hasta'), [[ALTYAPI, 'gitti'], [REVIZYON, 'bekleniyor']]);
  assert.equal(isler('Eksik Hasta')[0][1], 'bekleniyor');
  assert.equal((await A.syncLabWithClinicRecords()).syncedCount, 0);
} finally {
  await vite.close();
}
console.log('✓ Lab aşama testleri geçti');
