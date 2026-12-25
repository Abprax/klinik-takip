// Eksik Bilgiler sayfası: hangi hastanın hangi kimlik / iletişim bilgisi eksik, girilen değer kaydedilebilir mi.
// Ekrandan ve veritabanından bağımsız saf işlevler.
import { formatTurkishPhoneInput, normalizeTurkishPhoneToE164 } from './whatsappReminderUtils';

/** Alan sırası, dosyadaki bilgilerin giriş sırasıdır. */
export const EKSIK_ALANLAR = [
  { id: 'protokolNo', kolon: 'protokol_no' },
  { id: 'tcNo', kolon: 'tc_no' },
  { id: 'dogumTarihi', kolon: 'dogum_tarihi' },
  { id: 'telefon', kolon: 'telefon' },
];

const dolu = (v) => Boolean(String(v ?? '').trim());
export const eksikAlanlar = (hasta) => EKSIK_ALANLAR.filter((a) => !dolu(hasta?.[a.id])).map((a) => a.id);

/** Arama için: küçük harf + Türkçe harf farkı yok ("sukru" yazınca "Şükrü" bulunur). */
export function aramaMetni(metin) {
  return String(metin ?? '')
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** TC kimlik no sağlama kontrolü (99 ile başlayan yabancı kimlik numaraları da aynı kurala uyar). */
export function tcSaglamasiDogru(tc) {
  if (!/^[1-9]\d{10}$/.test(String(tc))) return false;
  const h = [...String(tc)].map(Number);
  const tek = h[0] + h[2] + h[4] + h[6] + h[8];
  const cift = h[1] + h[3] + h[5] + h[7];
  const onuncu = (((tek * 7 - cift) % 10) + 10) % 10;
  const onbirinci = (tek + cift + h[9]) % 10;
  return h[9] === onuncu && h[10] === onbirinci;
}

/** Yazarken gg.aa.yyyy biçimi verir: "05031987" ve "5.3.1987" ikisi de "05.03.1987" olur. */
export function dogumGirisiBicimle(ham) {
  const metin = String(ham ?? '').trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(metin);
  if (iso) return `${iso[3]}.${iso[2]}.${iso[1]}`;
  const parca = [''];
  for (const ch of metin) {
    const i = parca.length - 1;
    if (/\d/.test(ch)) {
      if (parca[i].length < (i === 2 ? 4 : 2)) parca[i] += ch;
      else if (i < 2) parca.push(ch);
    } else if (parca[i] && i < 2) {
      parca[i] = parca[i].padStart(2, '0');
      parca.push('');
    }
  }
  return parca.join('.');
}

export function dogumCoz(metin, bugunIso) {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(String(metin ?? '').trim());
  if (!m) return { iso: '', hata: 'Doğum tarihi eksik (GG.AA.YYYY), kaydedilmedi.' };
  const [, g, a, y] = m;
  const d = new Date(Date.UTC(Number(y), Number(a) - 1, Number(g)));
  if (d.getUTCMonth() !== Number(a) - 1 || d.getUTCDate() !== Number(g)) return { iso: '', hata: 'Böyle bir doğum tarihi yok, kaydedilmedi.' };
  const iso = `${y}-${a}-${g}`;
  if (iso < '1900-01-01') return { iso: '', hata: 'Doğum yılı geçersiz, kaydedilmedi.' };
  if (iso > bugunIso) return { iso: '', hata: 'Doğum tarihi ileri bir tarih olamaz, kaydedilmedi.' };
  return { iso, hata: '' };
}

/** Kayıtlı değerin giriş kutusundaki hali. */
export function girisDegeri(alan, deger) {
  if (alan === 'dogumTarihi') return dogumGirisiBicimle(deger);
  if (alan === 'telefon') return formatTurkishPhoneInput(deger);
  return String(deger ?? '').trim();
}

/** Kullanıcı yazarken kutudaki metni biçimler. */
export function girisBicimle(alan, ham) {
  if (alan === 'tcNo') return String(ham ?? '').replace(/\D/g, '').slice(0, 11);
  if (alan === 'dogumTarihi') return dogumGirisiBicimle(ham);
  if (alan === 'telefon') return formatTurkishPhoneInput(ham);
  return String(ham ?? '').trimStart();
}

function telefonEksikMi(metin) {
  const rakam = metin.replace(/\D/g, '');
  if (metin.startsWith('+') || rakam.startsWith('00')) return rakam.replace(/^00/, '').length < 10;
  return rakam.replace(/^0/, '').length < 10;
}

/**
 * Bir kutudaki girişi denetler.
 * hata: kaydedilmez. uyari: kaydedilir ama kullanıcıya gösterilir. deger: veritabanına yazılacak hal.
 */
export function alanDenetle(alan, giris, { hasta, hastalar = [], bugunIso }) {
  const metin = String(giris ?? '').trim();
  const kayitli = String(hasta?.[alan] ?? '').trim();
  // Dolu bir bilgi bu sayfadan silinmez; boş bırakılan kutu eski değerinde kalır.
  if (!metin || metin === girisDegeri(alan, kayitli)) return { deger: kayitli, degisti: false, hata: '', uyari: '' };

  let deger = metin;
  let hata = '';
  let uyari = '';
  if (alan === 'tcNo') {
    if (metin.length !== 11) hata = `TC 11 hane olmalı (${metin.length} hane yazıldı), kaydedilmedi.`;
    else if (!tcSaglamasiDogru(metin)) uyari = 'TC doğrulama hanesi tutmuyor, kontrol edin.';
  } else if (alan === 'dogumTarihi') {
    const sonuc = dogumCoz(metin, bugunIso);
    deger = sonuc.iso;
    hata = sonuc.hata;
  } else if (alan === 'telefon') {
    if (telefonEksikMi(metin)) hata = 'Telefon numarası eksik, kaydedilmedi.';
    else if (!normalizeTurkishPhoneToE164(metin).valid) uyari = 'Bu numaraya WhatsApp mesajı gönderilemez, kontrol edin.';
  }
  if (!hata && (alan === 'tcNo' || alan === 'protokolNo')) {
    const ayni = hastalar.find((h) => h.id !== hasta?.id && String(h[alan] ?? '').trim() === deger);
    if (ayni) uyari = `Bu ${alan === 'tcNo' ? 'TC' : 'dosya no'} başka hastada kayıtlı: ${ayni.hastaAdi}.`;
  }
  return { deger: hata ? kayitli : deger, degisti: !hata && deger !== kayitli, hata, uyari };
}

export const EKSIK_SUZGECLERI = ['tumu', ...EKSIK_ALANLAR.map((a) => a.id)];
const suzgeceUyar = (hasta, suzgec) => {
  const eksik = eksikAlanlar(hasta);
  return suzgec === 'tumu' ? eksik.length > 0 : eksik.includes(suzgec);
};

/** Süzgeç düğmelerindeki sayılar ve ilerleme. */
export function eksikSayilari(hastalar, { yalnizGelen = false } = {}) {
  const kapsam = yalnizGelen ? hastalar.filter((h) => h.gelen) : hastalar;
  const sayi = Object.fromEntries(EKSIK_SUZGECLERI.map((s) => [s, kapsam.filter((h) => suzgeceUyar(h, s)).length]));
  return { ...sayi, toplam: kapsam.length, tam: kapsam.length - sayi.tumu };
}

/**
 * Listelenecek hastalar. Arama varken herkes aranır (dosyası elde olan hasta süzgece takılmasın).
 * acikKalan: az önce tamamlanan hastalar; satır elin altından kaymasın diye listede tutulur.
 */
export function eksikListesi(hastalar, { arama = '', suzgec = 'tumu', yalnizGelen = false, acikKalan = new Set() } = {}) {
  const q = aramaMetni(arama);
  if (q) {
    const kelimeler = q.split(' ');
    const rakam = /^[\d\s+().-]+$/.test(q) ? q.replace(/\D/g, '') : '';
    const puan = (h) => {
      const ad = aramaMetni(h.hastaAdi);
      if (rakam) {
        if (h.protokolNo === rakam) return 0;
        const no = [h.protokolNo, h.tcNo, h.telefon].map((v) => String(v || '').replace(/\D/g, ''));
        return no.some((v) => v.includes(rakam)) ? 1 : -1;
      }
      if (ad.startsWith(q)) return 0;
      const adKelimeleri = ad.split(' ');
      if (kelimeler.every((k) => adKelimeleri.some((a) => a.startsWith(k)))) return 1;
      return kelimeler.every((k) => ad.includes(k)) ? 2 : -1;
    };
    return hastalar
      .map((h) => ({ h, p: puan(h) }))
      .filter((x) => x.p >= 0)
      .sort((a, b) => a.p - b.p || a.h.hastaAdi.localeCompare(b.h.hastaAdi, 'tr-TR'))
      .map((x) => x.h);
  }
  return hastalar
    .filter((h) => acikKalan.has(h.id) || (suzgeceUyar(h, suzgec) && (!yalnizGelen || h.gelen)))
    .sort((a, b) => b.sonTarih.localeCompare(a.sonTarih) || a.hastaAdi.localeCompare(b.hastaAdi, 'tr-TR'));
}
