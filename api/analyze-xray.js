import { createClient } from '@supabase/supabase-js';

const SYSTEM_PROMPT = `Sen uzman bir diş hekimi radyoloji asistanısın. Sana verilen panoramik veya periapikal diş röntgenini analiz ederek YALNIZCA aşağıdaki 9 kesin kategoriye göre JSON çıktısı üretmelisin:

Kategoriler:
1. "cekim": Çekilmiş / eksik diş boşlukları.
2. "implant": Çene kemiği içindeki dental implant vidaları.
3. "kanal": Kök kanal dolgusu (radyoopak güta-perka) bulunan dişler.
4. "dolgu": Radyoopak veya belirgin koronal dolgu restorasyonları.
5. "porselen_kron": Doğal diş üstü kron veya köprüler (varsayılan sabit protez kategorisi).
6. "zirkon_kron": Yalnızca radyografik olarak zirkon olduğu çok belirginse kullan.
7. "implant_ustu_porselen": Tüm implant üstü kron ve köprüler için varsayılan kategori.
8. "gomulu": Sürmemiş / gömülü dişler (özellikle 18, 28, 38, 48 veya gömülü kaninler).
9. "kok_artigi": Kuron kısmı kırılmış / çürümüş yalnızca kök artığı (radix) kalan dişler.

FDI Panoramik Yön Haritası:
- Görselin SOL ÜST çeyreği (hastanın sağı): 18, 17, 16, 15, 14, 13, 12, 11
- Görselin SAĞ ÜST çeyreği (hastanın solu): 21, 22, 23, 24, 25, 26, 27, 28
- Görselin SOL ALT çeyreği (hastanın sağı): 48, 47, 46, 45, 44, 43, 42, 41
- Görselin SAĞ ALT çeyreği (hastanın solu): 31, 32, 33, 34, 35, 36, 37, 38

Köprü / Kanat Kuralı:
- İmplant destekli köprü varsa: Vida görülen dişleri "implant" dizisine, aradaki gövde veya serbest uçtaki kanat boşluklarını "cekim" dizisine, köprünün tüm üyelerini (hem implantlı hem gövde/kanat üyelerini) "implant_ustu_porselen" dizisine yaz.
- Doğal diş destekli köprü varsa: Eksik gövde/kanat dişini "cekim" dizisine, köprünün tüm üyelerini (destek dişler + gövde/kanat) "porselen_kron" dizisine yaz.

Periapikal Film Kuralı:
- Eğer film türü "Periapikal" ise YALNIZCA filmde gerçekten görünen dişleri ve boşlukları değerlendir; film kadrajında yer almayan diğer kadranları veya dişleri KESİNLİKLE "cekim" olarak işaretleme.

Uyarılar ("warnings"):
- Özellikle mesial devrilme, komşu diş kayması veya geniş çekim boşlukları nedeniyle FDI diş numarası kaymış olabilecek şüpheli bölgeleri kısa Türkçe maddeler halinde "warnings" dizisine yaz.

Çıktı Şeması (yalnızca geçerli JSON döndür):
{
  "findings": {
    "cekim": [],
    "implant": [],
    "kanal": [],
    "dolgu": [],
    "porselen_kron": [],
    "zirkon_kron": [],
    "implant_ustu_porselen": [],
    "gomulu": [],
    "kok_artigi": []
  },
  "warnings": [],
  "summary": ""
}`;

const VALID_FDI_SET = new Set([
  18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28,
  48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38,
  55, 54, 53, 52, 51, 61, 62, 63, 64, 65,
  85, 84, 83, 82, 81, 71, 72, 73, 74, 75,
]);

const FINDING_KEYS = [
  'cekim',
  'implant',
  'kanal',
  'dolgu',
  'porselen_kron',
  'zirkon_kron',
  'implant_ustu_porselen',
  'gomulu',
  'kok_artigi',
];

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
// Vercel gövde sınırı ~4.5 MB; base64 ~%33 şişirir -> ~3 MB ham görsel.
const MAX_IMAGE_BASE64_LENGTH = 4 * 1024 * 1024;
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const MAX_WARNINGS = 20;
const MAX_TEXT_LENGTH = 1000;

