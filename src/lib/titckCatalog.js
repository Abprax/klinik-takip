import * as XLSX from 'xlsx';

const CUSTOM_STORAGE_KEY = 'klinik_takip_titck_custom_v1';

let catalogPromise = null;
let catalogCache = null;

// Türkçe yazım -> WHO İngilizce INN / ticari karşılık arama yardımcıları
const TR_SEARCH_ALIASES = {
  coumadin: ['warfarin', 'warfmadin', 'plasorin', 'warsu', 'b01aa03'],
  varfarin: ['warfarin', 'warfmadin', 'plasorin', 'warsu'],
  aspirin: ['acetylsalicylic', 'coraspin', 'ecoprin', 'asas'],
  asetilsalisilik: ['acetylsalicylic'],
  klopidogrel: ['clopidogrel', 'plavix', 'pingel', 'karum'],
  tikagrelor: ['ticagrelor', 'brilinta'],
  prasugrel: ['prasugrel', 'effient'],
  rivaroksaban: ['rivaroxaban', 'xarelto'],
  apiksaban: ['apixaban', 'eliquis'],
  dabigatran: ['dabigatran', 'pradaxa'],
  edoksaban: ['edoxaban', 'lixiana'],
  enoksaparin: ['enoxaparin', 'clexane', 'oksapar'],
  amoksisilin: ['amoxicillin', 'augmentin', 'amoklavin', 'largopen', 'klamoks', 'croxilex'],
  klavulanik: ['enzyme inhibitor', 'beta-lactamase', 'augmentin', 'amoklavin'],
  klindamisin: ['clindamycin', 'klindan'],
  metronidazol: ['metronidazole', 'flagyl', 'nidazol'],
  ornidazol: ['ornidazole', 'biteral'],
  azitromisin: ['azithromycin', 'zitromax', 'azitro'],
  klaritromisin: ['clarithromycin', 'macrol', 'klacid'],
  sefuroksim: ['cefuroxime', 'zinnat', 'aksef'],
  siprofloksasin: ['ciprofloxacin', 'cipro'],
  deksketoprofen: ['dexketoprofen', 'arveles', 'dexofen', 'dexday', 'dex-forte'],
  diklofenak: ['diclofenac', 'cataflam', 'voltaren', 'dikloron', 'dolorex'],
  naproksen: ['naproxen', 'apranax', 'aprol', 'aleve', 'apraljin'],
  favipiravir: ['favipiravir', 'favicovir', 'favimol'],
  metamizol: ['metamizole', 'novalgin', 'andolor'],
  dipiron: ['metamizole', 'novalgin', 'andolor'],
  artikain: ['articaine', 'ultracain', 'maxicaine'],
  lidokain: ['lidocaine', 'jetokain', 'aritmal'],
  prilokain: ['prilocaine', 'citanest'],
  mepivakain: ['mepivacaine', 'citocartin'],
  sultamisilin: ['sultamicillin', 'alfasid'],
  penisilin: ['penicillin', 'pen-os', 'deposilin'],
  flurbiprofen: ['flurbiprofen', 'majezik', 'maximus'],
  etodolak: ['etodolac', 'etol'],
  tenoksikam: ['tenoxicam', 'tilcotil', 'oksamen'],
  meloksikam: ['meloxicam', 'melox'],
  ibuprofen: ['ibuprofen', 'brufen', 'nurofen', 'dolven', 'pedifen'],
  parasetamol: ['paracetamol', 'parol', 'calpol', 'minofen'],
  klorheksidin: ['chlorhexidine', 'kloroben', 'andorex', 'klorhex'],
  benzidamin: ['benzydamine', 'tantum'],
  deksametazon: ['dexamethasone', 'dekort'],
  metilprednizolon: ['methylprednisolone', 'prednol'],
  prednizolon: ['prednisolone', 'deltacortril'],
  betametazon: ['betamethasone', 'diprospan'],
  lansoprazol: ['lansoprazole', 'lansor'],
  pantoprazol: ['pantoprazole', 'panto', 'pantpas', 'pulcet'],
  esomeprazol: ['esomeprazole', 'nexium'],
  omeprazol: ['omeprazole', 'omeprol'],
  rabeprazol: ['rabeprazole', 'pariet'],
  amiodaron: ['amiodarone', 'cordarone'],
  propafenon: ['propafenone', 'rytmonorm'],
  digoksin: ['digoxin'],
  metoprolol: ['metoprolol', 'beloc', 'saneloc'],
  bisoprolol: ['bisoprolol', 'concor'],
  karvedilol: ['carvedilol', 'dilatrend', 'calbicor'],
  nebivolol: ['nebivolol', 'vasoxen'],
  propranolol: ['propranolol', 'dideral'],
  ramipril: ['ramipril', 'delix'],
  perindopril: ['perindopril', 'coversyl'],
  kandesartan: ['candesartan', 'atacand'],
  valsartan: ['valsartan', 'diovan'],
  losartan: ['losartan', 'cozaar'],
  amlodipin: ['amlodipine', 'norvasc', 'amlodis'],
  atorvastatin: ['atorvastatin', 'ator', 'lipitor'],
  rosuvastatin: ['rosuvastatin', 'crestor'],
  fenofibrat: ['fenofibrate', 'lipanthyl', 'lipofen'],
  metformin: ['metformin', 'glucophage', 'matofin', 'glifor'],
  empagliflozin: ['empagliflozin', 'jardiance'],
  dapagliflozin: ['dapagliflozin', 'forziga'],
  insülin: ['insulin', 'lantus', 'novorapid', 'humalog', 'toujeo'],
  insulin: ['insulin', 'lantus', 'novorapid', 'humalog', 'toujeo'],
  bifosfonat: ['alendronic', 'ibandronic', 'zoledronic', 'risedronic', 'denosumab', 'm05ba', 'm05bx04'],
  alendronat: ['alendronic', 'fosamax'],
  zoledronik: ['zoledronic', 'zometa', 'aclasta'],
  denosumab: ['denosumab', 'prolia', 'xgeva'],
  asiklovir: ['acyclovir', 'aciclovir', 'zovirax'],
  nistatin: ['nystatin', 'mikostatin'],
};

