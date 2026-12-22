import { addMinutesToTime } from './utils';

const SAAT_RE = /^\d{2}:\d{2}$/;
const VARSAYILAN_SURE_DK = 30;

const kucuk = (v) => String(v || '').trim().toLocaleLowerCase('tr-TR');

function aralik(baslangic, bitis) {
  const bas = String(baslangic || '').trim();
  const bit = String(bitis || '').trim();
  if (!SAAT_RE.test(bas)) return null;
  return { bas, bit: SAAT_RE.test(bit) && bit > bas ? bit : addMinutesToTime(bas, VARSAYILAN_SURE_DK) };
}

/**
 * Aynı gün, aynı hekimde saati yeni randevuyla çakışan BAŞKA hastaların randevularını döner.
 * Aynı hastanın aynı saatteki ikinci işlemi çakışma sayılmaz; gelmeyen / iptal randevu yer tutmaz.
 * Var olan randevunun günü, saati ve hekimi değişmediyse (yalnızca not vb. düzenleniyorsa) uyarı verilmez.
 */
export function cakisanRandevular(yeni, gunRandevulari = []) {
  if (!yeni?.doktorId || (yeni.durum && yeni.durum !== 'Planlandı')) return [];
  const y = aralik(yeni.baslangicSaati, yeni.bitisSaati);
  if (!y) return [];

  const kendisi = yeni.id ? gunRandevulari.find((a) => String(a.id) === String(yeni.id)) : null;
  if (kendisi && kendisi.doktorId === yeni.doktorId && kendisi.durum === 'Planlandı') {
    const k = aralik(kendisi.baslangicSaati, kendisi.bitisSaati);
    if (k && k.bas === y.bas && k.bit === y.bit) return [];
  }

  return gunRandevulari.filter((a) => {
    if (yeni.id && String(a.id) === String(yeni.id)) return false;
    if (a.doktorId !== yeni.doktorId || a.durum === 'Gelmedi' || a.durum === 'İptal') return false;
    if (kucuk(a.hasta) === kucuk(yeni.hasta)) return false;
    const m = aralik(a.baslangicSaati, a.bitisSaati);
    return Boolean(m) && m.bas < y.bit && y.bas < m.bit;
  });
}
