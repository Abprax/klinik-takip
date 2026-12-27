// PROTEZ VAKALARI
// Hastanın klinik kayıtları + lab hareketlerinden "vaka" (birlikte yapılan protez işi) çıkarır.
// Veritabanında vaka alanı yoktur; vakalar her seferinde kayıtlardan hesaplanır.
//
// Kurallar (klinikle kararlaştırıldı, 2026-12-12):
// - Aile: implant üstü / diş destekli sabit / hareketli. Aynı hasta + aynı aile + diş listesi örtüşen
//   kayıtlar aynı vakadır (diş sırası önemsiz). Ortada eklenen diş vakaya katılır.
// - Başlangıç: implant üstüde implant yerleştirme (cerrahi birden çok vakanın başında görünebilir),
//   sabitte preparasyon, hareketlide ilk ölçü — yani vakadaki en erken adım.
// - Bitiş: tüm dişler teslim edilince vaka kapanır; aynı dişlere sonradan yapılan iş yeni vakadır.
// - Kısmi RPT aynı vakada kalır. Teslim sonrası kontrol / tamir / resimantasyon "sonrası" olaylarıdır.
// - Klinikte yapımı kayıtlı olmayan implant üstü protez abutment ayırma için laba gittiyse vaka "onarim"dır:
//   ölçü / prova beklenmez, protez yeniden takılınca teslim sayılır.
// - Anamnez protezleri vaka açmaz: "mevcut protez" olarak durur; aynı dişlere sonradan vaka
//   yapılırsa "önceki protez" olur. Anamnez implant / iyileşme başlığı / aşama kayıtları, dişleri
//   örtüşen vakanın çizelgesinde "anamnez" olarak görünür (vakaya dönüştürülebilir).
// - İyileşme başlığı cerrahi işlemdir, malzemesi yoktur (2026-12-27); implant vakasında cerrahi ile ilk
//   ölçünün arasında durur, vakanın malzemesini belirlemez.
// - Eksik adım ipucu yalnız devam eden vakada ve yalnız klinik adımlar için verilir.
// - Birlikte ilerleyen iş (2026-12-26): implant üstü kayıtta "[Birlikte: 44]" etiketi varsa kesilmiş diş
//   implant vakasına katılır; vaka teslime kadar tektir. Ücret / prim farklı olduğu için hasta kayıtları
//   ayrı kalır, kesilmiş dişin olayları vakada "birlikteYan" işaretlidir.

import {
  ABUTMENT_AYIRMA_STEP_NAME,
  AYRILMIS_PROTEZ_ITEM,
  getDefaultExpectsForStep,
  getDefaultLab,
  getLabAutomationForProcedure,
  getLabDisNo,
  getLabType,
  isAbutmentAyirmaItem,
  REVIZYON_STEP_NAME,
} from './labFlows';
import {
  IMPLANT_RESIMANTASYON_ISLEM,
  IYILESME_BASLIGI_ISLEM,
  PROTEZ_3LEVEL,
  isImplantSokumu,
  isKronKopruSokumu,
  resolveProtezMaterialName,
} from './procedureCatalog';
import { ILK_OLCU_ISLEM } from './cerrahi';
import {
  isImplantPlacementProcedure,
  parseAbutmentDisler,
  parseBirlikteDisler,
  parseDestekDisler,
  parseNoteMetadata,
  parseProtezBitis,
  parseRecordTeeth,
  sortTeethFdi,
  isArchOrQuadrantSelection,
} from './utils';

export const VAKA_AILE_LABEL = {
  implant: 'İmplant Üstü',
  sabit: 'Diş Destekli Sabit',
  hareketli: 'Hareketli',
};

const trLower = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

// Malzeme adı → { aile, aşamalar }
const MATERIALS = new Map();
for (const g of PROTEZ_3LEVEL) {
  const aile = g.sub === 'implant' ? 'implant' : g.sub === 'sabit' ? 'sabit' : 'hareketli';
  for (const m of g.materials) {
    MATERIALS.set(trLower(m.name), {
      name: m.name,
      aile,
      stages: (m.stages || []).map((s) => s.replace(/^\d+\.\s*/, '').trim()),
    });
  }
}

/**
 * Malzeme tanımı; eski adlar ("Parsiyel Protez", "Hassas Bağlantılı Protez (HBP)") güncel
 * "Hareketli Bölümlü Protez (HBP)" tanımına çözülür. Böylece eski kayıtlar tek vakada birleşir.
 */
export function getMaterialDef(name) {
  const key = trLower(name);
  if (!key) return null;
  return MATERIALS.get(key) || MATERIALS.get(trLower(resolveProtezMaterialName(name))) || null;
}

// Aşama anahtarı: aynı aşamanın farklı yazımlarını (eski adlar, lab adımları) eşler.
const STAGE_KEYS = [
  ['tirnak', ['tırnak yuvası']], // parsiyel: destek dişe tırnak (rest) yuvası
  ['gecici', ['geçici']], // "Geçici Kron / Köprü ... Simantasyonu" teslim sayılmasın
  ['kontrol', ['kontrol', 'vuruk']],
  ['teslim', ['teslim', 'bitim', 'simantasyon']],
  ['iyilesme', ['iyileşme', 'gingiva former', 'multi-unit']],
  ['olcu1', ['ölçü postu', '1. ölçü', 'metal kaşık', 'fabrikasyon kaşık']],
  ['olcu2', ['2. ölçü', 'abutment', 'kişisel kaşık', 'bar /']],
  ['iskelet', ['iskelet']],
  ['kapanis', ['kapanış', 'mum duvar']],
  ['disli', ['dişli prova']],
  ['dentin', ['dentin']],
  ['preparasyon', ['preparasyon']],
  ['mockup', ['mock-up']],
  ['altyapi', ['altyapı', 'metal prova', 'zirkon prova', 'monolitik zirkon prova', 'prova']],
  ['olcu', ['ölçü']],
];
// Eksik adım ipucunda atlanan (isteğe bağlı / çoğu zaman ayrı seans olmayan) aşamalar
const OPTIONAL_STAGE_KEYS = new Set(['tirnak', 'gecici', 'mockup', 'kontrol', 'dentin', 'kapanis', 'iyilesme']);

// Aynı gün içindeki sıra: cerrahi, labdan gelen (o gün provası yapılır), klinik adım, laba giden, bekleyenler
const TUR_SIRA = {
  cerrahi: 0,
  'lab-geldi': 1,
  klinik: 2,
  sonrasi: 2,
  'lab-gitti': 3,
  'lab-gidecek': 3,
  'lab-bekleniyor': 4,
  planli: 9,
};

// Labdan gelen işin klinikte denendiği aşama (tarihsiz geliş bu adımın hemen önünde durur)
const GELEN_PROVA_ASAMALARI = {
  altyapı: ['altyapi'],
  abutment: ['olcu2'],
  'kişisel kaşık': ['olcu2'],
  'iskelet (metal)': ['iskelet'],
  'mum duvar / dişli prova': ['kapanis', 'disli'],
  'dentin prova': ['dentin', 'teslim'],
  "glaze'li protez": ['teslim'],
  'geçici protez': ['gecici'],
  'bitmiş protez': ['teslim'],
  'gece plağı': ['teslim'],
};

/** Lab iş adı eşleştirme anahtarı: aynı işin yazım / malzeme farklarını birleştirir. */
function labIsKey(isAdi) {
  const t = trLower(isAdi);
  if (t.startsWith('dentin prova')) return 'dentin prova';
  if (t.endsWith('(prova sonrası)')) return '(prova sonrası)';
  if (t.endsWith('altyapı')) return 'altyapı';
  const olcu = t.match(/^[12]\. ölçü/);
  return olcu ? olcu[0] : t;
}

export function stageKeyOf(text) {
  const s = trLower(text);
  if (!s) return '';
  for (const [key, words] of STAGE_KEYS) {
    if (words.some((w) => s.includes(w))) return key;
  }
  return '';
}

/** Kaydın aşama anahtarı: "Malzeme — Aşama" ya da malzemesiz iyileşme başlığı. Diğer işlemlerde ''. */
export const asamaAnahtari = (islem) =>
  isBaslikIslemi(islem) ? 'iyilesme' : stageKeyOf(String(islem || '').split(' — ')[1] || '');
const BASLIK_ADLARI = new Set([IYILESME_BASLIGI_ISLEM, 'İyileşme Başlığı (Gingiva Former) Açma / Takma'].map(trLower)); // ikincisi eski uzun ad
const isBaslikIslemi = (islem) => BASLIK_ADLARI.has(trLower(islem));

/** Kayıt işlem adını çözer: { kind, aile, material, stage, stageKey } veya null (protezle ilgisiz). */
export function classifyProtezIslem(islem) {
  const clean = String(islem || '').trim();
  const lower = trLower(clean);
  if (!clean) return null;
  if (isImplantPlacementProcedure(clean)) return { kind: 'cerrahi', aile: 'implant' };
  if (isBaslikIslemi(clean)) return { kind: 'asama', aile: 'implant', material: '', stage: clean, stageKey: 'iyilesme' };
  if (isImplantSokumu(clean)) return { kind: 'sonrasi', aile: 'implant', label: 'İmplant sökümü' };
  if (isKronKopruSokumu(clean)) return { kind: 'sonrasi', aile: '*', label: 'Kron / köprü sökümü', sokum: true };
  if (lower.startsWith('implant üstü protez desimantasyonu') || lower.startsWith('implant üstü protez resimantasyonu')) {
    return { kind: 'sonrasi', aile: 'implant' };
  }
  if (lower === 'diş destekli sabit protez resimantasyonu') return { kind: 'sonrasi', aile: 'sabit' };
  if (lower === 'protez tamiri / kırık onarımı' || lower === 'protez besleme (reline)') {
    return { kind: 'sonrasi', aile: '*' };
  }
  if (lower.startsWith('protez yükseklik kontrolü')) return { kind: 'sonrasi', aile: '*' };

  const [matRaw, stageRaw = ''] = clean.split(' — ');
  const mat = getMaterialDef(matRaw);
  if (!mat) return null;
  const stage = stageRaw.replace(/^\d+\.\s*/, '').trim();
  if (!stage) return { kind: 'butun', aile: mat.aile, material: mat.name };
  const stageKey = stageKeyOf(stage);
  if (stageKey === 'kontrol') return { kind: 'sonrasi', aile: mat.aile, material: mat.name, stage };
  return { kind: 'asama', aile: mat.aile, material: mat.name, stage, stageKey };
}

