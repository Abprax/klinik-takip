import {
  IMPLANT_DESIMANTASYON_ISLEM,
  IMPLANT_RESIMANTASYON_ISLEM,
  PROTEZ_3LEVEL,
  PROTEZ_TAMIR_ISLEM,
  PROTEZ_YUKSEKLIK_ISLEM,
  SABIT_PROTEZ_RESIMANTASYON_ISLEM,
} from './procedureCatalog';
import { parseAbutmentDisler, parseBirlikteDisler, parseRecordTeeth, sortTeethFdi } from './utils';

export const LABS = ['Osman Abi', 'Hacı Abi', 'Diğer Lab'];

export const LAB_TARIH_BELIRSIZ = 'Belirsiz';

export function isLabTarihBelirsiz(tarih) {
  return tarih === LAB_TARIH_BELIRSIZ;
}

export const VITA_SHADES = [
  'A1', 'A2', 'A3', 'A3.5', 'A4',
  'B1', 'B2', 'B3', 'B4',
  'C1', 'C2', 'C3', 'C4',
  'D2', 'D3', 'D4',
];

const DENTIN_GLAZELI = "Dentin Prova (Glaze'li)";
const DENTIN_GLAZESIZ = 'Dentin Prova (Glazesiz)';
const GLAZELI_PROTEZ = "Glaze'li Protez";

const DENTIN_VARIANTS = [
  { label: "Glaze'li gelsin (az üye)", expects: [DENTIN_GLAZELI] },
  { label: 'Glazesiz gelsin (çok üye)', expects: [DENTIN_GLAZESIZ] },
];

const GLAZE_STEP = { name: "Glaze'e Gönderim", expects: [GLAZELI_PROTEZ] };

export const REVIZYON_STEP_NAME = 'Revizyon / Tekrar Gönderim';

// İmplant üstü protez abutment ile çıktıysa: lab fırında ayırır, düzeltme yapmadan geri yollar
export const ABUTMENT_AYIRMA_STEP_NAME = 'Abutment Ayırma (Desimante Protez)';
export const AYRILMIS_PROTEZ_ITEM = 'Ayrılmış Protez + Abutment';
const ABUTMENT_AYIRMA_STEP = { name: ABUTMENT_AYIRMA_STEP_NAME, expects: [AYRILMIS_PROTEZ_ITEM] };

export function isAbutmentAyirmaItem(isAdi) {
  return isAdi === ABUTMENT_AYIRMA_STEP_NAME || isAdi === AYRILMIS_PROTEZ_ITEM;
}
const REVIZYON_STEP = { name: REVIZYON_STEP_NAME, expects: [], free: true };

function sabitFlow(altyapi) {
  return {
    lab: 'Osman Abi',
    steps: [
      { name: 'Ölçü', expects: ['Geçici Protez', altyapi] },
      { name: `${altyapi} (Prova Sonrası)`, renk: true, variants: DENTIN_VARIANTS },
      GLAZE_STEP,
      REVIZYON_STEP,
    ],
    gelenItems: ['Geçici Protez', altyapi, DENTIN_GLAZELI, DENTIN_GLAZESIZ, GLAZELI_PROTEZ],
    nextStepByGelen: {
      [altyapi]: `${altyapi} (Prova Sonrası)`,
      [DENTIN_GLAZESIZ]: GLAZE_STEP.name,
    },
  };
}

function implantFlow(altyapi) {
  return {
    lab: 'Osman Abi',
    steps: [
      { name: '1. Ölçü (Ölçü Postu + Analog)', expects: ['Abutment'] },
      { name: '2. Ölçü (Abutment Ölçüsü)', expects: [altyapi] },
      { name: `${altyapi} (Prova Sonrası)`, renk: true, variants: DENTIN_VARIANTS },
      GLAZE_STEP,
      REVIZYON_STEP,
      ABUTMENT_AYIRMA_STEP,
    ],
    gelenItems: ['Abutment', altyapi, DENTIN_GLAZELI, DENTIN_GLAZESIZ, GLAZELI_PROTEZ, AYRILMIS_PROTEZ_ITEM],
    nextStepByGelen: {
      Abutment: '2. Ölçü (Abutment Ölçüsü)',
      [altyapi]: `${altyapi} (Prova Sonrası)`,
      [DENTIN_GLAZESIZ]: GLAZE_STEP.name,
    },
  };
}

const MONOLITIK_VARIANTS_SABIT = [
  { label: "Glaze'li gelsin (az üye)", expects: ['Geçici Protez', DENTIN_GLAZELI] },
  { label: 'Glazesiz gelsin (çok üye)', expects: ['Geçici Protez', DENTIN_GLAZESIZ] },
];

// Mum duvarda kapanış kaydı alındıktan sonra diş dizimi için laba geri gönderim
const KAPANIS_STEP = { name: 'Kapanış Kaydı Sonrası (Diş Dizimi)', expects: ['Mum Duvar / Dişli Prova'] };

const TAMIR_EDILMIS_PROTEZ = 'Tamir Edilmiş Protez';
const TAMIR_GLAZELI = "Tamir Edilmiş Glaze'li Protez";
const TAMIR_GLAZESIZ = 'Tamir Edilmiş Glazesiz Protez';
const HAREKETLI_TAMIR = { name: 'Tamir / Besleme', expects: [TAMIR_EDILMIS_PROTEZ] };

