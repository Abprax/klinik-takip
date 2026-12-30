import {
  DOCTOR_COLORS,
  FDI_LOWER,
  FDI_PRIMARY_LOWER,
  FDI_PRIMARY_UPPER,
  FDI_UPPER,
  FULL_15MIN_SLOTS,
  SESSION_ONLY_STANDARD,
} from './constants';
import {
  CEKIM_ANTERIOR_TARIFF,
  DEFAULT_TARIFE,
  detectProcedureMeta,
  getProtezMaterialLegacyKey,
  getProtezStageSortOrder,
  isIyilesmeBasligi,
  isImplantSokumu,
  isKanalUstuDolguProcedure,
  isKronKopruSokumu,
  KANAL_DOLUMU_RT_ISLEM,
  LEGACY_TARIFF_REPLACEMENTS,
  RENAMED_PROCEDURE_ALIASES,
  resolveProtezMaterialName,
  RETREATMENT_TARIFF_ISLEM,
} from './procedureCatalog';

export { isKanalUstuDolguProcedure };

export function formatTL(num) {
  const n = Number(num);
  return `${(Number.isFinite(n) ? n : 0).toLocaleString('tr-TR', { maximumFractionDigits: 2 })} ₺`;
}

export function formatDateTR(isoStr, notText = '') {
  if (hasTarihBelirsizTag(notText)) return 'Tarih Belirsiz';
  if (!isoStr) return '';
  if (isoStr === 'Belirsiz' || isoStr === 'Tarih Belirsiz') return 'Tarih Belirsiz';
  if (isoStr.length < 10) return isoStr;
  const parts = isoStr.substring(0, 10).split('-');
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function formatDateTimeTR(isoStr, saatStr = '', notText = '') {
  const d = formatDateTR(isoStr, notText);
  if (!d || d === 'Tarih Belirsiz') return d;
  const clean = String(saatStr || '').trim();
  if (/^\d{2}:\d{2}/.test(clean)) return `${d} ${clean.slice(0, 5)}`;
  return d;
}

export function toTimeHHMM(d = new Date()) {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function toIsoDateLocal(d = new Date()) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// Geçmiş arşiv kaydı eşiği: önceki ay veya daha eski tarihler (tek yerde, kolay değiştirilsin diye)
export function isPreviousMonthOrEarlier(isoDate, refDate = new Date()) {
  const s = String(isoDate || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return s.slice(0, 7) < toIsoDateLocal(refDate).slice(0, 7);
}

export function parseIsoDateLocal(iso) {
  const p = String(iso || '').split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}

export function addDaysIso(iso, delta) {
  const d = parseIsoDateLocal(iso);
  d.setDate(d.getDate() + delta);
  return toIsoDateLocal(d);
}

export function getMondayOfWeek(iso) {
  const d = parseIsoDateLocal(iso);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return toIsoDateLocal(d);
}

export function timeToMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return NaN;
  const p = hhmm.trim().split(':');
  if (p.length < 2) return NaN;
  const h = Number(p[0]);
  const m = Number(p[1]);
  if (Number.isNaN(h) || Number.isNaN(m)) return NaN;
  return h * 60 + m;
}

export function minutesToTime(totalMins) {
  const day = 24 * 60;
  const t = ((Math.round(Number(totalMins) || 0) % day) + day) % day;
  const h = Math.floor(t / 60);
  const m = t % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function addMinutesToTime(timeStr, addMins = 30) {
  if (!timeStr || !/^\d{2}:\d{2}$/.test(timeStr)) return '';
  const p = timeStr.split(':');
  const n = Number(addMins);
  const mins = addMins === null || addMins === '' || !Number.isFinite(n) ? 30 : n;
  const total = Number(p[0]) * 60 + Number(p[1]) + mins;
  return minutesToTime(total);
}

export function getNearest15MinSlot(dateObj = new Date()) {
  const total = dateObj.getHours() * 60 + dateObj.getMinutes();
  let rounded = Math.round(total / 15) * 15;
  rounded = Math.max(8 * 60 + 30, Math.min(21 * 60 + 30, rounded));
  return minutesToTime(rounded);
}

export function parseTimeRange(saatStr) {
  const s = String(saatStr || '').trim();
  if (!s) return { start: '', end: '' };
  if (s.includes('-')) {
    const parts = s.split('-');
    const st = parts[0].trim().slice(0, 5);
    const en = (parts[1] || '').trim().slice(0, 5);
    const stMin = timeToMinutes(st);
    return {
      start: st,
      end: en || (!Number.isNaN(stMin) ? minutesToTime(stMin + 30) : ''),
    };
  }
  const st = s.slice(0, 5);
  const stMin = timeToMinutes(st);
  return { start: st, end: Number.isNaN(stMin) ? '' : minutesToTime(stMin + 30) };
}

export function parseSortTime(saat) {
  const { start } = parseTimeRange(saat);
  const mins = timeToMinutes(start);
  return Number.isNaN(mins) ? -1 : mins;
}

export function sortRecordsByDateDesc(a, b) {
  const aBel = a?.tarih === 'Belirsiz' || hasTarihBelirsizTag(a?.not);
  const bBel = b?.tarih === 'Belirsiz' || hasTarihBelirsizTag(b?.not);
  const da = !aBel && a?.tarih && /^\d{4}-\d{2}-\d{2}$/.test(String(a.tarih).trim()) ? String(a.tarih).trim() : '';
  const db = !bBel && b?.tarih && /^\d{4}-\d{2}-\d{2}$/.test(String(b.tarih).trim()) ? String(b.tarih).trim() : '';
  if (da !== db) {
    if (!da) return 1;
    if (!db) return -1;
    return db.localeCompare(da);
  }

  const ta = parseSortTime(a?.saat);
  const tb = parseSortTime(b?.saat);
  if (ta !== tb) return tb - ta;

  const sa = getProtezStageSortOrder(a?.islem);
  const sb = getProtezStageSortOrder(b?.islem);
  if (sa >= 0 && sb >= 0 && sa !== sb) return sb - sa;

  const ca = String(a?.olusturmaZamani || a?.createdAt || a?.created_at || '');
  const cb = String(b?.olusturmaZamani || b?.createdAt || b?.created_at || '');
  if (ca !== cb) {
    if (!ca) return 1;
    if (!cb) return -1;
    return cb.localeCompare(ca);
  }

  return 0;
}

export function getValidEndSlots(startVal) {
  if (!startVal) return [];
  const startMin = timeToMinutes(startVal);
  return FULL_15MIN_SLOTS.filter((t) => timeToMinutes(t) > startMin);
}

export function getDefaultEndForStart(startVal, preferredEnd = '') {
  if (!startVal) return '';
  const startMin = timeToMinutes(startVal);
  const validEnds = getValidEndSlots(startVal);
  if (preferredEnd && timeToMinutes(preferredEnd) > startMin) {
    return preferredEnd;
  }
  const defaultEnd = minutesToTime(startMin + 30);
  if (validEnds.includes(defaultEnd)) return defaultEnd;
  return validEnds[0] || defaultEnd;
}

export function getDoctorColorStyles(colorId = 'teal') {
  return DOCTOR_COLORS.find((c) => c.id === colorId) || DOCTOR_COLORS[0];
}

export function formatDoctorName(doc) {
  if (!doc) return 'Atanmadı';
  const unvan = String(doc.unvan || '').trim();
  const ad = String(doc.adSoyad || doc.ad_soyad || '').trim();
  return [unvan, ad].filter(Boolean).join(' ') || 'Atanmadı';
}

/** Uzmanlığı olan hekim (ortodontist, cerrah vb.): her gün değil, yalnızca kendi günlerinde çalışır. */
export function isUzmanHekim(doc) {
  const uzmanlik = String(doc?.uzmanlik || '').trim();
  return Boolean(uzmanlik) && uzmanlik !== 'Genel Diş Hekimi';
}

/** Sorumlu doktor yalnızca genel diş hekimi olabilir (veritabanı tetikleyicisi de aynı kuralı uygular). */
export const sorumluOlabilenler = (doctors) => (doctors || []).filter((d) => !isUzmanHekim(d));

/** Hekim o gün klinikte mi? Uzman hekim ancak o güne vardiyası veya randevusu varsa sayılır. */
export function isHekimGunde(doc, vardiyaTipi, randevuVar) {
  if (randevuVar) return true;
  if (doc?.aktif === false) return false;
  return !isUzmanHekim(doc) || (Boolean(vardiyaTipi) && vardiyaTipi !== 'İzinli');
}

export function getSelectedProtezMeta(islemName) {
  if (!islemName || !islemName.includes(' — ')) return null;
  let protezKategori = '';
  if (islemName.startsWith('İmplant Üstü ')) protezKategori = 'implant';
  else if (
    islemName.includes('Kron / Köprü') ||
    islemName.includes('E-max') ||
    islemName.includes('Lamine Veneer')
  ) {
    protezKategori = 'sabit';
  } else if (
    islemName.startsWith('Total Protez') ||
    islemName.startsWith('Vakumlu Total') ||
    islemName.startsWith('Hareketli Bölümlü') ||
    islemName.startsWith('Parsiyel Protez') ||
    islemName.startsWith('Hassas Tutuculu') ||
    islemName.startsWith('Hassas Bağlantılı') ||
    islemName.startsWith('Gece Plağı') ||
    islemName.startsWith('Geçici / İmmediat')
  ) {
    protezKategori = 'hareketli';
  }
  if (!protezKategori) return null;

  const stage = islemName.split(' — ')[1] || '';
  const stageLower = stage.toLocaleLowerCase('tr-TR');
  const isDentinProva =
    stage === 'İmplant Üstü Dentin Prova' ||
    stage === 'Dentin Prova' ||
    stageLower.includes('dentin prova');
  const isHareketliTeslim = protezKategori === 'hareketli' && stageLower.includes('teslim');
  return {
    protezKategori,
    stage,
    isDentinProva,
    isHareketliTeslim,
    // Teslim primi yalnızca teslim aşamasında; dentin provası teslim sayılmaz
    isDeliveryStage: stageLower.includes('teslim'),
  };
}

export const PROTEZ_TARIFF_FALLBACK = {
  Porselen: 0,
  Zirkon: 0,
  'Monolitik Zirkon': 0,
  'E-max / Tam Seramik': 0,
  Total: 0,
  'Vakumlu Total': 0,
  Parsiyel: 0,
  'Gece Plağı': 0,
};

export const PROTEZ_FEE_FALLBACK = {
  Porselen: 0,
  Zirkon: 0,
  'Monolitik Zirkon': 0,
  'E-max / Tam Seramik': 0,
  Total: 0,
  'Vakumlu Total': 0,
  Parsiyel: 0,
  'Gece Plağı': 0,
};

export const DIS_SIMANTASYON_ISLEM = 'Dış Hasta Simantasyonu';
// Kliniğe kayıt açılmadan işlem yapılan dış hastaların ortak kartı (kişinin adı nota yazılır)
export const KAYITSIZ_DIS_HASTA = 'Dış Hasta (Kayıtsız)';

export function isKayitsizDisHasta(name) {
  return (
    String(name || '').trim().toLocaleLowerCase('tr-TR') ===
    KAYITSIZ_DIS_HASTA.toLocaleLowerCase('tr-TR')
  );
}

function splitKisiInfo(info) {
  let ad = '';
  let tel = '';
  String(info || '')
    .split('·')
    .map((s) => s.trim())
    .forEach((part) => {
      const m = part.match(/^(Kişi|Tel):\s*(.*)$/i);
      if (!m) return;
      if (m[1].toLocaleLowerCase('tr-TR') === 'kişi') ad = m[2].trim();
      else tel = m[2].trim();
    });
  return { ad, tel };
}

// Kayıtsız dış hasta kaydının notundaki "Kişi: … · Tel: …" bilgisini ayırır.
// info: nottaki ham metin (aktarımda nottan çıkarılır), key: aynı kişinin kayıtlarını gruplamak için
export function parseKayitsizKisi(notText) {
  const raw = String(notText || '');
  const m = raw.match(/((?:Kişi|Tel):[^—\]]*?)(?=\s+—\s+|\s*$)/i);
  if (!m) return { ad: '', tel: '', info: '', key: '' };
  const info = m[1].trim();
  const { ad, tel } = splitKisiInfo(info);
  const key = `${ad.toLocaleLowerCase('tr-TR')}|${tel.replace(/\D/g, '')}`;
  return { ad, tel, info, key: ad || tel ? key : '' };
}

export function stripKayitsizKisiFromNote(notText, info) {
  const raw = String(notText || '');
  if (!info) return raw.trim();
  return raw.replace(`${info} — `, '').replace(info, '').replace(/\s{2,}/g, ' ').trim();
}

// Ödeme açıklamasındaki "(Kişi: … · Tel: …)" eki
export function parseKayitsizPaymentKisi(aciklama) {
  const m = String(aciklama || '').match(/\s*\(((?:Kişi|Tel):[^)]*)\)\s*$/i);
  if (!m) return { ad: '', tel: '', info: '', suffix: '', key: '' };
  const info = m[1].trim();
  const { ad, tel } = splitKisiInfo(info);
  const key = `${ad.toLocaleLowerCase('tr-TR')}|${tel.replace(/\D/g, '')}`;
  return { ad, tel, info, suffix: m[0], key: ad || tel ? key : '' };
}
export const DIS_SIMANTASYON_FALLBACK = 0;

export function findTariffItem(tarife, islemAdi) {
  const lower = String(islemAdi || '').trim().toLocaleLowerCase('tr-TR');
  if (!lower) return null;
  return (
    (tarife || []).find(
      (t) => String(t.islemAdi || '').trim().toLocaleLowerCase('tr-TR') === lower
    ) || null
  );
}

// Yeniden adlandırılan işlemde tarifede yeni ad yoksa eski adlı satırı kullan
// Tarife listeyle eşitlendikten sonra eski adlı kayıtlar yerini alan güncel satırdan okunur
function findTariffItemWithAlias(tarife, islemAdi) {
  const item = findTariffItem(tarife, islemAdi);
  if (item) return item;
  const key = String(islemAdi || '').trim().toLocaleLowerCase('tr-TR');
  const alias = RENAMED_PROCEDURE_ALIASES[key];
  const aliasItem = alias ? findTariffItem(tarife, alias) : null;
  if (aliasItem) return aliasItem;
  const replacement = LEGACY_TARIFF_REPLACEMENTS[key];
  return replacement ? findTariffItem(tarife, replacement) : null;
}

export function findTariffPrice(tarife, islemAdi) {
  const item = findTariffItemWithAlias(tarife, islemAdi);
  if (item) return Number(item.birimPrim) || 0;
  const def = DEFAULT_TARIFE.find(
    (d) => d.islem_adi.toLocaleLowerCase('tr-TR') === String(islemAdi || '').trim().toLocaleLowerCase('tr-TR')
  );
  return def ? Number(def.birim_prim) || 0 : null;
}

export function findTariffFee(tarife, islemAdi) {
  const item = findTariffItemWithAlias(tarife, islemAdi);
  if (item) return Number(item.hastaUcreti) || 0;
  const def = DEFAULT_TARIFE.find(
    (d) => d.islem_adi.toLocaleLowerCase('tr-TR') === String(islemAdi || '').trim().toLocaleLowerCase('tr-TR')
  );
  return def ? Number(def.hasta_ucreti) || 0 : null;
}

export function getProtezTariffKey(islemOrType) {
  const material = String(islemOrType || '')
    .split(' — ')[0]
    .trim()
    .toLocaleLowerCase('tr-TR');
  if (!material) return '';
  if (material.includes('vakumlu total')) return 'Vakumlu Total';
  if (material.startsWith('total') || material.includes('hibrit') || material.includes('geçici / immediat')) return 'Total';
  if (
    material.startsWith('parsiyel') ||
    material.startsWith('hareketli bölümlü') ||
    material.startsWith('hassas bağlantılı') ||
    material.includes('hassas tutuculu')
  ) {
    return 'Parsiyel';
  }
  if (material.includes('gece plağı')) return 'Gece Plağı';
  if (material.includes('e-max') || material.includes('lamine')) return 'E-max / Tam Seramik';
  if (material.includes('monolitik zirkon')) return 'Monolitik Zirkon';
  if (material.includes('zirkon')) return 'Zirkon';
  if (material.includes('porselen')) return 'Porselen';
  return '';
}

// Protez malzemesinin kendi tarife satırı (ör. "Zirkon Kron / Köprü"); eski kayıt adları
// için eski anahtar satırı ("Zirkon") da yerine geçen malzeme satırına yönlenir.
function findProtezMaterialRow(islemOrType, tarife) {
  const material = String(islemOrType || '').split(' — ')[0].trim();
  if (material) {
    const own = findTariffItem(tarife, material);
    if (own) return own;
    // Eski adla kaydedilmiş malzeme (ör. "Parsiyel Protez") → yerini alan güncel satır
    const canonical = resolveProtezMaterialName(material);
    if (canonical !== material) {
      const canonRow = findTariffItem(tarife, canonical);
      if (canonRow) return canonRow;
    }
  }
  const key = getProtezTariffKey(islemOrType);
  if (!key) return null;
  const keyRow = findTariffItem(tarife, key);
  if (keyRow) return keyRow;
  // Anahtar satırı kaldırıldıysa aynı anahtara bağlı ilk malzeme satırı
  return (
    (tarife || []).find(
      (t) => getProtezMaterialLegacyKey(String(t.islemAdi || '').trim()) === key
    ) || null
  );
}

export function getProtezDeliveryUnitPrim(islemOrType, tarife = [], protezKategori = '') {
  const row = findProtezMaterialRow(islemOrType, tarife);
  if (row) return Number(row.birimPrim) || 0;
  const key = getProtezTariffKey(islemOrType);
  if (key) {
    const price = findTariffPrice(tarife, key);
    return price !== null ? price : (PROTEZ_TARIFF_FALLBACK[key] ?? 0);
  }
  return protezKategori === 'hareketli' ? PROTEZ_TARIFF_FALLBACK.Total : PROTEZ_TARIFF_FALLBACK.Porselen;
}

export function getProtezDeliveryUnitFee(islemOrType, tarife = [], protezKategori = '') {
  const row = findProtezMaterialRow(islemOrType, tarife);
  if (row) return Number(row.hastaUcreti) || 0;
  const key = getProtezTariffKey(islemOrType);
  if (key) {
    const fee = findTariffFee(tarife, key);
    return fee !== null ? fee : (PROTEZ_FEE_FALLBACK[key] ?? 0);
  }
  return protezKategori === 'hareketli' ? PROTEZ_FEE_FALLBACK.Total : PROTEZ_FEE_FALLBACK.Porselen;
}

export function getDisSimantasyonUnitPrim(tarife = []) {
  const price = findTariffPrice(tarife, DIS_SIMANTASYON_ISLEM);
  return price !== null ? price : DIS_SIMANTASYON_FALLBACK;
}

export function getProcedureUnitPrim(islemName, tarife = []) {
  const clean = String(islemName || '').trim();
  if (!clean) return null;
  const lower = clean.toLocaleLowerCase('tr-TR');

  if (
    lower.startsWith('kanal başlangıcı') ||
    lower.startsWith('kanal ara seansı') ||
    lower === 'pansuman' ||
    lower.startsWith('kanal içi pansuman')
  ) {
    return 0;
  }

  if (lower === 'kanal dolumu' || lower === 'kanal dolumu (obturasyon)') {
    const own = findTariffItem(tarife, 'Kanal Dolumu') || findTariffItem(tarife, 'Kanal Dolumu (Obturasyon)');
    if (own) return Number(own.birimPrim) || 0;
    const kanalPrice = findTariffPrice(tarife, 'Kanal');
    return kanalPrice !== null ? kanalPrice : 0;
  }

  // RT dolumu: kendi tarife satırı → Retreatment satırı → Kanal satırı
  if (lower === KANAL_DOLUMU_RT_ISLEM.toLocaleLowerCase('tr-TR')) {
    const own = findTariffItem(tarife, clean) || findTariffItem(tarife, RETREATMENT_TARIFF_ISLEM);
    if (own) return Number(own.birimPrim) || 0;
    const kanalPrice = findTariffPrice(tarife, 'Kanal');
    return kanalPrice !== null ? kanalPrice : 0;
  }

  if (lower === 'dış hasta simantasyonu') {
    return getDisSimantasyonUnitPrim(tarife);
  }

  if (isKanalUstuDolguProcedure(clean)) {
    const explicit = findTariffItem(tarife, clean);
    if (explicit) return Number(explicit.birimPrim) || 0;
    const dolguPrice = findTariffPrice(tarife, 'Dolgu');
    return dolguPrice !== null ? dolguPrice : 0;
  }

  const pMeta = getSelectedProtezMeta(clean);
  if (pMeta) {
    if (!pMeta.isDeliveryStage) return 0;
    return getProtezDeliveryUnitPrim(clean, tarife, pMeta.protezKategori);
  }

  const price = findTariffPrice(tarife, clean);
  if (price !== null) return price;

  const pKey = getProtezTariffKey(clean);
  if (pKey) return getProtezDeliveryUnitPrim(clean, tarife, '');

  return null;
}

// Ön diş (anterior): 1, 2, 3 (kesiciler + kanin), süt dişleri dahil
export function isAnteriorTooth(num) {
  const unit = Number(num) % 10;
  return unit >= 1 && unit <= 3;
}

export function isToothBasedPrimProcedure(islemName) {
  return String(islemName || '').trim().toLocaleLowerCase('tr-TR') === 'çekim';
}

/**
 * Dişe göre birim prim. "Çekim": ön dişler "Çekim — Ön Diş (Anterior)" satırından, arka dişler
 * "Çekim" satırından; karışık seçimde birim prim ortalamadır (toplam = dişlerin primleri toplamı).
 * Diğer işlemler getProcedureUnitPrim ile aynıdır.
 */
export function getToothBasedUnitPrim(islemName, disNo, adet, tarife = []) {
  const base = getProcedureUnitPrim(islemName, tarife);
  if (base === null || !isToothBasedPrimProcedure(islemName)) return base;
  const antRow = findTariffItem(tarife, CEKIM_ANTERIOR_TARIFF);
  if (!antRow) return base;
  const teeth = parseRecordTeeth(disNo);
  const qty = Math.max(1, Number(adet) || 1);
  if (teeth.length === 0 || teeth.length !== qty) return base;
  const antPrim = Number(antRow.birimPrim) || 0;
  const total = teeth.reduce((sum, n) => sum + (isAnteriorTooth(n) ? antPrim : base), 0);
  return Math.round((total / qty) * 10000) / 10000;
}

export function getProcedureDefaultFee(islemName, tarife = []) {
  const clean = String(islemName || '').trim();
  if (!clean) return 0;
  const lower = clean.toLocaleLowerCase('tr-TR');

  if (
    lower.startsWith('kanal başlangıcı') ||
    lower.startsWith('kanal ara seansı') ||
    lower === 'pansuman' ||
    lower.startsWith('kanal içi pansuman')
  ) {
    return 0;
  }
  if (lower === 'kanal dolumu' || lower === 'kanal dolumu (obturasyon)') {
    const own = findTariffItem(tarife, 'Kanal Dolumu') || findTariffItem(tarife, 'Kanal Dolumu (Obturasyon)');
    if (own) return Number(own.hastaUcreti) || 0;
    const kanalFee = findTariffFee(tarife, 'Kanal');
    return kanalFee !== null ? kanalFee : 0;
  }
  if (lower === KANAL_DOLUMU_RT_ISLEM.toLocaleLowerCase('tr-TR')) {
    const own = findTariffItem(tarife, clean) || findTariffItem(tarife, RETREATMENT_TARIFF_ISLEM);
    if (own) return Number(own.hastaUcreti) || 0;
    const kanalFee = findTariffFee(tarife, 'Kanal');
    return kanalFee !== null ? kanalFee : 0;
  }
  if (isKanalUstuDolguProcedure(clean)) {
    const explicit = findTariffItem(tarife, clean);
    if (explicit) return Number(explicit.hastaUcreti) || 0;
    const dolguFee = findTariffFee(tarife, 'Dolgu');
    return dolguFee !== null ? dolguFee : 0;
  }
  const pMeta = getSelectedProtezMeta(clean);
  if (pMeta) {
    if (!pMeta.isDeliveryStage) return 0;
    return getProtezDeliveryUnitFee(clean, tarife, pMeta.protezKategori);
  }
  const fee = findTariffFee(tarife, clean);
  if (fee !== null) return fee;

  const pKey = getProtezTariffKey(clean);
  if (pKey) return getProtezDeliveryUnitFee(clean, tarife, '');

  return 0;
}

export function isImplantPlacementProcedure(islemName) {
  const lower = String(islemName || '').trim().toLocaleLowerCase('tr-TR');
  return lower === 'implant yerleştirme' || lower === 'immediat implant yerleştirme';
}

export function isMuayeneProcedure(islemName, tarife = []) {
  return detectProcedureMeta(islemName, tarife).isMuayene;
}

export function isImplantBridgeStage(islemName) {
  const lower = String(islemName || '').trim().toLocaleLowerCase('tr-TR');
  if (!lower || isKronKopruSokumu(lower) || isImplantSokumu(lower)) return false;
  if (lower.startsWith('implant üstü')) {
    return !(
      lower.includes('iyileşme') ||
      lower.includes('1. ölçü') ||
      lower.includes('2. ölçü')
    );
  }
  if (
    lower.includes('porselen') ||
    lower.includes('zirkon') ||
    lower.includes('kron') ||
    lower.includes('köprü') ||
    lower.includes('e-max') ||
    lower.includes('emax') ||
    lower.includes('lamine')
  ) {
    return !(
      lower.includes('preparasyon') ||
      lower.includes('geçici') ||
      lower.includes('mock-up') ||
      lower.endsWith('— ölçü')
    );
  }
  return false;
}

export function hasPrimsizTag(notText) {
  return /\[Primsiz\]/i.test(String(notText || ''));
}

export function hasTarihBelirsizTag(notText) {
  return /\[Tarih Belirsiz\]/i.test(String(notText || ''));
}

export function parseNoteMetadata(notText) {
  const raw = String(notText || '');
  const isPrimsiz = /\[Primsiz\]/i.test(raw);
  const isTarihBelirsiz = /\[Tarih Belirsiz\]/i.test(raw);
  const isAnamnez = /\[Anamnez\]/i.test(raw);
  const isArsiv = /\[Arşiv\]/i.test(raw);
  const brandMatch = raw.match(/\[Marka:\s*([^\]]+)\]/i);
  const implantBrand = brandMatch ? brandMatch[1].trim() : '';
  const revMatch = raw.match(/\[Revize Edildi\s*→\s*([^\]]+)\]/i);
  const revisedTo = revMatch ? revMatch[1].trim() : '';
  // Randevuda diş seçmeden girilen implant / iyileşme başlığı sayısı
  const adet = Number(raw.match(/\[Adet:\s*(\d{1,2})\]/i)?.[1]) || 0;
  const formMatch = raw.match(/\[Teslim Formu (Verildi|Verilmedi)\]/i);
  // Etiketi olmayan eski teslim kayıtları ekranda "verilmedi" sayılır (bkz. getTeslimFormuDurumu)
  const teslimFormu = formMatch ? (formMatch[1].toLocaleLowerCase('tr-TR') === 'verildi' ? 'Verildi' : 'Verilmedi') : '';

  const cleanNote = raw
    .replace(/\[Primsiz\]\s*/gi, '')
    .replace(/\[Tarih Belirsiz\]\s*/gi, '')
    .replace(/\[Anamnez\]\s*/gi, '')
    .replace(/\[Arşiv\]\s*/gi, '')
    .replace(/\[Marka:\s*[^\]]+\]\s*/gi, '')
    .replace(/\[Revize Edildi\s*→\s*[^\]]+\]\s*/gi, '')
    .replace(/\[Teslim Formu (?:Verildi|Verilmedi)\]\s*/gi, '')
    .replace(/\[Adet:\s*\d*\]\s*/gi, '')
    .trim();

  return {
    isPrimsiz,
    isTarihBelirsiz,
    isAnamnez,
    isArsiv,
    implantBrand,
    revisedTo,
    teslimFormu,
    adet,
    cleanNote,
  };
}

