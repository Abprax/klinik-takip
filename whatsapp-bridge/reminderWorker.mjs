// WhatsApp randevu hatırlatma worker'ı (Baileys).
//
// Güvenlik ilkeleri (ban riskini en aza indirmek için):
//  - Tek bir interval; yeniden bağlanmalarda ikinci döngü oluşmaz.
//  - Her tick'te EN FAZLA 1 mesaj, asla paralel/burst gönderim yok.
//  - İki gönderim arasında rastgele (min_aralik_sn .. max_aralik_sn) bekleme.
//  - Göndermeden önce numaranın WhatsApp'ta kayıtlı olduğu doğrulanır, yazıyor... simülasyonu yapılır.
//  - Çifte gönderim: önce 'gonderiliyor' kaydı DB'ye yazılır (kısmi unique index), sonra gönderilir.
//  - Otomatik gönderim varsayılan KAPALI (aktif = false). Sadece manuel/test kuyruğu çalışır.

import {
  computeReminderWindow,
  isWithinSendWindow,
  normalizeTurkishPhoneToE164,
  parseAppointmentDateTimeLocal,
  pickReminderPhoneRaw,
  pickTemplateForAppointment,
  renderReminderMessage,
} from '../src/lib/whatsappReminderUtils.js';
import {
  LAB_DIGEST_EMPTY_MESSAGE,
  LAB_DIGEST_TUR_GUNLUK,
  buildLabDigestMessage,
  attachLabAppointmentTimes,
  groupLabDigestItems,
  labAppointmentDates,
  labDigestLogTitle,
  labDigestTimeToMinutes,
  normalizeLabDigestDays,
  normalizeLabPhones,
} from '../src/lib/labWhatsAppUtils.js';
import { ODEME_ARAMA_TUR, ODEME_MESAJ_TUR } from '../src/lib/borcTakip.js';

const SETTINGS_TABLE = 'wa_hatirlatma_ayarlari';
const LOGS_TABLE = 'wa_hatirlatma_loglari';

const HEARTBEAT_MIN_GAP_MS = 50 * 1000;
const TEST_MESSAGE_GAP_MS = 15 * 1000;
const STALE_SENDING_MS = 10 * 60 * 1000;
const HATA_RETRY_GAP_MS = 30 * 60 * 1000;
const HATA_MAX_ATTEMPTS = 2;
const NO_PHONE_MESSAGE = 'Hastanın geçerli cep telefonu numarası kayıtlı değil.';
const NOT_ON_WA_MESSAGE = 'Bu numara WhatsApp hesabı kullanmıyor.';
const UNCERTAIN_SEND_MESSAGE =
  "Mesajın gidip gitmediği doğrulanamadı; çifte gönderimi önlemek için tekrar denenmedi. Telefondaki WhatsApp'tan kontrol edin.";
const CONNECTION_CLOSED = 428; // Baileys DisconnectReason.connectionClosed
const BLOCKING_STATUSES = new Set(['bekliyor', 'gonderiliyor', 'gonderildi', 'iptal', 'atlandi']);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const randInt = (min, max) => Math.floor(min + Math.random() * (max - min + 1));
const pad2 = (n) => String(n).padStart(2, '0');
const toLocalIsoDate = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

function errText(err) {
  return String(err?.message || err || 'Bilinmeyen hata');
}

// Baileys hata ayrıntısı: statusCode (Boom output) ve/veya err.data, kısa biçimde.
function baileysErrDetail(err) {
  const parts = [];
  const code = err?.output?.statusCode ?? err?.data?.attrs?.code ?? err?.statusCode;
  if (code !== undefined && code !== null && code !== '') parts.push(`kod=${code}`);
  if (err?.data !== undefined && err?.data !== null) {
    let d;
    try {
      d = typeof err.data === 'string' ? err.data : JSON.stringify(err.data);
    } catch {
      d = String(err.data);
    }
    if (d) parts.push(`data=${d.slice(0, 120)}`);
  }
  return parts.join(' ');
}

function stageErrText(stage, err) {
  const detail = baileysErrDetail(err);
  return `[${stage}] ${errText(err)}${detail ? ` (${detail})` : ''}`.slice(0, 400);
}

export function isMissingTableError(err) {
  if (!err) return false;
  const code = String(err.code || '');
  const msg = String(err.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('schema cache') ||
    (msg.includes('relation') && msg.includes('does not exist'))
  );
}