// "Protez Tamiri / Kırık Onarımı": çıkan protez laba tamire gider
// (sabit: porselen yığma vb. → Osman Abi; hareketli: kaide kırığı, diş ekleme vb. → Hacı Abi)
export const SABIT_TAMIR_TURU = 'Sabit Protez Tamiri';
export const HAREKETLI_TAMIR_TURU = 'Hareketli Protez Tamiri';
const SABIT_TAMIR_STEP = { name: 'Porselen Tamiri / Yığma', expects: [TAMIR_GLAZELI] };
const YENIDEN_GLAZE_STEP = { name: 'Yeniden Glaze', expects: [TAMIR_GLAZELI] };

const TAMIR_GROUP = {
  title: 'Protez Tamiri',
  types: [
    {
      name: SABIT_TAMIR_TURU,
      flow: {
        lab: 'Osman Abi',
        steps: [SABIT_TAMIR_STEP, YENIDEN_GLAZE_STEP, REVIZYON_STEP],
        gelenItems: [TAMIR_GLAZELI, TAMIR_GLAZESIZ],
        nextStepByGelen: {
          [TAMIR_GLAZESIZ]: YENIDEN_GLAZE_STEP.name,
        },
      },
    },
    {
      name: HAREKETLI_TAMIR_TURU,
      flow: {
        lab: 'Hacı Abi',
        steps: [HAREKETLI_TAMIR, REVIZYON_STEP],
        gelenItems: [TAMIR_EDILMIS_PROTEZ],
        nextStepByGelen: {},
      },
    },
  ],
};

// Tamir işleminde sorulan "nerede tamir edildi?" yanıtları ('none' = ağız içinde, laba gitmez)
export const TAMIR_LAB_ACTIONS = {
  tamir_sabit: { protezTuru: SABIT_TAMIR_TURU, lab: 'Osman Abi', step: SABIT_TAMIR_STEP.name },
  tamir_hareketli: { protezTuru: HAREKETLI_TAMIR_TURU, lab: 'Hacı Abi', step: HAREKETLI_TAMIR.name },
};

// Protez yükseklik kontrolünde aşındırma sonrası "laba gidecek mi?" yanıtları ('none' / boş = ağız içinde bitti)
export const YUKSEKLIK_LAB_ACTIONS = {
  yukseklik_tamir: { protezTuru: SABIT_TAMIR_TURU, lab: 'Osman Abi', step: SABIT_TAMIR_STEP.name },
  yukseklik_glaze: { protezTuru: SABIT_TAMIR_TURU, lab: 'Osman Abi', step: YENIDEN_GLAZE_STEP.name },
};

const IMPLANT_GROUP = {
  title: 'İmplant Destekli Sabit Protez (Kron / Köprü)',
  types: [
    { name: 'İmplant Üstü Porselen', flow: implantFlow('Metal Altyapı') },
    { name: 'İmplant Üstü Zirkon', flow: implantFlow('Zirkonya Altyapı') },
    {
      name: 'İmplant Üstü Monolitik Zirkon',
      flow: {
        lab: 'Osman Abi',
        steps: [
          { name: '1. Ölçü (Ölçü Postu + Analog)', expects: ['Abutment'] },
          { name: '2. Ölçü (Abutment Ölçüsü)', renk: true, variants: DENTIN_VARIANTS },
          GLAZE_STEP,
          REVIZYON_STEP,
          ABUTMENT_AYIRMA_STEP,
        ],
        gelenItems: ['Abutment', DENTIN_GLAZELI, DENTIN_GLAZESIZ, GLAZELI_PROTEZ, AYRILMIS_PROTEZ_ITEM],
        nextStepByGelen: {
          Abutment: '2. Ölçü (Abutment Ölçüsü)',
          [DENTIN_GLAZESIZ]: GLAZE_STEP.name,
        },
      },
    },
  ],
};

