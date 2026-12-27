// WhatsApp gelen kutusu: kayıtlı hastalardan gelen birebir mesajlar wa_gelen_mesajlar tablosuna yazılır.
// Gizlilik: numarası hiçbir hasta kartında olmayan kişinin mesajı kaydedilmez, içeriği günlüğe de yazılmaz.
// Fotoğraf, ses ve belge indirilmez; yalnızca türü ve varsa açıklaması tutulur.

import { normalizeTurkishPhoneToE164 } from '../src/lib/whatsappReminderUtils.js';
import { fetchAllRows, isMissingTableError, isUniqueViolation } from './reminderWorker.mjs';

const TABLO = 'wa_gelen_mesajlar';
const HASTA_ONBELLEK_MS = 60 * 1000;
const DENEME_ARALIKLARI_MS = [5000, 30000];
const METIN_SINIRI = 4000;

export function unwrapMessageContent(rawMessage) {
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

/** Mesajın türü ve yazısı; gösterilecek bir şey yoksa (silme bildirimi, geri alınan tepki...) null. */
export function mesajIcerigi(rawMessage) {
  const m = unwrapMessageContent(rawMessage);
  const temiz = (v) => String(v || '').trim().slice(0, METIN_SINIRI);

  const duzeltme = (m.editedMessage?.message || m).protocolMessage?.editedMessage;
  if (duzeltme) {
    const yeni = mesajIcerigi(duzeltme);
    return yeni?.metin ? { ...yeni, metin: `Düzeltme: ${yeni.metin}` } : null;
  }
  const yazi = temiz(m.conversation || m.extendedTextMessage?.text);
  if (yazi) return { tur: 'yazi', metin: yazi };
  const tepki = temiz(m.reactionMessage?.text);
  if (tepki) return { tur: 'tepki', metin: tepki };
  if (m.imageMessage) return { tur: 'foto', metin: temiz(m.imageMessage.caption) };
  if (m.videoMessage || m.ptvMessage) return { tur: 'video', metin: temiz(m.videoMessage?.caption) };
  if (m.audioMessage) return { tur: 'ses', metin: '' };
  if (m.documentMessage) return { tur: 'belge', metin: temiz(m.documentMessage.caption || m.documentMessage.fileName) };
  if (m.stickerMessage) return { tur: 'cikartma', metin: '' };
  if (m.locationMessage || m.liveLocationMessage) return { tur: 'konum', metin: temiz(m.locationMessage?.name) };
  if (m.contactMessage || m.contactsArrayMessage) return { tur: 'kisi', metin: temiz(m.contactMessage?.displayName) };
  return null;
}

const ayniNumara = (ham, telefon) => {
  const n = normalizeTurkishPhoneToE164(ham);
  return n.valid && n.normalized === telefon;
};
const kucuk = (v) => String(v || '').trim().toLocaleLowerCase('tr-TR');

/** Numaranın hastası. Ortak numarada önce son mesaj gönderdiğimiz hasta, sonra numaranın sahibi seçilir. */
export function hastaSec(telefon, hastalar, sonMesajHastasi = '') {
  const adaylar = hastalar.filter((h) => ayniNumara(h.telefon, telefon) || ayniNumara(h.telefon2, telefon));
  return (
    adaylar.find((h) => kucuk(h.hasta_adi) === kucuk(sonMesajHastasi)) ||
    adaylar.find((h) => ayniNumara(h.telefon, telefon)) ||
    adaylar[0] ||
    null
  );
}

const jidNumarasi = (jid) => {
  const m = /^(\d+)(?::\d+)?@s\.whatsapp\.net$/.exec(String(jid || ''));
  return m ? m[1] : '';
};

export function createGelenKutusu({ supabase, ensureSupabaseUser, lidToPn }) {
  let onbellek = { zaman: 0, hastalar: [] };
  let tabloUyarisi = false;

  async function hastalariGetir(userId) {
    if (Date.now() - onbellek.zaman > HASTA_ONBELLEK_MS) {
      const hastalar = await fetchAllRows(() =>
        supabase.from('hastalar').select('id, hasta_adi, telefon, telefon2').eq('user_id', userId).order('id')
      );
      onbellek = { zaman: Date.now(), hastalar };
    }
    return onbellek.hastalar;
  }

  async function sonMesajHastasi(userId, telefon) {
    const { data } = await supabase
      .from('wa_hatirlatma_loglari')
      .select('hasta')
      .eq('user_id', userId)
      .eq('telefon', telefon)
      .eq('durum', 'gonderildi')
      .not('tur', 'like', 'lab%')
      .order('gonderim_zamani', { ascending: false })
      .limit(1);
    return data?.[0]?.hasta || '';
  }

  async function gonderenNumarasi(key) {
    const numara = jidNumarasi(key.remoteJid) || jidNumarasi(key.remoteJidAlt);
    if (numara || !String(key.remoteJid).endsWith('@lid')) return numara;
    return jidNumarasi(await lidToPn(key.remoteJid));
  }

  async function kaydet(msg, icerik) {
    const telefon = await gonderenNumarasi(msg.key);
    if (!telefon) return;
    const user = await ensureSupabaseUser();
    const hastalar = await hastalariGetir(user.id);
    if (!hastaSec(telefon, hastalar)) return;
    const hasta = hastaSec(telefon, hastalar, await sonMesajHastasi(user.id, telefon));
    const { error } = await supabase.from(TABLO).insert({
      user_id: user.id,
      hasta_id: hasta.id,
      telefon,
      ...icerik,
      wa_message_id: msg.key.id,
      gelis_zamani: new Date((Number(msg.messageTimestamp) || Date.now() / 1000) * 1000).toISOString(),
    });
    if (error && !isUniqueViolation(error)) throw error;
    if (!error) console.log(`[Gelen kutusu] Hasta mesajı kaydedildi (${icerik.tur}).`);
  }

  /** Grup, durum ve kendi mesajlarımız atlanır. WhatsApp mesajı bir daha iletmez; geçici hatada yeniden denenir. */
  async function isle(msg) {
    const jid = String(msg?.key?.remoteJid || '');
    if (msg?.key?.fromMe || !msg?.key?.id || !/@(s\.whatsapp\.net|lid)$/.test(jid)) return;
    const icerik = mesajIcerigi(msg.message);
    if (!icerik) return;
    for (let deneme = 0; ; deneme += 1) {
      try {
        await kaydet(msg, icerik);
        return;
      } catch (err) {
        if (isMissingTableError(err)) {
          if (!tabloUyarisi) console.warn('[Gelen kutusu] Tablo yok: supabase_gelen_mesajlar.sql çalıştırılmalı.');
          tabloUyarisi = true;
          return;
        }
        if (deneme >= DENEME_ARALIKLARI_MS.length) {
          console.warn('[Gelen kutusu] Hasta mesajı kaydedilemedi:', err?.message || err);
          return;
        }
        await new Promise((r) => setTimeout(r, DENEME_ARALIKLARI_MS[deneme]));
      }
    }
  }

  return { isle };
}