/**
 * Kaydın diş diş ayrılabilen / birleştirilebilen dişleri. Hareketli protez ve çene / bölge yazılmış
 * kayıt tek bütündür: boş liste döner.
 */
export function tekTekDisler(islem, disNo) {
  if (classifyProtezIslem(islem)?.aile === 'hareketli' || isArchOrQuadrantSelection(disNo)) return [];
  return parseRecordTeeth(disNo);
}

// Çene bilgisi olmadan diş şemasına çizilemeyen hareketli protezler (gece plağı hariç)
const CENE_GEREKEN = new Set([
  ...PROTEZ_3LEVEL.filter((g) => g.sub === 'hareketli').flatMap((g) => g.materials.map((m) => m.name)),
  'Geçici / İmmediat Protez',
]);

/** İşlem hareketli protez adımı / protezi mi; öyleyse kayıtta çene ya da diş seçilmiş olmalıdır. */
export function hareketliCeneGerekli(islem) {
  const cls = classifyProtezIslem(islem);
  return Boolean(cls && (cls.kind === 'asama' || cls.kind === 'butun') && CENE_GEREKEN.has(cls.material));
}

/**
 * Anamnez protezini vakaya dönüştürme adımları: malzemenin aşamaları (kontrol hariç), implant üstüde
 * başta implant yerleştirme. Aynı dişlerde bağsız anamnez kaydı (implant / iyileşme başlığı vb.) varsa
 * o adım yeni kayıt yerine o kaydın dönüştürülmesiyle karşılanır. Teslim adımı anamnez protez kaydının kendisidir.
 * @returns [{ key, label, islem, recordId, teslim, required }]
 */
export function buildDonusumAdimlari({ material, teeth = [], protezRecordId = '', anamnezKayitlari = [] }) {
  const mat = getMaterialDef(material);
  if (!mat) return [];
  const toothSet = new Set(teeth);
  const used = new Set();
  const findAnamnez = (key) => {
    const hit = (anamnezKayitlari || []).find(
      (a) =>
        !used.has(a.recordId) &&
        a.stageKey === key &&
        (!a.teeth.length || !toothSet.size || a.teeth.some((t) => toothSet.has(t)))
    );
    if (hit) used.add(hit.recordId);
    return hit || null;
  };
  const rows = [];
  if (mat.aile === 'implant') {
    const hit = findAnamnez('cerrahi');
    rows.push({ key: 'cerrahi', label: 'İmplant Yerleştirme', islem: hit?.islem || 'İmplant Yerleştirme', recordId: hit?.recordId || '', teslim: false, required: false });
    const baslik = findAnamnez('iyilesme');
    rows.push({ key: 'iyilesme', label: IYILESME_BASLIGI_ISLEM, islem: baslik?.islem || IYILESME_BASLIGI_ISLEM, recordId: baslik?.recordId || '', teslim: false, required: false });
  }
  for (const stage of mat.stages) {
    const key = stageKeyOf(stage);
    if (key === 'kontrol') continue;
    const islem = `${mat.name} — ${stage}`;
    if (key === 'teslim') {
      rows.push({ key, label: stage, islem, recordId: protezRecordId, teslim: true, required: true });
      continue;
    }
    const hit = findAnamnez(key);
    rows.push({ key, label: stage, islem: hit?.islem || islem, recordId: hit?.recordId || '', teslim: false, required: false });
  }
  return rows;
}

/** "Malzeme — Aşama" kaydının malzeme aşamaları içindeki sırası (0'dan); çözülemezse -1. */
export function protezAsamaSirasi(islem) {
  const [matRaw, stageRaw = ''] = String(islem || '').split(' — ');
  const mat = getMaterialDef(matRaw);
  const key = stageKeyOf(stageRaw);
  if (!mat || !key) return -1;
  return mat.stages.findIndex((s) => stageKeyOf(s) === key);
}

// Otomatik eklenmeyen (çoğu zaman yapılmayan / ayrı seans olmayan) aşamalar
const OTOMATIK_ATLANAN = new Set(['tirnak', 'gecici', 'mockup', 'kontrol', 'teslim', 'dentin']);

/**
 * Geçmişe dair eksik protez adımları: her vakada kaydı olan en ileri aşamadan önceki, kaydı olmayan aşamalar.
 * Yalnız klinik kayıtlarına bakılır (lab hareketi klinik adım yerine geçmez). Geçici ve mock-up eklenmez.
 * @returns [{ islem, disNo }]
 */
export function protezOnAdimEksikleri(records = []) {
  // Birlikte ilerleyen dişlerin ön adımları kendi malzemesiyle aranır
  const { vakalar } = buildProtezVakalari({ records, birlestir: false });
  const out = [];
  for (const v of vakalar) {
    const mat = getMaterialDef(v.materials[0] || '');
    if (!mat || v.materials.length !== 1) continue;
    const keys = mat.stages.map((s) => stageKeyOf(s));
    const var_ = new Set(v.stageKeys);
    const ulasilan = keys.reduce((max, k, idx) => (var_.has(k) ? idx : max), -1);
    // Diş yazımı: kayıtlar diş yerine "Üst Çene" gibi etiketle girildiyse en ileri adımın yazımı korunur
    const ileri = v.events.find((e) => e.tur === 'klinik' && asamaAnahtari(e.islem) === keys[ulasilan]);
    const etiketli = ileri && bolgeYazimi(ileri.disNo);
    const disNo = v.bolge || etiketli || sortTeethFdi(v.teeth).join(', ');
    // Ölçüsü alınmış implantın başlığı takılmış demektir
    if (mat.aile === 'implant' && ulasilan >= 0 && !var_.has('iyilesme')) out.push({ islem: IYILESME_BASLIGI_ISLEM, disNo });
    mat.stages.forEach((s, idx) => {
      const k = keys[idx];
      if (idx >= ulasilan || !k || OTOMATIK_ATLANAN.has(k) || var_.has(k)) return;
      if (v.yenileme && k === 'preparasyon') return; // yenilemede diş kesimi tekrarlanmaz
      var_.add(k); // aynı anahtarlı iki aşama (ör. iki ölçü değil) tek kez
      out.push({ islem: `${mat.name} — ${s}`, disNo });
    });
  }
  return out;
}

/** Lab protez türünün ailesi. */
export function labTuruAilesi(protezTuru) {
  const t = trLower(protezTuru);
  if (!t) return '';
  if (t.startsWith('implant üstü')) return 'implant';
  if (t === 'sabit protez tamiri') return 'sabit';
  if (t === 'hareketli protez tamiri') return 'hareketli';
  if (t.includes('kron') || t.includes('köprü') || t.includes('veneer') || t.includes('seramik')) return 'sabit';
  if (t.includes('total') || t.includes('parsiyel') || t.includes('gece') || t.includes('protez')) return 'hareketli';
  return '';
}

const isTamirLabTuru = (protezTuru) => /protez tamiri$/i.test(String(protezTuru || '').trim());

function overlaps(a, b) {
  for (const x of a) if (b.has(x)) return true;
  return false;
}

/** İki diş metni ortak diş içeriyor mu; dişi yazılmamış kayıt her dişle eşleşir. */
function disOrtusur(a, b) {
  const x = parseRecordTeeth(a);
  const y = new Set(parseRecordTeeth(b));
  return !x.length || !y.size || x.some((t) => y.has(t));
}

