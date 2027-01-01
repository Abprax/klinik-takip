// İmplantın aylık kontrol zinciri: hangi film hangi kontrolü kapattı, sıradaki kontrol ne zaman.
// Saf modüldür (veritabanı / React bağımlılığı yoktur). Zincir film, kayıt ve ameliyat tarihlerinden her seferinde
// yeniden hesaplanır; yalnızca filme elle verilen karar ("say" / "sayma") saklanır.
import { aralikEkle, gunEkle, gunFarki } from './orto.js';
import { parseRecordTeeth } from './utils.js';

/** Film, kontrol gününden en çok bu kadar gün önce çekildiyse o kontrolü kapatır; kayıtla film arasındaki pay da budur */
export const KONTROL_ERKEN_GUN = 7;
const ARALIK = '1a';
const SIRA = { ameliyat: 0, film: 1, kayit: 2 };

/** Panoramik, tomografi ve (başka dişe ait değilse) periapikal kendiliğinden sayılır */
function kendiligindenSayilir(film, disler) {
  const tur = String(film.filmTuru || '');
  if (/panoramik|cbct/i.test(tur)) return true;
  if (tur !== 'Periapikal') return false;
  const filmDisleri = parseRecordTeeth(film.disNo);
  return filmDisleri.length === 0 || disler.length === 0 || filmDisleri.some((d) => disler.includes(d));
}

/**
 * İşlem günü çekilen filmler işlemin öncesi ve sonrasıdır, ayrı takip filmleri değildir: günde bir film sayılır.
 * Ameliyat gününde son film (implant yerinde), ölçü / söküm gününde ilk film (işlemden önceki son durum).
 * Başlık gününde birden çok film varsa implantı ararken çekilmiştir, hiçbiri sayılmaz.
 */
function islemGunuElemesi(filmler, { ameliyatlar, adimGunleri, baslikGunleri, dislerGunde }) {
  const elenen = new Set();
  const gunler = new Map();
  filmler.forEach((f) => gunler.set(f.filmTarihi, [...(gunler.get(f.filmTarihi) || []), f]));
  gunler.forEach((liste, tarih) => {
    const ameliyat = ameliyatlar.includes(tarih);
    if (liste.length < 2 || (!ameliyat && !adimGunleri.includes(tarih))) return;
    const sirali = [...liste].sort((a, b) => String(a.filmSaati || '').localeCompare(String(b.filmSaati || '')));
    const sayilan = sirali.filter((f) => kendiligindenSayilir(f, dislerGunde(tarih)));
    const aramaFilmleri = !ameliyat && baslikGunleri.includes(tarih) && sayilan.length > 1;
    const secilen = aramaFilmleri ? null : (sayilan.length ? sayilan : sirali).at(ameliyat ? -1 : 0);
    liste.filter((f) => f !== secilen && f.karar !== 'say').forEach((f) => elenen.add(f));
  });
  return filmler.filter((f) => !elenen.has(f));
}

