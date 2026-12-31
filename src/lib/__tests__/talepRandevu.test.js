import { beforeEach, describe, expect, it, vi } from 'vitest';

// Bellekte duran küçük bir veritabanı: talep onayının randevu listesine etkisi uçtan uca denenir
const db = vi.hoisted(() => ({ kayitlar: [], randevular: [], degisiklik_talepleri: [], rpcHata: null }));

vi.mock('../supabase', () => {
  const sorgu = (tablo) => {
    let is = 'select';
    let veri = null;
    let tek = false;
    const kosullar = [];
    const calistir = () => {
      const uyan = db[tablo].filter((r) => kosullar.every(([k, v]) => r[k] === v));
      if (is === 'insert') db[tablo].push({ id: `yeni${db[tablo].length}`, macrodental_id: '', ...veri });
      if (is === 'update') uyan.forEach((r) => Object.assign(r, veri));
      if (is === 'delete') db[tablo] = db[tablo].filter((r) => !uyan.includes(r));
      const kopya = uyan.map((r) => ({ ...r }));
      return { data: tek ? kopya[0] || null : kopya, error: null };
    };
    const q = {
      select: () => q,
      insert: (v) => ((is = 'insert'), (veri = v), q),
      update: (v) => ((is = 'update'), (veri = v), q),
      delete: () => ((is = 'delete'), q),
      eq: (k, v) => (kosullar.push([k, v]), q),
      single: () => ((tek = true), q),
      maybeSingle: () => ((tek = true), q),
      then: (ok, hata) => Promise.resolve(calistir()).then(ok, hata),
    };
    return q;
  };
  return {
    isSupabaseConfigured: true,
    MIN_PASSWORD_LENGTH: 8,
    supabase: {
      from: sorgu,
      rpc: async (_ad, { p_talep_id: id, p_onay: onay }) => {
        if (db.rpcHata) return { data: null, error: db.rpcHata };
        const talep = db.degisiklik_talepleri.find((t) => t.id === id);
        const kayit = db.kayitlar.find((k) => k.id === talep.kayit_id);
        if (onay && talep.islem === 'guncelle') Object.assign(kayit, talep.yeni_deger);
        if (onay && talep.islem === 'sil') db.kayitlar = db.kayitlar.filter((k) => k !== kayit);
        return { data: talep, error: null };
      },
    },
  };
});

import { decideChangeRequest } from '../api';

const talepKur = (yeni_deger, islem = 'guncelle') => {
  db.degisiklik_talepleri = [{ id: 't1', kayit_id: 'k1', islem, yeni_deger }];
};
const ozet = () => db.randevular.map((r) => [r.tarih, r.baslangic_saati, r.hasta, r.islem, r.durum]);

describe('decideChangeRequest randevuyu da günceller', () => {
  beforeEach(() => {
    const ortak = { hasta: 'Işıl Yıldız', islem: 'Çekim', dis_no: '18', doktor_id: 'd1', not_text: '' };
    db.rpcHata = null;
    db.kayitlar = [{ id: 'k1', tarih: '2026-12-18', saat: '10:00 - 10:30', adet: 1, ...ortak }];
    db.randevular = [
      { id: 'r1', tarih: '2026-12-18', baslangic_saati: '10:00', bitis_saati: '10:30', durum: 'Tamamlandı', macrodental_id: '', ...ortak },
    ];
  });
  const eski = ['2026-12-18', '10:00', 'Işıl Yıldız', 'Çekim', 'Tamamlandı'];

  it('tarih değişince randevu yeni güne geçer, eski günde kalmaz', async () => {
    talepKur({ tarih: '2026-12-19' });
    await decideChangeRequest('t1', true);
    expect(ozet()).toEqual([['2026-12-19', '10:00', 'Işıl Yıldız', 'Çekim', 'Tamamlandı']]);
  });
  it('yalnızca saat değişince aynı satır yeni saate geçer', async () => {
    talepKur({ saat: '11:00 - 11:30' });
    await decideChangeRequest('t1', true);
    expect(ozet()).toEqual([['2026-12-18', '11:00', 'Işıl Yıldız', 'Çekim', 'Tamamlandı']]);
  });
  it('hasta adı değişince eski adla satır kalmaz', async () => {
    talepKur({ hasta: 'Ali Örnek' });
    await decideChangeRequest('t1', true);
    expect(ozet()).toEqual([['2026-12-18', '10:00', 'Ali Örnek', 'Çekim', 'Tamamlandı']]);
  });
  it('red, silme ve yalnızca ücret değişikliği randevuya dokunmaz', async () => {
    db.randevular[0].baslangic_saati = '09:00';
    const once = ozet();
    talepKur({ tarih: '2026-12-19' });
    await decideChangeRequest('t1', false);
    expect(ozet()).toEqual(once);
    talepKur({ birim_ucret: 500 });
    await decideChangeRequest('t1', true);
    expect(ozet()).toEqual(once);
    talepKur(null, 'sil');
    await decideChangeRequest('t1', true);
    expect(ozet()).toEqual(once);
  });
  it('onay başarısızsa randevu değişmez', async () => {
    db.rpcHata = new Error('Bu talep zaten sonuçlandırılmış.');
    talepKur({ tarih: '2026-12-19' });
    await expect(decideChangeRequest('t1', true)).rejects.toThrow('sonuçlandırılmış');
    expect(ozet()).toEqual([eski]);
  });
});