export function buildNoteWithTags({
  not = '',
  isPrimsiz = false,
  isAnamnez = false,
  isArsiv = false,
  implantBrand = '',
  isTarihBelirsiz = false,
  revisedTo = '',
  teslimFormu = '',
  adet = 0,
} = {}) {
  const { cleanNote } = parseNoteMetadata(not);
  const tags = [];
  if (revisedTo) tags.push(`[Revize Edildi → ${revisedTo}]`);
  if (isAnamnez) tags.push('[Anamnez]');
  if (isPrimsiz) tags.push('[Primsiz]');
  if (isArsiv) tags.push('[Arşiv]');
  if (implantBrand) tags.push(`[Marka: ${implantBrand}]`);
  if (isTarihBelirsiz) tags.push('[Tarih Belirsiz]');
  if (teslimFormu === 'Verildi' || teslimFormu === 'Verilmedi') tags.push(`[Teslim Formu ${teslimFormu}]`);
  if (Number(adet) >= 1) tags.push(`[Adet: ${Math.min(99, Math.trunc(Number(adet)))}]`);
  return [...tags, cleanNote].filter(Boolean).join(' ').trim();
}

// ---------------------------------------------------------------------------
// Serbest not imla / noktalama düzeltme (kural bazlı, anlık)
// ---------------------------------------------------------------------------

