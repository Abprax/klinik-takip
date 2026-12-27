import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as baileys from '@whiskeysockets/baileys';
import { createClient } from '@supabase/supabase-js';
import pino from 'pino';
import qrcode from 'qrcode-terminal';
import sharp from 'sharp';
import {
  matchPatientName,
  normalizeTurkishForMatch,
  parseWhatsAppFilmCaption,
} from '../src/lib/patientNameMatcher.js';
import { molaBitisi, molaKalanMs, molaYaz } from './baglantiMolasi.mjs';
import { createReminderWorker } from './reminderWorker.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const AUTH_DIR = path.join(__dirname, 'wa-auth');
// wa-auth içinde: güncellemede korunur, oturum silinince (yeni QR) kendiliğinden kalkar.
const MOLA_DOSYASI = path.join(AUTH_DIR, 'baglanti-molasi.json');
const MOLA_KONTROL_MS = 60 * 60 * 1000;
// Arka plan (Windows Görev Zamanlayıcı) modu: baslat.bat /arka ayarlar. Çıktı log dosyasına gider.
const BACKGROUND_MODE = process.env.KT_ARKA === '1';
// Aynı bilgisayarda ikinci köprü açılırsa WhatsApp oturumları birbirini düşürür; bu port kilit görevi görür.
const SINGLE_INSTANCE_PORT = 47831;
const EXIT_ALREADY_RUNNING = 75;
const WATCHDOG_INTERVAL_MS = 60 * 1000;
const WATCHDOG_STALE_HEARTBEAT_MS = 10 * 60 * 1000;
const WATCHDOG_NOT_CONNECTED_MS = 20 * 60 * 1000;
const PROCESS_START_MS = Date.now();
let lastQrMs = 0;

if (BACKGROUND_MODE) {
  // Log dosyasında her satırın ne zaman yazıldığı görünsün.
  const stamp = () => {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `[${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(
      d.getSeconds()
    )}]`;
  };
  for (const level of ['log', 'info', 'warn', 'error']) {
    const original = console[level].bind(console);
    console[level] = (...args) => original(stamp(), ...args);
  }
}
const PAIR_WINDOW_MS = 60 * 1000;
const BURST_DEDUP_WINDOW_MS = 120 * 1000;
const recentFilmByKey = new Map();

const makeWASocket = baileys.default?.default || baileys.default || baileys.makeWASocket;
const {
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} = baileys;

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const out = {};
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    if (key) out[key] = val;
  }
  return out;
}

// KLINIK_ENV_FILE: kurulum klasöründeki tek .env dosyasını kullanmak için (baslat.bat ayarlar).
const ENV_FILE = process.env.KLINIK_ENV_FILE
  ? path.resolve(process.env.KLINIK_ENV_FILE)
  : path.join(__dirname, '.env');
const localEnv = parseEnvFile(ENV_FILE);
const rootEnv = parseEnvFile(path.join(__dirname, '..', '.env'));

function getEnv(name, fallback = '') {
  return String(process.env[name] || localEnv[name] || rootEnv[name] || fallback).trim();
}

