// Ortodonti tedavi dönemleri: hangi çenede hangi tedavi, ne zaman başladı, ne kadar sürdü.
// Temel ayrım: aktif tedavi (tel / plak / aparey) ve pekiştirme (retainer).
// Dönemler işlem kayıtlarından ve orto kartından türetilir; elle girilen dönem (orto_donemler) önceliklidir.
// Her çene ayrı izlenir: bir çenede tel, diğerinde plak olabilir (tedavide de pekiştirmede de).
// Saf modüldür (veritabanı / React bağımlılığı yoktur).
import {
  gunFarki,
  ortoAsama,
  ORTO_ISLEM,
  ORTO_PEKISTIRME_ISLEMDEN,
  ORTO_TURLER,
  ortoKayitCeneleri,
  ortoTedaviCeneleri,
} from './orto.js';

export const ORTO_DONEM_TURLERI = [
  ...ORTO_TURLER.map((t) => ({ ...t, grup: 'aktif' })),
  { id: 'aparey', label: 'Aparey', grup: 'aktif' },
  { id: 'sabit_tel', label: 'Lingual Retainer', grup: 'pekistirme' },
  { id: 'essix', label: 'Essix Plak', grup: 'pekistirme' },
];
export const CENELER = [
  { id: 'ust', label: 'Üst' },
  { id: 'alt', label: 'Alt' },
];

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const iso = (v) => (ISO.test(v || '') ? v : '');
const trLower = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
const turOf = (id) => ORTO_DONEM_TURLERI.find((t) => t.id === id);

export const donemTurLabel = (id) => turOf(id)?.label || id;
export const pekistirmeDonemi = (tur) => turOf(tur)?.grup === 'pekistirme';
export const telDonemi = (tur) => tur === 'metal' || tur === 'estetik';

const BASLANGIC_TURU = { [ORTO_ISLEM.metal]: 'metal', [ORTO_ISLEM.estetik]: 'estetik', [ORTO_ISLEM.plak]: 'plak' };
const PEKISTIRME_TURU = { tel: 'sabit_tel', essix: 'essix' };

/** İki tarih arası: "1 yıl 6 ay", "5 ay", "12 gün"; tarih eksikse "" */
export function sureMetni(baslangic, bitis) {
  const gun = gunFarki(baslangic, bitis);
  if (gun === null || gun < 0) return '';
  const [y1, m1, d1] = baslangic.split('-').map(Number);
  const [y2, m2, d2] = bitis.split('-').map(Number);
  const ay = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
  if (ay < 1) return `${gun} gün`;
  return [Math.floor(ay / 12) && `${Math.floor(ay / 12)} yıl`, ay % 12 && `${ay % 12} ay`].filter(Boolean).join(' ');
}

const yeniDonem = (x) => ({
  id: '', bitis: '', tahminiBitis: '', plakNo: null, plakToplam: null, not: '', bitisElle: '', erkenNeden: '', donusNeden: '', kapali: false, ...x,
});