function dayOf(ts) {
  const d = new Date(String(ts || ''));
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function daysBetweenIso(a, b) {
  if (!ISO_RE.test(a || '') || !ISO_RE.test(b || '')) return null;
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

/**
 * Diş yerine çene / bölge yazılmış kayıt ("Tüm Çene (Alt + Üst)", "Üst Çene"): yazımı döner, yoksa ''.
 * Hareketli protezde bu yazım vakada aynen gösterilir; dişlere açılan 32 diş gösterilmez.
 */
export function bolgeYazimi(disNo) {
  const s = String(disNo || '').trim();
  return /çene|bölge/i.test(s) && !/\d{2}\s*(,|$)/.test(s.replace(/\(\d\. bölge\)/gi, '')) ? s : '';
}

const klinikAsamaKey = (e) => (e.tur === 'klinik' ? asamaAnahtari(e.islem) : '');

/**
 * Tarihi belirsiz "labdan geldi" işini denendiği klinik adımın hemen önüne taşır
 * (kaynak gönderiminden önceye düşmez). events sıralı listedir, yerinde değiştirilir.
 */
function gelenleriYerlestir(events) {
  const tasinacak = events.filter((e) => e.tur === 'lab-geldi' && e.tarihBelirsiz);
  for (const g of tasinacak) {
    const hedefler = GELEN_PROVA_ASAMALARI[labIsKey(g.isAdi)] || [];
    const kaynak = events.find((e) => e.labId && e.labId === g.kaynakId);
    const bas = kaynak ? events.indexOf(kaynak) + 1 : 0;
    const hedef = events.find(
      (e, i) =>
        i >= bas &&
        !e.anamnez &&
        hedefler.includes(klinikAsamaKey(e)) &&
        (!e.tarih || !g.siraTarihi || g.siraTarihi <= e.tarih)
    );
    if (!hedef && events.indexOf(g) >= bas) continue;
    events.splice(events.indexOf(g), 1);
    events.splice(hedef ? events.indexOf(hedef) : events.indexOf(kaynak) + 1, 0, g);
  }
}

/**
 * Klinik adımın lab döngüsü: { protezTuru, gidenIsAdi, gelenIsAdi } ya da null (laba iş gitmeyen adım).
 * Glaze'e gönderim burada üretilmez (bkz. eksikLabAdimlariniEkle).
 */
function labDongusu(e) {
  let info = getLabAutomationForProcedure(e.islem);
  if (!info) {
    // Eski aşama adları ("İmplant Üstü Metal Prova") güncel aşama adıyla çözülür
    const [matRaw] = String(e.islem || '').split(' — ');
    const mat = getMaterialDef(matRaw);
    const key = klinikAsamaKey(e);
    const stage = key && mat?.stages.find((s) => stageKeyOf(s) === key);
    if (stage) info = getLabAutomationForProcedure(`${mat.name} — ${stage}`);
  }
  if (!info?.nextStep || labIsKey(info.nextStep) === labIsKey("Glaze'e Gönderim")) return null;
  const gelen = getDefaultExpectsForStep(info.protezTuru, info.nextStep, 0).find((x) => x !== 'Geçici Protez') || '';
  return {
    protezTuru: info.protezTuru,
    gidenIsAdi: info.nextStep,
    gelenIsAdi: gelen.startsWith('Dentin Prova') ? 'Dentin Prova' : gelen,
  };
}

/** Lab kaydının protez türü akışındaki adım sırası (bilinmiyorsa -1). */
function labAdimSirasi(protezTuru, e) {
  const steps = getLabType(protezTuru)?.flow.steps || [];
  const key = labIsKey(e.isAdi);
  if (e.tur === 'lab-gitti') return steps.findIndex((s) => labIsKey(s.name) === key);
  return steps.findIndex((s) =>
    [...(s.expects || []), ...(s.variants || []).flatMap((x) => x.expects)].some((x) => labIsKey(x) === key)
  );
}

/**
 * Lab kaydı olmayan "laba verildi" / "labdan geldi" adımlarını çizelgeye ekler (tarihsiz, eksikLab).
 * İlerlemiş adımda (sonraki aşama / lab hareketi / teslim var) eksik olan iki yön de, son adımda yalnız
 * gönderim gösterilir. Sıra her zaman: klinik(N) → laba verildi → labdan geldi → klinik(N+1).
 * events sıralı listedir, yerinde değiştirilir.
 */
function eksikLabAdimlariniEkle(events, { teslim, labs, desimanteTuru }) {
  const donguler = new Map(); // aynı lab adımının tekrarlanan kayıtlarında son kayıt geçerli
  for (const e of events) {
    if (e.tur !== 'klinik' || e.anamnez || e.birlikteYan) continue; // birlikte yapılan dişin lab işi implantlarınkidir
    const d = labDongusu(e);
    if (!d) continue;
    const key = `${d.protezTuru}|${labIsKey(d.gidenIsAdi)}`;
    donguler.delete(key);
    donguler.set(key, { ...d, klinik: e });
  }
  const liste = [...donguler.values()];
  const gidenler = events.filter((e) => e.tur === 'lab-gitti' || e.tur === 'lab-gidecek');
  const gelenler = events.filter((e) => e.tur === 'lab-geldi' || e.tur === 'lab-bekleniyor');
  const kullanilan = new Set();
  const al = (list, pred) => {
    const hit = list.find((e) => !kullanilan.has(e) && pred(e));
    if (hit) kullanilan.add(hit);
    return hit || null;
  };
  // Önce gönderimler ve onlara bağlı gelenler, sonra bağsız gelenler ada göre (her kayıt tek adıma sayılır)
  for (const d of liste) {
    d.giden = al(gidenler, (e) => labIsKey(e.isAdi) === labIsKey(d.gidenIsAdi));
    if (!d.giden || !d.gelenIsAdi) continue;
    const cocuk = (e) => e.kaynakId === d.giden.labId;
    d.gelen =
      al(gelenler, (e) => cocuk(e) && labIsKey(e.isAdi) === labIsKey(d.gelenIsAdi)) ||
      al(gelenler, (e) => cocuk(e) && e.isAdi !== 'Geçici Protez');
  }
  for (const d of liste) {
    if (d.gelen || !d.gelenIsAdi) continue;
    d.gelen = al(gelenler, (e) => labIsKey(e.isAdi) === labIsKey(d.gelenIsAdi));
  }

  const satir = (yon, d, { disNo, label, ...extra }) => ({
    tur: yon === 'giden' ? 'lab-eksik-gitti' : 'lab-eksik-geldi',
    eksikLab: true,
    tarih: '',
    label: label || (yon === 'giden' ? `Laba verildi: ${d.gidenIsAdi}` : `Labdan geldi: ${d.gelenIsAdi}`),
    gidenIsAdi: d.gidenIsAdi,
    gelenIsAdi: d.gelenIsAdi,
    protezTuru: d.protezTuru,
    defaultLab: getDefaultLab(d.protezTuru),
    lab: labs[0] || '',
    disNo,
    doktorId: d.klinik?.doktorId || '',
    ...extra,
  });
  // Gerçek "gelen" kaydı, eklenen gönderim satırından önce kalmasın (tarihsiz olanlar taşınır)
  const arkasinaAl = (gelen, onceki) => {
    if (!gelen || !gelen.tarihBelirsiz || events.indexOf(gelen) > events.indexOf(onceki)) return;
    events.splice(events.indexOf(gelen), 1);
    events.splice(events.indexOf(onceki) + 1, 0, gelen);
  };

  for (const d of liste) {
    const { klinik, giden, gelen } = d;
    if (giden?.tur === 'lab-gidecek') continue; // gönderim Lab sayfasında sırada bekliyor
    const sira = labAdimSirasi(d.protezTuru, { tur: 'lab-gitti', isAdi: d.gidenIsAdi });
    const ilerledi =
      teslim ||
      gelen?.tur === 'lab-geldi' ||
      events.some((e) => klinikAsamaKey(e) && e.asamaIdx > klinik.asamaIdx && klinik.asamaIdx >= 0) ||
      events.some((e) => (e.tur === 'lab-gitti' || e.tur === 'lab-geldi') && labAdimSirasi(d.protezTuru, e) > sira);
    let gidenSatiri = giden;
    if (!giden) {
      gidenSatiri = satir('giden', d, {
        disNo: gelen?.disNo || klinik.labDisNo,
        protezTuru: gelen?.protezTuru || d.protezTuru,
        label: ilerledi ? '' : `Laba gönderim kaydı yok: ${d.gidenIsAdi}`,
        sadeceGiden: !ilerledi,
        gelenEksik: ilerledi && !gelen && Boolean(d.gelenIsAdi),
        existingGelenId: gelen?.yetim ? gelen.labId : '',
        gelenTarihiBos: Boolean(gelen?.yetim && gelen.tarihBelirsiz),
        gelenIsAdi: gelen?.isAdi || d.gelenIsAdi,
      });
      events.splice(events.indexOf(klinik) + 1, 0, gidenSatiri);
      arkasinaAl(gelen, gidenSatiri);
    }
    if (!gelen && ilerledi && d.gelenIsAdi) {
      const yer = Math.max(events.indexOf(gidenSatiri), events.indexOf(klinik)) + 1;
      events.splice(
        yer,
        0,
        satir('gelen', d, {
          disNo: giden?.disNo || klinik.labDisNo,
          protezTuru: giden?.protezTuru || d.protezTuru,
          gidenEksik: !giden,
          existingGidenId: giden?.labId || '',
        })
      );
    }
  }

  // Desimante (abutment ile çıkan) protez her zaman laba gider. Diş bazında izlenir: vakadaki başka
  // dişlerin ilerlemesi bu dişin abutment ayırmasını ilerletmez.
  const desimanteler = events.filter(
    (e) => e.tur === 'sonrasi' && !e.anamnez && getLabAutomationForProcedure(e.islem)?.isDesimante
  );
  for (const e of desimanteler) {
    const d = {
      protezTuru: desimanteTuru,
      gidenIsAdi: ABUTMENT_AYIRMA_STEP_NAME,
      gelenIsAdi: AYRILMIS_PROTEZ_ITEM,
      klinik: e,
    };
    const ayniDis = (isAdi) => (x) => x.isAdi === isAdi && disOrtusur(x.disNo, e.disNo);
    const giden = al(gidenler, ayniDis(d.gidenIsAdi));
    const gelen = al(gelenler, ayniDis(d.gelenIsAdi));
    if (giden?.tur === 'lab-gidecek') continue;
    const ilerledi =
      teslim ||
      gelen?.tur === 'lab-geldi' ||
      events
        .slice(events.indexOf(e) + 1)
        .some(
          (o) =>
            ['klinik', 'sonrasi', 'lab-gitti', 'lab-geldi'].includes(o.tur) &&
            !o.anamnez &&
            o.tarih &&
            !isAbutmentAyirmaItem(o.isAdi) &&
            disOrtusur(o.disNo, e.disNo)
        );
    let gidenSatiri = giden;
    if (!giden) {
      gidenSatiri = satir('giden', d, {
        disNo: e.disNo,
        defaultLab: 'Osman Abi',
        label: ilerledi ? '' : `Laba gönderim kaydı yok: ${d.gidenIsAdi}`,
        sadeceGiden: !ilerledi,
        gelenEksik: ilerledi && !gelen,
        existingGelenId: gelen?.yetim ? gelen.labId : '',
        gelenTarihiBos: Boolean(gelen?.yetim && gelen.tarihBelirsiz),
      });
      events.splice(events.indexOf(e) + 1, 0, gidenSatiri);
      arkasinaAl(gelen, gidenSatiri);
    }
    if (!gelen && ilerledi) {
      events.splice(
        Math.max(events.indexOf(gidenSatiri), events.indexOf(e)) + 1,
        0,
        satir('gelen', d, {
          disNo: e.disNo,
          defaultLab: 'Osman Abi',
          gidenEksik: !giden,
          existingGidenId: giden?.labId || '',
        })
      );
    }
  }

  // Glaze'e gönderim yalnız glaze'siz dentin gelmiş ve ardından glaze / teslim yapılmışsa eksik sayılır
  const glazesiz = events.find((e) => e.tur === 'lab-geldi' && trLower(e.isAdi).includes('glazesiz'));
  if (!glazesiz) return;
  const glazeGelen = events.find((e) => e.tur === 'lab-geldi' && trLower(e.isAdi) === "glaze'li protez") || null;
  if (!teslim && !glazeGelen && !events.some((e) => !e.anamnez && klinikAsamaKey(e) === 'teslim')) return;
  const d = { protezTuru: glazesiz.protezTuru, gidenIsAdi: "Glaze'e Gönderim", gelenIsAdi: "Glaze'li Protez" };
  let giden = events.find((e) => (e.tur === 'lab-gitti' || e.tur === 'lab-gidecek') && labIsKey(e.isAdi) === labIsKey(d.gidenIsAdi));
  if (giden && (giden.tur === 'lab-gidecek' || glazeGelen)) return;
  if (!giden && events.some((e) => e.tur === 'lab-bekleniyor' && labIsKey(e.isAdi) === labIsKey(d.gelenIsAdi))) return;
  const dentin = events.filter((e) => !e.anamnez && klinikAsamaKey(e) === 'dentin').at(-1);
  if (!giden) {
    const onceki = Math.max(events.indexOf(glazesiz), dentin ? events.indexOf(dentin) : -1);
    giden = satir('giden', d, {
      disNo: glazeGelen?.disNo || glazesiz.disNo,
      gelenEksik: !glazeGelen,
      existingGelenId: glazeGelen?.yetim ? glazeGelen.labId : '',
      gelenTarihiBos: Boolean(glazeGelen?.yetim && glazeGelen.tarihBelirsiz),
    });
    events.splice(onceki + 1, 0, giden);
    arkasinaAl(glazeGelen, giden);
  }
  if (!glazeGelen) {
    events.splice(
      events.indexOf(giden) + 1,
      0,
      satir('gelen', d, {
        disNo: giden.disNo,
        gidenEksik: Boolean(giden.eksikLab),
        existingGidenId: giden.labId || '',
      })
    );
  }
}

// Sıralama anahtarı: tarihsiz olaylar en başta (anamnez / belirsiz), sonra tarih + giriş sırası.
const sortKey = (e) => `${e.tarih && ISO_RE.test(e.tarih) ? e.tarih : '0000-00-00'}|${e.sira || ''}`;

/**
 * Bir hastanın protez vakalarını çıkarır.
 * @param records  mapRecordRow biçiminde kayıtlar (hastanın tümü)
 * @param labItems mapLabRow biçiminde lab kayıtları (hastanın tümü)
 * @param appointments mapAppointmentRow biçiminde randevular (isteğe bağlı; planlı adımlar için)
 * @param today    YYYY-MM-DD
 * @param birlestir false: "[Birlikte: …]" etiketleri yok sayılır, her aile kendi vakasında kalır
 * @returns { vakalar, mevcutProtezler, anamnezKayitlari }
 */
export function buildProtezVakalari({ records = [], labItems = [], appointments = [], today = '', birlestir = true } = {}) {
  const recs = (records || [])
    .map((r) => {
      const cls = classifyProtezIslem(r.islem);
      if (!cls) return null;
      const meta = parseNoteMetadata(r.not);
      const tarihBelirsiz = meta.isTarihBelirsiz || !ISO_RE.test(r.tarih || '');
      return {
        rec: r,
        cls,
        teeth: new Set(parseRecordTeeth(r.disNo)),
        bolge: bolgeYazimi(r.disNo),
        destek: parseDestekDisler(r.not),
        birlikte: birlestir ? parseBirlikteDisler(r.not) : [],
        bitis: parseProtezBitis(r.not),
        anamnez: meta.isAnamnez,
        tarih: tarihBelirsiz ? '' : r.tarih,
        sira: r.olusturmaZamani || '',
      };
    })
    .filter(Boolean)
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)));

  // Protez abutment ile çıktıktan sonra takılan iyileşme başlığı yeni protezin ilk adımı değildir: soket
  // kapanmasın diye konur, aynı protez geri takılır. "Sonrası" olayı sayılır.
  const protezDisarida = (x) => {
    const son = recs
      .filter((o) => {
        if (!o.tarih || o.anamnez || o.tarih > x.tarih || o.cls.aile !== 'implant' || !overlaps(o.teeth, x.teeth)) return false;
        return (o.cls.kind === 'sonrasi' && trLower(o.rec.islem).includes('simantasyonu')) || o.cls.stageKey === 'teslim';
      })
      .at(-1);
    return Boolean(son) && trLower(son.rec.islem).includes('desimantasyon');
  };
  for (const x of recs) {
    if (x.cls.kind === 'asama' && x.cls.aile === 'implant' && x.cls.stageKey === 'iyilesme' && x.tarih && !x.anamnez && protezDisarida(x)) {
      x.cls = { ...x.cls, kind: 'sonrasi' };
    }
  }

  const vakalar = [];
  const newVaka = (aile, material, teeth) => {
    const v = {
      id: '',
      aile,
      aileler: new Set([aile]),
      materials: new Set(material ? [material] : []),
      birlikteTeeth: new Set(), // implantlarla birlikte yapılan kesilmiş dişler (teeth içinde de bulunur)
      birlikteMaterials: new Set(),
      labTurleri: new Set(),
      labs: new Set(),
      teeth: new Set(teeth),
      bolgeler: new Set(),
      destek: new Set(),
      bitis: null, // serbest sonlu protezin bitiş dişi (kayıtlardaki en son [Bitiş: …] etiketi)
      disliKayit: false,
      deliveredTeeth: new Set(),
      teslimTarihi: '',
      teslim: false,
      onarim: false,
      events: [],
      sonrasi: [],
      stageKeys: new Set(),
      cerrahiIds: new Set(),
    };
    vakalar.push(v);
    return v;
  };
  // Aynı aile + diş örtüşmesi. Dişsiz kayıtlar (ör. total protez "üst çene" yazılmamış) aynı malzemeyle eşleşir.
  const matches = (v, aile, teeth, material) => {
    if (!v.aileler.has(aile)) return false;
    if (teeth.size === 0 || v.teeth.size === 0) return !material || v.materials.has(material) || v.materials.size === 0;
    return overlaps(teeth, v.teeth);
  };
  const findOpen = (aile, teeth, material) => vakalar.find((v) => !v.teslim && matches(v, aile, teeth, material));
  const findDelivered = (aile, teeth, tarih) => {
    const list = vakalar.filter(
      (v) =>
        v.teslim &&
        (aile === '*' || v.aileler.has(aile)) &&
        (teeth.size === 0 ? false : overlaps(teeth, v.teeth)) &&
        (!tarih || !v.teslimTarihi || v.teslimTarihi <= tarih)
    );
    return list.sort((a, b) => (b.teslimTarihi || '').localeCompare(a.teslimTarihi || ''))[0] || null;
  };

  const recordEvent = (x, extra = {}) => ({
    tur: 'klinik',
    tarih: x.tarih,
    sira: x.sira,
    label: x.cls.stage || x.rec.islem,
    islem: x.rec.islem,
    recordId: x.rec.id,
    disNo: x.rec.disNo,
    labDisNo: getLabDisNo(x.rec.islem, x.rec.disNo, birlestir ? x.rec.not : ''),
    anamnez: x.anamnez,
    teslimDurumu: x.rec.teslimDurumu || '',
    doktorId: x.rec.doktorId || '',
    ...extra,
  });

  const cerrahiler = [];
  const anamnezBekleyen = []; // vakaya bağlanmayı bekleyen anamnez aşama kayıtları
  const butunler = [];

  // 1) Gerçek (anamnez olmayan) aşama kayıtları vakaları kurar. Önce tarihliler; tarihi belirsiz adımlar
  // sonra, o aşaması eksik olan aynı malzeme + diş vakasına (devam eden öncelikli) bağlanır.
  const tarihsizAsamalar = [];
  const yerlestir = (x) => {
    const { cls } = x;
    let v = null;
    if (!x.tarih) {
      const adaylar = vakalar.filter(
        (c) => matches(c, cls.aile, x.teeth, cls.material) && (!cls.stageKey || !c.stageKeys.has(cls.stageKey))
      );
      v = adaylar.find((c) => !c.teslim) || adaylar.at(-1) || null;
    }
    if (!v) v = findOpen(cls.aile, x.teeth, cls.material);
    if (!v) v = newVaka(cls.aile, cls.material, x.teeth);
    x.vaka = v;
    if (cls.material) v.materials.add(cls.material);
    x.teeth.forEach((t) => v.teeth.add(t));
    x.destek.forEach((t) => v.destek.add(t));
    if (x.bitis) v.bitis = x.bitis;
    // Tırnak yuvası destek dişlere açılır: dişleri destek sayılır, vakanın çene yazımını bozmaz
    if (cls.stageKey === 'tirnak') x.teeth.forEach((t) => v.destek.add(t));
    else if (x.bolge) v.bolgeler.add(x.bolge);
    else if (x.teeth.size) v.disliKayit = true;
    if (cls.stageKey) v.stageKeys.add(cls.stageKey);
    const isDelivery = cls.stageKey === 'teslim' && !trLower(x.rec.teslimDurumu).startsWith('teslim edilmedi');
    v.events.push(recordEvent(x, { teslimAdimi: isDelivery }));
    if (isDelivery) {
      (x.teeth.size ? x.teeth : v.teeth).forEach((t) => v.deliveredTeeth.add(t));
      if (x.tarih && (!v.teslimTarihi || x.tarih > v.teslimTarihi)) v.teslimTarihi = x.tarih;
      if ([...v.teeth].every((t) => v.deliveredTeeth.has(t))) v.teslim = true;
    }
  };
  for (const x of recs) {
    const { cls } = x;
    if (cls.kind === 'cerrahi') {
      cerrahiler.push(x);
      continue;
    }
    if (cls.kind === 'butun') {
      butunler.push(x);
      continue;
    }
    if (cls.kind === 'sonrasi') continue; // 3. adımda
    if (x.anamnez) {
      anamnezBekleyen.push(x);
      continue;
    }
    if (!x.tarih) tarihsizAsamalar.push(x);
    else yerlestir(x);
  }
  tarihsizAsamalar.forEach(yerlestir);

  // 2) Lab hareketleri: giden işler aile + diş + zamana göre vakaya bağlanır, gelenler kaynaklarını izler.
  // Kaynağı olmayan (girilmemiş / silinmiş) gelen işler de giden gibi kendi bilgisiyle bağlanır.
  const labList = (labItems || []).filter(Boolean);
  const labById = new Map(labList.map((i) => [i.id, i]));
  const labVaka = new Map();
  const gidenler = labList
    .filter((i) => i.yon === 'giden')
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const labDayOf = (i) => (i.durum === 'bekleniyor' && ISO_RE.test(i.tarih || '') ? i.tarih : dayOf(i.createdAt));
  const yetimMi = (i) => i.yon === 'gelen' && !labById.has(i.kaynakId);
  const yetimler = labList.filter(yetimMi).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  // Tek lab işi birden çok vakanın dişini kapsıyorsa (ör. farklı simanla ayrı girilen dişler) bunlar tek vakadır
  const vakalariBirlestir = (ana, diger) => {
    for (const alan of ['teeth', 'deliveredTeeth', 'materials', 'aileler', 'birlikteTeeth', 'birlikteMaterials', 'labTurleri', 'labs', 'stageKeys', 'destek', 'bolgeler', 'cerrahiIds']) {
      diger[alan].forEach((x) => ana[alan].add(x));
    }
    ana.events.push(...diger.events);
    ana.sonrasi.push(...diger.sonrasi);
    ana.disliKayit = ana.disliKayit || diger.disliKayit;
    ana.bitis = ana.bitis || diger.bitis;
    if (diger.teslimTarihi > ana.teslimTarihi) ana.teslimTarihi = diger.teslimTarihi;
    ana.teslim = [...ana.teeth].every((t) => ana.deliveredTeeth.has(t));
    vakalar.splice(vakalar.indexOf(diger), 1);
    for (const bag of labVaka.values()) if (bag.v === diger) bag.v = ana;
    for (const r of recs) if (r.vaka === diger) r.vaka = ana;
  };
  // Birlikte ilerleyen iş: kesilmiş dişin vakası implant vakasına katılır (adım takibi implantlarınkidir)
  const birlikteKat = (ana, yan) => {
    yan.birlikteTeeth = new Set(yan.teeth);
    yan.birlikteMaterials = yan.materials;
    yan.materials = new Set();
    yan.stageKeys = new Set();
    yan.events.forEach((e) => (e.birlikteYan = true));
    vakalariBirlestir(ana, yan);
  };
  const etiketliler = recs.filter((x) => x.vaka && x.birlikte.length > 0);
  const implantKayitlari = etiketliler.filter((x) => x.cls.aile === 'implant');
  const karsilikli = (x, y) =>
    y.cls.aile === 'sabit' && overlaps(x.birlikte, y.teeth) && overlaps(y.birlikte, x.teeth);
  const uzaklik = (x, y) => (x.tarih && y.tarih ? Math.abs(daysBetweenIso(x.tarih, y.tarih)) : 99999);
  for (const x of implantKayitlari) {
    // Aynı dişlere yıllar sonra yeniden yapılan iş karışmasın: en yakın tarihli karşılık
    const [y] = etiketliler.filter((o) => karsilikli(x, o)).sort((a, b) => uzaklik(x, a) - uzaklik(x, b));
    if (y && y.vaka !== x.vaka && y.vaka.aile === 'sabit') birlikteKat(x.vaka, y.vaka);
  }
  // Kesilmiş dişin karşılık kaydı henüz yoksa (1. ölçü) açık vakası, o da yoksa yalnız dişi katılır
  for (const x of implantKayitlari) {
    const v = x.vaka;
    for (const t of x.birlikte) {
      if (v.teeth.has(t)) continue;
      const yan = vakalar
        .filter((c) => c.aile === 'sabit' && c.teeth.has(t) && (!c.teslim || (x.tarih && c.teslimTarihi >= x.tarih)))
        .sort((a, b) => (a.teslimTarihi || '9999').localeCompare(b.teslimTarihi || '9999'))[0];
      if (yan) birlikteKat(v, yan);
      else {
        v.aileler.add('sabit');
        v.teeth.add(t);
        v.birlikteTeeth.add(t);
        v.teslim = false;
      }
    }
  }
  for (const g of [...gidenler, ...yetimler]) {
    const aile = labTuruAilesi(g.protezTuru);
    if (!aile) continue;
    const teeth = new Set(parseRecordTeeth(g.disNo));
    const gun = g.yon === 'gelen' ? (ISO_RE.test(g.tarih || '') ? g.tarih : dayOf(g.createdAt)) : labDayOf(g);
    if (isTamirLabTuru(g.protezTuru)) {
      // "Sabit Protez Tamiri" hem diş destekli hem implant üstü sabit protezi kapsar
      const v = findDelivered(aile, teeth, gun) || (aile === 'sabit' ? findDelivered('implant', teeth, gun) : null);
      if (v) labVaka.set(g.id, { v, sonrasi: true });
      continue;
    }
    // Teslim sonrası yeniden glaze, revizyon veya abutment ayırma yeni protez değildir:
    // aynı dişte açık vaka yoksa teslim edilmiş vakanın sonrasına yazılır
    const isAdiLower = trLower(g.isAdi);
    const isPostDeliveryLab =
      isAdiLower === "glaze'e gönderim" ||
      (yetimMi(g) && isAdiLower === "glaze'li protez") ||
      isAdiLower === trLower(REVIZYON_STEP_NAME) ||
      isAbutmentAyirmaItem(g.isAdi);
    if (isPostDeliveryLab && !findOpen(aile, teeth, '')) {
      const teslimli = findDelivered(aile, teeth, gun);
      if (teslimli) {
        labVaka.set(g.id, { v: teslimli, sonrasi: true });
        continue;
      }
    }
    // Açık vaka; yoksa bu tarihten sonra teslim edilmiş vaka (geçmişe dönük girilmiş teslim); yoksa yeni (yalnız lab) vaka.
    const adaylar = [
      ...vakalar.filter((c) => !c.teslim && matches(c, aile, teeth, '')),
      ...vakalar.filter(
        (c) => c.teslim && matches(c, aile, teeth, '') && (!c.teslimTarihi || !gun || c.teslimTarihi >= gun)
      ),
    ];
    const v = adaylar[0] || newVaka(aile, '', teeth);
    // Yalnız dişi gerçekten örtüşenler birleşir (dişsiz kayıt veya teslim tarihi belirsiz eski vaka birleştirilmez)
    if (overlaps(teeth, v.teeth)) {
      adaylar
        .slice(1)
        .filter((c) => overlaps(teeth, c.teeth) && (!c.teslim || Boolean(c.teslimTarihi)))
        .forEach((c) => vakalariBirlestir(v, c));
    }
    teeth.forEach((t) => v.teeth.add(t));
    labVaka.set(g.id, { v, sonrasi: false });
  }

  for (const i of labList) {
    const src = i.yon === 'gelen' && !yetimMi(i) ? labById.get(i.kaynakId) : i;
    const bag = src ? labVaka.get(src.id) : null;
    if (!bag) continue;
    const { v, sonrasi } = bag;
    if (i.protezTuru && !isTamirLabTuru(i.protezTuru)) v.labTurleri.add(i.protezTuru);
    if (i.lab) v.labs.add(i.lab);
    const belirsiz = !ISO_RE.test(i.tarih || '');
    let tur;
    let label;
    if (i.yon === 'giden') {
      tur = i.durum === 'gitti' ? 'lab-gitti' : 'lab-gidecek';
      label = i.durum === 'gitti' ? `Laba verildi: ${i.isAdi}` : `Laba gönderim bekliyor: ${i.isAdi}`;
      // "Abutment Ayırma" 2. ölçü değildir
      const k = isAbutmentAyirmaItem(i.isAdi) ? '' : stageKeyOf(i.isAdi);
      if (k && !sonrasi) v.stageKeys.add(k);
    } else {
      tur = i.durum === 'geldi' ? 'lab-geldi' : 'lab-bekleniyor';
      label = i.durum === 'geldi' ? `Labdan geldi: ${i.isAdi}` : `Labdan bekleniyor: ${i.isAdi}`;
    }
    const labGun =
      i.yon === 'gelen' && i.durum === 'geldi' && !belirsiz && src !== i && ISO_RE.test(src.tarih || '')
        ? daysBetweenIso(src.tarih, i.tarih)
        : null;
    const ev = {
      tur,
      tarih: i.durum === 'bekleniyor' && i.yon === 'gelen' ? '' : belirsiz ? '' : i.tarih,
      tarihBelirsiz: belirsiz && !(i.durum === 'bekleniyor' && i.yon === 'gelen'),
      bekliyor: i.durum === 'bekleniyor',
      sira: i.createdAt || '',
      label,
      lab: i.lab,
      labId: i.id,
      disNo: i.disNo,
      labdaGun: labGun,
      isAdi: i.isAdi,
      protezTuru: i.protezTuru,
      kaynakId: i.kaynakId,
      yetim: yetimMi(i),
    };
    // Tarihsiz lab olayları: bekleyenler en sonda; veriliş tarihi belirsiz iş, gelişinden önce
    // (yoksa giriş gününde) durur.
    if (!ev.tarih) {
      if (tur === 'lab-bekleniyor') ev.siraTarihi = '9999-12-31';
      else {
        const gelis = labList
          .filter((c) => c.kaynakId === i.id && ISO_RE.test(c.tarih || ''))
          .map((c) => c.tarih)
          .sort()[0];
        const giris = dayOf(i.createdAt);
        ev.siraTarihi = gelis && (!giris || gelis <= giris) ? gelis : giris;
      }
    }
    (sonrasi ? v.sonrasi : v.events).push(ev);
  }

  // 3) Cerrahi: dişleri örtüşen implant vakalarının başına (birden çok vakada görünebilir)
  for (const c of cerrahiler) {
    let bagli = false;
    for (const v of vakalar) {
      if (v.aile !== 'implant' || !overlaps(c.teeth, v.teeth)) continue;
      // İlk protez (cerrahi dışı) adımına göre kıyasla; önceki cerrahiler sonraki cerrahiyi elemesin
      const ilk = v.events
        .filter((e) => e.tur !== 'cerrahi')
        .map((e) => e.tarih)
        .filter(Boolean)
        .sort()[0] || '';
      if (c.tarih && ilk && c.tarih > ilk) continue;
      v.events.push(recordEvent(c, { tur: 'cerrahi', label: c.rec.islem }));
      v.cerrahiIds.add(c.rec.id);
      bagli = true;
    }
    // Klinikte atılmış, henüz protez adımı olmayan implant: vaka implantla başlar (iyileşme dönemi)
    if (!bagli && !c.anamnez) {
      const v = newVaka('implant', '', c.teeth);
      v.events.push(recordEvent(c, { tur: 'cerrahi', label: c.rec.islem }));
      v.cerrahiIds.add(c.rec.id);
      bagli = true;
    }
    c.bagli = bagli;
  }

  // 4) Anamnez aşama kayıtları (iyileşme başlığı, ölçü vb.) örtüşen vakaya
  for (const x of anamnezBekleyen) {
    const v =
      vakalar.find((c) => matches(c, x.cls.aile, x.teeth, x.cls.material) && !c.teslim) ||
      vakalar.find((c) => matches(c, x.cls.aile, x.teeth, x.cls.material));
    if (!v) continue;
    const birlikteYan = x.cls.aile !== v.aile;
    if (birlikteYan) v.birlikteMaterials.add(x.cls.material);
    else if (x.cls.stageKey) v.stageKeys.add(x.cls.stageKey);
    x.destek.forEach((t) => v.destek.add(t));
    if (x.bitis && !v.bitis) v.bitis = x.bitis;
    v.events.push(recordEvent(x, { birlikteYan }));
    x.bagli = true;
  }

  // Yapımına ait hiçbir adımı olmayan, yalnız abutmentı ayrılmak için laba giden protez
  for (const v of vakalar) {
    const isler = v.events.filter((e) => !e.anamnez && e.tur !== 'cerrahi');
    v.onarim = !v.teslim && isler.length > 0 && isler.every((e) => isAbutmentAyirmaItem(e.isAdi));
  }
  // Ayrılan protez geri takıldı mı: takılamadıysa ya da sonradan yeniden laba gittiyse iş sürer
  const onarimBitti = (v, x) =>
    trLower(x.rec.islem).includes('resimantasyonu') &&
    !trLower(x.rec.teslimDurumu).startsWith('teslim edilmedi') &&
    v.events.every((e) => !e.labId || !x.tarih || (e.tarih || e.siraTarihi || '') <= x.tarih);

  // 5) Teslim sonrası olaylar (kontrol, resimantasyon, tamir, söküm)
  for (const x of recs.filter((r) => r.cls.kind === 'sonrasi')) {
    // İmplant üstü desimantasyon / resimantasyon, henüz kapanmamış (ör. kısmi teslim) vakanın dişinde de
    // yapılabilir; yalnız dişi gerçekten örtüşen açık vakaya bağlanır.
    const simantasyon = x.cls.aile === 'implant' && trLower(x.rec.islem).includes('simantasyonu');
    const v =
      findDelivered(x.cls.aile, x.teeth, x.tarih) ||
      (x.cls.material || x.cls.stageKey === 'iyilesme' ? findOpen(x.cls.aile, x.teeth, x.cls.material) : null) ||
      (simantasyon
        ? vakalar.find((c) => !c.teslim && c.aile === 'implant' && (overlaps(x.teeth, c.teeth) || (c.onarim && !c.teeth.size)))
        : null);
    if (!v) continue;
    const ev = recordEvent(x, { tur: 'sonrasi', label: x.cls.label || x.cls.stage || x.rec.islem });
    if (v.teslim) v.sonrasi.push(ev);
    else v.events.push(ev);
    if (v.onarim && !v.teslim && simantasyon) {
      x.teeth.forEach((t) => v.teeth.add(t));
      if (onarimBitti(v, x)) {
        (x.teeth.size ? x.teeth : v.teeth).forEach((t) => v.deliveredTeeth.add(t));
        v.teslimTarihi = x.tarih;
        v.teslim = [...v.teeth].every((t) => v.deliveredTeeth.has(t));
      }
    }
    if (x.cls.sokum && v.teslim) v.sokuldu = x.tarih || true;
  }

  // 6) Planlı randevular: devam eden vakanın sıradaki adımı
  const todayIso = ISO_RE.test(today) ? today : dayOf(new Date().toISOString());
  for (const a of appointments || []) {
    if (String(a.durum || '') !== 'Planlandı' || !a.tarih || a.tarih < todayIso) continue;
    const cls = classifyProtezIslem(a.islem);
    if (!cls || cls.kind !== 'asama') continue;
    const teeth = new Set(parseRecordTeeth(a.disNo));
    const v = findOpen(cls.aile, teeth, cls.material);
    if (!v) continue;
    v.events.push({
      tur: 'planli',
      tarih: a.tarih,
      saat: a.baslangicSaati || '',
      sira: `~${a.baslangicSaati || ''}`,
      label: `Planlı randevu: ${cls.stage}`,
      appointmentId: a.id,
      disNo: a.disNo,
    });
  }

  // 7) Toparla: sırala, gün farkları, eksik adımlar, başlık
  const out = vakalar
    .filter((v) => v.events.length > 0)
    .map((v) => {
      // Tarihi belirsiz klinik aşama, aşama sırasına göre tarihli adımların arasına yerleşir
      const matDef0 = getMaterialDef([...v.materials].filter(Boolean)[0] || '');
      const stageKeys0 = matDef0 ? matDef0.stages.map((s) => stageKeyOf(s)) : [];
      // İmplant cerrahisi 0, iyileşme başlığı 0.5, klinik protez aşamaları 1..N
      const asamaSirasi = (e) => {
        if (e.tur === 'cerrahi') return 0;
        if (e.tur !== 'klinik' || !e.islem) return -1;
        const key = asamaAnahtari(e.islem);
        if (key === 'iyilesme') return 0.5;
        const idx = stageKeys0.indexOf(key);
        return idx >= 0 ? idx + 1 : -1;
      };
      // Tarihi belirsiz klinik adımların konumu: lab kayıtları klinik aşama sırasının önüne / arkasına konur
      // (gelen iş hedef aşamadan hemen önce, giden iş ilgili aşamadan hemen sonra)
      const siraAsamaSirasi = (e) => {
        if (e.tur === 'cerrahi' || e.tur === 'klinik') return asamaSirasi(e);
        if (e.tur === 'lab-gitti' || e.tur === 'lab-gidecek') {
          if (labIsKey(e.isAdi) === labIsKey("Glaze'e Gönderim")) {
            const dentin = stageKeys0.indexOf('dentin');
            if (dentin >= 0) return dentin + 1.5;
            const teslim = stageKeys0.indexOf('teslim');
            return teslim >= 0 ? teslim + 0.3 : -1;
          }
          const idx = stageKeys0.indexOf(stageKeyOf(e.isAdi));
          return idx >= 0 ? idx + 1.5 : -1;
        }
        if (e.tur === 'lab-geldi' || e.tur === 'lab-bekleniyor') {
          const hedef = (GELEN_PROVA_ASAMALARI[labIsKey(e.isAdi)] || []).find((k) => stageKeys0.includes(k));
          const idx = stageKeys0.indexOf(hedef || stageKeyOf(e.isAdi));
          return idx >= 0 ? idx + 0.5 : -1;
        }
        return -1;
      };
      const kopya = v.events.map((e) => ({ ...e, asamaIdx: asamaSirasi(e), siraAsamaIdx: siraAsamaSirasi(e) }));
      for (const e of kopya) {
        if (e.tarih || e.siraTarihi || e.asamaIdx < 0) continue;
        const once = kopya.filter((o) => o.tarih && o.siraAsamaIdx >= 0 && o.siraAsamaIdx < e.siraAsamaIdx).map((o) => o.tarih).sort().at(-1);
        const sonra = kopya.filter((o) => o.tarih && o.siraAsamaIdx > e.siraAsamaIdx).map((o) => o.tarih).sort()[0];
        // Önceki aşama varsa onun tarihinde (aşama sırasıyla arkasında), yoksa sonrakinin önünde
        if (once || sonra) e.siraTarihi = once || sonra;
      }
      const events = kopya
        .sort((a, b) => {
          const ka = a.tarih || a.siraTarihi || '0000-00-00';
          const kb = b.tarih || b.siraTarihi || '0000-00-00';
          if (ka !== kb) return ka.localeCompare(kb);
          // Tarihi belirsiz adım varsa aşama sırası (lab kayıtları dahil) belirler
          if ((!a.tarih || !b.tarih) && a.siraAsamaIdx >= 0 && b.siraAsamaIdx >= 0 && a.siraAsamaIdx !== b.siraAsamaIdx) {
            return a.siraAsamaIdx - b.siraAsamaIdx;
          }
          // Veriliş tarihi belirsiz iş, aynı gün gelişinden önce
          const ra = a.tur === 'lab-gitti' && a.tarihBelirsiz ? -1 : TUR_SIRA[a.tur] ?? 5;
          const rb = b.tur === 'lab-gitti' && b.tarihBelirsiz ? -1 : TUR_SIRA[b.tur] ?? 5;
          if (ra !== rb) return ra - rb;
          if (a.asamaIdx >= 0 && b.asamaIdx >= 0 && a.asamaIdx !== b.asamaIdx) return a.asamaIdx - b.asamaIdx;
          return String(a.sira || '').localeCompare(String(b.sira || ''));
        });
      for (const e of events) delete e.siraAsamaIdx;
      gelenleriYerlestir(events);
      // İmplant malzeme adları lab türü adlarıyla aynıdır
      const desimanteTuru =
        [...v.labTurleri][0] || (matDef0 && getLabType(matDef0.name) ? matDef0.name : 'İmplant Üstü Porselen');
      eksikLabAdimlariniEkle(events, { teslim: v.teslim, labs: [...v.labs], desimanteTuru });
      let prev = '';
      for (const e of events) {
        if (e.tarih && e.tur !== 'planli') {
          e.oncekindenGun = prev ? daysBetweenIso(prev, e.tarih) : null;
          prev = e.tarih;
        }
      }
      const sonrasi = v.sonrasi.sort((a, b) =>
        `${a.tarih || a.siraTarihi || ''}|${a.sira}`.localeCompare(`${b.tarih || b.siraTarihi || ''}|${b.sira}`)
      );
      const material = [...v.materials].filter(Boolean)[0] || [...v.labTurleri][0] || '';
      const matDef = getMaterialDef(material);
      const datedKlinik = events.filter((e) => e.tarih && e.tur !== 'planli');
      const baslangic = datedKlinik[0]?.tarih || '';

      // Sabit protez yenilemesi: tüm dişler daha önce sabit protezle kaplanmışsa diş kesimi tekrarlanmaz
      let yenileme = false;
      if (v.aile === 'sabit' && v.teeth.size > 0) {
        const oncekiSabitDisler = new Set();
        for (const o of vakalar) {
          if (o !== v && o.aileler.has('sabit') && o.teslim && (!baslangic || !o.teslimTarihi || o.teslimTarihi <= baslangic)) {
            (o.aile === 'sabit' ? o.teeth : o.birlikteTeeth).forEach((t) => oncekiSabitDisler.add(t));
          }
        }
        for (const b of butunler) {
          if (b.cls.aile === 'sabit') b.teeth.forEach((t) => oncekiSabitDisler.add(t));
        }
        yenileme = [...v.teeth].every((t) => oncekiSabitDisler.has(t));
      }

      // Eksik adım: devam eden vakada, ulaşılan en ileri aşamadan önceki zorunlu klinik aşamalar
      let eksikAdimlar = [];
      if (!v.teslim && !v.onarim && matDef) {
        const keys = matDef.stages.map((s) => stageKeyOf(s));
        const reached = keys.reduce((max, k, idx) => (v.stageKeys.has(k) ? idx : max), -1);
        eksikAdimlar = matDef.stages
          .map((s, idx) => ({ stage: s, key: keys[idx], idx }))
          .filter((s) => s.idx < reached && s.key && !OPTIONAL_STAGE_KEYS.has(s.key) && !v.stageKeys.has(s.key) && !(yenileme && s.key === 'preparasyon'))
          .map((s) => ({ islem: `${matDef.name} — ${s.stage}`, stage: s.stage }));
        if (v.aile === 'implant' && v.cerrahiIds.size === 0) {
          eksikAdimlar.unshift({ islem: 'İmplant Yerleştirme', stage: 'İmplant Yerleştirme' });
        }
      }
      // Sonradan eklenebilecek adımlar (devam eden ya da teslim edilmiş her vakada): kaydı olmayan aşamalar
      const eklenebilirAdimlar = [];
      if (matDef && !v.onarim) {
        const eksikSet = new Set(eksikAdimlar.map((m) => m.islem));
        if (v.aile === 'implant' && v.cerrahiIds.size === 0) {
          eklenebilirAdimlar.push({ islem: 'İmplant Yerleştirme', stage: 'İmplant Yerleştirme', eksik: eksikSet.has('İmplant Yerleştirme') });
        }
        // Devam eden vakada yalnız ulaşılan en ileri aşamadan öncekiler (ileri aşamalar normal akışla girilir)
        const keys = matDef.stages.map((s) => stageKeyOf(s));
        const reached = keys.reduce((max, k, idx) => (v.stageKeys.has(k) ? idx : max), -1);
        if (v.aile === 'implant' && !v.stageKeys.has('iyilesme') && (v.teslim || reached >= 0)) {
          eklenebilirAdimlar.push({ islem: IYILESME_BASLIGI_ISLEM, stage: IYILESME_BASLIGI_ISLEM, eksik: false, teslim: false });
        }
        for (const [idx, s] of matDef.stages.entries()) {
          const k = keys[idx];
          if (k === 'kontrol' || v.stageKeys.has(k)) continue;
          if (k === 'teslim' && v.teslim) continue;
          if (!v.teslim && idx >= reached) continue;
          const islem = `${matDef.name} — ${s}`;
          eklenebilirAdimlar.push({ islem, stage: s, eksik: eksikSet.has(islem), teslim: k === 'teslim' });
        }
      }
      const teeth = [...v.teeth].sort((a, b) => a - b);
      return {
        eklenebilirAdimlar,
        id: `${v.aile}:${teeth.join('-') || material}:${baslangic || sonrasi[0]?.tarih || ''}`,
        aile: v.aile,
        aileLabel: VAKA_AILE_LABEL[v.aile] || '',
        aileler: [...v.aileler],
        material,
        materials: [...v.materials].filter(Boolean),
        // Birlikte ilerleyen iş: kesilmiş dişler, malzemesi ve implantların dişleri
        birlikteDisler: sortTeethFdi([...v.birlikteTeeth]),
        birlikteMalzeme: v.birlikteTeeth.size ? [...v.birlikteMaterials].filter(Boolean)[0] || karsilikMalzeme(material) : '',
        anaDisler: teeth.filter((t) => !v.birlikteTeeth.has(t)),
        labTurleri: [...v.labTurleri],
        labs: [...v.labs],
        teeth,
        baslangic,
        teslim: v.teslim,
        onarim: v.onarim,
        teslimTarihi: v.teslimTarihi,
        deliveredTeeth: sortTeethFdi([...v.deliveredTeeth]),
        kalanTeeth: sortTeethFdi([...v.teeth].filter((t) => !v.deliveredTeeth.has(t))),
        sureGun:
          baslangic && v.teslimTarihi && baslangic < v.teslimTarihi ? daysBetweenIso(baslangic, v.teslimTarihi) : null,
        sokuldu: v.sokuldu || false,
        events,
        sonrasi,
        eksikAdimlar,
        yenileme,
        stageKeys: [...v.stageKeys],
        destekDisler: sortTeethFdi([...v.destek]),
        bitis: v.bitis || { sag: 7, sol: 7 },
        // Hareketli protez çene / bölge ile girildiyse: dişler yerine bu yazım gösterilir
        bolge: v.aile === 'hareketli' && v.bolgeler.size && !v.disliKayit ? [...v.bolgeler].join(', ') : '',
        sadeceAnamnez: events.every((e) => e.anamnez || e.tur === 'cerrahi'),
      };
    })
    // Devam edenler önce, sonra en yeni teslim
    .sort((a, b) => {
      if (a.teslim !== b.teslim) return a.teslim ? 1 : -1;
      return (b.teslimTarihi || b.baslangic || '').localeCompare(a.teslimTarihi || a.baslangic || '');
    });

  // Anamnez bütün protezler: aynı dişlere sonradan vaka yapıldıysa "önceki protez"
  const mevcutProtezler = butunler.map((x) => {
    const yerine = out.find((v) => {
      const disler = v.aile === x.cls.aile ? v.teeth : v.aileler.includes(x.cls.aile) ? v.birlikteDisler : [];
      return disler.some((t) => x.teeth.has(t));
    });
    return {
      recordId: x.rec.id,
      islem: x.rec.islem,
      material: x.cls.material,
      aile: x.cls.aile,
      teeth: [...x.teeth].sort((a, b) => a - b),
      bolge: x.cls.aile === 'hareketli' ? x.bolge : '',
      destekDisler: x.destek,
      bitis: x.bitis || { sag: 7, sol: 7 },
      tarih: x.tarih,
      anamnez: x.anamnez,
      teslimDurumu: x.rec.teslimDurumu || '',
      oncekiProtez: Boolean(yerine),
      yerineVakaId: yerine?.id || '',
    };
  });

  // Hiçbir vakaya bağlanmayan anamnez implant / aşama kayıtları (dönüştürülebilir)
  const anamnezKayitlari = [...cerrahiler, ...anamnezBekleyen]
    .filter((x) => !x.bagli)
    .map((x) => ({
      recordId: x.rec.id,
      islem: x.rec.islem,
      stageKey: x.cls.kind === 'cerrahi' ? 'cerrahi' : x.cls.stageKey || '',
      material: x.cls.material || '',
      aile: x.cls.aile,
      teeth: [...x.teeth].sort((a, b) => a - b),
      tarih: x.tarih,
      anamnez: x.anamnez,
    }));

  return { vakalar: out, mevcutProtezler, anamnezKayitlari };
}

