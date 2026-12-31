// Protez takibi: hangi hastanın protezi hangi aşamada, kime randevu verilecek.
// Saf modüldür (veritabanı / React bağımlılığı yoktur).
// Kurallar: docs/superpowers/specs/2026-12-26-protez-sekmesi-design.md
//
// Kart açılmaz; liste hastanın protez vakalarından (kayıt + lab hareketi) ve cerrahiden geçen işlerden
// (başlığı takılmış, ölçüsü alınmamış dişler) her seferinde hesaplanır.
import { ILK_OLCU_ISLEM, takibiBirakan } from './cerrahi';
import { macrodentalIslemOner } from './macrodentalIslem';
import { gunEkle, gunFarki, randevuSirala } from './orto';
import { IMPLANT_RESIMANTASYON_ISLEM, SABIT_PROTEZ_RESIMANTASYON_ISLEM } from './procedureCatalog';
import { asamaAnahtari, buildProtezVakalari, classifyProtezIslem, VAKA_AILE_LABEL, vakaSiradakiAsama } from './protezVakalari';
import { isImplantPlacementProcedure, isKayitsizDisHasta, parseRecordTeeth } from './utils';

export const HAREKETSIZ_GUN = 60;
export const TESLIM_GUN = 30;
/** İyileşme başlığı takıldıktan sonra 1. ölçü için beklenen gün */
export const BASLIK_SURESI_GUN = 10;

export const PROTEZ_LISTELERI = [
  { id: 'verilecek', label: 'Randevu Verilecek', test: (i) => i.randevuVerilecek },
  { id: 'olcu', label: 'Ölçü Bekleyen', test: (i) => i.olcuBekliyor },
  { id: 'gidecek', label: 'Laba Gidecek', test: (i) => i.durum === 'gidecek' },
  { id: 'labda', label: 'Labda', test: (i) => i.durum === 'labda' },
  { id: 'randevulu', label: 'Randevulu', test: (i) => Boolean(i.randevu) },
  { id: 'teslim', label: 'Teslim Edilen', test: (i) => i.durum === 'teslim' },
  { id: 'tumu', label: 'Tümü', test: () => true },
];
export const PROTEZ_AILELERI = [
  { id: 'tumu', label: 'Hepsi' },
  { id: 'implant', label: VAKA_AILE_LABEL.implant },
  { id: 'sabit', label: 'Diş Destekli' },
  { id: 'hareketli', label: VAKA_AILE_LABEL.hareketli },
];

const trLower = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
/** Dişi yazılmamış kayıt her dişle eşleşir */
const kesisir = (a, b) => !a.length || !b.length || a.some((d) => b.includes(d));
const labHareketi = (e) => ['lab-gitti', 'lab-gidecek', 'lab-geldi', 'lab-bekleniyor'].includes(e.tur);

/**
 * Randevunun protezle ilgisi. MacroDental'dan gelen serbest metin ("metal prova") işlem adına çevrilir.
 *   protez: { aile } · diger: başka bir işlem olduğu belli · belirsiz: ne yapılacağı anlaşılmıyor
 */
export function randevuTuru(randevu, records = []) {
  let cls = classifyProtezIslem(randevu.islem);
  if (!cls) {
    const oneri = macrodentalIslemOner(randevu.islem, { records, tarih: randevu.tarih });
    if (!oneri.islem) return { tur: 'belirsiz' };
    cls = classifyProtezIslem(oneri.islem);
  }
  return cls && cls.kind !== 'cerrahi' ? { tur: 'protez', aile: cls.aile } : { tur: 'diger' };
}

/**
 * İmplantlı hastanın serbest yazılmış randevusu ("ilk ölçü") ölçü / başlık anlamına geliyorsa anlamı `takip` alanına
 * eklenir; randevunun kendi adı değişmez. records: hastanın kayıtları.
 */
export function takipRandevusu(a, records) {
  if (takibiBirakan(a) || !records.some((r) => isImplantPlacementProcedure(r.islem))) return a;
  const oneri = macrodentalIslemOner(a.islem, { records, tarih: a.tarih });
  // Numarasız "ölçü" ya da "teslim" başka protezin olabilir: geciken kontrolü gizlemesin
  if (oneri.tahmin) return a;
  const takip = { islem: oneri.islem, disNo: a.disNo || (oneri.disler || []).join(', ') };
  return takibiBirakan(takip) ? { ...a, takip } : a;
}