export function foldTr(str) {
  return String(str || '')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .toLowerCase()
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .trim();
}

// ───────────────────────── Etken madde (INN) normalizasyonu ─────────────────────────
// INN: [Türkçe başlık, ek Türkçe/İngilizce yazımlar, markalar]
const SUBSTANCE_TABLE = {
  naproxen: ['Naproksen', [], ['apranax', 'aprol', 'aleve', 'apraljin', 'naprosyn']],
  amoxicillin: ['Amoksisilin', [], ['augmentin', 'amoklavin', 'klamoks', 'croxilex', 'largopen', 'amoxil']],
  clavulanic: ['Klavulanik Asit', ['klavulanik', 'klavulanat', 'clavulanate'], []],
  diclofenac: ['Diklofenak', [], ['voltaren', 'cataflam', 'dikloron', 'dolorex']],
  dexketoprofen: ['Deksketoprofen', [], ['arveles', 'dexofen', 'dexday', 'dex-forte']],
  flurbiprofen: ['Flurbiprofen', [], ['majezik', 'maximus']],
  ibuprofen: ['İbuprofen', [], ['brufen', 'nurofen', 'dolven', 'pedifen']],
  ketoprofen: ['Ketoprofen', [], []],
  etodolac: ['Etodolak', [], ['etol']],
  tenoxicam: ['Tenoksikam', [], ['tilcotil', 'oksamen']],
  meloxicam: ['Meloksikam', [], ['melox']],
  nimesulide: ['Nimesulid', [], []],
  lornoxicam: ['Lornoksikam', [], []],
  ketorolac: ['Ketorolak', [], []],
  paracetamol: ['Parasetamol', [], ['parol', 'calpol', 'minofen', 'tylol']],
  acetylsalicylic: ['Asetilsalisilik Asit', ['aspirin'], ['coraspin', 'ecoprin']],
  metamizole: ['Metamizol', ['dipiron', 'dipyrone'], ['novalgin', 'andolor']],
  codeine: ['Kodein', [], []],
  clindamycin: ['Klindamisin', [], ['klindan', 'dalacin']],
  metronidazole: ['Metronidazol', [], ['flagyl', 'nidazol']],
  ornidazole: ['Ornidazol', [], ['biteral']],
  azithromycin: ['Azitromisin', [], ['zitromax', 'azitro']],
  clarithromycin: ['Klaritromisin', [], ['klacid', 'macrol']],
  erythromycin: ['Eritromisin', [], []],
  cefuroxime: ['Sefuroksim', [], ['zinnat', 'aksef']],
  cefazolin: ['Sefazolin', [], []],
  cefalexin: ['Sefaleksin', ['cephalexin'], []],
  ceftriaxone: ['Seftriakson', [], []],
  cefixime: ['Sefiksim', [], []],
  ciprofloxacin: ['Siprofloksasin', [], ['cipro']],
  levofloxacin: ['Levofloksasin', [], []],
  moxifloxacin: ['Moksifloksasin', [], []],
  ofloxacin: ['Ofloksasin', [], []],
  sultamicillin: ['Sultamisilin', [], ['alfasid']],
  ampicillin: ['Ampisilin', [], []],
  penicillin: ['Penisilin', [], ['pen-os', 'deposilin']],
  doxycycline: ['Doksisiklin', [], []],
  tetracycline: ['Tetrasiklin', [], []],
  chlorhexidine: ['Klorheksidin', [], ['kloroben', 'klorhex']],
  benzydamine: ['Benzidamin', ['benzidamin'], ['tantum']],
  dexamethasone: ['Deksametazon', [], ['dekort']],
  methylprednisolone: ['Metilprednizolon', [], ['prednol']],
  prednisolone: ['Prednizolon', [], ['deltacortril']],
  betamethasone: ['Betametazon', [], ['diprospan']],
  acyclovir: ['Asiklovir', ['aciclovir'], ['zovirax']],
  valacyclovir: ['Valasiklovir', [], []],
  nystatin: ['Nistatin', [], ['mikostatin']],
  fluconazole: ['Flukonazol', [], []],
  favipiravir: ['Favipiravir', [], ['favicovir', 'favimol']],
  articaine: ['Artikain', [], ['ultracain', 'maxicaine']],
  lidocaine: ['Lidokain', ['lignokain'], ['jetokain', 'aritmal']],
  prilocaine: ['Prilokain', [], ['citanest']],
  mepivacaine: ['Mepivakain', [], ['citocartin']],
  warfarin: ['Varfarin', ['varfarin'], ['coumadin', 'warfmadin', 'plasorin', 'warsu']],
  clopidogrel: ['Klopidogrel', [], ['plavix', 'pingel']],
  ticagrelor: ['Tikagrelor', [], ['brilinta']],
  rivaroxaban: ['Rivaroksaban', [], ['xarelto']],
  apixaban: ['Apiksaban', [], ['eliquis']],
  enoxaparin: ['Enoksaparin', [], ['clexane']],
  lansoprazole: ['Lansoprazol', [], []],
  pantoprazole: ['Pantoprazol', [], []],
  esomeprazole: ['Esomeprazol', [], []],
  omeprazole: ['Omeprazol', [], []],
  rabeprazole: ['Rabeprazol', [], []],
  amiodarone: ['Amiodaron', [], ['cordarone']],
  carvedilol: ['Karvedilol', [], []],
  candesartan: ['Kandesartan', [], []],
  amlodipine: ['Amlodipin', [], []],
  alendronic: ['Alendronik Asit', ['alendronat'], ['fosamax']],
  zoledronic: ['Zoledronik Asit', ['zoledronik'], ['zometa', 'aclasta']],
  sulfamethoxazole: ['Sülfametoksazol', ['sulfametoksazol'], []],
  trimethoprim: ['Trimetoprim', [], []],
  insulin: ['İnsülin', [], []],
};