// Yapısal etiketler ([...], <!--...-->) U+E000.., satır içi korunan parçalar (URL, e-posta, K.T. gibi kısaltmalar) U+F000.. aralığına taşınır.
const TAG_SLOT_BASE = 0xe000;
const INLINE_SLOT_BASE = 0xf000;
const TAG_SLOT_LIMIT = 0x1000;
const INLINE_SLOT_LIMIT = 0x900;
const TAG_SLOT_RE = /[-]/g;
const ANY_SLOT_RE = /[-]/g;

// Önünde nokta olsa da cümle sonu sayılmayan kısaltmalar (sonrası büyük harfe çevrilmez)
const NOT_SENTENCE_END_ABBR = new Set([
  'vb', 'vs', 'örn', 'bkz', 'dr', 'dt', 'prof', 'doç', 'yrd', 'uzm', 'sn', 'dk', 'gr', 'mg', 'ml', 'cm', 'mm', 'kg', 'no', 'ort', 'yak',
]);

// [kök deseni, doğru yazım, sabit büyük/küçük harf?]. Kökten sonraki ekler olduğu gibi kalır.
const CLINICAL_TYPO_RULES = [
  [/(^|[^\p{L}\p{N}])(interokluzal)/giu, 'interoklüzal'],
  [/(^|[^\p{L}\p{N}])(okluzal)/giu, 'oklüzal'],
  [/(^|[^\p{L}\p{N}])(laboratuar)/giu, 'laboratuvar'],
  [/(^|[^\p{L}\p{N}])(sütur)/giu, 'sütür'],
  [/(^|[^\p{L}\p{N}])(ther[ae]cal)/giu, 'TheraCal', true],
  [/(^|[^\p{L}\p{N}])(re-treatment)/giu, 'retreatment'],
  [/(^|[^\p{L}\p{N}])(gingivaformer)/giu, 'gingiva former'],
  [/(^|[^\p{L}\p{N}])(abatment)/giu, 'abutment'],
  [/(^|[^\p{L}\p{N}])(simantasyom)/giu, 'simantasyon'],
  [/(^|[^\p{L}\p{N}])(komposit)/giu, 'kompozit'],
  // Uygulamadaki işlem adı "Detartraj"; yanlış "detertraj" yazımı düzeltilir
  [/(^|[^\p{L}\p{N}])(detertraj)/giu, 'detartraj'],
  [/(^|[^\p{L}\p{N}])(kuretaj)/giu, 'küretaj'],
  [/(^|[^\p{L}\p{N}])(perkusyon)/giu, 'perküsyon'],
];

function matchTypoCase(original, replacement) {
  const lower = original.toLocaleLowerCase('tr-TR');
  const upper = original.toLocaleUpperCase('tr-TR');
  if (original.length > 1 && original === upper && original !== lower) {
    return replacement.toLocaleUpperCase('tr-TR');
  }
  if (original.charAt(0) !== lower.charAt(0)) {
    return replacement.charAt(0).toLocaleUpperCase('tr-TR') + replacement.slice(1);
  }
  return replacement;
}

function protectNoteTags(text, tagSlots) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    let stop = -1;
    if (text.startsWith('<!--', i)) {
      const end = text.indexOf('-->', i + 4);
      stop = end === -1 ? text.length : end + 3;
    } else if (text[i] === '[') {
      let depth = 0;
      let j = i;
      for (; j < text.length; j += 1) {
        if (text[j] === '[') depth += 1;
        else if (text[j] === ']') {
          depth -= 1;
          if (depth === 0) break;
        }
      }
      // Kapanmayan "[" : kalan metin etiket sayılıp olduğu gibi korunur
      stop = j < text.length ? j + 1 : text.length;
    }
    if (stop === -1) {
      out += text[i];
      i += 1;
    } else {
      tagSlots.push(text.slice(i, stop));
      out += String.fromCharCode(TAG_SLOT_BASE + tagSlots.length - 1);
      i = stop;
    }
  }
  return out;
}

const INLINE_PROTECT_RES = [
  /(?:https?:\/\/|www\.)[^\s]*[^\s.,;:!?)]/giu,
  /[^\s-]+@[^\s-]+\.[^\s-]*[\p{L}\p{N}]/giu,
  /[^\s-]+\.(?:com|net|org|edu|gov|tr|jpe?g|png|pdf|docx?|xlsx?|txt|csv|zip|rar|stl|dcm|heic|webp|mp4)(?![\p{L}\p{N}])/giu,
];

/**
 * Serbest kullanıcı notunu imla / noktalama açısından düzeltir.
 * Sistem etiketleri ([Primsiz], [TeklifTakip:{...}], <!--...--> vb.) olduğu gibi korunur.
 * Kayıt giriş noktalarında kullanılır; buildNoteWithTags içinde çağrılmaz.
 */
