// Türkçe karakter ve yazım hatası toleranslı hasta adı çözümleyici ve eşleştirici.
// Hem tarayıcı (React) hem Node.js (whatsapp-bridge) tarafından ortak kullanılır.

const VALID_FDI_TEETH = new Set([
  18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28,
  48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38,
  55, 54, 53, 52, 51, 61, 62, 63, 64, 65,
  85, 84, 83, 82, 81, 71, 72, 73, 74, 75,
]);

const NOISE_EXACT = new Set([
  'bu mesaj silindi',
  'this message was deleted',
  'gorsel dahil edilmedi',
  'media omitted',
  'image omitted',
  'merhaba',
  'selam',
  'tesekkurler',
  'tamam',
  'ok',
]);

const CLINICAL_PHRASES = [
  'kontrol filmi',
  'kontrol rontgeni',
  'kontrol rontgen',
  'implant sonrasi',
  'implant oncesi',
  'cekim sonrasi',
  'cekim oncesi',
  'kanal sonrasi',
  'kanal oncesi',
  'tedavi sonrasi',
  'tedavi oncesi',
  'panoramik film',
  'panoramik rontgen',
  'periapikal film',
  'periapikal rontgen',
  'yeni cekim',
  'yeni film',
  'eski film',
  'tekrar cekim',
  'ilk muayene',
];

const CLINICAL_WORDS = new Set([
  'kontrol',
  'kont',
  'filmi',
  'film',
  'panoramik',
  'pano',
  'opg',
  'periapikal',
  'rvg',
  'cbct',
  'tomografi',
  'bitewing',
  'sefalometrik',
  'sefalo',
  'rontgen',
  'rontgeni',
  'oncesi',
  'sonrasi',
  'tekrar',
  'dis',
  'rk',
  'implant',
  'protez',
  'kanal',
  'cekim',
  'dolgu',
  'kaplama',
  'zirkonyum',
  'sinus',
  'ortodonti',
]);

const COMBINED_DURATION_RE = /^\d+\s*(?:ay|hafta|gun|yil)$/;
const DURATION_UNIT_RE = /^(?:ay|hafta|gun|yil)$/;

