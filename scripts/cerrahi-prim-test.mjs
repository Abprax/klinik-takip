// Cerrahi kayıtlarının testi (cerraha prim yazılmaz, işlemin ücreti yoktur): api.js sahte (bellekte) veritabanıyla çalışır, gerçek veriye dokunmaz.
// Kullanım: node scripts/cerrahi-prim-test.mjs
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
  const { CERRAHI_ISLEM: I } = await vite.ssrLoadModule('/src/lib/cerrahi.js');
  const tarife = (islem_adi, birim_prim) => ({
    id: `t-${islem_adi}`, islem_adi, kategori: 'Cerrahi & İmplantoloji', alt_kategori: '', birim_prim, seans_bazli: false,
  });
  // Eski sürümün yazdığı cerrahi primleri tarifede kalmış olsa da kayda işlenmez
  db.tarife = [
    tarife(I.implant, 1000),
    tarife(I.immediat, 1000),
    tarife(I.acikSinus, 1000),
    tarife(I.kapaliSinus, 500),
    tarife(I.greft, 0),
    tarife(I.membran, 0),
    tarife('Çekim', 100),
    tarife('Çekim — Ön Diş (Anterior)', 50),
  ];

  // Ameliyat kayıtları
  const isle = async (hasta, x) => {
    const bas = (db.kayitlar || []).length;
    await A.saveAmeliyat({ item: { hasta }, tarih: '2026-01-10', doktorId: 'cerrah', dikis: { answer: 'Evet', doktorId: 'hekim2' }, ...x });
    return db.kayitlar.slice(bas);
  };
  const toplam = (rows, alan) => rows.reduce((s, r) => s + r[alan], 0);
  const imp = (dis, marka = '') => ({ dis, marka, cap: '', boy: '', ref: '', lot: '', immediat: false });

  const birlikte = await isle('Bir Hasta', {
    implantlar: [imp('16'), imp('17')],
    ekIslemler: [
      { islem: I.acikSinus, disNo: '16, 17' },
      { islem: I.greft, disNo: '16, 17', cc: '0,5' },
      { islem: I.tekMembran, disNo: '16, 17', adet: 3 },
      { islem: I.kapaliSinus, disNo: '26' },
    ],
  });
  assert.equal(toplam(birlikte, 'toplam_prim'), 0);
  // Dikişi atan hekim adına, ameliyatın hemen arkasına tek ve primsiz "Sütür Atma"
  const sutur = birlikte.at(-1);
  assert.deepEqual(
    [sutur.islem, sutur.doktor_id, sutur.dis_no, sutur.toplam_prim, birlikte.filter((r) => r.islem === 'Sütür Atma').length],
    ['Sütür Atma', 'hekim2', '16, 17, 26', 0, 1]
  );
  const dikissiz = await isle('Dikişsiz Hasta', { implantlar: [imp('16')], dikis: { answer: 'Hayır', doktorId: '' } });
  assert.deepEqual(dikissiz.map((r) => [r.islem, r.not_text]), [[I.implant, 'Dikiş atılmadı.']]);
  await assert.rejects(isle('Dikişsiz Hasta', { implantlar: [imp('17')], dikis: null }), /Dikiş atıldı mı/);
  const bul = (islem) => birlikte.find((r) => r.islem === islem);
  const greft = bul(I.greft);
  assert.deepEqual([greft.adet, greft.not_text], [1, 'Kemik tozu: 0,5 cc.']);
  assert.deepEqual([bul('Membran').adet, bul(I.acikSinus).adet, bul(I.implant).adet], [3, 1, 2]);
  // İşlem kaydına ücret yazılmaz (sütunların varsayılanı 0'dır)
  assert.ok(!birlikte.some((r) => 'birim_ucret' in r || 'toplam_ucret' in r));

  // İki aşamalı vaka: önce diş seçmeden iki taraflı açık lifting, sonra 2 implant
  const lifting = await isle('İki Hasta', { ekIslemler: [{ islem: I.acikSinus, disNo: '', adet: 2 }] });
  assert.deepEqual([lifting[0].adet, lifting[0].toplam_prim], [2, 0]);
  assert.equal(toplam(await isle('İki Hasta', { tarih: '2026-07-10', implantlar: [imp('16'), imp('17')] }), 'toplam_prim'), 0);

  // Miktarsız kemik tozu kaydedilmez; geçmiş kayıtta miktar ve dikiş yazılmaz
  await assert.rejects(isle('Üç Hasta', { ekIslemler: [{ islem: I.greft, disNo: '', cc: '' }] }), /cc/);
  const gecmis = await isle('Dört Hasta', {
    gecmis: true,
    implantlar: [imp('16')],
    ekIslemler: [{ islem: I.greft, disNo: '16', cc: '1' }],
  });
  assert.equal(toplam(gecmis, 'toplam_prim'), 0);
  assert.ok(!gecmis.some((r) => /cc/.test(r.not_text) || r.islem === 'Sütür Atma'));

  // Randevudaki [Adet: N], yapılan toplam implant sayısıyla güncellenir (markalar farklı olsa da)
  const randevu = { tarih: '2026-01-10', baslangic_saati: '14:00', bitis_saati: '14:30', hasta: 'Beş Hasta', doktor_id: 'cerrah', dis_no: '', islem: I.implant, durum: 'Planlandı', not_text: '[Adet: 2] aç gelsin' };
  db.randevular.push({ id: 'r5', ...randevu });
  await isle('Beş Hasta', {
    randevu: { id: 'r5', baslangicSaati: '14:00', bitisSaati: '14:30', not: randevu.not_text },
    implantlar: [imp('36', 'Osstem'), imp('37', 'Osstem'), imp('46', 'Venüs')],
  });
  assert.deepEqual(db.randevular.filter((r) => r.hasta === 'Beş Hasta').map((r) => [r.not_text, r.durum]), [['[Adet: 3] aç gelsin', 'Tamamlandı']]);

  // Diş seçilmeden planlanan randevu "Geldi" ile tamamlanınca adedi kayda geçer, etiket kayda geçmez
  db.randevular.push({ id: 'r6', ...randevu, hasta: 'Altı Hasta' });
  await A.completeAppointmentWithPrim(
    { id: 'r6', tarih: '2026-01-10', baslangicSaati: '14:00', bitisSaati: '14:30', hasta: 'Altı Hasta', doktorId: 'cerrah', disNo: '', islem: I.implant, not: randevu.not_text },
    { withPrim: true }
  );
  const alti = db.kayitlar.at(-1);
  assert.deepEqual([alti.hasta, alti.adet, alti.toplam_prim, alti.not_text], ['Altı Hasta', 2, 0, 'aç gelsin']);

  // İyileşme başlığı randevusu: dikiş kaydı randevuyla taşınır ve silinir, ama işlemi / hekimi değişmez
  const baslik = 'İyileşme Başlığı Açma';
  const r7 = { id: 'r7', tarih: '2026-01-10', baslangicSaati: '15:00', bitisSaati: '15:30', hasta: 'Yedi Hasta', doktorId: 'cerrah', disNo: '36', islem: baslik, not: '' };
  db.randevular.push({ ...randevu, id: 'r7', hasta: r7.hasta, islem: baslik, dis_no: '36', baslangic_saati: '15:00', bitis_saati: '15:30', not_text: '' });
  await A.completeAppointmentWithPrim(r7, { withPrim: true, dikis: { answer: 'Evet', doktorId: 'hekim2' } });
  const yedi = () => db.kayitlar.filter((r) => r.hasta === 'Yedi Hasta' && r.tarih !== 'Belirsiz').map((r) => [r.islem, r.doktor_id, r.tarih, r.saat]);
  assert.deepEqual(yedi(), [[baslik, 'cerrah', '2026-01-10', '15:00 - 15:30'], ['Sütür Atma', 'hekim2', '2026-01-10', '15:00 - 15:30']]);
  await A.saveAppointment({ ...r7, tarih: '2026-01-09', baslangicSaati: '16:00', bitisSaati: '16:30', durum: 'Tamamlandı' });
  assert.deepEqual(yedi(), [[baslik, 'cerrah', '2026-01-09', '16:00 - 16:30'], ['Sütür Atma', 'hekim2', '2026-01-09', '16:00 - 16:30']]);
  assert.equal(db.randevular.filter((r) => r.hasta === 'Yedi Hasta').length, 1);
  await A.deleteAppointment('r7');
  assert.deepEqual(yedi(), []);

  // Hızlı Ekle: dikiş sorulmayan işlemde yanıt gönderilse de kayıt açılmaz
  const ekle = (hasta, islem) =>
    A.addRecord({ tarih: '2026-01-10', saat: '10:00 - 10:30', hasta, doktorId: 'cerrah', disNo: '36', islem, adet: 1, dikis: { answer: 'Evet', doktorId: 'hekim2' } });
  await ekle('Sekiz Hasta', I.immediat);
  await ekle('Dokuz Hasta', 'Çekim');
  assert.deepEqual(
    db.kayitlar.filter((r) => ['Sekiz Hasta', 'Dokuz Hasta'].includes(r.hasta)).map((r) => r.islem),
    [I.immediat, 'Sütür Atma', 'Çekim']
  );
  assert.deepEqual(db.randevular.filter((r) => r.hasta === 'Sekiz Hasta').map((r) => r.islem), [I.immediat]);

  // İmmediat implant: çekim ayrı kayıttır, primi dişi çeken hekime yazılır; ikinci kez eklenmez
  const satirlar = (hasta) =>
    db.kayitlar.filter((r) => r.hasta === hasta && r.tarih !== 'Belirsiz').map((r) => [r.islem, r.doktor_id, r.dis_no, r.toplam_prim]);
  const hayir = { answer: 'Hayır', doktorId: '' };
  const cek = { ...imp('14'), immediat: true };
  await assert.rejects(isle('On Hasta', { implantlar: [cek], dikis: hayir }), /Çekimi kim yaptı/);
  await isle('On Hasta', { implantlar: [cek, { ...cek, dis: '11', marka: 'Venüs' }, imp('36')], dikis: hayir, cekimDoktorId: 'hekim2' });
  const on = satirlar('On Hasta');
  assert.deepEqual(on.filter((r) => r[0] === 'Çekim'), [['Çekim', 'hekim2', '14, 11', 150]]);
  assert.deepEqual(on.filter((r) => r[0] === I.immediat).map((r) => [r[1], r[3]]), [['cerrah', 0], ['cerrah', 0]]);

  const immediat = (hasta, ek = {}) =>
    A.addRecord({ tarih: '2026-01-10', saat: '10:00 - 10:30', hasta, doktorId: 'cerrah', disNo: '14', islem: I.immediat, adet: 1, dikis: hayir, cekimDoktorId: 'hekim2', ...ek });
  // Çekim önceden girilmişse (hangi çekim türü olursa olsun) ikinci kayıt ve prim yok
  await A.addRecord({ tarih: '2026-01-10', saat: '09:00 - 09:30', hasta: 'Onbir Hasta', doktorId: 'hekim2', disNo: '14', islem: 'Kök Artığı / Komplike Çekim', adet: 1 });
  assert.match((await immediat('Onbir Hasta')).message, /zaten kayıtlı/);
  assert.deepEqual(satirlar('Onbir Hasta').map((r) => r[0]), ['Kök Artığı / Komplike Çekim', I.immediat]);
  // İmplant primsiz olsa da çeken hekimin primi işlenir; doktor hesabında "başka hekim" kayıt açmaz
  await immediat('Oniki Hasta', { primsiz: true });
  assert.deepEqual(satirlar('Oniki Hasta').map((r) => [r[0], r[3]]), [[I.immediat, 0], ['Çekim', 100]]);
  await immediat('Onüç Hasta', { cekimDoktorId: 'baska' });
  assert.deepEqual(satirlar('Onüç Hasta').map((r) => r[0]), [I.immediat]);

  // "Geldi": çekim randevu açmaz, randevuyla taşınır, düzenlenince randevuyu değiştirmez, randevuyla silinir
  const r14 = { id: 'r14', tarih: '2026-01-10', baslangicSaati: '15:00', bitisSaati: '15:30', hasta: 'Ondört Hasta', doktorId: 'cerrah', disNo: '14', islem: I.immediat, not: '' };
  db.randevular.push({ ...randevu, id: 'r14', hasta: r14.hasta, islem: I.immediat, dis_no: '14', baslangic_saati: '15:00', bitis_saati: '15:30', not_text: '' });
  await A.completeAppointmentWithPrim(r14, { withPrim: true, dikis: { answer: 'Evet', doktorId: 'cerrah' }, cekimDoktorId: 'hekim2' });
  const beklenen = [[I.immediat, 'cerrah', '14', 0], ['Sütür Atma', 'cerrah', '14', 0], ['Çekim', 'hekim2', '14', 100]];
  assert.deepEqual(satirlar(r14.hasta), beklenen);
  await A.saveAppointment({ ...r14, baslangicSaati: '16:00', bitisSaati: '16:30', durum: 'Tamamlandı' });
  assert.deepEqual(satirlar(r14.hasta), beklenen);
  const cekim14 = db.kayitlar.find((r) => r.hasta === r14.hasta && r.islem === 'Çekim');
  assert.equal(cekim14.saat, '16:00 - 16:30');
  const randevu14 = () => db.randevular.filter((r) => r.hasta === r14.hasta).map((r) => [r.islem, r.doktor_id, r.baslangic_saati]);
  await A.updateRecord({ id: cekim14.id, tarih: cekim14.tarih, saat: cekim14.saat, hasta: r14.hasta, doktorId: 'hekim3', disNo: '14', islem: 'Çekim', adet: 1, birimPrim: 100, not: '' });
  assert.equal(db.kayitlar.find((r) => r.id === cekim14.id).doktor_id, 'hekim3');
  assert.deepEqual(randevu14(), [[I.immediat, 'cerrah', '16:00']]);
  await A.deleteAppointment('r14');
  assert.deepEqual(satirlar(r14.hasta), []);
} finally {
  await vite.close();
}
console.log('✓ Cerrahi prim testleri geçti');
