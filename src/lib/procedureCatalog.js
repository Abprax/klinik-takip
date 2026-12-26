// Kliniğin tüm ekranlarında (Hızlı İşlem, Kayıt Düzenleme, Revize, Randevu, Tedavi Planı, Tarife)
// tek tip olarak kullanılan detaylı ve kategorilendirilmiş diş hekimliği işlem kataloğu.
import { roundMoney } from './money.js';

export const TOMOGRAFI_REFERRAL_NOTE = 'Hasta tomografiye yönlendirildi.';

// ---------------------------------------------------------------------------
// İMPLANT MARKA FİYATLARI — "tarife" tablosunda ayrı kategori olarak tutulur
// (islem_adi = marka adı, hasta_ucreti = implant başına hasta ücreti).
// ---------------------------------------------------------------------------
export const IMPLANT_BRAND_CATEGORY = 'İmplant Markaları';
export const IMPLANT_BRAND_SUBCATEGORY = 'İmplant Marka Fiyatı';
export const DEFAULT_IMPLANT_BRAND = 'OMNIcon';
export const DEFAULT_IMPLANT_BRAND_PRICES = [
  { marka: 'OMNIcon', hastaUcreti: 10000, aciklama: 'Yerli (Varsayılan)' },
  { marka: 'Medigma', hastaUcreti: 25000, aciklama: 'Alman' },
];
// Sabit liste (constants.IMPLANT_BRANDS ile aynı; constants bu dosyayı import ettiği için burada)
const BASE_IMPLANT_BRANDS = ['OMNIcon', 'Venüs', 'Macros', 'Medigma', 'Straumann', 'Osstem', 'Nobel', 'Diğer'];

export const isImplantBrandTariffRow = (row) =>
  String(row?.kategori || '').trim() === IMPLANT_BRAND_CATEGORY;

const brandKey = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');

// ---------------------------------------------------------------------------
// ORTODONTİ PRİM ORANI (Arda Hoca) — "tarife" tablosunda gizli sistem satırı olarak tutulur
// (birim_prim = yüzde oran, 0-100). Ortodonti tarife primleri = hasta ücreti × oran / 100.
// ---------------------------------------------------------------------------
export const ORTO_PRIM_ORANI_CATEGORY = 'Ortodonti Ayarları';
export const ORTO_PRIM_ORANI_ISLEM = 'Ortodonti Prim Oranı (%)';
export const DEFAULT_ORTO_PRIM_ORANI = 55;

export const isOrtoPrimOraniTariffRow = (row) =>
  String(row?.kategori || '').trim() === ORTO_PRIM_ORANI_CATEGORY ||
  brandKey(row?.islemAdi || row?.islem_adi) === brandKey(ORTO_PRIM_ORANI_ISLEM);

/** İşlem seçicilerde / işlem listelerinde görünmeyen sistem satırları (implant marka + orto prim oranı). */
export const isHiddenMetaTariffRow = (row) => isImplantBrandTariffRow(row) || isOrtoPrimOraniTariffRow(row);

/** Tarifedeki Ortodonti prim oranı (%); satır yoksa ya da geçersizse varsayılan 55. */
export function getOrtoPrimOrani(tarife = []) {
  const row = (tarife || []).find(isOrtoPrimOraniTariffRow);
  const v = Number(row?.birimPrim ?? row?.birim_prim);
  return row && Number.isFinite(v) && v >= 0 && v <= 100 ? v : DEFAULT_ORTO_PRIM_ORANI;
}

/** Ortodonti satırı için hasta ücretinden prim: ücret × oran / 100 (2 basamak). */
export const hesaplaOrtoPrim = (ucret, oran) =>
  roundMoney(((Number(ucret) || 0) * (Number(oran) || 0)) / 100);

/** Tarifedeki implant marka satırları ({ id, marka, hastaUcreti, isDefault, isVirtual }). Yoksa varsayılanlar. */
export function getImplantBrandTariffRows(tarife = []) {
  const rows = (tarife || [])
    .filter(isImplantBrandTariffRow)
    .map((r) => ({
      id: r.id,
      marka: String(r.islemAdi || r.islem_adi || '').trim(),
      hastaUcreti: Number(r.hastaUcreti ?? r.hasta_ucreti) || 0,
      isVirtual: false,
    }))
    .filter((r) => r.marka);
  const keys = new Set(rows.map((r) => brandKey(r.marka)));
  DEFAULT_IMPLANT_BRAND_PRICES.forEach((d) => {
    if (!keys.has(brandKey(d.marka))) rows.push({ id: null, marka: d.marka, hastaUcreti: d.hastaUcreti, isVirtual: true });
  });
  const order = (m) => {
    const i = DEFAULT_IMPLANT_BRAND_PRICES.findIndex((d) => brandKey(d.marka) === brandKey(m));
    return i === -1 ? 99 : i;
  };
  return rows
    .map((r) => {
      const def = DEFAULT_IMPLANT_BRAND_PRICES.find((d) => brandKey(d.marka) === brandKey(r.marka));
      return {
        ...r,
        isDefault: brandKey(r.marka) === brandKey(DEFAULT_IMPLANT_BRAND),
        isBuiltIn: Boolean(def),
        aciklama: def?.aciklama || '',
      };
    })
    .sort((a, b) => order(a.marka) - order(b.marka) || a.marka.localeCompare(b.marka, 'tr'));
}

/** Seçicilerde gösterilecek marka listesi: OMNIcon, Medigma, tarifedekiler, sabit liste, en sonda "Diğer". */
export function getImplantBrandList(tarife = []) {
  const out = [];
  const seen = new Set();
  const push = (m) => {
    const s = String(m || '').trim();
    const k = brandKey(s);
    if (!s || seen.has(k) || k === 'diğer') return;
    seen.add(k);
    out.push(s);
  };
  DEFAULT_IMPLANT_BRAND_PRICES.forEach((d) => push(d.marka));
  getImplantBrandTariffRows(tarife).forEach((r) => push(r.marka));
  BASE_IMPLANT_BRANDS.forEach(push);
  return [...out, 'Diğer'];
}

/** Markanın tarifede özel fiyatı var mı? */
export function hasImplantBrandFee(brand, tarife = []) {
  const k = brandKey(brand);
  return Boolean(k) && getImplantBrandTariffRows(tarife).some((r) => brandKey(r.marka) === k);
}

/** Markanın tarifedeki hasta ücreti; tarifede yoksa "İmplant Yerleştirme" ücreti. */
export function getImplantBrandFee(brand, tarife = []) {
  const k = brandKey(brand);
  if (k) {
    const row = getImplantBrandTariffRows(tarife).find((r) => brandKey(r.marka) === k);
    if (row) return row.hastaUcreti;
  }
  const impl = (tarife || []).find(
    (t) => !isImplantBrandTariffRow(t) && brandKey(t.islemAdi || t.islem_adi) === 'implant yerleştirme'
  );
  return Number(impl?.hastaUcreti ?? impl?.hasta_ucreti) || 0;
}

export function getDefaultImplantBrand(tarife = []) {
  const list = getImplantBrandList(tarife);
  return list.includes(DEFAULT_IMPLANT_BRAND) ? DEFAULT_IMPLANT_BRAND : list[0] || DEFAULT_IMPLANT_BRAND;
}

// ---------------------------------------------------------------------------
// GÖMÜLÜ DİŞ: düz "Çekim" gömülü dişe girilirse gömülü çekime çevrilir
// ---------------------------------------------------------------------------
export const GOMULU_CEKIM_ISLEM = 'Gömülü Diş Çekimi (Kemik Retansiyonlu)';
export const isPlainCekimProcedure = (islem) =>
  String(islem || '').trim().toLocaleLowerCase('tr-TR') === 'çekim';

export function isKanalUstuDolguProcedure(islemName) {
  return String(islemName || '').trim().toLocaleLowerCase('tr-TR') === 'kanal üstü dolgu';
}

export const PROCEDURE_CATEGORIES = [
  { id: 'Muayene & Teşhis', label: 'Muayene & Teşhis', color: 'sky', order: 1 },
  { id: 'Koruyucu & Pedodonti', label: 'Koruyucu & Pedodonti', color: 'emerald', order: 2 },
  { id: 'Restoratif / Tedavi', label: 'Restoratif / Tedavi', color: 'teal', order: 3 },
  { id: 'Endodonti', label: 'Endodonti', color: 'rose', order: 4 },
  { id: 'Periodontoloji', label: 'Periodontoloji', color: 'lime', order: 5 },
  { id: 'Cerrahi & İmplantoloji', label: 'Cerrahi & İmplantoloji', color: 'indigo', order: 6 },
  { id: 'Protez', label: 'Protez', color: 'amber', order: 7 },
  { id: 'Ortodonti', label: 'Ortodonti', color: 'violet', order: 8 },
  { id: 'Dış Hasta & Diğer', label: 'Dış Hasta & Diğer', color: 'slate', order: 9 },
];

export const TARIFF_CATEGORIES = PROCEDURE_CATEGORIES.map((c) => c.id);

