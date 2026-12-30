// "İşlem Ekle" formundaki tek bir işlemin (taslak) kuralları. Aynı hastaya birden çok işlem birlikte girilebilir:
// her işlem ayrı kayıttır; gün, saat, hekim, hasta, anamnez ve arşiv seçimi (ortak) hepsinde aynıdır.
import { baslikSorulur, cekimiKayitsizDisler, cekimSorulur, dikisSorulur, isCekim } from '../lib/cerrahi';
import { getRptStageError, isIlkOlcuIslem } from '../lib/labFlows';
import { hekimPrimsizDonemde } from '../lib/primsizDonem';
import { detectProcedureMeta, getDefaultImplantBrand, getImplantBrandFee } from '../lib/procedureCatalog';
import { birlikteAdaylari, hareketliCeneGerekli } from '../lib/protezVakalari';
import { ayniIslem } from '../lib/randevuIslemleri';
import {
  buildNoteWithTags,
  evaluateKanalUstuDolgu,
  getKanalUstuDolguValidationError,
  getProcedureDefaultFee,
  getSelectedToothCount,
  getToothBasedUnitPrim,
  isKanalUstuDolguProcedure,
  isKayitsizDisHasta,
  parseRecordTeeth,
  setAbutmentTag,
  setBirlikteTag,
} from '../lib/utils';
import { EMPTY_BASLIK, getBaslikError } from './BaslikChoice';
import { getBirlikteError } from './BirlikteChoice';
import { getCekimError } from './CekimChoice';
import { getDentinDeliveryError, resolveDentinLabAction } from './DentinDeliveryChoice';
import { EMPTY_DIKIS, getDikisError } from './DikisChoice';
import { hasLabAutomation } from './LabActionChoice';
import { getTeslimFormuError } from './TeslimFormuChoice';

/** Boş işlem. Arşiv kaydında primsiz ve labsız başlar. */
export const yeniTaslak = (arsiv = false) => ({
  islem: '',
  disNo: '',
  adet: 1,
  birimUcret: 0,
  implantBrand: '',
  primsiz: arsiv,
  teslimAnswer: '',
  teslimFormu: '',
  dikis: EMPTY_DIKIS,
  cekimDoktorId: '',
  baslik: EMPTY_BASLIK,
  abutmentDisler: [],
  birlikteYanit: null, // { anahtar, disler }: hasta ve işleme özel yanıt
  labAction: arsiv ? 'none' : 'done',
  simantasyonAnswer: '',
  simScope: '',
  simMaterial: '',
  customSiman: '',
  not: '',
  planItemId: null, // "Yapıldı İşle" ile gelindiyse tamamlanacak plan kalemi
});

export const bosTaslak = (t) => !t.islem && !String(t.disNo || '').trim() && !String(t.not || '').trim();

/** İşlemin varsayılan hasta ücreti */
export function varsayilanUcret(t, tarife) {
  if (!t.islem) return 0;
  const meta = detectProcedureMeta(t.islem, tarife);
  if (meta.isImplantPlacement) return getImplantBrandFee(t.implantBrand || getDefaultImplantBrand(tarife), tarife);
  if (meta.deliveryFollowUp && t.teslimAnswer === 'Teslim Edildi') return getProcedureDefaultFee(meta.deliveryFollowUp, tarife);
  return getProcedureDefaultFee(t.islem, tarife);
}

/** Arşiv modu açılınca / kapanınca işlemin değişen alanları */
export const arsivYamasi = (t, on, tarife) =>
  on
    ? { primsiz: true, labAction: 'none', birimUcret: 0, teslimFormu: '' }
    : { primsiz: false, labAction: 'done', birimUcret: varsayilanUcret(t, tarife) };

const birlikteAnahtari = (t, ortak) => `${String(ortak.hasta || '').trim()}|${t.islem}`;