// İmplant üstü malzemenin diş destekli karşılığı ve birlikte ilerleyen adımların eşleri
const KARSILIK_MALZEME = {
  'İmplant Üstü Porselen': 'Porselen Kron / Köprü',
  'İmplant Üstü Zirkon': 'Zirkon Kron / Köprü',
  'İmplant Üstü Monolitik Zirkon': 'Monolitik Zirkon Kron / Köprü',
};
const KARSILIK_ASAMA = { olcu2: 'olcu', altyapi: 'altyapi', dentin: 'dentin', teslim: 'teslim' };
const karsilikMalzeme = (material) => KARSILIK_MALZEME[material] || 'Porselen Kron / Köprü';
const asamaBul = (material, key) => getMaterialDef(material)?.stages.find((s) => stageKeyOf(s) === key) || '';

/** Bu işlemle birlikte kesilmiş diş de ilerleyebilir mi (implant üstü 2. ölçü ve sonrası). */
export const birlikteSorulur = (islem) => Boolean(birlikteAsamasi(islem));

/**
 * Lab sayfasından ilerletilen işin dişleri: implantlar ve onlarla birlikte ilerleyen kesilmiş dişler ayrılır.
 * Labdan gelen abutment işinde abutmentı 1. ölçüde takılmış dişler ve birlikte yapılacak kesilmiş diş yazılı
 * değildir; ikisi de sonraki adıma (2. ölçü) girer.
 * @returns { disNo, birlikte }
 */