const INN_ALIASES = new Map(); // katlanmış Türkçe/İngilizce yazım -> INN
const BRAND_TO_INN = new Map(); // katlanmış marka -> INN
const TR_LABELS = {}; // INN -> Türkçe başlık
for (const [inn, [label, aliases, brands]] of Object.entries(SUBSTANCE_TABLE)) {
  TR_LABELS[inn] = label;
  INN_ALIASES.set(foldTr(inn), inn);
  INN_ALIASES.set(foldTr(label), inn);
  aliases.forEach((a) => INN_ALIASES.set(foldTr(a), inn));
  brands.forEach((b) => BRAND_TO_INN.set(foldTr(b), inn));
}

// Farmasötik tuz / form / jenerik kelimeleri (etken madde bileşeni sayılmaz)
const SUBSTANCE_STOP = new Set(
  (
    'hcl hidroklorur hidroklorür hydrochloride trometamol tromethamine aksetil axetil bisulfat bisulfate fumarat fumarate ' +
    'suksinat succinate fosfat phosphate glukonat gluconate asit acid tablet tablets fort forte plus film kapli kapsul capsule capsules ' +
    'surup syrup ampul gargara jel krem cream combinations combination excl psycholeptics other non opioid analgesics analgesic ' +
    'with mesilat mesylate maleat maleate tartarat tartrate sitrat citrate bromur bromide sulfat sulfate monohidrat monohydrate ' +
    'anhidr anhydrous dihidrat dihydrate draje suspansiyon solusyon solution enjeksiyon injection flakon damla drops sprey spray ' +
    'merhem ointment pomad efervesan granul sase oral losyon setli cozelti toz infuzyon dilalti cigneme enterik retard depot mups ' +
    'ilac etken madde products product agents agent'
  ).split(' ')
);
// Sadece eşleştirmede atılan katyonlar (gruplamada korunur: "sodium chloride" ≠ "potassium chloride")
const SUBSTANCE_CATION = new Set(['sodyum', 'sodium', 'potasyum', 'potassium']);

const FOLD_WORD_CLEAN = /^[^a-z0-9]+|[^a-z0-9]+$/g;

export function canonicalizeSubstanceToken(token) {
  const f = foldTr(token).replace(FOLD_WORD_CLEAN, '');
  return INN_ALIASES.get(f) || BRAND_TO_INN.get(f) || f;
}

function isKnownSubstanceWord(f) {
  return INN_ALIASES.has(f) || BRAND_TO_INN.has(f);
}

// Kelimelere böler; tireli kelimeler sözlükte (dex-forte, pen-os) yoksa parçalanır (non-opioid -> non, opioid)
function splitSubstanceWords(folded) {
  const out = [];
  for (const w0 of folded.split(/[^a-z0-9-]+/)) {
    const w = w0.replace(/^-+|-+$/g, '');
    if (!w) continue;
    if (w.includes('-') && !isKnownSubstanceWord(w)) out.push(...w.split('-').filter(Boolean));
    else out.push(w);
  }
  return out;
}

const tokenCache = new Map();

// Serbest metinden (INN / Türkçe etken / marka karışık) anlamlı etken madde token'larını çıkarır.
function substanceTokens(raw, { group = false } = {}) {
  const cacheKey = `${group ? 'g' : 'm'}|${raw}`;
  const cached = tokenCache.get(cacheKey);
  if (cached) return cached;
  let s = foldTr(raw);
  s = s.replace(
    /enzyme inhibitors?|beta[\s-]*lactamase inhibitors?|enzim inhibitor\w*|beta[\s-]*laktamaz inhibitor\w*/g,
    ' clavulanic '
  );
  s = s.replace(/\d+(?:[.,]\d+)?\s*(?:mg|mcg|ug|gr|g|ml|iu|%)?/g, ' ');
  const out = new Set();
  for (const w of splitSubstanceWords(s)) {
    if (w.length < 4 || /^\d+$/.test(w)) continue;
    if (SUBSTANCE_STOP.has(w)) continue;
    if (SUBSTANCE_CATION.has(w)) {
      if (!group) continue;
      out.add(w === 'sodyum' ? 'sodium' : w === 'potasyum' ? 'potassium' : w);
      continue;
    }
    out.add(INN_ALIASES.get(w) || BRAND_TO_INN.get(w) || w);
  }
  const arr = [...out];
  if (tokenCache.size > 6000) tokenCache.clear();
  tokenCache.set(cacheKey, arr);
  return arr;
}

