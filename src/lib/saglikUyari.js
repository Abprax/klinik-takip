import { extractSubstanceComponents, getTurkishSubstanceLabel } from './titckCatalog';

export const SAGLIK_GRUPLARI = [
  {
    baslik: 'Alerjiler',
    etiketler: [
      'Penisilin alerjisi',
      'NSAİİ / aspirin alerjisi',
      'Lokal anestezik alerjisi',
      'Lateks alerjisi',
      'Klorheksidin alerjisi',
    ],
  },
  {
    baslik: 'Bulaşıcı Hastalıklar',
    etiketler: [
      'Hepatit A (HAV)',
      'Hepatit B (HBV)',
      'Hepatit C (HCV)',
      'HIV / AIDS',
      'Tüberküloz (Verem)',
      'Sifiliz (Frengi)',
      'Herpes (Aktif HSV / Uçuk)',
      'COVID-19 / Aktif Solunum Yolu Enfeksiyonu',
    ],
  },
  {
    baslik: 'Riskli İlaç Grupları',
    etiketler: [
      'Kan sulandırıcı (Coumadin, Xarelto, Coraspin vb.)',
      'Bifosfonat (osteoporoz / kanser tedavisi)',
    ],
  },
  {
    baslik: 'Sistemik Hastalıklar',
    etiketler: [
      'M.I. (Kalp krizi) / Stent / Bypass öyküsü',
      'Ritim bozukluğu (AF / Aritmi)',
      'Kalp hastalığı / kalp yetmezliği',
      'Kalp kapak protezi / endokardit öyküsü',
      'Hipertansiyon',
      'Diyabet',
      'Kanama bozukluğu',
      'Astım',
      'Mide ülseri / gastrit',
      'Böbrek yetmezliği',
      'Karaciğer hastalığı',
      'Epilepsi',
      'Baş-boyun radyoterapisi',
      'Kemoterapi / bağışıklık baskılanması',
    ],
  },
  { baslik: 'Durum', etiketler: ['Gebelik', 'Emzirme'] },
];

export const TUM_SAGLIK_ETIKETLERI = SAGLIK_GRUPLARI.flatMap((g) => g.etiketler);
export const ALERJI_ETIKETLERI = new Set(SAGLIK_GRUPLARI[0].etiketler);
export const BULASICI_ETIKETLERI = new Set(
  SAGLIK_GRUPLARI.find((g) => g.baslik === 'Bulaşıcı Hastalıklar').etiketler
);

const BULASICI_ANAHTAR_RE = /hepatit|\bhiv\b|\baids\b|tüberküloz|tuberkuloz|verem|sifiliz|frengi|herpes|covid/;

// Hazır listedeki veya serbest yazılmış bulaşıcı hastalık etiketi mi?
export function isBulasiciEtiket(etiket) {
  if (BULASICI_ETIKETLERI.has(etiket)) return true;
  return BULASICI_ANAHTAR_RE.test(String(etiket || '').toLocaleLowerCase('tr-TR'));
}

export function getBulasiciEtiketler(etiketler = []) {
  return (Array.isArray(etiketler) ? etiketler : []).filter(isBulasiciEtiket);
}

const T = {
  penisilin: 'Penisilin alerjisi',
  nsaiiAlerji: 'NSAİİ / aspirin alerjisi',
  lokal: 'Lokal anestezik alerjisi',
  lateks: 'Lateks alerjisi',
  klorheksidin: 'Klorheksidin alerjisi',
  antikoagulan: 'Kan sulandırıcı (Coumadin, Xarelto, Coraspin vb.)',
  bifosfonat: 'Bifosfonat (osteoporoz / kanser tedavisi)',
  mi: 'M.I. (Kalp krizi) / Stent / Bypass öyküsü',
  ritim: 'Ritim bozukluğu (AF / Aritmi)',
  diyabet: 'Diyabet',
  hipertansiyon: 'Hipertansiyon',
  kalp: 'Kalp hastalığı / kalp yetmezliği',
  kapak: 'Kalp kapak protezi / endokardit öyküsü',
  kanama: 'Kanama bozukluğu',
  astim: 'Astım',
  ulser: 'Mide ülseri / gastrit',
  bobrek: 'Böbrek yetmezliği',
  karaciger: 'Karaciğer hastalığı',
  epilepsi: 'Epilepsi',
  radyoterapi: 'Baş-boyun radyoterapisi',
  immun: 'Kemoterapi / bağışıklık baskılanması',
  gebelik: 'Gebelik',
  emzirme: 'Emzirme',
};

