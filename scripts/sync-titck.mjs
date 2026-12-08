import fs from 'node:fs/promises';
import path from 'node:path';
import * as XLSX from 'xlsx';

const TITCK_MODULE_URL = 'https://www.titck.gov.tr/dinamikmodul/43';
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) KlinikTakip/1.0',
};

function cleanCell(v) {
  return String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

function findHeaderRow(rows) {
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const joined = (rows[i] || []).map((c) => cleanCell(c).toLocaleLowerCase('tr-TR')).join('|');
    if (joined.includes('ilaç adı') && joined.includes('barkod')) {
      return i;
    }
  }
  return -1;
}

function findColIndex(headerRow, patterns) {
  for (let i = 0; i < headerRow.length; i++) {
    const h = cleanCell(headerRow[i]).toLocaleLowerCase('tr-TR');
    if (patterns.some((p) => h.includes(p))) return i;
  }
  return -1;
}

function parseSheet(ws, defaultActive) {
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  const headerIdx = findHeaderRow(rows);
  if (headerIdx === -1) return [];

  const header = rows[headerIdx];
  const idxAd = findColIndex(header, ['ilaç adı', 'ilac adi', 'ürün adı']);
  const idxBarkod = findColIndex(header, ['barkod']);
  const idxAtc = findColIndex(header, ['atc kodu']);
  const idxAtcAd = findColIndex(header, ['atc adı', 'atc adi', 'etkin madde', 'etken madde']);
  const idxFirma = findColIndex(header, ['firma']);
  const idxRecete = findColIndex(header, ['reçete', 'recete']);
  const idxDurum = findColIndex(header, ['durum']);

  if (idxAd === -1 || idxBarkod === -1) return [];

  const items = [];
  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row) continue;
    const ad = cleanCell(row[idxAd]);
    const barkod = cleanCell(row[idxBarkod]);
    if (!ad || !barkod) continue;

    const atc = idxAtc !== -1 ? cleanCell(row[idxAtc]).toUpperCase() : '';
    const etken = idxAtcAd !== -1 ? cleanCell(row[idxAtcAd]) : '';
    const firma = idxFirma !== -1 ? cleanCell(row[idxFirma]) : '';
    const recete = idxRecete !== -1 ? cleanCell(row[idxRecete]) : 'Normal';
    const durumRaw = idxDurum !== -1 ? cleanCell(row[idxDurum]).toLocaleLowerCase('tr-TR') : '';
    const aktif = durumRaw ? durumRaw.includes('aktif') : defaultActive;

    items.push({
      b: barkod,
      a: ad,
      e: etken,
      c: atc,
      f: firma,
      r: recete === 'Normal' ? '' : recete,
      act: aktif ? 1 : 0,
    });
  }
  return items;
}

async function fetchLatestTitckBuffer() {
  console.log(`TİTCK SKRS sayfası taranıyor: ${TITCK_MODULE_URL}`);
  const htmlRes = await fetch(TITCK_MODULE_URL, { headers: HEADERS });
  if (!htmlRes.ok) throw new Error(`TİTCK sayfası alınamadı (HTTP ${htmlRes.status})`);
  const html = await htmlRes.text();

  const match = html.match(/https?:\/\/[^"'\s]+\.xlsx/i);
  if (!match) throw new Error('TİTCK sayfasında güncel .xlsx bağlantısı bulunamadı.');

  const url = match[0].replace('://titck.gov.tr/', '://www.titck.gov.tr/');
  console.log(`Güncel SKRS Excel indiriliyor: ${url}`);
  const fileRes = await fetch(url, { headers: HEADERS });
  if (!fileRes.ok) throw new Error(`Excel indirilemedi (HTTP ${fileRes.status})`);
  const arr = await fileRes.arrayBuffer();
  return { buffer: Buffer.from(arr), sourceUrl: url };
}

async function run() {
  const args = process.argv.slice(2);
  const includePassive = args.includes('--include-passive');
  const fileArgIdx = args.indexOf('--file');
  const localFile = fileArgIdx !== -1 ? args[fileArgIdx + 1] : '';

  let buffer;
  let sourceLabel;

  if (localFile) {
    const abs = path.resolve(process.cwd(), localFile);
    buffer = await fs.readFile(abs);
    sourceLabel = path.basename(abs);
    console.log(`Yerel Excel okunuyor: ${abs}`);
  } else {
    const res = await fetchLatestTitckBuffer();
    buffer = res.buffer;
    sourceLabel = res.sourceUrl;
  }

  const wb = XLSX.read(buffer, { type: 'buffer' });
  const activeSheetName = wb.SheetNames.find((n) => n.toLocaleLowerCase('tr-TR').includes('aktif'));
  const passiveSheetName = wb.SheetNames.find((n) => n.toLocaleLowerCase('tr-TR').includes('pasif ürünler'));

  if (!activeSheetName) {
    throw new Error(`Aktif ürünler sekmesi bulunamadı. Mevcut sekmeler: ${wb.SheetNames.join(', ')}`);
  }

  const activeItems = parseSheet(wb.Sheets[activeSheetName], true);
  let allItems = activeItems;

  if (includePassive && passiveSheetName) {
    const passiveItems = parseSheet(wb.Sheets[passiveSheetName], false);
    const seen = new Set(activeItems.map((i) => i.b));
    allItems = [...activeItems, ...passiveItems.filter((i) => !seen.has(i.b))];
  }

  // Barkod tekrarı varsa ilkini tut, ada göre Türkçe sırala
  const dedup = new Map();
  for (const item of allItems) {
    if (!dedup.has(item.b)) dedup.set(item.b, item);
  }
  const sorted = Array.from(dedup.values()).sort((x, y) => x.a.localeCompare(y.a, 'tr-TR'));

  // Liste tarihini sekme 2. satırından yakala
  const activeRows = XLSX.utils.sheet_to_json(wb.Sheets[activeSheetName], { header: 1 });
  const subtitle = cleanCell(activeRows?.[1]?.[0] || '');

  // Kompakt JSON formatı: [barkod, ad, etkenMadde/ATCAdi, atcKodu, firma, receteTuru]
  const compactItems = sorted.map((it) => [it.b, it.a, it.e, it.c, it.f, it.r]);

  const output = {
    source: 'T.C. Sağlık Bakanlığı TİTCK - SKRS E-Reçete İlaç Listesi',
    sourceRef: sourceLabel,
    period: subtitle,
    updatedAt: new Date().toISOString().slice(0, 10),
    count: compactItems.length,
    fields: ['barkod', 'ad', 'etkenMadde', 'atcKodu', 'firma', 'receteTuru'],
    items: compactItems,
  };

  const outPath = path.resolve(process.cwd(), 'public', 'data', 'titck-ilaclar.json');
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.writeFile(outPath, JSON.stringify(output), 'utf8');

  const stat = await fs.stat(outPath);
  console.log(`✓ ${compactItems.length} ilaç yazıldı -> ${outPath} (${Math.round(stat.size / 1024)} KB)`);
  if (subtitle) console.log(`✓ Dönem: ${subtitle}`);
}

run().catch((err) => {
  console.error('TİTCK senkronizasyon hatası:', err?.message || err);
  process.exit(1);
});
