// Ortodonti takibi: aşamalar, kontrol tarihi hesabı ve takip listesi.
// Saf modüldür (veritabanı / React bağımlılığı yoktur).
import { roundMoney } from './money.js';

export const ORTO_KATEGORI = 'Ortodonti';
export const ORTO_YAKLASAN_GUN = 3;
/** Randevu, kontrol gününden (gecikmişte bugünden) en çok bu kadar gün sonraysa kontrol randevusu sayılır */
export const ORTO_RANDEVU_TOLERANS_GUN = 14;
export const ORTO_VARSAYILAN_PRIM = 55;

export const ORTO_ASAMALAR = [
  { id: 'ilk_muayene', label: 'İlk Muayene', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  { id: 'on_tedavi', label: 'Ön Tedavi', cls: 'bg-amber-50 text-amber-900 border-amber-200' },
  { id: 'hazir', label: 'Başlamaya Hazır', cls: 'bg-lime-50 text-lime-900 border-lime-200' },
  { id: 'aktif', label: 'Aktif Ortodontik Tedavi', cls: 'bg-violet-600 text-white border-violet-600' },
  { id: 'pekistirme', label: 'Pekiştirme (Retainer)', cls: 'bg-teal-600 text-white border-teal-600' },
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
  { id: 'tel_plan', label: 'Lingual Retainer (Planlandı)', short: 'Lingual Retainer (Planlandı)' },
  { id: 'tel', label: 'Lingual Retainer', short: 'Lingual Retainer' },
  { id: 'essix_olcu', label: 'Essix Plak (Teslim Bekliyor)', short: 'Essix Plak (Teslim Bekliyor)' },
  { id: 'essix', label: 'Essix Plak', short: 'Essix Plak' },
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
  plakOlcu: 'Şeffaf Plak (Aligner) — Ölçü',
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
const KONTROL_ISLEMLERI = new Set([ORTO_ISLEM.kontrol, ORTO_ISLEM.tamir]);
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
  if (BASLANGIC_ISLEMLERI.has(islem) || islem === ORTO_ISLEM.plakOlcu) return 'baslangic';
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
const round2 = roundMoney;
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
/** Essix ölçüsü alınmış, plak henüz teslim edilmemiş (tedaviyi bırakan hasta beklemez) */
export const ortoPlakBekliyor = (k) =>
  k?.asama !== 'birakti' && (k?.pekistirmeUst === 'essix_olcu' || k?.pekistirmeAlt === 'essix_olcu');

/**
 * İşlem kaydının bölge / diş alanından çene(ler)i: ['ust'], ['alt'], ['ust', 'alt'] ya da [].
 * Bölge yazılmamışsa tek çeneli tedavide kartın çenesi kullanılır; çift çenede tahmin edilmez.
 */
export function ortoKayitCeneleri(disNo, kartCene = '') {
  const t = trLower(disNo);
  if (t) {
    const ust = t.includes('üst');
    const alt = t.includes('alt');
    if (t.includes('tüm') || (ust && alt)) return ['ust', 'alt'];
    if (ust) return ['ust'];
    if (alt) return ['alt'];
    // FDI diş numarası: 1x/2x/5x/6x üst, 3x/4x/7x/8x alt
    const set = new Set();
    for (const m of t.matchAll(/(?:^|\D)([1-8])[1-8](?!\d)/g)) set.add('1256'.includes(m[1]) ? 'ust' : 'alt');
    if (set.size) return ['ust', 'alt'].filter((c) => set.has(c));
  }
  return kartCene === 'ust' || kartCene === 'alt' ? [kartCene] : [];
}

/** Tedavi çeneleri: tek çeneli tedavide o çene, çift / belirsizde ikisi */
export const ortoTedaviCeneleri = (cene) => (cene === 'ust' || cene === 'alt' ? [cene] : ['ust', 'alt']);

/** Verilen tarihten sonra tedavi edilen bütün çenelerin söküldüğü işlenmiş mi? Bölgesiz söküm tümü sayılır. */
function sokumTamam(records, kartCene, sonrasi) {
  const sokulen = new Set();
  records
    .filter((r) => r.islem === ORTO_ISLEM.sokum && r.tarih >= (sonrasi || ''))
    .forEach((r) => {
      const c = ortoKayitCeneleri(r.disNo, kartCene);
      (c.length ? c : ['ust', 'alt']).forEach((x) => sokulen.add(x));
    });
  return ortoTedaviCeneleri(kartCene).every((c) => sokulen.has(c));
}

// Aynı gün hem ölçü hem teslim işlendiyse teslim sonradır.
const PEKISTIRME_SIRA = { essix_olcu: 1, essix: 2, tel: 2 };

/** Kayıtlardan çene başına son pekiştirme durumu: { ust: { durum, tarih } | null, alt: ... } */
function pekistirmeKayitlardan(records, kartCene) {
  const sonuc = { ust: null, alt: null };
  records.forEach((r) => {
    const durum = ORTO_PEKISTIRME_ISLEMDEN[r.islem];
    if (!durum) return;
    ortoKayitCeneleri(r.disNo, kartCene).forEach((c) => {
      const o = sonuc[c];
      if (!o || r.tarih > o.tarih || (r.tarih === o.tarih && PEKISTIRME_SIRA[durum] >= PEKISTIRME_SIRA[o.durum])) {
        sonuc[c] = { durum, tarih: r.tarih };
      }
    });
  });
  return sonuc;
}

/**
 * Kart ile kayıtlardan çenenin geçerli pekiştirme durumu. Kayıt varsa o esastır (kayıt silinirse durum da
 * düzelir); kartta kayıttan daha yeni tarihli elle düzeltme varsa kart geçerlidir.
 */
function pekistirmeEtkin(kartDurum, kartTarih, kayit) {
  if (!kayit) return kartDurum || '';
  if (ISO.test(kartTarih || '') && kartTarih > kayit.tarih) return kartDurum || '';
  return kayit.durum;
}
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

export function gunEkle(iso, n) {
  if (!ISO.test(iso || '')) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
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

const anamnezKaydi = (r) => String(r.not || '').includes('[Anamnez]');

/**
 * Kartı olmayan hastanın aşaması, yalnızca kanıttan: işlem kayıtları, yoksa randevuları.
 * Anlaşılamıyorsa "" döner (tahmin edilmez).
 */
export function ortoKayittanAsama(records = [], appointments = []) {
  const islemler = new Set(records.map((r) => r.islem));
  const varMi = (set) => [...set].some((i) => islemler.has(i));
  if (varMi(BASLANGIC_ISLEMLERI)) {
    // Bir çenesi sökülen, diğeri süren hasta aktiftir
    const son = (cene, test) =>
      records
        .filter((r) => {
          const c = ortoKayitCeneleri(r.disNo);
          return test(r.islem) && (!c.length || c.includes(cene));
        })
        .map((r) => r.tarih)
        .sort()
        .pop() || '';
    const suren = ['ust', 'alt'].some((c) => {
      const basla = son(c, (i) => BASLANGIC_ISLEMLERI.has(i));
      return basla && son(c, (i) => i === ORTO_ISLEM.sokum || i === ORTO_ISLEM.essixTeslim) < basla;
    });
    return suren ? 'aktif' : 'pekistirme';
  }
  if (varMi(SOKUM_PEKISTIRME_ISLEMLERI)) return 'pekistirme';
  if (varMi(KONTROL_ISLEMLERI)) return 'aktif';
  if (islemler.has(ORTO_ISLEM.plakOlcu)) return 'hazir';
  const randevular = new Set(appointments.map((a) => ortoRandevuIslemGrubu(a.ortoIslem || a.islem)));
  if (randevular.has('kontrol') || randevular.has('tamir')) return 'aktif';
  if (randevular.has('baslangic')) return 'hazir';
  return islemler.has(ORTO_ISLEM.muayene) || randevular.has('muayene') ? 'ilk_muayene' : '';
}

/**
 * Orto işlemi ya da randevusu olup kartı açılmamış hastalar için kendiliğinden kart. Veritabanına yazılmaz,
 * her yüklemede yeniden türetilir; ilk seansta ya da bilgileri tamamlanınca gerçek karta dönüşür.
 */
function otomatikOrtoKartlari({ kartli, records, izRandevulari, hastalar, doktorId, primYuzde, haric, todayIso }) {
  const izler = new Map();
  const ekle = (rows, alan) =>
    rows.forEach((r) => {
      const key = trLower(r.hasta);
      if (!key || kartli.has(key) || haric(r.hasta)) return;
      if (!izler.has(key)) izler.set(key, { hasta: String(r.hasta).trim(), records: [], appointments: [] });
      izler.get(key)[alan].push(r);
    });
  ekle(records.filter((r) => isOrtoKategori(r.kategori) && !anamnezKaydi(r) && r.tarih <= todayIso), 'records');
  ekle(izRandevulari, 'appointments');
  const profiller = new Map(hastalar.map((h) => [trLower(h.hasta), h]));
  return [...izler.entries()].map(([key, iz]) => {
    const profil = profiller.get(key);
    const asama = ortoKayittanAsama(iz.records, iz.appointments);
    return {
      id: `otomatik:${key}`,
      otomatik: true,
      asamaBelirsiz: !asama,
      kanit: iz,
      hastaId: profil?.id || '',
      hasta: profil?.hasta || iz.hasta,
      telefon: profil?.telefon || '',
      doktorId,
      asama: asama || 'ilk_muayene',
      tedaviTuru: '',
      cene: '',
      pekistirmeUst: '',
      pekistirmeAlt: '',
      pekistirmeUstTarih: '',
      pekistirmeAltTarih: '',
      pekistirmeBaslangic: '',
      baslangicTarihi: '',
      sonKontrol: '',
      sonrakiKontrol: '',
      sonrakiKontrolBaz: '',
      kontrolAraligi: varsayilanAralik('', asama),
      primYuzde,
      not: '',
    };
  });
}

/** Seans penceresinde "takılı olan" seçenekleri: tedavi ya da pekiştirme */
export const ORTO_TAKILI = [
  ...ORTO_TURLER,
  { id: 'tel', label: 'Lingual Retainer' },
  { id: 'essix', label: 'Essix Plak' },
];
const TEDAVI_TURLERI = new Set(ORTO_TURLER.map((t) => t.id));

/** Seansta öğrenilen süren tedaviler, çene çene (söküm hangi çenede tel kaldığını buradan bilir) */
export const ortoCevapDonemleri = (cevap = {}) =>
  ['ust', 'alt']
    .filter((cene) => TEDAVI_TURLERI.has(cevap[cene]))
    .map((cene) => ({ key: `cevap:${cene}`, cene, tur: cevap[cene], acik: true }));

/**
 * Seansta tamamlanan eksik bilgilerden karta yazılacak alanlar (yalnızca değişenler).
 * cevap: { ust, alt, baslangic }; boş cevap hiçbir şeyi değiştirmez. seans: { islem, tarih, disNo }.
 */
export function ortoEksikYama(item, cevap = {}, seans = {}) {
  const { ust = '', alt = '', baslangic = '' } = cevap;
  const tedavi = (t) => (TEDAVI_TURLERI.has(t) ? t : '');
  const tUst = tedavi(ust);
  const tAlt = tedavi(alt);
  const yama = {};
  if (item.otomatik) {
    // Söküm aşamayı kendi işler ("Pekiştirme aşamasına al"); öteki işlemler kanıta eklenir
    const { records, appointments } = item.kanit;
    const sokum = seans.islem === ORTO_ISLEM.sokum;
    yama.asama =
      ortoKayittanAsama(seans.islem && !sokum ? [...records, seans] : records, appointments) ||
      (sokum ? 'aktif' : 'ilk_muayene');
    if (sokum && yama.asama === 'ilk_muayene') yama.asama = 'aktif';
    yama.kontrolAraligi = varsayilanAralik('', yama.asama);
  }
  if (baslangic) yama.baslangicTarihi = baslangic;
  if (tUst || tAlt) {
    yama.asama = 'aktif';
    yama.tedaviTuru = tUst || tAlt;
    yama.cene = tUst && tAlt ? 'cift' : tUst ? 'ust' : 'alt';
    if (item.otomatik || item.kontrolAraligi === varsayilanAralik('', item.asama)) {
      yama.kontrolAraligi = varsayilanAralik(yama.tedaviTuru);
    }
  } else if (ust || alt) {
    yama.asama = 'pekistirme';
    yama.kontrolAraligi = varsayilanAralik('', 'pekistirme');
  }
  if (ust && !tUst) Object.assign(yama, { pekistirmeUst: ust, pekistirmeUstTarih: seans.tarih });
  if (alt && !tAlt) Object.assign(yama, { pekistirmeAlt: alt, pekistirmeAltTarih: seans.tarih });
  return yama;
}

/**
 * Orto kartı + o hastanın kayıtlarından güncel durumu çıkarır.
 * Son kontrol kayıtlardan okunur; böylece bir kayıt silinir / düzeltilirse takip tarihi de düzelir.
 * Elle girilen sonraki kontrol tarihi, girildikten sonra yeni bir kontrol işlenene kadar geçerlidir.
 */
export function hesaplaOrtoDurum({ kart, records = [], appointments = [], payments = [], todayIso }) {
  const gecerli = records.filter(
    (r) =>
      ISO.test(r.tarih || '') && r.tarih <= todayIso && !anamnezKaydi(r)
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
  const pekistirmede = asama === 'pekistirme';
  // Pekiştirme başlangıcı: kartta yazılı, yoksa son söküm tarihi
  const sonSokum = gecerli
    .filter((r) => r.islem === ORTO_ISLEM.sokum)
    .map((r) => r.tarih)
    .sort()
    .pop() || '';
  const pekistirmeBaslangic = pekistirmede
    ? (ISO.test(kart.pekistirmeBaslangic || '') ? kart.pekistirmeBaslangic : '') || sonSokum
    : '';
  // Takip başlangıcı: pekiştirmede pekiştirmenin başladığı gün, aksi halde tedavi başlangıcı
  const takipBaslangic = pekistirmede && pekistirmeBaslangic ? pekistirmeBaslangic : baslangic;

  const kayitPekistirme = pekistirmeKayitlardan(gecerli, kart.cene);
  const pekistirmeUst = pekistirmeEtkin(kart.pekistirmeUst, kart.pekistirmeUstTarih, kayitPekistirme.ust);
  const pekistirmeAlt = pekistirmeEtkin(kart.pekistirmeAlt, kart.pekistirmeAltTarih, kayitPekistirme.alt);

  const kontroller = gecerli.filter((r) => !KONTROL_SAYILMAYAN.has(r.islem)).map((r) => r.tarih);
  const sonKontrol = [kart.sonKontrol, takipte ? takipBaslangic : '', ...kontroller]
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
  // Randevu, kontrol penceresine düşüyorsa (gecikmişte bugünden, değilse kontrol gününden en çok
  // ORTO_RANDEVU_TOLERANS_GUN sonra) ve kontrol yerine geçen bir işlemse hastayı "randevulu" yapar.
  // Aylar sonraki ya da tamir / muayene randevusu gecikmiş kontrolü gizlemez.
  const kontrolRandevusu = planli.find((a) => {
    if (KONTROL_SAYILMAYAN.has(a.islem)) return false;
    if (!sonrakiKontrol) return true;
    const pencereSonu = [todayIso, sonrakiKontrol].sort().pop();
    const fark = gunFarki(pencereSonu, a.tarih);
    return fark !== null && fark <= ORTO_RANDEVU_TOLERANS_GUN;
  });
  let takip = '';
  if (takipte) {
    if (kontrolRandevusu) takip = 'randevulu';
    else if (!sonrakiKontrol) takip = 'belirsiz';
    else if (kalanGun < 0) takip = 'gecmis';
    else if (kalanGun <= ORTO_YAKLASAN_GUN) takip = 'yaklasan';
    else takip = 'normal';
  }

  // Ödeme kartıyla tutarlı: eksi tutarlı satır ödenen toplamını düşürmez.
  const tutarOf = (p) => Math.max(0, Number(p.tutar) || 0);
  const ortoOdemeler = payments.filter((p) => p.ortoTur);
  const anlasilan = round2(ortoOdemeler.reduce((s, p) => s + (Number(p.toplamTutar) || 0), 0));
  const odenen = round2(ortoOdemeler.reduce((s, p) => s + tutarOf(p), 0));
  // Sistemden önce ödenen (orto_devir) borçtan düşer ama hekim payı yazmaz.
  const odenenPayli = round2(
    ortoOdemeler.filter((p) => p.ortoTur === 'orto').reduce((s, p) => s + tutarOf(p), 0)
  );
  const yuzde = kart.primYuzde;
  const pay = (tutar) => (yuzde === null || yuzde === undefined ? null : round2((tutar * yuzde) / 100));
  const bugunOdenen = round2(
    ortoOdemeler
      .filter((p) => p.ortoTur === 'orto' && p.tarih === todayIso)
      .reduce((s, p) => s + tutarOf(p), 0)
  );
  const sonOdeme =
    ortoOdemeler
      .filter((p) => (Number(p.tutar) || 0) > 0 && p.ortoTur === 'orto')
      .map((p) => p.tarih)
      .sort()
      .pop() || '';

  const gecenGun = takipte ? gunFarki(takipBaslangic, todayIso) : null;
  const sayilanKontroller = kontroller.filter((t) => !takipBaslangic || t >= takipBaslangic).sort();
  // Essix ölçüsü alınmış çenelerin en eski ölçü tarihi (plak kaç gündür bekliyor)
  const olcuTarihleri = [
    pekistirmeUst === 'essix_olcu' ? kayitPekistirme.ust?.tarih || kart.pekistirmeUstTarih : '',
    pekistirmeAlt === 'essix_olcu' ? kayitPekistirme.alt?.tarih || kart.pekistirmeAltTarih : '',
  ].filter((t) => ISO.test(t || '')).sort();
  const etkinKart = { ...kart, asama, pekistirmeUst, pekistirmeAlt };
  return {
    ...kart,
    kartAsama: kart.asama,
    kartSonKontrol: kart.sonKontrol || '',
    kartPekistirmeUst: kart.pekistirmeUst || '',
    kartPekistirmeAlt: kart.pekistirmeAlt || '',
    pekistirmeUst,
    pekistirmeAlt,
    pekistirmeBaslangic,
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
    randevuKontrolDisi: Boolean(takipte && randevu && !kontrolRandevusu),
    randevular: planli,
    kacinciAy: gecenGun === null || gecenGun < 0 ? null : Math.floor(gecenGun / 30.4375) + 1,
    kontrolSayisi: sayilanKontroller.length,
    ilkKontrol: sayilanKontroller[0] || '',
    // Tedavi edilen bütün çenelerin teli söküldüğü halde hasta hâlâ aktifse uyarılır.
    sokumVar: asama === 'aktif' && sokumTamam(gecerli, kart.cene, sonBaslangic?.tarih || baslangic),
    anlasilan,
    odenen,
    kalan: round2(anlasilan - odenen),
    sonOdeme,
    bugunOdenen,
    plakBekliyor: ortoPlakBekliyor(etkinKart),
    plakOlcuTarihi: olcuTarihleri[0] || '',
    plakBeklemeGun: olcuTarihleri[0] ? gunFarki(olcuTarihleri[0], todayIso) : null,
    hekimToplam: pay(Math.max(0, round2(anlasilan - (odenen - odenenPayli)))),
    hekimOdenen: pay(odenenPayli),
    hekimBugun: pay(bugunOdenen),
  };
}

const TAKIP_SIRA = { gecmis: 0, belirsiz: 1, yaklasan: 2, normal: 4, randevulu: 5, '': 6 };

/** Tüm orto hastaları için durum listesi (en acil en üstte; kartı olmayanlar otomatik kartla) ve randevulular. */
export function buildOrtoListe({
  kartlar: kayitliKartlar = [],
  records = [],
  appointments = [],
  payments = [],
  izRandevulari = appointments, // geçmiş, iptal ve gelinmeyenler dahil bütün orto randevuları
  hastalar = [],
  doktorId = '',
  primYuzde = null,
  haric = () => false,
  todayIso,
}) {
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

  const kartlar = [
    ...kayitliKartlar,
    ...otomatikOrtoKartlari({
      kartli: new Set(kayitliKartlar.map((k) => trLower(k.hasta))),
      records,
      izRandevulari,
      hastalar,
      doktorId,
      primYuzde,
      haric,
      todayIso,
    }),
  ];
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
  // Otomatik kart açılmayanlar (kayıtsız dış hasta) yalnızca randevulularda görünür
  const kartsizRandevulu = [...apt.entries()]
    .filter(([key]) => key && !kartli.has(key))
    .map(([key, rows]) => {
      const randevular = rows.filter((a) => a.durum === 'Planlandı' && a.tarih >= todayIso).sort(randevuSirala);
      return { id: `kartsiz:${key}`, hasta: rows[0].hasta, kartsiz: true, randevu: randevular[0] || null, randevular };
    });
  const randevuluHastalar = [...items, ...kartsizRandevulu].filter((i) => i.randevular.length > 0).sort(randevuluSirala);

  return {
    items,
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