export const EXTRA_CERRAHI_PROCEDURES = [
  'Kapalı Sinüs Lifting',
  'Açık Sinüs Lifting',
  'Kemik Grefti',
  'Membran',
  'Kemik Grefti ve Membran',
  'Gömülü Diş Çekimi (Mukoza Retansiyonlu)',
  'Gömülü Diş Çekimi (Kemik Retansiyonlu)',
  'Kök Artığı / Komplike Çekim',
  'Apikal Rezeksiyon',
  'Kist Enükleasyonu',
  'Frenektomi',
  'Alveoloplasti / Kemik Düzeltme',
];

export const IMPLANT_PLACEMENT_PROCEDURES = [
  'İmplant Yerleştirme',
  'İmmediat İmplant Yerleştirme',
];

export const ENDO_STEPS = [
  { name: 'Kanal Başlangıcı', label: '1. Kanal Başlangıcı', paid: false, seansBazli: false },
  { name: 'Kanal Ara Seansı', label: '2. Kanal Ara Seansı', paid: false, seansBazli: false },
  { name: 'Kanal Dolumu', label: '3. Kanal Dolumu', paid: true, seansBazli: false },
  { name: 'Kanal Dolumu — Tek Kanallı (Obturasyon)', label: '3a. Kanal Dolumu — Tek Kanallı (Obturasyon)', paid: true, seansBazli: false },
  { name: 'Kanal Dolumu — Çok Kanallı (Obturasyon)', label: '3b. Kanal Dolumu — Çok Kanallı (Obturasyon)', paid: true, seansBazli: false },
  { name: 'Kanal İçi Pansuman / İlaç Değişimi', label: '4. Kanal İçi Pansuman / İlaç Değişimi', paid: false, seansBazli: false },
  { name: 'Kanal Tedavisi Yenileme (Retreatment)', label: '5. Kanal Tedavisi Yenileme (Retreatment)', paid: true, seansBazli: false },
  { name: 'Apeksifikasyon / MTA Tıkaç', label: '6. Apeksifikasyon / MTA Tıkaç', paid: true, seansBazli: false },
  { name: 'Kırık Alet Çıkarımı', label: '7. Kırık Alet Çıkarımı', paid: true, seansBazli: false },
  { name: 'Fiber Post / Vidalı Post Uygulaması', label: '8. Fiber Post / Vidalı Post Uygulaması', paid: true, seansBazli: false },
  { name: 'İnternal Beyazlatma (Devital)', label: '9. İnternal Beyazlatma (Devital)', paid: true, seansBazli: false },
  // Retreatment (RT) seansları — RT dolumu primini "Kanal Tedavisi Yenileme (Retreatment)" tarifesinden alır
  { name: 'Kanal Başlangıcı (RT)', label: 'Kanal Başlangıcı (RT)', paid: false, seansBazli: false },
  { name: 'Kanal Ara Seansı (RT)', label: 'Kanal Ara Seansı (RT)', paid: false, seansBazli: false },
  { name: 'Kanal İçi Pansuman / İlaç Değişimi (RT)', label: 'Kanal İçi Pansuman / İlaç Değişimi (RT)', paid: false, seansBazli: false },
  { name: 'Kanal Dolumu (RT)', label: 'Kanal Dolumu (RT)', paid: true, seansBazli: false },
];

export const KANAL_DOLUMU_RT_ISLEM = 'Kanal Dolumu (RT)';

// Eski (parantezli) kanal adımı adları → güncel ad. DB'de eski adla kalmış kayıtlar da aynı adım sayılır.
export const LEGACY_ENDO_RENAMES = {
  'Kanal Başlangıcı (Ekstirpasyon & Pulpa Açımı)': 'Kanal Başlangıcı',
  'Kanal Başlangıcı (Ekstirpasyon)': 'Kanal Başlangıcı',
  'Kanal Ara Seansı (Biyomekanik Preparasyon)': 'Kanal Ara Seansı',
  'Kanal Dolumu (Obturasyon)': 'Kanal Dolumu',
};
export const RETREATMENT_TARIFF_ISLEM = 'Kanal Tedavisi Yenileme (Retreatment)';

export const PROTEZ_TYPES = {
  sabit: [
    'Porselen Kron / Köprü',
    'Zirkon Kron / Köprü',
    'Monolitik Zirkon Kron / Köprü',
    'E-max / Tam Seramik Kron',
    'Porselen Lamine Veneer',
  ],
  implant: [
    'İmplant Üstü Porselen',
    'İmplant Üstü Zirkon',
    'İmplant Üstü Monolitik Zirkon',
    'İmplant Üstü Hibrit / All-on-4',
  ],
  hareketli: [
    'Total Protez',
    'Vakumlu Total Protez',
    'Hareketli Bölümlü Protez (HBP)',
    'Hassas Tutuculu Protez',
    'Gece Plağı / Bruksizm Splinti',
    'Geçici / İmmediat Protez',
  ],
};

// İmplant üstü protez abutment ile birlikte desimante olursa: laba gider, lab fırında
// ayırır, geri gelince klinikte yeniden simante / vidalanır. Her iki işlem de primsizdir.
// Söküm işlemleri (diş başına). Diş şemasında o dişteki eski kron / köprü üyesi ya da implant kaldırılır.
export const KRON_KOPRU_SOKUMU_ISLEM = 'Kron / Köprü Sökümü';
export const IMPLANT_SOKUMU_ISLEM = 'İmplant Sökümü';
// Cerrahi işlemdir, üst yapının malzemesine bağlı değildir (2026-12-27). Eski kayıtlarda malzeme aşaması olarak
// geçer ("İmplant Üstü Porselen — İyileşme Başlığı …"); iki yazım da tanınır.
export const IYILESME_BASLIGI_ISLEM = 'İyileşme Başlığı (Gingiva Former) Açma / Takma';

export const isIyilesmeBasligi = (islemName) =>
  String(islemName || '').trim().toLocaleLowerCase('tr-TR').includes('iyileşme başlığı');

export function isKronKopruSokumu(islemName) {
  return String(islemName || '').trim().toLocaleLowerCase('tr-TR') === 'kron / köprü sökümü';
}

export function isImplantSokumu(islemName) {
  return String(islemName || '').trim().toLocaleLowerCase('tr-TR') === 'implant sökümü';
}

export const IMPLANT_DESIMANTASYON_ISLEM = 'İmplant Üstü Protez Desimantasyonu (Abutment ile Çıktı)';
export const IMPLANT_RESIMANTASYON_ISLEM = 'İmplant Üstü Protez Resimantasyonu / Vidalama';
// Düşen kron / köprünün yeniden simante edilmesi (diş bazlı)
export const SABIT_PROTEZ_RESIMANTASYON_ISLEM = 'Diş Destekli Sabit Protez Resimantasyonu';
// Kırık protez: ağız içinde (dolguyla) tamir edilir ya da çıkmışsa laba gönderilir (girişte sorulur)
export const PROTEZ_TAMIR_ISLEM = 'Protez Tamiri / Kırık Onarımı';
// Teslim sonrası yükseklik kontrolü: aşındırma gerekirse porselen yığma / yeniden glaze için laba gidebilir
export const PROTEZ_YUKSEKLIK_ISLEM = 'Protez Yükseklik Kontrolü / Oklüzal Uyumlama';

// Eski adlarla kaydedilmiş protez malzemeleri → güncel malzeme adı (veritabanındaki kayıtlar değişmez).
// "Parsiyel Protez" ve yanlış adlandırılmış "Hassas Bağlantılı Protez (HBP)" = Hareketli Bölümlü Protez (HBP).
export const HBP_MATERIAL = 'Hareketli Bölümlü Protez (HBP)';
export const PROTEZ_MATERIAL_ALIASES = {
  'Parsiyel Protez': HBP_MATERIAL,
  'Hassas Bağlantılı Protez (HBP)': HBP_MATERIAL,
  'Hassas Tutuculu (Çıtçıtlı) Protez': 'Hassas Tutuculu Protez',
};
const PROTEZ_MATERIAL_ALIAS_LOWER = new Map(
  Object.entries(PROTEZ_MATERIAL_ALIASES).map(([o, n]) => [o.toLocaleLowerCase('tr-TR'), n])
);

/** Malzeme adının güncel karşılığı (eski ad değilse aynen döner). */
export function resolveProtezMaterialName(materialName) {
  const clean = String(materialName || '').trim();
  return PROTEZ_MATERIAL_ALIAS_LOWER.get(clean.toLocaleLowerCase('tr-TR')) || clean;
}