// Marka adındaki bilinen (sözlükte olan) kelimeleri INN'e çevirir; bilinmeyen kelimeler yok sayılır.
function knownAdTokens(ad) {
  const out = new Set();
  for (const w of splitSubstanceWords(foldTr(ad))) {
    if (w.length < 4 || SUBSTANCE_STOP.has(w)) continue;
    if (isKnownSubstanceWord(w)) out.add(INN_ALIASES.get(w) || BRAND_TO_INN.get(w));
  }
  return [...out];
}

/** Bir ilaç / alerji kaydındaki ({ ad, etkenMadde }) kanonik etken madde bileşenleri. */
export function extractSubstanceComponents(rec) {
  if (!rec) return [];
  const set = new Set(substanceTokens(rec.etkenMadde || ''));
  knownAdTokens(rec.ad || '').forEach((t) => set.add(t));
  return [...set];
}

/** İki kayıt aynı etken madde kombinasyonunu mu temsil ediyor? */
export function isSameSubstance(a, b) {
  const atcA = String(a?.atcKodu || '').trim().toUpperCase();
  const atcB = String(b?.atcKodu || '').trim().toUpperCase();
  if (atcA.length >= 7 && atcA === atcB) return true;
  const ta = extractSubstanceComponents(a);
  const tb = extractSubstanceComponents(b);
  if (ta.length > 0 && ta.length === tb.length && ta.every((t) => tb.includes(t))) return true;
  const adA = foldTr(a?.ad);
  return Boolean(adA) && adA === foldTr(b?.ad);
}

const capFirst = (s) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
};

export function getTurkishSubstanceLabel(etkenMadde) {
  const raw = String(etkenMadde || '').trim();
  if (!raw) return '';
  const tokens = substanceTokens(raw);
  if (tokens.length > 0 && tokens.every((t) => TR_LABELS[t])) {
    return tokens.map((t) => TR_LABELS[t]).join(' + ');
  }
  return capFirst(raw);
}

// TİTCK aktif kataloğunda bulunmayabilen ama kliniğe hastaların bildirdiği etken maddeler
export const EXTRA_SUBSTANCES = [
  { etkenMadde: 'favipiravir', atcKodu: 'J05AX27', markalar: ['Favicovir', 'Favimol'] },
  { etkenMadde: 'metamizole sodium', atcKodu: 'N02BB02', markalar: ['Novalgin', 'Andolor'] },
  { etkenMadde: 'articaine', atcKodu: 'N01BB08', markalar: ['Ultracain', 'Maxicaine'] },
  { etkenMadde: 'lidocaine', atcKodu: 'N01BB02', markalar: ['Jetokain', 'Aritmal'] },
  { etkenMadde: 'prilocaine', atcKodu: 'N01BB04', markalar: ['Citanest'] },
  { etkenMadde: 'mepivacaine', atcKodu: 'N01BB03', markalar: ['Citocartin'] },
  { etkenMadde: 'penicillin', atcKodu: 'J01CE', markalar: ['Pen-Os', 'Deposilin'] },
];

const BRAND_CUT = new Set(
  (
    'mg mcg ug g gr ml iu tablet tb tab film kapli kapsul kap draje surup suspansiyon solusyon ampul amp flakon ' +
    'enjeksiyon enjektor damla sprey jel krem merhem pomad gargara granul sase efervesan oral losyon sampuan setli ' +
    'cozelti toz infuzyon supozituvar ovul sup'
  ).split(' ')
);
const BRAND_TRIM = new Set(['forte', 'fort', 'bid']);

function titleCaseBrand(words) {
  return words
    .map((w) => {
      const l = w.replace(/İ/g, 'i').toLowerCase();
      return l.charAt(0).toUpperCase() + l.slice(1);
    })
    .join(' ');
}

