import { afterEach, describe, expect, it, vi } from 'vitest';
import { filmDosyaAdi, filmiKaydet, filmiKopyala } from '../filmDosya';

const film = { hasta: 'Ayşe Yılmaz', filmTuru: 'Panoramik', filmTarihi: '2026-12-28', storagePath: 'u/a.jpg' };

afterEach(() => vi.unstubAllGlobals());

describe('filmDosyaAdi', () => {
  it('hasta, tür ve tarihten ad üretir', () => {
    expect(filmDosyaAdi(film)).toBe('Ayşe Yılmaz - Panoramik - 2026-12-28.jpg');
  });
  it('dosya adında geçersiz karakterleri temizler, uzantıyı korur', () => {
    expect(filmDosyaAdi({ hasta: 'A/B: C', filmTuru: '', storagePath: 'u/a.PNG' })).toBe('A B C.png');
  });
  it('bilgi yoksa varsayılan ad verir', () => {
    expect(filmDosyaAdi(null)).toBe('Film.jpg');
  });
});

describe('filmiKaydet', () => {
  it('seçilen dosyaya orijinal içeriği yazar', async () => {
    const blob = new Blob(['x'], { type: 'image/jpeg' });
    const write = vi.fn();
    const close = vi.fn();
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, blob: async () => blob })));
    vi.stubGlobal('window', { showSaveFilePicker: async () => ({ createWritable: async () => ({ write, close }) }) });
    expect(await filmiKaydet(async () => 'https://x/a.jpg', film)).toBe(true);
    expect(write).toHaveBeenCalledWith(blob);
    expect(close).toHaveBeenCalled();
  });
  it('kullanıcı vazgeçerse false döner', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, blob: async () => new Blob([]) })));
    vi.stubGlobal('window', {
      showSaveFilePicker: async () => {
        throw Object.assign(new Error('iptal'), { name: 'AbortError' });
      },
    });
    expect(await filmiKaydet(async () => 'https://x/a.jpg', film)).toBe(false);
  });
  it('indirme başarısızsa hata verir', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })));
    vi.stubGlobal('window', {});
    await expect(filmiKaydet(async () => 'https://x/a.jpg', film)).rejects.toThrow('Film indirilemedi.');
  });
});

describe('filmiKopyala', () => {
  it('desteklenmeyen tarayıcıda anlaşılır hata verir', async () => {
    vi.stubGlobal('navigator', {});
    await expect(filmiKopyala(async () => 'x')).rejects.toThrow('desteklemiyor');
  });
});