function ceneDonemleri(cene, { item, manuel, records, ilkBaslangicKaydi }) {
  const olaylar = [];
  const olay = (tarih, sira, tip, veri) => olaylar.push({ tarih, sira, tip, ...veri });

  manuel
    .filter((d) => d.cene === cene && !d.planli)
    .forEach((d) => olay(iso(d.baslangic), 1, 'basla', { donem: yeniDonem({ ...d, bitisElle: d.bitis, kaynak: 'elle' }) }));

  // Karttaki tedavi: hiç başlangıç kaydı yoksa ya da kart kayıtlardan önce başladığını söylüyorsa geçerlidir.
  const kartBas = iso(item.baslangicTarihi);
  const basladi =
    ['aktif', 'pekistirme', 'bitti'].includes(item.asama) || (item.asama === 'birakti' && Boolean(kartBas));
  const kartGecerli = !ilkBaslangicKaydi || (kartBas && kartBas < ilkBaslangicKaydi);
  if (basladi && item.tedaviTuru && kartGecerli && ortoTedaviCeneleri(item.cene).includes(cene)) {
    olay(kartBas, 2, 'basla', { donem: yeniDonem({ cene, tur: item.tedaviTuru, baslangic: kartBas, kaynak: 'kart' }) });
  }

  records.forEach((r) => {
    const yazili = ortoKayitCeneleri(r.disNo, item.cene);
    const tur = BASLANGIC_TURU[r.islem];
    if (tur && (yazili.length ? yazili : ortoTedaviCeneleri(item.cene)).includes(cene)) {
      olay(r.tarih, 3, 'basla', { donem: yeniDonem({ cene, tur, baslangic: r.tarih, kaynak: 'kayit' }) });
    }
    if (r.islem === ORTO_ISLEM.sokum && (!yazili.length || yazili.includes(cene))) olay(r.tarih, 0, 'sokum');
    const pek = PEKISTIRME_TURU[ORTO_PEKISTIRME_ISLEMDEN[r.islem]];
    if (pek && yazili.includes(cene)) {
      olay(r.tarih, 3, 'basla', { donem: yeniDonem({ cene, tur: pek, baslangic: r.tarih, kaynak: 'kayit' }) });
    }
  });
  if (item.asama === 'pekistirme' && iso(item.pekistirmeBaslangic)) olay(item.pekistirmeBaslangic, 4, 'pekistirme');
  olaylar.sort((a, b) => a.tarih.localeCompare(b.tarih) || a.sira - b.sira);

  const donemler = [];
  let aktif = null; // çenede aynı anda tek aktif tedavi olur
  const pekistirme = {}; // sabit tel ile Essix aynı çenede birlikte kullanılabilir
  const surer = (d, tarih) => Boolean(d) && (d.bitis ? d.bitis > tarih : !d.kapali);
  const kapat = (d, tarih) => {
    if (!d || d.kapali || d.bitis) return;
    d.bitis = tarih;
    d.kapali = true;
  };
  olaylar.forEach((o) => {
    if (o.tip === 'sokum') {
      if (aktif && telDonemi(aktif.tur)) kapat(aktif, o.tarih);
      return;
    }
    if (o.tip === 'pekistirme') {
      // Aynı gün ya da sonra başlayan yeni tedavi (ör. nüks) kapanmaz
      if (surer(aktif, o.tarih) && aktif.baslangic < o.tarih) {
        kapat(aktif, o.tarih);
        aktif.kartKapatti = true; // hasta aktif tedaviye dönerse bu bitiş ayrıca yazılmalıdır
      }
      return;
    }
    const d = o.donem;
    const pek = pekistirmeDonemi(d.tur);
    const mevcut = pek ? pekistirme[d.tur] : aktif;
    if (surer(mevcut, o.tarih)) {
      if (mevcut.tur === d.tur) {
        if (d.kaynak !== 'elle') return; // "Plak Verildi" gibi tekrar işlenen kayıt yeni dönem açmaz
        if (mevcut.kaynak !== 'elle') donemler.splice(donemler.indexOf(mevcut), 1);
      } else if (d.kaynak === 'kart') return;
      else kapat(mevcut, o.tarih);
    }
    if (pek) {
      pekistirme[d.tur] = d;
      // Essix telle birlikte takılamaz; plak tedavisi iki pekiştirmeyle de biter
      if (aktif && (d.tur === 'essix' || aktif.tur === 'plak')) kapat(aktif, o.tarih);
    } else {
      aktif = d;
      Object.values(pekistirme).forEach((p) => kapat(p, o.tarih));
    }
    if (d.bitis) d.kapali = true;
    donemler.push(d);
  });

  // Kartta elle yazılmış pekiştirme (işlem kaydı yok)
  const kartPek = PEKISTIRME_TURU[cene === 'ust' ? item.pekistirmeUst : item.pekistirmeAlt];
  if (kartPek && !pekistirme[kartPek]) {
    donemler.push(yeniDonem({ cene, tur: kartPek, baslangic: iso(item.pekistirmeBaslangic), kaynak: 'kart' }));
  }
  // Pekiştirmeye geçiş günü bilinmiyorsa ya da tedavi bitti / bırakıldıysa açık dönem kalmaz
  donemler.forEach((d) => {
    const pek = pekistirmeDonemi(d.tur);
    if (d.kapali) return;
    if (item.asama === 'birakti' || (item.asama === 'bitti' && !pek)) d.kapali = true;
    else if (item.asama === 'pekistirme' && !pek && !iso(item.pekistirmeBaslangic)) d.kapali = true;
    if (d.kapali) d.kartKapatti = true;
  });
  return donemler;
}