export function kontrolZinciri({
  ameliyatlar = [],
  bitis = '',
  disler = [],
  gecmisDisler = [], // takibi bitmiş dişler: [{ dis, son }]; periapikalleri o güne kadar sayılır
  filmler = [],
  kayitlar = [],
  adimGunleri = [], // iyileşme başlığı, implant üstü protez ve söküm günleri
  baslikGunleri = [], // bunlardan yalnızca iyileşme başlığı günleri
  takipSonu = '', // bütün implantların takibi bittiyse son bitiş günü; sonraki filmler takip filmi değildir
  elleTarih = '',
  elleBaz = '',
  todayIso,
}) {
  const ilk = [...ameliyatlar].sort()[0] || '';
  // Takvimde olmayan gün (31 Şubat) gunEkle'de başka güne kayar, yazıldığı gibi dönmez
  const gecerli = (tarih) => Boolean(ilk && tarih) && gunEkle(tarih, 0) === tarih && tarih >= ilk && tarih <= todayIso;
  const dislerGunde = (tarih) => {
    const gruplar = [disler, ...gecmisDisler.filter((g) => tarih <= g.son).map((g) => g.dis)];
    return gruplar.some((d) => d.length === 0) ? [] : gruplar.flat();
  };
  const takipFilmleri = islemGunuElemesi(
    filmler.filter((f) => gecerli(f.filmTarihi) && (!takipSonu || f.filmTarihi <= takipSonu || f.karar === 'say')),
    { ameliyatlar, adimGunleri, baslikGunleri, dislerGunde }
  );
  const olaylar = [
    ...ameliyatlar.map((tarih) => ({ tip: 'ameliyat', tarih })),
    ...takipFilmleri.map((f) => ({
      tip: 'film',
      tarih: f.filmTarihi,
      film: { ...f, durum: 'ara', kontrolNo: null, gunSonra: gunFarki(ilk, f.filmTarihi) },
      sayilir: f.karar === 'say' || (f.karar !== 'sayma' && kendiligindenSayilir(f, dislerGunde(f.filmTarihi))),
      // Kendiliğinden sabitlenmiş ara film kontrol açmaz, ama yanına girilen kontrol kaydının filmi olabilir
      baglanir: f.karar === 'sayma' && Boolean(f.otomatik) && kendiligindenSayilir(f, dislerGunde(f.filmTarihi)),
    })),
    // Ameliyat günündeki muayene ve süre dolduktan sonraki kontrol, aylık kontrol değildir
    ...kayitlar
      .filter((t) => gecerli(t) && t < bitis && !ameliyatlar.includes(t))
      .map((tarih) => ({ tip: 'kayit', tarih })),
  ].sort(
    (a, b) =>
      a.tarih.localeCompare(b.tarih) ||
      SIRA[a.tip] - SIRA[b.tip] ||
      String(a.film?.filmSaati || '').localeCompare(String(b.film?.filmSaati || ''))
  );

  let baz = '';
  let araFilmler = []; // son kontrolden sonraki, kontrole sayılabilecek ara filmler
  const kontroller = [];
  const son = () => kontroller.at(-1);
  const yakin = (a, b) => gunFarki(a, b) <= KONTROL_ERKEN_GUN;
  // Elle verilen gün, verildiği günden önceki filmlere uygulanmaz: geçmiş kontroller değişmez
  const beklenen = (filmGunu = '') =>
    elleTarih && baz <= elleBaz && (!filmGunu || filmGunu > elleBaz) ? elleTarih : aralikEkle(baz, ARALIK);
  const bagla = (film, kontrol) => {
    film.durum = 'kontrol';
    film.kontrolNo = kontrol.no;
    kontrol.filmEksik = false;
    kontrol.sonFilm = film.filmTarihi;
  };
  const kontrolAc = (tarih) => {
    kontroller.push({ no: kontroller.length + 1, tarih, gunSonra: gunFarki(ilk, tarih), filmEksik: true, sonFilm: '' });
    baz = tarih;
    return son();
  };

  olaylar.forEach(({ tip, tarih, film, sayilir, baglanir }) => {
    if (tip === 'ameliyat') {
      baz = tarih;
    } else if (tip === 'kayit') {
      if (son() && (son().tarih === tarih || (son().sonFilm && yakin(son().sonFilm, tarih)))) return;
      const kontrol = kontrolAc(tarih);
      araFilmler.filter((f) => yakin(f.filmTarihi, tarih)).forEach((f) => bagla(f, kontrol));
      araFilmler = [];
    } else if (ameliyatlar.includes(tarih)) {
      film.durum = 'ameliyat';
    } else if ((sayilir || baglanir) && son() && (son().sonFilm === tarih || (son().filmEksik && yakin(son().tarih, tarih)))) {
      bagla(film, son());
    } else if (tarih >= bitis && film.karar !== 'say') {
      film.durum = 'sureSonu';
    } else if (sayilir && (film.karar === 'say' || tarih >= gunEkle(beklenen(tarih), -KONTROL_ERKEN_GUN))) {
      bagla(film, kontrolAc(tarih));
      araFilmler = [];
    } else if (sayilir || baglanir) {
      araFilmler.push(film);
    }
  });

  const sonraki = todayIso < bitis ? beklenen() : '';
  return {
    kontroller: kontroller.map(({ no, tarih, gunSonra, filmEksik }) => ({ no, tarih, gunSonra, filmEksik })),
    filmler: olaylar.filter((o) => o.film).map((o) => o.film),
    siradaki: sonraki < bitis ? sonraki : '',
    sonKontrol: son()?.tarih || '',
    // Eski kontrolün filmi artık çekilemez; uyarı yalnızca son kontrol içindir
    filmEksik: Boolean(son()?.filmEksik),
  };
}

/** En sık karşılaştırma: ameliyat filmi ile son kontrol (ya da süre sonu) filmi; yoksa ilk ve son film */
export function ilkVeSonFilm(filmler) {
  const sonuncu = (...durumlar) => filmler.filter((f) => durumlar.includes(f.durum)).at(-1);
  const ilk = sonuncu('ameliyat') || filmler[0];
  const son = sonuncu('kontrol', 'sureSonu') || filmler.at(-1);
  return filmler.indexOf(ilk) < filmler.indexOf(son) ? [ilk, son] : [filmler[0], filmler.at(-1)];
}

/**
 * Kontrol günü elle değişince (ya da kayıtla birlikte yeni gün verilince) durumu değişecek geçmiş filmler için
 * saklanacak kararlar; yeni gün geçmiş kontrolleri değiştirmez. Aynı kontrolün filmlerinden yalnızca biri "say" olur.
 * girdi: kontrolZinciri girdisi · kayit: aynı anda girilen "Kontrol Muayenesi" günü
 */
export function sabitlenecekKararlar(girdi, { elleTarih = '', elleBaz = '', kayit = '' }) {
  const temel = kayit ? { ...girdi, kayitlar: [...girdi.kayitlar, kayit] } : girdi;
  const onceki = kontrolZinciri(temel).filmler;
  const kararlar = new Map();
  for (;;) {
    const filmler = temel.filmler.map((f) => (kararlar.has(f.id) ? { ...f, karar: kararlar.get(f.id), otomatik: true } : f));
    const sayilan = new Set(
      kontrolZinciri({ ...temel, filmler, elleTarih, elleBaz })
        .filmler.filter((f) => f.durum === 'kontrol')
        .map((f) => f.id)
    );
    const duran = new Set(onceki.filter((f) => sayilan.has(f.id)).map((f) => f.kontrolNo));
    const bekleyen = onceki.filter((f) => !f.karar && !kararlar.has(f.id));
    const sayma = bekleyen.find((f) => f.durum === 'ara' && sayilan.has(f.id));
    const dusen = bekleyen.filter((f) => f.durum === 'kontrol' && !duran.has(f.kontrolNo));
    // Son günün ilk filmi: aynı günün sonraki filmleri kendiliğinden aynı kontrole bağlanır
    const say = dusen.find((f) => f.filmTarihi === dusen.at(-1).filmTarihi);
    if (!sayma && !say) return [...kararlar].map(([filmId, karar]) => ({ filmId, karar }));
    kararlar.set((sayma || say).id, sayma ? 'sayma' : 'say');
  }
}