export function formatClinicalNote(text, { ensurePeriod = true } = {}) {
  const raw = String(text ?? '');
  if (!raw.trim()) return '';
  // Özel kullanım karakterleri içeren metne dokunma (yer tutucularla çakışır)
  if (/[-]/.test(raw)) return raw.trim();

  const tagSlots = [];
  const inlineSlots = [];
  let s = protectNoteTags(raw, tagSlots);
  if (tagSlots.length > TAG_SLOT_LIMIT) return raw.trim();

  const protectInline = (_, pre, body) => {
    inlineSlots.push(body);
    return `${pre}${String.fromCharCode(INLINE_SLOT_BASE + inlineSlots.length - 1)}`;
  };
  for (const re of INLINE_PROTECT_RES) {
    s = s.replace(re, (m) => protectInline(m, '', m));
  }
  // K.T. / M.I. / v.s. gibi tek harfli noktalı kısaltmalar
  s = s.replace(/(^|[^\p{L}\p{N}])((?:\p{L}\.)+\p{L}\.?(?![\p{L}\p{N}]))/gu, protectInline);
  if (inlineSlots.length > INLINE_SLOT_LIMIT) return raw.trim();

  const hasFreeText = s.replace(TAG_SLOT_RE, '').trim() !== '';
  if (!hasFreeText) return tagSlots.join(' ');

  // 1. Satır başı/sonu boşluk, çoklu boşluk
  s = s
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t ]+/g, ' ').trim())
    .join('\n')
    .trim();
  // 2. Noktalama öncesi boşluk
  s = s.replace(/ +([,.;:!?])/g, '$1');
  // 4. Tekrarlanan ! / ?
  s = s.replace(/!{2,}/g, '!').replace(/\?{2,}/g, '?');
  // 3. Noktalama sonrası boşluk (rakam.rakam / rakam,rakam / 10:30 bozulmaz)
  s = s.replace(/([\p{L}\p{N})])([,;:])([\p{L}\p{N}])/gu, (m, a, p, b) =>
    /\p{N}/u.test(a) && /\p{N}/u.test(b) ? m : `${a}${p} ${b}`
  );
  s = s.replace(/([\p{L})])\.(?=\p{L})/gu, '$1. ');
  s = s.replace(/([!?])(?=\p{L})/gu, '$1 ');
  // 5. Parantez içi boşluk, açılan parantez öncesi boşluk
  s = s.replace(/\([ \t]+/g, '(').replace(/[ \t]+\)/g, ')').replace(/([\p{L}\p{N}])\(/gu, '$1 (');
  // 6. Sık klinik yazım hataları
  for (const [re, replacement, fixedCase] of CLINICAL_TYPO_RULES) {
    s = s.replace(re, (m, pre, stem) => pre + (fixedCase ? replacement : matchTypoCase(stem, replacement)));
  }
  // 7. Cümle / satır başı büyük harf (Türkçe i → İ, ı → I)
  s = s.replace(/(^|\n|[.!?][ \t]+)([-"'“‘\-–•* ]*)(\p{Ll})/gu, (m, lead, skip, ch, offset) => {
    if (/^[.!?]/.test(lead)) {
      const prev = s.slice(0, offset).match(/([\p{L}\p{N}]+)$/u)?.[1] || '';
      if (/^\p{N}+$/u.test(prev)) return m;
      if (lead[0] === '.' && prev && (prev.length === 1 || NOT_SENTENCE_END_ABBR.has(prev.toLocaleLowerCase('tr-TR')))) {
        return m;
      }
    }
    return lead + skip + ch.toLocaleUpperCase('tr-TR');
  });
  // 8. Son noktalama: etiketlerden önceki serbest metnin sonuna eklenir
  if (ensurePeriod) {
    const tailIdx = s.search(/(?:\s|[-])+$/);
    const body = tailIdx === -1 ? s : s.slice(0, tailIdx);
    const tail = tailIdx === -1 ? '' : s.slice(tailIdx);
    const last = body.slice(-1);
    let needs = false;
    if (/\p{L}/u.test(last)) needs = true;
    else if (last === ')') needs = /\p{L}/u.test(body.replace(/\([^()]*\)$/, ''));
    if (needs) s = `${body}.${tail}`;
  }

  return s
    .replace(ANY_SLOT_RE, (ch) => {
      const code = ch.charCodeAt(0);
      return code >= INLINE_SLOT_BASE ? inlineSlots[code - INLINE_SLOT_BASE] : tagSlots[code - TAG_SLOT_BASE];
    })
    .trim();
}

// Hareketli protezin destek dişleri (HBP / çıtçıt / kroşe): notta "[Destek: 14, 24]" etiketi.
// Etiket notun metninde kalır (buildNoteWithTags korur), ayrıca okunur.
const DESTEK_RE = /\[Destek:\s*([^\]]*)\]\s*/i;

// İmplant üstü 1. ölçüde abutmentı takılan dişler: notta "[Abutment: 14]" etiketi (aynı düzen).
const ABUTMENT_RE = /\[Abutment:\s*([^\]]*)\]\s*/i;

// İmplant üstü protezle birlikte (tek iş olarak) yapılan kesilmiş dişler: implant kaydında "[Birlikte: 44]",
// kesilmiş dişin kaydında implantların dişleri "[Birlikte: 14, 24]".
const BIRLIKTE_RE = /\[Birlikte:\s*([^\]]*)\]\s*/i;

function parseDisEtiketi(notText, re) {
  const m = String(notText || '').match(re);
  if (!m) return [];
  return sortTeethFdi(
    [...new Set(m[1].split(/[,\s]+/).map(Number).filter((n) => isValidFdiTooth(n)))]
  );
}

function setDisEtiketi(notText, re, ad, teeth) {
  const raw = String(notText || '').replace(re, '').trim();
  const list = sortTeethFdi([...new Set((teeth || []).map(Number).filter((n) => isValidFdiTooth(n)))]);
  if (list.length === 0) return raw;
  // Etiketler ([Anamnez] vb.) başta kalsın, diş etiketi onlardan sonra
  const m = raw.match(/^((?:\[[^\]]+\]\s*)*)(.*)$/s);
  return [m[1].trim(), `[${ad}: ${list.join(', ')}]`, m[2].trim()].filter(Boolean).join(' ');
}

export const parseDestekDisler = (notText) => parseDisEtiketi(notText, DESTEK_RE);
export const setDestekTag = (notText, teeth = []) => setDisEtiketi(notText, DESTEK_RE, 'Destek', teeth);
export const parseAbutmentDisler = (notText) => parseDisEtiketi(notText, ABUTMENT_RE);
export const setAbutmentTag = (notText, teeth = []) => setDisEtiketi(notText, ABUTMENT_RE, 'Abutment', teeth);
export const parseBirlikteDisler = (notText) => parseDisEtiketi(notText, BIRLIKTE_RE);
export const setBirlikteTag = (notText, teeth = []) => setDisEtiketi(notText, BIRLIKTE_RE, 'Birlikte', teeth);

// Serbest sonlu hareketli protezin hangi dişte bittiği: notta "[Bitiş: 6]" ya da "[Bitiş: R6, L7]".
// Etiket yoksa varsayılan 7'de bitiş (8 numaralar dahil edilmez). R = sağ (1. / 4. bölge), L = sol (2. / 3. bölge).
const BITIS_RE = /\[Bitiş:\s*([^\]]*)\]\s*/i;

function normalizeBitisDisi(v) {
  const n = Number(v);
  return n === 6 || n === 7 ? n : 7;
}

export function parseProtezBitis(notText) {
  const m = String(notText || '').match(BITIS_RE);
  if (!m) return null;
  const body = m[1].trim();
  const sagM = body.match(/(?:^|[\s,;/])(?:R|SAĞ|SAG)\s*[:=]?\s*(\d)/i);
  const solM = body.match(/(?:^|[\s,;/])(?:L|SOL)\s*[:=]?\s*(\d)/i);
  if (sagM || solM) {
    return {
      sag: sagM ? normalizeBitisDisi(sagM[1]) : 7,
      sol: solM ? normalizeBitisDisi(solM[1]) : 7,
    };
  }
  const tek = body.match(/\d/);
  const v = tek ? normalizeBitisDisi(tek[0]) : 7;
  return { sag: v, sol: v };
}

export function setProtezBitisTag(notText, bitis) {
  const raw = String(notText || '').replace(BITIS_RE, '').trim();
  if (!bitis) return raw;
  const sag = normalizeBitisDisi(bitis.sag);
  const sol = normalizeBitisDisi(bitis.sol);
  if (sag === 7 && sol === 7) return raw;
  const tag = sag === sol ? `[Bitiş: ${sag}]` : `[Bitiş: R${sag}, L${sol}]`;
  // Diğer etiketlerden ([Anamnez], [Destek: …] vb.) sonra, serbest nottan önce
  const m = raw.match(/^((?:\[[^\]]+\]\s*)*)(.*)$/s);
  return [m[1].trim(), tag, m[2].trim()].filter(Boolean).join(' ');
}

// Teslim formu: yalnızca "Teslim Edildi" kayıtlarında anlamlıdır.
// Etiketsiz (form uygulamasından önceki) teslimler "Verilmedi" sayılır.
export function getTeslimFormuDurumu(rec) {
  if (!rec || String(rec.teslimDurumu || '').trim() !== 'Teslim Edildi') return '';
  const meta = parseNoteMetadata(rec.not);
  if (meta.isAnamnez) return '';
  return meta.teslimFormu === 'Verildi' ? 'Verildi' : 'Verilmedi';
}

export function setTeslimFormuTag(notText, teslimFormu) {
  const raw = String(notText || '').replace(/\[Teslim Formu (?:Verildi|Verilmedi)\]\s*/gi, '').trim();
  if (teslimFormu !== 'Verildi' && teslimFormu !== 'Verilmedi') return raw;
  return [`[Teslim Formu ${teslimFormu}]`, raw].filter(Boolean).join(' ');
}

export function isNonClinicalRecord(rec) {
  if (!rec) return false;
  if ((Number(rec.toplamPrim) || 0) > 0 || (Number(rec.toplamUcret) || 0) > 0) return false;
  const meta = parseNoteMetadata(rec.not);
  return meta.isAnamnez || meta.isTarihBelirsiz;
}

export function stripPrimsizTag(notText) {
  return String(notText || '').replace(/\[Primsiz\]\s*/gi, '').trim();
}

export function addPrimsizTag(notText) {
  const meta = parseNoteMetadata(notText);
  return buildNoteWithTags({
    not: meta.cleanNote,
    isPrimsiz: true,
    isArsiv: meta.isArsiv,
    implantBrand: meta.implantBrand,
    isTarihBelirsiz: meta.isTarihBelirsiz,
    revisedTo: meta.revisedTo,
    teslimFormu: meta.teslimFormu,
    adet: meta.adet,
  });
}

export function isValidFdiTooth(n) {
  return (
    FDI_UPPER.includes(n) ||
    FDI_LOWER.includes(n) ||
    FDI_PRIMARY_UPPER.includes(n) ||
    FDI_PRIMARY_LOWER.includes(n)
  );
}

export function isSessionOnlyProcedure(islemName, tarife = []) {
  const clean = String(islemName || '').trim();
  if (!clean) return false;
  if (SESSION_ONLY_STANDARD.includes(clean)) return true;
  const matched = findTariffItem(tarife, clean);
  if (matched?.seansBazli) return true;
  const lower = clean.toLocaleLowerCase('tr-TR');
  const keywords = [
    'detpol',
    'muayene',
    'konsültasyon',
    'flor',
    'bleaching',
    'beyazlatma',
    'gece plağı',
    'tam protez',
    'total protez',
    'parsiyel protez',
    'hareketli bölümlü',
    'hassas bağlantılı',
    'hassas tutuculu',
    'iskelet protez',
    'panoramik',
    'tomografi',
    'yer tutucu',
    'gülüş tasarımı',
    'botoks',
    'ortodontik',
    'şeffaf plak',
    'pekiştirme',
    'acil müdahale',
  ];
  if (keywords.some((kw) => lower.includes(kw))) return true;
  return lower === 'total' || lower === 'parsiyel' || lower === 'gece plağı';
}