export const LAB_GROUPS = [
  {
    title: 'Diş Destekli Sabit Protez (Kron / Köprü)',
    types: [
      { name: 'Porselen Kron / Köprü', flow: sabitFlow('Metal Altyapı') },
      { name: 'Zirkon Kron / Köprü', flow: sabitFlow('Zirkonya Altyapı') },
      {
        name: 'Monolitik Zirkon Kron / Köprü',
        flow: {
          lab: 'Osman Abi',
          steps: [
            { name: 'Ölçü', renk: true, variants: MONOLITIK_VARIANTS_SABIT },
            GLAZE_STEP,
            REVIZYON_STEP,
          ],
          gelenItems: ['Geçici Protez', DENTIN_GLAZELI, DENTIN_GLAZESIZ, GLAZELI_PROTEZ],
          nextStepByGelen: {
            [DENTIN_GLAZESIZ]: GLAZE_STEP.name,
          },
        },
      },
    ],
  },
  IMPLANT_GROUP,
  {
    title: 'Hareketli Protez',
    types: [
      {
        name: 'Total Protez',
        flow: {
          lab: 'Hacı Abi',
          steps: [
            { name: '1. Ölçü (Metal Kaşık)', expects: ['Kişisel Kaşık'] },
            { name: '2. Ölçü (Kişisel Kaşık)', renk: true, expects: ['Mum Duvar / Dişli Prova'] },
            KAPANIS_STEP,
            { name: 'Dişli Prova Sonrası', expects: ['Bitmiş Protez'] },
            HAREKETLI_TAMIR,
            REVIZYON_STEP,
          ],
          gelenItems: ['Kişisel Kaşık', 'Mum Duvar / Dişli Prova', 'Bitmiş Protez', 'Tamir Edilmiş Protez'],
          nextStepByGelen: {
            'Kişisel Kaşık': '2. Ölçü (Kişisel Kaşık)',
            'Mum Duvar / Dişli Prova': 'Dişli Prova Sonrası',
          },
        },
      },
      {
        name: 'Parsiyel Protez (HBP)',
        flow: {
          lab: 'Hacı Abi',
          steps: [
            { name: '1. Ölçü (Metal Kaşık)', expects: ['Kişisel Kaşık'] },
            { name: '2. Ölçü (Kişisel Kaşık)', expects: ['İskelet (Metal)'] },
            { name: 'İskelet Prova Sonrası', renk: true, expects: ['Mum Duvar / Dişli Prova'] },
            KAPANIS_STEP,
            { name: 'Dişli Prova Sonrası', expects: ['Bitmiş Protez'] },
            HAREKETLI_TAMIR,
            REVIZYON_STEP,
          ],
          gelenItems: [
            'Kişisel Kaşık',
            'İskelet (Metal)',
            'Mum Duvar / Dişli Prova',
            'Bitmiş Protez',
            'Tamir Edilmiş Protez',
          ],
          nextStepByGelen: {
            'Kişisel Kaşık': '2. Ölçü (Kişisel Kaşık)',
            'İskelet (Metal)': 'İskelet Prova Sonrası',
            'Mum Duvar / Dişli Prova': 'Dişli Prova Sonrası',
          },
        },
      },
      {
        name: 'Gece Plağı',
        flow: {
          lab: 'Hacı Abi',
          steps: [{ name: 'Ölçü', expects: ['Gece Plağı'] }, REVIZYON_STEP],
          gelenItems: ['Gece Plağı'],
          nextStepByGelen: {},
        },
      },
    ],
  },
  TAMIR_GROUP,
];

export const LAB_TYPES = LAB_GROUPS.flatMap((g) => g.types);

export function getLabType(name) {
  return LAB_TYPES.find((t) => t.name === name) || null;
}

export function getDefaultLab(protezTuru) {
  return getLabType(protezTuru)?.flow.lab || LABS[0];
}

export function getStepExpects(step, variantIdx = 0) {
  if (!step) return [];
  if (step.variants?.length) return step.variants[variantIdx]?.expects || step.variants[0].expects;
  return step.expects || [];
}

export function getDefaultExpectsForStep(protezTuru, stepName, variantIdx = 0) {
  const flow = getLabType(protezTuru)?.flow;
  const step = flow?.steps?.find((s) => s.name === stepName) || null;
  return getStepExpects(step, variantIdx);
}

export function getNextOutgoingStepForGelen(protezTuru, gelenIsAdi) {
  const flow = getLabType(protezTuru)?.flow;
  return flow?.nextStepByGelen?.[gelenIsAdi] || null;
}

// RPT'de dönüş aşamasına lab karar verir: beklenen kalem bu adla durur, iş gelince gelen aşama seçilir.
export const LAB_KARARI_ITEM = 'Aşama Belirsiz (Lab Kararı)';

export function isLabKarariItem(isAdi) {
  return String(isAdi || '').trim() === LAB_KARARI_ITEM;
}

/** Labın kararıyla gelebilecek aşamalar (abutment ayırma ve belirsiz kalem hariç) */
export function getLabKarariStageOptions(protezTuru) {
  return (getLabType(protezTuru)?.flow?.gelenItems || []).filter(
    (g) => !isAbutmentAyirmaItem(g) && !isLabKarariItem(g)
  );
}

const LAB_NOTE_TAG_RE = /\s*\[(?:LabBeklenen|HastaBilgilendirildi|SonrakiAsama|TeslimEdildi|OtoKayit|LabKarari)(?::[^\]]*)?\]/gi;

