// Cerrahi takip hesaplarının testi (sahte veri).  Kullanım: node scripts/cerrahi-test.mjs
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const C = await vite.ssrLoadModule('/src/lib/cerrahi.js');
  const T = await vite.ssrLoadModule('/src/lib/cerrahiTalimat.js');
  const { CERRAHI_ISLEM: I, hesaplaCerrahiDurum, buildCerrahiListe, iyilesmeSuresi } = C;

  let no = 0;
  const rec = (tarih, islem, disNo = '', x = {}) => ({ id: `k${++no}`, hasta: 'Ayşe Işık', tarih, islem, disNo, not: '', doktorId: 'cerrah', ...x });
  const d = (records, todayIso, o = {}) => hesaplaCerrahiDurum({ hasta: 'Ayşe Işık', records, todayIso, ...o });
  const g = (durum, tur) => durum.gorevler.find((x) => x.tur === tur);
  // Başlığı takılmış, ölçüsü alınmamış işler Protez sekmesine geçer
  const pi = (durum) => durum.protezIsleri.find((x) => x.tur === 'baslik');

  // Süreler
  assert.deepEqual(iyilesmeSuresi('2026-01-10', false), { min: '2026-04-10', hedef: '2026-04-10' });
  assert.deepEqual(iyilesmeSuresi('2026-01-10', true), { min: '2026-05-25', hedef: '2026-07-10' });

  // Dikiş 7-10 gün
  const imp = [rec('2026-01-10', I.implant, '36, 46', { not: '[Marka: Osstem]' })];
  assert.equal(g(d(imp, '2026-01-14'), 'dikis').durum, 'bekliyor');
  assert.equal(g(d(imp, '2026-01-15'), 'dikis').durum, 'yaklasan');
  assert.equal(g(d(imp, '2026-01-17'), 'dikis').durum, 'zamani');
  assert.equal(g(d(imp, '2026-01-20'), 'dikis').durum, 'zamani');
  assert.equal(g(d(imp, '2026-01-21'), 'dikis').durum, 'gecmis');
  assert.equal(g(d(imp, '2026-03-01'), 'dikis'), undefined);
  assert.equal(g(d(imp, '2026-01-21'), 'kontrol'), undefined); // dikiş açıkken aylık kontrol istenmez
  // 3. gün yapılan pansuman dikiş alma sayılmaz; 8. gündeki sayılır
  assert.ok(g(d([...imp, rec('2026-01-13', I.dikisAlma)], '2026-01-18'), 'dikis'));
  const alindi = [...imp, rec('2026-01-18', 'Alveolit Pansumanı / Dikiş Alımı')];
  assert.equal(g(d(alindi, '2026-01-18'), 'dikis'), undefined);

  // Aylık kontrol dikişten sonra, üst yapı zamanına kadar
  assert.deepEqual([g(d(alindi, '2026-02-10'), 'kontrol').tarih, g(d(alindi, '2026-02-10'), 'kontrol').durum], ['2026-02-18', 'bekliyor']);
  assert.equal(g(d(alindi, '2026-02-16'), 'kontrol').durum, 'yaklasan');
  assert.equal(g(d(alindi, '2026-02-20'), 'kontrol').durum, 'gecmis');
  const kontrollu = [...alindi, rec('2026-02-20', I.kontrol)];
  assert.equal(g(d(kontrollu, '2026-02-21'), 'kontrol').tarih, '2026-03-20');
  // Sonraki kontrol üst yapı zamanına denk geliyorsa ayrıca kontrol istenmez
  assert.equal(g(d([...kontrollu, rec('2026-03-20', I.kontrol)], '2026-03-21'), 'kontrol'), undefined);
  // Elle verilen kontrol tarihi, yeni kontrol işlenene kadar geçerli
  const elle = { id: 'c', asama: 'takip', asamaTarihi: '', sonrakiKontrol: '2026-02-05', sonrakiKontrolBaz: '2026-01-18' };
  assert.equal(g(d(alindi, '2026-02-01', { kart: elle }), 'kontrol').tarih, '2026-02-05');
  assert.equal(g(d([...alindi, rec('2026-02-04', I.kontrol)], '2026-02-05', { kart: elle }), 'kontrol').tarih, '2026-03-04');

  // Üst yapı zamanı: 3 ay / greftle 4,5 - 6 ay
  assert.deepEqual([g(d(alindi, '2026-04-02'), 'ust_yapi').durum, g(d(alindi, '2026-04-03'), 'ust_yapi').durum], ['bekliyor', 'yaklasan']);
  assert.equal(g(d(alindi, '2026-04-10'), 'ust_yapi').durum, 'zamani');
  const greftli = [rec('2026-01-10', I.implant, '36'), rec('2026-01-10', I.membran, '36')];
  assert.deepEqual([g(d(greftli, '2026-05-26'), 'ust_yapi').tarih, g(d(greftli, '2026-05-26'), 'ust_yapi').hedef], ['2026-05-25', '2026-07-10']);
  // Greft başka dişteyse implant 3 ay bekler
  assert.equal(g(d([rec('2026-01-10', I.implant, '36'), rec('2026-01-10', I.greft, '11')], '2026-04-10'), 'ust_yapi').greftli, false);
  // Elle ertelenen üst yapı tarihi yalnızca o ameliyatı etkiler
  const ertelendi = { id: 'c', asama: 'takip', asamaTarihi: '', ustYapiTarihi: '2026-06-01', ustYapiBaz: '2026-01-10' };
  assert.equal(g(d(alindi, '2026-04-10', { kart: ertelendi }), 'ust_yapi').tarih, '2026-06-01');

  // Üst yapı diş diş kapanır; sökülen implant beklenmez
  const baslik = 'İmplant Üstü Porselen — İyileşme Başlığı (Gingiva Former) Açma / Takma';
  const yarim = [...alindi, rec('2026-04-10', baslik, '36')];
  assert.equal(g(d(yarim, '2026-04-11'), 'ust_yapi').dis, '46');
  assert.equal(g(d([...yarim, rec('2026-04-11', I.sokum, '46')], '2026-04-12'), 'ust_yapi'), undefined);

  // İyileşme başlığından sonra iş proteze geçer, ölçüyle kapanır
  assert.deepEqual([pi(d(yarim, '2026-04-17')).tarih, pi(d(yarim, '2026-04-17')).dis], ['2026-04-10', [36]]);
  assert.equal(pi(d([...yarim, rec('2026-04-18', 'İmplant Üstü Porselen — Ölçü Postu ile Ölçü (1. Ölçü)', '36')], '2026-04-19')), undefined);

  // Çekimde yalnızca dikiş işlemi girildiyse takip; düz çekim takip başlatmaz
  assert.equal(d([rec('2026-01-10', 'Çekim', '18')], '2026-01-17').takipEdilir, false);
  assert.equal(g(d([rec('2026-01-10', 'Çekim', '18'), rec('2026-01-10', 'Sütür Atma', '18')], '2026-01-17'), 'dikis').durum, 'zamani');
  assert.equal(d([rec('2026-01-10', 'Gömülü Diş Çekimi (Kemik Retansiyonlu)', '18')], '2026-01-17').gorevler.length, 0);

  // Yalnızca greft: sıradaki adım implant; implant yapılınca kapanır
  const greft = [rec('2026-01-10', I.greft, '36'), rec('2026-01-18', I.dikisAlma)];
  assert.equal(g(d(greft, '2026-05-25'), 'implant').durum, 'zamani');
  assert.equal(g(d([...greft, rec('2026-07-11', I.implant, '36')], '2026-07-12'), 'implant'), undefined);

  // Anamnez ve tarihi belirsiz implantlar takip / görev oluşturmaz; yalnızca ölçü girmek için listelenir
  const anamnezImp = d([rec('2026-01-10', I.implant, '36, 46', { not: '[Anamnez] [Tarih Belirsiz]' })], '2026-04-10');
  assert.deepEqual(
    [anamnezImp.gorevler.length, anamnezImp.ameliyatlar.length, anamnezImp.implantlar.length, anamnezImp.olcuEksik, anamnezImp.asama],
    [0, 0, 2, 2, 'bitti']
  );
  assert.ok(anamnezImp.implantlar.every((i) => i.eski));
  // Protezi yapılmış eski implant "üst yapı başladı" görünür (giriş tarihinden önce de olsa)
  const anamnezProtez = d(
    [
      rec('2026-03-01', I.implant, '36', { not: '[Anamnez]' }),
      rec('2026-02-01', 'İmplant Üstü Porselen', '36', { not: '[Anamnez]' }),
    ],
    '2026-04-10'
  );
  assert.equal(anamnezProtez.implantlar[0].ustYapida, true);
  // Tarih alanına "Belirsiz" yazılmış anamnez implantı da listelenir; tarihsiz anamnez dışı kayıt sayılmaz
  const belirsizTarih = d(
    [
      rec('Belirsiz', I.implant, '15, 16, 45', { not: '[Anamnez] [Marka: Belirsiz] [Tarih Belirsiz]' }),
      rec('2026-12-12', 'İmplant Üstü Porselen — Simantasyon / Vidalama ve Teslim', '16, 15, 45'),
      rec('', I.implant, '11'),
    ],
    '2026-12-12'
  );
  assert.deepEqual(
    [belirsizTarih.implantlar.map((i) => i.dis), belirsizTarih.olcuEksik, belirsizTarih.gorevler.length, belirsizTarih.takipEdilir],
    [['15', '16', '45'], 3, 0, true]
  );
  // Yalnızca önceden yapılmış implantı olan hasta cerrahi hastası sayılmaz (implantları hasta kartında kalır)
  const anBaslik = rec('Belirsiz', 'İmplant Üstü Porselen — İyileşme Başlığı (Gingiva Former) Açma / Takma', '36', { not: '[Tarih Belirsiz]' });
  const anImplant = rec('2026-01-10', I.implant, '36', { not: '[Anamnez]' });
  assert.deepEqual(
    [
      belirsizTarih,
      d([anImplant], '2026-02-01', { kart: { id: 'c', asama: 'hazir', asamaTarihi: '' } }),
      d([anImplant, anBaslik], '2026-02-01'),
      d([rec('2024-01-10', I.implant, '36'), rec('2024-06-10', 'İmplant Üstü Porselen — Simantasyon / Vidalama ve Teslim', '36')], '2026-02-01'),
    ].map((x) => x.cerrahiHastasi),
    [false, true, false, true] // yalnız eski başlığı olan hasta Protez sekmesinde izlenir
  );
  assert.ok(belirsizTarih.implantlar.every((i) => i.eski && i.ustYapida && i.tarih === '' && i.protez === 'takildi'));
  // Protez durumu dişin son protez işlemine göre
  const pd = (ek) => d([rec('2026-01-10', I.implant, '36'), ...ek], '2026-12-12').implantlar[0].protez;
  assert.equal(pd([]), '');
  assert.equal(pd([rec('2026-04-10', baslik, '36')]), 'devam');
  assert.equal(pd([rec('2026-04-10', baslik, '36'), rec('2026-05-10', 'İmplant Üstü Porselen — Simantasyon / Vidalama ve Teslim', '36')]), 'takildi');
  assert.equal(pd([rec('2026-05-10', 'İmplant Üstü Porselen — Simantasyon / Vidalama ve Teslim', '36'), rec('2026-06-10', 'İmplant Üstü Protez Desimantasyonu (Abutment ile Çıktı)', '36')]), 'cikti');
  assert.equal(pd([rec('2026-06-10', 'İmplant Üstü Protez Desimantasyonu (Abutment ile Çıktı)', '36'), rec('2026-06-20', 'İmplant Üstü Protez Resimantasyonu / Vidalama', '36')]), 'takildi');
  assert.equal(pd([rec('2026-05-10', 'İmplant Üstü Porselen — Simantasyon / Vidalama ve Teslim', '46')]), ''); // başka diş
  // Diş şeması özeti: marka + ölçü, sökülen hariç
  assert.deepEqual(
    C.disImplantOzetleri({
      implantlar: [
        { dis: '36', marka: 'OMNIcon', cap: 4.3, boy: 10, sokuldu: false },
        { dis: '46', marka: '', cap: null, boy: null, sokuldu: false },
        { dis: '16', marka: 'Venüs', cap: 4.3, boy: 13, sokuldu: true },
      ],
    }),
    { 36: 'OMNIcon Ø4,3 × 10 mm', 46: 'marka / ölçü girilmedi' }
  );
  assert.deepEqual(C.disImplantOzetleri(null), {});
  // Geçmiş (tarihi belirsiz) söküm, takipteki implantı da sökülmüş yapar ve üst yapı beklenmez
  const gecmisSokum = d(
    [rec('2026-01-10', I.implant, '36'), rec('Belirsiz', I.sokum, '36', { not: '[Anamnez] [Tarih Belirsiz]' })],
    '2026-04-10'
  );
  assert.deepEqual([gecmisSokum.implantlar[0].sokuldu, g(gecmisSokum, 'ust_yapi')], [true, undefined]);
  // Önceden yapılmış implantın dişine sonradan (tarihli) girilen sinüs lifting "implant zamanı" görevi açmaz
  const sonradanSinus = d(
    [rec('Belirsiz', I.implant, '16', { not: '[Anamnez] [Tarih Belirsiz]' }), rec('2026-01-10', I.kapaliSinus, '16')],
    '2026-08-01'
  );
  assert.equal(g(sonradanSinus, 'implant'), undefined);
  // Geçmiş olarak girilen sinüs lifting hiç görev açmaz
  const gecmisSinus = d(
    [rec('Belirsiz', I.implant, '16', { not: '[Anamnez] [Tarih Belirsiz]' }), rec('Belirsiz', I.kapaliSinus, '16', { not: '[Anamnez] [Tarih Belirsiz]' })],
    '2026-08-01'
  );
  assert.deepEqual([gecmisSinus.gorevler.length, gecmisSinus.ameliyatlar.length], [0, 0]);
  // Yeni ameliyat + eski implant: eski implant ameliyatın altında görünmez
  const karisik = d([rec('2026-01-10', I.implant, '36'), rec('2026-01-10', I.implant, '46', { not: '[Anamnez]' })], '2026-01-12');
  assert.deepEqual([karisik.ameliyatlar[0].implantlar.map((i) => i.dis), karisik.implantlar.length], [['36'], 2]);

  // Ameliyat öncesi aşama, ameliyat girilince kendiliğinden kapanır; kayıt silinirse geri gelir
  const hazir = { id: 'c', asama: 'hazir', asamaTarihi: '2026-01-05' };
  assert.equal(d([], '2026-01-09', { kart: hazir }).asama, 'hazir');
  assert.equal(d(imp, '2026-01-11', { kart: hazir }).asama, 'takip');
  assert.equal(d([rec('2025-10-01', I.implant, '11')], '2026-01-09', { kart: hazir }).asama, 'hazir');
  // Takipten çıkarılan hasta, yeni ameliyatla geri gelir
  const bitti = { id: 'c', asama: 'bitti', asamaTarihi: '2026-01-25' };
  assert.equal(d(imp, '2026-06-01', { kart: bitti }).gorevler.length, 0);
  assert.ok(d([...imp, rec('2026-05-28', I.implant, '11')], '2026-06-01', { kart: bitti }).gorevler.length > 0);

  // Randevusu olan iş acil sayılmaz; aylar sonraki randevu dikişi gizlemez
  const apt = (tarih) => ({ tarih, durum: 'Planlandı', baslangicSaati: '10:00' });
  assert.equal(d(imp, '2026-01-17', { appointments: [apt('2026-01-18')] }).acilGorevler.length, 0);
  assert.equal(d(imp, '2026-01-17', { appointments: [apt('2026-03-18')] }).acilGorevler.length, 1);

  // Ölçüler diş diş; eksik ölçü sayılır
  const olculu = d(imp, '2026-01-17', { olculer: [{ kayitId: imp[0].id, disNo: '36', marka: '', cap: 4.1, boy: 10 }] });
  assert.deepEqual([olculu.implantlar.length, olculu.olcuEksik], [2, 1]);
  assert.equal(C.implantOlcuMetni(olculu.implantlar[0]), 'Ø4,1 × 10 mm');
  assert.equal(olculu.implantlar[0].marka, 'Osstem');

  // Liste: kart + kayıt eşleşmesi (Türkçe harf), acil üstte
  const liste = buildCerrahiListe({
    todayIso: '2026-01-21',
    kartlar: [{ id: 'c1', hasta: 'Can', hastaId: 'h2', asama: 'hazir', asamaTarihi: '2026-01-01' }],
    hastalar: [{ id: 'h1', hasta: 'Ayşe Işık', telefon: '0555' }, { id: 'h2', hasta: 'Can' }, { id: 'h3', hasta: 'İlgisiz' }],
    records: imp.map((r) => ({ ...r, hasta: 'AYŞE IŞIK' })),
  });
  assert.deepEqual(liste.map((i) => [i.hasta, i.hastaId]), [['Ayşe Işık', 'h1'], ['Can', 'h2']]);

  // Protezi abutment ile çıkan dişte yeniden açılan başlık cerrahi takibi değildir
  const pr = 'İmplant Üstü Porselen — ';
  const protezli = [
    rec('2025-06-01', `${pr}İyileşme Başlığı (Gingiva Former) Açma / Takma`, '36'),
    rec('2025-06-12', `${pr}Ölçü Postu ile Ölçü (1. Ölçü)`, '36'),
    rec('2025-07-01', `${pr}Simantasyon / Vidalama ve Teslim`, '36'),
  ];
  const yeniden = (ek, gun = '2026-01-12') => d([...protezli, ...ek], gun);
  const desiman = rec('2026-01-10', 'İmplant Üstü Protez Desimantasyonu (Abutment ile Çıktı)', '36');
  const tekrarBaslik = rec('2026-01-10', `${pr}İyileşme Başlığı (Gingiva Former) Açma / Takma`, '36');
  assert.equal(pi(yeniden([desiman, tekrarBaslik])).yeniden, true);
  assert.equal(pi(yeniden([tekrarBaslik])).yeniden, true); // desimantasyon girilmese de protezden anlaşılır
  // Yeniden açılan başlık görev üretmez; hasta Cerrahi listesine girmez
  const tekrar = yeniden([desiman, tekrarBaslik]);
  assert.deepEqual([tekrar.gorevler, tekrar.takipEdilir, tekrar.asama], [[], false, 'bitti']);
  assert.deepEqual(
    buildCerrahiListe({ todayIso: '2026-01-12', records: [...protezli, desiman, tekrarBaslik].map((r) => ({ ...r, hasta: 'Ayşe' })) }),
    []
  );
  // Protez anamnez / tarihi belirsiz girilmiş olsa da yeniden açılış anlaşılır
  for (const eskiProtez of [
    rec('Belirsiz', 'İmplant Üstü Porselen', '36', { not: '[Anamnez] [Tarih Belirsiz]' }),
    rec('2025-06-01', 'İmplant Üstü Porselen', '36', { not: '[Anamnez]' }),
  ]) {
    const anamnezli = d([eskiProtez, tekrarBaslik], '2026-01-12');
    assert.deepEqual([anamnezli.gorevler, anamnezli.takipEdilir], [[], false]);
  }
  // Ameliyat takibindeki hastada aşama "Ameliyat Oldu" kalır
  assert.equal(yeniden([desiman, tekrarBaslik, rec('2026-01-10', I.implant, '46')]).asama, 'takip');
  // Başka dişte ilk kez açılan başlık takip edilmeye devam eder
  assert.equal(pi(yeniden([rec('2026-01-10', `${pr}İyileşme Başlığı (Gingiva Former) Açma / Takma`, '46')])).yeniden, false);
  // "Dikiş atıldı mı?" yanıtı: Hayır → dikiş hatırlatması yok; Evet → "Sütür Atma" kaydıyla 7-10 gün
  {
    const yok = { not: '[Marka: OMNIcon] Dikiş atılmadı' };
    const dikissiz = d([rec('2026-01-10', I.implant, '36', yok)], '2026-01-17');
    assert.deepEqual([g(dikissiz, 'dikis'), dikissiz.ameliyatlar[0].dikisYok], [undefined, true]);
    assert.ok(!T.cerrahiBilgiMetni({ item: dikissiz }).includes('Dikiş'));
    const b = rec('2026-01-10', `${pr}İyileşme Başlığı (Gingiva Former) Açma / Takma`, '36');
    const s = rec('2026-01-10', 'Sütür Atma', '36', { doktorId: 'baska' });
    // Dikişli başlık: dikiş alınana kadar cerrahide; ölçü randevusu varken dikiş randevulu görünür
    const ikisi = d([b, s], '2026-01-17');
    assert.deepEqual([ikisi.gorevler.map((x) => [x.tur, x.tarih, x.son]), ikisi.protezIsleri], [[['dikis', '2026-01-17', '2026-01-20']], []]);
    const olcu = (tarih) => ({ hasta: 'Ayşe Işık', tarih, baslangicSaati: '10:00', durum: 'Planlandı', islem: `${pr}Ölçü Postu ile Ölçü (1. Ölçü)`, disNo: '36' });
    assert.equal(g(d([b, s], '2026-01-17', { appointments: [olcu('2026-01-19')] }), 'dikis').randevu.tarih, '2026-01-19');
    assert.equal(g(d([b, s], '2026-01-17', { appointments: [olcu('2026-02-19')] }), 'dikis').randevu, null);
    // Ölçüye gelen hastanın dikişi de alınmıştır; erken yapılan ölçü dikişi kapatmaz
    const olcuKaydi = (tarih) => rec(tarih, `${pr}Ölçü Postu ile Ölçü (1. Ölçü)`, '36');
    assert.equal(g(d([b, s, olcuKaydi('2026-01-18')], '2026-01-18'), 'dikis'), undefined);
    assert.ok(g(d([b, s, olcuKaydi('2026-01-12')], '2026-01-18'), 'dikis'));
    assert.equal(g(d([b, s, rec('2026-01-18', I.dikisAlma)], '2026-01-18'), 'dikis'), undefined);
    // Dikişsiz başlık doğrudan proteze geçer
    assert.deepEqual([d([{ ...b, not: 'Dikiş atılmadı' }], '2026-01-17').gorevler, pi(d([{ ...b, not: 'Dikiş atılmadı' }], '2026-01-17')).dis], [[], [36]]);
    assert.deepEqual([I.implant, I.immediat, b.islem, I.greft, 'Çekim'].map(C.dikisSorulur), [true, true, true, false, false]);
  }
  // İlk açılış (öncesinde protez işlemi yok) takip edilir
  assert.ok(pi(d([protezli[0]], '2025-06-08')));

  // Anamnez / tarihi belirsiz girilen başlık: protez aşaması girilmemişse ölçü zamanı gelmiştir
  const an = '[Anamnez] [Tarih Belirsiz]';
  const eski = [
    rec('2026-12-04', I.implant, '15, 36', { not: an }),
    rec('2026-12-04', 'İmplant Üstü Porselen', '36', { not: an }),
    rec('2026-12-04', 'İmplant Üstü Porselen — İyileşme Başlığı Açma', '15', { not: an }),
  ];
  const eskiD = d(eski, '2026-12-12');
  assert.deepEqual([pi(eskiD).tarih, pi(eskiD).dis, eskiD.takipEdilir], ['', [15], true]);
  assert.deepEqual([eskiD.gorevler.length, eskiD.protezIsleri.length], [0, 1]);
  // Ölçü girilince kapanır
  assert.equal(pi(d([...eski, rec('2026-12-13', `${pr}Ölçü Postu ile Ölçü (1. Ölçü)`, '15')], '2026-12-14')), undefined);
  // Dişte protez kaydı (anamnez dahil) ya da söküm varsa beklenmez
  assert.equal(pi(d([...eski, rec('2026-12-04', 'İmplant Üstü Porselen', '15', { not: an })], '2026-12-12')), undefined);
  assert.equal(pi(d([...eski, rec('2026-12-10', I.sokum, '15')], '2026-12-12')), undefined);
  // Takipten çıkarılan hastada tekrar çıkmaz
  assert.equal(pi(d(eski, '2026-12-12', { kart: { id: 'c', asama: 'bitti', asamaTarihi: '2026-12-05' } })), undefined);

  // İmplant REF listesi
  const K = await vite.ssrLoadModule('/src/lib/implantKatalog.js');
  const kat = K.katalogBirlestir([
    { marka: 'Venüs', ref: 'SLV 4313', cap: 4.3, boy: 13 },
    { marka: 'OMNIcon', ref: 'c4310', cap: 9, boy: 9 }, // sabit listedekini ezemez
  ]);
  assert.equal(K.SABIT_KATALOG.length, 16);
  assert.deepEqual(['C-3208', 'C-3708', 'C-4310', 'C-5011', 'C-5013'].map((r) => K.SABIT_KATALOG.some((k) => k.ref === r)), [true, true, true, true, true]);
  assert.deepEqual([K.refBul(kat, 'OMNIcon', 'c 4310').cap, K.refBul(kat, 'OMNIcon', 'C4310').boy], [4.3, 10]);
  assert.equal(K.refBul(kat, 'OMNIcon', 'C-5011').boy, 11.5);
  assert.equal(K.refBul(kat, '', 'slv-4313').marka, 'Venüs'); // marka boşsa tek eşleşmeden bulunur
  assert.equal(K.refBul(kat, 'OMNIcon', 'SLV 4313'), null);
  // REF yazınca ölçü, ölçü seçince REF dolar
  const bos = { dis: '36', marka: 'OMNIcon', cap: '', boy: '', ref: '', lot: '' };
  assert.deepEqual(
    (({ cap, boy }) => [cap, boy])(K.satirEslestir(kat, bos, { ref: 'C-3708' })),
    [3.7, 8]
  );
  const capli = K.satirEslestir(kat, bos, { cap: '4,3' });
  assert.equal(capli.ref, '');
  assert.equal(K.satirEslestir(kat, capli, { boy: '10' }).ref, 'C-4310');
  const venus = K.satirEslestir(kat, { ...bos, marka: '' }, { ref: 'SLV 4313' });
  assert.deepEqual([venus.marka, venus.cap, venus.boy], ['Venüs', 4.3, 13]);
  // Ölçü değişince eski (listedeki) REF silinir; bilinmeyen REF'e dokunulmaz
  const omni = K.satirEslestir(kat, bos, { ref: 'C-4310' });
  assert.equal(K.satirEslestir(kat, omni, { boy: '9' }).ref, '');
  const yeniRef = K.satirEslestir(kat, { ...bos, marka: 'Venüs' }, { ref: 'SLV 3710' });
  assert.equal(K.satirEslestir(kat, yeniRef, { cap: '3,7' }).ref, 'SLV 3710');
  // Marka değişince başka markanın REF'i silinir
  assert.equal(K.satirEslestir(kat, omni, { marka: 'Venüs' }).ref, '');
  // Uyarı: REF listede başka ölçüyle kayıtlı
  assert.match(K.refUyarisi(kat, { marka: 'OMNIcon', ref: 'C-4310', cap: 5, boy: 10 }), /Ø4,3 × 10/);
  assert.equal(K.refUyarisi(kat, { marka: 'OMNIcon', ref: 'C-4310', cap: '4,3', boy: '10' }), '');
  assert.equal(K.refUyarisi(kat, { marka: 'Venüs', ref: 'SLV 3710', cap: 3.7, boy: 10 }), '');
  // Öğrenme: yalnızca yeni, eksiksiz, markalı REF'ler
  assert.deepEqual(
    K.ogrenilecekler(kat, [
      { marka: 'Venüs', ref: ' slv  3710 ', cap: '3,7', boy: '10' },
      { marka: 'Venüs', ref: 'SLV-3710', cap: 3.7, boy: 10 }, // aynısı
      { marka: 'Venüs', ref: 'SLV 4313', cap: 4.3, boy: 13 }, // zaten var
      { marka: 'OMNIcon', ref: 'C-4310', cap: 5, boy: 10 }, // çelişen, bilinen REF
      { marka: '', ref: 'X1', cap: 4, boy: 10 },
      { marka: 'Diğer', ref: 'X2', cap: 4, boy: 10 },
      { marka: 'Medigma', ref: 'M1', cap: 4, boy: '' },
    ]),
    [{ marka: 'Venüs', ref: 'SLV 3710', ref_anahtar: 'SLV3710', cap: 3.7, boy: 10 }]
  );

  // Bilgilendirme formu: elle teslim > köprünün gönderdiği > sırada > hata > verilmedi
  const log = (durum, createdAt, x = {}) => ({ id: `l${createdAt}`, tarih: '2026-01-10', durum, hata: '', zaman: '', createdAt, ...x });
  const bd = (bilgiler, loglar, gun = '2026-01-12', o = {}) =>
    d(imp, gun, { bilgiTakibi: true, bilgiler, bilgiLoglari: loglar, ...o });
  assert.equal(d(imp, '2026-01-12').ameliyatlar[0].bilgi, null); // tablo kurulmadıysa takip yok
  assert.deepEqual(d(imp, '2026-01-12').bilgiEksik, []);
  assert.equal(bd([], []).ameliyatlar[0].bilgi.durum, 'yok');
  assert.deepEqual(bd([], []).bilgiEksik, ['2026-01-10']);
  assert.deepEqual(bd([], [], '2026-01-25').bilgiEksik, []); // 14 günden eski ameliyatta uyarı yok
  const elden = bd([{ ameliyatTarihi: '2026-01-10', yontem: 'elden', teslimTarihi: '2026-01-10' }], []);
  assert.deepEqual([elden.ameliyatlar[0].bilgi.durum, elden.ameliyatlar[0].bilgi.yontem, elden.bilgiEksik], ['teslim', 'elden', []]);
  const sirada = bd([], [log('bekliyor', '2026-01-10T10:00')]).ameliyatlar[0].bilgi;
  assert.deepEqual([sirada.durum, sirada.logId], ['sirada', 'l2026-01-10T10:00']);
  assert.deepEqual(bd([], [log('bekliyor', '2026-01-10T10:00')]).bilgiEksik, []);
  const gitti = bd([], [log('hata', '2026-01-10T09:00'), log('gonderildi', '2026-01-10T10:00', { zaman: '2026-01-10T10:02' })]);
  assert.deepEqual([gitti.ameliyatlar[0].bilgi.durum, gitti.ameliyatlar[0].bilgi.yontem, gitti.bilgiEksik], ['teslim', 'otomatik', []]);
  const hatali = bd([], [log('hata', '2026-01-10T09:00', { hata: 'Bu numara WhatsApp hesabı kullanmıyor.' })]);
  assert.deepEqual([hatali.ameliyatlar[0].bilgi.durum, hatali.bilgiEksik], ['hata', ['2026-01-10']]);
  // Başka ameliyatın kaydı bu ameliyatı etkilemez; takipten çıkarılan ameliyat uyarı vermez
  assert.equal(bd([], [log('gonderildi', 'x', { tarih: '2026-01-03' })]).ameliyatlar[0].bilgi.durum, 'yok');
  assert.deepEqual(bd([], [], '2026-01-12', { kart: { id: 'c', asama: 'bitti', asamaTarihi: '2026-01-11' } }).bilgiEksik, []);
  // Listede formu verilmeyen hasta öne çıkar ve kayıtlar adla eşleşir
  const bilgiListe = buildCerrahiListe({
    todayIso: '2026-01-12',
    bilgiTakibi: true,
    hastalar: [{ id: 'h1', hasta: 'Ayşe Işık' }],
    records: imp,
    bilgiLoglari: [{ ...log('gonderildi', '2026-01-10T10:00'), hasta: 'AYŞE IŞIK' }],
  });
  assert.equal(bilgiListe[0].ameliyatlar[0].bilgi.durum, 'teslim');

  // Randevu taslağı: ameliyat cumartesiye ve cerraha
  const taslak = C.cerrahiRandevuTaslagi(liste[1], null, { todayIso: '2026-01-21', cerrahId: 'cerrah' });
  assert.deepEqual([taslak.tarih, taslak.doktorId, taslak.islem], ['2026-01-24', 'cerrah', I.implant]);

  // Hasta bilgilendirme metni yapılan işleme göre değişir
  const sade = T.cerrahiBilgiMetni({ item: d(imp, '2026-01-10'), klinik: 'Test' });
  assert.ok(sade.includes('17.01.2026') && sade.includes('20.01.2026') && sade.includes('10.04.2026'));
  assert.ok(!/greft|sinüs/i.test(sade));
  const kapsamli = T.cerrahiBilgiMetni({ item: d([...greftli, rec('2026-01-10', I.acikSinus)], '2026-01-10'), klinik: 'Test' });
  assert.ok(/greft/i.test(kapsamli) && /sümkür/i.test(kapsamli) && kapsamli.includes('10.07.2026'));

  // Membran tek başına da ameliyat + greft sayılır, dikişi takip edilir
  assert.ok(C.isGreftIslemi('Membran') && C.isCerrahiAmeliyat('Membran'));
  assert.ok(g(d([rec('2026-01-10', I.tekMembran, '36')], '2026-01-17'), 'dikis'));

  // Not etiketi: ekranda görünmez, diğer etiketlerle birlikte korunur
  const U = await vite.ssrLoadModule('/src/lib/utils.js');
  const etiketli = U.buildNoteWithTags({ not: 'kan sulandırıcı', implantBrand: 'Osstem', adet: 2 });
  assert.equal(etiketli, '[Marka: Osstem] [Adet: 2] kan sulandırıcı');
  assert.deepEqual([U.parseNoteMetadata(etiketli).adet, U.parseNoteMetadata(etiketli).cleanNote], [2, 'kan sulandırıcı']);
  assert.equal(U.setAdetTag(etiketli), '[Marka: Osstem] kan sulandırıcı');
  assert.equal(U.parseNoteMetadata('not').adet, 0);

  // Ek işlem adedi, malzeme bedeli ve özet
  const acik = (x) => ({ islem: I.acikSinus, disNo: '', ...x });
  assert.deepEqual(
    [C.ekIslemAdedi(acik()), C.ekIslemAdedi(acik(), 3), C.ekIslemAdedi(acik({ disNo: '16, 17' }), 3), C.ekIslemAdedi(acik({ disNo: '16', adet: '2' }))],
    [1, 3, 2, 2]
  );
  const prim = (islem) => U.getProcedureUnitPrim(islem, []);
  const ucret = (islem) => U.getProcedureDefaultFee(islem, []);
  const bedel = (e) => C.malzemeBedeli(e, ucret);
  assert.deepEqual(['0,25', '0.5', '1,5', '', 'x'].map((cc) => bedel({ islem: I.greft, cc })), [2500, 5000, 15000, 0, 0]);
  assert.deepEqual([bedel({ islem: I.greft, cc: '0,5', ucret: '1500' }), bedel({ islem: I.greft, cc: '1', ucret: '0' })], [1500, 0]);
  assert.deepEqual([bedel({ islem: I.tekMembran, adet: '2' }), bedel({ islem: I.kapaliSinus })], [20000, null]);
  const ozet = C.ameliyatOzeti({
    implantlar: [{ dis: '16' }, { dis: '17' }],
    ekIslemler: [acik(), { islem: I.greft, cc: '0,5' }, { islem: I.tekMembran }, { islem: I.kapaliSinus, disNo: '26' }],
    birimPrim: prim,
    birimUcret: ucret,
  });
  assert.deepEqual([ozet.prim.map((p) => p.etiket), ozet.toplamPrim], [['İmplant (2)', 'Açık Sinüs (2)'], 4000]);
  assert.deepEqual(ozet.malzeme, [{ etiket: 'Kemik tozu 0,5 cc', tutar: 5000 }, { etiket: 'Membran (1)', tutar: 10000 }]);

  // Defter formatı
  const r = (baslangicSaati, hasta, islem, x = {}) => ({ tarih: '2026-12-19', baslangicSaati, hasta, islem, durum: 'Planlandı', doktorId: 'cerrah', disNo: '', not: '', ...x });
  const e = C.defterEtiketi;
  assert.equal(e(r('', 'A', I.implant, { not: '[Adet: 2]', disNo: '36' }), { implantSayisi: 5 }), `2 × ${I.implant}`);
  assert.equal(e(r('', 'A', I.implant, { disNo: '36, 37, 46' }), { implantSayisi: 5 }), `3 × ${I.implant}`);
  assert.equal(e(r('', 'A', I.implant, { disNo: 'Üst Çene' }), { implantSayisi: 5 }), `5 × ${I.implant}`);
  assert.equal(e(r('', 'A', I.implant)), I.implant);
  assert.equal(e(r('', 'A', I.immediat, { disNo: '11' })), `1 × ${I.immediat}`);
  assert.deepEqual([e(r('', 'A', baslik, { not: '[Adet: 12]' })), e(r('', 'A', baslik), { implantSayisi: 4 })], [`12 × ${baslik}`, baslik]);
  assert.deepEqual([e(r('', 'A', I.kontrol)), e(r('', 'A', I.acikSinus))], [I.kontrol, I.acikSinus]);
  assert.equal(e(r('', 'A', 'İmplant Üstü Porselen — Ölçü Postu ile Ölçü (1. Ölçü)')), 'İmplant Üstü Porselen — Ölçü Postu ile Ölçü (1. Ölçü)');
  const gunListe = C.cerrahiGunListesi({
    tarih: '2026-12-19',
    doktorId: 'cerrah',
    items: [{ hasta: 'Şahin Atmaca', implantSayisi: 3 }],
    randevular: [
      r('15:00', 'Funda Cihanteke', I.immediat, { disNo: '11' }),
      r('10:00', 'İhsan Yağmur', baslik, { not: '[Adet: 12]' }),
      r('14:00', 'ŞAHİN ATMACA', I.implant),
      r('13:00', 'Oğuzhan Akıncı', I.kontrol),
      r('16:40', 'Ünzile Şahin', baslik),
      // Ameliyat işlenince aynı saatte ayrı satır olan işlemler tek satırda toplanır
      r('17:00', 'Özlem Çimen', I.greft, { durum: 'Tamamlandı' }),
      r('17:00', 'Özlem Çimen', I.implant, { durum: 'Tamamlandı', disNo: '36, 37' }),
      r('11:00', 'İptal Eden', I.implant, { durum: 'İptal' }),
      r('11:00', 'Başka Hekim', I.implant, { doktorId: 'x' }),
      r('11:00', 'Başka Gün', I.implant, { tarih: '2026-12-20' }),
    ],
  });
  assert.equal(
    C.cerrahiGunMetni(gunListe),
    [
      '19.12.2026',
      `10:00 — İhsan Yağmur (12 × ${baslik})`,
      `13:00 — Oğuzhan Akıncı (${I.kontrol})`,
      `14:00 — ŞAHİN ATMACA (3 × ${I.implant})`,
      `15:00 — Funda Cihanteke (1 × ${I.immediat})`,
      `16:40 — Ünzile Şahin (${baslik})`,
      `17:00 — Özlem Çimen (${I.greft} + 2 × ${I.implant})`,
    ].join('\n')
  );
  assert.equal(C.cerrahiGunOzeti(gunListe), '6 hasta · 6 implant · 13 iyileşme başlığı');
  assert.deepEqual([C.sonrakiCumartesi('2026-12-14'), C.sonrakiCumartesi('2026-12-19')], ['2026-12-19', '2026-12-19']);
} finally {
  await vite.close();
}
console.log('✓ Cerrahi testleri geçti');
