import JSZip from 'jszip';
import { matchPatientName, normalizeTurkishForMatch } from './patientNameMatcher.js';

const IMAGE_EXT_RE = /\.(jpe?g|png|webp|bmp)$/i;

const BRACKET_LINE_RE =
  /^[\u200e\u200f\u202a-\u202e]*\[(\d{1,2}[./-]\d{1,2}[./-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)\]\s*(?:[-–]\s*)?(.+)$/i;

const DASH_LINE_RE =
  /^[\u200e\u200f\u202a-\u202e]*(\d{1,2}[./-]\d{1,2}[./-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)\s*[-–]\s+(.+)$/i;

const ATTACHED_TAG_RE = /<(?:eklendi|attached|ek):\s*([^>]+)>/i;
const ATTACHED_FILE_RE =
  /([^\s<>:"/\\|?*]+\.(?:jpe?g|png|webp|bmp))\s*\(\s*(?:dosya\s+ekli|dosya\s+eklendi|file\s+attached)\s*\)/i;
const STANDALONE_ATTACHED_RE = /\(\s*(?:dosya\s+ekli|dosya\s+eklendi|file\s+attached)\s*\)/gi;
const GENERIC_IMAGE_FILE_RE =
  /([A-Za-z0-9_.\- ]+\.(?:jpe?g|png|webp|bmp))/i;
const MEDIA_OMITTED_RE =
  /<görsel dahil edilmedi>|<gorsel dahil edilmedi>|<medya dahil edilmedi>|<media omitted>|<image omitted>/i;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatRawTimeHHMM(timeStr) {
  const m = String(timeStr || '')
    .trim()
    .match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!m) return '';
  let hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  const ap = (m[4] || '').toUpperCase();
  if (ap === 'PM' && hh < 12) hh += 12;
  if (ap === 'AM' && hh === 12) hh = 0;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
  return `${pad2(hh)}:${pad2(mm)}`;
}

function parseRawTimeToSeconds(timeStr) {
  const m = String(timeStr || '')
    .trim()
    .match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!m) return 0;
  let hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  const ss = m[3] ? parseInt(m[3], 10) : 0;
  const ap = (m[4] || '').toUpperCase();
  if (ap === 'PM' && hh < 12) hh += 12;
  if (ap === 'AM' && hh === 12) hh = 0;
  return hh * 3600 + mm * 60 + ss;
}

function detectSlashDateOrder(messages) {
  let seenFirstGt12 = false;
  let seenSecondGt12 = false;
  let sawAmPm = false;

  for (const m of messages) {
    if (/[AP]M$/i.test(m.rawTime || '')) sawAmPm = true;
    const slash = String(m.rawDate || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
    if (!slash) continue;
    const p1 = parseInt(slash[1], 10);
    const p2 = parseInt(slash[2], 10);
    if (p1 > 12) seenFirstGt12 = true;
    if (p2 > 12) seenSecondGt12 = true;
  }

  if (seenSecondGt12 && !seenFirstGt12) return 'MDY';
  if (seenFirstGt12 && !seenSecondGt12) return 'DMY';
  return sawAmPm ? 'MDY' : 'DMY';
}

function resolveDateIso(rawDate, fileName, slashOrder) {
  const f1 = String(fileName || '').match(/(20\d{2})-(\d{2})-(\d{2})/);
  if (f1) return `${f1[1]}-${f1[2]}-${f1[3]}`;

  const f2 = String(fileName || '').match(/(?:IMG|VID|WA)-(20\d{2})(\d{2})(\d{2})/i);
  if (f2) return `${f2[1]}-${f2[2]}-${f2[3]}`;

  const parts = String(rawDate || '').match(/^(\d{1,2})([./-])(\d{1,2})\2(\d{2,4})$/);
  if (!parts) return '';

  const a = parseInt(parts[1], 10);
  const sep = parts[2];
  const b = parseInt(parts[3], 10);
  let y = parseInt(parts[4], 10);
  if (y < 100) y += 2000;

  let month;
  let day;
  if (sep === '.' || sep === '-') {
    day = a;
    month = b;
  } else if (slashOrder === 'MDY') {
    month = a;
    day = b;
  } else {
    day = a;
    month = b;
  }

  if (month > 12 && day <= 12) {
    const tmp = month;
    month = day;
    day = tmp;
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  return `${y}-${pad2(month)}-${pad2(day)}`;
}

function buildTimestampMs(isoDate, rawTime) {
  if (!isoDate) return 0;
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return 0;
  const secs = parseRawTimeToSeconds(rawTime);
  const hh = Math.floor(secs / 3600);
  const mm = Math.floor((secs % 3600) / 60);
  const ss = secs % 60;
  return new Date(parts[0], parts[1] - 1, parts[2], hh, mm, ss).getTime();
}

function matchAvailableFile(candidateName, baseMap) {
  const clean = String(candidateName || '').trim().split('/').pop();
  if (!clean) return '';
  const exact = baseMap.get(clean.toLowerCase());
  if (exact) return exact;
  return clean;
}

function stripAttachmentTokens(body, detectedFile) {
  let out = String(body || '');
  out = out.replace(ATTACHED_TAG_RE, ' ');
  out = out.replace(ATTACHED_FILE_RE, ' ');
  out = out.replace(STANDALONE_ATTACHED_RE, ' ');
  out = out.replace(MEDIA_OMITTED_RE, ' ');
  if (detectedFile) {
    const base = detectedFile.split('/').pop();
    if (base) {
      const escaped = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp(escaped, 'gi'), ' ');
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function parseWhatsAppChatText(chatText, availableImageNames = []) {
  const baseMap = new Map();
  (availableImageNames || []).forEach((fullName) => {
    const clean = String(fullName || '').trim();
    if (!clean) return;
    const base = clean.split('/').pop().toLowerCase();
    baseMap.set(base, clean);
  });

  const lines = String(chatText || '').split(/\r?\n/);
  const messages = [];
  let current = null;

  for (const rawLine of lines) {
    const line = rawLine.replace(/[\u200e\u200f\u202a-\u202e]/g, '').trimEnd();
    const bMatch = line.match(BRACKET_LINE_RE);
    const dMatch = !bMatch ? line.match(DASH_LINE_RE) : null;
    const m = bMatch || dMatch;

    if (m) {
      const rawDate = m[1];
      const rawTime = m[2];
      const rest = m[3];
      const colonIdx = rest.indexOf(':');
      if (colonIdx > 0 && !rest.startsWith('- ')) {
        const sender = rest.slice(0, colonIdx).trim();
        const body = rest.slice(colonIdx + 1).trim();
        current = { rawDate, rawTime, sender, body };
        messages.push(current);
      } else {
        // System message (e.g. group created)
        current = null;
      }
    } else if (current && line.trim()) {
      current.body = `${current.body}\n${line.trim()}`;
    }
  }

  const slashOrder = detectSlashDateOrder(messages);
  let missingMediaCount = 0;

  const parsedEvents = messages.map((msg, idx) => {
    const tagMatch = msg.body.match(ATTACHED_TAG_RE);
    const attachedMatch = msg.body.match(ATTACHED_FILE_RE);
    let candidateFile = tagMatch?.[1] || attachedMatch?.[1] || '';

    if (!candidateFile && availableImageNames.length > 0) {
      const generic = msg.body.match(GENERIC_IMAGE_FILE_RE);
      if (generic?.[1]) {
        const key = generic[1].trim().split('/').pop().toLowerCase();
        if (baseMap.has(key)) candidateFile = generic[1].trim();
      }
    }

    const matchedFile = candidateFile ? matchAvailableFile(candidateFile, baseMap) : '';
    const isImageAttachment = Boolean(matchedFile && IMAGE_EXT_RE.test(matchedFile));
    const hasOmittedMedia = !isImageAttachment && MEDIA_OMITTED_RE.test(msg.body);
    if (hasOmittedMedia) missingMediaCount += 1;

    const caption = stripAttachmentTokens(msg.body, matchedFile);
    const filmTarihi = resolveDateIso(msg.rawDate, matchedFile, slashOrder);
    const filmSaati = formatRawTimeHHMM(msg.rawTime);
    const tsMs = buildTimestampMs(filmTarihi, msg.rawTime);

    return {
      idx,
      sender: msg.sender,
      filmTarihi,
      filmSaati,
      tsMs,
      matchedFile,
      isImageAttachment,
      caption,
    };
  });

  // Pair uncaptioned images with adjacent standalone text from the same sender within 120s
  const consumedTextIdx = new Set();
  const PAIR_MS = 120 * 1000;

  for (let i = 0; i < parsedEvents.length; i += 1) {
    const ev = parsedEvents[i];
    if (!ev.isImageAttachment || ev.caption) continue;

    // Look forward first, then backward
    for (const dir of [1, -1]) {
      const j = i + dir;
      if (j < 0 || j >= parsedEvents.length) continue;
      if (consumedTextIdx.has(j)) continue;
      const peer = parsedEvents[j];
      if (peer.isImageAttachment || !peer.caption) continue;
      if (peer.sender !== ev.sender) continue;
      if (Math.abs(peer.tsMs - ev.tsMs) <= PAIR_MS) {
        ev.caption = peer.caption;
        consumedTextIdx.add(j);
        break;
      }
    }
  }

  const imageEntries = parsedEvents
    .filter((ev) => ev.isImageAttachment)
    .map((ev) => ({
      fileName: ev.matchedFile,
      sender: ev.sender,
      filmTarihi: ev.filmTarihi,
      filmSaati: ev.filmSaati || '',
      tsMs: ev.tsMs || 0,
      rawCaption: ev.caption,
    }));

  return {
    imageEntries,
    missingMediaCount,
    totalMessages: parsedEvents.length,
  };
}

function guessDateFromFileName(fileName) {
  const f1 = String(fileName || '').match(/(20\d{2})-(\d{2})-(\d{2})/);
  if (f1) return `${f1[1]}-${f1[2]}-${f1[3]}`;
  const f2 = String(fileName || '').match(/(?:IMG|VID|WA)-(20\d{2})(\d{2})(\d{2})/i);
  if (f2) return `${f2[1]}-${f2[2]}-${f2[3]}`;
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function guessTimeFromFileName(fileName) {
  const m = String(fileName || '').match(/(?:PHOTO|IMG|VID)-(20\d{2})-(\d{2})-(\d{2})-(\d{2})-(\d{2})-(\d{2})/i);
  if (m) return `${m[4]}:${m[5]}`;
  return '';
}

export function markBurstDuplicates(items = [], { windowMs = 120 * 1000 } = {}) {
  const result = (items || []).map((it) => ({
    ...it,
    isDuplicate: false,
    duplicateReason: '',
  }));

  const groups = new Map();
  result.forEach((it, idx) => {
    const senderNorm = normalizeTurkishForMatch(it.sender);
    const nameNorm = normalizeTurkishForMatch(it.parsedName);
    const dateKey = String(it.filmTarihi || '').trim();
    if (!senderNorm || !nameNorm) return;
    const key = `${senderNorm}::${nameNorm}::${dateKey}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(idx);
  });

  const getItemSize = (it) => Number(it?.blob?.size ?? it?.fileSize ?? 0) || 0;

  for (const indices of groups.values()) {
    if (indices.length < 2) continue;

    const sortedIndices = [...indices].sort((ia, ib) => {
      const ta = Number(result[ia].tsMs) || 0;
      const tb = Number(result[ib].tsMs) || 0;
      if (ta !== tb) return ta - tb;
      return ia - ib;
    });

    const clusters = [];
    let currentCluster = [sortedIndices[0]];

    for (let k = 1; k < sortedIndices.length; k += 1) {
      const prevIdx = currentCluster[currentCluster.length - 1];
      const curIdx = sortedIndices[k];
      const prevTs = Number(result[prevIdx].tsMs) || 0;
      const curTs = Number(result[curIdx].tsMs) || 0;

      if (prevTs === 0 || curTs === 0 || Math.abs(curTs - prevTs) <= windowMs) {
        currentCluster.push(curIdx);
      } else {
        clusters.push(currentCluster);
        currentCluster = [curIdx];
      }
    }
    clusters.push(currentCluster);

    for (const cluster of clusters) {
      if (cluster.length < 2) continue;

      let bestPos = 0;
      let bestSize = getItemSize(result[cluster[0]]);
      for (let p = 1; p < cluster.length; p += 1) {
        const size = getItemSize(result[cluster[p]]);
        if (size >= bestSize) {
          bestSize = size;
          bestPos = p;
        }
      }

      const keepIdx = cluster[bestPos];
      for (const idx of cluster) {
        if (idx === keepIdx) continue;
        result[idx].isDuplicate = true;
        result[idx].duplicateReason =
          'Aynı gönderen tarafından saniyeler içinde tekrar gönderilmiş kopya';
      }
    }
  }

  return result;
}

export async function parseWhatsAppZipFile(file, existingPatients = []) {
  const zip = await JSZip.loadAsync(file);
  const allFiles = [];

  zip.forEach((relPath, zipEntry) => {
    if (!zipEntry.dir) allFiles.push({ relPath, zipEntry });
  });

  const chatEntry =
    allFiles.find((f) => /(?:^|\/)(?:_chat|chat)\.txt$/i.test(f.relPath)) ||
    allFiles.find((f) => /\.txt$/i.test(f.relPath));

  const imageEntries = allFiles.filter(
    (f) => IMAGE_EXT_RE.test(f.relPath) && !f.relPath.startsWith('__MACOSX/')
  );
  const availableImageNames = imageEntries.map((f) => f.relPath);

  let parsedChat = { imageEntries: [], missingMediaCount: 0, totalMessages: 0 };
  if (chatEntry) {
    const chatText = await chatEntry.zipEntry.async('string');
    parsedChat = parseWhatsAppChatText(chatText, availableImageNames);
  }

  const chatMetaByPath = new Map();
  parsedChat.imageEntries.forEach((entry) => {
    const key = entry.fileName.toLowerCase();
    if (!chatMetaByPath.has(key)) chatMetaByPath.set(key, entry);
  });

  const items = [];
  for (const img of imageEntries) {
    const blob = await img.zipEntry.async('blob');
    const meta = chatMetaByPath.get(img.relPath.toLowerCase()) || null;
    const rawCaption = meta?.rawCaption || '';
    const matchRes = matchPatientName(rawCaption, existingPatients);
    const { parsed } = matchRes;

    items.push({
      id: `zip_${img.relPath}`,
      fileName: img.relPath.split('/').pop() || img.relPath,
      relPath: img.relPath,
      blob,
      filmTarihi: parsed.filmTarihi || meta?.filmTarihi || guessDateFromFileName(img.relPath),
      filmSaati:
        parsed.filmSaati ||
        (parsed.filmTarihi ? '' : meta?.filmSaati || guessTimeFromFileName(img.relPath)),
      tsMs: meta?.tsMs || 0,
      sender: meta?.sender || '',
      rawCaption,
      parsedName: parsed.parsedName,
      parsedNote: parsed.parsedNote,
      filmTuru: parsed.filmTuru || 'Panoramik',
      disNo: parsed.disNo || '',
      action: matchRes.action,
      matchedPatient: matchRes.matchedPatient || '',
      confidence: matchRes.confidence || 0,
      candidates: matchRes.candidates || [],
      ayniAdli: Boolean(matchRes.ayniAdli),
    });
  }

  const dedupedItems = markBurstDuplicates(items);
  const duplicateCount = dedupedItems.filter((it) => it.isDuplicate).length;

  return {
    items: dedupedItems,
    totalImages: imageEntries.length,
    duplicateCount,
    missingMediaCount: parsedChat.missingMediaCount,
    chatFileFound: Boolean(chatEntry),
  };
}