const SUPABASE_URL = getEnv('SUPABASE_URL') || getEnv('VITE_SUPABASE_URL');
const SUPABASE_ANON_KEY = getEnv('SUPABASE_ANON_KEY') || getEnv('VITE_SUPABASE_ANON_KEY');
const CLINIC_EMAIL = getEnv('CLINIC_EMAIL');
const CLINIC_PASSWORD = getEnv('CLINIC_PASSWORD');
const TARGET_GROUP_NAME = getEnv('WHATSAPP_GROUP_NAME', 'Topçu panoramik grubu');
// Önerilir: Grup adı herkes tarafından taklit edilebilir; JID sabitlenirse yalnızca o gruptan film alınır.
// Boşsa ilk bağlantıda ada göre tek eşleşen grup otomatik sabitlenir ve .env'ye yazılır.
let TARGET_GROUP_JID = getEnv('WHATSAPP_GROUP_JID');
const MAX_MEDIA_BYTES = 25 * 1024 * 1024;
const AUTO_MATCH_THRESHOLD = Number(getEnv('AUTO_MATCH_THRESHOLD', '0.86')) || 0.86;
const REVIEW_THRESHOLD = Number(getEnv('REVIEW_THRESHOLD', '0.62')) || 0.62;
// Panoramik film grubu dinleyicisi (varsayılan açık). Yalnızca hatırlatma botu için "false" yapılabilir.
const FILM_BRIDGE_ENABLED = !['false', '0', 'no', 'hayir', 'kapali'].includes(
  getEnv('WHATSAPP_FILM_BRIDGE_ENABLED', 'true').toLowerCase()
);
// Randevu hatırlatma worker'ının kontrol aralığı (ms). 15 sn - 120 sn arasına sabitlenir.
const REMINDER_POLL_MS = Number(getEnv('REMINDER_POLL_MS', '60000')) || 60000;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('HATA: SUPABASE_URL ve SUPABASE_ANON_KEY eksik. whatsapp-bridge/.env dosyasını doldurun.');
  process.exit(1);
}
if (!CLINIC_EMAIL || !CLINIC_PASSWORD) {
  console.error('HATA: CLINIC_EMAIL ve CLINIC_PASSWORD eksik. whatsapp-bridge/.env dosyasını doldurun.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

function persistGroupJid(jid) {
  try {
    const lineRe = /^[ \t]*WHATSAPP_GROUP_JID[ \t]*=.*$/m;
    let content = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8') : '';
    if (lineRe.test(content)) {
      content = content.replace(lineRe, `WHATSAPP_GROUP_JID=${jid}`);
    } else {
      content = `${content.replace(/\s*$/, '')}\nWHATSAPP_GROUP_JID=${jid}\n`;
    }
    fs.writeFileSync(ENV_FILE, content, 'utf8');
    return true;
  } catch (err) {
    console.warn('Grup JID .env dosyasına yazılamadı:', err?.message || err);
    return false;
  }
}

async function ensureSupabaseUser() {
  const { data: sessionRes } = await supabase.auth.getSession();
  if (sessionRes?.session?.user) {
    return sessionRes.session.user;
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email: CLINIC_EMAIL,
    password: CLINIC_PASSWORD,
  });
  if (error || !data?.user) {
    throw new Error(`Supabase oturumu açılamadı: ${error?.message || 'Bilinmeyen hata'}`);
  }
  return data.user;
}

// Singleton: yeniden bağlanmalarda yeni worker/interval oluşmaz; her bağlantıda yalnızca socket güncellenir.
const reminderWorker = createReminderWorker({
  supabase,
  ensureSupabaseUser,
  pollIntervalMs: REMINDER_POLL_MS,
});

function toLocalIsoDateFromTimestamp(tsSeconds) {
  const ms = tsSeconds ? Number(tsSeconds) * 1000 : Date.now();
  const d = Number.isFinite(ms) ? new Date(ms) : new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toLocalTimeHHMMFromTimestamp(tsSeconds) {
  const ms = tsSeconds ? Number(tsSeconds) * 1000 : Date.now();
  const d = Number.isFinite(ms) ? new Date(ms) : new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function unwrapMessageContent(rawMessage) {
  let m = rawMessage;
  for (let i = 0; i < 4 && m; i += 1) {
    if (m.ephemeralMessage?.message) m = m.ephemeralMessage.message;
    else if (m.viewOnceMessage?.message) m = m.viewOnceMessage.message;
    else if (m.viewOnceMessageV2?.message) m = m.viewOnceMessageV2.message;
    else if (m.documentWithCaptionMessage?.message) m = m.documentWithCaptionMessage.message;
    else break;
  }
  return m || {};
}

function extractImageAndText(msg) {
  const content = unwrapMessageContent(msg?.message);
  const imageMsg = content.imageMessage || null;
  const docMsg =
    content.documentMessage && String(content.documentMessage.mimetype || '').startsWith('image/')
      ? content.documentMessage
      : null;

  const hasImage = Boolean(imageMsg || docMsg);
  const caption =
    imageMsg?.caption ||
    docMsg?.caption ||
    content.conversation ||
    content.extendedTextMessage?.text ||
    '';

  return { hasImage, text: String(caption || '').trim() };
}

async function fetchUniquePatientNames() {
  const [{ data: hRows }, { data: kRows }, { data: fRows }] = await Promise.all([
    supabase.from('hastalar').select('hasta_adi'),
    supabase.from('kayitlar').select('hasta'),
    supabase.from('filmler').select('hasta'),
  ]);

  const byLower = new Map();
  const addName = (name) => {
    const clean = String(name || '').trim();
    if (!clean) return;
    const key = clean.toLocaleLowerCase('tr-TR');
    if (!byLower.has(key)) byLower.set(key, clean);
  };

  (hRows || []).forEach((r) => addName(r.hasta_adi));
  (kRows || []).forEach((r) => addName(r.hasta));
  (fRows || []).forEach((r) => addName(r.hasta));

  return [...byLower.values()];
}

async function isAlreadyProcessed(waMessageId) {
  if (!waMessageId) return false;
  const { data } = await supabase
    .from('film_gelen_kutusu')
    .select('id')
    .eq('wa_message_id', waMessageId)
    .limit(1);
  return Array.isArray(data) && data.length > 0;
}

async function processIncomingFilm({ sock, msg, rawCaption, groupName }) {
  const waMessageId = String(msg?.key?.id || '').trim();
  if (!waMessageId) return;
  if (await isAlreadyProcessed(waMessageId)) {
    console.log(`[Atlandı - Zaten İşlendi] ${waMessageId}`);
    return;
  }

  // v7: grup gönderenleri LID olabilir; participantAlt (telefon JID'si) varsa tercih edilir.
  const senderLabel = String(
    msg?.pushName || msg?.key?.participantAlt || msg?.key?.participant || msg?.participant || ''
  )
    .replace(/@.*/, '')
    .trim();

  const preParsed = parseWhatsAppFilmCaption(rawCaption);
  let activeDedupKey = '';
  if (preParsed.parsedName && senderLabel) {
    const now = Date.now();
    for (const [k, ts] of recentFilmByKey.entries()) {
      if (now - ts > BURST_DEDUP_WINDOW_MS) {
        recentFilmByKey.delete(k);
      }
    }
    const dedupKey = `${normalizeTurkishForMatch(groupName)}::${normalizeTurkishForMatch(
      senderLabel
    )}::${normalizeTurkishForMatch(preParsed.parsedName)}`;
    const prevTs = recentFilmByKey.get(dedupKey);
    if (prevTs && now - prevTs <= BURST_DEDUP_WINDOW_MS) {
      console.log(`[Atlandı - Çifte Gönderim (120sn)] "${rawCaption}" (${senderLabel})`);
      return;
    }
    recentFilmByKey.set(dedupKey, now);
    activeDedupKey = dedupKey;
  }

  try {
    const user = await ensureSupabaseUser();
    const logger = pino({ level: 'silent' });
    const rawBuffer = await downloadMediaMessage(
      msg,
      'buffer',
      {},
      { logger, reuploadRequest: sock.updateMediaMessage }
    );
    if (!rawBuffer || rawBuffer.length === 0) {
      throw new Error('WhatsApp görseli indirilemedi.');
    }
    if (rawBuffer.length > MAX_MEDIA_BYTES) {
      throw new Error(`WhatsApp görseli çok büyük (${Math.round(rawBuffer.length / 1048576)} MB), atlandı.`);
    }

    const jpegBuffer = await sharp(rawBuffer)
      .rotate()
      .resize(2048, 2048, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 84, mozjpeg: true })
      .toBuffer();

    const rand = Math.random().toString(36).slice(2, 8);
    const stamp = Date.now();
    const storagePath = `${user.id}/wa_${stamp}_${rand}.jpg`;
    let thumbPath = `${user.id}/thumbs/wa_${stamp}_${rand}.jpg`;

    const { error: uploadErr } = await supabase.storage
      .from('hasta-filmleri')
      .upload(storagePath, jpegBuffer, {
        contentType: 'image/jpeg',
        upsert: false,
      });
    if (uploadErr) throw uploadErr;

    try {
      const thumbBuffer = await sharp(rawBuffer)
        .rotate()
        .resize(480, 480, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 72, mozjpeg: true })
        .toBuffer();
      const { error: thumbErr } = await supabase.storage
        .from('hasta-filmleri')
        .upload(thumbPath, thumbBuffer, {
          contentType: 'image/jpeg',
          upsert: false,
        });
      if (thumbErr) thumbPath = '';
    } catch {
      thumbPath = '';
    }

    const existingPatients = await fetchUniquePatientNames();
    const matchRes = matchPatientName(rawCaption, existingPatients, {
      autoThreshold: AUTO_MATCH_THRESHOLD,
      reviewThreshold: REVIEW_THRESHOLD,
    });

    const { parsed } = matchRes;
    // Açıklamada tarih/saat yazıldıysa o kullanılır; yalnız tarih yazıldıysa saat boş bırakılır.
    const filmTarihi = parsed.filmTarihi || toLocalIsoDateFromTimestamp(msg?.messageTimestamp);
    const filmSaati =
      parsed.filmSaati || (parsed.filmTarihi ? '' : toLocalTimeHHMMFromTimestamp(msg?.messageTimestamp));

    if (matchRes.action === 'auto_match' && matchRes.matchedPatient) {
      const finalNote = parsed.parsedNote || '';

      // Otomatik doktor eşleştirmesi yapılmaz (doktor_id = null)
      const { data: insertedFilm, error: filmErr } = await supabase
        .from('filmler')
        .insert({
          hasta: matchRes.matchedPatient,
          doktor_id: null,
          film_tarihi: filmTarihi,
          film_saati: filmSaati,
          film_turu: parsed.filmTuru || 'Panoramik',
          dis_no: parsed.disNo || '',
          not_text: finalNote,
          storage_provider: 'supabase',
          storage_path: storagePath,
          thumb_path: thumbPath,
          drive_file_id: '',
        })
        .select('id')
        .single();

      if (filmErr) {
        await supabase.storage
          .from('hasta-filmleri')
          .remove([storagePath, thumbPath].filter(Boolean))
          .catch(() => {});
        throw filmErr;
      }

      const { error: inboxLogErr } = await supabase.from('film_gelen_kutusu').insert({
        wa_message_id: waMessageId,
        wa_group_name: groupName,
        wa_sender: senderLabel,
        raw_caption: rawCaption,
        parsed_name: parsed.parsedName,
        parsed_note: parsed.parsedNote,
        film_turu: parsed.filmTuru || 'Panoramik',
        dis_no: parsed.disNo || '',
        film_tarihi: filmTarihi,
        film_saati: filmSaati,
        storage_provider: 'supabase',
        storage_path: storagePath,
        thumb_path: thumbPath,
        suggested_patient: matchRes.matchedPatient,
        match_confidence: matchRes.confidence,
        match_candidates: matchRes.candidates,
        durum: 'otomatik',
        linked_film_id: insertedFilm.id,
      });
      if (inboxLogErr) {
        console.warn(
          '[UYARI] Film hastaya eklendi ancak gelen kutusu kaydı yazılamadı:',
          inboxLogErr.message || inboxLogErr
        );
      }

      console.log(
        `[OTOMATİK EŞLEŞTİ] "${rawCaption}" -> "${matchRes.matchedPatient}" (%${Math.round(
          matchRes.confidence * 100
        )})`
      );
      return;
    }

    // Yeni hasta veya şüpheli eşleşme -> Onay kuyruğuna düşer (Realtime bildirim tetikler)
    const topCandidate = matchRes.candidates?.[0]?.hastaAdi || '';
    const { error: inboxErr } = await supabase.from('film_gelen_kutusu').insert({
      wa_message_id: waMessageId,
      wa_group_name: groupName,
      wa_sender: senderLabel,
      raw_caption: rawCaption,
      parsed_name: parsed.parsedName,
      parsed_note: parsed.parsedNote,
      film_turu: parsed.filmTuru || 'Panoramik',
      dis_no: parsed.disNo || '',
      film_tarihi: filmTarihi,
      film_saati: filmSaati,
      storage_provider: 'supabase',
      storage_path: storagePath,
      thumb_path: thumbPath,
      suggested_patient: topCandidate,
      match_confidence: matchRes.confidence || 0,
      match_candidates: matchRes.candidates || [],
      durum: 'bekliyor',
    });

    if (inboxErr) {
      await supabase.storage
        .from('hasta-filmleri')
        .remove([storagePath, thumbPath].filter(Boolean))
        .catch(() => {});
      throw inboxErr;
    }

    console.log(
      `[ONAY KUYRUĞUNA ALINDI] "${rawCaption || '(İsimsiz)'}" -> Öneri: "${
        topCandidate || 'Yeni Hasta'
      }"`
    );
  } catch (err) {
    if (activeDedupKey) recentFilmByKey.delete(activeDedupKey);
    throw err;
  }
}

const pendingTextBySender = new Map();
const pendingImageBySender = new Map();

function clearExpiredEntry(map, key) {
  const existing = map.get(key);
  if (existing?.timer) clearTimeout(existing.timer);
  map.delete(key);
}

async function startBridge() {
  const molaMs = molaKalanMs(MOLA_DOSYASI);
  if (molaMs > 0) {
    console.warn(
      `WhatsApp bu hesabın bağlantısını reddetti; ${new Date(Date.now() + molaMs).toLocaleString('tr-TR')} saatine kadar denenmeyecek. ` +
        'Telefondaki WhatsApp uygulamasını kontrol edin.'
    );
    void reminderWorker.detachSocket('hata');
    setTimeout(() => startBridge().catch(console.error), Math.min(molaMs, MOLA_KONTROL_MS));
    return;
  }

  await ensureSupabaseUser();
  console.log('Supabase oturumu doğrulandı.');
  console.log(`Hedef WhatsApp grubu: "${TARGET_GROUP_NAME}"`);
  if (TARGET_GROUP_JID) {
    console.log(`Grup JID sabitlendi: ${TARGET_GROUP_JID}`);
  } else {
    console.log(
      'WHATSAPP_GROUP_JID henüz tanımlı değil; bağlantı kurulunca ada göre bulunan grup otomatik sabitlenecek.'
    );
  }

  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: ['Klinik Takip PC', 'Chrome', '124.0'],
  });

  const targetNorm = normalizeTurkishForMatch(TARGET_GROUP_NAME);
  const groupCache = new Map(); // jid -> subject

  const refreshGroups = async () => {
    try {
      const groups = await sock.groupFetchAllParticipating();
      groupCache.clear();
      const matches = [];
      for (const [jid, meta] of Object.entries(groups || {})) {
        const subject = String(meta?.subject || '').trim();
        groupCache.set(jid, subject);
        const subjNorm = normalizeTurkishForMatch(subject);
        if (subjNorm === targetNorm || (targetNorm && subjNorm.includes(targetNorm))) {
          matches.push({ jid, subject, exact: subjNorm === targetNorm });
        }
      }
      if (matches.length > 0) {
        console.log(
          'Hedef grup bulundu:',
          matches.map((m) => `${m.subject} (${m.jid})`).join(', ')
        );
        if (!TARGET_GROUP_JID) {
          const exact = matches.filter((m) => m.exact);
          const candidates = exact.length > 0 ? exact : matches;
          if (candidates.length === 1) {
            TARGET_GROUP_JID = candidates[0].jid;
            const saved = persistGroupJid(TARGET_GROUP_JID);
            console.log(
              `Grup otomatik sabitlendi: ${candidates[0].subject} (${TARGET_GROUP_JID})` +
                (saved ? ' — .env dosyasına kaydedildi.' : '')
            );
          } else {
            console.warn(
              'UYARI: Aynı ada sahip birden fazla grup var; otomatik sabitleme yapılmadı. ' +
                'Doğru grubun JID değerini .env dosyasına WHATSAPP_GROUP_JID olarak yazın.'
            );
          }
        }
      } else {
        console.warn(
          `UYARI: "${TARGET_GROUP_NAME}" adlı grup henüz eşleşmedi. Mevcut gruplar:`,
          [...groupCache.values()].join(' | ')
        );
      }
    } catch (err) {
      console.warn('Grup listesi alınamadı:', err?.message || err);
    }
  };

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      lastQrMs = Date.now();
      console.log(
        '=== WHATSAPP BAĞLANTISI İÇİN QR KODUNU TELEFONDAN TARATIN ===\n' +
          '(QR kodu Klinik Takip > Randevu & Vardiya > WhatsApp Hatırlatma ekranında da görünür.)'
      );
      // Zaman damgası eklenmesin diye QR doğrudan yazılır (aksi halde terminalde bozulur).
      qrcode.generate(qr, { small: true }, (art) => process.stdout.write(`${art}\n`));
      reminderWorker.detachSocket('qr_bekliyor', qr);
    }
    if (connection === 'open') {
      reminderWorker.attachSocket(sock);
      if (FILM_BRIDGE_ENABLED) {
        console.log('WhatsApp bağlantısı başarılı! Grup dinleniyor...');
        await refreshGroups();
      } else {
        console.log('WhatsApp bağlantısı başarılı! (Film grubu dinleme kapalı; yalnızca randevu hatırlatma çalışıyor.)');
      }
    } else if (connection === 'close') {
      reminderWorker.detachSocket('bagli_degil');
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      console.warn(`WhatsApp bağlantısı kapandı (kod: ${statusCode}). Yeniden bağlanılıyor: ${shouldReconnect}`);
      const mola = molaBitisi(statusCode, lastDisconnect?.error?.data);
      if (mola) {
        try {
          molaYaz(MOLA_DOSYASI, mola);
        } catch (err) {
          console.error('Bağlantı molası kaydedilemedi:', err?.message || err);
        }
      }
      if (shouldReconnect) {
        setTimeout(() => startBridge().catch(console.error), 5000);
      } else {
        console.error(
          'WhatsApp oturumu telefondan kapatılmış. Eski oturum siliniyor; birazdan yeni QR kodu gösterilecek.'
        );
        try {
          fs.rmSync(AUTH_DIR, { recursive: true, force: true });
        } catch (err) {
          console.error('wa-auth klasörü silinemedi:', err?.message || err);
        }
        setTimeout(() => startBridge().catch(console.error), 3000);
      }
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (!FILM_BRIDGE_ENABLED) return;
    if (type !== 'notify') return;

    for (const msg of messages || []) {
      try {
        const remoteJid = String(msg?.key?.remoteJid || '');
        if (!remoteJid.endsWith('@g.us')) continue;
        if (TARGET_GROUP_JID && remoteJid !== TARGET_GROUP_JID) continue;

        let subject = groupCache.get(remoteJid);
        if (!subject) {
          await refreshGroups();
          subject = groupCache.get(remoteJid) || '';
        }
        const subjNorm = normalizeTurkishForMatch(subject);
        if (
          !TARGET_GROUP_JID &&
          (!subjNorm || (subjNorm !== targetNorm && !subjNorm.includes(targetNorm)))
        ) {
          continue;
        }

        const { hasImage, text } = extractImageAndText(msg);
        const senderKey = `${remoteJid}::${
          msg?.key?.participant || msg?.key?.participantAlt || msg?.participant || 'self'
        }`;

        if (hasImage && text) {
          clearExpiredEntry(pendingTextBySender, senderKey);
          clearExpiredEntry(pendingImageBySender, senderKey);
          await processIncomingFilm({ sock, msg, rawCaption: text, groupName: subject });
          continue;
        }

        if (hasImage && !text) {
          const prevText = pendingTextBySender.get(senderKey);
          if (prevText) {
            clearExpiredEntry(pendingTextBySender, senderKey);
            await processIncomingFilm({ sock, msg, rawCaption: prevText.text, groupName: subject });
          } else {
            clearExpiredEntry(pendingImageBySender, senderKey);
            const timer = setTimeout(async () => {
              pendingImageBySender.delete(senderKey);
              await processIncomingFilm({ sock, msg, rawCaption: '', groupName: subject }).catch((err) =>
                console.error('Zaman aşımı görsel işleme hatası:', err?.message || err)
              );
            }, PAIR_WINDOW_MS);
            pendingImageBySender.set(senderKey, { msg, groupName: subject, timer });
          }
          continue;
        }

        if (!hasImage && text) {
          const prevImg = pendingImageBySender.get(senderKey);
          if (prevImg) {
            clearExpiredEntry(pendingImageBySender, senderKey);
            await processIncomingFilm({
              sock,
              msg: prevImg.msg,
              rawCaption: text,
              groupName: prevImg.groupName,
            });
          } else {
            clearExpiredEntry(pendingTextBySender, senderKey);
            const timer = setTimeout(() => {
              pendingTextBySender.delete(senderKey);
            }, PAIR_WINDOW_MS);
            pendingTextBySender.set(senderKey, { text, timer });
          }
        }
      } catch (err) {
        console.error('Mesaj işleme hatası:', err?.message || err);
      }
    }
  });
}