export function isUniqueViolation(err) {
  return String(err?.code || '') === '23505' || /duplicate key/i.test(String(err?.message || ''));
}

function unwrap(result) {
  if (result?.error) throw result.error;
  return result?.data;
}

export async function fetchAllRows(buildQuery, pageSize = 1000) {
  const all = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await buildQuery().range(from, from + pageSize - 1);
    if (error) throw error;
    if (!Array.isArray(data) || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
  }
  return all;
}

function normalizeTemplates(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === 'string' ? item : item?.metin || item?.text || ''))
    .filter((t) => typeof t === 'string' && t.trim());
}

export function createReminderWorker({ supabase, ensureSupabaseUser, pollIntervalMs = 60000 }) {
  const pollMs = Math.min(120000, Math.max(15000, Number(pollIntervalMs) || 60000));

  let sock = null;
  let timer = null;
  let kickTimer = null;
  let stopped = false;
  let isTickRunning = false;
  let lastHeartbeatMs = 0;
  let lastConnectedHeartbeatMs = 0;
  let socketAttachedAtMs = 0;
  let heartbeatTimer = null;
  let qrColumnMissing = false;
  let lastSentAtMs = 0;
  let nextDelayMs = 0;
  let lastSentLoaded = false;
  let staleCleaned = false;
  let missingTableWarned = false;

  function computeDelayMs(settings) {
    const minSn = Math.max(15, Number(settings?.min_aralik_sn) || 60);
    const maxSn = Math.max(minSn, Number(settings?.max_aralik_sn) || 180);
    return randInt(minSn * 1000, maxSn * 1000);
  }

  function isSocketUsable(s = sock) {
    if (!s || s !== sock) return false;
    const ws = s.ws;
    if (!ws) return true;
    // Baileys 7.x: ws.isOpen getter (readyState === OPEN). Eski/alternatif yapılar için readyState yedeği.
    if (typeof ws.isOpen === 'boolean') return ws.isOpen;
    const rs = ws.readyState ?? ws.socket?.readyState;
    if (typeof rs === 'number') return rs === 1;
    return true;
  }

  function handleDbError(err, context) {
    if (isMissingTableError(err)) {
      if (!missingTableWarned) {
        missingTableWarned = true;
        console.warn(
          `[Hatırlatma] UYARI: Hatırlatma tabloları Supabase'de bulunamadı (${SETTINGS_TABLE} / ${LOGS_TABLE}). ` +
            "supabase_schema.sql dosyasındaki 'Bölüm 17'yi Supabase SQL Editor'de çalıştırın. " +
            'Film köprüsü etkilenmez; hatırlatma özelliği tablolar oluşturulana kadar beklemede.'
        );
      }
      return;
    }
    console.warn(`[Hatırlatma] ${context}: ${errText(err)}`);
  }

  // --- Ayarlar & heartbeat -------------------------------------------------

  async function ensureSettingsRow(userId) {
    // Satır yoksa aktif:false ile oluşturur; varsa DOKUNMAZ (ignoreDuplicates).
    unwrap(
      await supabase
        .from(SETTINGS_TABLE)
        .upsert({ user_id: userId, aktif: false }, { onConflict: 'user_id', ignoreDuplicates: true })
    );
  }

  async function loadSettings(userId) {
    let data = unwrap(
      await supabase.from(SETTINGS_TABLE).select('*').eq('user_id', userId).maybeSingle()
    );
    if (!data) {
      await ensureSettingsRow(userId);
      data = unwrap(await supabase.from(SETTINGS_TABLE).select('*').eq('user_id', userId).maybeSingle());
    }
    return data || null;
  }

  async function updateBridgeFields(userId, patch) {
    let res = await supabase.from(SETTINGS_TABLE).update(patch).eq('user_id', userId).select('id');
    // kopru_qr sütunu henüz eklenmemişse (eski şema) QR'sız devam edilir.
    if (res.error && 'kopru_qr' in patch && /kopru_qr/i.test(String(res.error.message || ''))) {
      qrColumnMissing = true;
      const { kopru_qr: _omit, ...rest } = patch;
      res = await supabase.from(SETTINGS_TABLE).update(rest).eq('user_id', userId).select('id');
    }
    return unwrap(res);
  }

  async function writeHeartbeat(status, qr = null) {
    try {
      const user = await ensureSupabaseUser();
      const patch = { kopru_durumu: status, kopru_son_gorulme: new Date().toISOString() };
      if (!qrColumnMissing) patch.kopru_qr = status === 'qr_bekliyor' && qr ? String(qr) : null;
      // Yalnızca köprü alanları güncellenir; kullanıcının aktif/şablon ayarlarına dokunulmaz.
      let rows = await updateBridgeFields(user.id, patch);
      if (!Array.isArray(rows) || rows.length === 0) {
        await ensureSettingsRow(user.id);
        rows = await updateBridgeFields(user.id, patch);
      }
      lastHeartbeatMs = Date.now();
      if (status === 'bagli') lastConnectedHeartbeatMs = lastHeartbeatMs;
      return user;
    } catch (err) {
      handleDbError(err, 'Köprü durumu güncellenemedi');
      return null;
    }
  }

  // --- Yardımcı sorgular ---------------------------------------------------

  async function loadLastSentFromDb(userId, settings) {
    lastSentLoaded = true;
    try {
      const rows = unwrap(
        await supabase
          .from(LOGS_TABLE)
          .select('gonderim_zamani')
          .eq('user_id', userId)
          .eq('durum', 'gonderildi')
          .not('gonderim_zamani', 'is', null)
          .order('gonderim_zamani', { ascending: false })
          .limit(1)
      );
      const ts = rows?.[0]?.gonderim_zamani ? new Date(rows[0].gonderim_zamani).getTime() : 0;
      if (Number.isFinite(ts) && ts > lastSentAtMs) {
        lastSentAtMs = ts;
        nextDelayMs = computeDelayMs(settings);
      }
    } catch (err) {
      handleDbError(err, 'Son gönderim zamanı okunamadı');
    }
  }

  async function markStaleSending(userId) {
    staleCleaned = true;
    try {
      const cutoff = new Date(Date.now() - STALE_SENDING_MS).toISOString();
      unwrap(
        await supabase
          .from(LOGS_TABLE)
          .update({
            durum: 'atlandi',
            hata_mesaji:
              'Gönderim sonucu doğrulanamadı (köprü yeniden başlamış olabilir); çifte gönderimi önlemek için tekrar denenmedi.',
          })
          .eq('user_id', userId)
          .eq('durum', 'gonderiliyor')
          .lt('created_at', cutoff)
      );
    } catch (err) {
      handleDbError(err, 'Takılı kayıtlar temizlenemedi');
    }
  }

  async function countSentToday(userId) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const res = await supabase
      .from(LOGS_TABLE)
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('durum', 'gonderildi')
      .not('tur', 'like', 'lab%') // lab listeleri hasta hatırlatma limitine sayılmaz
      .neq('tur', ODEME_ARAMA_TUR) // telefonla arama kaydı mesaj değildir
      .gte('gonderim_zamani', startOfDay.toISOString());
    if (res.error) throw res.error;
    return Number(res.count) || 0;
  }

  // --- Güvenli Baileys gönderimi -------------------------------------------

  async function deliver(logId, normalizedPhone, text, settings) {
    const s = sock;
    let stage = 'baglanti';
    try {
      if (!isSocketUsable(s)) throw new Error('WhatsApp bağlantısı hazır değil.');

      const defaultJid = `${normalizedPhone}@s.whatsapp.net`;
      let jid = defaultJid;

      // onWhatsApp (USync) protokol hatası verirse numara doğrulaması atlanıp varsayılan JID ile gönderilir.
      stage = 'onWhatsApp';
      let lookup = null;
      let lookupFailed = false;
      try {
        lookup = await s.onWhatsApp(defaultJid);
      } catch (lookupErr) {
        lookupFailed = true;
        console.warn(
          `[Hatırlatma] UYARI: onWhatsApp başarısız, varsayılan JID ile gönderim denenecek: ${stageErrText(
            'onWhatsApp',
            lookupErr
          )}`
        );
      }
      if (!lookupFailed) {
        const hit = Array.isArray(lookup) ? lookup.find((r) => r?.exists) : null;
        if (!hit) {
          const notOnWa = new Error(NOT_ON_WA_MESSAGE);
          notOnWa.permanent = true;
          throw notOnWa;
        }
        jid = hit.jid || defaultJid;
      }
      stage = 'sendMessage';

      try {
        await s.sendPresenceUpdate('composing', jid);
      } catch {
        // best-effort
      }
      await sleep(randInt(2000, 4500));
      try {
        await s.sendPresenceUpdate('paused', jid);
      } catch {
        // best-effort
      }

      if (!isSocketUsable(s)) throw new Error('WhatsApp bağlantısı gönderim sırasında koptu.');

      stage = 'gonderim';
      const sent = await s.sendMessage(jid, { text });

      const donePatch = {
        durum: 'gonderildi',
        wa_message_id: sent?.key?.id || '',
        gonderim_zamani: new Date().toISOString(),
        hata_mesaji: '',
      };
      let saved = false;
      for (let attempt = 0; attempt < 2 && !saved; attempt += 1) {
        const { error } = await supabase.from(LOGS_TABLE).update(donePatch).eq('id', logId);
        if (!error) saved = true;
        else if (attempt === 1) {
          console.warn(`[Hatırlatma] Mesaj gönderildi ancak log güncellenemedi: ${errText(error)}`);
        } else {
          await sleep(1000);
        }
      }
      console.log(`[Hatırlatma] Gönderildi -> ${normalizedPhone.slice(0, 5)}*****`);
    } catch (err) {
      // Gönderim başladıktan sonraki hatada mesaj gitmiş olabilir: 'hata' yazılırsa 30 dk sonra ikinci kez gönderilir.
      // Bağlantı kapalıysa mesaj hiç çıkmamıştır, yeniden denenebilir.
      const uncertain = stage === 'gonderim' && err?.output?.statusCode !== CONNECTION_CLOSED;
      // Kalıcı "WhatsApp'ta yok" mesajı birebir korunur (otomatik planlayıcı bu metne göre tekrar denemeyi keser).
      let message =
        err?.permanent || stage === 'baglanti' ? errText(err).slice(0, 400) : stageErrText(stage, err);
      if (uncertain) message = `${UNCERTAIN_SEND_MESSAGE} ${message}`;
      const { error } = await supabase
        .from(LOGS_TABLE)
        .update({ durum: uncertain ? 'atlandi' : 'hata', hata_mesaji: message })
        .eq('id', logId);
      if (error) console.warn(`[Hatırlatma] Hata logu yazılamadı: ${errText(error)}`);
      console.warn(`[Hatırlatma] Gönderilemedi: ${message}`);
    } finally {
      lastSentAtMs = Date.now();
      nextDelayMs = computeDelayMs(settings);
    }
  }

  // --- Öncelik 1: Manuel / test kuyruğu ------------------------------------

  // Sırada beklerken randevu silinmiş, iptal edilmiş, taşınmış veya geçmiş olabilir. Gönderilmeyecekse nedenini döndürür.
  // Aynı saatteki başka bir işlem hâlâ planlıysa (çok işlemli randevu) hatırlatma geçerlidir.
  async function staleReminderReason(userId, row) {
    const apptDate = parseAppointmentDateTimeLocal(row.randevu_tarihi, row.randevu_saati);
    if (apptDate && apptDate.getTime() <= Date.now()) return 'Randevu saati geçtiği için gönderilmedi.';
    const planned = unwrap(
      await supabase
        .from('randevular')
        .select('id, hasta')
        .eq('user_id', userId)
        .eq('tarih', row.randevu_tarihi)
        .eq('baslangic_saati', row.randevu_saati)
        .eq('durum', 'Planlandı')
    );
    const key = (name) => String(name || '').trim().toLocaleLowerCase('tr-TR');
    const valid = (planned || []).some((a) => a.id === row.randevu_id || key(a.hasta) === key(row.hasta));
    return valid ? '' : 'Randevu silindiği, iptal edildiği veya değiştirildiği için gönderilmedi.';
  }

  // true dönerse bu tick'te kuyruk kaydı ele alındı (başka iş yapılmaz).
  async function processManualQueue(userId, settings, limitReached) {
    let query = supabase
      .from(LOGS_TABLE)
      .select('*')
      .eq('user_id', userId)
      .eq('durum', 'bekliyor')
      .eq('kanal', 'baileys')
      .order('created_at', { ascending: true })
      .limit(1);
    // Randevusu silinen hatırlatmanın randevu_id'si boşalır; test sayılıp günlük sınırı aşmasın.
    if (limitReached) query = query.is('randevu_id', null).neq('tur', 'randevu');
    // Ödeme mesajları yalnızca gönderim saatlerinde ve günlük sınır içinde gider; sırası gelene kadar bekler.
    const odemeGonderilebilir =
      !limitReached && isWithinSendWindow(new Date(), settings.gonderim_baslangic_saati, settings.gonderim_bitis_saati);
    if (!odemeGonderilebilir) query = query.neq('tur', ODEME_MESAJ_TUR);
    const rows = unwrap(await query);
    const row = rows?.[0];
    if (!row) return false;

    const isReminder = row.tur === 'randevu' && Boolean(row.randevu_tarihi);
    const isTest = !row.randevu_id && !isReminder && row.tur !== ODEME_MESAJ_TUR;
    const sinceLast = Date.now() - lastSentAtMs;
    const requiredGap = isTest ? Math.min(nextDelayMs, TEST_MESSAGE_GAP_MS) : nextDelayMs;
    if (sinceLast < requiredGap) return true; // sıra bekliyor, başka mesaj gönderme

    const staleReason = isReminder ? await staleReminderReason(userId, row) : '';
    if (staleReason) {
      unwrap(
        await supabase
          .from(LOGS_TABLE)
          .update({ durum: 'atlandi', hata_mesaji: staleReason })
          .eq('id', row.id)
          .eq('durum', 'bekliyor')
      );
      return true;
    }

    const phone = normalizeTurkishPhoneToE164(row.telefon);
    if (!phone.valid) {
      unwrap(
        await supabase
          .from(LOGS_TABLE)
          .update({ durum: 'atlandi', hata_mesaji: phone.reason || NO_PHONE_MESSAGE })
          .eq('id', row.id)
          .eq('durum', 'bekliyor')
      );
      return true;
    }
    if (!isSocketUsable()) return true;

    let text = String(row.mesaj_metni || '').trim();
    if (!text) {
      const template = pickTemplateForAppointment(normalizeTemplates(settings.sablonlar), row.id);
      text = renderReminderMessage(template, {
        hasta: row.hasta,
        tarih: row.randevu_tarihi,
        saat: row.randevu_saati,
        doktor: row.doktor_adi,
        klinik: settings.klinik_adi,
      });
    }

    // Çifte gönderimi önlemek için kaydı atomik olarak üstlen.
    const { data: claimed, error: claimErr } = await supabase
      .from(LOGS_TABLE)
      .update({ durum: 'gonderiliyor', telefon: phone.normalized, mesaj_metni: text })
      .eq('id', row.id)
      .eq('durum', 'bekliyor')
      .select('id');
    if (claimErr) {
      if (isUniqueViolation(claimErr)) {
        await supabase
          .from(LOGS_TABLE)
          .update({ durum: 'atlandi', hata_mesaji: 'Bu randevu için zaten bir hatırlatma kaydı var.' })
          .eq('id', row.id);
        return true;
      }
      throw claimErr;
    }
    if (!Array.isArray(claimed) || claimed.length === 0) return true;

    await deliver(row.id, phone.normalized, text, settings);
    return true;
  }

  // --- Öncelik 2: Otomatik planlayıcı --------------------------------------

  async function processAutoReminders(userId, settings) {
    if (Date.now() - lastSentAtMs < nextDelayMs) return;
    const now = new Date();
    const leadHours = Number(settings.onceki_saat) || 24;

    const from = toLocalIsoDate(now);
    const toDate = new Date(now);
    toDate.setDate(toDate.getDate() + Math.ceil(leadHours / 24) + 1);
    const to = toLocalIsoDate(toDate);

    const appts = unwrap(
      await supabase
        .from('randevular')
        .select('id, tarih, baslangic_saati, hasta, doktor_id, durum')
        .eq('user_id', userId)
        .eq('durum', 'Planlandı')
        .gte('tarih', from)
        .lte('tarih', to)
        .order('tarih', { ascending: true })
        .order('baslangic_saati', { ascending: true })
    );

    const candidates = (appts || [])
      .map((a) => ({ appt: a, win: computeReminderWindow(a.tarih, a.baslangic_saati, leadHours, now) }))
      .filter((c) => c.win.isEligible)
      .sort((a, b) => a.win.apptDate.getTime() - b.win.apptDate.getTime());
    if (candidates.length === 0) return;

    const [patientList, doctorRows, logRows] = await Promise.all([
      fetchAllRows(() =>
        supabase.from('hastalar').select('*').eq('user_id', userId).order('id')
      ),
      supabase.from('doktorlar').select('id, ad_soyad, unvan').eq('user_id', userId),
      supabase
        .from(LOGS_TABLE)
        .select('randevu_id, randevu_tarihi, randevu_saati, durum, hata_mesaji, created_at')
        .eq('user_id', userId)
        .in(
          'randevu_id',
          candidates.map((c) => c.appt.id)
        ),
    ]);
    if (doctorRows.error) throw doctorRows.error;
    if (logRows.error) throw logRows.error;

    const phoneByPatient = new Map();
    for (const p of patientList || []) {
      const key = String(p.hasta_adi || '').trim().toLocaleLowerCase('tr-TR');
      // İletişim kişisi (2. telefon) seçiliyse hatırlatma ona gider.
      if (key && !phoneByPatient.has(key)) phoneByPatient.set(key, pickReminderPhoneRaw(p).raw);
    }
    const doctorById = new Map();
    for (const d of doctorRows.data || []) {
      doctorById.set(d.id, `${d.unvan || ''} ${d.ad_soyad || ''}`.trim());
    }

    const logsByAppt = new Map();
    for (const l of logRows.data || []) {
      const key = `${l.randevu_id}|${l.randevu_tarihi}|${l.randevu_saati}`;
      if (!logsByAppt.has(key)) logsByAppt.set(key, []);
      logsByAppt.get(key).push(l);
    }

    const templates = normalizeTemplates(settings.sablonlar);

    for (const { appt, win } of candidates) {
      const logs = logsByAppt.get(`${appt.id}|${appt.tarih}|${appt.baslangic_saati}`) || [];
      if (logs.some((l) => BLOCKING_STATUSES.has(l.durum))) continue;

      // Hata alan randevularda sınırsız tekrar denemeyi önle (ban riski).
      const failures = logs.filter((l) => l.durum === 'hata');
      if (failures.length > 0) {
        const latest = Math.max(...failures.map((l) => new Date(l.created_at).getTime() || 0));
        const permanent = failures.some((l) => l.hata_mesaji === NOT_ON_WA_MESSAGE);
        if (permanent || failures.length >= HATA_MAX_ATTEMPTS || Date.now() - latest < HATA_RETRY_GAP_MS) {
          continue;
        }
      }

      const patientKey = String(appt.hasta || '').trim().toLocaleLowerCase('tr-TR');
      const phone = normalizeTurkishPhoneToE164(phoneByPatient.get(patientKey) || '');
      const doktorAdi = appt.doktor_id ? doctorById.get(appt.doktor_id) || '' : '';

      const baseRow = {
        user_id: userId,
        randevu_id: appt.id,
        hasta: appt.hasta,
        randevu_tarihi: appt.tarih,
        randevu_saati: appt.baslangic_saati,
        doktor_adi: doktorAdi,
        kanal: 'baileys',
        planlanan_zaman: win.triggerDate.toISOString(),
      };

      if (!phone.valid) {
        const { error } = await supabase.from(LOGS_TABLE).insert({
          ...baseRow,
          telefon: '',
          durum: 'atlandi',
          hata_mesaji: phone.reason || NO_PHONE_MESSAGE,
        });
        if (error && !isUniqueViolation(error)) throw error;
        continue;
      }

      if (!isSocketUsable()) return;

      const template = pickTemplateForAppointment(templates, `${appt.id}|${appt.tarih}|${appt.baslangic_saati}`);
      const text = renderReminderMessage(template, {
        hasta: appt.hasta,
        tarih: appt.tarih,
        saat: appt.baslangic_saati,
        doktor: doktorAdi,
        klinik: settings.klinik_adi,
      });

      // ÖNCE 'gonderiliyor' olarak kaydet; unique index çifte gönderimi engeller.
      const { data: inserted, error: insErr } = await supabase
        .from(LOGS_TABLE)
        .insert({ ...baseRow, telefon: phone.normalized, mesaj_metni: text, durum: 'gonderiliyor' })
        .select('id')
        .single();
      if (insErr) {
        if (isUniqueViolation(insErr)) continue;
        throw insErr;
      }

      await deliver(inserted.id, phone.normalized, text, settings);
      return; // tick başına en fazla 1 mesaj
    }
  }

  // --- Lab günlük iş listesi -----------------------------------------------
  // Belirlenen gün/saatte her lab için tek bir mesaj kuyruğa alınır ('bekliyor');
  // gönderimi manuel kuyruk yapar (tek tek, aralıklı). Köprü o saatte kapalıysa
  // gün içinde gönderim bitiş saatine kadar telafi edilir.

  let labDigestDoneKey = '';

  async function processLabDigest(userId, settings) {
    if (settings.lab_bildirim_aktif !== true) return;
    const phones = normalizeLabPhones(settings.lab_telefonlari);
    const targets = Object.entries(phones)
      .map(([lab, raw]) => ({ lab, phone: normalizeTurkishPhoneToE164(raw) }))
      .filter((t) => t.phone.valid);
    if (targets.length === 0) return;

    const now = new Date();
    if (!normalizeLabDigestDays(settings.lab_bildirim_gunleri).includes(now.getDay())) return;
    const startMin = labDigestTimeToMinutes(settings.lab_bildirim_saati, 9 * 60);
    const endMin = Math.max(
      startMin + 60,
      labDigestTimeToMinutes(settings.gonderim_bitis_saati, 20 * 60 + 30)
    );
    const curMin = now.getHours() * 60 + now.getMinutes();
    if (curMin < startMin || curMin > endMin) return;

    const today = toLocalIsoDate(now);
    const doneKey = `${today}|${JSON.stringify(phones)}`;
    if (labDigestDoneKey === doneKey) return;

    const existing = unwrap(
      await supabase
        .from(LOGS_TABLE)
        .select('lab_adi')
        .eq('user_id', userId)
        .eq('tur', LAB_DIGEST_TUR_GUNLUK)
        .eq('randevu_tarihi', today)
    );
    const doneLabs = new Set((existing || []).map((r) => r.lab_adi));
    const pending = targets.filter((t) => !doneLabs.has(t.lab));
    if (pending.length === 0) {
      labDigestDoneKey = doneKey;
      return;
    }

    const [labRows, doctorRes] = await Promise.all([
      fetchAllRows(() =>
        supabase
          .from('lab_isleri')
          .select('*')
          .eq('user_id', userId)
          .in('lab', pending.map((t) => t.lab))
          .order('created_at', { ascending: true })
          .order('id')
      ),
      supabase.from('doktorlar').select('id, ad_soyad, unvan').eq('user_id', userId),
    ]);
    if (doctorRes.error) throw doctorRes.error;
    const doctorNameById = new Map(
      (doctorRes.data || []).map((d) => [d.id, `${d.unvan || ''} ${d.ad_soyad || ''}`.trim()])
    );
    // Aynı güne düşen gönderim bekleyen / labdan beklenen işler randevu listesindeki saat sırasıyla dizilir.
    let labRowsWithTimes = attachLabAppointmentTimes(labRows, []);
    const apptDates = labAppointmentDates(labRows, { onlyOpen: true });
    if (apptDates.length > 0) {
      const { data: apptRows, error: apptErr } = await supabase
        .from('randevular')
        .select('hasta, tarih, baslangic_saati, durum')
        .eq('user_id', userId)
        .in('tarih', apptDates.slice(-150));
      if (!apptErr) labRowsWithTimes = attachLabAppointmentTimes(labRows, apptRows || []);
    }
    const groups = groupLabDigestItems(labRowsWithTimes);

    for (const { lab, phone } of pending) {
      const g = groups.get(lab) || { gidecek: [], beklenen: [] };
      const text = buildLabDigestMessage({
        lab,
        klinik: settings.klinik_adi,
        gidecek: g.gidecek,
        beklenen: g.beklenen,
        todayIso: today,
        doctorNameById,
      });
      const row = {
        user_id: userId,
        randevu_id: null,
        hasta: labDigestLogTitle(lab),
        telefon: phone.normalized,
        randevu_tarihi: today,
        randevu_saati: '',
        doktor_adi: '',
        kanal: 'baileys',
        tur: LAB_DIGEST_TUR_GUNLUK,
        lab_adi: lab,
        mesaj_metni: text,
        durum: text ? 'bekliyor' : 'atlandi',
        hata_mesaji: text ? '' : LAB_DIGEST_EMPTY_MESSAGE,
        planlanan_zaman: now.toISOString(),
      };
      const { error } = await supabase.from(LOGS_TABLE).insert(row);
      if (error && !isUniqueViolation(error)) throw error;
      if (!error) {
        console.log(
          text
            ? `[Lab] ${lab} için günlük iş listesi kuyruğa alındı (${g.gidecek.length} gönderilecek, ${g.beklenen.length} beklenen).`
            : `[Lab] ${lab} için bugün bildirilecek iş yok.`
        );
      }
    }
  }

  // --- Ana döngü ------------------------------------------------------------

  async function tick() {
    if (stopped || isTickRunning || !isSocketUsable()) return;
    isTickRunning = true;
    try {
      const user =
        Date.now() - lastHeartbeatMs >= HEARTBEAT_MIN_GAP_MS ? await writeHeartbeat('bagli') : await ensureSupabaseUser();
      if (!user) return; // tablo yok / oturum sorunu: uyarı zaten yazıldı
      const userId = user.id;

      const settings = await loadSettings(userId);
      if (!settings) return;
      missingTableWarned = false;

      if (!staleCleaned) await markStaleSending(userId);
      if (!lastSentLoaded) await loadLastSentFromDb(userId, settings);
      if (!isSocketUsable()) return;

      const settingsAktif = settings.aktif === true && (settings.kanal || 'baileys') === 'baileys';
      const limit = Number(settings.gunluk_limit) || 20;
      const sentToday = await countSentToday(userId);
      const limitReached = sentToday >= limit;

      // Lab günlük listesi: zamanı geldiyse kuyruğa eklenir (gönderimi manuel kuyruk yapar).
      try {
        await processLabDigest(userId, settings);
      } catch (err) {
        handleDbError(err, 'Lab iş listesi hazırlanamadı');
      }
      if (!isSocketUsable()) return;

      // Öncelik 1: manuel / test kuyruğu (aktif = false olsa bile çalışır).
      const handled = await processManualQueue(userId, settings, limitReached);
      if (handled) return;

      // Öncelik 2: otomatik hatırlatma planlayıcı.
      if (!settingsAktif || limitReached) return;
      if (!isWithinSendWindow(new Date(), settings.gonderim_baslangic_saati, settings.gonderim_bitis_saati)) return;
      await processAutoReminders(userId, settings);
    } catch (err) {
      handleDbError(err, 'Hatırlatma döngüsü hatası');
    } finally {
      isTickRunning = false;
    }
  }

  function ensureInterval() {
    if (stopped) return;
    if (!timer) {
      timer = setInterval(() => {
        tick().catch((err) => console.warn('[Hatırlatma] Beklenmeyen hata:', errText(err)));
      }, pollMs);
    }
    // Bağımsız canlılık sinyali: tick uzun sürse/takılsa bile köprü durumu güncel kalır.
    if (!heartbeatTimer) {
      heartbeatTimer = setInterval(() => {
        if (stopped || !isSocketUsable()) return;
        if (Date.now() - lastHeartbeatMs < HEARTBEAT_MIN_GAP_MS) return;
        void writeHeartbeat('bagli');
      }, HEARTBEAT_MIN_GAP_MS + 10 * 1000);
    }
  }

  // --- Dış API --------------------------------------------------------------

  function attachSocket(newSock) {
    if (stopped) return;
    sock = newSock;
    socketAttachedAtMs = Date.now();
    ensureInterval();
    void writeHeartbeat('bagli');
    if (kickTimer) clearTimeout(kickTimer);
    // Bağlantı kurulur kurulmaz bekleyen test kuyruğu hızlıca işlensin.
    kickTimer = setTimeout(() => {
      kickTimer = null;
      tick().catch((err) => console.warn('[Hatırlatma] Beklenmeyen hata:', errText(err)));
    }, 8000);
  }

  function detachSocket(status = 'bagli_degil', qr = null) {
    sock = null;
    socketAttachedAtMs = 0;
    if (kickTimer) {
      clearTimeout(kickTimer);
      kickTimer = null;
    }
    if (stopped) return Promise.resolve(null);
    return writeHeartbeat(status, qr);
  }

  // index.mjs bekçisi için: bağlıyken canlılık sinyali uzun süre yazılamıyorsa süreç yeniden başlatılır.
  function getHealth() {
    return {
      connected: Boolean(sock) && isSocketUsable(),
      socketAttachedAtMs,
      lastConnectedHeartbeatMs,
    };
  }

  function stop() {
    stopped = true;
    sock = null;
    if (timer) clearInterval(timer);
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    if (kickTimer) clearTimeout(kickTimer);
    timer = null;
    heartbeatTimer = null;
    kickTimer = null;
  }

  return { attachSocket, detachSocket, getHealth, stop };
}