export function labIsiDisleri({ records = [], item }) {
  const disler = parseRecordTeeth(item?.disNo);
  if (disler.length === 0 || labTuruAilesi(item.protezTuru) !== 'implant') return { disNo: item?.disNo || '', birlikte: [] };
  const vakalar = buildProtezVakalari({ records }).vakalar.filter((v) => v.aile === 'implant' && v.anaDisler.some((t) => disler.includes(t)));
  const vaka = vakalar.find((v) => !v.teslim) || vakalar.find((v) => v.birlikteDisler.some((t) => disler.includes(t)));
  if (!vaka) return { disNo: item.disNo, birlikte: [] };
  const abutment = item.isAdi === 'Abutment';
  const birlikte = vaka.birlikteDisler.filter((t) => (abutment ? vaka.kalanTeeth.includes(t) : disler.includes(t)));
  const vakaKayitlari = new Set(vaka.events.map((e) => e.recordId).filter(Boolean));
  const takili = abutment ? records.filter((r) => vakaKayitlari.has(r.id)).flatMap((r) => parseAbutmentDisler(r.not)) : [];
  if (birlikte.length === 0 && takili.length === 0) return { disNo: item.disNo, birlikte };
  const ana = [...new Set([...disler, ...takili])].filter((t) => !birlikte.includes(t));
  return { disNo: sortTeethFdi(ana).join(', '), birlikte };
}

