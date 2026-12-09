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
    ],
    gelenItems: ['Abutment', altyapi, DENTIN_GLAZELI, DENTIN_GLAZESIZ, GLAZELI_PROTEZ],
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

const HAREKETLI_TAMIR = { name: 'Tamir / Besleme', expects: ['Tamir Edilmiş Protez'] };

export const LAB_GROUPS = [
  {
    title: 'İmplant Üstü',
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
          ],
          gelenItems: ['Abutment', DENTIN_GLAZELI, DENTIN_GLAZESIZ, GLAZELI_PROTEZ],
          nextStepByGelen: {
            Abutment: '2. Ölçü (Abutment Ölçüsü)',
            [DENTIN_GLAZESIZ]: GLAZE_STEP.name,
          },
        },
      },
    ],
  },
  {
    title: 'Sabit (Kron / Köprü)',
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
  {
    title: 'Hareketli',
    types: [
      {
        name: 'Total Protez',
        flow: {
          lab: 'Hacı Abi',
          steps: [
            { name: '1. Ölçü (Metal Kaşık)', expects: ['Kişisel Kaşık'] },
            { name: '2. Ölçü (Kişisel Kaşık)', renk: true, expects: ['Mum Duvar / Dişli Prova'] },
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

const LAB_NOTE_TAG_RE = /\s*\[(?:LabBeklenen|HastaBilgilendirildi|SonrakiAsama|TeslimEdildi)(?::[^\]]*)?\]/gi;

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

  return [clean, ...tags].filter(Boolean).join('\n');
}

export function resolvePendingExpectsForLabItem(item) {
  if (!item) return [];
  const meta = parseLabNoteMetadata(item.not);
  if (meta.pendingExpects !== null) return meta.pendingExpects;
  return getDefaultExpectsForStep(item.protezTuru, item.isAdi);
}