/** "Üst + Alt: Metal Tel" / "Üst: Metal Tel · Alt: Şeffaf Plak" */
export function donemOzeti(donemler) {
  const metin = (c) => [...new Set(donemler.filter((d) => d.cene === c).map((d) => donemTurLabel(d.tur)))].join(' + ');
  const ust = metin('ust');
  const alt = metin('alt');
  if (ust && ust === alt) return `Üst + Alt: ${ust}`;
  return [ust && `Üst: ${ust}`, alt && `Alt: ${alt}`].filter(Boolean).join(' · ');
}

/** Verilen günde süren dönemler; aynı çenede aktif tedavi varsa pekiştirme yerine o gösterilir. */
function gundekiDonemler(donemler, tarih, ceneler, pekistirmeIslemi) {
  const suren = donemler.filter(
    (d) =>
      ceneler.includes(d.cene) &&
      (d.baslangic || '') <= tarih &&
      (d.bitis ? tarih <= d.bitis : !d.kapali || Boolean(d.baslangic))
  );
  return ceneler.flatMap((c) => {
    const cenede = suren.filter((d) => d.cene === c);
    const oncelikli = cenede.filter((d) => pekistirmeDonemi(d.tur) === pekistirmeIslemi);
    const secilen = oncelikli.length ? oncelikli : cenede;
    // Tedavi o gün değiştiyse yeni başlayan gösterilir
    const suregelen = secilen.filter((d) => d.bitis !== tarih);
    return suregelen.length ? suregelen : secilen;
  });
}

const SONRAKI_ETIKETI = 'Sonraki seans:';
/** Seans notuna "sonraki seansta yapılacak" satırını ekler / notu geri ayırır. */
export const seansNotuBirlestir = (not, sonraki) =>
  [not.trim(), sonraki.trim() && `${SONRAKI_ETIKETI} ${sonraki.trim()}`].filter(Boolean).join(' | ');
export function seansNotuAyir(metin) {
  const s = String(metin || '');
  const i = trLower(s).lastIndexOf(trLower(SONRAKI_ETIKETI));
  if (i < 0) return { not: s.trim(), sonraki: '' };
  return { not: s.slice(0, i).replace(/[\s|]+$/, '').trim(), sonraki: s.slice(i + SONRAKI_ETIKETI.length).trim() };
}

/** Başlangıçtan bugüne kaçıncı ay (ilk ay 1) */
export function kacinciAy(baslangic, bugun) {
  const gun = gunFarki(baslangic, bugun);
  if (gun === null || gun < 0) return null;
  const [y1, m1, d1] = baslangic.split('-').map(Number);
  const [y2, m2, d2] = bugun.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0) + 1;
}

/** Aralıksız süren aynı grup dönemlerin ilk günü: tel → plak geçişinde aktif tedavi telle başlamıştır. */
function evreBaslangici(donem, donemler) {
  let ilk = donem;
  for (;;) {
    const onceki = donemler.find(
      (d) =>
        d !== ilk &&
        d.cene === ilk.cene &&
        pekistirmeDonemi(d.tur) === pekistirmeDonemi(ilk.tur) &&
        d.bitis &&
        d.bitis === ilk.baslangic &&
        d.baslangic < ilk.baslangic
    );
    if (!onceki) return ilk.baslangic;
    ilk = onceki;
  }
}

/** Hocanın kendi labında yaptırdığı plaklar ölçüden sonraki hafta teslim edilir */
export const PLAK_TESLIM_GUN = 7;

/** Ölçüsü alınmış, teslim edilmemiş plaklar (şeffaf plak ve Essix), çene çene */
function plakBekleyenler({ item, donemler, records, todayIso }) {
  const sonuc = [];
  CENELER.forEach(({ id }) => {
    const son = (islem) =>
      records
        .filter((r) => {
          if (r.islem !== islem) return false;
          const c = ortoKayitCeneleri(r.disNo, item.cene);
          return (c.length ? c : ortoTedaviCeneleri(item.cene)).includes(id);
        })
        .pop()?.tarih || '';
    const olcu = son(ORTO_ISLEM.plakOlcu);
    const teslim = [
      son(ORTO_ISLEM.plak),
      ...donemler.filter((d) => d.cene === id && d.tur === 'plak' && d.kaynak === 'elle' && !d.donusNeden).map((d) => d.baslangic),
    ].sort().pop();
    // Ölçüden sonra tedavi erken bitirildiyse o plak artık beklenmez
    const vazgecildi = donemler.some((d) => d.cene === id && d.erkenNeden && d.bitis >= olcu);
    if (olcu && olcu > (teslim || '') && !vazgecildi && !['bitti', 'birakti'].includes(item.asama)) {
      sonuc.push({ cene: id, tur: 'plak', tarih: olcu });
    }
    if (item.asama !== 'birakti' && (id === 'ust' ? item.pekistirmeUst : item.pekistirmeAlt) === 'essix_olcu') {
      const tarih = son(ORTO_ISLEM.essixOlcu) || iso(id === 'ust' ? item.pekistirmeUstTarih : item.pekistirmeAltTarih);
      if (!donemler.some((d) => d.acik && d.cene === id && d.tur === 'essix' && (d.baslangic || '') >= tarih)) {
        sonuc.push({ cene: id, tur: 'essix', tarih });
      }
    }
  });
  return sonuc.map((b) => ({ ...b, gun: gunFarki(b.tarih, todayIso) }));
}

