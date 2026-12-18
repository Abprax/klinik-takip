// Ortodonti takibi: aşamalar, kontrol tarihi hesabı ve takip listesi.
// Saf modüldür (veritabanı / React bağımlılığı yoktur).

export const ORTO_KATEGORI = 'Ortodonti';
export const ORTO_YAKLASAN_GUN = 3;
export const ORTO_VARSAYILAN_PRIM = 55;

export const ORTO_ASAMALAR = [
  { id: 'ilk_muayene', label: 'İlk Muayene', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  { id: 'on_tedavi', label: 'Ön Tedavi', cls: 'bg-amber-50 text-amber-900 border-amber-200' },
  { id: 'hazir', label: 'Başlamaya Hazır', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
  { id: 'aktif', label: 'Aktif', cls: 'bg-violet-50 text-violet-800 border-violet-200' },
  { id: 'pekistirme', label: 'Pekiştirme', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  { id: 'bitti', label: 'Bitti', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  { id: 'birakti', label: 'Bıraktı', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
];
export const ORTO_TURLER = [
  { id: 'metal', label: 'Metal Tel' },
  { id: 'estetik', label: 'Estetik Tel' },
  { id: 'plak', label: 'Şeffaf Plak' },
];
export const ORTO_CENELER = [
  { id: 'cift', label: 'Üst + Alt', bolge: 'Tüm Çene (Alt + Üst)' },
  { id: 'ust', label: 'Üst Çene', bolge: 'Üst Çene' },
  { id: 'alt', label: 'Alt Çene', bolge: 'Alt Çene' },
];
/** Çene bazlı pekiştirme durumu (üst / alt ayrı; aynı çenede tek seçim) */
export const ORTO_PEKISTIRME_TURLERI = [
  { id: 'tel_plan', label: 'Sabit Tel (Planlandı)', short: 'Tel (Planlandı)' },
  { id: 'tel', label: 'Sabit Tel (Retainer)', short: 'Sabit Tel' },
  { id: 'essix_olcu', label: 'Essix (Ölçüde)', short: 'Essix (Ölçüde)' },
  { id: 'essix', label: 'Essix (Teslim)', short: 'Essix (Teslim)' },
];
export const ORTO_ARALIKLAR = [
  { id: '1h', label: '1 hafta' },
  { id: '2h', label: '2 hafta' },
  { id: '3h', label: '3 hafta' },
  { id: '4h', label: '4 hafta' },
  { id: '1a', label: '1 ay' },
  { id: '6h', label: '6 hafta' },
  { id: '2a', label: '2 ay' },
  { id: '3a', label: '3 ay' },
  { id: '6a', label: '6 ay' },
  { id: '12a', label: '1 yıl' },
];

export const ORTO_ISLEM = {
  muayene: 'Ortodontik Muayene & Analiz',
  kontrol: 'Ortodontik Aylık Kontrol / Aktivasyon',
  metal: 'Sabit Ortodontik Tedavi (Metal Braket)',
  estetik: 'Sabit Ortodontik Tedavi (Estetik Braket)',
  plak: 'Şeffaf Plak (Aligner) Tedavisi',
  sokum: 'Braket Sökümü (Debonding)',
  pekistirme: 'Pekiştirme Apareyi (Retainer)',
  essixOlcu: 'Pekiştirme Plağı (Essix) — Ölçü',
  essixTeslim: 'Pekiştirme Plağı (Essix) — Teslim',
  sabitTel: 'Sabit Pekiştirme Teli (Lingual Retainer)',
  tamir: 'Braket Kopması / Tel Tamiri',
};
/** Seansta işlenince karttaki çene pekiştirme durumunu güncelleyen işlemler */
export const ORTO_PEKISTIRME_ISLEMDEN = {
  [ORTO_ISLEM.essixOlcu]: 'essix_olcu',
  [ORTO_ISLEM.essixTeslim]: 'essix',
  [ORTO_ISLEM.sabitTel]: 'tel',
};
const SOKUM_PEKISTIRME_ISLEMLERI = new Set([
  ORTO_ISLEM.sokum,
  ORTO_ISLEM.pekistirme,
  ORTO_ISLEM.essixOlcu,
  ORTO_ISLEM.essixTeslim,
  ORTO_ISLEM.sabitTel,
]);
const BASLANGIC_ISLEMLERI = new Set([ORTO_ISLEM.metal, ORTO_ISLEM.estetik, ORTO_ISLEM.plak]);
// Muayene ve kopan braket tamiri aylık kontrol yerine geçmez, sonraki kontrolü ötelemez.
const KONTROL_SAYILMAYAN = new Set([ORTO_ISLEM.muayene, ORTO_ISLEM.tamir]);
const ISLEMDEN_TUR = {
  [ORTO_ISLEM.metal]: 'metal',
  [ORTO_ISLEM.estetik]: 'estetik',
  [ORTO_ISLEM.plak]: 'plak',
};

/** Randevuya / seansa kendiliğinden gelecek işlem: takipteyse kontrol, hazırsa kararlaştırılan tedavi. */
export function ortoVarsayilanIslem(item) {
  if (item?.takipte) return ORTO_ISLEM.kontrol;
  if (item?.asama === 'hazir' && item.tedaviTuru) return ORTO_ISLEM[item.tedaviTuru];
  return ORTO_ISLEM.muayene;
}

export const ORTO_RANDEVU_ISLEM_GRUPLARI = [
  { id: 'kontrol', label: 'Aylık Kontrol' },
  { id: 'baslangic', label: 'Tel / Plak Başlangıç' },
  { id: 'muayene', label: 'Muayene' },
  { id: 'sokum_pekistirme', label: 'Söküm / Pekiştirme' },
  { id: 'tamir', label: 'Tamir' },
  { id: 'diger', label: 'Diğer' },
];
export function ortoRandevuIslemGrubu(islem) {
  if (islem === ORTO_ISLEM.kontrol) return 'kontrol';
  if (BASLANGIC_ISLEMLERI.has(islem)) return 'baslangic';
  if (islem === ORTO_ISLEM.muayene) return 'muayene';
  if (SOKUM_PEKISTIRME_ISLEMLERI.has(islem)) return 'sokum_pekistirme';
  if (islem === ORTO_ISLEM.tamir) return 'tamir';
  return 'diger';
}

const randevuZamani = (r) => `${r.tarih} ${r.baslangicSaati}`;
export const randevuSirala = (a, b) => randevuZamani(a).localeCompare(randevuZamani(b));
/** Randevulu hasta listesi: en yakın randevu, sonra hasta adı */
export const randevuluSirala = (a, b) =>
  randevuSirala(a.randevular[0], b.randevular[0]) || a.hasta.localeCompare(b.hasta, 'tr-TR');

/** Seçili işlem grubunda randevusu olan hastalar; randevuları o gruba daraltılır ve ona göre sıralanır. */
export function randevuIslemFiltrele(liste, grupBul, grup) {
  if (grup === 'tumu') return liste;
  return liste
    .map((i) => ({ ...i, randevular: i.randevular.filter((r) => grupBul(r.islem) === grup) }))
    .filter((i) => i.randevular.length > 0)
    .sort(randevuluSirala);
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const trLower = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const labelOf = (list, id) => list.find((x) => x.id === id)?.label || '';

export const ortoAsama = (id) => ORTO_ASAMALAR.find((a) => a.id === id) || ORTO_ASAMALAR[0];
export const ortoAralikLabel = (id) => labelOf(ORTO_ARALIKLAR, id) || id;
export const ortoTurLabel = (id) => labelOf(ORTO_TURLER, id);
export const ortoCeneLabel = (id) => labelOf(ORTO_CENELER, id);
export const ortoTedaviLabel = (k) =>
  [ortoTurLabel(k?.tedaviTuru), ortoCeneLabel(k?.cene)].filter(Boolean).join(' · ');
export const ortoPekistirmeLabel = (id) => {
  const t = ORTO_PEKISTIRME_TURLERI.find((x) => x.id === id);
  return t ? t.short || t.label : '';
};
/** "Üst + Alt: Sabit Tel" / "Üst: Essix (Ölçüde) · Alt: Sabit Tel" / "" */
export function ortoPekistirmeOzet(k) {
  const ust = ortoPekistirmeLabel(k?.pekistirmeUst);
  const alt = ortoPekistirmeLabel(k?.pekistirmeAlt);
  if (ust && alt && k.pekistirmeUst === k.pekistirmeAlt) return `Üst + Alt: ${ust}`;
  return [ust && `Üst: ${ust}`, alt && `Alt: ${alt}`].filter(Boolean).join(' · ');
}
/** Essix ölçüsü alınmış, plak henüz teslim edilmemiş */
export const ortoPlakBekliyor = (k) => k?.pekistirmeUst === 'essix_olcu' || k?.pekistirmeAlt === 'essix_olcu';
/** Tel 1 ay, plak 2 hafta, pekiştirme 3 ay. */
export function varsayilanAralik(tur, asama = '') {
  if (asama === 'pekistirme') return '3a';
  return tur === 'plak' ? '2h' : '1a';
}

const toUtc = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
export function gunFarki(fromIso, toIso) {
  if (!ISO.test(fromIso || '') || !ISO.test(toIso || '')) return null;
  return Math.round((toUtc(toIso) - toUtc(fromIso)) / 86400000);
}

/** "2h" / "1a" aralığını tarihe ekler. Ay sonunda taşma olmaz (31 Oca + 1 ay = 28/29 Şub). */
export function aralikEkle(iso, aralik) {
  const m = /^(\d{1,2})([ha])$/.exec(String(aralik || ''));
  if (!ISO.test(iso || '') || !m) return '';
  const n = Number(m[1]);
  if (m[2] === 'h') return new Date(toUtc(iso) + n * 7 * 86400000).toISOString().slice(0, 10);
  const [y, mo, d] = iso.split('-').map(Number);
  const ay = new Date(Date.UTC(y, mo - 1 + n, 1));
  const sonGun = new Date(Date.UTC(ay.getUTCFullYear(), ay.getUTCMonth() + 1, 0)).getUTCDate();
  ay.setUTCDate(Math.min(d, sonGun));
  return ay.toISOString().slice(0, 10);
}

export function isOrtoKategori(kategori) {
  return trLower(kategori) === trLower(ORTO_KATEGORI);
}

/**
 * Orto kartı + o hastanın kayıtlarından güncel durumu çıkarır.
 * Son kontrol kayıtlardan okunur; böylece bir kayıt silinir / düzeltilirse takip tarihi de düzelir.
 * Elle girilen sonraki kontrol tarihi, girildikten sonra yeni bir kontrol işlenene kadar geçerlidir.
 */
export function hesaplaOrtoDurum({ kart, records = [], appointments = [], payments = [], todayIso }) {
  const gecerli = records.filter(
    (r) =>
      ISO.test(r.tarih || '') && r.tarih <= todayIso && !String(r.not || '').includes('[Anamnez]')
  );
  const baslangiclar = gecerli
    .filter((r) => BASLANGIC_ISLEMLERI.has(r.islem))
    .sort((a, b) => a.tarih.localeCompare(b.tarih));

  // Tel / plak takıldıysa aşama kartta güncellenmemiş olsa da tedavi başlamıştır.
  const basladi = baslangiclar.length > 0;
  const asama =
    basladi && ['ilk_muayene', 'on_tedavi', 'hazir'].includes(kart.asama) ? 'aktif' : kart.asama;
  const baslangic = kart.baslangicTarihi || baslangiclar[0]?.tarih || '';
  const sonBaslangic = baslangiclar[baslangiclar.length - 1];
  const tedaviTuru = kart.tedaviTuru || ISLEMDEN_TUR[sonBaslangic?.islem] || '';
  const takipte = asama === 'aktif' || asama === 'pekistirme';

  const kontroller = gecerli.filter((r) => !KONTROL_SAYILMAYAN.has(r.islem)).map((r) => r.tarih);
  const sonKontrol = [kart.sonKontrol, takipte ? baslangic : '', ...kontroller]
    .filter((t) => ISO.test(t || '') && t <= todayIso)
    .sort()
    .pop() || '';
  const elleSonraki = ISO.test(kart.sonrakiKontrol || '') && sonKontrol <= String(kart.sonrakiKontrolBaz || '');
  const sonrakiKontrol = !takipte
    ? ''
    : elleSonraki
    ? kart.sonrakiKontrol
    : aralikEkle(sonKontrol, kart.kontrolAraligi);

  const planli = appointments.filter((a) => a.durum === 'Planlandı' && a.tarih >= todayIso).sort(randevuSirala);
  const randevu = planli[0] || null;

  const kalanGun = gunFarki(todayIso, sonrakiKontrol);
  let takip = '';
  if (takipte) {
    if (randevu) takip = 'randevulu';
    else if (!sonrakiKontrol) takip = 'belirsiz';
    else if (kalanGun < 0) takip = 'gecmis';
    else if (kalanGun <= ORTO_YAKLASAN_GUN) takip = 'yaklasan';
    else takip = 'normal';
  }

  const ortoOdemeler = payments.filter((p) => p.ortoTur);
  const anlasilan = round2(ortoOdemeler.reduce((s, p) => s + (Number(p.toplamTutar) || 0), 0));
  const odenen = round2(ortoOdemeler.reduce((s, p) => s + (Number(p.tutar) || 0), 0));
  const yuzde = kart.primYuzde;
  const pay = (tutar) => (yuzde === null || yuzde === undefined ? null : round2((tutar * yuzde) / 100));
  const bugunOdenen = round2(
    ortoOdemeler
      .filter((p) => p.ortoTur === 'orto' && p.tarih === todayIso)
      .reduce((s, p) => s + (Number(p.tutar) || 0), 0)
  );
  const sonOdeme =
    ortoOdemeler
      .filter((p) => (Number(p.tutar) || 0) > 0 && p.ortoTur === 'orto')
      .map((p) => p.tarih)
      .sort()
      .pop() || '';

  const gecenGun = takipte ? gunFarki(baslangic, todayIso) : null;
  return {
    ...kart,
    kartAsama: kart.asama,
    kartSonKontrol: kart.sonKontrol || '',
    asama,
    tedaviTuru,
    baslangic,
    takipte,
    takip,
    sonKontrol,
    sonrakiKontrol,
    elleSonraki: takipte && elleSonraki,
    kalanGun,
    randevu,
    randevular: planli,
    kacinciAy: gecenGun === null || gecenGun < 0 ? null : Math.floor(gecenGun / 30.4375) + 1,
    sokumVar: asama === 'aktif' && gecerli.some(
      (r) => r.islem === ORTO_ISLEM.sokum && r.tarih >= (sonBaslangic?.tarih || baslangic)
    ),
    anlasilan,
    odenen,
    kalan: round2(anlasilan - odenen),
    sonOdeme,
    bugunOdenen,
    plakBekliyor: ortoPlakBekliyor(kart),
    hekimToplam: pay(anlasilan),
    hekimOdenen: pay(odenen),
    hekimBugun: pay(bugunOdenen),
  };
}

const TAKIP_SIRA = { gecmis: 0, belirsiz: 1, yaklasan: 2, normal: 4, randevulu: 5, '': 6 };

/** Tüm orto kartları için durum listesi (en acil en üstte), kartı açılmamış orto hastaları ve randevulular. */
export function buildOrtoListe({ kartlar = [], records = [], appointments = [], payments = [], todayIso }) {
  const grupla = (rows) => {
    const map = new Map();
    rows.forEach((r) => {
      const key = trLower(r.hasta);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(r);
    });
    return map;
  };
  const rec = grupla(records);
  const apt = grupla(appointments);
  const pay = grupla(payments);

  const items = kartlar
    .map((kart) => {
      const key = trLower(kart.hasta);
      return hesaplaOrtoDurum({
        kart,
        records: rec.get(key) || [],
        appointments: apt.get(key) || [],
        payments: pay.get(key) || [],
        todayIso,
      });
    })
    .sort(
      (a, b) =>
        TAKIP_SIRA[a.takip] - TAKIP_SIRA[b.takip] ||
        (a.sonrakiKontrol || '9999').localeCompare(b.sonrakiKontrol || '9999') ||
        a.hasta.localeCompare(b.hasta, 'tr-TR')
    );

  const kartli = new Set(kartlar.map((k) => trLower(k.hasta)));
  const kartsiz = new Map();
  [...records, ...appointments].forEach((r) => {
    const key = trLower(r.hasta);
    if (key && isOrtoKategori(r.kategori) && !kartli.has(key) && !kartsiz.has(key)) kartsiz.set(key, r.hasta);
  });

  // Muayene gibi orto kategorisinde olmayan randevular da sayılır: çağıran yalnızca orto randevularını verir
  const kartsizRandevulu = [...apt.entries()]
    .filter(([key]) => key && !kartli.has(key))
    .map(([key, rows]) => {
      const randevular = rows.filter((a) => a.durum === 'Planlandı' && a.tarih >= todayIso).sort(randevuSirala);
      return { id: `kartsiz:${key}`, hasta: rows[0].hasta, kartsiz: true, randevu: randevular[0] || null, randevular };
    });
  const randevuluHastalar = [...items, ...kartsizRandevulu].filter((i) => i.randevular.length > 0).sort(randevuluSirala);

  return {
    items,
    kartsizHastalar: Array.from(kartsiz.values()).sort((a, b) => a.localeCompare(b, 'tr-TR')),
    randevuluHastalar,
  };
}

export function findOrtoItem(items, hastaAdi) {
  const key = trLower(hastaAdi);
  return (items || []).find((i) => trLower(i.hasta) === key) || null;
}

/** Randevusu olmayan hastaya elle gönderilecek kontrol hatırlatması. */
export function ortoKontrolMesaji(item, klinik = 'Kliniğimiz') {
  const ad = String(item?.hasta || '').trim();
  const gecikti = item?.takip === 'gecmis';
  return [
    `Merhaba ${ad},`,
    gecikti
      ? 'ortodonti kontrol zamanınız geçmiş görünüyor.'
      : 'ortodonti kontrol zamanınız yaklaştı.',
    'Size uygun bir randevu planlayabilmemiz için bu mesaja yanıt verebilirsiniz.',
    `Sağlıklı günler dileriz. ${klinik}`,
  ].join(' ');
}