// "APRANAX FORTE 550 MG 20 FILM KAPLI TABLET" -> "Apranax"
function extractBrand(ad) {
  const words = [];
  for (const w of String(ad || '').trim().split(/\s+/)) {
    if (!w) continue;
    if (/\d|^[%(/]/.test(w) || BRAND_CUT.has(foldTr(w))) break;
    words.push(w);
    if (words.length >= 3) break;
  }
  while (words.length > 0 && BRAND_TRIM.has(foldTr(words[words.length - 1]))) words.pop();
  const brand = titleCaseBrand(words);
  return brand.length >= 3 ? brand : '';
}

const groupKeyOf = (raw) => {
  const t = substanceTokens(raw, { group: true });
  return t.length ? [...t].sort().join('|') : foldTr(raw);
};

function buildSubstances(items) {
  const groups = new Map();
  const bump = (m, k, n = 1) => m.set(k, (m.get(k) || 0) + n);
  const ensure = (key) => {
    let g = groups.get(key);
    if (!g) {
      g = { raws: new Map(), atcs: new Map(), brands: new Map(), count: 0, isExtra: false };
      groups.set(key, g);
    }
    return g;
  };

  for (const it of items) {
    const raw = it.etkenMadde.trim();
    if (!raw) continue;
    const g = ensure(groupKeyOf(raw));
    g.count += 1;
    bump(g.raws, raw);
    if (it.atcKodu) bump(g.atcs, it.atcKodu);
    const brand = extractBrand(it.ad);
    if (brand) {
      const bf = foldTr(brand);
      const cur = g.brands.get(bf);
      if (cur) cur.count += 1;
      else g.brands.set(bf, { label: brand, count: 1 });
    }
  }

  for (const ex of EXTRA_SUBSTANCES) {
    const key = groupKeyOf(ex.etkenMadde);
    const existed = groups.has(key);
    const g = ensure(key);
    if (!existed) g.isExtra = true;
    if (!g.raws.size) g.raws.set(ex.etkenMadde, 0);
    if (ex.atcKodu && !g.atcs.has(ex.atcKodu)) g.atcs.set(ex.atcKodu, 0);
    for (const m of ex.markalar) {
      const bf = foldTr(m);
      if (!g.brands.has(bf)) g.brands.set(bf, { label: m, count: 0 });
    }
  }

  const byCount = (a, b) => b[1] - a[1];
  const out = [];
  for (const [key, g] of groups) {
    const etkenMadde = [...g.raws.entries()].sort((a, b) => byCount(a, b) || a[0].length - b[0].length)[0][0];
    const atcKodlari = [...g.atcs.entries()].sort(byCount).map(([k]) => k);
    const brandList = [...g.brands.values()].sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label, 'tr-TR')
    );
    const trAd = getTurkishSubstanceLabel(etkenMadde);
    const atcKodu = atcKodlari[0] || '';
    out.push({
      etkenMadde,
      trAd,
      atcKodu,
      atcKodlari,
      markalar: brandList.map((b) => b.label),
      ilacSayisi: g.count,
      isExtra: g.isExtra,
      _key: substanceTokens(etkenMadde).slice().sort().join('|') || key,
      _nComp: Math.max(1, key.split('|').filter((t) => t !== 'sodium' && t !== 'potassium').length),
      _search: foldTr(`${etkenMadde} ${trAd} ${atcKodlari.join(' ')}`),
      _etkenFold: foldTr(etkenMadde),
      _trFold: foldTr(trAd),
      _atcFolds: atcKodlari.map((a) => foldTr(a)),
      _brandFolds: brandList.map((b) => foldTr(b.label)),
      _brandCounts: brandList.map((b) => b.count),
    });
  }
  out.sort((a, b) => a.trAd.localeCompare(b.trAd, 'tr-TR'));
  return out;
}

export function inferFormFromDrugName(ad = '') {
  const u = foldTr(ad);
  if (/efervesan/.test(u)) return 'Efervesan tablet';
  if (/dilalti|sublingual/.test(u)) return 'Dilaltı tablet';
  if (/enterik/.test(u)) return 'Enterik tablet';
  if (/film\s*(kapli\s*)?tablet/.test(u)) return 'Film tablet';
  if (/cigneme/.test(u)) return 'Çiğneme tableti';
  if (/tablet/.test(u)) return 'Tablet';
  if (/kapsul/.test(u)) return 'Kapsül';
  if (/draje/.test(u)) return 'Draje';
  if (/gargara/.test(u)) return 'Gargara';
  if (/sprey/.test(u)) return 'Sprey';
  if (/suspansiyon/.test(u)) return 'Oral süspansiyon';
  if (/surup/.test(u)) return 'Şurup';
  if (/damla/.test(u)) return 'Damla';
  if (/ampul/.test(u)) return 'Ampul';
  if (/flakon|enjektor|enjeksiyon/.test(u)) return 'Enjeksiyon / Flakon';
  if (/jel/.test(u)) return 'Jel';
  if (/krem|merhem|pomad/.test(u)) return 'Krem';
  if (/sase|granul/.test(u)) return 'Saşe';
  return '';
}

