// Eksik Bilgiler sayfasının veritabanı işlemleri.
import { EKSIK_ALANLAR } from './eksikBilgi';
import { isDoctorRole, todayIsoIstanbul } from './role';
import { supabase } from './supabase';

const SAYFA = 1000;
const HASTA_KOLONLARI = 'id, hasta_adi, protokol_no, tc_no, dogum_tarihi, telefon, doktor_id';

async function hepsiniOku(tablo, kolonlar) {
  const satirlar = [];
  for (let bas = 0; ; bas += SAYFA) {
    const { data, error } = await supabase.from(tablo).select(kolonlar).order('id').range(bas, bas + SAYFA - 1);
    if (error) throw error;
    satirlar.push(...(data || []));
    if ((data || []).length < SAYFA) return satirlar;
  }
}

const adAnahtari = (ad) => String(ad || '').trim().toLocaleLowerCase('tr-TR');

const hastaSatiri = (r) => ({
  id: r.id,
  hastaAdi: r.hasta_adi || '',
  protokolNo: r.protokol_no || '',
  tcNo: r.tc_no || '',
  dogumTarihi: r.dogum_tarihi || '',
  telefon: r.telefon || '',
  doktorId: r.doktor_id || '',
});

/** Bütün hastalar + işlem ya da randevusu var mı (gelen) + bugüne kadarki son geliş. */
export async function getEksikBilgiHastalari() {
  const [hastalar, kayitlar, randevular] = await Promise.all([
    hepsiniOku('hastalar', HASTA_KOLONLARI),
    hepsiniOku(isDoctorRole() ? 'kayitlar_gorunum' : 'kayitlar', 'id, hasta, tarih'),
    hepsiniOku('randevular', 'id, hasta, tarih'),
  ]);
  const bugun = todayIsoIstanbul();
  const sonTarih = new Map();
  [...kayitlar, ...randevular].forEach((r) => {
    const ad = adAnahtari(r.hasta);
    const onceki = sonTarih.get(ad) || '';
    const tarih = /^\d{4}-\d{2}-\d{2}$/.test(r.tarih || '') && r.tarih <= bugun ? r.tarih : '';
    sonTarih.set(ad, tarih > onceki ? tarih : onceki);
  });
  return hastalar
    .filter((r) => adAnahtari(r.hasta_adi))
    .map((r) => {
      const ad = adAnahtari(r.hasta_adi);
      return { ...hastaSatiri(r), gelen: sonTarih.has(ad), sonTarih: sonTarih.get(ad) || '' };
    });
}

/**
 * Yalnızca değişen alanları yazar. Satır bu sırada başka yerden değiştiyse (MacroDental eşitlemesi,
 * başka bilgisayar) üzerine yazılmaz; hata.guncel ile veritabanındaki hali döner.
 */
export async function saveEksikBilgi(hasta, degisiklik) {
  const alanlar = EKSIK_ALANLAR.filter((a) => a.id in degisiklik);
  let sorgu = supabase
    .from('hastalar')
    .update(Object.fromEntries(alanlar.map((a) => [a.kolon, degisiklik[a.id]])))
    .eq('id', hasta.id);
  alanlar.forEach((a) => {
    sorgu = sorgu.eq(a.kolon, hasta[a.id]);
  });
  const { data, error } = await sorgu.select(HASTA_KOLONLARI);
  if (error) throw error;
  if (data?.length) return hastaSatiri(data[0]);

  const { data: simdiki, error: okumaHatasi } = await supabase
    .from('hastalar')
    .select(HASTA_KOLONLARI)
    .eq('id', hasta.id)
    .maybeSingle();
  if (okumaHatasi) throw okumaHatasi;
  if (!simdiki) throw new Error('Bu hasta kartı silinmiş.');
  const guncel = hastaSatiri(simdiki);
  if (alanlar.every((a) => guncel[a.id] === hasta[a.id])) {
    throw new Error('Bu hastayı düzenleme yetkiniz yok (sorumlu hekimi başka).');
  }
  const hata = new Error('Bu bilgi az önce başka yerden değişti. Yeni hali yüklendi, kontrol edip tekrar deneyin.');
  hata.guncel = guncel;
  throw hata;
}