// ---------------------------------------------------------------------------
// FDI diş şeması sıralaması (hekimin gördüğü gibi):
//   üst satır: 18 … 11 | 21 … 28     alt satır: 48 … 41 | 31 … 38
// Süt dişleri (5x–8x) aynı kadranın daimi dişlerinin arasına, orta hatta biraz daha yakın yerleşir.
// ---------------------------------------------------------------------------
function fdiKonum(n) {
  const q = Math.floor(n / 10);
  const i = n % 10;
  const sut = q >= 5;
  return { kadran: sut ? q - 4 : q, poz: i - (sut ? 0.5 : 0) };
}

/** Diş listesini kadranlara ayırır; her kadran ekranda soldan sağa okunacak sırada. */
export function splitTeethFdi(teeth = []) {
  const uniq = [...new Set((teeth || []).map(Number).filter((n) => isValidFdiTooth(n)))];
  const k = { 1: [], 2: [], 3: [], 4: [] };
  uniq.forEach((n) => k[fdiKonum(n).kadran]?.push(n));
  const desc = (a, b) => fdiKonum(b).poz - fdiKonum(a).poz;
  const asc = (a, b) => fdiKonum(a).poz - fdiKonum(b).poz;
  return {
    ustSag: k[1].sort(desc),
    ustSol: k[2].sort(asc),
    altSag: k[4].sort(desc),
    altSol: k[3].sort(asc),
  };
}

/**
 * Tek satır için FDI kadran sırası 1 → 2 → 3 → 4, ağız etrafında kesintisiz:
 * 18…11, 21…28, 38…31, 41…48
 */
export function sortTeethFdi(teeth = []) {
  const s = splitTeethFdi(teeth);
  return [...s.ustSag, ...s.ustSol, ...[...s.altSol].reverse(), ...[...s.altSag].reverse()];
}

/**
 * Diş metnini ("37, 16, 36" / "Üst Çene, 36") ayrıştırır: açık yazılmış diş numaraları + diğer ifadeler
 * (çene / bölge adları). Bölge adları dişlere açılmaz, olduğu gibi gösterilir.
 */
export function parseDisNoDisplay(disNo) {
  const teeth = [];
  const etiketler = [];
  String(disNo || '')
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((tok) => {
      const parcalar = tok.split(/\s+/);
      if (parcalar.every((p) => /^\d{2}$/.test(p) && isValidFdiTooth(Number(p)))) {
        parcalar.forEach((p) => teeth.push(Number(p)));
      } else {
        etiketler.push(tok);
      }
    });
  return { teeth: sortTeethFdi(teeth), etiketler };
}

/** Tek satırlık metin için diş listesi (FDI sırasıyla): "16, 15, 21, 47, 36" */
export function formatDisNoFdi(disNo) {
  const { teeth, etiketler } = parseDisNoDisplay(disNo);
  if (teeth.length === 0) return String(disNo || '').trim();
  return [...etiketler, teeth.join(', ')].join(', ');
}

/**
 * İki (veya daha fazla) diş / bölge metnini birleştirir: diş numaraları tekilleşip FDI sırasıyla,
 * bölge ifadeleri tekrar etmeden başta. { disNo, teethCount } döner.
 */
export function mergeDisNoTexts(...list) {
  const teeth = new Set();
  const etiketler = [];
  const etiketKeys = new Set();
  list.forEach((d) => {
    const parsed = parseDisNoDisplay(d);
    parsed.teeth.forEach((t) => teeth.add(t));
    parsed.etiketler.forEach((e) => {
      const k = e.toLocaleLowerCase('tr-TR');
      if (etiketKeys.has(k)) return;
      etiketKeys.add(k);
      etiketler.push(e);
    });
  });
  const sorted = sortTeethFdi([...teeth]);
  return {
    disNo: [...etiketler, ...(sorted.length ? [sorted.join(', ')] : [])].join(', '),
    teethCount: sorted.length,
    hasEtiket: etiketler.length > 0,
  };
}

/** Notları tekrar etmeden " · " ile birleştirir. */
export function mergePlanNotes(...notes) {
  const out = [];
  const seen = new Set();
  notes.forEach((n) => {
    const s = String(n || '').trim();
    if (!s) return;
    const k = s.toLocaleLowerCase('tr-TR');
    if (seen.has(k)) return;
    seen.add(k);
    out.push(s);
  });
  return out.join(' · ');
}

/** Tedavi planı kaleminin "gün" anahtarı: tarih doluysa tarih, değilse oluşturulduğu yerel gün. */
export function getPlanDayKey(plan) {
  const tarih = String(plan?.tarih || '').trim();
  if (tarih) return `t:${tarih}`;
  const created = plan?.createdAt || plan?.created_at;
  const d = created ? new Date(created) : new Date();
  return `c:${toIsoDateLocal(Number.isNaN(d.getTime()) ? new Date() : d)}`;
}

/** Aynı gün + aynı işlem + aynı durum + aynı birim ücret (+ uyumlu hekim) ise birleştirilebilir. */
export function canMergePlanItems(a, b) {
  if (!a || !b) return false;
  const lower = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
  if (lower(a.islem) !== lower(b.islem) || !lower(a.islem)) return false;
  if (String(a.durum || 'Planlandı') !== String(b.durum || 'Planlandı')) return false;
  if (Math.abs((Number(a.birimUcret) || 0) - (Number(b.birimUcret) || 0)) > 0.001) return false;
  if ((a.secenek || '') !== (b.secenek || '')) return false;
  const da = String(a.doktorId || '').trim();
  const db = String(b.doktorId || '').trim();
  if (da && db && da !== db) return false;
  return getPlanDayKey(a) === getPlanDayKey(b);
}

/** Birleşik kalemin adetini hesaplar (seans bazlı → 1, diş varsa tekil diş sayısı, yoksa toplam). */
export function computeMergedPlanAdet({ islem, tarife = [], teethCount = 0, adetler = [] }) {
  if (isSessionOnlyProcedure(islem, tarife)) return 1;
  if (teethCount > 0) return teethCount;
  return Math.max(1, adetler.reduce((s, a) => s + (Number(a) || 0), 0));
}

export function parseRecordTeeth(disNoStr) {
  if (!disNoStr) return [];
  const raw = String(disNoStr).trim();
  const lower = raw.toLocaleLowerCase('tr-TR');
  const result = new Set();

  if (lower.includes('tüm çene')) {
    FDI_UPPER.forEach((n) => result.add(n));
    FDI_LOWER.forEach((n) => result.add(n));
  } else {
    if (lower.includes('üst çene')) FDI_UPPER.forEach((n) => result.add(n));
    if (lower.includes('alt çene')) FDI_LOWER.forEach((n) => result.add(n));
  }

  if (lower.includes('sağ üst') || lower.includes('1. bölge')) {
    [18, 17, 16, 15, 14, 13, 12, 11].forEach((n) => result.add(n));
  }
  if (lower.includes('sol üst') || lower.includes('2. bölge')) {
    [21, 22, 23, 24, 25, 26, 27, 28].forEach((n) => result.add(n));
  }
  if (lower.includes('sol alt') || lower.includes('3. bölge')) {
    [31, 32, 33, 34, 35, 36, 37, 38].forEach((n) => result.add(n));
  }
  if (lower.includes('sağ alt') || lower.includes('4. bölge')) {
    [48, 47, 46, 45, 44, 43, 42, 41].forEach((n) => result.add(n));
  }

  raw
    .split(/[\s,;]+/)
    .map((t) => parseInt(t, 10))
    .filter((n) => !Number.isNaN(n) && isValidFdiTooth(n))
    .forEach((n) => result.add(n));

  return [...result];
}

export function isArchOrQuadrantSelection(disNoStr) {
  const lower = String(disNoStr || '').toLocaleLowerCase('tr-TR');
  return /çene|bölge|sağ üst|sol üst|sol alt|sağ alt/.test(lower);
}

export function parseExplicitTeeth(disNoStr) {
  const withoutLabels = String(disNoStr || '').replace(/\d+\.\s*Bölge/gi, '');
  return [
    ...new Set(
      withoutLabels
        .split(/[\s,;()]+/)
        .map((t) => parseInt(t, 10))
        .filter((n) => !Number.isNaN(n) && isValidFdiTooth(n))
    ),
  ];
}

/** Randevu notundaki [Adet: N] etiketini değiştirir; adet 0 ise kaldırır. Diğer etiketlere dokunmaz. */
export function setAdetTag(notText, adet = 0) {
  const raw = String(notText || '').replace(/\[Adet:\s*\d*\]\s*/gi, '').trim();
  return adet >= 1 ? `[Adet: ${adet}] ${raw}`.trim() : raw;
}

/**
 * Plan kaleminin yapılan işlemle diş diş kapatılacak dişleri. Detpol tek seanstır: "Tüm Çene" yazılsa da
 * boş döner, kayıtta hangi dişler yazılı olursa olsun kalem bütün olarak kapanır.
 */
export function getPlanKapanisDisleri(plan) {
  if (/^detpol/i.test(String(plan?.islem || '').trim())) return [];
  return parseRecordTeeth(plan?.disNo);
}

export function getSelectedToothCount(disNoStr) {
  return parseRecordTeeth(disNoStr).length;
}

export function getToothRootCount(num) {
  const unit = num % 10;
  const isUpper = FDI_UPPER.includes(num) || FDI_PRIMARY_UPPER.includes(num);
  if (isUpper && (unit === 6 || unit === 7 || unit === 8 || (num >= 54 && num <= 65 && (unit === 4 || unit === 5)))) {
    return 3;
  }
  if (!isUpper && (unit === 6 || unit === 7 || unit === 8 || (num >= 74 && num <= 85 && (unit === 4 || unit === 5)))) {
    return 2;
  }
  return 1;
}

function ensureToothMapEntry(map, num) {
  if (!map[num]) {
    map[num] = {
      extracted: false,
      // Eksikliğin kaynağı: 'anamnez' (klinikten önce çekilmiş) | 'klinik' (biz çektik) | ''
      extractedSource: '',
      impacted: false,
      radix: false,
      pontic: false,
      ponticType: '',
      bridgeLeft: false,
      bridgeRight: false,
      implant: false,
      // İmplant aşaması: '' (yalnız vida) | 'healing' (iyileşme başlığı) | 'abutment'
      implantStage: '',
      // Kesilmiş (prep) doğal diş güdüğü
      prepared: false,
      implantBrand: '',
      implantDate: '',
      canal: '',
      post: false,
      filling: '',
      // '' | 'temp' (geçici) | 'in_progress' (yapım aşamasında) | 'delivered'
      crown: '',
      history: [],
    };
  }
  return map[num];
}

export function groupContiguousBridgeTeeth(teeth) {
  const unique = [...new Set(teeth || [])];
  if (unique.length === 0) return [];
  const groups = [];
  [FDI_UPPER, FDI_LOWER, FDI_PRIMARY_UPPER, FDI_PRIMARY_LOWER].forEach((jaw) => {
    const indices = jaw
      .map((t, i) => (unique.includes(t) ? i : -1))
      .filter((i) => i >= 0);
    if (indices.length === 0) return;
    let current = [jaw[indices[0]]];
    for (let k = 1; k < indices.length; k++) {
      if (indices[k] === indices[k - 1] + 1) {
        current.push(jaw[indices[k]]);
      } else {
        groups.push(current);
        current = [jaw[indices[k]]];
      }
    }
    groups.push(current);
  });
  return groups;
}