export function classifyByAtc(atcKodu = '', etkenMadde = '', ad = '') {
  const atc = String(atcKodu || '').trim().toUpperCase();
  const txt = foldTr(`${ad} ${etkenMadde}`);

  // Sistemik / Kronik yüksek öncelikli sınıflar
  if (atc.startsWith('B01A') || /warfarin|varfarin|klopidogrel|clopidogrel|tikagrelor|ticagrelor|prasugrel|rivaroxaban|rivaroksaban|apixaban|apiksaban|dabigatran|edoxaban|enoxaparin|enoksaparin|heparin|coraspin|ecoprin|plavix|brilinta|xarelto|eliquis|pradaxa|coumadin|warfmadin/.test(txt)) {
    return {
      kategori: 'Kan Sulandırıcı & Antiagregan',
      grup: 'sistemik',
      etiketOnerisi: 'Kan sulandırıcı (Coumadin, Xarelto, Coraspin vb.)',
      bransOnerisi: atc.startsWith('B01AA') ? 'Kardiyoloji' : 'Kardiyoloji',
    };
  }
  if (atc.startsWith('M05BA') || atc.startsWith('M05BB') || atc === 'M05BX04' || /alendron|ibandron|zoledron|risedron|pamidron|denosumab|prolia|xgeva|zometa|aclasta|fosamax|bonviva/.test(txt)) {
    return {
      kategori: 'Kemik / Bifosfonat (MRONJ)',
      grup: 'sistemik',
      etiketOnerisi: 'Bifosfonat (osteoporoz / kanser tedavisi)',
      bransOnerisi: 'Fizik Tedavi / Endokrinoloji',
    };
  }
  if (atc.startsWith('C01') || atc.startsWith('C07') || /amiodaron|propafenon|digoxin|digoksin|metoprolol|bisoprolol|karvedilol|carvedilol|nebivolol|propranolol|isosorbid|izosorbid|ranolazin|trimetazidin|cordarone|rytmonorm|beloc|concor|dilatrend|monoket|isordil|vastarel/.test(txt)) {
    return {
      kategori: 'Kalp & Ritim Düzenleyici',
      grup: 'sistemik',
      etiketOnerisi: 'Kalp hastalığı / kalp yetmezliği',
      bransOnerisi: 'Kardiyoloji',
    };
  }
  if (atc.startsWith('C09') || atc.startsWith('C08') || atc.startsWith('C02') || atc.startsWith('C03') || /ramipril|perindopril|lizinopril|lisinopril|enalapril|kandesartan|candesartan|valsartan|losartan|olmesartan|telmisartan|amlodipin|nifedipin|furosemid|hidroklorotiyazid|spironolakton/.test(txt)) {
    return {
      kategori: 'Tansiyon (Antihipertansif)',
      grup: 'sistemik',
      etiketOnerisi: 'Hipertansiyon',
      bransOnerisi: 'Kardiyoloji',
    };
  }
  if (atc.startsWith('C10') || /atorvastatin|rosuvastatin|simvastatin|pravastatin|pitavastatin|fenofibrat|ezetimib/.test(txt)) {
    return {
      kategori: 'Kolesterol (Lipid Düşürücü)',
      grup: 'sistemik',
      etiketOnerisi: '',
      bransOnerisi: 'Kardiyoloji',
    };
  }
  if (atc.startsWith('A10') || /metformin|insulin|empagliflozin|dapagliflozin|sitagliptin|vildagliptin|gliklazid|glimepirid|pioglitazon|semaglutid|liraglutid/.test(txt)) {
    return {
      kategori: 'Diyabet (Antidiyabetik)',
      grup: 'sistemik',
      etiketOnerisi: 'Diyabet',
      bransOnerisi: 'Dahiliye / Endokrinoloji',
    };
  }
  if (atc.startsWith('N03')) {
    return {
      kategori: 'Diğer Sistemik',
      grup: 'sistemik',
      etiketOnerisi: 'Epilepsi',
      bransOnerisi: 'Nöroloji',
    };
  }
  if (atc.startsWith('L01') || atc.startsWith('L04')) {
    return {
      kategori: 'Diğer Sistemik',
      grup: 'sistemik',
      etiketOnerisi: 'Kemoterapi / bağışıklık baskılanması',
      bransOnerisi: 'Onkoloji / Hematoloji',
    };
  }
  if (atc.startsWith('R03')) {
    return {
      kategori: 'Diğer Sistemik',
      grup: 'sistemik',
      etiketOnerisi: 'Astım',
      bransOnerisi: 'Göğüs Hastalıkları',
    };
  }

  // Diş hekimliği / sık reçete edilen sınıflar
  if (atc.startsWith('J01') || atc.startsWith('P01AB') || /amoksisilin|amoxicillin|klindamisin|clindamycin|metronidazol|ornidazol|azitromisin|klaritromisin|sefuroksim|siprofloksasin|sultamisilin/.test(txt)) {
    return { kategori: 'Antibiyotik', grup: 'dis', etiketOnerisi: '', bransOnerisi: '' };
  }
  if (atc.startsWith('M01A') || atc.startsWith('N02B') || /deksketoprofen|dexketoprofen|ibuprofen|naproksen|naproxen|flurbiprofen|diklofenak|diclofenac|etodolak|tenoksikam|meloksikam|parasetamol|paracetamol/.test(txt)) {
    return { kategori: 'Ağrı Kesici / Antiinflamatuar', grup: 'dis', etiketOnerisi: '', bransOnerisi: '' };
  }
  if (atc.startsWith('A01A') || /gargara|klorheksidin|chlorhexidine|benzidamin|benzydamine|heksetidin/.test(txt)) {
    return { kategori: 'Gargara & Ağız Bakımı', grup: 'dis', etiketOnerisi: '', bransOnerisi: '' };
  }
  if (atc.startsWith('H02AB') || /prednizolon|prednisolone|metilprednizolon|deksametazon|dexamethasone|betametazon/.test(txt)) {
    return { kategori: 'Kortikosteroid', grup: 'dis', etiketOnerisi: '', bransOnerisi: '' };
  }
  if (atc.startsWith('A02BC') || /lansoprazol|pantoprazol|esomeprazol|omeprazol|rabeprazol/.test(txt)) {
    return { kategori: 'Mide Koruyucu (PPİ)', grup: 'dis', etiketOnerisi: '', bransOnerisi: '' };
  }
  if (atc.startsWith('J02') || atc.startsWith('J05') || atc.startsWith('D01') || atc.startsWith('D06BB') || atc.startsWith('A07AA02') || /nistatin|nystatin|flukonazol|asiklovir|acyclovir|aciclovir|valasiklovir/.test(txt)) {
    return { kategori: 'Antifungal & Antiviral', grup: 'dis', etiketOnerisi: '', bransOnerisi: '' };
  }
  if (atc.startsWith('D')) {
    return { kategori: 'Topikal & Destekleyici', grup: 'dis', etiketOnerisi: '', bransOnerisi: '' };
  }

  return { kategori: 'Diğer Sistemik', grup: 'sistemik', etiketOnerisi: '', bransOnerisi: '' };
}

