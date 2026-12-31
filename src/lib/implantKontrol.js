// İmplantın aylık kontrol zinciri: hangi film hangi kontrolü kapattı, sıradaki kontrol ne zaman.
// Saf modüldür (veritabanı / React bağımlılığı yoktur). Zincir film, kayıt ve ameliyat tarihlerinden her seferinde
// yeniden hesaplanır; yalnızca filme elle verilen karar ("say" / "sayma") saklanır.
import { aralikEkle, gunEkle, gunFarki } from './orto.js';
import { parseRecordTeeth } from './utils.js';

/** Film, kontrol gününden en çok bu kadar gün önce çekildiyse o kontrolü kapatır; kayıtla film arasındaki pay da budur */
export const KONTROL_ERKEN_GUN = 7;
const ARALIK = '1a';
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const SIRA = { ameliyat: 0, film: 1, kayit: 2 };

/** Panoramik, tomografi ve (başka dişe ait değilse) periapikal kendiliğinden sayılır */
function kendiligindenSayilir(film, disler) {
  const tur = String(film.filmTuru || '');
  if (/panoramik|cbct/i.test(tur)) return true;
  if (tur !== 'Periapikal') return false;
  const filmDisleri = parseRecordTeeth(film.disNo);
  return filmDisleri.length === 0 || disler.length === 0 || filmDisleri.some((d) => disler.includes(d));
}

export function kontrolZinciri({
  ameliyatlar = [],
  bitis = '',
  disler = [],
  filmler = [],
  kayitlar = [],
  elleTarih = '',
  elleBaz = '',
  todayIso,
}) {
  const ilk = [...ameliyatlar].sort()[0] || '';
  const gecerli = (tarih) => Boolean(ilk) && ISO.test(tarih || '') && tarih >= ilk && tarih <= todayIso;
  const olaylar = [
    ...ameliyatlar.map((tarih) => ({ tip: 'ameliyat', tarih })),
    ...filmler
      .filter((f) => gecerli(f.filmTarihi))
      .map((f) => ({
        tip: 'film',
        tarih: f.filmTarihi,
        film: { ...f, durum: 'ara', kontrolNo: null, gunSonra: gunFarki(ilk, f.filmTarihi) },
        sayilir: f.karar === 'say' || (f.karar !== 'sayma' && kendiligindenSayilir(f, disler)),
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
  const beklenen = () => (elleTarih && baz <= elleBaz ? elleTarih : aralikEkle(baz, ARALIK));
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

  olaylar.forEach(({ tip, tarih, film, sayilir }) => {
    if (tip === 'ameliyat') {
      baz = tarih;
    } else if (tip === 'kayit') {
      if (son() && (son().tarih === tarih || (son().sonFilm && yakin(son().sonFilm, tarih)))) return;
      const kontrol = kontrolAc(tarih);
      araFilmler.filter((f) => yakin(f.filmTarihi, tarih)).forEach((f) => bagla(f, kontrol));
      araFilmler = [];
    } else if (ameliyatlar.includes(tarih)) {
      film.durum = 'ameliyat';
    } else if (sayilir && son() && (son().sonFilm === tarih || (son().filmEksik && yakin(son().tarih, tarih)))) {
      bagla(film, son());
    } else if (tarih >= bitis && film.karar !== 'say') {
      film.durum = 'sureSonu';
    } else if (sayilir && (film.karar === 'say' || tarih >= gunEkle(beklenen(), -KONTROL_ERKEN_GUN))) {
      bagla(film, kontrolAc(tarih));
      araFilmler = [];
    } else if (sayilir) {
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
 * Kontrol günü elle değişmeden önce filmlerin o anki durumu karar olarak saklanır; yeni tarih geçmişi değiştirmez.
 * once verilirse yalnızca o günden önceki filmler sabitlenir.
 */
export const sabitlenecekKararlar = (filmler, once = '') =>
  (filmler || [])
    .filter((f) => !f.karar && ['kontrol', 'ara'].includes(f.durum) && (!once || f.filmTarihi < once))
    .map((f) => ({ filmId: f.id, karar: f.durum === 'kontrol' ? 'say' : 'sayma' }));
