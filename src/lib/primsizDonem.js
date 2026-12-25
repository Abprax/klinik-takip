import { toIsoDateLocal } from './utils';

const ISO_TARIH = /^\d{4}-\d{2}-\d{2}$/;

/**
 * İşlem tarihi hekimin primsiz döneminde mi? Veritabanındaki kayitlar_primsiz_donem tetikleyicisiyle aynı kural.
 * Başlangıç boşsa baştan beri, bitiş boşsa açık uçludur; tarihi belirsiz kayıtta girildiği gün esas alınır.
 */
export function primsizDonemde(donem, tarih, girisZamani = '') {
  if (!donem) return false;
  let gun = String(tarih || '').trim();
  if (!ISO_TARIH.test(gun)) gun = toIsoDateLocal(girisZamani ? new Date(girisZamani) : new Date());
  return (!donem.baslangic || gun >= donem.baslangic) && (!donem.bitis || gun <= donem.bitis);
}

export function hekimPrimsizDonemde(doctors, doktorId, tarih, girisZamani = '') {
  if (!doktorId) return false;
  return primsizDonemde((doctors || []).find((d) => d.id === doktorId)?.primsizDonem, tarih, girisZamani);
}