function hydrateCatalog(raw) {
  const items = (raw?.items || []).map((row) => {
    const [barkod, ad, etkenMadde, atcKodu, firma, receteTuru] = row;
    const meta = classifyByAtc(atcKodu, etkenMadde, ad);
    const searchKey = foldTr(`${ad} ${etkenMadde} ${atcKodu} ${barkod}`);
    const adFold = foldTr(ad);
    return {
      barkod: String(barkod || ''),
      ad: String(ad || ''),
      etkenMadde: String(etkenMadde || ''),
      atcKodu: String(atcKodu || ''),
      firma: String(firma || ''),
      receteTuru: String(receteTuru || 'Normal') || 'Normal',
      form: inferFormFromDrugName(ad),
      kategori: meta.kategori,
      grup: meta.grup,
      etiketOnerisi: meta.etiketOnerisi,
      bransOnerisi: meta.bransOnerisi,
      _search: searchKey,
      _adFold: adFold,
    };
  });

  return {
    source: raw?.source || 'T.C. Sağlık Bakanlığı TİTCK',
    period: raw?.period || '',
    updatedAt: raw?.updatedAt || '',
    count: items.length,
    isCustom: Boolean(raw?.isCustom),
    items,
    substances: buildSubstances(items),
  };
}

function loadCustomOverride() {
  try {
    const rawStr = localStorage.getItem(CUSTOM_STORAGE_KEY);
    if (!rawStr) return null;
    const parsed = JSON.parse(rawStr);
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
    return { ...parsed, isCustom: true };
  } catch {
    return null;
  }
}

export async function loadTitckCatalog({ force = false } = {}) {
  if (catalogCache && !force) return catalogCache;
  if (catalogPromise && !force) return catalogPromise;

  catalogPromise = (async () => {
    const custom = loadCustomOverride();
    if (custom) {
      catalogCache = hydrateCatalog(custom);
      return catalogCache;
    }
    const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
    const res = await fetch(`${base}/data/titck-ilaclar.json`);
    if (!res.ok) throw new Error('TİTCK ilaç kataloğu yüklenemedi.');
    const json = await res.json();
    catalogCache = hydrateCatalog(json);
    return catalogCache;
  })();

  try {
    return await catalogPromise;
  } catch (err) {
    catalogPromise = null;
    throw err;
  }
}

export function expandQueryTokens(rawQuery) {
  const folded = foldTr(rawQuery);
  if (!folded) return [];
  const words = folded.split(/\s+/).filter(Boolean);
  return words.map((w) => {
    const variants = new Set([w]);
    for (const [trKey, aliasList] of Object.entries(TR_SEARCH_ALIASES)) {
      const kFold = foldTr(trKey);
      if (kFold === w || (w.length >= 4 && kFold.startsWith(w))) {
        aliasList.forEach((a) => variants.add(foldTr(a)));
      }
    }
    return [...variants];
  });
}

export function searchTitckCatalog(catalog, query, { limit = 40, grup = 'ALL', kategori = 'ALL' } = {}) {
  if (!catalog || !Array.isArray(catalog.items)) return [];
  const tokenGroups = expandQueryTokens(query);
  if (tokenGroups.length === 0 && grup === 'ALL' && kategori === 'ALL') {
    return catalog.items.slice(0, limit);
  }

  const foldedQuery = foldTr(query);
  const scored = [];

  for (let i = 0; i < catalog.items.length; i++) {
    const item = catalog.items[i];
    if (grup !== 'ALL' && item.grup !== grup) continue;
    if (kategori !== 'ALL' && item.kategori !== kategori) continue;

    if (tokenGroups.length > 0) {
      let allMatch = true;
      for (let g = 0; g < tokenGroups.length; g++) {
        const variants = tokenGroups[g];
        let matched = false;
        for (let v = 0; v < variants.length; v++) {
          if (item._search.includes(variants[v])) {
            matched = true;
            break;
          }
        }
        if (!matched) {
          allMatch = false;
          break;
        }
      }
      if (!allMatch) continue;
    }

    // Öncelik puanlama: adın başıyla eşleşenler en üste
    let score = 0;
    if (foldedQuery) {
      if (item._adFold.startsWith(foldedQuery)) score += 100;
      else if (item._adFold.includes(foldedQuery)) score += 60;
      else if (item.barkod === foldedQuery) score += 120;
      else score += 20;
    }
    if (item.receteTuru === 'Normal') score += 5;

    scored.push({ item, score });
  }

  scored.sort((a, b) => b.score - a.score || a.item.ad.localeCompare(b.item.ad, 'tr-TR'));
  return scored.slice(0, limit).map((s) => s.item);
}

/**
 * Etken madde bazlı arama (marka adı, Türkçe/İngilizce etken madde veya ATC kodu).
 * Marka üzerinden eşleşen sonuçlara `eslesenMarka` eklenir ve `markalar` listesinde başa alınır.
 */