export function parseLabNoteMetadata(rawNot) {
  const text = String(rawNot || '');
  const beklMatch = text.match(/\[LabBeklenen:\s*([^\]]*)\]/i);
  let pendingExpects = null;
  if (beklMatch) {
    const raw = beklMatch[1].trim();
    pendingExpects =
      !raw || raw.toUpperCase() === 'YOK'
        ? []
        : raw
            .split('|')
            .map((s) => s.trim())
            .filter(Boolean);
  }

  const notifiedMatch = text.match(/\[HastaBilgilendirildi(?::([^\]]*))?\]/i);
  const patientNotified = Boolean(notifiedMatch);
  const patientNotifiedDate = notifiedMatch ? (notifiedMatch[1] || '').trim() : '';

  const stageMatch = text.match(/\[SonrakiAsama:([^\]]*)\]/i);
  let nextStageName = '';
  let nextStageDate = '';
  if (stageMatch) {
    const parts = stageMatch[1].split('|');
    nextStageName = (parts[0] || '').trim();
    nextStageDate = (parts[1] || '').trim();
  }

  const deliveredMatch = text.match(/\[TeslimEdildi(?::([^\]]*))?\]/i);
  const delivered = Boolean(deliveredMatch);
  const deliveredDate = deliveredMatch ? (deliveredMatch[1] || '').trim() : '';

  // Lab sayfasından hastaya otomatik işlenen klinik kayıtların ID'leri (geri alınırken silinir)
  const autoMatch = text.match(/\[OtoKayit:([^\]]*)\]/i);
  const autoRecordIds = autoMatch
    ? autoMatch[1]
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  // Bu gelen iş "Lab karar verecek" olarak beklendi; aşaması geldiğinde seçildi (geri alınırca belirsize döner)
  const labKarari = /\[LabKarari\]/i.test(text);

  const cleanNote = text
    .replace(LAB_NOTE_TAG_RE, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    pendingExpects,
    patientNotified,
    patientNotifiedDate,
    nextStageName,
    nextStageDate,
    delivered,
    deliveredDate,
    isClosed: Boolean(stageMatch || deliveredMatch),
    autoRecordIds,
    labKarari,
    cleanNote,
  };
}

export function buildLabNoteWithMeta({
  not = '',
  pendingExpects = null,
  patientNotified = false,
  patientNotifiedDate = '',
  nextStageName = '',
  nextStageDate = '',
  delivered = false,
  deliveredDate = '',
  autoRecordIds = [],
  labKarari = false,
} = {}) {
  const clean = parseLabNoteMetadata(not).cleanNote;
  const tags = [];

  if (Array.isArray(pendingExpects)) {
    const items = pendingExpects
      .map((x) => String(x || '').replace(/[\]|]/g, ' ').trim())
      .filter(Boolean);
    tags.push(`[LabBeklenen: ${items.length > 0 ? items.join(' | ') : 'YOK'}]`);
  }

  if (patientNotified) {
    const d = String(patientNotifiedDate || '').replace(/[\]]/g, '').trim();
    tags.push(d ? `[HastaBilgilendirildi:${d}]` : '[HastaBilgilendirildi]');
  }

  if (nextStageName || nextStageDate) {
    const s = String(nextStageName || '').replace(/[\]|]/g, ' ').trim();
    const d = String(nextStageDate || '').replace(/[\]|]/g, '').trim();
    tags.push(`[SonrakiAsama:${s}|${d}]`);
  }

  if (delivered || deliveredDate) {
    const d = String(deliveredDate || '').replace(/[\]]/g, '').trim();
    tags.push(d ? `[TeslimEdildi:${d}]` : '[TeslimEdildi]');
  }

  const autoIds = (autoRecordIds || []).map((x) => String(x || '').replace(/[\]|]/g, '').trim()).filter(Boolean);
  if (autoIds.length > 0) {
    tags.push(`[OtoKayit:${autoIds.join('|')}]`);
  }

  if (labKarari) tags.push('[LabKarari]');

  return [clean, ...tags].filter(Boolean).join('\n');
}

export function resolvePendingExpectsForLabItem(item) {
  if (!item) return [];
  const meta = parseLabNoteMetadata(item.not);
  if (meta.pendingExpects !== null) return meta.pendingExpects;
  return getDefaultExpectsForStep(item.protezTuru, item.isAdi);
}

// ─────────────────────────────────────────────────────────────────────────────
// KLİNİK AŞAMA → LAB İŞİ OTOMASYONU
// Hastaya işlenen protez aşaması (ör. "Zirkon Kron / Köprü — 4. Zirkonya Altyapı
// Provası") tamamlandığında laba gidecek bir sonraki iş belirlenir.
// ─────────────────────────────────────────────────────────────────────────────

export const MATERIAL_TO_LAB_TYPE = {
  'Porselen Kron / Köprü': 'Porselen Kron / Köprü',
  'Zirkon Kron / Köprü': 'Zirkon Kron / Köprü',
  'Monolitik Zirkon Kron / Köprü': 'Monolitik Zirkon Kron / Köprü',
  'İmplant Üstü Porselen': 'İmplant Üstü Porselen',
  'İmplant Üstü Zirkon': 'İmplant Üstü Zirkon',
  'İmplant Üstü Monolitik Zirkon': 'İmplant Üstü Monolitik Zirkon',
  'Total Protez': 'Total Protez',
  'Vakumlu Total Protez': 'Total Protez',
  'Hareketli Bölümlü Protez (HBP)': 'Parsiyel Protez (HBP)',
  // Eski adlı kayıtlar
  'Parsiyel Protez': 'Parsiyel Protez (HBP)',
  'Hassas Bağlantılı Protez (HBP)': 'Parsiyel Protez (HBP)',
  'Gece Plağı / Bruksizm Splinti': 'Gece Plağı',
};

/** İmplant üstü 1. ölçü (ölçü postu): labdan abutment beklenen aşama */
export const isIlkOlcuIslem = (islem) => {
  const s = String(islem || '').toLocaleLowerCase('tr-TR');
  return s.startsWith('implant üstü') && s.includes('ölçü postu');
};