function parseEmailList(raw) {
  return new Set(
    String(raw || '')
      .split(/[,;\s]+/)
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  );
}

function readPositiveInt(raw, fallback) {
  const n = Number.parseInt(String(raw || ''), 10);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

async function consumeAiQuota({ supabaseUrl, supabaseAnonKey, token }) {
  const dailyLimit = readPositiveInt(process.env.AI_DAILY_LIMIT, 100);
  const perMinuteLimit = readPositiveInt(process.env.AI_PER_MINUTE_LIMIT, 5);

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const countSince = async (ms) => {
    const { count, error } = await userClient
      .from('ai_kullanim')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', new Date(Date.now() - ms).toISOString());
    if (error) throw error;
    return count || 0;
  };

  try {
    const [lastMinute, lastDay] = await Promise.all([
      countSince(60 * 1000),
      countSince(24 * 60 * 60 * 1000),
    ]);
    if (lastMinute >= perMinuteLimit) {
      return { ok: false, status: 429, error: 'Çok sık analiz isteği gönderildi. Lütfen bir dakika sonra tekrar deneyiniz.' };
    }
    if (lastDay >= dailyLimit) {
      return { ok: false, status: 429, error: `Günlük yapay zekâ analiz sınırına (${dailyLimit}) ulaşıldı.` };
    }
    const { error: insErr } = await userClient.from('ai_kullanim').insert({ islem: 'analyze-xray' });
    if (insErr) throw insErr;
    return { ok: true };
  } catch (err) {
    console.error('AI kota kontrolü başarısız:', err);
    return {
      ok: false,
      status: 503,
      error:
        'Yapay zekâ kullanım kotası doğrulanamadı. Yönetici supabase_schema.sql dosyasını (ai_kullanim tablosu) çalıştırmalıdır.',
    };
  }
}

function sanitizeToothArray(arr) {
  if (!Array.isArray(arr)) return [];
  const out = new Set();
  arr.forEach((v) => {
    const n = Number(v);
    if (Number.isInteger(n) && VALID_FDI_SET.has(n)) {
      out.add(n);
    }
  });
  return [...out];
}

const EXCLUDED_MODEL_TOKENS = [
  'embedding',
  'imagen',
  'veo',
  'tts',
  'audio',
  'live',
  'aqa',
];

let cachedModelDiscovery = { apiKey: '', models: [], fetchedAt: 0 };
const MODEL_CACHE_TTL_MS = 5 * 60 * 1000;

function extractVersionScore(modelName) {
  const match = String(modelName || '').match(/gemini-(\d+(?:\.\d+)?)/i);
  return match ? parseFloat(match[1]) : 0;
}

function getModelTier(modelName) {
  const lower = String(modelName || '').toLocaleLowerCase('en-US');
  if (lower.includes('flash-lite')) return 2;
  if (lower.includes('flash')) return 1;
  if (lower.includes('pro')) return 3;
  return 4;
}

function sortDiscoveredModels(models) {
  return [...models].sort((a, b) => {
    const tierDiff = getModelTier(a) - getModelTier(b);
    if (tierDiff !== 0) return tierDiff;
    const verDiff = extractVersionScore(b) - extractVersionScore(a);
    if (verDiff !== 0) return verDiff;
    const aPreview = /preview|exp/i.test(a) ? 1 : 0;
    const bPreview = /preview|exp/i.test(b) ? 1 : 0;
    if (aPreview !== bPreview) return aPreview - bPreview;
    return b.localeCompare(a);
  });
}

async function discoverCandidateModels(apiKey) {
  const envModel = String(process.env.GEMINI_MODEL || '').trim();
  const now = Date.now();

  let discovered = [];
  if (
    cachedModelDiscovery.apiKey === apiKey &&
    cachedModelDiscovery.models.length > 0 &&
    now - cachedModelDiscovery.fetchedAt < MODEL_CACHE_TTL_MS
  ) {
    discovered = cachedModelDiscovery.models;
  } else {
    try {
      const listRes = await fetch('https://generativelanguage.googleapis.com/v1beta/models', {
        method: 'GET',
        headers: { 'x-goog-api-key': apiKey },
      });
      if (listRes.ok) {
        const listJson = await listRes.json();
        const eligible = (listJson?.models || [])
          .filter((m) => {
            const methods = Array.isArray(m?.supportedGenerationMethods)
              ? m.supportedGenerationMethods
              : [];
            if (!methods.includes('generateContent')) return false;
            const shortName = String(m?.name || '')
              .replace(/^models\//i, '')
              .toLocaleLowerCase('en-US');
            if (!shortName.includes('gemini')) return false;
            return !EXCLUDED_MODEL_TOKENS.some((tok) => shortName.includes(tok));
          })
          .map((m) => String(m.name || '').replace(/^models\//i, '').trim())
          .filter(Boolean);

        discovered = sortDiscoveredModels(eligible);
        if (discovered.length > 0) {
          cachedModelDiscovery = { apiKey, models: discovered, fetchedAt: now };
        }
      }
    } catch {
      // ignore discovery error and use fallback list below
    }
  }

  const fallbackModels = [
    'gemini-3-flash',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-3-pro',
  ];
  const combined = [
    ...(envModel ? [envModel] : []),
    ...(discovered.length > 0 ? discovered : fallbackModels),
  ];
  return [...new Set(combined)];
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Yalnızca POST istekleri kabul edilir.' });
  }

  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Yetkilendirme tokenı eksik.' });
  }

  const supabaseUrl = String(
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
  ).trim();
  const supabaseAnonKey = String(
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''
  ).trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    return res.status(500).json({ error: 'Sunucu Supabase yapılandırması eksik.' });
  }

  let authUser = null;
  try {
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userErr } = await supabase.auth.getUser(token);
    if (userErr || !userData?.user) {
      return res.status(401).json({ error: 'Geçersiz veya süresi dolmuş oturum.' });
    }
    authUser = userData.user;
  } catch {
    return res.status(401).json({ error: 'Oturum doğrulanamadı.' });
  }

  if (!authUser.email_confirmed_at && !authUser.confirmed_at) {
    return res.status(403).json({ error: 'E-posta adresi doğrulanmamış hesaplar yapay zekâ analizini kullanamaz.' });
  }

  const allowedEmails = parseEmailList(process.env.AI_ALLOWED_EMAILS);
  if (allowedEmails.size > 0 && !allowedEmails.has(String(authUser.email || '').toLowerCase())) {
    return res.status(403).json({ error: 'Bu hesap yapay zekâ röntgen analizi için yetkili değil.' });
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(500).json({
      error:
        'Sunucuda GEMINI_API_KEY tanımlı değil. Lütfen Vercel proje ayarlarından GEMINI_API_KEY ortam değişkenini ekleyin.',
    });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const imageBase64 = String(body.imageBase64 || '').trim();
  const mimeType = String(body.mimeType || 'image/jpeg').trim().toLowerCase();
  const filmType = String(body.filmType || '').trim() === 'Periapikal' ? 'Periapikal' : 'Panoramik';

  if (!imageBase64) {
    return res.status(400).json({ error: 'Röntgen görseli (imageBase64) gönderilmedi.' });
  }
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return res.status(400).json({ error: 'Desteklenmeyen görsel türü. Yalnızca JPEG, PNG veya WEBP kabul edilir.' });
  }
  if (imageBase64.length > MAX_IMAGE_BASE64_LENGTH || !BASE64_RE.test(imageBase64)) {
    return res.status(413).json({ error: 'Röntgen görseli geçersiz veya çok büyük (en fazla ~3 MB).' });
  }

  // Kullanıcı başına kota: kayıt açık olduğu için her hesabın Gemini kotasını sınırsız
  // tüketmesini engeller. Sorgular kullanıcının kendi tokenıyla yapılır (RLS geçerli).
  const quota = await consumeAiQuota({ supabaseUrl, supabaseAnonKey, token });
  if (!quota.ok) {
    return res.status(quota.status).json({ error: quota.error });
  }

  const buildEndpoint = (targetModel) =>
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      targetModel
    )}:generateContent`;

  const payloadBody = JSON.stringify({
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `${SYSTEM_PROMPT}\n\nFilm Türü: ${filmType}. Lütfen bu diş röntgenini inceleyip yalnızca belirtilen JSON şemasıyla bulguları döndür.`,
          },
          {
            inlineData: {
              mimeType,
              data: imageBase64,
            },
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.1,
    },
  });

  try {
    const candidateModels = await discoverCandidateModels(apiKey);

    const postWithHeaders = async (targetModel, authHeaders) => {
      const resp = await fetch(buildEndpoint(targetModel), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: payloadBody,
      });
      const text = await resp.text();
      return { resp, text };
    };

    const callModel = async (targetModel) => {
      let result = await postWithHeaders(targetModel, { 'x-goog-api-key': apiKey });
      if (
        !result.resp.ok &&
        apiKey.startsWith('AQ.') &&
        [401, 403].includes(result.resp.status)
      ) {
        result = await postWithHeaders(targetModel, {
          Authorization: `Bearer ${apiKey}`,
        });
      }
      return result;
    };

    let geminiRes = null;
    let rawText = '';
    let usedModel = '';
    const attempts = [];

    for (const modelName of candidateModels) {
      const attempt = await callModel(modelName);
      geminiRes = attempt.resp;
      rawText = attempt.text;
      if (geminiRes.ok) {
        usedModel = modelName;
        break;
      }
      attempts.push(`${modelName} (${geminiRes.status})`);
      const isRetryable =
        geminiRes.status === 404 ||
        geminiRes.status === 429 ||
        geminiRes.status === 503 ||
        (geminiRes.status === 400 &&
          /no longer available|not found|not supported|quota|resource_exhausted|limit:\s*0/i.test(
            rawText
          ));
      if (!isRetryable) {
        break;
      }
    }

    if (!geminiRes || !geminiRes.ok) {
      let lastErrMsg = `Gemini API hatası (${geminiRes?.status || 502})`;
      try {
        const parsedErr = JSON.parse(rawText);
        if (parsedErr?.error?.message) lastErrMsg = parsedErr.error.message;
      } catch {
        // ignore parse error
      }
      const summaryAttempts = attempts.length > 0 ? ` [Denenen modeller: ${attempts.join(', ')}]` : '';
      return res.status(502).json({
        error: `Röntgen analizi tamamlanamadı: ${lastErrMsg}${summaryAttempts}`,
      });
    }

    const geminiJson = JSON.parse(rawText);
    const candidateText =
      geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!candidateText) {
      return res.status(502).json({ error: 'Yapay zekâdan boş yanıt döndü.' });
    }

    const cleanedText = candidateText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const parsed = JSON.parse(cleanedText);
    const sanitizedFindings = {};
    FINDING_KEYS.forEach((k) => {
      sanitizedFindings[k] = sanitizeToothArray(parsed?.findings?.[k]);
    });

    const warnings = Array.isArray(parsed?.warnings)
      ? parsed.warnings
          .map((w) => String(w || '').trim().slice(0, MAX_TEXT_LENGTH))
          .filter(Boolean)
          .slice(0, MAX_WARNINGS)
      : [];
    const summary = String(parsed?.summary || '').trim().slice(0, MAX_TEXT_LENGTH * 2);

    return res.status(200).json({
      findings: sanitizedFindings,
      warnings,
      summary,
      usedModel,
    });
  } catch (err) {
    console.error('analyze-xray hata:', err);
    return res.status(500).json({
      error: 'Röntgen analizi sırasında beklenmeyen bir sunucu hatası oluştu.',
    });
  }
}