/** Teslim edilmiş vaka: protez sonradan çıktıysa ya da işi labdaysa yeniden açıktır. */
function teslimSonrasi(v) {
  const simantasyonlar = v.sonrasi.filter((e) => trLower(e.islem).includes('simantasyonu'));
  return {
    cikti: trLower(simantasyonlar.at(-1)?.islem).includes('desimantasyon'),
    labda: v.sonrasi.some((e) => e.tur === 'lab-bekleniyor' || e.tur === 'lab-gidecek'),
  };
}

function vakaIsi(v, todayIso) {
  if (v.sokuldu) return null;
  let { islem: siradakiIslem, asama: siradaki } = vakaSiradakiAsama(v);
  let olaylar = v.events;
  let teslim = false;
  let cikti = false;
  if (v.teslim) {
    const s = teslimSonrasi(v);
    cikti = s.cikti;
    teslim = !cikti && !s.labda;
    if (teslim) {
      // Yalnız abutmentı ayrılıp geri takılan protez klinikte teslim edilmiş iş değildir
      if (v.onarim) return null;
      const gun = gunFarki(v.teslimTarihi, todayIso);
      if (gun === null || gun > TESLIM_GUN) return null;
      siradaki = '';
      siradakiIslem = '';
    } else {
      olaylar = [...v.events, ...v.sonrasi];
      siradaki = cikti ? 'Protez yeniden takılacak' : 'Labdan dönünce teslim';
      siradakiIslem = !cikti ? '' : v.aile === 'implant' ? IMPLANT_RESIMANTASYON_ISLEM : SABIT_PROTEZ_RESIMANTASYON_ISLEM;
    }
  } else {
    // Yalnız cerrahisi / başlığı olan implant henüz protez aşamasında değildir (cerrahi takibi karar verir)
    const protezAdimi = v.events.some(
      (e) => !e.anamnez && ((e.tur === 'klinik' && asamaAnahtari(e.islem) !== 'iyilesme') || labHareketi(e))
    );
    if (!protezAdimi) return null;
    cikti = v.onarim;
    // Teslim adımı girilmiş ama "teslim edilmedi" denmiş vakada sıradaki iş yine teslimdir
    if (!siradaki && v.stageKeys.includes('teslim')) siradaki = 'Teslim';
  }

  const bekleyenler = olaylar.filter((e) => e.tur === 'lab-bekleniyor');
  const gidecekler = olaylar.filter((e) => e.tur === 'lab-gidecek');
  const labKaydi = bekleyenler[0] || gidecekler[0] || null;
  const verilis = labKaydi && olaylar.find((e) => e.labId && e.labId === labKaydi.kaynakId)?.tarih;
  const yapilan = olaylar.filter((e) => !e.anamnez && e.tur !== 'planli' && !e.eksikLab && e.tarih && e.tarih <= todayIso);
  const son = yapilan.reduce((a, e) => (!a || e.tarih >= a.tarih ? e : a), null);
  const sonKlinik = [...olaylar].reverse().find((e) => e.recordId && e.tur !== 'cerrahi' && !e.anamnez);
  const olcusuz = !v.stageKeys.some((k) => k.startsWith('olcu'));
  return {
    id: v.id,
    aile: v.aile,
    aileler: v.aileler,
    malzeme: [v.material || `${v.aileLabel} Protez`, v.birlikteMalzeme].filter(Boolean).join(' + '),
    disler: v.teeth,
    birlikteDisler: v.birlikteDisler,
    bolge: v.bolge,
    kalanDisler: !v.teslim && v.deliveredTeeth.length > 0 ? v.kalanTeeth : [],
    durum: teslim ? 'teslim' : bekleyenler.length ? 'labda' : gidecekler.length ? 'gidecek' : 'klinik',
    lab: labKaydi && {
      isAdi: labKaydi.isAdi,
      lab: labKaydi.lab || '',
      gun: bekleyenler.length ? gunFarki(verilis || '', todayIso) : null,
    },
    son: teslim
      ? { label: 'Teslim edildi', tarih: v.teslimTarihi }
      : son
      ? { label: son.label, tarih: son.tarih }
      : { label: sonKlinik?.label || '', tarih: '' },
    siradaki,
    siradakiIslem,
    doktorId: sonKlinik?.doktorId || '',
    olcuBekliyor: !v.teslim && !v.onarim && olcusuz && !bekleyenler.length && !gidecekler.length,
    cikti,
  };
}