/** Kesilmiş dişin yanında ilerleyebileceği implant üstü adımın karşılığı ('' = 1. ölçü / başka işlem). */
function birlikteAsamasi(islem) {
  const cls = classifyProtezIslem(islem);
  return cls?.kind === 'asama' && cls.aile === 'implant' ? KARSILIK_ASAMA[cls.stageKey] || '' : '';
}

/** Kesilmiş ama ölçüsü alınmamış (kronu da olmayan) dişler; anamnezde girilen kesim dahil. */
function kesilmisBekleyenDisler(records) {
  const durum = new Map();
  records
    .map((r) => ({ r, cls: classifyProtezIslem(r.islem) }))
    .filter(({ cls }) => cls?.aile === 'sabit' && (cls.kind === 'asama' || cls.kind === 'butun'))
    .map(({ r, cls }) => ({ r, cls, tarih: parseNoteMetadata(r.not).isTarihBelirsiz ? '' : r.tarih, sira: r.olusturmaZamani }))
    .sort((a, b) => sortKey(a).localeCompare(sortKey(b)))
    .forEach(({ r, cls }) => {
      if (['gecici', 'mockup'].includes(cls.stageKey)) return;
      parseRecordTeeth(r.disNo).forEach((t) => durum.set(t, cls.stageKey === 'preparasyon'));
    });
  return [...durum].filter(([, bekliyor]) => bekliyor).map(([t]) => t);
}