export function applyBridgeAndCantileverGroup(map, groupTeeth, isDelivered = false, isImplantBridge = false, isTemp = false) {
  const uniqueTeeth = [...new Set(groupTeeth || [])];
  if (uniqueTeeth.length === 0) return map;

  [FDI_UPPER, FDI_LOWER].forEach((jaw) => {
    const jawGroupIndices = jaw
      .map((t, i) => (uniqueTeeth.includes(t) ? i : -1))
      .filter((i) => i >= 0);
    if (jawGroupIndices.length === 0) return;

    const groupSet = new Set(jawGroupIndices);
    const allJawImplantIndices = jaw
      .map((t, i) => (map[t]?.implant === true ? i : -1))
      .filter((i) => i >= 0);

    const spanSet = new Set(jawGroupIndices);
    let changed = true;
    while (changed) {
      changed = false;
      allJawImplantIndices.forEach((impIdx) => {
        if (!spanSet.has(impIdx) && (spanSet.has(impIdx - 1) || spanSet.has(impIdx + 1))) {
          spanSet.add(impIdx);
          changed = true;
        }
      });
    }

    // İmplant üstü köprüde en az bir implant varsa, doğal diş kökü destek değildir;
    // implant dışındaki tüm üyeler gövde/kanat olur.
    // Ayrıca önceki köprü aşaması bir dişi gövde (extracted=false, pontic=true) yaptıysa,
    // sonraki aşamalarda (dentin prova, teslim, canlı önizleme) tekrar doğal diş sayılmaması için st.pontic korunur.
    const spanHasImplant = isImplantBridge && [...spanSet].some((i) => map[jaw[i]]?.implant === true);

    const abutmentIndices = [...spanSet].filter((i) => {
      const tState = map[jaw[i]];
      if (spanHasImplant) return tState?.implant === true;
      return tState?.implant === true || (tState?.extracted !== true && tState?.pontic !== true);
    });

    jawGroupIndices.forEach((idx) => {
      const num = jaw[idx];
      const st = ensureToothMapEntry(map, num);
      const isPonticSpace = spanHasImplant
        ? !st.implant
        : (st.extracted === true || st.pontic === true) && !st.implant;

      st.extracted = false;
      st.extractedSource = '';
      if (isDelivered) {
        st.crown = 'delivered';
      } else if (isTemp) {
        if (st.crown !== 'delivered' && st.crown !== 'in_progress') st.crown = 'temp';
      } else if (st.crown !== 'delivered') {
        st.crown = 'in_progress';
      }

      if (isPonticSpace) {
        st.pontic = true;
        const hasBefore = abutmentIndices.some((aIdx) => aIdx < idx);
        const hasAfter = abutmentIndices.some((aIdx) => aIdx > idx);
        if (hasBefore && hasAfter) st.ponticType = 'G';
        else if (hasBefore || hasAfter) st.ponticType = 'K';
        else st.ponticType = '';
      } else {
        st.pontic = false;
        st.ponticType = '';
      }

      if (jawGroupIndices.length > 1) {
        if (groupSet.has(idx - 1)) st.bridgeLeft = true;
        if (groupSet.has(idx + 1)) st.bridgeRight = true;
      }
    });
  });

  return map;
}

export function isCompletedRootCanalProcedure(islemName) {
  const clean = String(islemName || '').trim();
  if (!clean || isKanalUstuDolguProcedure(clean)) return false;
  const proc = clean.toLocaleLowerCase('tr-TR');
  return (
    proc.includes('kanal tedavisi') ||
    proc.includes('kanal dolumu') ||
    proc.includes('retreatment') ||
    proc.includes('pulpektomi') ||
    proc.includes('apeksifikasyon') ||
    proc === 'kanal'
  );
}

// Kaydın tedavi döngüsündeki klinik aşaması (küçük = önce)
function getOdontogramClinicalOrder(islemName) {
  const lower = String(islemName || '').trim().toLocaleLowerCase('tr-TR');
  if (isKronKopruSokumu(lower) || isImplantSokumu(lower)) return 50;
  if (lower.includes('çekim')) return 0;
  if (lower.includes('gömülü') || lower.includes('kök artığı') || lower.includes('radix')) return -1; // çekim öncesi durum
  if (isImplantPlacementProcedure(islemName)) return 20;
  if (isIyilesmeBasligi(islemName)) return 29; // implanttan sonra, 1. ölçüden önce
  if (isKanalUstuDolguProcedure(islemName)) return 14;
  if (lower.includes('kanal başlangıcı')) return 10;
  if (lower.includes('kanal ara seansı')) return 11;
  if (lower.includes('pansuman')) return 12;
  if (isCompletedRootCanalProcedure(islemName)) return 13;
  if (lower.includes('post') && !lower.includes(' — ')) return 15; // kanal postu ("Ölçü Postu" değil)
  if (lower.includes('dolgu') || lower.includes('kompozit lamine')) return 5;
  const stage = getProtezStageSortOrder(islemName);
  if (stage >= 20) return 45; // kontrol / resimantasyon
  if (stage >= 1 && lower.includes(' — ')) return 30 + stage - 1;
  if (/implant|porselen|zirkon|kron|köprü|e-max|emax|lamine|protez|gece plağı/.test(lower)) return 40; // aşamasız protez
  return 8;
}

// Tedavi zinciri: tarihi belirsiz bir adım yalnızca aynı zincirdeki tarihli adımlara göre konumlanır
function getOdontogramChain(islemName) {
  const lower = String(islemName || '').trim().toLocaleLowerCase('tr-TR');
  if (
    isImplantPlacementProcedure(islemName) ||
    lower.startsWith('implant üstü') ||
    isIyilesmeBasligi(lower) ||
    isImplantSokumu(lower)
  ) {
    return 'implant';
  }
  if (isKronKopruSokumu(lower)) return 'sabit-sokum';
  if (/kanal|pansuman/.test(lower)) return 'kanal';
  if (lower.includes(' — ')) {
    return `protez:${resolveProtezMaterialName(String(islemName).split(' — ')[0].trim()).toLocaleLowerCase('tr-TR')}`;
  }
  return '';
}

// Kron / köprü sökümü her sabit protez zinciriyle (implant üstü dahil) eşleşir
function isSameOdontogramChain(a, b) {
  if (!a || !b) return false;
  return (
    a === b ||
    (a === 'sabit-sokum' && (b === 'implant' || b.startsWith('protez:'))) ||
    (b === 'sabit-sokum' && (a === 'implant' || a.startsWith('protez:')))
  );
}

// Tarihi belirsiz çoklu implant kaydı diş diş sıralanır: bir dişin tarihli işlemi, kaydı bütün olarak o tarihe
// taşıyıp öteki dişlerin tarihsiz başlık / protezinden sonraya düşürmesin (implant yerleştirme bunları sıfırlar)
function splitUndatedImplantByTooth(rec) {
  if (!isImplantPlacementProcedure(rec.islem)) return [rec];
  const meta = parseNoteMetadata(rec.not ?? rec.not_text);
  if (meta.isAnamnez || !(rec.tarih === 'Belirsiz' || meta.isTarihBelirsiz)) return [rec];
  const disNo = rec.disNo ?? rec.dis_no ?? '';
  const teeth = isArchOrQuadrantSelection(disNo) ? [] : parseRecordTeeth(disNo);
  return teeth.length > 1 ? teeth.map((t) => ({ ...rec, disNo: String(t) })) : [rec];
}

/**
 * Sıra: anamnez (klinik öncesi) → çapasız tarihsizler → tarihli kayıtlar. Tarihi belirsiz klinik kayıt,
 * aynı diş + zincirdeki tarihli komşusunun tarih / saatini alır: önce gelen aşama varsa onun arkasına,
 * yoksa sonraki aşamanın önüne yerleşir. Eşit tarih / saatte klinik aşama sırası belirleyicidir.
 */
function sortRecordsChronologicalForOdontogram(records) {
  const entries = (records || []).flatMap(splitUndatedImplantByTooth).map((rec) => {
    const meta = parseNoteMetadata(rec.not ?? rec.not_text);
    const isBel = rec.tarih === 'Belirsiz' || meta.isTarihBelirsiz;
    const order = getOdontogramClinicalOrder(rec.islem);
    const isRemoval = isKronKopruSokumu(rec.islem) || isImplantSokumu(rec.islem);
    const dated = !meta.isAnamnez && !isBel;
    return {
      rec,
      revised: Boolean(meta.revisedTo),
      anamnez: meta.isAnamnez,
      dated,
      order,
      isRemoval,
      chain: getOdontogramChain(rec.islem),
      teeth: parseRecordTeeth(rec.disNo ?? rec.dis_no ?? ''),
      tier: meta.isAnamnez ? 0 : isBel ? 0.5 : 1,
      tarih: dated ? String(rec.tarih || '') : '',
      saat: dated ? String(rec.saat || '') : '',
      // Aynı gün / saatte önce eski kaplama / implant sökülür, sonra yeni işlemler gelir
      sortOrder: dated && isRemoval ? -2 : order,
    };
  });

  const datedEntries = entries.filter((e) => e.dated && !e.revised);
  entries.forEach((e) => {
    if (e.tier !== 0.5 || !e.chain) return;
    const related = datedEntries.filter(
      (x) => isSameOdontogramChain(x.chain, e.chain) && x.teeth.some((t) => e.teeth.includes(t))
    );
    const byDate = (x, y) => x.tarih.localeCompare(y.tarih) || x.saat.localeCompare(y.saat);
    const prev = related.filter((x) => x.order < e.order).sort(byDate).at(-1);
    const next = related.filter((x) => x.order > e.order).sort(byDate)[0];
    const anchor = prev || next;
    if (!anchor) return;
    e.tier = 1;
    e.tarih = anchor.tarih;
    e.saat = anchor.saat;
    // Tarihli sökümün önüne yerleşen adım, aynı gün sökümden de önce gelmeli
    if (!prev && anchor.isRemoval) e.sortOrder = -3 + e.order / 1000;
  });

  const createdKey = (r) => String(r.olusturmaZamani || r.createdAt || r.created_at || r.id || '');
  return entries
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        a.tarih.localeCompare(b.tarih) ||
        a.saat.localeCompare(b.saat) ||
        a.sortOrder - b.sortOrder ||
        createdKey(a.rec).localeCompare(createdKey(b.rec))
    )
    .map((e) => e.rec);
}