/**
 * Lab işine yazılacak dişler: 1. ölçüde abutmentı takılan dişler ("[Abutment: 14]") çıkarılır, labdan
 * onlara abutment beklenmez. Hepsi takılıysa dişler olduğu gibi kalır.
 * Sonraki implant üstü adımlarda birlikte yapılan kesilmiş dişler ("[Birlikte: 44]") aynı lab işine eklenir.
 */
export function getLabDisNo(islem, disNo, not) {
  const ilkOlcu = isIlkOlcuIslem(islem);
  if (!ilkOlcu && String(islem || '').toLocaleLowerCase('tr-TR').startsWith('implant üstü')) {
    const birlikte = parseBirlikteDisler(not);
    const disler = parseRecordTeeth(disNo);
    if (birlikte.length === 0 || disler.length === 0) return disNo;
    return sortTeethFdi([...new Set([...disler, ...birlikte])]).join(', ');
  }
  const takili = ilkOlcu ? parseAbutmentDisler(not) : [];
  if (takili.length === 0) return disNo;
  return parseRecordTeeth(disNo).filter((d) => !takili.includes(d)).join(', ') || disNo;
}

/**
 * Soru sorulmadan laba otomatik gidecek işlemler. "Abutment ile çıktı" desimante protez her zaman
 * laba gider (abutment ayırma), bu yüzden hastaya girildiğinde gönderim bekleyen iş otomatik eklenir.
 */
export function getAutoLabAction(islem) {
  if (String(islem || '').trim() === IMPLANT_DESIMANTASYON_ISLEM) return 'done';
  // Geçici simantasyon: laba gidecek iş yok, bekleyen "Geçici Protez" işi otomatik kapanır.
  // Resimantasyon: laba gidecek iş yok, bekleyen tamir / ayrılmış protez işi otomatik kapanır.
  const info = getLabAutomationForProcedure(islem);
  return info?.isGecici || info?.isResimantasyon ? 'done' : '';
}

function findStep(flow, predicate) {
  return (flow?.steps || []).find(predicate)?.name || '';
}

/**
 * İşlem adından lab otomasyon bilgisini çıkarır.
 * Dönüş: null (laba ilgisiz aşama) veya
 *   { protezTuru, lab, nextStep, isDelivery, material, stage }
 *   nextStep: "Tamamlandı" yanıtında laba gidecek iş ('' = teslim, laba gidecek iş yok)
 */