function acquireSingleInstanceLock() {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', (err) => {
      if (err?.code === 'EADDRINUSE') resolve(false);
      else {
        console.warn('Tek kopya kilidi alınamadı (devam ediliyor):', err?.message || err);
        resolve(true);
      }
    });
    server.listen(SINGLE_INSTANCE_PORT, '127.0.0.1', () => {
      server.unref();
      resolve(true);
    });
  });
}

// Bekçi: bağlantı sessizce takılırsa süreç kapanır, baslat.bat / Görev Zamanlayıcı yeniden başlatır.
function startWatchdog() {
  setInterval(() => {
    const now = Date.now();
    const health = reminderWorker.getHealth();
    if (health.connected) {
      const lastOk = Math.max(health.lastConnectedHeartbeatMs, health.socketAttachedAtMs);
      if (now - lastOk > WATCHDOG_STALE_HEARTBEAT_MS) {
        console.error('[Bekçi] 10 dakikadır Supabase\'e durum yazılamadı; köprü yeniden başlatılıyor.');
        process.exit(1);
      }
      return;
    }
    if (molaKalanMs(MOLA_DOSYASI, now) > 0) return; // bilerek bağlanılmıyor
    const lastAlive = Math.max(health.lastConnectedHeartbeatMs, lastQrMs, PROCESS_START_MS);
    if (now - lastAlive > WATCHDOG_NOT_CONNECTED_MS) {
      console.error('[Bekçi] 20 dakikadır WhatsApp bağlantısı yok; köprü yeniden başlatılıyor.');
      process.exit(1);
    }
  }, WATCHDOG_INTERVAL_MS).unref();
}