export const PROTEZ_3LEVEL = [
  {
    title: 'a) Diş Destekli Sabit Protez (Kron / Köprü)',
    sub: 'sabit',
    materials: [
      {
        name: 'Porselen Kron / Köprü',
        displayLabel: 'Porselen Kron / Köprü',
        stages: [
          '1. Preparasyon (Diş Kesimi)',
          '2. Ölçü',
          '3. Geçici Kron / Köprü Yapımı ve Simantasyonu',
          '4. Metal Altyapı Provası',
          '5. Dentin Provası',
          '6. Glaze / Bitim ve Simantasyon (Teslim)',
          '7. Protez Yükseklik Kontrolü',
        ],
      },
      {
        name: 'Zirkon Kron / Köprü',
        displayLabel: 'Zirkon Kron / Köprü',
        stages: [
          '1. Preparasyon (Diş Kesimi)',
          '2. Ölçü',
          '3. Geçici Kron / Köprü Yapımı ve Simantasyonu',
          '4. Zirkonya Altyapı Provası',
          '5. Dentin Provası',
          '6. Glaze / Bitim ve Simantasyon (Teslim)',
          '7. Protez Yükseklik Kontrolü',
        ],
      },
      {
        name: 'Monolitik Zirkon Kron / Köprü',
        displayLabel: 'Monolitik Zirkon Kron / Köprü',
        stages: [
          '1. Preparasyon (Diş Kesimi)',
          '2. Ölçü',
          '3. Geçici Kron / Köprü Yapımı ve Simantasyonu',
          '4. Monolitik Zirkon Provası (Kontur / Dentin)',
          '5. Glaze / Bitim ve Simantasyon (Teslim)',
          '6. Protez Yükseklik Kontrolü',
        ],
      },
      {
        name: 'E-max / Tam Seramik Kron',
        displayLabel: 'E-max / Tam Seramik Kron',
        stages: [
          '1. Preparasyon (Diş Kesimi)',
          '2. Ölçü',
          '3. Geçici Protez Simantasyonu',
          '4. Prova',
          '5. Glaze / Bitim ve Simantasyon (Teslim)',
          '6. Protez Yükseklik Kontrolü',
        ],
      },
      {
        name: 'Porselen Lamine Veneer',
        displayLabel: 'Porselen Lamine Veneer',
        stages: [
          '1. Mock-up / Tasarım',
          '2. Preparasyon',
          '3. Ölçü',
          '4. Geçici Veneer',
          '5. Prova ve Simantasyon (Teslim)',
          '6. Protez Yükseklik Kontrolü',
        ],
      },
    ],
  },
  {
    title: 'b) İmplant Destekli Sabit Protez',
    sub: 'implant',
    materials: [
      {
        name: 'İmplant Üstü Porselen',
        displayLabel: 'İmplant Üstü Porselen',
        stages: [
          '1. Ölçü Postu ile Ölçü (1. Ölçü)',
          '2. Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)',
          '3. Metal Altyapı Provası',
          '4. Dentin Provası',
          '5. Simantasyon / Vidalama ve Teslim',
          '6. Protez Yükseklik Kontrolü',
        ],
      },
      {
        name: 'İmplant Üstü Zirkon',
        displayLabel: 'İmplant Üstü Zirkon',
        stages: [
          '1. Ölçü Postu ile Ölçü (1. Ölçü)',
          '2. Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)',
          '3. Zirkonya Altyapı Provası',
          '4. Dentin Provası',
          '5. Simantasyon / Vidalama ve Teslim',
          '6. Protez Yükseklik Kontrolü',
        ],
      },
      {
        name: 'İmplant Üstü Monolitik Zirkon',
        displayLabel: 'İmplant Üstü Monolitik Zirkon',
        stages: [
          '1. Ölçü Postu ile Ölçü (1. Ölçü)',
          '2. Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)',
          '3. Monolitik Zirkon Provası',
          '4. Simantasyon / Vidalama ve Teslim',
          '5. Protez Yükseklik Kontrolü',
        ],
      },
      {
        name: 'İmplant Üstü Hibrit / All-on-4',
        displayLabel: 'İmplant Üstü Hibrit / All-on-4',
        stages: [
          '1. Multi-Unit Açma',
          '2. Ölçü Postu ile Ölçü (1. Ölçü)',
          '3. Bar / Abutment Ölçüsü (2. Ölçü)',
          '4. Dişli Prova',
          '5. Dentin Prova & Teslim',
          '6. Protez Yükseklik Kontrolü',
        ],
      },
    ],
  },
  {
    title: 'c) Hareketli Protez',
    sub: 'hareketli',
    materials: [
      {
        name: 'Total Protez',
        displayLabel: 'Total Protez',
        stages: [
          '1. Metal Kaşık ile Ölçü (1. Ölçü)',
          '2. Kişisel Kaşık ile Fonksiyonel Ölçü (2. Ölçü)',
          '3. Kapanış / Dikey Boyut Kaydı (Mum Duvar)',
          '4. Dişli Prova',
          '5. Protez Uyumlama ve Teslim',
          '6. Vuruk Alma / Kontrol',
        ],
      },
      {
        name: 'Vakumlu Total Protez',
        displayLabel: 'Vakumlu Total Protez',
        stages: [
          '1. Fabrikasyon Kaşık ile Ölçü (1. Ölçü)',
          '2. Kişisel Kaşık ile Ölçü & Kenar Şekillendirme (2. Ölçü)',
          '3. Kapanış / Dikey Boyut Kaydı (Mum Duvar)',
          '4. Dişli Prova',
          '5. Vakumlu Total Protez Uyumlama ve Teslim',
          '6. Vuruk Alma / Kontrol',
        ],
      },
      {
        // HBP = Hareketli Bölümlü Protez (removable partial denture): döküm metal iskelet, kroşe ve
        // oklüzal tırnaklarla tutunur (hassas tutucu YOK). Eski "Parsiyel Protez" ve yanlış adlı
        // "Hassas Bağlantılı Protez (HBP)" kayıtları bu malzemeye çözümlenir (PROTEZ_MATERIAL_ALIASES).
        name: 'Hareketli Bölümlü Protez (HBP)',
        displayLabel: 'Hareketli Bölümlü Protez (HBP)',
        stages: [
          // Klas 3 vb.: destek dişlere tırnak (rest) yuvası, ölçüden önce. İsteğe bağlı aşama.
          '1. Destek Dişe Tırnak Yuvası Açma',
          '2. Metal Kaşık ile Ölçü (1. Ölçü)',
          '3. Kişisel Kaşık ile Ölçü (2. Ölçü)',
          '4. Metal İskelet Provası',
          '5. Kapanış / Dikey Boyut Kaydı',
          '6. Dişli Prova',
          '7. Protez Uyumlama ve Teslim',
          '8. Vuruk Alma / Kontrol',
        ],
      },
      {
        // Diş destekli, hassas tutuculu (çıtçıtlı) protez: destek dişlerde erkek parça, protezde
        // sarı / altın dişi yuva; kroşe yok. HBP'den ayrı bir türdür.
        name: 'Hassas Tutuculu Protez',
        displayLabel: 'Hassas Tutuculu Protez',
        stages: [
          '1. Metal Kaşık ile Ölçü (1. Ölçü)',
          '2. Kişisel Kaşık ile Ölçü (2. Ölçü)',
          '3. İskelet Provası',
          '4. Dişli Prova',
          '5. Protez Uyumlama ve Teslim',
          '6. Vuruk Alma / Kontrol',
        ],
      },
    ],
  },
  {
    title: 'd) Diğer Protez İşlemleri',
    sub: 'diger',
    // Bu gruptaki düz (aşamasız) alt başlıklar PROCEDURE_TREE → Protez altında tanımlıdır
    flatSubs: ['Söküm', 'Tamir & Bakım', 'Kontrol & Bakım'],
    materials: [
      {
        name: 'Gece Plağı / Bruksizm Splinti',
        displayLabel: 'Gece Plağı / Bruksizm Splinti',
        stages: ['1. Ölçü', '2. Protez Uyumlama ve Teslim', '3. Kontrol / Uyumlama'],
      },
      {
        name: 'Geçici / İmmediat Protez',
        displayLabel: 'Geçici / İmmediat Protez',
        stages: ['1. Ölçü', '2. Protez Uyumlama ve Teslim', '3. Vuruk Alma / Kontrol'],
      },
    ],
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// İŞLEM SEÇİCİ LİSTESİ — klinik tarafından düzenlenen sıra (2026-12-10).
// Kategori → alt başlık → işlem sırası, tüm işlem seçicilerde aynen bu sırayla görünür.
// Protez'in aşamalı malzemeleri PROTEZ_3LEVEL'dedir; burada yalnızca "d) Diğer"
// grubunun düz alt başlıkları bulunur.
// ─────────────────────────────────────────────────────────────────────────────
export const PROCEDURE_TREE = [
  {
    category: 'Muayene & Teşhis',
    subs: [
      { name: 'Muayene', items: ['İlk Muayene & Teşhis', 'Kontrol Muayenesi'] },
      { name: 'Merkeze Yönlendirme', items: ['3D Tomografi (CBCT)', 'Konsültasyon'] },
    ],
  },
  {
    category: 'Koruyucu & Pedodonti',
    subs: [
      { name: 'Koruyucu', items: ['Fissür Örtücü (Sealant)', 'Topikal Flor Uygulaması'] },
      { name: 'Pedodonti', items: ['Yer Tutucu (Sabit)', 'Yer Tutucu (Hareketli)', 'Süt Dişi Dolgusu (Kompomer/Kompozit)', 'Süt Dişi Amputasyonu (Pulpotomi)', 'Süt Dişi Kanal Tedavisi (Pulpektomi)', 'Süt Dişi Çekimi', 'Paslanmaz Çelik Kron (PÇK)'] },
    ],
  },
  {
    category: 'Restoratif / Tedavi',
    subs: [
      { name: 'Kompozit Dolgu', items: ['Dolgu', 'Kanal Üstü Dolgu'] },
      { name: 'Estetik Restorasyon', items: ['Estetik Dolgu', 'Diastema Kapatma (Kompozit Bonding)', 'Kompozit Lamine Veneer', 'Beyazlatma (Bleaching)'] },
      { name: 'Vital Pulpa', items: ['Kuafaj (Direkt / İndirekt)'] },
      { name: 'İndirekt Restorasyon', items: ['İnley / Onley Restorasyon'] },
      { name: 'Diğer', items: ['Geçici Dolgu / Pansuman', 'Dolgu Tamiri / Polisaj', 'Dolgu Yükseklik Kontrolü / Oklüzal Uyumlama'] },
    ],
  },
  {
    category: 'Endodonti',
    subs: [
      { name: 'Kanal Tedavisi', items: ['Kanal Başlangıcı', 'Kanal Ara Seansı', 'Kanal Dolumu'] },
      { name: 'Retreatment Tedavisi', items: ['Kanal Başlangıcı (RT)', 'Kanal Ara Seansı (RT)', 'Kanal İçi Pansuman / İlaç Değişimi (RT)', 'Kanal Dolumu (RT)'] },
      { name: 'Diğer', items: ['Kanal İçi Pansuman / İlaç Değişimi', 'Fiber Post / Vidalı Post Uygulaması', 'Apeksifikasyon / MTA Tıkaç', 'Kırık Alet Çıkarımı', 'İnternal Beyazlatma (Devital)'] },
    ],
  },
  {
    category: 'Periodontoloji',
    subs: [
      { name: 'Temel Perio', items: ['Detpol (Diş Taşı Temizliği & Polisaj)', 'Sadece Detartraj', 'Sadece Polisaj'] },
      { name: 'İleri Perio', items: ['Subgingival Küretaj (Bölge)', 'Gingivektomi / Gingivoplasti', 'Flep Operasyonu (Bölge)', 'Kuron Boyu Uzatma'] },
      { name: 'Splintleme', items: ['Periodontal Splint (Diş Sabitleme)'] },
    ],
  },
  {
    category: 'Cerrahi & İmplantoloji',
    subs: [
      { name: 'Diş Çekimi', items: ['Çekim', 'Kök Artığı / Komplike Çekim', 'Gömülü Diş Çekimi (Mukoza Retansiyonlu)', 'Gömülü Diş Çekimi (Kemik Retansiyonlu)'] },
      { name: 'İmplantoloji', items: ['İmplant Yerleştirme', 'İmmediat İmplant Yerleştirme', 'Kapalı Sinüs Lifting', 'Açık Sinüs Lifting', 'Kemik Grefti', 'Membran', 'Kemik Grefti ve Membran', IYILESME_BASLIGI_ISLEM, IMPLANT_SOKUMU_ISLEM] },
      { name: 'Dikiş ve Kontrol', items: ['Sütür Atma', 'Alveolit Pansumanı / Sütür Alımı'] },
      { name: 'Diğer', items: ['Apikal Rezeksiyon', 'Kist Enükleasyonu', 'Frenektomi', 'Alveoloplasti / Kemik Düzeltme'] },
    ],
  },
  {
    category: 'Protez',
    subs: [
      { name: 'Söküm', items: [KRON_KOPRU_SOKUMU_ISLEM, IMPLANT_DESIMANTASYON_ISLEM] },
      {
        name: 'Tamir & Bakım',
        items: [
          PROTEZ_TAMIR_ISLEM,
          'Protez Besleme (Reline)',
          IMPLANT_RESIMANTASYON_ISLEM,
          SABIT_PROTEZ_RESIMANTASYON_ISLEM,
        ],
      },
      { name: 'Kontrol & Bakım', items: ['Protez Yükseklik Kontrolü / Oklüzal Uyumlama'] },
    ],
  },
  {
    category: 'Ortodonti',
    subs: [
      { name: 'Teşhis ve Kontrol', items: ['Ortodontik Muayene & Analiz', 'Ortodontik Aylık Kontrol / Aktivasyon'] },
      { name: 'Sabit Ortodonti', items: ['Sabit Ortodontik Tedavi (Metal Braket)', 'Sabit Ortodontik Tedavi (Estetik Braket)'] },
      { name: 'Şeffaf Plak', items: ['Şeffaf Plak (Aligner) — Ölçü', 'Şeffaf Plak (Aligner) Tedavisi'] },
      {
        name: 'Pekiştirme',
        items: [
          'Braket Sökümü (Debonding)',
          'Pekiştirme Apareyi (Retainer)',
          'Pekiştirme Plağı (Essix) — Ölçü',
          'Pekiştirme Plağı (Essix) — Teslim',
          'Sabit Pekiştirme Teli (Lingual Retainer)',
        ],
      },
      { name: 'Acil', items: ['Braket Kopması / Tel Tamiri'] },
    ],
  },
  {
    category: 'Dış Hasta & Diğer',
    subs: [
      { name: 'Dış Hasta', items: ['Dış Hasta Simantasyonu'] },
      { name: 'Acil', items: ['Acil Müdahale / Ağrı Giderme', 'Sütür Atma / Kanama Kontrolü'] },
    ],
  },
];

// Listeden çıkarılan ama tarife/prim hesabı ve eski kayıtlar için sistemde kalan işlemler.
// (Ör. protez aşama primleri "Porselen", "Zirkon" vb. tarife satırlarından okunur;
// "Kanal Dolumu" primi kendi satırından (yoksa eski "Kanal Dolumu (Obturasyon)" / "Kanal"),
// "Kanal Dolumu (RT)" primi Retreatment satırından gelir.)
export const HIDDEN_FROM_PICKER = [
  'Kanal',
  ...Object.keys(LEGACY_ENDO_RENAMES),
  'Kanal Dolumu — Tek Kanallı (Obturasyon)',
  'Kanal Dolumu — Çok Kanallı (Obturasyon)',
  'Kanal Tedavisi Yenileme (Retreatment)',
  'Alveolit Pansumanı / Dikiş Alımı',
  'Porselen',
  'Zirkon',
  'Monolitik Zirkon',
  'E-max / Tam Seramik',
  'Total',
  'Vakumlu Total',
  'Parsiyel',
  'Gece Plağı',
  'Simantasyon',
];

// Yeniden adlandırılan işlemler: yeni ad → eski tarife satırı (fiyat/prim devamlılığı için)
export const RENAMED_PROCEDURE_ALIASES = {
  'alveolit pansumanı / sütür alımı': 'Alveolit Pansumanı / Dikiş Alımı',
};

// Güncel Tarife Kataloğu (standart işlemler). alt_kategori, PROCEDURE_TREE'den eşitlenir (aşağıda).
const RAW_DEFAULT_TARIFE = [
  // 1. Muayene & Teşhis (4)
  { islem_adi: 'İlk Muayene & Teşhis', kategori: 'Muayene & Teşhis', alt_kategori: 'Muayene', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Kontrol Muayenesi', kategori: 'Muayene & Teşhis', alt_kategori: 'Muayene', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Konsültasyon', kategori: 'Muayene & Teşhis', alt_kategori: 'Muayene', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: '3D Tomografi (CBCT)', kategori: 'Muayene & Teşhis', alt_kategori: 'Merkeze Yönlendirme', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },

  // 2. Koruyucu & Pedodonti (9)
  { islem_adi: 'Fissür Örtücü (Sealant)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Koruyucu', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Topikal Flor Uygulaması', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Koruyucu', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Yer Tutucu (Sabit)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Yer Tutucu (Hareketli)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Süt Dişi Dolgusu (Kompomer/Kompozit)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Süt Dişi Amputasyonu (Pulpotomi)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Süt Dişi Kanal Tedavisi (Pulpektomi)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Süt Dişi Çekimi', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Paslanmaz Çelik Kron (PÇK)', kategori: 'Koruyucu & Pedodonti', alt_kategori: 'Pedodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },

  // 3. Restoratif / Tedavi (11)
  { islem_adi: 'Dolgu', kategori: 'Restoratif / Tedavi', alt_kategori: 'Kompozit Dolgu', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kanal Üstü Dolgu', kategori: 'Restoratif / Tedavi', alt_kategori: 'Kompozit Dolgu', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Estetik Dolgu', kategori: 'Restoratif / Tedavi', alt_kategori: 'Estetik Restorasyon', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Diastema Kapatma (Kompozit Bonding)', kategori: 'Restoratif / Tedavi', alt_kategori: 'Estetik Restorasyon', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kompozit Lamine Veneer', kategori: 'Restoratif / Tedavi', alt_kategori: 'Estetik Restorasyon', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Beyazlatma (Bleaching)', kategori: 'Restoratif / Tedavi', alt_kategori: 'Estetik Restorasyon', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Kuafaj (Direkt / İndirekt)', kategori: 'Restoratif / Tedavi', alt_kategori: 'Vital Pulpa', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'İnley / Onley Restorasyon', kategori: 'Restoratif / Tedavi', alt_kategori: 'İndirekt Restorasyon', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Geçici Dolgu / Pansuman', kategori: 'Restoratif / Tedavi', alt_kategori: 'Diğer', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Dolgu Tamiri / Polisaj', kategori: 'Restoratif / Tedavi', alt_kategori: 'Diğer', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Dolgu Yükseklik Kontrolü / Oklüzal Uyumlama', kategori: 'Restoratif / Tedavi', alt_kategori: 'Kontrol & Uyumlama', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },

  // 4. Endodonti (8)
  { islem_adi: 'Kanal', kategori: 'Endodonti', alt_kategori: 'Kanal Tedavisi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kanal Dolumu — Tek Kanallı (Obturasyon)', kategori: 'Endodonti', alt_kategori: 'Kanal Tedavisi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kanal Dolumu — Çok Kanallı (Obturasyon)', kategori: 'Endodonti', alt_kategori: 'Kanal Tedavisi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kanal Tedavisi Yenileme (Retreatment)', kategori: 'Endodonti', alt_kategori: 'İleri Endodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Apeksifikasyon / MTA Tıkaç', kategori: 'Endodonti', alt_kategori: 'İleri Endodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kırık Alet Çıkarımı', kategori: 'Endodonti', alt_kategori: 'İleri Endodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Fiber Post / Vidalı Post Uygulaması', kategori: 'Endodonti', alt_kategori: 'Post & Core', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'İnternal Beyazlatma (Devital)', kategori: 'Endodonti', alt_kategori: 'Estetik Endo', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },

  // 5. Periodontoloji (6)
  { islem_adi: 'Detpol (Diş Taşı Temizliği & Polisaj)', kategori: 'Periodontoloji', alt_kategori: 'Temel Perio', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Sadece Detartraj', kategori: 'Periodontoloji', alt_kategori: 'Temel Perio', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Sadece Polisaj', kategori: 'Periodontoloji', alt_kategori: 'Temel Perio', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Subgingival Küretaj (Bölge)', kategori: 'Periodontoloji', alt_kategori: 'Cerrahi Olmayan Perio', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Gingivektomi / Gingivoplasti', kategori: 'Periodontoloji', alt_kategori: 'Perio Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Flep Operasyonu (Bölge)', kategori: 'Periodontoloji', alt_kategori: 'Perio Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kuron Boyu Uzatma', kategori: 'Periodontoloji', alt_kategori: 'Perio Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Periodontal Splint (Diş Sabitleme)', kategori: 'Periodontoloji', alt_kategori: 'Splintleme', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },

  // 6. Cerrahi & İmplantoloji (15)
  { islem_adi: 'Çekim', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Diş Çekimi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kök Artığı / Komplike Çekim', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Diş Çekimi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Gömülü Diş Çekimi (Mukoza Retansiyonlu)', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Gömülü Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Gömülü Diş Çekimi (Kemik Retansiyonlu)', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Gömülü Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'İmplant Yerleştirme', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İmplantoloji', birim_prim: 1000, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'İmmediat İmplant Yerleştirme', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İmplantoloji', birim_prim: 1000, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kapalı Sinüs Lifting', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İleri Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Açık Sinüs Lifting', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İleri Cerrahi', birim_prim: 1000, hasta_ucreti: 0, seans_bazli: false },
  // Ücret cc (şişe) başınadır, diş sayısıyla çarpılmaz
  { islem_adi: 'Kemik Grefti', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İleri Cerrahi', birim_prim: 0, hasta_ucreti: 10000, seans_bazli: true },
  { islem_adi: 'Membran', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İleri Cerrahi', birim_prim: 0, hasta_ucreti: 10000, seans_bazli: false },
  { islem_adi: 'Kemik Grefti ve Membran', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İleri Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: IYILESME_BASLIGI_ISLEM, kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İmplantoloji', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: IMPLANT_SOKUMU_ISLEM, kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'İmplantoloji', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Apikal Rezeksiyon', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Ağız Cerrahisi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Kist Enükleasyonu', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Ağız Cerrahisi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Frenektomi', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Yumuşak Doku Cerrahisi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Alveoloplasti / Kemik Düzeltme', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Preprotetik Cerrahi', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Alveolit Pansumanı / Dikiş Alımı', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Kontrol & Bakım', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Sütür Atma', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Dikiş ve Kontrol', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Alveolit Pansumanı / Sütür Alımı', kategori: 'Cerrahi & İmplantoloji', alt_kategori: 'Dikiş ve Kontrol', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },

  // 7. Protez (12)
  { islem_adi: 'Porselen', kategori: 'Protez', alt_kategori: 'Sabit Protez', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Zirkon', kategori: 'Protez', alt_kategori: 'Sabit Protez', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Monolitik Zirkon', kategori: 'Protez', alt_kategori: 'Sabit Protez', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'E-max / Tam Seramik', kategori: 'Protez', alt_kategori: 'Sabit Protez', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Total', kategori: 'Protez', alt_kategori: 'Hareketli Protez', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Vakumlu Total', kategori: 'Protez', alt_kategori: 'Hareketli Protez', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Parsiyel', kategori: 'Protez', alt_kategori: 'Hareketli Protez', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Gece Plağı', kategori: 'Protez', alt_kategori: 'Aparey', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Simantasyon', kategori: 'Protez', alt_kategori: 'Simantasyon', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: KRON_KOPRU_SOKUMU_ISLEM, kategori: 'Protez', alt_kategori: 'Söküm', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: PROTEZ_TAMIR_ISLEM, kategori: 'Protez', alt_kategori: 'Tamir & Bakım', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Protez Besleme (Reline)', kategori: 'Protez', alt_kategori: 'Tamir & Bakım', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: IMPLANT_DESIMANTASYON_ISLEM, kategori: 'Protez', alt_kategori: 'Söküm', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: IMPLANT_RESIMANTASYON_ISLEM, kategori: 'Protez', alt_kategori: 'Tamir & Bakım', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: SABIT_PROTEZ_RESIMANTASYON_ISLEM, kategori: 'Protez', alt_kategori: 'Tamir & Bakım', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Protez Yükseklik Kontrolü / Oklüzal Uyumlama', kategori: 'Protez', alt_kategori: 'Kontrol & Bakım', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },

  // 8. Ortodonti (8)
  { islem_adi: 'Ortodontik Muayene & Analiz', kategori: 'Ortodonti', alt_kategori: 'Teşhis', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Sabit Ortodontik Tedavi (Metal Braket)', kategori: 'Ortodonti', alt_kategori: 'Sabit Ortodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Sabit Ortodontik Tedavi (Estetik Braket)', kategori: 'Ortodonti', alt_kategori: 'Sabit Ortodonti', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Şeffaf Plak (Aligner) — Ölçü', kategori: 'Ortodonti', alt_kategori: 'Şeffaf Plak', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Şeffaf Plak (Aligner) Tedavisi', kategori: 'Ortodonti', alt_kategori: 'Şeffaf Plak', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Ortodontik Aylık Kontrol / Aktivasyon', kategori: 'Ortodonti', alt_kategori: 'Kontrol', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Braket Sökümü (Debonding)', kategori: 'Ortodonti', alt_kategori: 'Pekiştirme', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Pekiştirme Apareyi (Retainer)', kategori: 'Ortodonti', alt_kategori: 'Pekiştirme', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Pekiştirme Plağı (Essix) — Ölçü', kategori: 'Ortodonti', alt_kategori: 'Pekiştirme', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Pekiştirme Plağı (Essix) — Teslim', kategori: 'Ortodonti', alt_kategori: 'Pekiştirme', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Sabit Pekiştirme Teli (Lingual Retainer)', kategori: 'Ortodonti', alt_kategori: 'Pekiştirme', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Braket Kopması / Tel Tamiri', kategori: 'Ortodonti', alt_kategori: 'Acil', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },

  // 9. Dış Hasta & Diğer (3)
  { islem_adi: 'Dış Hasta Simantasyonu', kategori: 'Dış Hasta & Diğer', alt_kategori: 'Dış Hasta', birim_prim: 0, hasta_ucreti: 0, seans_bazli: false },
  { islem_adi: 'Acil Müdahale / Ağrı Giderme', kategori: 'Dış Hasta & Diğer', alt_kategori: 'Acil', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
  { islem_adi: 'Sütür Atma / Kanama Kontrolü', kategori: 'Dış Hasta & Diğer', alt_kategori: 'Acil', birim_prim: 0, hasta_ucreti: 0, seans_bazli: true },
];

const trKey = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');

// İşlem adı → { kategori, altKategori } (seçici sırası PROCEDURE_TREE'den)
const TREE_PLACEMENT = new Map();
PROCEDURE_TREE.forEach((c) =>
  c.subs.forEach((s) => s.items.forEach((name) => TREE_PLACEMENT.set(trKey(name), { kategori: c.category, altKategori: s.name })))
);
const HIDDEN_KEYS = new Set(HIDDEN_FROM_PICKER.map(trKey));

// Protez malzemeleri (aşamalı) seçicide PROTEZ_3LEVEL'den gelir; tarifedeki aynı adlı satırlar ek işlem sayılmaz
const PROTEZ_MATERIAL_KEYS = new Set(PROTEZ_3LEVEL.flatMap((g) => g.materials.map((m) => trKey(m.name))));

export function isHiddenFromPicker(islemName) {
  return HIDDEN_KEYS.has(trKey(islemName));
}

export const DEFAULT_TARIFE = RAW_DEFAULT_TARIFE.map((row) => {
  const placed = TREE_PLACEMENT.get(trKey(row.islem_adi));
  return placed && placed.kategori === row.kategori ? { ...row, alt_kategori: placed.altKategori } : row;
});

// Cerrahın prim almadığı işlemler: tarifede prim girilmiş olsa da 0 ₺'ye çekilir
const PRIMSIZ_CERRAHI = new Set(
  ['Kapalı Sinüs Lifting', 'Kemik Grefti', 'Kemik Grefti ve Membran', 'Membran', IYILESME_BASLIGI_ISLEM].map(trKey)
);
export const isPrimsizCerrahi = (islemName) => PRIMSIZ_CERRAHI.has(trKey(islemName));

const CERRAHI_VARSAYILANLARI = DEFAULT_TARIFE.filter(
  (d) => d.birim_prim > 0 || d.hasta_ucreti > 0 || isPrimsizCerrahi(d.islem_adi)
);

/**
 * Tarife satırlarının (mapTarifeRow çıktısı) cerrahi varsayılanlarına göre eksikleri.
 * Yalnızca 0 olan prim / ücret doldurulur, elle girilmiş tutar korunur; primsiz işlemlerin primi 0'a çekilir.
 * duzeltmeler: [{ id, alan, eski, yeni }] · eklenecekler: tarife tablosuna girecek satırlar
 */
export function cerrahiTarifeEksikleri(tarife = []) {
  const duzeltmeler = [];
  CERRAHI_VARSAYILANLARI.forEach((d) =>
    tarife
      .filter((t) => trKey(t.islemAdi) === trKey(d.islem_adi))
      .forEach((t) => {
        const prim = Number(t.birimPrim) || 0;
        const ucret = Number(t.hastaUcreti) || 0;
        const yeniPrim = isPrimsizCerrahi(d.islem_adi) ? 0 : prim || d.birim_prim;
        if (yeniPrim !== prim) duzeltmeler.push({ id: t.id, alan: 'birimPrim', eski: prim, yeni: yeniPrim });
        if (!ucret && d.hasta_ucreti) duzeltmeler.push({ id: t.id, alan: 'hastaUcreti', eski: ucret, yeni: d.hasta_ucreti });
      })
  );
  const membranVar = tarife.some((t) => trKey(t.islemAdi) === 'membran');
  return { duzeltmeler, eklenecekler: membranVar ? [] : DEFAULT_TARIFE.filter((d) => d.islem_adi === 'Membran') };
}

export const SESSION_ONLY_STANDARD = DEFAULT_TARIFE.filter((t) => t.seans_bazli).map((t) => t.islem_adi);

export function normalizeCategoryName(cat) {
  const c = String(cat || '').trim();
  if (!c) return 'Dış Hasta & Diğer';
  if (c === IMPLANT_BRAND_CATEGORY) return IMPLANT_BRAND_CATEGORY;
  if (c === ORTO_PRIM_ORANI_CATEGORY) return ORTO_PRIM_ORANI_CATEGORY;
  const low = c.toLocaleLowerCase('tr-TR');
  if (low === 'cerrahi' || low.includes('implant')) return 'Cerrahi & İmplantoloji';
  if (low === 'tedavi' || low.includes('restoratif') || low === 'estetik' || low.includes('beyazlatma')) {
    return 'Restoratif / Tedavi';
  }
  if (low === 'koruyucu' || low.includes('pedodonti')) return 'Koruyucu & Pedodonti';
  if (low === 'dış hasta' || low === 'diğer' || low.includes('dış hasta')) return 'Dış Hasta & Diğer';
  const found = PROCEDURE_CATEGORIES.find((p) => p.id.toLocaleLowerCase('tr-TR') === low);
  return found ? found.id : c;
}

// Tüm işlem seçiciler (UnifiedProcedurePicker) için veritabanı tarifesini katalogla birleştirir.
//
// Sıra PROCEDURE_TREE'dir (kategori → alt başlık → işlem). Ardından, tarifede olup listede
// bulunmayan (Tarife sekmesinden sonradan eklenen) işlemler kendi kategorisine eklenir:
// aynı adlı alt başlık varsa onun sonuna, yoksa yeni bir alt başlık olarak. HIDDEN_FROM_PICKER
// işlemleri tarifede dursa da seçicide gösterilmez. Fiyat/prim burada ham tarife değeridir;
// seçici özel kuralları (kanal, RT, kanal üstü dolgu…) utils fonksiyonlarıyla ayrıca uygular.
export function buildUnifiedProcedureCatalog(tarife = []) {
  const defaultByKey = new Map(DEFAULT_TARIFE.map((d) => [trKey(d.islem_adi), d]));
  const tariffByKey = new Map(
    (tarife || []).map((t) => [trKey(t.islemAdi || t.islem_adi), t]).filter(([k]) => k)
  );
  const endoKeys = new Set([...ENDO_STEPS.map((s) => trKey(s.name)), ...Object.keys(LEGACY_ENDO_RENAMES).map(trKey)]);
  const protezGroupBySub = new Map();
  PROTEZ_3LEVEL.forEach((g) => (g.flatSubs || []).forEach((s) => protezGroupBySub.set(s, g.sub)));

  // kategori → (alt başlık adı → item[]) — Map ekleme sırası = görüntüleme sırası
  const cats = new Map();
  PROCEDURE_CATEGORIES.forEach((c) => cats.set(c.id, new Map()));
  const subList = (cat, sub) => {
    if (!cats.has(cat)) cats.set(cat, new Map());
    const subs = cats.get(cat);
    if (!subs.has(sub)) subs.set(sub, []);
    return subs.get(sub);
  };

  const makeItem = (name, kategori, altKategori, isExtra) => {
    const key = trKey(name);
    const row = tariffByKey.get(key) || defaultByKey.get(key);
    return {
      val: name,
      label: name,
      kategori,
      altKategori,
      protezGroup: kategori === 'Protez' ? protezGroupBySub.get(altKategori) || '' : '',
      isExtra,
      birimPrim: Number(row?.birimPrim ?? row?.birim_prim ?? 0) || 0,
      hastaUcreti: Number(row?.hastaUcreti ?? row?.hasta_ucreti ?? 0) || 0,
      seansBazli: Boolean(row?.seansBazli ?? row?.seans_bazli),
    };
  };

  const seen = new Set();
  PROCEDURE_TREE.forEach((c) => {
    const cat = normalizeCategoryName(c.category);
    c.subs.forEach((s) => {
      const list = subList(cat, s.name);
      s.items.forEach((name) => {
        const key = trKey(name);
        if (!key || seen.has(key)) return;
        seen.add(key);
        list.push(makeItem(name.trim(), cat, s.name, false));
      });
    });
  });

  // Tarifeden sonradan eklenen işlemler
  (tarife || []).forEach((t) => {
    if (isHiddenMetaTariffRow(t)) return; // marka fiyatları / orto prim oranı işlem değildir
    const name = String(t.islemAdi || t.islem_adi || '').trim();
    const key = trKey(name);
    if (!key || seen.has(key) || HIDDEN_KEYS.has(key) || endoKeys.has(key) || PROTEZ_MATERIAL_KEYS.has(key) || name.includes(' — ')) return;
    seen.add(key);
    const cat = normalizeCategoryName(t.kategori || defaultByKey.get(key)?.kategori);
    const sub = String(t.altKategori || t.alt_kategori || '').trim() || 'Diğer';
    subList(cat, sub).push(makeItem(name, cat, sub, true));
  });

  const byCategory = new Map();
  cats.forEach((subs, cat) => byCategory.set(cat, Array.from(subs.values()).flat()));
  return byCategory;
}

const stripStageNumber = (stage) => String(stage || '').replace(/^\d+\.\s*/, '').trim();

/**
 * Dentin provası aşaması için aynı malzemenin teslim aşaması işlem adını döner
 * (ör. "Zirkon Kron / Köprü — Dentin Provası" → "Zirkon Kron / Köprü — Glaze / Bitim ve Simantasyon (Teslim)").
 * Dentin provasında "Teslim edildi" denirse teslim kaydı bu adla otomatik eklenir ve prim onda görünür.
 * Dentin provası değilse ya da malzemenin ayrı teslim aşaması yoksa '' döner.
 */
export function getDeliveryFollowUpIslem(islemName) {
  const clean = String(islemName || '').trim();
  if (!clean.includes(' — ')) return '';
  const [materialRaw, stageRaw = ''] = clean.split(' — ');
  const stageLower = stripStageNumber(stageRaw).toLocaleLowerCase('tr-TR');
  if (!stageLower.includes('dentin prova') || stageLower.includes('teslim')) return '';
  const material = materialRaw.trim();
  for (const group of PROTEZ_3LEVEL) {
    const mat = (group.materials || []).find((m) => m.name === material);
    if (!mat) continue;
    const teslim = (mat.stages || [])
      .map(stripStageNumber)
      .find((st) => st.toLocaleLowerCase('tr-TR').includes('teslim'));
    return teslim ? `${material} — ${teslim}` : '';
  }
  return '';
}

export function detectProcedureMeta(islemName, tarife = []) {
  const clean = String(islemName || '').trim();
  const lower = clean.toLocaleLowerCase('tr-TR');
  if (!clean) {
    return {
      islem: '',
      kategori: 'Restoratif / Tedavi',
      isEndo: false,
      isEndoPaid: false,
      isKanalUstuDolgu: false,
      isProtezStage: false,
      isDeliveryStage: false,
      deliveryFollowUp: '',
      asksDelivery: false,
      isResimantasyon: false,
      isImplantPlacement: false,
      isMuayene: false,
      isTomografiReferral: false,
      isSessionOnly: false,
      needsSimanQuestion: false,
    };
  }

  const isKanalUstuDolgu = isKanalUstuDolguProcedure(clean);
  // Eski parantezli adla kalmış kayıtlar güncel adımın kurallarını (ör. ücretsiz başlangıç) kullanır
  const endoLegacy = Object.entries(LEGACY_ENDO_RENAMES).find(([old]) => trKey(old) === lower)?.[1];
  const endoLower = endoLegacy ? trKey(endoLegacy) : lower;
  const endoStep = ENDO_STEPS.find((s) => s.name.toLocaleLowerCase('tr-TR') === endoLower);
  const isEndo =
    !isKanalUstuDolgu &&
    (Boolean(endoStep) || lower === 'kanal' || lower.includes('kanal') || lower.includes('retreatment'));
  const isEndoPaid = isEndo ? (endoStep ? endoStep.paid : true) : false;

  // Orto plak aşamaları (Essix, şeffaf plak ölçüsü) da " — " içerir ama protez değildir: teslim / siman sorusu sormaz
  // (Arda Hoca ölçüyü kendi alıp kendi labıyla çalışır; lab otomasyonu yoktur).
  const isProtezStage = 
    clean.includes(' — ') &&
    !clean.startsWith('Pekiştirme Plağı (Essix)') &&
    !clean.startsWith('Şeffaf Plak (Aligner)');
  const stagePart = isProtezStage ? clean.split(' — ')[1] || '' : '';
  const stageLower = stagePart.toLocaleLowerCase('tr-TR');
  // Teslim primi yalnızca teslim / simantasyon aşamasında işlenir (dentin provası teslim sayılmaz)
  const isDeliveryStage = stageLower.includes('teslim');
  // Dentin provasında da "Teslim edildi mi?" sorulur; teslim edildiyse teslim kaydı ayrıca eklenir
  const deliveryFollowUp = getDeliveryFollowUpIslem(clean);
  // Resimantasyonda teslim ve siman sorulur; ilk teslim olmadığı için teslim formu sorulmaz
  const isResimantasyon =
    lower === IMPLANT_RESIMANTASYON_ISLEM.toLocaleLowerCase('tr-TR') ||
    lower === SABIT_PROTEZ_RESIMANTASYON_ISLEM.toLocaleLowerCase('tr-TR');
  const asksDelivery = isDeliveryStage || Boolean(deliveryFollowUp) || isResimantasyon;

  const isImplantPlacement =
    lower === 'implant yerleştirme' || lower === 'immediat implant yerleştirme';

  const isTomografiReferral = lower.includes('tomografi') || lower.includes('cbct');

  const matchedTariff = (tarife || []).find(
    (t) => String(t.islemAdi || '').trim().toLocaleLowerCase('tr-TR') === lower
  );
  const matchedDefault = DEFAULT_TARIFE.find(
    (d) => d.islem_adi.toLocaleLowerCase('tr-TR') === lower
  );

  let kategori = matchedTariff?.kategori || matchedDefault?.kategori || '';
  if (!kategori) {
    if (isEndo) kategori = 'Endodonti';
    else if (
      isProtezStage ||
      lower.includes('protez') ||
      lower.includes('zirkon') ||
      lower.includes('porselen') ||
      lower.includes('simantasyon')
    ) {
      kategori = 'Protez';
    } else if (
      isImplantPlacement ||
      lower.includes('çekim') ||
      lower.includes('sinüs') ||
      lower.includes('greft') ||
      lower.includes('gömülü') ||
      lower.includes('rezeksiyon') ||
      lower.includes('kist')
    ) {
      kategori = 'Cerrahi & İmplantoloji';
    } else if (
      lower.includes('muayene') ||
      lower.includes('konsültasyon') ||
      lower.includes('röntgen') ||
      lower.includes('tomografi') ||
      lower.includes('cbct')
    ) {
      kategori = 'Muayene & Teşhis';
    } else if (lower.includes('detpol') || lower.includes('küretaj') || lower.includes('gingiv') || lower.includes('flep')) {
      kategori = 'Periodontoloji';
    } else if (
      lower.includes('ortodonti') ||
      lower.includes('braket') ||
      lower.includes('plak') ||
      lower.includes('pekiştirme plağı') ||
      lower.includes('essix') ||
      lower.includes('retainer')
    ) {
      kategori = 'Ortodonti';
    } else {
      kategori = 'Restoratif / Tedavi';
    }
  }
  kategori = normalizeCategoryName(kategori);

  const isMuayene =
    lower.includes('muayene') || lower.includes('konsültasyon') || kategori === 'Muayene & Teşhis';

  const isSessionOnly =
    Boolean(matchedTariff?.seansBazli) ||
    Boolean(matchedDefault?.seans_bazli) ||
    SESSION_ONLY_STANDARD.some((s) => s.toLocaleLowerCase('tr-TR') === lower);

  const isSabitOrImplantStage =
    isProtezStage &&
    !clean.startsWith('Total Protez') &&
    !clean.startsWith('Vakumlu Total') &&
    !clean.startsWith('Hareketli Bölümlü') &&
    !clean.startsWith('Parsiyel Protez') &&
    !clean.startsWith('Hassas Tutuculu') &&
    !clean.startsWith('Hassas Bağlantılı') &&
    !clean.startsWith('Gece Plağı') &&
    !clean.startsWith('Geçici / İmmediat');

  const needsSimanQuestion =
    (asksDelivery && isSabitOrImplantStage) ||
    (isSabitOrImplantStage && stageLower.includes('simantasyon') && !stageLower.includes('geçici')) ||
    lower === 'dış hasta simantasyonu' ||
    isResimantasyon ||
    lower === 'simantasyon';

  return {
    islem: clean,
    kategori,
    isEndo,
    isEndoPaid,
    isKanalUstuDolgu,
    isProtezStage,
    protezStage: stagePart,
    isDeliveryStage,
    deliveryFollowUp,
    asksDelivery,
    isResimantasyon,
    isImplantPlacement,
    isMuayene,
    isTomografiReferral,
    isSessionOnly,
    needsSimanQuestion,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// ESKİ KAYIT ADLARI → YENİ ADLAR (2026-12-10)
// Eskiden aşama adları baştaki aşama numarasıyla kaydediliyordu
// ("İmplant Üstü Porselen — 2. İmplant Üstü 1. Ölçü (Ölçü Postu ile)").
// Artık numara kayda yazılmıyor; eski kayıtlar bu eşlemeyle düzeltilir.
// ─────────────────────────────────────────────────────────────────────────────
const LEGACY_STAGE_RENAMES = {
  '2. İmplant Üstü 1. Ölçü (Ölçü Postu ile)': '2. Ölçü Postu ile Ölçü (1. Ölçü)',
  '3. Abutment Seçimi ve 2. Ölçü': '3. Abutment Seçimi ve Abutment Ölçüsü (2. Ölçü)',
  '4. İmplant Üstü Metal Altyapı Provası': '4. Metal Altyapı Provası',
  '4. İmplant Üstü Zirkonya Altyapı Provası': '4. Zirkonya Altyapı Provası',
  '4. İmplant Üstü Monolitik Zirkon Provası': '4. Monolitik Zirkon Provası',
  '5. İmplant Üstü Dentin Provası': '5. Dentin Provası',
  '6. İmplant Üstü Simantasyon / Vidalama ve Teslim': '6. Simantasyon / Vidalama ve Teslim',
  '5. İmplant Üstü Simantasyon / Vidalama ve Teslim': '5. Simantasyon / Vidalama ve Teslim',
  '7. İmplant Üstü Protez Yükseklik Kontrolü': '7. Protez Yükseklik Kontrolü',
  '6. İmplant Üstü Protez Yükseklik Kontrolü': '6. Protez Yükseklik Kontrolü',
  '3. İmplant Üstü 2. Ölçü (Bar / Abutment Ölçüsü)': '3. Bar / Abutment Ölçüsü (2. Ölçü)',
  '4. İmplant Üstü Dişli Prova': '4. Dişli Prova',
  '5. İmplant Üstü Dentin Prova & Teslim': '5. Dentin Prova & Teslim',
  '1. 1. Ölçü (Metal Kaşık ile)': '1. Metal Kaşık ile Ölçü (1. Ölçü)',
  '2. 2. Ölçü (Kişisel Kaşık ile Fonksiyonel Ölçü)': '2. Kişisel Kaşık ile Fonksiyonel Ölçü (2. Ölçü)',
  '1. 1. Ölçü (Fabrikasyon Kaşık ile)': '1. Fabrikasyon Kaşık ile Ölçü (1. Ölçü)',
  '2. 2. Ölçü (Kişisel Kaşık & Kenar Şekillendirme)': '2. Kişisel Kaşık ile Ölçü & Kenar Şekillendirme (2. Ölçü)',
  '2. 2. Ölçü (Kişisel Kaşık ile)': '2. Kişisel Kaşık ile Ölçü (2. Ölçü)',
};

function stripStageNo(stage) {
  return String(stage || '').replace(/^\d+\.\s+/, '');
}

/** Aşamanın eski yazımları. Aşama numarası sonradan değişebildiği için numarasız ada göre bulunur. */
const eskiAsamaAdlari = (stage) =>
  Object.entries(LEGACY_STAGE_RENAMES)
    .filter(([, yeni]) => stripStageNo(yeni) === stripStageNo(stage))
    .flat();

/** Map<eski işlem adı (küçük harf), yeni işlem adı> — yalnızca birebir eşleşen adlar */
export function buildLegacyProtezNameMap() {
  const map = new Map();
  PROTEZ_3LEVEL.forEach((g) =>
    g.materials.forEach((m) =>
      m.stages.forEach((stage) => {
        const next = `${m.name} — ${stripStageNo(stage)}`;
        [stage, ...eskiAsamaAdlari(stage)].forEach((eski) => {
          const o = `${m.name} — ${eski}`;
          if (o !== next) map.set(o.toLocaleLowerCase('tr-TR'), next);
        });
      })
    )
  );
  return map;
}

// Malzeme + aşama adı → klinik sıra numarası (1..N); PROTEZ_3LEVEL'deki kesin sıradan üretilir.
const PROTEZ_STAGE_ORDER_MAP = new Map();
(() => {
  PROTEZ_3LEVEL.forEach((g) =>
    g.materials.forEach((m) => {
      const matKey = trKey(m.name);
      (m.stages || []).forEach((stage, idx) => {
        const order = idx + 1;
        [stage, ...eskiAsamaAdlari(stage)].forEach((s) =>
          PROTEZ_STAGE_ORDER_MAP.set(`${matKey}|${trKey(stripStageNo(s))}`, order)
        );
      });
    })
  );
})();

/**
 * Aynı gün / saatteki protez ve implant işlemlerini klinik sıraya dizmek için sıra numarası döner.
 * İmplant yerleştirme: 0, iyileşme başlığı: 0.5, protez aşamaları: 1..N (PROTEZ_3LEVEL sırası), teslim sonrası: 20..21.
 * Protezle ilgisiz işlemlerde -1 döner.
 */
export function getProtezStageSortOrder(islemName) {
  const clean = String(islemName || '').trim();
  if (!clean) return -1;
  const lower = trKey(clean);
  if (lower === 'implant yerleştirme' || lower === 'immediat implant yerleştirme') return 0;
  if (isIyilesmeBasligi(clean)) return 0.5;
  if (clean.includes(' — ')) {
    const [matRaw, stageRaw = ''] = clean.split(' — ');
    const matKey = trKey(resolveProtezMaterialName(matRaw));
    const stageClean = trKey(stripStageNo(stageRaw));
    const exact = PROTEZ_STAGE_ORDER_MAP.get(`${matKey}|${stageClean}`);
    if (exact !== undefined) return exact;
    // Eski / özel aşama adları için genel klinik sıra fallback'i
    if (stageClean.includes('tırnak') || stageClean.includes('mock-up')) return 1;
    if (stageClean.includes('preparasyon')) return 2;
    if (stageClean.includes('2. ölçü') || stageClean.includes('abutment') || stageClean.includes('kişisel kaşık') || stageClean.includes('bar /')) return 4;
    if (stageClean.includes('ölçü')) return 3;
    if (stageClean.includes('geçici')) return 4.5;
    if (stageClean.includes('iskelet') || stageClean.includes('altyapı') || stageClean.includes('metal prova') || stageClean.includes('zirkon prova')) return 5;
    if (stageClean.includes('kapanış') || stageClean.includes('mum duvar')) return 5.5;
    if (stageClean.includes('dişli prova')) return 6;
    if (stageClean.includes('dentin') && !stageClean.includes('teslim')) return 7;
    if (stageClean.includes('kontrol') || stageClean.includes('vuruk') || stageClean.includes('yükseklik')) return 9;
    if (stageClean.includes('teslim') || stageClean.includes('bitim') || stageClean.includes('simantasyon')) return 8;
    if (stageClean.includes('prova')) return 5;
    return -1;
  }
  if (lower.includes('desimantasyon')) return 20;
  if (lower.includes('resimantasyon')) return 21;
  if (lower === 'protez tamiri / kırık onarımı' || lower === 'protez besleme (reline)' || lower.startsWith('protez yükseklik kontrolü')) return 20;
  if (lower === 'kron / köprü sökümü' || lower === 'implant sökümü') return 22;
  return -1;
}
// ─────────────────────────────────────────────────────────────────────────────
// GÜNCEL TARİFE LİSTESİ — Tarife sayfası işlem listesiyle birebir aynı olmalı.
// Protez: her malzeme (ör. "Zirkon Kron / Köprü") kendi tarife satırıdır; teslim
// aşamasındaki prim/ücret bu satırdan okunur. Diğer kategoriler PROCEDURE_TREE'dir.
// sources: satır yeni eklenirken fiyat/prim kopyalanacak eski tarife satırları (sırayla).
// ─────────────────────────────────────────────────────────────────────────────
const PROTEZ_MATERIAL_LEGACY_KEY = {
  'Porselen Kron / Köprü': 'Porselen',
  'Zirkon Kron / Köprü': 'Zirkon',
  'Monolitik Zirkon Kron / Köprü': 'Monolitik Zirkon',
  'E-max / Tam Seramik Kron': 'E-max / Tam Seramik',
  'Porselen Lamine Veneer': 'E-max / Tam Seramik',
  'İmplant Üstü Porselen': 'Porselen',
  'İmplant Üstü Zirkon': 'Zirkon',
  'İmplant Üstü Monolitik Zirkon': 'Monolitik Zirkon',
  'İmplant Üstü Hibrit / All-on-4': 'Total',
  'Total Protez': 'Total',
  'Vakumlu Total Protez': 'Vakumlu Total',
  'Hareketli Bölümlü Protez (HBP)': 'Parsiyel',
  'Parsiyel Protez': 'Parsiyel',
  'Hassas Tutuculu Protez': 'Parsiyel',
  'Hassas Bağlantılı Protez (HBP)': 'Parsiyel',
  'Gece Plağı / Bruksizm Splinti': 'Gece Plağı',
  'Geçici / İmmediat Protez': 'Total',
};

const TARIFF_LEGACY_SOURCES = {
  'Kanal Dolumu': ['Kanal Dolumu (Obturasyon)', 'Kanal', 'Kanal Dolumu — Tek Kanallı (Obturasyon)'],
  'Kanal Dolumu (RT)': ['Kanal Tedavisi Yenileme (Retreatment)', 'Kanal'],
  'Alveolit Pansumanı / Sütür Alımı': ['Alveolit Pansumanı / Dikiş Alımı'],
  // HBP satırı eklenirken prim / ücret eski HBP ya da parsiyel satırından kopyalanır
  [HBP_MATERIAL]: ['Hassas Bağlantılı Protez (HBP)', 'Parsiyel Protez'],
};

// Eski (artık listede olmayan) tarife adı → yerine geçen güncel satır (prim/ücret okumak için)
export const LEGACY_TARIFF_REPLACEMENTS = (() => {
  const map = {};
  Object.entries(TARIFF_LEGACY_SOURCES).forEach(([name, olds]) =>
    olds.forEach((o) => {
      if (!map[trKey(o)]) map[trKey(o)] = name;
    })
  );
  map[trKey('Kanal Dolumu — Çok Kanallı (Obturasyon)')] = 'Kanal Dolumu';
  return map;
})();

export function getProtezMaterialLegacyKey(materialName) {
  return PROTEZ_MATERIAL_LEGACY_KEY[String(materialName || '').trim()] || '';
}

// Çekim primi dişe göre: "Çekim" satırı arka (posterior) diş primi, bu gizli satır ön (anterior: 1-2-3)
// diş primidir. İşlem listesinde ayrı kalem değildir; yalnızca Tarife sayfasında Çekim'in altında görünür.
export const CEKIM_ANTERIOR_TARIFF = 'Çekim — Ön Diş (Anterior)';

export function buildCurrentTariffList() {
  const defaultByKey = new Map(RAW_DEFAULT_TARIFE.map((d) => [trKey(d.islem_adi), d]));
  const out = [];
  const seen = new Set();
  const push = (row) => {
    const k = trKey(row.islem_adi);
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push(row);
  };
  PROCEDURE_TREE.forEach((c) => {
    if (c.category === 'Protez') {
      PROTEZ_3LEVEL.forEach((g) =>
        g.materials.forEach((m) =>
          push({
            islem_adi: m.name,
            kategori: 'Protez',
            alt_kategori: g.title,
            seans_bazli: g.sub === 'hareketli' || g.sub === 'diger' || m.name.includes('Hibrit'),
            sources: [...(TARIFF_LEGACY_SOURCES[m.name] || []), PROTEZ_MATERIAL_LEGACY_KEY[m.name]].filter(Boolean),
          })
        )
      );
    }
    c.subs.forEach((s) =>
      s.items.forEach((name) => {
        const def = defaultByKey.get(trKey(name));
        push({
          islem_adi: name,
          kategori: c.category,
          alt_kategori: s.name,
          seans_bazli: def ? Boolean(def.seans_bazli) : false,
          sources: TARIFF_LEGACY_SOURCES[name] || [],
        });
        if (name === 'Çekim') {
          push({
            islem_adi: CEKIM_ANTERIOR_TARIFF,
            kategori: c.category,
            alt_kategori: s.name,
            seans_bazli: false,
            sources: ['Çekim'],
            primOnly: true,
          });
        }
      })
    );
  });
  return out;
}