/** Hastanın içinde bulunduğu evre(ler): aktif tedavi, plak teslimi, pekiştirme; kaçıncı ay / gün */
function evreleriBul({ item, donemler, bekleyen, todayIso }) {
  const evreler = [];
  const acik = donemler.filter((d) => d.acik);
  const aktif = acik.filter((d) => !pekistirmeDonemi(d.tur));
  const pek = acik.filter((d) => pekistirmeDonemi(d.tur));
  const enEski = (liste) => liste.map((d) => evreBaslangici(d, donemler)).filter(Boolean).sort()[0] || '';
  const ekle = (id, baslangic, ozet) => evreler.push({ id, baslangic, ay: kacinciAy(baslangic, todayIso), ozet });
  if (aktif.length || (item.asama === 'aktif' && !pek.length)) {
    ekle('aktif', aktif.length ? enEski(aktif) : iso(item.baslangic), donemOzeti(aktif));
  }
  if (bekleyen.length) {
    const tarih = bekleyen.map((b) => b.tarih).filter(Boolean).sort()[0] || '';
    evreler.push({ id: 'plak', baslangic: tarih, ay: null, gun: gunFarki(tarih, todayIso), ozet: donemOzeti(bekleyen) });
  }
  if (item.asama !== 'bitti' && (pek.length || (item.asama === 'pekistirme' && !aktif.length))) {
    ekle('pekistirme', (pek.length ? enEski(pek) : '') || iso(item.pekistirmeBaslangic), donemOzeti(pek));
  }
  return evreler;
}

export const EVRE_KISA = { aktif: 'Aktif Tedavi', plak: 'Plak Teslimi Bekliyor', pekistirme: 'Pekiştirme' };
export const evreSuresi = (e) => (e.id === 'plak' ? (e.gun === null ? '' : e.gun === 0 ? 'bugün' : `${e.gun} gün`) : e.ay ? `${e.ay}. ay` : '');
/** "Aktif Tedavi 15. ay + Pekiştirme 2. ay" ya da kart aşaması (İlk Muayene, Bitti ...) */
export const evreMetni = (item) =>
  item.evreler?.length
    ? item.evreler.map((e) => [EVRE_KISA[e.id], evreSuresi(e)].filter(Boolean).join(' ')).join(' + ')
    : item.asamaBelirsiz
    ? 'Aşama Belirsiz'
    : ortoAsama(item.asama).label;

/** Plak tedavisinde kaçıncı plakta: "8/24. plak" / "" */
export const plakMetni = (d) =>
  d.tur === 'plak' && d.plakNo ? `${d.plakNo}${d.plakToplam ? `/${d.plakToplam}` : ''}. plak` : '';

export const ORTO_EKSIK_LABEL = { asama: 'aşama', tedavi: 'takılı tedavi', cene: 'çene', baslangic: 'başlangıç' };

/**
 * Tedavisi süren hastada bilinmeyen kart bilgileri; seans penceresi yalnızca bunları sorar.
 * Anlaşılan ücret sayılmaz: kontrol başına ödeyen hasta olabilir.
 */
