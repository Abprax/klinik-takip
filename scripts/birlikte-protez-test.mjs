// Birlikte ilerleyen protezler (implant üstü + kesilmiş diş): api.js sahte (bellekte) veritabanıyla çalışır, gerçek veriye dokunmaz.
// Kullanım: node scripts/birlikte-protez-test.mjs
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const db = {};
let no = 0;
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
  const SBT = 'Porselen Kron / Köprü — ';
  const tarife = (islem_adi, birim_prim, hasta_ucreti) => ({
    id: `t-${islem_adi}`, islem_adi, kategori: 'Protez', alt_kategori: '', birim_prim, hasta_ucreti, seans_bazli: false,
  });
  const IMP_TESLIM = `${IMP}Simantasyon / Vidalama ve Teslim`;
  const SBT_TESLIM = `${SBT}Glaze / Bitim ve Simantasyon (Teslim)`;
  db.tarife = [tarife('İmplant Üstü Porselen', 300, 9000), tarife('Porselen Kron / Köprü', 200, 7000)]; // tarife malzeme adıyla tutulur
  const DISLER = '14, 24, 25, 27';
  const HASTA = 'Bir Hasta';
  db.kayitlar = [
    { id: 'imp', hasta: HASTA, tarih: 'Belirsiz', saat: '', islem: 'İmplant Yerleştirme', dis_no: DISLER, not_text: '[Tarih Belirsiz]', teslim_durumu: '', created_at: '2026-12-01' },
    { id: 'bas', hasta: HASTA, tarih: '2026-11-13', saat: '', islem: `${IMP}İyileşme Başlığı (Gingiva Former) Açma / Takma`, dis_no: DISLER, not_text: '', teslim_durumu: '', created_at: '2026-12-01' },
    { id: 'prep', hasta: HASTA, tarih: 'Belirsiz', saat: '', islem: `${SBT}Preparasyon (Diş Kesimi)`, dis_no: '44', not_text: '[Anamnez] [Tarih Belirsiz]', teslim_durumu: '', created_at: '2026-12-02' },
    { id: 'olcu1', hasta: HASTA, tarih: '2026-12-26', saat: '', islem: `${IMP}Ölçü Postu ile Ölçü (1. Ölçü)`, dis_no: DISLER, not_text: '[Abutment: 14]', teslim_durumu: '', created_at: '2026-12-26' },
  ];
  db.randevular = [];
  db.lab_isleri = [];
  const yeni = async (f) => {
    const once = new Set(db.kayitlar.map((r) => r.id));
    const res = await f();
    return { res, rows: db.kayitlar.filter((r) => !once.has(r.id)) };
  };
  const ozet = (rows) => rows.map((r) => [r.islem, r.dis_no, r.adet, r.toplam_prim, r.teslim_durumu]);
  const ortak = { hasta: HASTA, doktorId: 'dt', disNo: DISLER, adet: 4 };

  // Soru adayı veritabanından okunur
  assert.deepEqual(await A.getBirlikteAdaylari({ hasta: HASTA, islem: `${IMP}Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)`, disNo: DISLER }), { disler: [44], varsayilan: null });

  // 2. ölçü: implant kaydı + kesilmiş dişin ölçüsü, tek lab işi, iki randevu satırı
  const OLCU2 = `${IMP}Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)`;
  let s = await yeni(() => A.addRecord({ ...ortak, tarih: '2027-01-05', saat: '10:00 - 10:30', islem: OLCU2, labAction: 'done', not: '[Birlikte: 44]' }));
  assert.deepEqual(ozet(s.rows), [[OLCU2, DISLER, 4, 0, ''], [`${SBT}Ölçü`, '44', 1, 0, '']]);
  assert.equal(s.rows[1].not_text, `[Birlikte: ${DISLER}]`);
  assert.deepEqual(db.lab_isleri.map((l) => [l.protez_turu, l.is_adi, l.dis_no, l.yon]), [['İmplant Üstü Porselen', '2. Ölçü (Abutment Ölçüsü)', '14, 24, 25, 27, 44', 'giden']]);
  assert.deepEqual(db.randevular.map((r) => r.islem), [OLCU2, `${SBT}Ölçü`]);

  // Metal prova: randevudan tamamlanır
  const METAL = `${IMP}Metal Altyapı Provası`;
  db.randevular.push({ id: 'r1', tarih: '2027-01-12', baslangic_saati: '11:00', bitis_saati: '11:30', hasta: HASTA, doktor_id: 'dt', dis_no: DISLER, islem: METAL, durum: 'Planlandı', not_text: '' });
  s = await yeni(() =>
    A.completeAppointmentWithPrim(
      { id: 'r1', tarih: '2027-01-12', baslangicSaati: '11:00', bitisSaati: '11:30', hasta: HASTA, doktorId: 'dt', disNo: DISLER, islem: METAL, not: '[Birlikte: 44]' },
      { withPrim: true, labAction: 'done' }
    )
  );
  assert.deepEqual(ozet(s.rows), [[METAL, DISLER, 4, 0, ''], [`${SBT}Metal Altyapı Provası`, '44', 1, 0, '']]);
  assert.equal(db.lab_isleri.at(-1).dis_no, '14, 24, 25, 27, 44');
  assert.equal(db.randevular.find((r) => r.id === 'r1').islem, METAL);

  // Lab sayfasından teslim: kesilmiş diş implant olarak yazılmaz, her teslim kendi primini alır; "Tekrar Aç" hepsini siler
  db.lab_isleri.push({ id: 'gel', hasta: HASTA, doktor_id: 'dt', protez_turu: 'İmplant Üstü Porselen', lab: 'Osman Abi', yon: 'gelen', durum: 'geldi', is_adi: "Glaze'li Protez", dis_no: '14, 24, 25, 27, 44', renk: '', not_text: '', tarih: '2027-01-20', kaynak_id: null });
  const item = { id: 'gel', hasta: HASTA, doktorId: 'dt', protezTuru: 'İmplant Üstü Porselen', isAdi: "Glaze'li Protez", disNo: '14, 24, 25, 27, 44', durum: 'geldi', yon: 'gelen', not: '' };
  s = await yeni(() => A.recordClinicStageForLabClose(item, { delivered: true, tarih: '2027-01-20' }));
  const teslimler = s.rows.filter((r) => r.teslim_durumu === 'Teslim Edildi');
  assert.deepEqual(ozet(teslimler).sort(), [[IMP_TESLIM, DISLER, 4, 1200, 'Teslim Edildi'], [SBT_TESLIM, '44', 1, 200, 'Teslim Edildi']].sort());
  assert.ok(!s.rows.some((r) => r.islem.startsWith('İmplant Üstü') && r.dis_no.includes('44')));
  const tarihli = s.rows.filter((r) => r.tarih === '2027-01-20').length;
  const { removedCount } = await A.reopenLabGelen('gel');
  assert.equal(removedCount, tarihli);

  // Tedavi planından tamamlama: birleştirilmiş vakada kesilmiş diş kendiliğinden eklenir
  db.tedavi_planlari = [{ id: 'p1', hasta: HASTA, doktor_id: 'dt', dis_no: DISLER, islem: IMP_TESLIM, adet: 4, birim_ucret: 9000, durum: 'Planlandı', not_text: '', tamamlanan_kayit_id: null }];
  s = await yeni(() => A.completeTreatmentPlanItem({ id: 'p1', hasta: HASTA, doktorId: 'dt', disNo: DISLER, islem: IMP_TESLIM, adet: 4, birimUcret: 9000, not: '' }, { doktorId: 'dt', tarih: '2027-01-21' }));
  assert.deepEqual(ozet(s.rows.filter((r) => r.tarih === '2027-01-21')), [[IMP_TESLIM, DISLER, 4, 1200, 'Teslim Edildi'], [SBT_TESLIM, '44', 1, 200, 'Teslim Edildi']]);

  // Etiketsiz kayıtta ek kayıt açılmaz
  s = await yeni(() => A.addRecord({ tarih: '2027-02-01', saat: '10:00 - 10:30', hasta: 'İki Hasta', doktorId: 'dt', disNo: '36', adet: 1, islem: OLCU2, labAction: 'none', not: '' }));
  assert.equal(s.rows.filter((r) => r.tarih === '2027-02-01').length, 1);
} finally {
  await vite.close();
}
console.log('✓ Birlikte protez testleri geçti');