const low = (s) => String(s || '').toLocaleLowerCase('tr-TR');
// Serbest yazılmış etiketleri de yakalamak için anahtar kelimeyle arar
const hasKw = (etiketler, re) => (Array.isArray(etiketler) ? etiketler : []).some((e) => re.test(low(e)));
const RE_HEP_A = /hepatit\s*a\b|\bhav\b/;
const RE_HEP_B = /hepatit\s*b\b|\bhbv\b/;
const RE_HEP_C = /hepatit\s*c\b|\bhcv\b/;
const RE_HIV = /\bhiv\b|\baids\b/;
const RE_SIFILIZ = /sifiliz|frengi/;
const RE_TBC = /tüberküloz|tuberkuloz|verem/;
const RE_COVID = /covid/;
const RE_HERPES = /herpes|\bhsv\b|uçuk/;
const atcOf = (item) => String(item?.atcKodu || item?.atc || '').trim().toUpperCase();
const text = (item) => low(`${item?.ad || ''} ${item?.etkenMadde || ''}`);

export const ilacSinifi = {
  penisilin: (i) =>
    atcOf(i).startsWith('J01C') ||
    /amoksisilin|amoxicillin|ampisilin|ampicillin|sultamisilin|sultamicillin|penisilin|penicillin|augmentin|amoklavin|largopen|klamoks|croxilex|alfasid/.test(
      text(i)
    ),
  sefalosporin: (i) =>
    atcOf(i).startsWith('J01D') ||
    /sefuroksim|cefuroxime|sefazolin|cefazolin|sefaleksin|cefalexin|seftriakson|ceftriaxone|sefiksim|cefixime|zinnat|aksef/.test(
      text(i)
    ),
  florokinolon: (i) =>
    atcOf(i).startsWith('J01M') ||
    /siprofloksasin|ciprofloxacin|levofloksasin|levofloxacin|moksifloksasin|moxifloxacin|ofloksasin|cipro/.test(text(i)),
  nsaii: (i) =>
    atcOf(i).startsWith('M01A') ||
    /ibuprofen|deksketoprofen|dexketoprofen|ketoprofen|flurbiprofen|naproksen|naproxen|diklofenak|diclofenac|etodolak|etodolac|tenoksikam|tenoxicam|aspirin|asetilsalisilik|acetylsalicylic|meloksikam|meloxicam|nimesulid|lornoksikam|arveles|dexofen|dex-forte|dexday|oksamen|tilcotil|majezik|apranax|aprol|cataflam|voltaren|dikloron|dolorex|brufen|nurofen|etol|melox/.test(
      text(i)
    ),
  parasetamol: (i) =>
    atcOf(i).startsWith('N02BE') || /parasetamol|paracetamol|parol|calpol|tylol|minofen/.test(text(i)),
  metronidazol: (i) =>
    atcOf(i).startsWith('P01AB') ||
    atcOf(i).startsWith('J01XD') ||
    /metronidazol|metronidazole|flagyl|nidazol|ornidazol|ornidazole|biteral/.test(text(i)),
  makrolid: (i) =>
    atcOf(i).startsWith('J01FA') ||
    /azitromisin|azithromycin|klaritromisin|clarithromycin|eritromisin|erythromycin|zitromax|azitro|macrol|klacid/.test(
      text(i)
    ),
  klaritromisin: (i) =>
    atcOf(i) === 'J01FA09' || /klaritromisin|clarithromycin|macrol|klacid/.test(text(i)),
  kortikosteroid: (i) =>
    atcOf(i).startsWith('H02AB') ||
    /prednizolon|prednisolone|metilprednizolon|methylprednisolone|deksametazon|dexamethasone|betametazon|betamethasone|prednol|dekort|deltacortril|diprospan/.test(
      text(i)
    ) ||
    low(i?.kategori).includes('kortikosteroid'),
  ppi: (i) =>
    atcOf(i).startsWith('A02BC') ||
    /lansoprazol|lansoprazole|pantoprazol|pantoprazole|esomeprazol|esomeprazole|omeprazol|omeprazole|rabeprazol|rabeprazole|lansor|nexium|panto|pantpas|pulcet|pariet|omeprol/.test(
      text(i)
    ),
  klorheksidin: (i) =>
    atcOf(i) === 'A01AB03' || /klorheksidin|chlorhexidine|kloroben|andorex|klorhex|fargen/.test(text(i)),
  antibiyotik: (i) =>
    atcOf(i).startsWith('J01') ||
    atcOf(i).startsWith('P01AB') ||
    low(i?.kategori).includes('antibiyotik') ||
    /amoksisilin|amoxicillin|sultamisilin|klindamisin|clindamycin|metronidazol|ornidazol|azitromisin|klaritromisin|sefuroksim|siprofloksasin/.test(
      text(i)
    ),
  antikoagulan: (i) =>
    atcOf(i).startsWith('B01A') ||
    /warfarin|varfarin|coumadin|warfmadin|plasorin|warsu|rivaroxaban|rivaroksaban|xarelto|apixaban|apiksaban|eliquis|dabigatran|pradaxa|edoxaban|edoksaban|lixiana|enoxaparin|enoksaparin|clexane|klopidogrel|clopidogrel|plavix|pingel|tikagrelor|ticagrelor|brilinta|prasugrel|effient|coraspin|ecoprin/.test(
      text(i)
    ),
  varfarin: (i) =>
    atcOf(i) === 'B01AA03' || /warfarin|varfarin|coumadin|warfmadin|plasorin|warsu/.test(text(i)),
  statin: (i) =>
    atcOf(i).startsWith('C10AA') || /atorvastatin|simvastatin|rosuvastatin|pravastatin|ator\b|lipitor|zocor|crestor/.test(text(i)),
  digoksin: (i) => atcOf(i) === 'C01AA05' || /digoxin|digoksin/.test(text(i)),
  amiodaron: (i) => atcOf(i) === 'C01BD01' || /amiodaron|amiodarone|cordarone/.test(text(i)),
  betaBlokerNonSelektif: (i) => atcOf(i).startsWith('C07AA') || /propranolol|dideral/.test(text(i)),
  bifosfonat: (i) =>
    atcOf(i).startsWith('M05BA') ||
    atcOf(i).startsWith('M05BB') ||
    atcOf(i) === 'M05BX04' ||
    /alendron|ibandron|zoledron|risedron|denosumab|prolia|xgeva|zometa|aclasta|fosamax|bonviva/.test(text(i)),
};