/** Cerrahiden geçen iş: başlığı takılmış ama ölçüsü alınmamış dişler */
function cerrahidenGelen(p, vakalar, todayIso) {
  const vaka = vakalar.find((v) => !v.teslim && v.aile === 'implant' && v.material && kesisir(v.teeth, p.dis));
  const sonraki = vaka ? vakaSiradakiAsama(vaka) : null;
  const olcu = sonraki?.key === 'olcu1' ? sonraki : { asama: 'Ölçü Postu ile Ölçü (1. Ölçü)', islem: ILK_OLCU_ISLEM };
  // Protezi çıkıp yeniden açılan başlıkta ve tarihi belirsiz başlıkta bekleme yoktur
  const bitis = p.tur === 'baslik' && !p.yeniden ? gunEkle(p.tarih, BASLIK_SURESI_GUN) : '';
  return {
    id: `${p.tur}:${p.dis.join('-')}:${p.tarih}`,
    aile: 'implant',
    aileler: ['implant'],
    malzeme: vaka?.material || 'İmplant Üstü Protez',
    disler: p.dis,
    birlikteDisler: [],
    bolge: '',
    kalanDisler: [],
    durum: 'klinik',
    lab: null,
    son: { label: p.tur === 'baslik' ? 'İyileşme başlığı takıldı' : 'İyileşme süresi doldu', tarih: p.tarih },
    siradaki: p.yeniden ? 'Protez yeniden takılacak' : olcu.asama,
    siradakiIslem: p.yeniden ? IMPLANT_RESIMANTASYON_ISLEM : olcu.islem,
    doktorId: '',
    olcuBekliyor: !p.yeniden,
    cikti: Boolean(p.yeniden),
    baslikBitis: bitis > todayIso ? bitis : '',
  };
}

/** Bir hastanın protez işleri (devam eden + son teslim edilen) */
export function hastaProtezIsleri({ records = [], labItems = [], appointments = [], cerrahiIsleri = [], todayIso }) {
  const { vakalar } = buildProtezVakalari({ records, labItems, appointments, today: todayIso });
  const isler = vakalar.map((v) => vakaIsi(v, todayIso)).filter(Boolean);
  cerrahiIsleri.forEach((p) => {
    const acikIsVar = isler.some((i) => i.aile === 'implant' && i.durum !== 'teslim' && kesisir(i.disler, p.dis));
    if (!acikIsVar) isler.push(cerrahidenGelen(p, vakalar, todayIso));
  });
  if (isler.length === 0) return [];

  const planli = appointments
    .filter((a) => a.durum === 'Planlandı' && a.tarih >= todayIso)
    .sort(randevuSirala)
    .map((a) => ({ ...a, ...randevuTuru(a, records), disler: parseRecordTeeth(a.disNo) }));
  return isler.map((i) => {
    if (i.durum === 'teslim') return { ...i, randevu: null, digerRandevu: null, randevuVerilecek: false, beklemeGun: null, hareketsiz: false };
    const randevu =
      planli.find((a) => a.tur === 'protez' && ['*', ...i.aileler].includes(a.aile) && kesisir(a.disler, i.disler)) ||
      planli.find((a) => a.tur === 'belirsiz') ||
      null;
    const beklemeGun = gunFarki(i.son.tarih, todayIso);
    return {
      ...i,
      randevu,
      digerRandevu: randevu ? null : planli[0] || null,
      baslikBitis: i.baslikBitis || '',
      randevuVerilecek: i.durum === 'klinik' && !randevu && !i.baslikBitis,
      beklemeGun,
      hareketsiz: !randevu && beklemeGun !== null && beklemeGun >= HAREKETSIZ_GUN,
    };
  });
}