/**
 * İmplant üstü adım girilirken "Kesilmiş diş de dahil mi?" sorusunun dişleri.
 * Birleştirilmiş vakada dişler seçili gelir; yeni birleşme yalnız 2. ölçüde sorulur (varsayilan null: yanıt beklenir).
 * @returns { disler, varsayilan }
 */
export function birlikteAdaylari({ records = [], islem, disNo }) {
  const asama = birlikteAsamasi(islem);
  const disler = parseRecordTeeth(disNo);
  if (!asama || disler.length === 0) return { disler: [], varsayilan: [] };
  const vaka = buildProtezVakalari({ records }).vakalar.find(
    (v) => !v.teslim && v.aile === 'implant' && v.birlikteDisler.length > 0 && v.anaDisler.some((t) => disler.includes(t))
  );
  const bagli = vaka ? vaka.birlikteDisler.filter((t) => vaka.kalanTeeth.includes(t) && !disler.includes(t)) : [];
  const yeni = asama === 'olcu' ? kesilmisBekleyenDisler(records).filter((t) => !disler.includes(t) && !bagli.includes(t)) : [];
  return { disler: sortTeethFdi([...bagli, ...yeni]), varsayilan: bagli.length || !yeni.length ? bagli : null };
}

/**
 * İmplant üstü adımla birlikte kesilmiş dişlere yazılacak kayıtlar: diş kendi malzemesiyle (yoksa implantın
 * diş destekli karşılığıyla) ilerler; o malzemede karşılık gelen adım yoksa kayıt açılmaz.
 * @returns [{ islem, disNo }]
 */