function ortoEksikleri({ item, donemler, manuel, records }) {
  if (item.asamaBelirsiz) return ['asama', 'tedavi', 'baslangic'];
  if (item.asama === 'pekistirme') {
    const biliniyor =
      donemler.some((d) => d.acik) ||
      item.pekistirmeUst ||
      item.pekistirmeAlt ||
      records.some((r) => r.islem === ORTO_ISLEM.pekistirme);
    return biliniyor ? [] : ['tedavi'];
  }
  if (item.asama !== 'aktif') return [];
  const eksik = [];
  // Braket kaydında çene yazmıyorsa dönem iki çeneye birden yazılır; doğrusu sorulur
  const cenesiz =
    !item.cene &&
    !manuel.some((d) => !d.planli) &&
    records.some((r) => BASLANGIC_TURU[r.islem] && ortoKayitCeneleri(r.disNo).length === 0);
  if (donemler.length === 0) eksik.push('tedavi');
  else if (cenesiz) eksik.push('cene');
  if (!item.baslangic) eksik.push('baslangic');
  return eksik;
}

/**
 * Orto kartının hesaplanmış durumuna (hesaplaOrtoDurum) tedavi dönemlerini, kontrol geçmişini ve
 * ödeme dökümünü ekler.
 */
export function ortoGecmisiEkle({ item, manuel = [], records = [], gelinmeyen = [], payments = [], todayIso }) {
  const gecerli = records
    .filter((r) => iso(r.tarih) && r.tarih <= todayIso && !String(r.not || '').includes('[Anamnez]'))
    .sort((a, b) => a.tarih.localeCompare(b.tarih));
  const ilkBaslangicKaydi = gecerli.find((r) => BASLANGIC_TURU[r.islem])?.tarih || '';
  const donemler = CENELER.flatMap(({ id }) =>
    ceneDonemleri(id, { item, manuel, records: gecerli, ilkBaslangicKaydi })
  ).map((d) => ({
    ...d,
    key: d.id || `${d.cene}:${d.tur}:${d.baslangic}:${d.kaynak}`,
    // Bitişi yazılı olsa da ileri tarihliyse dönem sürüyordur
    acik: d.bitis ? d.bitis > todayIso : !d.kapali,
    sure: d.bitis || !d.kapali ? sureMetni(d.baslangic, d.bitis && d.bitis < todayIso ? d.bitis : todayIso) : '',
  }));
  const acik = donemler.filter((d) => d.acik);
  const acikAktif = acik.filter((d) => !pekistirmeDonemi(d.tur));
  const planli = manuel.filter((d) => d.planli);
  const planliGoster = donemler.length === 0 ? planli : [];

  const bekleyen = plakBekleyenler({ item, donemler, records: gecerli, todayIso });
  const eksikler = ortoEksikleri({ item, donemler, manuel, records: gecerli });
  // Çenesi bilinmeyen tedavi "Üst + Alt" diye gösterilmez, yalnızca türü yazılır
  const aktifMetin = (liste) =>
    eksikler.includes('cene') ? [...new Set(liste.map((d) => donemTurLabel(d.tur)))].join(' + ') : donemOzeti(liste);
  const evreler = evreleriBul({ item, donemler, bekleyen, todayIso }).map((e) =>
    e.id === 'aktif' ? { ...e, ozet: aktifMetin(acikAktif) } : e
  );

  const tedavi = (tarih, disNo, islem) => {
    const c = ortoKayitCeneleri(disNo);
    const pek = Boolean(ORTO_PEKISTIRME_ISLEMDEN[islem]) || islem === ORTO_ISLEM.pekistirme;
    const suren = gundekiDonemler(donemler, tarih, c.length ? c : ['ust', 'alt'], pek);
    return {
      tedavi: donemOzeti(suren),
      // Bir çene pekiştirmede, diğeri aktifse kontrol iki gruba da girer
      gruplar: pek ? ['pekistirme'] : [...new Set(suren.map((d) => turOf(d.tur).grup))].sort(),
    };
  };
  const satir = (durum, x) => ({
    durum,
    tarih: x.tarih,
    saat: x.baslangicSaati || '',
    islem: x.islem || '',
    ...seansNotuAyir(x.not),
    ...tedavi(x.tarih, x.disNo, x.islem),
  });
  const kontroller = [
    ...gecerli.map((r) => satir('geldi', r)),
    ...gelinmeyen.filter((a) => iso(a.tarih) && a.tarih <= todayIso).map((a) => satir('gelmedi', a)),
  ];
  const dosyadaki = iso(item.kartSonKontrol);
  if (dosyadaki && dosyadaki <= todayIso && !gecerli.some((r) => r.tarih === dosyadaki)) {
    kontroller.push(satir('geldi', { tarih: dosyadaki, islem: 'Dosyadan aktarılan son kontrol' }));
  }
  kontroller.sort((a, b) => b.tarih.localeCompare(a.tarih));

  const ortoOdemeler = payments.filter((p) => p.ortoTur);
  const odemeler = ortoOdemeler
    .filter((p) => (Number(p.tutar) || 0) > 0)
    .map((p) => ({
      id: p.id,
      tarih: p.tarih,
      tutar: p.tutar,
      yontem: p.odemeYontemi || '',
      aciklama: p.aciklama || '',
      devir: p.ortoTur === 'orto_devir',
    }))
    .sort((a, b) => b.tarih.localeCompare(a.tarih));
  const seansGunleri = new Set(gecerli.filter((r) => r.islem !== ORTO_ISLEM.muayene).map((r) => r.tarih));
  const odemesizKontrol =
    item.kalan > 0 ? [...seansGunleri].filter((t) => t > (odemeler[0]?.tarih || '')).length : 0;

  const tahminiBitis = acikAktif.map((d) => iso(d.tahminiBitis)).sort().pop() || '';
  const kalanAy = tahminiBitis > todayIso ? Math.max(1, Math.round(gunFarki(todayIso, tahminiBitis) / 30.4375)) : 0;
  const aktifDonemler = donemler.filter((d) => !pekistirmeDonemi(d.tur));
  return {
    ...item,
    donemler,
    planliDonemler: planliGoster,
    aktifOzet: aktifMetin(acikAktif),
    pekistirmeOzet: donemOzeti(acik.filter((d) => pekistirmeDonemi(d.tur))),
    acikOzet: donemOzeti(acik),
    acikGruplar: [...new Set(acik.map((d) => turOf(d.tur).grup))].sort(),
    tedaviOzet: (acikAktif.length ? aktifMetin(acikAktif) : donemOzeti(acik)) || donemOzeti(planliGoster),
    evreler,
    eksikler,
    plakBekleyenler: bekleyen,
    plakBekliyor: bekleyen.length > 0,
    // Bütün çenelerin aktif tedavisi bitti ama hasta hâlâ Aktif aşamada
    sokumVar: item.asama === 'aktif' && aktifDonemler.length > 0 ? acikAktif.length === 0 : item.sokumVar,
    kontroller,
    gelmediSayisi: kontroller.filter((k) => k.durum === 'gelmedi').length,
    odemeler,
    odemesizKontrol,
    tahminiBitis,
    bitisGecikti: Boolean(tahminiBitis) && tahminiBitis < todayIso,
    // Tahmini bitişe kadar borcun kapanması için aylık ortalama
    aylikGereken: kalanAy && item.kalan > 0 ? Math.ceil(item.kalan / kalanAy) : 0,
  };
}