/**
 * İşlemde hangi soruların sorulacağı, prim ve ücret önizlemesi.
 * ortak: { hasta, kayitsiz, doktorId, tarih, saat, tarihBelirsiz, anamnez, arsiv, isAdmin, tarife, doctors, records, recordsLoading }
 * oncekiler: aynı kayıtta bu işlemden önce kaydedilecek işlemler (kanal dolumu + kanal üstü dolgu birlikte girilebilir)
 */
export function islemSorulari(t, ortak, oncekiler = []) {
  const { hasta, doktorId, tarihBelirsiz, anamnez, arsiv, tarife, doctors, records = [] } = ortak;
  const tarih = tarihBelirsiz ? 'Belirsiz' : ortak.tarih;
  const meta = detectProcedureMeta(t.islem, tarife);
  const teslimEdildi = t.teslimAnswer === 'Teslim Edildi';
  const isDentinFlow = Boolean(meta.deliveryFollowUp) && !anamnez;
  const tarihliKayit = !anamnez && !arsiv && !tarihBelirsiz;

  const isKanalUstu = isKanalUstuDolguProcedure(t.islem);
  const kanalUstuEval = isKanalUstu
    ? evaluateKanalUstuDolgu(t.disNo, [
        ...records,
        ...oncekiler.map((o, i) => ({
          id: `taslak-${i}`,
          tarih,
          saat: ortak.saat || '',
          disNo: o.disNo,
          islem: o.islem,
          not: '',
          teslimDurumu: o.teslimAnswer,
          toplamPrim: isKanalUstuDolguProcedure(o.islem) ? 0 : islemSorulari(o, { ...ortak, records: [] }).toplamPrim,
        })),
      ])
    : null;

  // Kesilmiş diş implantlarla birlikte mi ilerliyor? Birleştirilmiş işte yanıt hazır gelir
  const birlikte =
    anamnez || arsiv || !String(hasta || '').trim() || isKayitsizDisHasta(hasta)
      ? { disler: [], varsayilan: [] }
      : birlikteAdaylari({ records, islem: t.islem, disNo: t.disNo });
  const birlikteAnahtar = birlikteAnahtari(t, ortak);

  const donemPrimsiz = !anamnez && hekimPrimsizDonemde(doctors, doktorId, tarih);
  const birimPrim = (() => {
    if (!t.islem || t.primsiz || donemPrimsiz || anamnez || !doktorId) return 0;
    if (meta.asksDelivery && !teslimEdildi) return 0;
    // Dentin provası teslim edildiyse prim otomatik eklenen teslim kaydında görünür
    if (!meta.deliveryFollowUp && isKanalUstu && (kanalUstuEval.primBlocked || kanalUstuEval.isMixedPrimEligibility)) return 0;
    return getToothBasedUnitPrim(meta.deliveryFollowUp || t.islem, t.disNo, t.adet, tarife) ?? 0;
  })();
  const adet = Math.max(1, Number(t.adet) || 1);

  return {
    meta,
    isDentinFlow,
    // Dentin provasında lab sorusu teslim sorusunun içinde (DentinDeliveryChoice) sorulur
    showLabQuestion: !anamnez && !arsiv && !isDentinFlow && hasLabAutomation(t.islem),
    // Dentin provası teslim edilmediyse siman sorusu sorulmaz (teslim kaydı eklenmez)
    showSimanQuestion:
      meta.needsSimanQuestion &&
      !(meta.deliveryFollowUp && !teslimEdildi) &&
      !(meta.isResimantasyon && t.teslimAnswer === 'Teslim Edilmedi (Beklemede)'),
    // Protez teslim edildiyse teslim formu sorulur (simantasyon tipinden bağımsız; resimantasyonda sorulmaz)
    showTeslimFormu: (meta.isDeliveryStage || Boolean(meta.deliveryFollowUp)) && !anamnez && !arsiv && teslimEdildi,
    // İmplant ve iyileşme başlığında dikiş sorulur; "Evet"te Sütür Atma kaydı işlemin arkasına eklenir
    showDikis: dikisSorulur(t.islem) && tarihliKayit,
    // İmmediat implantta çekimi yapan hekim sorulur; çekim zaten kayıtlıysa sorulmaz
    showCekim:
      cekimSorulur(t.islem) &&
      tarihliKayit &&
      (parseRecordTeeth(t.disNo).length === 0 ||
        cekimiKayitsizDisler([...records, ...oncekiler], t.disNo).length > 0),
    // İmplant satırına yalnızca yönetici yazabilir (veritabanı yetkisi). Geçmiş arşiv implantında da sorulur
    showBaslik: Boolean(ortak.isAdmin) && baslikSorulur(t.islem) && !anamnez && !tarihBelirsiz,
    showAbutment: isIlkOlcuIslem(t.islem) && parseRecordTeeth(t.disNo).length > 0,
    birlikte,
    birlikteAnahtar,
    birlikteDisler:
      t.birlikteYanit?.anahtar === birlikteAnahtar
        ? t.birlikteYanit.disler.filter((d) => birlikte.disler.includes(d))
        : birlikte.varsayilan,
    showBirlikte: birlikte.disler.length > 0,
    ceneGerekli: hareketliCeneGerekli(t.islem),
    isKanalUstu,
    kanalUstuEval,
    donemPrimsiz,
    birimPrim,
    toplamPrim: Math.round(adet * birimPrim * 100) / 100,
    toplamUcret: anamnez ? 0 : adet * Math.max(0, Number(t.birimUcret) || 0),
  };
}