export function getPatientAgeYears(dogumTarihi) {
  const s = String(dogumTarihi || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  const now = new Date();
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}

// Ad / etken madde karşılaştırması için sadeleştirme (boşluk, noktalama ve doz ifadeleri atılır)
const sadeAd = (s) =>
  low(s)
    .replace(/\d+([.,]\d+)?\s*(mg|mcg|g|ml|iu|%)?/g, ' ')
    .replace(/[^a-zçğıöşü]+/g, ' ')
    .trim();
const ilkKelime = (s) => sadeAd(s).split(' ')[0] || '';
const ALERJI_SINIFLARI = [
  ['penisilin', 'penisilin grubu'],
  ['sefalosporin', 'sefalosporin grubu'],
  ['florokinolon', 'florokinolon grubu'],
  ['nsaii', 'NSAİİ grubu'],
  ['makrolid', 'makrolid grubu'],
  ['metronidazol', 'nitroimidazol grubu'],
  ['kortikosteroid', 'kortikosteroid grubu'],
  ['klorheksidin', 'klorheksidin'],
  ['parasetamol', 'parasetamol'],
];

/**
 * Reçeteye eklenen ilaç hastanın "Alerjisi Olan İlaçlar" listesindeki bir ilaçla eşleşiyor mu?
 * Aynı ilaç / etken madde / ATC kodu → tehlike; aynı ilaç grubu (ör. Apranax alerjisi + başka NSAİİ) → dikkat.
 */
export function getAlerjikIlacUyarilari(alerjikIlaclar = [], item) {
  const list = Array.isArray(alerjikIlaclar) ? alerjikIlaclar : [];
  const out = [];
  if (!item || !list.length) return out;
  const itemAd = ilkKelime(item.ad);
  const itemEtken = sadeAd(item.etkenMadde);
  const itemSade = sadeAd(item.ad);
  const itemAtc = atcOf(item);
  const itemTokens = new Set(extractSubstanceComponents(item));
  for (const a of list) {
    const aAd = ilkKelime(a.ad);
    const aEtken = sadeAd(a.etkenMadde);
    const aAtc = atcOf(a);
    // Etken madde bazlı eşleşme: ortak kanonik etken madde bileşeni (naproksen = naproxen = Apranax = Aprol ...)
    const ortak = extractSubstanceComponents(a).filter((t) => itemTokens.has(t));
    const ayni =
      ortak.length > 0 ||
      (aAtc.length >= 7 && aAtc === itemAtc) ||
      (aAd && aAd.length >= 3 && aAd === itemAd) ||
      (aEtken && itemEtken && aEtken === itemEtken) ||
      (aAd && aAd.length >= 4 && (itemEtken.includes(aAd) || itemSade.includes(aAd)));
    if (ayni) {
      const etiket = ortak.length
        ? ortak.map(getTurkishSubstanceLabel).join(', ')
        : getTurkishSubstanceLabel(a.etkenMadde) || a.ad;
      out.push({
        seviye: 'tehlike',
        mesaj: `ALERJİ! Aynı etken madde (${etiket}): Hasta "${a.ad}" alerjisi bildirdi. Bu ilacı yazmayın.`,
      });
      continue;
    }
    const sinif = ALERJI_SINIFLARI.find(([key]) => ilacSinifi[key](a) && ilacSinifi[key](item));
    if (sinif) {
      out.push({
        seviye: sinif[0] === 'penisilin' || sinif[0] === 'nsaii' ? 'tehlike' : 'dikkat',
        mesaj: `Alerji uyarısı: Hasta "${a.ad}" ilacına alerjik; bu ilaç da ${sinif[1]} (çapraz reaksiyon riski).`,
      });
    }
  }
  return out;
}

export function getIlacUyarilari(
  etiketler = [],
  item,
  { kullandigiIlaclar = [], alerjikIlaclar = [], yas = null } = {}
) {
  const c = ilacSinifi;
  const chronic = Array.isArray(kullandigiIlaclar) ? kullandigiIlaclar : [];

  const hasTag = (t) => etiketler.includes(t);
  const hasAntikoagulan = hasTag(T.antikoagulan) || chronic.some(c.antikoagulan);
  const hasVarfarin = chronic.some(c.varfarin);
  const hasStatin = chronic.some(c.statin);
  const hasDigoksin = chronic.some(c.digoksin);
  const hasAmiodaron = chronic.some(c.amiodaron);

  const out = [];
  const add = (seviye, mesaj) => {
    if (!out.some((x) => x.mesaj === mesaj)) out.push({ seviye, mesaj });
  };

  getAlerjikIlacUyarilari(alerjikIlaclar, item).forEach((u) => add(u.seviye, u.mesaj));

  if (hasTag(T.penisilin) && c.penisilin(item)) {
    add('tehlike', 'Penisilin alerjisi! Bu ilaç penisilin grubundandır. Alternatif: klindamisin veya azitromisin.');
  }
  if (hasTag(T.penisilin) && c.sefalosporin(item)) {
    add('dikkat', 'Penisilin alerjisi: Sefalosporinlerde çapraz reaksiyon riski vardır (anafilaksi öyküsünde kaçının).');
  }
  if (hasTag(T.nsaiiAlerji) && c.nsaii(item)) {
    add('tehlike', 'NSAİİ / aspirin alerjisi! Ağrı kesici olarak parasetamol tercih edin.');
  }
  if (hasTag(T.klorheksidin) && c.klorheksidin(item)) {
    add('tehlike', 'Klorheksidin alerjisi! Bu gargara klorheksidin içerir.');
  }

  if (c.nsaii(item)) {
    if (hasAntikoagulan) add('tehlike', 'Kan sulandırıcı kullanıyor: NSAİİ kanama riskini artırır; parasetamol tercih edin.');
    if (hasTag(T.kanama)) add('tehlike', 'Kanama bozukluğu: NSAİİ kanama riskini artırır.');
    if (hasTag(T.ulser)) add('tehlike', 'Mide ülseri / gastrit: NSAİİ önerilmez; gerekirse mide koruyucu ekleyin.');
    if (hasTag(T.gebelik)) add('tehlike', 'Gebelikte NSAİİ önerilmez (özellikle 20. haftadan sonra); parasetamol tercih edin.');
    if (hasTag(T.bobrek)) add('tehlike', 'Böbrek yetmezliği: NSAİİ böbrek fonksiyonunu bozabilir.');
    if (hasTag(T.mi)) add('dikkat', 'M.I. / Stent öyküsü: NSAİİ kardiyovasküler olay riskini artırabilir; kısa süreli veya parasetamol tercih edin.');
    if (hasTag(T.astim)) add('dikkat', 'Astım: NSAİİ bazı hastalarda bronkospazmı tetikleyebilir.');
    if (hasTag(T.hipertansiyon)) add('dikkat', 'Hipertansiyon: NSAİİ kan basıncını yükseltebilir.');
    if (hasTag(T.kalp)) add('dikkat', 'Kalp hastalığı: NSAİİ kalp yetmezliğini kötüleştirebilir.');
  }

  if (c.florokinolon(item)) {
    if (hasTag(T.gebelik) || hasTag(T.emzirme)) {
      add('tehlike', 'Gebelik / Emzirme: Florokinolonlar (siprofloksasin) kullanılmamalıdır.');
    }
    if (yas !== null && yas < 18) {
      add('tehlike', `Hasta ${yas} yaşında: 18 yaş altında florokinolonlar kıkırdak hasarı riski nedeniyle kontrendikedir.`);
    }
    if (hasTag(T.epilepsi)) {
      add('tehlike', 'Epilepsi: Florokinolonlar nöbet eşiğini düşürebilir.');
    }
    if (hasAmiodaron || hasTag(T.ritim)) {
      add('tehlike', 'Ritim bozukluğu / Amiodaron: Florokinolonlar QT uzaması ve aritmi riskini artırır.');
    }
  }

  const hasHepatit = hasKw(etiketler, RE_HEP_A) || hasKw(etiketler, RE_HEP_B) || hasKw(etiketler, RE_HEP_C);
  const karaciger = hasTag(T.karaciger) || hasHepatit;

  if (c.metronidazol(item)) {
    if (hasVarfarin || hasAntikoagulan) add('dikkat', 'Metronidazol/Ornidazol varfarinin etkisini artırır; INR yükselebilir.');
    if (hasTag(T.gebelik)) add('dikkat', 'Gebelik: Metronidazolden ilk trimesterde kaçınılması önerilir.');
    if (hasTag(T.emzirme)) add('dikkat', 'Emzirme: Metronidazol süte geçer; emzirmeye ara verilmesi gerekebilir.');
    if (karaciger) {
      add('dikkat', hasHepatit && !hasTag(T.karaciger)
        ? 'Hepatit (karaciğer tutulumu): Metronidazol dozu azaltılmalıdır.'
        : 'Karaciğer hastalığı: Metronidazol dozu azaltılmalıdır.');
    }
  }

  if (c.makrolid(item)) {
    const ilacAdi = c.klaritromisin(item) ? 'Klaritromisin' : 'Makrolid';
    if (hasVarfarin || hasAntikoagulan) {
      add('dikkat', `${ilacAdi} antikoagülan (özellikle varfarin) etkisini ve kanama riskini artırabilir.`);
    }
    if (c.klaritromisin(item) && hasStatin) {
      add('tehlike', 'Statin etkileşimi! Klaritromisin atorvastatin/simvastatin düzeyini ciddi artırır (rabdomiyoliz riski).');
    }
    if (hasDigoksin) {
      add('dikkat', `${ilacAdi} digoksin toksisitesi riskini artırabilir.`);
    }
    if (hasAmiodaron || hasTag(T.ritim)) {
      add('tehlike', `Ritim bozukluğu / Amiodaron: ${ilacAdi} QT uzaması ve aritmi riskini artırır.`);
    }
  }

  if (c.parasetamol(item) && karaciger) {
    add(
      'dikkat',
      hasHepatit && !hasTag(T.karaciger)
        ? 'Hepatit (karaciğer tutulumu): Parasetamol günlük dozu düşük tutulmalı (en fazla 2 g).'
        : 'Karaciğer hastalığı: Parasetamol günlük dozu düşük tutulmalı (en fazla 2 g).'
    );
  }

  if (c.kortikosteroid(item)) {
    if (hasTag(T.diyabet)) add('dikkat', 'Diyabet: Kortikosteroid kan şekerini yükseltir.');
    if (hasTag(T.ulser)) add('dikkat', 'Mide ülseri / gastrit: Kortikosteroid mideyi tahriş eder; PPİ ekleyin.');
    if (hasTag(T.hipertansiyon)) add('dikkat', 'Hipertansiyon: Kortikosteroid tansiyonu yükseltebilir.');
    if (hasTag(T.gebelik)) add('dikkat', 'Gebelik: Kortikosteroid için kadın doğum hekimine danışın.');
  }

  if (c.antibiyotik(item) && hasTag(T.bobrek)) {
    add('dikkat', 'Böbrek yetmezliği: Antibiyotik dozunun böbrek fonksiyonuna göre ayarlanması gerekebilir.');
  }

  return out;
}

export function getReceteGenelUyarilari(items = []) {
  const out = [];
  const nsaiiler = items.filter(ilacSinifi.nsaii);
  if (nsaiiler.length > 1) {
    out.push({
      seviye: 'dikkat',
      mesaj: `Reçetede birden fazla NSAİİ var (${nsaiiler.map((i) => i.ad).join(', ')}).`,
    });
  }

  // Aynı etken madde / ATC tekrarı kontrolü
  const byEtken = new Map();
  items.forEach((i) => {
    const key = low(i.etkenMadde || '').trim();
    if (!key) return;
    if (!byEtken.has(key)) byEtken.set(key, []);
    byEtken.get(key).push(i.ad);
  });
  for (const [etken, names] of byEtken.entries()) {
    if (names.length > 1) {
      out.push({
        seviye: 'tehlike',
        mesaj: `Aynı etken madde (${etken}) birden fazla ilaçta tekrar ediyor: ${names.join(', ')}.`,
      });
    }
  }

  // NSAİİ + Kortikosteroid birlikte ama Mide Koruyucu yok
  const hasNsaii = nsaiiler.length > 0;
  const hasSteroid = items.some(ilacSinifi.kortikosteroid);
  const hasPpi = items.some(ilacSinifi.ppi);
  if (hasNsaii && hasSteroid && !hasPpi) {
    out.push({
      seviye: 'dikkat',
      mesaj: 'NSAİİ + Kortikosteroid birlikte yazılmış: GI kanama riski için mide koruyucu (PPİ) eklenmesi önerilir.',
    });
  }

  // Florokinolon + Kortikosteroid
  if (items.some(ilacSinifi.florokinolon) && hasSteroid) {
    out.push({
      seviye: 'tehlike',
      mesaj: 'Florokinolon + Kortikosteroid birlikte kullanımı tendon rüptürü riskini ciddi ölçüde artırır.',
    });
  }

  return out;
}

const CERRAHI_RE = /çekim|implant yerleştirme|sinüs|greft|gömülü|kist|rezeksiyon|cerrahi|flep|frenektomi|gingivektomi|operasyon/;

export function isCerrahiIslem(islem) {
  return CERRAHI_RE.test(low(islem));
}

export function getIslemUyarilari(etiketler = [], islem = '', kullandigiIlaclar = [], alerjikIlaclar = []) {
  const has = (t) => etiketler.includes(t);
  const chronic = Array.isArray(kullandigiIlaclar) ? kullandigiIlaclar : [];
  const proc = low(islem);
  const cerrahi = isCerrahiIslem(islem);
  const kemik = /çekim|implant|sinüs|greft|gömülü/.test(proc);
  const out = [];
  const add = (seviye, mesaj) => {
    if (!out.some((x) => x.mesaj === mesaj)) out.push({ seviye, mesaj });
  };

  const hasAntikoagulan = has(T.antikoagulan) || chronic.some(ilacSinifi.antikoagulan);
  const hasBifosfonat = has(T.bifosfonat) || chronic.some(ilacSinifi.bifosfonat);
  const hasNonSelBeta = chronic.some(ilacSinifi.betaBlokerNonSelektif);

  const alerjikler = (Array.isArray(alerjikIlaclar) ? alerjikIlaclar : []).map((a) => a?.ad).filter(Boolean);
  if (alerjikler.length) add('tehlike', `Alerjisi olan ilaçlar: ${alerjikler.join(', ')}. Reçete ve anestezide dikkat!`);
  if (has(T.lokal)) add('tehlike', 'Lokal anestezik alerjisi! Anestezi öncesi alerji öyküsünü kontrol edin.');
  if (has(T.lateks)) add('tehlike', 'Lateks alerjisi! Lateks içermeyen eldiven ve malzeme kullanın.');

  // Bulaşıcı hastalıklar
  const kanYoluyla = [
    [RE_HEP_B, 'Hepatit B'],
    [RE_HEP_C, 'Hepatit C'],
    [RE_HIV, 'HIV / AIDS'],
    [RE_SIFILIZ, 'Sifiliz'],
  ]
    .filter(([re]) => hasKw(etiketler, re))
    .map(([, ad]) => ad);
  if (kanYoluyla.length) {
    add(
      'tehlike',
      `BULAŞICI HASTALIK (${kanYoluyla.join(', ')}): Kan / tükürük yoluyla bulaşır. Kesici-delici alet yaralanmasına dikkat edin, çift eldiven kullanın, çapraz enfeksiyon kontrolü ve ek sterilizasyon önlemlerini uygulayın.`
    );
  }
  if (hasKw(etiketler, RE_HEP_A)) {
    add(
      'tehlike',
      'BULAŞICI HASTALIK (Hepatit A): Hijyen ve temas önlemlerini uygulayın; karaciğer fonksiyonu nedeniyle ilaç dozlarına dikkat edin.'
    );
  }
  const aerosol = [
    [RE_TBC, 'Tüberküloz'],
    [RE_COVID, 'COVID-19 / aktif solunum yolu enfeksiyonu'],
  ]
    .filter(([re]) => hasKw(etiketler, re))
    .map(([, ad]) => ad);
  if (aerosol.length) {
    add(
      'tehlike',
      `BULAŞICI HASTALIK (${aerosol.join(', ')}): Aerosol üreten işlemlerde (aeratör, kavitron vb.) bulaş riski yüksektir. N95/FFP2 maske ve izolasyon önlemlerini uygulayın; mümkünse elektif işlemi erteleyin.`
    );
  }
  if (hasKw(etiketler, RE_HERPES)) {
    add(
      'tehlike',
      'BULAŞICI HASTALIK (Herpes / aktif HSV): Aktif lezyon varsa elektif dental işlemleri erteleyin; eldiven ve maske kullanın.'
    );
  }

  if (hasNonSelBeta) {
    add('dikkat', 'Non-selektif beta bloker (propranolol): Adrenalinli lokal anestezikte hipertansif kriz riski.');
  }
  if (cerrahi) {
    if (hasAntikoagulan) add('tehlike', 'Kan sulandırıcı: İşlem öncesi konsültasyon / INR kontrolü, lokal hemostaz hazırlığı.');
    if (has(T.mi) || has(T.ritim)) {
      add('tehlike', 'M.I. / Stent / Ritim bozukluğu öyküsü: Kardiyoloji konsültasyonu ve adrenalinli anestezi değerlendirmesi önerilir.');
    }
    if (has(T.kanama)) add('tehlike', 'Kanama bozukluğu: Cerrahi öncesi hematoloji görüşü alın.');
    if (has(T.diyabet)) add('dikkat', 'Diyabet: Kan şekeri kontrolü; yara iyileşmesi gecikebilir.');
    if (has(T.hipertansiyon)) add('dikkat', 'Hipertansiyon: İşlem öncesi tansiyon ölçün; adrenalinli anestezikte dikkat.');
    if (has(T.immun)) add('dikkat', 'Bağışıklık baskılanması: Enfeksiyon riski; kan değerlerini kontrol edin.');
  }
  if (kemik) {
    if (hasBifosfonat) add('tehlike', 'Bifosfonat / Denosumab: Çene kemiği osteonekrozu (MRONJ) riski; konsültasyon önerilir.');
    if (has(T.radyoterapi)) add('tehlike', 'Baş-boyun radyoterapisi: Osteoradyonekroz riski.');
  }
  if ((cerrahi || /detpol|küretaj/.test(proc)) && has(T.kapak)) {
    add('tehlike', 'Kalp kapak protezi / endokardit öyküsü: Endokardit profilaksisi gerekebilir (işlemden 30-60 dk önce 2 g amoksisilin).');
  }
  if (has(T.gebelik)) add('dikkat', 'Gebelik: Röntgen çekimi ve ilaç seçiminde dikkat (2. trimester en güvenli dönem).');
  return out;
}