export function birlikteIslemleri({ records = [], islem, disler = [] }) {
  const asama = birlikteAsamasi(islem);
  if (!asama) return [];
  const varsayilan = karsilikMalzeme(classifyProtezIslem(islem).material);
  const gruplar = new Map();
  for (const t of disler) {
    const son = records
      .map((r) => ({ r, cls: classifyProtezIslem(r.islem), tarih: ISO_RE.test(r.tarih || '') ? r.tarih : '', sira: r.olusturmaZamani }))
      .filter(({ r, cls }) => cls?.aile === 'sabit' && cls.kind === 'asama' && parseRecordTeeth(r.disNo).includes(t))
      .sort((a, b) => sortKey(a).localeCompare(sortKey(b)))
      .at(-1);
    const material = son?.cls.material || varsayilan;
    gruplar.set(material, [...(gruplar.get(material) || []), t]);
  }
  return [...gruplar].flatMap(([material, teeth]) => {
    const stage = asamaBul(material, asama);
    return stage ? [{ islem: `${material} — ${stage}`, disNo: sortTeethFdi(teeth).join(', ') }] : [];
  });
}

// Sıradaki adım önerisinde atlanan (isteğe bağlı / ayrı seans olmayan) aşamalar
const HIZLI_ATLANAN = new Set(['tirnak', 'gecici', 'mockup', 'kontrol']);
const ERKEN_ASAMALAR = new Set(['iyilesme', 'olcu1', 'olcu2', 'olcu', 'preparasyon']);

/**
 * Devam eden vakanın ulaşılan en ileri aşamasından sonraki aşaması (isteğe bağlı aşamalar atlanır).
 * @returns { asama, key, islem } — malzemesi belli olmayan vakada islem boştur
 */
export function vakaSiradakiAsama(v) {
  const bos = { asama: '', key: '', islem: '' };
  if (v.onarim) return { ...bos, asama: 'Protez yeniden takılacak', islem: IMPLANT_RESIMANTASYON_ISLEM };
  const matDef = getMaterialDef(v.material);
  // Başlığı takılmış, malzemesi henüz belli olmayan implantta sıradaki aşama 1. ölçüdür (varsayılan malzemeyle)
  if (!matDef && v.aile === 'implant' && v.stageKeys.includes('iyilesme')) {
    return { asama: ILK_OLCU_ISLEM.split(' — ')[1], key: 'olcu1', islem: ILK_OLCU_ISLEM };
  }
  // Yalnız cerrahisi girilmiş implant vakasında sıradaki aşama iyileşmedir
  if (!matDef) return v.aile === 'implant' ? { ...bos, key: 'iyilesme' } : bos;
  const keys = matDef.stages.map((s) => stageKeyOf(s));
  const reached = keys.reduce((max, k, idx) => (v.stageKeys.includes(k) ? idx : max), -1);
  // Hiçbir adımı girilmemiş implantta önce başlık açılır
  if (v.aile === 'implant' && reached < 0 && !v.stageKeys.includes('iyilesme')) {
    return { asama: IYILESME_BASLIGI_ISLEM, key: 'iyilesme', islem: IYILESME_BASLIGI_ISLEM };
  }
  const kalanAna = v.kalanTeeth.filter((t) => !v.birlikteDisler.includes(t));
  if (v.birlikteDisler.length > 0 && kalanAna.length === 0 && v.kalanTeeth.length > 0) {
    // İmplantlar teslim edildi, birlikte yapılan kesilmiş diş kaldı
    const yan = asamaBul(v.birlikteMalzeme, 'teslim');
    return yan ? { asama: yan, key: 'teslim', islem: `${v.birlikteMalzeme} — ${yan}` } : bos;
  }
  const kismiTeslim = kalanAna.length > 0 && v.deliveredTeeth.some((t) => v.anaDisler.includes(t));
  const idx = kismiTeslim ? keys.indexOf('teslim') : keys.findIndex((k, i) => i > reached && !HIZLI_ATLANAN.has(k));
  if (idx < 0) return bos;
  return { asama: matDef.stages[idx], key: keys[idx], islem: `${matDef.name} — ${matDef.stages[idx]}` };
}

/**
 * Aktif (teslim edilmemiş) implant üstü / diş destekli sabit protez vakaları için tek tıkla seçim özeti.
 * - siradakiIslem: vakanın malzemesi + ulaşılan en ileri aşamadan sonraki mantıklı aşama
 * - siradakiDisler: erken aşamalarda (iyileşme / ölçüler) implant ya da prep dişleri; altyapı provasında
 *   aynı dişler (gövdeleri hekim ekler); dentin / teslimde altyapı (yoksa dentin) provasındaki tüm dişler,
 *   kısmi teslim varsa kalan dişler
 * - toothGroups: ayrı ayrı tek tıkla seçilebilen diş grupları
 * @returns [{ id, title, aile, aileLabel, material, sonAsamaLabel, siradakiIslem, siradakiAsama, siradakiDisler, toothGroups }]
 */
export function getActiveProtezQuickPresets(records = [], { labItems = [] } = {}) {
  if (!Array.isArray(records) || records.length === 0) return [];
  let vakalar = [];
  try {
    vakalar = buildProtezVakalari({ records, labItems }).vakalar || [];
  } catch {
    return [];
  }
  const disler = (events) => sortTeethFdi([...new Set(events.flatMap((e) => parseRecordTeeth(e.disNo)))]);
  const asamaKey = (e) => asamaAnahtari(e.islem);
  const sonKayit = (klinik, key) => {
    const list = klinik.filter((e) => asamaKey(e) === key && parseRecordTeeth(e.disNo).length > 0);
    return list.length ? list[list.length - 1] : null;
  };

  return vakalar
    // Yalnız cerrahisi girilmiş implant vakası da aktiftir; tamamı anamnez olan vaka atlanır
    .filter((v) => !v.teslim && !v.events.every((e) => e.anamnez) && (v.aile === 'implant' || v.aile === 'sabit'))
    .map((v) => {
      // Birlikte yapılan kesilmiş diş implant işlemiyle yazılmaz: öneriler implantların dişleriyle kurulur
      const klinik = v.events.filter((e) => e.tur === 'klinik' && e.islem && !e.birlikteYan);
      const implantDisleri = disler(v.events.filter((e) => e.tur === 'cerrahi'));
      const prepDisleri = disler(klinik.filter((e) => asamaKey(e) === 'preparasyon'));
      const altyapiKaydi = sonKayit(klinik, 'altyapi');
      const dentinKaydi = sonKayit(klinik, 'dentin');
      const altyapiDisleri = altyapiKaydi ? sortTeethFdi(parseRecordTeeth(altyapiKaydi.disNo)) : [];
      const dentinDisleri = dentinKaydi ? sortTeethFdi(parseRecordTeeth(dentinKaydi.disNo)) : [];
      const kalanAna = v.kalanTeeth.filter((t) => v.anaDisler.includes(t));
      const kalanDisler = kalanAna.length ? kalanAna : v.kalanTeeth;
      const kismiTeslim = kalanDisler.length > 0 && (!kalanAna.length || v.deliveredTeeth.some((t) => v.anaDisler.includes(t)));
      const tumDisler = sortTeethFdi(v.anaDisler);
      const temelDisler =
        (v.aile === 'implant' ? implantDisleri : prepDisleri).length > 0
          ? v.aile === 'implant'
            ? implantDisleri
            : prepDisleri
          : tumDisler;

      const { asama: siradakiAsama, key: siradakiKey, islem: siradakiIslem } = vakaSiradakiAsama(v);

      let siradakiDisler;
      if (!siradakiKey || ERKEN_ASAMALAR.has(siradakiKey) || siradakiKey === 'altyapi') {
        siradakiDisler = siradakiKey === 'altyapi' && altyapiDisleri.length ? altyapiDisleri : temelDisler;
      } else if (kismiTeslim) {
        siradakiDisler = kalanDisler;
      } else {
        siradakiDisler = altyapiDisleri.length ? altyapiDisleri : dentinDisleri.length ? dentinDisleri : tumDisler;
      }

      const sonKlinik = klinik[klinik.length - 1];
      const sonAsamaLabel = sonKlinik
        ? String(sonKlinik.islem).split(' — ')[1] || sonKlinik.islem
        : implantDisleri.length
        ? 'İmplant Yerleştirme'
        : '';

      const toothGroups = [];
      const grupEkle = (id, label, teeth) => {
        if (!teeth.length) return;
        if (toothGroups.some((g) => g.teeth.join(',') === teeth.join(','))) return;
        toothGroups.push({ id, label: `${label} (${teeth.length} diş)`, teeth });
      };
      grupEkle('implant', 'İmplantlar', implantDisleri);
      grupEkle('prep', 'Prep Dişleri', prepDisleri);
      grupEkle('altyapi', 'Metal / Altyapı Prova', altyapiDisleri);
      grupEkle('dentin', 'Dentin Prova', dentinDisleri);
      if (kismiTeslim) grupEkle('kalan', 'Kalan Dişler', kalanDisler);
      grupEkle('tum', 'Vakanın Tüm Dişleri', tumDisler);

      return {
        id: v.id,
        title: v.material || 'İmplant Üstü (Cerrahi Tamam)',
        aile: v.aile,
        aileLabel: v.aileLabel,
        material: v.material,
        sonAsamaLabel,
        siradakiIslem,
        siradakiAsama,
        siradakiKey,
        siradakiDisler,
        toothGroups,
      };
    })
    .filter((p) => p.siradakiDisler.length > 0 || p.toothGroups.length > 0);
}
