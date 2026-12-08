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
  naproksen: ['naproxen', 'apranax', 'aprol'],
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
