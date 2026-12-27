import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGelenKutusu, hastaSec, mesajIcerigi } from '../../../whatsapp-bridge/gelenMesaj.mjs';

describe('gelen mesajın içeriği', () => {
  it.each([
    ['düz yazı', { conversation: ' Gelemeyeceğim ' }, { tur: 'yazi', metin: 'Gelemeyeceğim' }],
    ['yanıt olarak yazılan', { extendedTextMessage: { text: 'Tamam' } }, { tur: 'yazi', metin: 'Tamam' }],
    ['süreli mesaj', { ephemeralMessage: { message: { conversation: 'Merhaba' } } }, { tur: 'yazi', metin: 'Merhaba' }],
    ['açıklamalı fotoğraf', { imageMessage: { caption: 'Dişim' } }, { tur: 'foto', metin: 'Dişim' }],
    ['ses kaydı', { audioMessage: { ptt: true } }, { tur: 'ses', metin: '' }],
    ['belge', { documentMessage: { fileName: 'tahlil.pdf' } }, { tur: 'belge', metin: 'tahlil.pdf' }],
    ['emoji tepkisi', { reactionMessage: { text: '👍' } }, { tur: 'tepki', metin: '👍' }],
    ['düzeltilen mesaj', { protocolMessage: { editedMessage: { conversation: 'Saat 4' } } }, { tur: 'yazi', metin: 'Düzeltme: Saat 4' }],
  ])('%s', (_ad, message, beklenen) => expect(mesajIcerigi(message)).toEqual(beklenen));

  it.each([
    ['geri alınan tepki', { reactionMessage: { text: '' } }],
    ['silme bildirimi', { protocolMessage: { type: 0 } }],
    ['çözülemeyen mesaj', null],
    ['boş yazı', { conversation: '  ' }],
  ])('%s kaydedilmez', (_ad, message) => expect(mesajIcerigi(message)).toBeNull());
});

const ANNE = { id: 'anne', hasta_adi: 'Ayşe Örnek', telefon: '0532 111 22 33', telefon2: '' };
const COCUK = { id: 'cocuk', hasta_adi: 'Can Örnek', telefon: '', telefon2: '+90 532 111 22 33' };
const BASKA = { id: 'baska', hasta_adi: 'Ali Deneme', telefon: '0533 000 00 00', telefon2: '' };

describe('mesajın hastası', () => {
  it('numara kartta yoksa hasta yok', () => expect(hastaSec('905559998877', [ANNE, BASKA])).toBeNull());
  it('iletişim kişisinin numarası da eşleşir', () => expect(hastaSec('905321112233', [COCUK, BASKA])).toBe(COCUK));
  it('ortak numarada son mesaj gönderilen hasta', () =>
    expect(hastaSec('905321112233', [ANNE, COCUK], 'CAN ÖRNEK')).toBe(COCUK));
  it('ortak numarada mesaj gönderilmemişse numaranın sahibi', () =>
    expect(hastaSec('905321112233', [COCUK, ANNE])).toBe(ANNE));
});

describe('gelen kutusu', () => {
  let eklenen;
  let hatalar;
  let sonLog;
  const supabase = {
    from: (tablo) => {
      const q = {
        select: () => q, eq: () => q, not: () => q, order: () => q, limit: () => q, range: () => q,
        insert: async (row) => {
          const error = hatalar.shift() || null;
          if (!error) eklenen.push(row);
          return { error };
        },
        then: (ok) => ok({ data: tablo === 'hastalar' ? [ANNE, COCUK, BASKA] : sonLog, error: null }),
      };
      return q;
    },
  };
  const kutu = () =>
    createGelenKutusu({
      supabase,
      ensureSupabaseUser: async () => ({ id: 'u' }),
      lidToPn: async (lid) => (lid === '77@lid' ? '905330000000:3@s.whatsapp.net' : null),
    });
  const mesaj = (key, message = { conversation: 'Merhaba' }) => ({
    key: { id: 'm1', fromMe: false, ...key }, message, messageTimestamp: 1798182000,
  });

  beforeEach(() => {
    eklenen = [];
    hatalar = [];
    sonLog = [{ hasta: 'Can Örnek' }];
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('kayıtlı hastanın mesajını hastaya bağlar', async () => {
    await kutu().isle(mesaj({ remoteJid: '905330000000@s.whatsapp.net' }));
    expect(eklenen).toEqual([
      {
        user_id: 'u', hasta_id: 'baska', telefon: '905330000000', tur: 'yazi', metin: 'Merhaba',
        wa_message_id: 'm1', gelis_zamani: new Date(1798182000 * 1000).toISOString(),
      },
    ]);
  });

  it('gizli kimlikle (LID) gelen mesajda numarayı bulur', async () => {
    await kutu().isle(mesaj({ remoteJid: '55@lid', remoteJidAlt: '905330000000@s.whatsapp.net' }));
    await kutu().isle(mesaj({ remoteJid: '77@lid' }));
    expect(eklenen.map((r) => r.hasta_id)).toEqual(['baska', 'baska']);
  });

  it('ortak numarada son mesaj gönderilen hastaya bağlar', async () => {
    await kutu().isle(mesaj({ remoteJid: '905321112233@s.whatsapp.net' }));
    expect(eklenen[0].hasta_id).toBe('cocuk');
  });

  it('kayıtsız numara, grup, durum ve kendi mesajımız kaydedilmez, içeriği günlüğe yazılmaz', async () => {
    const k = kutu();
    await k.isle(mesaj({ remoteJid: '905559998877@s.whatsapp.net' }, { conversation: 'gizli' }));
    await k.isle(mesaj({ remoteJid: '1@g.us' }));
    await k.isle(mesaj({ remoteJid: 'status@broadcast' }));
    await k.isle(mesaj({ remoteJid: '905330000000@s.whatsapp.net', fromMe: true }));
    expect(eklenen).toEqual([]);
    expect(JSON.stringify([console.log.mock.calls, console.warn.mock.calls])).not.toContain('gizli');
  });

  it('geçici hatada yeniden dener', async () => {
    hatalar = [{ message: 'fetch failed' }];
    const p = kutu().isle(mesaj({ remoteJid: '905330000000@s.whatsapp.net' }));
    await vi.advanceTimersByTimeAsync(60000);
    await p;
    expect(eklenen).toHaveLength(1);
  });

  it('aynı mesaj ikinci kez gelirse sessizce geçer', async () => {
    hatalar = [{ code: '23505', message: 'duplicate key' }];
    await kutu().isle(mesaj({ remoteJid: '905330000000@s.whatsapp.net' }));
    expect(eklenen).toHaveLength(0);
    expect(console.warn).not.toHaveBeenCalled();
  });
});