// Arka plan modunda her gece 04:00'te kapanır; baslat.bat güncellemeyi kontrol edip yeniden açar.
function scheduleNightlyRestart() {
  const next = new Date();
  next.setHours(4, 0, 0, 0);
  if (next.getTime() - Date.now() < 60 * 60 * 1000) next.setDate(next.getDate() + 1);
  setTimeout(async () => {
    console.log('Gece bakım yeniden başlatması (güncelleme kontrolü)...');
    try {
      await Promise.race([
        reminderWorker.detachSocket('bagli_degil'),
        new Promise((r) => setTimeout(r, 5000)),
      ]);
    } catch {
      // sessiz
    }
    process.exit(0);
  }, next.getTime() - Date.now()).unref();
}

async function shutdown(signal) {
  console.log(`Köprü kapatılıyor (${signal})...`);
  try {
    await Promise.race([reminderWorker.detachSocket('bagli_degil'), new Promise((r) => setTimeout(r, 3000))]);
  } catch {
    // sessiz
  }
  process.exit(0);
}
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) {
  process.on(sig, () => void shutdown(sig));
}

const lockOk = await acquireSingleInstanceLock();
if (!lockOk) {
  console.error(
    'Bu bilgisayarda köprü zaten çalışıyor (arka planda olabilir). İkinci kopya açılmadı; ' +
      'iki kopya aynı anda çalışırsa WhatsApp bağlantısı sürekli kopar.'
  );
  process.exit(EXIT_ALREADY_RUNNING);
}

startWatchdog();
if (BACKGROUND_MODE) scheduleNightlyRestart();

startBridge().catch((err) => {
  console.error('WhatsApp köprüsü başlatılamadı:', err);
  process.exit(1);
});