/** Listedeki bütün hastalara geçmişi ekler (hasta eşleşmesi buildOrtoListe gibi ada göre). */
export function ortoListeyeGecmisEkle(liste, { donemler = [], records = [], gelinmeyen = [], payments = [], todayIso }) {
  const grupla = (rows, anahtar) => {
    const m = new Map();
    rows.forEach((r) => {
      const k = anahtar(r);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    });
    return m;
  };
  const ad = (r) => trLower(r.hasta);
  const don = grupla(donemler, (d) => d.hastaId);
  const rec = grupla(records, ad);
  const gel = grupla(gelinmeyen, ad);
  const pay = grupla(payments, ad);
  const yeni = new Map(
    liste.items.map((item) => [
      item.id,
      ortoGecmisiEkle({
        item,
        manuel: don.get(item.hastaId) || [],
        records: rec.get(ad(item)) || [],
        gelinmeyen: gel.get(ad(item)) || [],
        payments: pay.get(ad(item)) || [],
        todayIso,
      }),
    ])
  );
  const degistir = (i) => yeni.get(i.id) || i;
  return { ...liste, items: liste.items.map(degistir), randevuluHastalar: liste.randevuluHastalar.map(degistir) };
}

/** Süren dönemlerin çenesi: 'ust' | 'alt' | 'cift' | '' */
export function acikCene(item, test = () => true) {
  const c = new Set((item?.donemler || []).filter((d) => d.acik && test(d)).map((d) => d.cene));
  if (c.size === 2) return 'cift';
  return [...c][0] || '';
}