export function normalizeTurkishForMatch(str) {
  return String(str || '')
    .replace(/[İIı]/g, 'i')
    .replace(/[Şş]/g, 's')
    .replace(/[Çç]/g, 'c')
    .replace(/[Ğğ]/g, 'g')
    .replace(/[Öö]/g, 'o')
    .replace(/[Üü]/g, 'u')
    .replace(/[Ââ]/g, 'a')
    .replace(/[Îî]/g, 'i')
    .replace(/[Ûû]/g, 'u')
    .toLowerCase()
    .replace(/[-_/.,;:()[\]{}]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function toTurkishTitleCase(str) {
  const clean = String(str || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  const capWord = (word) => {
    if (!word) return '';
    const lower = word.toLocaleLowerCase('tr-TR');
    return lower.charAt(0).toLocaleUpperCase('tr-TR') + lower.slice(1);
  };

  return clean
    .split(' ')
    .map((token) =>
      token
        .split('-')
        .map((part) => capWord(part))
        .join('-')
    )
    .join(' ');
}

function levenshtein(a, b) {
  if (a === b) return 0;
  const al = a.length;
  const bl = b.length;
  if (al === 0) return bl;
  if (bl === 0) return al;

  let prev = Array.from({ length: bl + 1 }, (_, i) => i);
  let curr = new Array(bl + 1);

  for (let i = 1; i <= al; i += 1) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= bl; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[bl];
}

function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return Math.max(0, 1 - levenshtein(a, b) / maxLen);
}

function computeTokenPairSimilarity(tokensA, tokensB) {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  const used = new Set();
  let total = 0;

  for (const tA of tokensA) {
    let best = 0;
    let bestIdx = -1;
    for (let i = 0; i < tokensB.length; i += 1) {
      if (used.has(i)) continue;
      const sim = similarity(tA, tokensB[i]);
      if (sim > best) {
        best = sim;
        bestIdx = i;
      }
    }
    if (bestIdx !== -1 && best >= 0.45) {
      used.add(bestIdx);
      total += best;
    }
  }

  return total / Math.max(tokensA.length, tokensB.length);
}

function detectFilmType(normText) {
  if (/\b(periapikal|rvg)\b/.test(normText)) return 'Periapikal';
  if (/\b(cbct|tomografi|3d|volumetrik)\b/.test(normText)) return 'Tomografi (CBCT)';
  if (/\b(bitewing|isirik)\b/.test(normText)) return 'Bitewing';
  if (/\b(sefalometrik|sefalo)\b/.test(normText)) return 'Sefalometrik';
  if (/\b(agiz ici|intraoral|fotograf|foto)\b/.test(normText)) return 'Ağız İçi Fotoğraf';
  return 'Panoramik';
}

export function parseWhatsAppFilmCaption(rawCaption) {
  const cleanedRaw = String(rawCaption || '')
    .replace(/[\u200e\u200f\u202a-\u202e]/g, '')
    .replace(/<görsel dahil edilmedi>|<gorsel dahil edilmedi>|<media omitted>|<image omitted>/gi, ' ')
    .replace(/\(\s*(?:dosya\s+ekli|dosya\s+eklendi|file\s+attached)\s*\)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const normAll = normalizeTurkishForMatch(cleanedRaw);
  const filmTuru = detectFilmType(normAll);

  if (!cleanedRaw || NOISE_EXACT.has(normAll) || normAll.replace(/[0-9\s]/g, '').length < 2) {
    return {
      rawCaption: cleanedRaw,
      parsedName: '',
      parsedNote: '',
      filmTuru,
      disNo: '',
      isLikelyNoise: true,
    };
  }

  const origWords = cleanedRaw.split(' ').filter(Boolean);
  const wordMeta = origWords.map((orig) => ({
    orig,
    norm: normalizeTurkishForMatch(orig),
  }));

  const keptNameWords = [];
  const extractedNotes = [];
  const extractedTeeth = [];

  for (let i = 0; i < wordMeta.length; i += 1) {
    const cur = wordMeta[i];
    const next = wordMeta[i + 1];

    if (next && CLINICAL_PHRASES.includes(`${cur.norm} ${next.norm}`)) {
      extractedNotes.push(`${cur.orig} ${next.orig}`);
      i += 1;
      continue;
    }

    if (COMBINED_DURATION_RE.test(cur.norm)) {
      extractedNotes.push(cur.orig);
      continue;
    }

    if (/^\d+$/.test(cur.norm) && next && DURATION_UNIT_RE.test(next.norm)) {
      extractedNotes.push(`${cur.orig} ${next.orig}`);
      i += 1;
      continue;
    }

    if (/^\d{1,2}$/.test(cur.norm)) {
      const n = Number(cur.norm);
      const nextIsToothCtx =
        next && (next.norm === 'dis' || next.norm === 'kontrol' || next.norm === 'periapikal' || next.norm === 'kanal');
      const prevIsToothCtx =
        i > 0 && (wordMeta[i - 1].norm === 'dis' || wordMeta[i - 1].norm === 'no' || wordMeta[i - 1].norm === 'periapikal');

      if (VALID_FDI_TEETH.has(n) && (filmTuru === 'Periapikal' || nextIsToothCtx || prevIsToothCtx || i >= 2)) {
        extractedTeeth.push(n);
        continue;
      }
      if (next && CLINICAL_WORDS.has(next.norm)) {
        extractedNotes.push(cur.orig);
        continue;
      }
    }

    if (CLINICAL_WORDS.has(cur.norm)) {
      extractedNotes.push(cur.orig);
      continue;
    }

    keptNameWords.push(cur.orig);
  }

  const parsedName = toTurkishTitleCase(keptNameWords.join(' '));
  const rawNoteStr = extractedNotes.join(' ').trim();
  const parsedNote = rawNoteStr
    ? rawNoteStr.charAt(0).toLocaleUpperCase('tr-TR') + rawNoteStr.slice(1).toLocaleLowerCase('tr-TR')
    : '';
  const uniqueTeeth = [...new Set(extractedTeeth)].sort((a, b) => a - b);

  return {
    rawCaption: cleanedRaw,
    parsedName,
    parsedNote,
    filmTuru,
    disNo: uniqueTeeth.join(', '),
    isLikelyNoise: !parsedName || normalizeTurkishForMatch(parsedName).replace(/[0-9\s]/g, '').length < 2,
  };
}

export function scorePatientCandidate(queryName, candidateName) {
  const normQ = normalizeTurkishForMatch(queryName);
  const normC = normalizeTurkishForMatch(candidateName);
  if (!normQ || !normC) return { score: 0, reason: '' };
  if (normQ === normC) return { score: 1, reason: 'Tam eşleşme' };

  const tokensQ = normQ.split(' ').filter(Boolean);
  const tokensC = normC.split(' ').filter(Boolean);

  const fullSim = similarity(normQ, normC);
  const sortedSim = similarity([...tokensQ].sort().join(' '), [...tokensC].sort().join(' ')) * 0.96;
  const tokenPairSim = computeTokenPairSimilarity(tokensQ, tokensC);

  let bestScore = Math.max(fullSim, sortedSim, tokenPairSim);
  let reason = fullSim >= tokenPairSim ? 'Benzer yazım' : 'İsim/soyisim uyumu';

  if (tokensQ.length >= 3 && tokensC.length >= 2 && tokensQ.length > tokensC.length) {
    const prefixNorm = tokensQ.slice(0, tokensC.length).join(' ');
    const prefixSim = computeTokenPairSimilarity(tokensQ.slice(0, tokensC.length), tokensC);
    const prefixFull = similarity(prefixNorm, normC);
    const pBest = Math.max(prefixSim, prefixFull);
    if (pBest >= 0.92 && pBest * 0.94 > bestScore) {
      bestScore = pBest * 0.94;
      reason = 'İlk ad-soyad eşleşmesi';
    }
  }

  return {
    score: Number(bestScore.toFixed(4)),
    reason,
  };
}

export function matchPatientName(
  rawCaption,
  existingPatients = [],
  { autoThreshold = 0.86, reviewThreshold = 0.62, minGap = 0.08 } = {}
) {
  const parsed = parseWhatsAppFilmCaption(rawCaption);
  const uniqueNames = [
    ...new Set((existingPatients || []).map((p) => String(p || '').trim()).filter(Boolean)),
  ];

  if (parsed.isLikelyNoise || !parsed.parsedName) {
    return {
      parsed,
      action: 'review',
      matchedPatient: null,
      confidence: 0,
      candidates: [],
    };
  }

  const scored = uniqueNames
    .map((hastaAdi) => {
      const { score, reason } = scorePatientCandidate(parsed.parsedName, hastaAdi);
      return { hastaAdi, score, reason };
    })
    .filter((c) => c.score >= reviewThreshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const top1 = scored[0] || null;
  const top2 = scored[1] || null;

  if (
    top1 &&
    top1.score >= autoThreshold &&
    (!top2 || top1.score - top2.score >= minGap || top1.score >= 0.99)
  ) {
    return {
      parsed,
      action: 'auto_match',
      matchedPatient: top1.hastaAdi,
      confidence: top1.score,
      candidates: scored,
    };
  }

  if (top1 && top1.score >= reviewThreshold) {
    return {
      parsed,
      action: 'review',
      matchedPatient: null,
      confidence: top1.score,
      candidates: scored,
    };
  }

  return {
    parsed,
    action: 'new_patient',
    matchedPatient: null,
    confidence: top1 ? top1.score : 0,
    candidates: scored,
  };
}