/** Kaydı engelleyen eksik ('' = kaydedilebilir). liste: birlikte kaydedilecek bütün işlemler, kayıt sırasıyla. */
export function islemHatasi(liste, i, ortak) {
  const t = liste[i];
  const { anamnez, arsiv } = ortak;
  if (!t.islem) return 'Lütfen listeden bir işlem seçiniz.';
  if (liste.some((d, k) => k !== i && ayniIslem(d.islem, t.islem))) {
    return `“${t.islem}” zaten eklendi. Aynı işlemin bütün dişlerini tek işlemde seçin.`;
  }
  // İmmediat implantın çekimi "Çekimi kim yaptı?" sorusuyla eklenir; ayrıca girilirse ikinci prim olurdu
  const disler = parseRecordTeeth(t.disNo);
  if (
    isCekim(t.islem) &&
    !anamnez &&
    liste.slice(0, i).some((o) => cekimSorulur(o.islem) && parseRecordTeeth(o.disNo).some((d) => disler.includes(d)))
  ) {
    return 'Bu dişin çekimi immediat implantla birlikte kaydediliyor; çekim işlemini kaldırın.';
  }
  const s = islemSorulari(t, ortak, liste.slice(0, i));
  if (s.ceneGerekli && !ortak.kayitsiz && getSelectedToothCount(t.disNo) === 0) {
    return 'Protezin çenesini seçiniz: şemadan Üst Çene, Alt Çene, Tüm Çene ya da dişler.';
  }
  if (s.isKanalUstu && !ortak.recordsLoading) {
    const hata = getKanalUstuDolguValidationError(s.kanalUstuEval, {
      allowMixedPrim: t.primsiz || s.donemPrimsiz || anamnez,
    });
    if (hata) return hata;
  }
  if (s.isDentinFlow) {
    const hata = getDentinDeliveryError(
      { teslim: t.teslimAnswer, labAction: arsiv ? 'none' : t.labAction },
      s.meta.deliveryFollowUp
    );
    if (hata) return hata;
  } else if (s.showLabQuestion) {
    const hata = getRptStageError(t.islem, t.labAction);
    if (hata) return hata;
  }
  if (s.meta.asksDelivery && !t.teslimAnswer && !anamnez) {
    return 'Lütfen "Protez hastaya teslim edildi mi?" sorusunu yanıtlayınız.';
  }
  return (
    (s.showTeslimFormu && getTeslimFormuError(t.teslimFormu)) ||
    (s.showSimanQuestion && !t.simantasyonAnswer && !anamnez && 'Lütfen "Simante edildi mi?" sorusunu yanıtlayınız.') ||
    (s.showCekim && getCekimError(t.cekimDoktorId)) ||
    (s.showDikis && getDikisError(t.dikis)) ||
    (s.showBaslik && getBaslikError(t.baslik, t.disNo)) ||
    (s.showBirlikte && getBirlikteError(s.birlikteDisler)) ||
    ''
  );
}