export function getLabAutomationForProcedure(islem) {
  const clean = String(islem || '').trim();
  // Desimante implant üstü protez: implant türü hastanın lab/klinik kayıtlarından bulunur (api)
  if (clean === IMPLANT_DESIMANTASYON_ISLEM) {
    return {
      protezTuru: '',
      isDesimante: true,
      lab: 'Osman Abi',
      nextStep: ABUTMENT_AYIRMA_STEP_NAME,
      glazeStep: '',
      isDelivery: false,
      material: '',
      stage: '',
    };
  }
  // Protez tamiri: ağız içinde mi tamir edildi, laba mı gidiyor (sabit / hareketli) girişte sorulur
  if (clean === PROTEZ_TAMIR_ISLEM) {
    return {
      protezTuru: '',
      isTamir: true,
      lab: '',
      nextStep: '',
      glazeStep: '',
      isDelivery: false,
      material: '',
      stage: '',
    };
  }
  // Protez yükseklik kontrolü: varsayılan ağız içinde biter; aşındırma sonrası porselen yığma / yeniden glaze için laba gidebilir
  const yukseklikInfo = (material = '', stage = '') => ({
    protezTuru: '',
    isYukseklikKontrolu: true,
    lab: '',
    nextStep: '',
    glazeStep: '',
    isDelivery: false,
    material,
    stage,
  });
  if (clean === PROTEZ_YUKSEKLIK_ISLEM) return yukseklikInfo();
  // Resimantasyon / vidalama: tamir ya da abutment ayırma için laba giden protez geri takılır;
  // laba iş gitmez, yalnızca ilgili gelen tamir / ayrılmış protez işi kapanır
  if (clean === SABIT_PROTEZ_RESIMANTASYON_ISLEM || clean === IMPLANT_RESIMANTASYON_ISLEM) {
    return {
      protezTuru: '',
      isResimantasyon: true,
      isImplantResimantasyon: clean === IMPLANT_RESIMANTASYON_ISLEM,
      lab: '',
      nextStep: '',
      glazeStep: '',
      isDelivery: true,
      isDentin: false,
      material: '',
      stage: '',
    };
  }
  if (!clean.includes(' — ')) return null;
  const [material, stageRaw = ''] = clean.split(' — ');
  const protezTuru = MATERIAL_TO_LAB_TYPE[material.trim()];
  // Sabit / implant üstü protezlerin (E-max, veneer, hibrit dahil) yükseklik kontrolü aşaması; hareketli protezde yok
  if (
    trLower(stageRaw).includes('yükseklik kontrolü') &&
    protezTuru !== 'Total Protez' &&
    protezTuru !== 'Parsiyel Protez (HBP)'
  ) {
    return yukseklikInfo(material.trim(), stageRaw.replace(/^\d+\.\s*/, '').trim());
  }
  if (!protezTuru) return null;
  const typeDef = getLabType(protezTuru);
  const flow = typeDef?.flow;
  if (!flow) return null;

  const stage = stageRaw.replace(/^\d+\.\s*/, '').trim();
  const s = stage.toLocaleLowerCase('tr-TR');
  // Dentin provasında "Teslim edildi" (teslim kaydı otomatik eklenir) ya da "Glaze'e gönder" seçilir
  const isDentin = s.includes('dentin prova') && !s.includes('teslim');
  // Sabit protezde geçici aşamalar (ör. "3. Geçici Kron / Köprü Yapımı ve Simantasyonu"): laba iş gitmez,
  // yalnızca bekleyen "Geçici Protez" işi kapanır
  if (s.includes('geçici')) {
    return {
      protezTuru,
      lab: flow.lab || LABS[0],
      nextStep: '',
      glazeStep: '',
      isDelivery: true,
      isGecici: true,
      material: material.trim(),
      stage,
    };
  }
  const isDelivery = s.includes('teslim') || isDentin;

  let nextStep = '';
  let glazeStep = '';
  if (isDentin) {
    glazeStep = findStep(flow, (st) => st.name === GLAZE_STEP.name);
  } else if (isDelivery) {
    nextStep = '';
  } else if (s.includes('ölçü postu')) {
    nextStep = findStep(flow, (st) => st.name.startsWith('1. Ölçü'));
  } else if (s.includes('abutment')) {
    nextStep = findStep(flow, (st) => st.name.startsWith('2. Ölçü'));
  } else if (s.includes('metal kaşık') || s.includes('fabrikasyon kaşık')) {
    nextStep = findStep(flow, (st) => st.name.startsWith('1. Ölçü'));
  } else if (s.includes('kişisel kaşık')) {
    nextStep = findStep(flow, (st) => st.name.startsWith('2. Ölçü'));
  } else if (s.includes('iskelet')) {
    nextStep = findStep(flow, (st) => st.name.startsWith('İskelet Prova'));
  } else if (s.includes('kapanış')) {
    nextStep = findStep(flow, (st) => st.name.startsWith('Kapanış Kaydı'));
  } else if (s.includes('dişli prova')) {
    nextStep = findStep(flow, (st) => st.name.startsWith('Dişli Prova'));
  } else if (s.includes('altyapı provası')) {
    nextStep = findStep(flow, (st) => st.name.endsWith('(Prova Sonrası)'));
  } else if (s.includes('monolitik zirkon provası')) {
    nextStep = GLAZE_STEP.name;
  } else if (s === 'ölçü') {
    nextStep = findStep(flow, (st) => st.name === 'Ölçü');
  } else {
    return null;
  }

  if (!isDelivery && !nextStep && !glazeStep) return null;
  return {
    protezTuru,
    lab: flow.lab || LABS[0],
    nextStep,
    glazeStep,
    isDelivery,
    isDentin,
    material: material.trim(),
    stage,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// LAB → KLİNİK: Lab sayfasında gelen iş "Teslim Edildi" ya da bir sonraki aşamaya
// (veya RPT'ye) geçirildiğinde hastaya işlenecek klinik aşama kayıtları.
// ─────────────────────────────────────────────────────────────────────────────

const trLower = (s) => String(s || '').toLocaleLowerCase('tr-TR');
const stripNo = (s) => String(s || '').replace(/^\d+\.\s*/, '').trim();

/** Lab protez türü → klinik malzeme adı (hastanın kayıtlarında geçen malzeme öncelikli) */
function resolveClinicMaterial(protezTuru, patientIslemler = []) {
  const candidates = Object.entries(MATERIAL_TO_LAB_TYPE)
    .filter(([, labType]) => labType === protezTuru)
    .map(([material]) => material);
  if (candidates.length === 0) return null;
  const used = candidates.find((m) =>
    patientIslemler.some((isl) => String(isl || '').startsWith(`${m} — `))
  );
  const name = used || candidates[0];
  for (const g of PROTEZ_3LEVEL) {
    const mat = (g.materials || []).find((m) => m.name === name);
    if (mat) return { name, stages: mat.stages.map(stripNo) };
  }
  return null;
}

const FINAL_GELEN_ITEMS = new Set([GLAZELI_PROTEZ, 'Bitmiş Protez', 'Gece Plağı']);

/** Klinik aşama kalıcı teslim / simantasyon mu (geçici, dentin provası ve resimantasyon hariç) */
export function isPermanentDeliveryInfo(info) {
  return Boolean(info?.isDelivery) && !info.isGecici && !info.isDentin && !info.isResimantasyon;
}

/**
 * Labdan gelen (açık) bir iş, bu klinik işlemle kullanılmış / tüketilmiş sayılır mı?
 * - Geçici Protez: yalnızca geçici simantasyonla kapanır (ara aşama kapatmaz).
 * - Final kalemler (Glaze'li Protez, Dentin Prova (Glaze'li), Bitmiş Protez, Gece Plağı):
 *   yalnızca kalıcı teslim / simantasyonla kapanır (ara aşama kapatmaz).
 * - Ara kalemler: aynı protez türündeki kendi klinik aşamasıyla, sonraki aşamalarla ya da teslimle kapanır.
 */
export function isLabItemConsumedByProcedure(item, islem) {
  const info = getLabAutomationForProcedure(islem);
  if (!item || !info?.protezTuru || info.protezTuru !== item.protezTuru) return false;
  const isAdi = String(item.isAdi || '').trim();
  const permanent = isPermanentDeliveryInfo(info);
  if (isAdi === 'Geçici Protez') return Boolean(info.isGecici);
  if (FINAL_GELEN_ITEMS.has(isAdi) || isAdi === DENTIN_GLAZELI) return permanent;

  const s = trLower(info.stage);
  const abutment = s.includes('abutment');
  const altyapi = s.includes('altyapı provası');
  const dentin = Boolean(info.isDentin);
  const monolitik = s.includes('monolitik zirkon provası');
  const kasik = s.includes('kişisel kaşık');
  const iskelet = s.includes('iskelet');
  const kapanis = s.includes('kapanış');
  const disli = s.includes('dişli prova');

  switch (isAdi) {
    case 'Abutment':
      return abutment || altyapi || dentin || monolitik || permanent;
    case 'Metal Altyapı':
    case 'Zirkonya Altyapı':
      return altyapi || dentin || permanent;
    case DENTIN_GLAZESIZ:
      return dentin || monolitik || permanent;
    case 'Kişisel Kaşık':
      return kasik || iskelet || kapanis || disli || permanent;
    case 'İskelet (Metal)':
      return iskelet || kapanis || disli || permanent;
    case 'Mum Duvar / Dişli Prova':
      return kapanis || disli || permanent;
    default:
      return false;
  }
}

/** Klinik kayıt lab işinin bütün dişlerini kapsıyor mu; diş yazılmamışsa yalnızca iki taraf da dişsiz ya da tüm çene ise */
function labTeethCovered(itemDisNo, recDisNo) {
  const item = parseRecordTeeth(itemDisNo);
  const rec = parseRecordTeeth(recDisNo);
  if (item.length > 0 && rec.length > 0) return item.every((t) => rec.includes(t));
  return [item, rec].every((t) => t.length === 0 || t.length === 32);
}

/**
 * Gönderim bekleyen iş klinikte geçilmiş mi: bu işten dönecek kalem daha ileri tarihli bir aşamada kullanıldıysa
 * iş laba çoktan gidip gelmiştir (ör. altyapı provası sonradan girildi, dentin provası da yapılmış).
 * Dişlerin bir kısmı ilerlediyse iş açık kalır. Kalıcı teslim ayrı kuralla kapanır (syncLabWithClinicRecords).
 */
export function isLabStepPassed(item, { islem, disNo, tarih, not = '' }) {
  const info = getLabAutomationForProcedure(islem);
  if (!info || info.nextStep === item.isAdi || isPermanentDeliveryInfo(info)) return false;
  const isoOk = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
  if (!isoOk(item.tarih) || !isoOk(tarih) || tarih <= item.tarih) return false;
  if (!labTeethCovered(item.disNo, getLabDisNo(islem, disNo, not))) return false;
  const step = getLabType(item.protezTuru)?.flow.steps.find((s) => s.name === item.isAdi);
  const donenler = [...(step?.expects || []), ...(step?.variants || []).flatMap((v) => v.expects)];
  return donenler.some(
    (isAdi) => isAdi !== 'Geçici Protez' && isLabItemConsumedByProcedure({ protezTuru: item.protezTuru, isAdi }, islem)
  );
}

/**
 * Lab işinin kapanışında hastaya işlenecek klinik kayıtları planlar.
 * delivered: true → "Teslim Edildi"; false → sonraki aşamaya / RPT'ye geçildi.
 * Dönüş: [{ islem, teslimEdildi }] (boş = işlenecek klinik aşama yok)
 *  - Teslim: dentin provası daha önce yapılmadıysa önce dentin provası, sonra teslim.
 *  - İlerletme: labdan gelen işin klinikte denendiği aşama (ör. Metal Altyapı → Metal Altyapı Provası).
 */
export function planClinicRecordsForLabClose({
  protezTuru,
  isAdi,
  delivered = false,
  nextStageName = '',
  patientIslemler = [],
  implantDestekli = false,
}) {
  // Abutment ile çıkan protez labda ayrılıp geri geldi → klinikte yeniden simante / vidalanır (primsiz)
  if (isAdi === AYRILMIS_PROTEZ_ITEM) {
    return delivered ? [{ islem: IMPLANT_RESIMANTASYON_ISLEM, teslimEdildi: true, primsiz: true }] : [];
  }
  // Labda tamir edilen sabit protez geri geldi → klinikte yeniden simante / vidalanır (primsiz).
  // implantDestekli: protez implant üstüyse implant resimantasyonu, değilse diş destekli resimantasyon.
  // Hareketli protez tamiri hastaya verilir; ayrıca klinik kayıt gerekmez.
  // Yeniden glaze (Glaze'li Protez) de aynı şekilde primsiz resimantasyondur; ikinci teslim primi oluşmaz.
  if (protezTuru === SABIT_TAMIR_TURU) {
    const tamirDonus = [TAMIR_GLAZELI, TAMIR_GLAZESIZ, TAMIR_EDILMIS_PROTEZ, GLAZELI_PROTEZ];
    if (!delivered || !tamirDonus.includes(isAdi)) return [];
    const islem = implantDestekli ? IMPLANT_RESIMANTASYON_ISLEM : SABIT_PROTEZ_RESIMANTASYON_ISLEM;
    return [{ islem, teslimEdildi: true, primsiz: true }];
  }
  if (protezTuru === HAREKETLI_TAMIR_TURU) return [];

  const mat = resolveClinicMaterial(protezTuru, patientIslemler);
  if (!mat) return [];
  const findStage = (pred) => mat.stages.find((st) => pred(trLower(st))) || '';
  const full = (stage) => (stage ? `${mat.name} — ${stage}` : '');
  const teslimStage = findStage((s) => s.includes('teslim'));
  const dentinStage = findStage((s) => s.includes('dentin prova') && !s.includes('teslim'));
  const item = String(isAdi || '');
  const isDentinItem = item.startsWith('Dentin Prova');

  // Hastaya teslim edilen bitmiş iş (Glaze'li protez, glaze'li dentin, bitmiş protez, gece plağı)
  const isFinal = FINAL_GELEN_ITEMS.has(item) || (isDentinItem && delivered);
  if (isFinal && delivered) {
    if (!teslimStage) return [];
    const dentinIslem = full(dentinStage);
    const dentinDone =
      !dentinIslem || patientIslemler.some((isl) => trLower(isl) === trLower(dentinIslem));
    return dentinDone
      ? [{ islem: full(teslimStage), teslimEdildi: true }]
      : // Dentin provası kaydı "Teslim Edildi" ile eklenir; teslim kaydı onun ardından otomatik oluşur
        [{ islem: dentinIslem, teslimEdildi: true, withFollowUp: true }];
  }

  let stage = '';
  if (item.includes('Altyapı')) {
    const kind = trLower(item.split(' ')[0]); // metal / zirkonya
    stage = findStage((s) => s.includes('altyapı provası') && s.includes(kind));
  } else if (isDentinItem) {
    stage = dentinStage || findStage((s) => s.includes('monolitik zirkon provası'));
  } else if (item === 'Abutment') {
    stage = findStage((s) => s.includes('abutment'));
  } else if (item === 'Geçici Protez') {
    stage = findStage((s) => s.includes('geçici'));
  } else if (item === 'Kişisel Kaşık') {
    stage = findStage((s) => s.includes('kişisel kaşık'));
  } else if (item === 'İskelet (Metal)') {
    stage = findStage((s) => s.includes('iskelet'));
  } else if (item === 'Mum Duvar / Dişli Prova') {
    stage = trLower(nextStageName).startsWith('kapanış')
      ? findStage((s) => s.includes('kapanış'))
      : findStage((s) => s.includes('dişli prova'));
  }
  return stage ? [{ islem: full(stage), teslimEdildi: false }] : [];
}

// RPT yanıtı, labdan tekrar beklenecek aşamayla birlikte taşınır: 'rpt' veya 'rpt:<aşama>'
export function isRptAction(action) {
  const a = String(action || '');
  return a === 'rpt' || a.startsWith('rpt:');
}

export function getRptStage(action) {
  const a = String(action || '');
  return a.startsWith('rpt:') ? a.slice(4).trim() : '';
}

export function buildRptAction(stage) {
  const s = String(stage || '').trim();
  return s ? `rpt:${s}` : 'rpt';
}

/** İşlem için RPT sonrası labdan tekrar beklenebilecek aşamalar */
export function getRptStageOptions(islem) {
  const info = getLabAutomationForProcedure(islem);
  return (getLabType(info?.protezTuru)?.flow?.gelenItems || []).filter((g) => !isAbutmentAyirmaItem(g));
}

/**
 * Lab sorusunun yanıtı eksikse hata mesajı; değilse ''.
 * - RPT seçilmiş ama aşaması seçilmemiş
 * - Protez tamirinde "nerede tamir edildi?" seçilmemiş
 */
export function getRptStageError(islem, action) {
  if (getLabAutomationForProcedure(islem)?.isTamir) {
    return action === 'none' || TAMIR_LAB_ACTIONS[action]
      ? ''
      : 'Lütfen protezin ağız içinde mi tamir edildiğini yoksa laba mı gideceğini seçiniz.';
  }
  // Yükseklik kontrolünde seçim zorunlu değil: boş / 'none' = ağız içinde bitti
  if (getLabAutomationForProcedure(islem)?.isYukseklikKontrolu) return '';
  if (!isRptAction(action) || getRptStage(action)) return '';
  return getRptStageOptions(islem).length > 0
    ? 'Lütfen RPT için hangi aşamanın labdan tekrar geleceğini seçiniz.'
    : '';
}

/** "Tamamlandı" / "RPT" yanıtına göre laba gidecek iş adı ('' = laba iş yok) */
export function resolveLabStepForAction(info, action) {
  if (!info || !action || action === 'none') return '';
  if (info.isTamir) return TAMIR_LAB_ACTIONS[action]?.step || '';
  if (info.isYukseklikKontrolu) return YUKSEKLIK_LAB_ACTIONS[action]?.step || '';
  if (isRptAction(action)) return REVIZYON_STEP_NAME;
  if (action === 'glaze') return info.glazeStep || GLAZE_STEP.name;
  return info.nextStep || '';
}

/** Bu yanıtla protez hastaya teslim edilmemiş sayılır mı (teslim primi işlenmez) */
export function isLabActionNotDelivered(action) {
  return isRptAction(action) || action === 'glaze';
}