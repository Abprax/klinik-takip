// Finans > Primler: ayın prim getiren işlemleri, hekim süzgeci ve sıralama.
// Saf modüldür (veritabanı / React bağımlılığı yoktur).
import { MONTHS_TR } from './constants.js';
import { hasTarihBelirsizTag, parseNoteMetadata, parseSortTime } from './utils.js';

const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
/** Hekimi atanmamış kayıtların süzgeç değeri ('' = bütün hekimler) */
export const HEKIMSIZ = 'yok';

const ayi = (k) => (/^\d{4}-\d{2}-\d{2}/.test(k.tarih) ? k.tarih.slice(0, 7) : '');
/** Ayı belli olsa da günü belirsiz işaretlenen kayıtta '' */
export const islemGunu = (k) => (ayi(k) && !hasTarihBelirsizTag(k.not) ? k.tarih.slice(0, 10) : '');
const hekimi = (k) => k.doktorId || HEKIMSIZ;
const topla = (liste) => ({ toplam: liste.reduce((t, k) => t + k.toplamPrim, 0), adet: liste.length });
const primliler = (kayitlar) => kayitlar.filter((k) => k.toplamPrim > 0 && !parseNoteMetadata(k.not).revisedTo);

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

/** "30 Aralık Çarşamba" (yıl sayfa başlığında yazar) */
export function gunAdi(gun) {
  if (!gun) return 'Tarih belirsiz';
  const [y, a, g] = gun.split('-').map(Number);
  return `${g} ${MONTHS_TR[a - 1]} ${GUNLER[new Date(Date.UTC(y, a - 1, g)).getUTCDay()]}`;
}