export function searchTitckSubstances(catalog, query, { limit = 25 } = {}) {
  const subs = catalog?.substances;
  if (!Array.isArray(subs)) return [];
  const fq = foldTr(query).replace(/\s+/g, ' ');
  if (!fq) return [];
  const words = fq.split(' ');

  // Etken madde alanları için Türkçe yazım -> INN çeviri varyantları (marka -> INN çevirisi YAPILMAZ)
  const innVariants = (w) => {
    const set = new Set([w]);
    const exact = INN_ALIASES.get(w);
    if (exact) set.add(exact);
    if (w.length >= 4) {
      for (const [k, inn] of INN_ALIASES) if (k.startsWith(w)) set.add(inn);
    }
    return [...set];
  };
  const wordVars = words.map(innVariants);
  const fullVars = innVariants(fq);
  const looksAtc = /^[a-z]\d/.test(fq);

  const scored = [];
  for (const g of subs) {
    const subjHit = wordVars.every((vs) => vs.some((v) => g._search.includes(v)));
    if (subjHit) {
      const exact = fullVars.some((v) => g._etkenFold === v || g._trFold === v);
      const start = fullVars.some((v) => g._etkenFold.startsWith(v) || g._trFold.startsWith(v));
      const atcStart = looksAtc && g._atcFolds.some((a) => a.startsWith(fq));
      const base = exact ? 1100 : start ? 1000 : atcStart ? 900 : 500;
      scored.push({ g, score: base - (g._nComp - 1) * 5, marka: -1 });
      continue;
    }

    // Marka yoluyla eşleşme: her kelime ya etken madde alanında ya da aynı markada geçmeli
    let bestIdx = -1;
    let bestRank = 0;
    for (let i = 0; i < g._brandFolds.length; i++) {
      const b = g._brandFolds[i];
      if (!words.some((w) => b.includes(w))) continue;
      if (!words.every((w, wi) => b.includes(w) || wordVars[wi].some((v) => g._search.includes(v)))) continue;
      const rank = b === fq ? 800 : b.startsWith(fq) ? 700 : 450;
      if (rank > bestRank) {
        bestRank = rank;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) continue;
    const cnt = g._brandCounts[bestIdx];
    scored.push({ g, score: bestRank + Math.min(cnt, 40) - (g._nComp - 1) * 30, marka: bestIdx });
  }

  scored.sort(
    (a, b) => b.score - a.score || b.g.ilacSayisi - a.g.ilacSayisi || a.g.trAd.localeCompare(b.g.trAd, 'tr-TR')
  );

  return scored.slice(0, limit).map(({ g, marka }) => {
    if (marka < 0) return g;
    const label = g.markalar[marka];
    return { ...g, eslesenMarka: label, markalar: [label, ...g.markalar.filter((_, i) => i !== marka)] };
  });
}

// Kullanıcı arayüzünden TİTCK SKRS Excel (.xlsx) dosyası ile yerelde güncelleme
export async function importTitckExcelFile(file) {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const activeSheetName = wb.SheetNames.find((n) => n.toLocaleLowerCase('tr-TR').includes('aktif'));
  if (!activeSheetName) {
    throw new Error('Excel içinde "Aktif Ürünler Listesi" sekmesi bulunamadı.');
  }

  const cleanCell = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[activeSheetName], { header: 1, defval: '' });

  let headerIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const joined = (rows[i] || []).map((c) => cleanCell(c).toLocaleLowerCase('tr-TR')).join('|');
    if (joined.includes('ilaç adı') && joined.includes('barkod')) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx === -1) {
    throw new Error('Geçerli TİTCK SKRS başlık satırı (İlaç Adı / Barkod) bulunamadı.');
  }

  const header = rows[headerIdx];
  const findCol = (pats) =>
    header.findIndex((c) => {
      const h = cleanCell(c).toLocaleLowerCase('tr-TR');
      return pats.some((p) => h.includes(p));
    });

  const idxAd = findCol(['ilaç adı', 'ilac adi']);
  const idxBarkod = findCol(['barkod']);
  const idxAtc = findCol(['atc kodu']);
  const idxAtcAd = findCol(['atc adı', 'atc adi', 'etkin madde', 'etken madde']);
  const idxFirma = findCol(['firma']);
  const idxRecete = findCol(['reçete', 'recete']);

  const dedup = new Map();
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row) continue;
    const ad = cleanCell(row[idxAd]);
    const barkod = cleanCell(row[idxBarkod]);
    if (!ad || !barkod || dedup.has(barkod)) continue;
    const atc = idxAtc !== -1 ? cleanCell(row[idxAtc]).toUpperCase() : '';
    const etken = idxAtcAd !== -1 ? cleanCell(row[idxAtcAd]) : '';
    const firma = idxFirma !== -1 ? cleanCell(row[idxFirma]) : '';
    const rec = idxRecete !== -1 ? cleanCell(row[idxRecete]) : 'Normal';
    dedup.set(barkod, [barkod, ad, etken, atc, firma, rec === 'Normal' ? '' : rec]);
  }

  const items = Array.from(dedup.values()).sort((a, b) => a[1].localeCompare(b[1], 'tr-TR'));
  if (items.length === 0) throw new Error('Excel dosyasından okunabilir ilaç kaydı çıkmadı.');

  const payload = {
    source: 'TİTCK SKRS (Kullanıcı Excel İçe Aktarımı)',
    period: cleanCell(rows?.[1]?.[0] || file.name),
    updatedAt: new Date().toISOString().slice(0, 10),
    count: items.length,
    isCustom: true,
    items,
  };

  try {
    localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // localStorage kota dolarsa en azından mevcut oturumda bellekte tut
  }

  catalogCache = hydrateCatalog(payload);
  catalogPromise = Promise.resolve(catalogCache);
  return catalogCache;
}

export function resetCustomTitckCatalog() {
  try {
    localStorage.removeItem(CUSTOM_STORAGE_KEY);
  } catch {
    // ignore
  }
  catalogCache = null;
  catalogPromise = null;
}