/** addRecord'a gidecek kayıt */
export function islemKaydi(t, ortak, kisiBilgisi = '') {
  const { anamnez, tarihBelirsiz } = ortak;
  const s = islemSorulari(t, ortak);
  const arsiv = ortak.arsiv && !anamnez;
  const primsiz = t.primsiz || arsiv;

  let simantasyonDurumu = '';
  if (s.showSimanQuestion && t.simantasyonAnswer === 'Evet') {
    const siman = t.simMaterial === 'Diğer' ? t.customSiman.trim() || 'Diğer' : t.simMaterial || 'Belirsiz';
    simantasyonDurumu = `Simante Edildi (${t.simScope || 'Belirsiz'} - ${siman})`;
  }

  const not = buildNoteWithTags({
    not: [kisiBilgisi, t.not.trim()].filter(Boolean).join(' — '),
    isPrimsiz: primsiz,
    isAnamnez: anamnez,
    isArsiv: arsiv,
    implantBrand: s.meta.isImplantPlacement ? t.implantBrand : '',
    isTarihBelirsiz: tarihBelirsiz,
  });
  // Sonradan seçimi kaldırılan diş etikete yazılmaz
  const abutmentli = s.showAbutment ? parseRecordTeeth(t.disNo).filter((d) => t.abutmentDisler.includes(d)) : [];

  let labAction = '';
  if (!arsiv && s.isDentinFlow) labAction = resolveDentinLabAction({ teslim: t.teslimAnswer, labAction: t.labAction });
  else if (!arsiv && s.showLabQuestion) labAction = t.labAction;

  return {
    tarih: tarihBelirsiz ? 'Belirsiz' : ortak.tarih,
    saat: tarihBelirsiz || arsiv ? '' : ortak.saat || '',
    hasta: ortak.hasta,
    doktorId: ortak.doktorId,
    disNo: t.disNo.trim(),
    islem: t.islem,
    adet: Number(t.adet) || 1,
    birimUcret: anamnez ? 0 : Math.max(0, Number(t.birimUcret) || 0),
    not: abutmentli.length ? setAbutmentTag(not, abutmentli) : s.showBirlikte ? setBirlikteTag(not, s.birlikteDisler) : not,
    primsiz,
    anamnez,
    arsiv,
    teslimDurumu: s.meta.asksDelivery ? t.teslimAnswer : '',
    teslimFormu: s.showTeslimFormu ? t.teslimFormu : '',
    simantasyonDurumu,
    dikis: s.showDikis ? t.dikis : null,
    cekimDoktorId: s.showCekim ? t.cekimDoktorId : '',
    baslik: s.showBaslik ? t.baslik : null,
    labAction,
    planItemId: t.planItemId ?? undefined,
  };
}

/** Birlikte kaydedilen işlemlerin sonucu tek mesajda; tek işlemde addRecord'ın mesajı olduğu gibi kalır. */
export function kayitMesaji(sonuclar) {
  if (sonuclar.length === 1) return sonuclar[0].res.message || 'İşlem kaydedildi.';
  const ekler = sonuclar
    .map(({ islem, res }) => ({ islem, ek: String(res.message || '').replace('İşlem başarıyla kaydedildi.', '').trim() }))
    .filter((x) => x.ek)
    .map((x) => `${x.islem}: ${x.ek}`);
  return [`${sonuclar.length} işlem kaydedildi.`, ...ekler].join(' ');
}