export function getToothRootCanalStatusMap(records = []) {
  const map = {};
  const ensureEntry = (num) => {
    if (!map[num]) {
      map[num] = {
        hasCompletedCanal: false,
        hasPaidCanalPrim: false,
        hasAnamnezCanal: false,
        hasImplantOrCrown: false,
        canalRecords: [],
      };
    }
    return map[num];
  };

  const sortedRecords = sortRecordsChronologicalForOdontogram(records);

  sortedRecords.forEach((r) => {
    const proc = String(r.islem || '').trim().toLocaleLowerCase('tr-TR');
    if (!proc || proc.includes('muayene') || proc.includes('röntgen') || proc.includes('tomografi')) return;

    const notText = r.not ?? r.not_text ?? '';
    const disNo = r.disNo ?? r.dis_no ?? '';
    const meta = parseNoteMetadata(notText);
    if (meta.revisedTo) return;

    const teeth =
      isArchOrQuadrantSelection(disNo) && !proc.includes('çekim')
        ? parseExplicitTeeth(disNo)
        : parseRecordTeeth(disNo);
    if (teeth.length === 0) return;

    const isUnknownDate = r.tarih === 'Belirsiz' || meta.isTarihBelirsiz;

    // Söküm: dişteki eski kron / köprü üyesi ya da implant artık yok
    if (isKronKopruSokumu(r.islem) || isImplantSokumu(r.islem)) {
      teeth.forEach((num) => {
        ensureEntry(num).hasImplantOrCrown = false;
      });
      return;
    }

    const isImplantPlace = isImplantPlacementProcedure(r.islem);
    const isImplantProsthetic = proc.startsWith('implant üstü') || isIyilesmeBasligi(proc);
    const isFixedProsthetic =
      !isImplantProsthetic &&
      !proc.includes('kompozit lamine') &&
      (proc.includes('porselen') ||
        proc.includes('zirkon') ||
        proc.includes('kron') ||
        proc.includes('köprü') ||
        proc.includes('e-max') ||
        proc.includes('emax') ||
        proc.includes('lamine veneer'));

    if (isImplantProsthetic || isFixedProsthetic) {
      const isEarlyImplantStage =
        (isImplantProsthetic &&
          (proc.includes('iyileşme') || proc.includes('1. ölçü') || proc.includes('2. ölçü'))) ||
        (isFixedProsthetic &&
          (proc.includes('preparasyon') || proc.includes('geçici') || proc.includes('mock-up') || proc.endsWith('— ölçü')));
      teeth.forEach((num) => {
        const st = ensureEntry(num);
        if (!isEarlyImplantStage || isImplantProsthetic) {
          st.hasImplantOrCrown = true;
        }
      });
      return;
    }

    teeth.forEach((num) => {
      const st = ensureEntry(num);
      if (proc.includes('çekim')) {
        if (isUnknownDate && st.hasImplantOrCrown) return;
        st.hasCompletedCanal = false;
        st.hasPaidCanalPrim = false;
        st.hasAnamnezCanal = false;
        st.hasImplantOrCrown = false;
        st.canalRecords = [];
      } else if (isImplantPlace || proc.includes('implant')) {
        st.hasImplantOrCrown = true;
      } else if (isCompletedRootCanalProcedure(r.islem)) {
        st.hasCompletedCanal = true;
        const primAdded =
          (Number(r.toplamPrim ?? r.toplam_prim) || 0) > 0 ||
          (Number(r.birimPrim ?? r.birim_prim) || 0) > 0;
        const isAnamnezCanal = meta.isAnamnez || proc.includes('(anamnez)');
        if (primAdded) st.hasPaidCanalPrim = true;
        if (isAnamnezCanal) st.hasAnamnezCanal = true;
        st.canalRecords.push(r);
      }
    });
  });

  return map;
}

export function evaluateKanalUstuDolgu(disNoOrTeeth, records = [], { excludeRecordId = null } = {}) {
  const hasExclude =
    excludeRecordId !== null && excludeRecordId !== undefined && excludeRecordId !== '';
  const filteredRecords = hasExclude
    ? (records || []).filter((r) => String(r?.id ?? '') !== String(excludeRecordId))
    : records || [];

  const canalMap = getToothRootCanalStatusMap(filteredRecords);
  const eligibleCanalTeeth = Object.entries(canalMap)
    .filter(([, st]) => st.hasCompletedCanal)
    .map(([num]) => Number(num))
    .sort((a, b) => a - b);

  const selectedTeeth = Array.isArray(disNoOrTeeth)
    ? [...new Set(disNoOrTeeth.map((n) => Number(n)).filter((n) => !Number.isNaN(n) && isValidFdiTooth(n)))]
    : parseRecordTeeth(disNoOrTeeth);

  const missingCanalTeeth = selectedTeeth.filter((n) => !canalMap[n]?.hasCompletedCanal);
  const paidCanalTeeth = selectedTeeth.filter(
    (n) => canalMap[n]?.hasCompletedCanal && canalMap[n]?.hasPaidCanalPrim
  );
  const primEligibleTeeth = selectedTeeth.filter(
    (n) => canalMap[n]?.hasCompletedCanal && !canalMap[n]?.hasPaidCanalPrim
  );

  const hasTeeth = selectedTeeth.length > 0;
  const allHaveCanal = hasTeeth && missingCanalTeeth.length === 0;
  const primBlocked = allHaveCanal && paidCanalTeeth.length === selectedTeeth.length;
  const primAllowed = allHaveCanal && primEligibleTeeth.length === selectedTeeth.length;
  const isMixedPrimEligibility =
    allHaveCanal && paidCanalTeeth.length > 0 && primEligibleTeeth.length > 0;

  return {
    canalMap,
    eligibleCanalTeeth,
    selectedTeeth,
    missingCanalTeeth,
    paidCanalTeeth,
    primEligibleTeeth,
    hasTeeth,
    allHaveCanal,
    primBlocked,
    primAllowed,
    isMixedPrimEligibility,
  };
}

export function getKanalUstuDolguValidationError(evalResult, { allowMixedPrim = false } = {}) {
  if (!evalResult) return '';
  if (!evalResult.hasTeeth) {
    return 'Kanal Üstü Dolgu için kanal tedavisi yapılmış en az bir diş seçmelisiniz.';
  }
  if (!evalResult.allHaveCanal) {
    return `Kanal Üstü Dolgu sadece kanal tedavisi yapılmış dişlere eklenebilir. Kanal tedavisi olmayan dişler: ${evalResult.missingCanalTeeth.join(', ')}`;
  }
  if (!allowMixedPrim && evalResult.isMixedPrimEligibility) {
    return `Kanal primi işlenmiş dişler (${evalResult.paidCanalTeeth.join(', ')}) ile eski işlem / primsiz kanal dişleri (${evalResult.primEligibleTeeth.join(', ')}) aynı kayıtta birleştirilemez. Lütfen ayrı kayıt olarak ekleyiniz.`;
  }
  return '';
}

export function computePatientOdontogram(records) {
  const map = {};
  const bridgeGroups = [];
  const sortedRecords = sortRecordsChronologicalForOdontogram(records);

  sortedRecords.forEach((r) => {
    const proc = String(r.islem || '').toLocaleLowerCase('tr-TR');
    if (proc.includes('muayene') || proc.includes('röntgen') || proc.includes('tomografi')) return;

    const teeth =
      isArchOrQuadrantSelection(r.disNo) && !proc.includes('çekim')
        ? parseExplicitTeeth(r.disNo)
        : parseRecordTeeth(r.disNo);
    if (teeth.length === 0) return;

    const meta = parseNoteMetadata(r.not);
    if (meta.revisedTo) return;
    const teslim = String(r.teslimDurumu || '');
    // Anamnez kaydı: diş klinikten önce çekilmiş / yapılmış (etiket büyük-küçük harf duyarsız)
    const isAnamnez = meta.isAnamnez;
    const isUnknownDate = r.tarih === 'Belirsiz' || meta.isTarihBelirsiz;
    const dateLabel = formatDateTR(r.tarih, r.not);
    const brandSuffix = meta.implantBrand ? ` • ${meta.implantBrand}` : '';
    const historyLine = `${dateLabel} — ${r.islem}${brandSuffix}${teslim ? ` (${teslim})` : ''}`;

    // Söküm: önceki kron / köprü gruplarından bu dişler çıkarılır (köprünün kalan üyeleri durur);
    // implant sökümünde diş yeri boş kalır.
    const isCrownRemoval = isKronKopruSokumu(r.islem);
    const isImplantRemoval = isImplantSokumu(r.islem);
    // Desimantasyon: implant üstü protez abutment ile birlikte çıktı, ağızda yalnızca implant kaldı
    const isImplantDesimantasyon = proc.startsWith('implant üstü') && proc.includes('desimantasyon');
    if (isCrownRemoval || isImplantRemoval || isImplantDesimantasyon) {
      const removed = new Set(teeth);
      for (let i = bridgeGroups.length - 1; i >= 0; i -= 1) {
        const g = bridgeGroups[i];
        if (!g.teeth.some((t) => removed.has(t))) continue;
        const rest = g.teeth.filter((t) => !removed.has(t));
        if (rest.length > 0) bridgeGroups[i] = { ...g, teeth: rest };
        else bridgeGroups.splice(i, 1);
      }
      teeth.forEach((num) => {
        const st = ensureToothMapEntry(map, num);
        st.history.push(historyLine);
        st.crown = '';
        st.pontic = false;
        st.ponticType = '';
        st.bridgeLeft = false;
        st.bridgeRight = false;
        if (isCrownRemoval && !st.implant && !st.extracted) st.prepared = true;
        if (isImplantDesimantasyon) {
          st.implantStage = '';
          // Tek diş çıktıysa altında implant vardır (öncesi girilmemiş olsa da); köprüde gövde olabilir
          if (teeth.length === 1) {
            st.implant = true;
            st.extracted = false;
            st.extractedSource = '';
          }
        }
        if (isImplantRemoval) {
          st.implant = false;
          st.implantStage = '';
          st.prepared = false;
          st.implantBrand = '';
          st.implantDate = '';
          st.extracted = true;
          // Doğal diş implanttan önce çekilmişti: soluk diş + X değil, boş yuva çizilir
          st.extractedSource = 'anamnez';
        }
      });
      return;
    }

    const isImplantPlace = isImplantPlacementProcedure(r.islem);
    const isImplantProsthetic = proc.startsWith('implant üstü') || isIyilesmeBasligi(proc);
    const isFixedProsthetic =
      !isImplantProsthetic &&
      !proc.includes('kompozit lamine') &&
      (proc.includes('porselen') ||
        proc.includes('zirkon') ||
        proc.includes('kron') ||
        proc.includes('köprü') ||
        proc.includes('e-max') ||
        proc.includes('emax') ||
        proc.includes('lamine veneer'));

    if (isImplantProsthetic || isFixedProsthetic) {
      const isHealingStage =
        proc.includes('iyileşme') || proc.includes('gingiva former') || proc.includes('multi-unit');
      const isOlcu1Stage = proc.includes('1. ölçü') || proc.includes('ölçü postu');
      const isOlcu2Stage =
        (proc.includes('2. ölçü') || proc.includes('abutment')) && !proc.includes('desimantasyon');
      const isEarlyImplantStage = isImplantProsthetic && (isHealingStage || isOlcu1Stage || isOlcu2Stage);
      const isPrepStage = isFixedProsthetic && proc.includes('preparasyon');
      const isTempStage = isFixedProsthetic && proc.includes('geçici');
      const isOlcuOrMockup = isFixedProsthetic && (proc.endsWith('— ölçü') || proc.includes('mock-up'));
      // Resimantasyon bitmiş protezi geri takar; takılamadıysa (beklemede) ağızdaki durum değişmez
      const isResimantasyon = proc.includes('resimantasyon');
      if (isResimantasyon && teslim === 'Teslim Edilmedi (Beklemede)') {
        teeth.forEach((num) => ensureToothMapEntry(map, num).history.push(historyLine));
        return;
      }
      const isDelivered =
        teslim === 'Teslim Edildi' ||
        isAnamnez ||
        isResimantasyon ||
        proc === 'zirkon' ||
        proc === 'porselen' ||
        proc === 'e-max / tam seramik';

      // 1. ölçüde başlığı çıkarılıp abutmentı takılan dişler
      const abutmentTakili = isOlcu1Stage ? parseAbutmentDisler(r.not) : [];
      teeth.forEach((num) => {
        const st = ensureToothMapEntry(map, num);
        st.history.push(historyLine);
        if (isEarlyImplantStage) {
          st.extracted = false;
          st.extractedSource = '';
          st.implant = true;
          st.prepared = false;
          if (isOlcu2Stage || abutmentTakili.includes(num)) st.implantStage = 'abutment';
          else if (st.implantStage !== 'abutment') st.implantStage = 'healing';
        } else if (isImplantProsthetic && st.implant) {
          // Prova / teslim: kesikli kron altında abutment görünsün
          st.implantStage = 'abutment';
        } else if (isPrepStage && !st.extracted && !st.implant && !st.pontic) {
          st.prepared = true;
        }
      });

      if (!isEarlyImplantStage && !isPrepStage && !isOlcuOrMockup) {
        bridgeGroups.push({
          teeth,
          isDelivered: isTempStage ? false : isDelivered,
          isTemp: isTempStage,
          isImplantBridge: isImplantProsthetic,
        });
      }
      return;
    }

    teeth.forEach((num) => {
      const st = ensureToothMapEntry(map, num);
      st.history.push(historyLine);

      if (proc.includes('çekim')) {
        if (isUnknownDate && (st.implant || st.crown || st.pontic)) {
          return;
        }
        // Kaynak: yalnızca [Anamnez] yoluyla girilen çekim "anamnez" (diş şemasında hiç çizilmez);
        // klinikte bizim çektiğimiz diş (sonradan / tarihi belirsiz girilse de) "klinik" (soluk diş + X).
        const prevClinical = st.extracted && st.extractedSource === 'klinik';
        st.extracted = true;
        st.extractedSource = !isAnamnez || prevClinical ? 'klinik' : 'anamnez';
        st.impacted = false;
        st.radix = false;
        st.pontic = false;
        st.ponticType = '';
        st.bridgeLeft = false;
        st.bridgeRight = false;
        st.crown = '';
        st.filling = '';
        st.canal = '';
        st.post = false;
        st.implant = false;
        st.implantStage = '';
        st.prepared = false;
      } else if (proc.includes('gömülü')) {
        st.extracted = false;
        st.extractedSource = '';
        st.impacted = true;
        st.radix = false;
      } else if (proc.includes('kök artığı') || proc.includes('radix')) {
        st.extracted = false;
        st.extractedSource = '';
        st.impacted = false;
        st.radix = true;
      } else if (isImplantPlace || proc.includes('implant')) {
        st.extracted = false;
        st.extractedSource = '';
        st.impacted = false;
        st.radix = false;
        st.pontic = false;
        st.ponticType = '';
        st.implant = true;
        if (isImplantPlace) {
          // İyileşme başlığı ameliyatta takıldıysa ayrı işlem kaydı yoktur; bilgi implant satırından gelir
          st.implantStage = (r.baslikDisler || []).includes(String(num)) ? 'healing' : '';
          st.prepared = false;
          st.crown = '';
          // İmmediat implantta ayrı çekim kaydı yoktur: çekilen dişin kanalı / dolgusu / postu da gider
          st.canal = '';
          st.filling = '';
          st.post = false;
        }
        if (meta.implantBrand) st.implantBrand = meta.implantBrand;
        if (dateLabel) st.implantDate = dateLabel;
        if (!isImplantPlace && (teslim === 'Teslim Edildi' || isAnamnez)) {
          st.crown = 'delivered';
        }
      } else if (isCompletedRootCanalProcedure(r.islem)) {
        st.canal = 'done';
      } else if (proc.includes('kanal başlangıcı') || proc.includes('kanal ara seansı')) {
        if (st.canal !== 'done') {
          st.canal = 'in_progress';
        }
      } else if (proc.includes('post')) {
        st.post = true;
      } else if (
        proc.includes('estetik dolgu') ||
        proc.includes('bonding') ||
        proc.includes('kompozit lamine') ||
        proc.includes('inley') ||
        proc.includes('onley')
      ) {
        st.filling = 'estetik';
      } else if (proc.includes('kuafaj') || proc.includes('amputasyon')) {
        st.filling = 'kuafaj';
      } else if (proc.includes('dolgu') || proc.includes('fissür')) {
        st.filling = 'dolgu';
      }
    });
  });

  bridgeGroups.forEach((g) => {
    applyBridgeAndCantileverGroup(map, g.teeth, g.isDelivered, g.isImplantBridge, g.isTemp === true);
  });

  return map;
}

