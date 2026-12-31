// Finans > Primler: ayın prim getiren işlemleri, hekim süzgeci, sıralama, doğru / yanlış işareti ve Excel çıktısı.
// Saf modüldür (veritabanı / React bağımlılığı yoktur).
import { MONTHS_TR } from './constants.js';
import { formatDateTR, formatDisNoFdi, hasPrimsizTag, hasTarihBelirsizTag, parseNoteMetadata, parseSortTime } from './utils.js';

const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
/** Hekimi atanmamış kayıtların süzgeç değeri ('' = bütün hekimler) */
export const HEKIMSIZ = 'yok';

const ayi = (k) => (/^\d{4}-\d{2}-\d{2}/.test(k.tarih) ? k.tarih.slice(0, 7) : '');
/** Ayı belli olsa da günü belirsiz işaretlenen kayıtta '' */
export const islemGunu = (k) => (ayi(k) && !hasTarihBelirsizTag(k.not) ? k.tarih.slice(0, 10) : '');
const hekimi = (k) => k.doktorId || HEKIMSIZ;
const topla = (liste) => ({ toplam: liste.reduce((t, k) => t + k.toplamPrim, 0), adet: liste.length });
const primliler = (kayitlar) => kayitlar.filter((k) => k.toplamPrim > 0 && !parseNoteMetadata(k.not).revisedTo);

const isaretliler = (liste, kontrol) => topla(liste.filter((k) => k.kontrol === kontrol));

/** İşaret, konduğu andaki prim için geçerlidir: tutar sonradan değiştiyse kayıt yeniden bakılmamış sayılır. */
export const gecerliKontrol = (isaret, toplamPrim) => (isaret && Number(isaret.prim) === toplamPrim ? isaret.durum : '');

/** Notun geri kalanına dokunmadan [Primsiz] etiketi ekler */
export const primsizNot = (not) => (hasPrimsizTag(not) ? not : `[Primsiz] ${not || ''}`.trim());

/** Günü ya da saati bilinmeyen kayıt, yön ne olursa olsun sonda durur. */
const tariheGore = (isaret) => (a, b) => {
  const [ga, gb] = [islemGunu(a), islemGunu(b)];
  if (ga !== gb) return !ga ? 1 : !gb ? -1 : isaret * ga.localeCompare(gb);
  const [sa, sb] = [parseSortTime(a.saat), parseSortTime(b.saat)];
  if (sa !== sb) return sa < 0 ? 1 : sb < 0 ? -1 : isaret * (sa - sb);
  return 0;
};

/**
 *  hekim: yalnızca listeyi ve toplamı süzer; "tumu" ve hekim toplamları değişmez.
 *  liste seçilen sıradadır; gruplar aynı listenin günlere ayrılmış halidir (tarihe göre sıralamada kullanılır).
 */
export function primOzeti(kayitlar, ay, { hekim = '', alan = 'tarih', yon = 'azalan' } = {}) {
  const hepsi = primliler(kayitlar);
  const aydakiler = hepsi.filter((k) => ayi(k) === ay);
  const secilen = (k) => !hekim || hekimi(k) === hekim;
  const isaret = yon === 'artan' ? 1 : -1;
  const yenidenEskiye = tariheGore(-1);

  const liste = aydakiler
    .filter(secilen)
    .sort(alan === 'prim' ? (a, b) => isaret * (a.toplamPrim - b.toplamPrim) || yenidenEskiye(a, b) : tariheGore(isaret));

  const gunler = new Map();
  liste.forEach((k) => {
    const gun = islemGunu(k);
    if (!gunler.has(gun)) gunler.set(gun, []);
    gunler.get(gun).push(k);
  });

  // Seçili hekimin o ay primi yoksa da düğmesi kalır; ay değişince seçim sessizce kalkmaz
  const hekimler = [...new Set([...aydakiler.map(hekimi), ...(hekim ? [hekim] : [])])]
    .map((doktorId) => ({ doktorId, ...topla(aydakiler.filter((k) => hekimi(k) === doktorId)) }))
    .sort((a, b) => b.toplam - a.toplam);

  return {
    ...topla(liste),
    dogru: isaretliler(liste, 'dogru'),
    yanlis: isaretliler(liste, 'yanlis'),
    tumu: topla(aydakiler),
    hekimler,
    liste,
    gruplar: [...gunler.entries()].map(([gun, k]) => ({ gun, toplam: topla(k).toplam, kayitlar: k })),
    belirsiz: topla(hepsi.filter((k) => !ayi(k) && secilen(k))),
  };
}

export function sonPrimAyi(kayitlar) {
  return primliler(kayitlar).map(ayi).sort().pop() || '';
}

export const haftaGunu = (gun) => (gun ? GUNLER[new Date(`${gun}T00:00:00Z`).getUTCDay()] : '');

/** "30 Aralık Çarşamba" (yıl sayfa başlığında yazar) */
export function gunAdi(gun) {
  if (!gun) return 'Tarih belirsiz';
  const [, a, g] = gun.split('-').map(Number);
  return `${g} ${MONTHS_TR[a - 1]} ${haftaGunu(gun)}`;
}

const KONTROL_ADI = { dogru: 'Doğru', yanlis: 'Yanlış' };

/** Ekranda açık olan liste (ay, hekim ve sıralama aynen) + hekim özeti */
export function primExcelSayfalari(ozet, hekimAdi) {
  const rows = ozet.liste.map((k) => ({
    Tarih: formatDateTR(k.tarih, k.not),
    Gün: haftaGunu(islemGunu(k)),
    Hekim: hekimAdi(hekimi(k)),
    Hasta: k.hasta,
    İşlem: k.islem,
    Diş: formatDisNoFdi(k.disNo),
    Adet: k.adet,
    'Birim Prim (₺)': k.birimPrim,
    'Toplam Prim (₺)': k.toplamPrim,
    Kontrol: KONTROL_ADI[k.kontrol] || '',
  }));
  const altSatir = (ad, tutar) => rows.push({ İşlem: ad, 'Toplam Prim (₺)': tutar });
  altSatir('TOPLAM', ozet.toplam);
  if (ozet.yanlis.adet > 0) {
    altSatir('Yanlış işaretlenenler', -ozet.yanlis.toplam);
    altSatir('KALAN', ozet.toplam - ozet.yanlis.toplam);
  }

  const ozetSatiri = (ad, liste) => {
    const { toplam, adet } = topla(liste);
    const yanlis = isaretliler(liste, 'yanlis').toplam;
    return { Hekim: ad, 'İşlem Sayısı': adet, 'Toplam Prim (₺)': toplam, 'Yanlış (₺)': yanlis, 'Kalan (₺)': toplam - yanlis };
  };
  const hekimSatirlari = ozet.hekimler
    .map(({ doktorId }) => [hekimAdi(doktorId), ozet.liste.filter((k) => hekimi(k) === doktorId)])
    .filter(([, liste]) => liste.length > 0)
    .map(([ad, liste]) => ozetSatiri(ad, liste));
  return [
    { name: 'Primler', rows },
    { name: 'Hekim Özeti', rows: [...hekimSatirlari, ozetSatiri('TOPLAM', ozet.liste)] },
  ];
}