// En uzun bekleyen önce; tarihi bilinmeyen en sonda
const enUzunBekleme = (isler) => Math.max(-1, ...isler.map((i) => i.beklemeGun ?? -1));
const isSirala = (a, b) => (b.beklemeGun ?? -1) - (a.beklemeGun ?? -1);

/** Protez işi olan bütün hastalar */
export function buildProtezListe({ records = [], labItems = [], appointments = [], cerrahiIsleri = [], hastalar = [], todayIso }) {
  const hastaMap = new Map();
  const ekle = (rows, alan) =>
    rows.forEach((r) => {
      const key = trLower(r.hasta);
      if (!key || isKayitsizDisHasta(r.hasta)) return;
      if (!hastaMap.has(key)) hastaMap.set(key, { hasta: r.hasta, records: [], labItems: [], appointments: [], cerrahiIsleri: [] });
      hastaMap.get(key)[alan].push(r);
    });
  ekle(records, 'records');
  ekle(labItems, 'labItems');
  ekle(cerrahiIsleri, 'cerrahiIsleri');
  ekle(appointments, 'appointments');
  const profiller = new Map(hastalar.map((h) => [trLower(h.hasta), h]));
  return [...hastaMap.entries()]
    .map(([key, veri]) => ({
      hasta: profiller.get(key)?.hasta || String(veri.hasta).trim(),
      telefon: profiller.get(key)?.telefon || '',
      isler: hastaProtezIsleri({ ...veri, todayIso }),
    }))
    .filter((h) => h.isler.length > 0);
}

/** Seçilen liste ve türdeki işler; her hastada yalnız uyan işler kalır. Randevululer tarihe, ötekiler beklemeye göre. */
export function protezListele(liste, listeId = 'tumu', aile = 'tumu') {
  const { test } = PROTEZ_LISTELERI.find((l) => l.id === listeId) || PROTEZ_LISTELERI.at(-1);
  const adSirala = (a, b) => a.hasta.localeCompare(b.hasta, 'tr-TR');
  const secilen = liste
    .map((h) => ({ ...h, isler: h.isler.filter((i) => test(i) && (aile === 'tumu' || i.aileler.includes(aile))).sort(isSirala) }))
    .filter((h) => h.isler.length > 0);
  if (listeId === 'randevulu') {
    const ilk = (h) => h.isler.map((i) => i.randevu).sort(randevuSirala)[0];
    return secilen.sort((a, b) => randevuSirala(ilk(a), ilk(b)) || adSirala(a, b));
  }
  if (listeId === 'teslim') {
    const son = (h) => h.isler.map((i) => i.son.tarih).sort().at(-1);
    return secilen.sort((a, b) => son(b).localeCompare(son(a)) || adSirala(a, b));
  }
  return secilen.sort((a, b) => enUzunBekleme(b.isler) - enUzunBekleme(a.isler) || adSirala(a, b));
}

/** Randevu penceresine gelecek hazır değerler. Birlikte yapılan kesilmiş diş implant işlemiyle yazılmaz. */
export const protezRandevuTaslagi = (is, todayIso) => {
  const disler = is.kalanDisler.length ? is.kalanDisler : is.disler;
  const implantlar = disler.filter((t) => !is.birlikteDisler.includes(t));
  return {
    tarih: is.baslikBitis > todayIso ? is.baslikBitis : todayIso,
    doktorId: is.doktorId,
    islem: is.siradakiIslem,
    disNo: is.bolge || (implantlar.length ? implantlar : disler).join(', '),
  };
};

/** Randevusu olmayan hastaya elle gönderilecek mesaj (WhatsApp'ta göndermeden önce düzenlenebilir). */
export function protezMesaji(hasta, is, klinik = 'Kliniğimiz') {
  const konu = is.cikti
    ? 'protezinizin yeniden takılması için'
    : is.olcuBekliyor && is.aile === 'implant'
    ? 'implant tedavinizin ölçü aşaması için'
    : 'protez tedavinizin bir sonraki aşaması için';
  return [
    `Merhaba ${String(hasta || '').trim()},`,
    `${konu} sizinle randevu planlamak istiyoruz.`,
    'Size uygun bir randevu planlayabilmemiz için bu mesaja yanıt verebilirsiniz.',
    `Sağlıklı günler dileriz. ${klinik}`,
  ].join(' ');
}