export const resolvePatientOdontogram = computePatientOdontogram;

/**
 * Tedavi planı kaleminin klinik grubu (diş şemasındaki planlanan çizim + plan↔kayıt eşleştirmesi için).
 * 'crownRemoval' | 'implantRemoval' | 'implant' | 'fixed' | 'extraction' | 'canal' | 'canalStage' | 'post'
 * | 'filling' | 'restor' | 'pulpa' | 'fissur' | '' (şemada çizilmeyen işlem).
 * Kurallar computePatientOdontogram ile uyumludur.
 */
export function classifyPlanProcedure(islemName) {
  const clean = String(islemName || '').trim();
  const proc = clean.toLocaleLowerCase('tr-TR');
  if (!proc || proc.includes('muayene') || proc.includes('röntgen') || proc.includes('tomografi')) return '';
  if (isKronKopruSokumu(clean)) return 'crownRemoval';
  if (isImplantSokumu(clean)) return 'implantRemoval';
  if (isImplantPlacementProcedure(clean)) return 'implant';
  if (
    proc.startsWith('implant üstü') ||
    (!proc.includes('kompozit lamine') &&
      (proc.includes('porselen') ||
        proc.includes('zirkon') ||
        proc.includes('kron') ||
        proc.includes('köprü') ||
        proc.includes('e-max') ||
        proc.includes('emax') ||
        proc.includes('lamine veneer')))
  ) {
    return 'fixed';
  }
  if (proc.includes('çekim')) return 'extraction';
  if (isCompletedRootCanalProcedure(clean)) return 'canal';
  if (proc.includes('kanal başlangıcı') || proc.includes('kanal ara seansı')) return 'canalStage';
  if (proc.includes('post') && !proc.includes(' — ')) return 'post';
  if (proc.includes('kuafaj') || proc.includes('amputasyon')) return 'pulpa';
  if (
    proc.includes('bonding') ||
    proc.includes('kompozit lamine') ||
    proc.includes('inley') ||
    proc.includes('onley')
  ) {
    return 'restor';
  }
  if (proc.includes('estetik dolgu') || proc.includes('dolgu')) return 'filling';
  if (proc.includes('fissür')) return 'fissur';
  return '';
}

/**
 * Girilen (yapılan) işlem, planlanan işlemi karşılar mı?
 * Birebir aynı ad her zaman eşleşir; aksi halde aynı klinik grup. Kanal başlangıcı / ara seansı yalnızca birebir
 * aynı adla eşleşir (planlanan kanal dolumunu erken tamamlamaz). Sabit protez yalnızca teslim edildiyse
 * (veya aşamasız doğrudan kron / köprü kaydıysa) eşleşir; ölçü / preparasyon / geçici aşamaları planı tamamlamaz.
 */
export function doesRecordMatchPlanProcedure(recordIslem, planIslem, { teslimDurumu = '' } = {}) {
  const r = String(recordIslem || '').trim().toLocaleLowerCase('tr-TR');
  const p = String(planIslem || '').trim().toLocaleLowerCase('tr-TR');
  if (!r || !p) return false;
  if (r === p) return true;
  const rk = classifyPlanProcedure(recordIslem);
  const pk = classifyPlanProcedure(planIslem);
  if (!rk || rk !== pk) return false;
  if (rk === 'canalStage') return false;
  if (rk === 'fixed') {
    if (
      r.includes('resimantasyon') ||
      r.includes('desimantasyon') ||
      r.includes('kontrol') ||
      r.includes('revizyon') ||
      r.includes('tamir')
    ) {
      return false;
    }
    if (r.startsWith('implant üstü') !== p.startsWith('implant üstü')) return false;
    return String(teslimDurumu || '').trim() === 'Teslim Edildi' || !r.includes(' — ');
  }
  return true;
}

/**
 * Aktif tedavi planlarından (Planlandı / Onaylandı) diş başına planlanan durum haritası.
 * odontogramMap (mevcut ağız durumu) verilirse, eksik dişe planlanan kron / köprü gövde (pontic) sayılır.
 * Dönüş: { [diş]: { filling, canal, post, extracted, implant, crown, pontic, bridgeLeft, bridgeRight, removal, items[] } }
 */
export function computePlannedOdontogram(plans, odontogramMap = {}) {
  const map = {};
  const entry = (num) => {
    if (!map[num]) {
      map[num] = {
        filling: false,
        canal: false,
        post: false,
        extracted: false,
        implant: false,
        crown: false,
        pontic: false,
        bridgeLeft: false,
        bridgeRight: false,
        removal: false,
        items: [],
      };
    }
    return map[num];
  };

  (plans || []).forEach((plan) => {
    if (plan?.durum !== 'Planlandı' && plan?.durum !== 'Onaylandı') return;
    const proc = String(plan.islem || '').toLocaleLowerCase('tr-TR');
    const kind = classifyPlanProcedure(plan.islem);
    if (!kind) return;
    const teeth =
      isArchOrQuadrantSelection(plan.disNo) && !proc.includes('çekim')
        ? parseExplicitTeeth(plan.disNo)
        : parseRecordTeeth(plan.disNo);
    if (teeth.length === 0) return;

    const item = {
      id: plan.id,
      islem: plan.islem,
      disNo: plan.disNo,
      adet: plan.adet,
      birimUcret: plan.birimUcret,
      durum: plan.durum,
      tarih: plan.tarih,
      not: plan.not || '',
    };

    teeth.forEach((num) => {
      const st = entry(num);
      st.items.push(item);
      if (kind === 'filling' || kind === 'restor' || kind === 'pulpa' || kind === 'fissur') st.filling = true;
      else if (kind === 'canal' || kind === 'canalStage') st.canal = true;
      else if (kind === 'post') st.post = true;
      else if (kind === 'extraction') st.extracted = true;
      else if (kind === 'implant') st.implant = true;
      else if (kind === 'crownRemoval' || kind === 'implantRemoval') st.removal = true;
      else if (kind === 'fixed') {
        st.crown = true;
        const cur = odontogramMap?.[num];
        if (cur?.extracted && !cur?.implant) st.pontic = true;
      }
    });

    if (kind === 'fixed') {
      groupContiguousBridgeTeeth(teeth).forEach((grp) => {
        if (grp.length < 2) return;
        grp.forEach((num, i) => {
          const st = entry(num);
          if (i > 0) st.bridgeLeft = true;
          if (i < grp.length - 1) st.bridgeRight = true;
        });
      });
    }
  });

  return map;
}

export function isHourOffHours(hourNum, vardiyaTipi) {
  if (!vardiyaTipi) return false;
  if (vardiyaTipi === 'İzinli') return true;
  if (vardiyaTipi === 'Tam Gün') return false;
  if (vardiyaTipi === 'Sabahçı') return hourNum >= 19 || hourNum < 9;
  if (vardiyaTipi === 'Akşamcı') return hourNum < 12 || hourNum >= 21;
  return false;
}

export async function compressImageToJpeg(fileOrBlob, displayName = 'radyografi.jpg') {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Görsel okunamadı.'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Görsel yüklenemedi.'));
      img.onload = () => {
        const maxW = 1600;
        let w = img.width;
        let h = img.height;
        if (w > maxW) {
          h = Math.round((h * maxW) / w);
          w = maxW;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Görsel sıkıştırılamadı.'));
              return;
            }
            resolve({
              fileName: displayName,
              blob,
              dataUrl,
              width: w,
              height: h,
            });
          },
          'image/jpeg',
          0.85
        );
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(fileOrBlob);
  });
}

export async function createThumbnailJpeg(fileOrBlob, maxW = 480, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Önizleme görseli okunamadı.'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Önizleme görseli yüklenemedi.'));
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxW) {
          h = Math.round((h * maxW) / w);
          w = maxW;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Önizleme sıkıştırılamadı.'));
              return;
            }
            resolve({ blob, width: w, height: h });
          },
          'image/jpeg',
          quality
        );
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(fileOrBlob);
  });
}
