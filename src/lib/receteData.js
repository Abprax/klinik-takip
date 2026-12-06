export const ILAC_KATEGORILERI = [
  'Antibiyotik',
  'Ağrı Kesici / NSAİİ',
  'Gargara / Antiseptik',
  'Kortikosteroid',
  'Mide Koruyucu',
  'Antifungal',
  'Antiviral',
  'Topikal / Diğer',
];

export const KULLANIM_SECENEKLERI = ['1x1', '2x1', '3x1', '4x1', '1x2', '2x2'];

export const NEDEN_SECENEKLERI = [
  'Post-op (çekim sonrası)',
  'İmplant cerrahisi sonrası',
  'Gömülü diş operasyonu sonrası',
  'Akut apse / enfeksiyon',
  'Diş ağrısı',
  'Kanal tedavisi',
  'Periodontal tedavi',
  'Aft / mukozal lezyon',
];

const ilac = (ad, etkenMadde, kategori, form, kullanim, aciklama, adet = 1) => ({
  ad,
  etkenMadde,
  kategori,
  form,
  adet,
  kullanim,
  aciklama,
});

export const DEFAULT_ILACLAR = [
  ilac('Augmentin BID 1000 mg', 'Amoksisilin + Klavulanik asit', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, yemekle birlikte, 7 gün'),
  ilac('Amoklavin BID 1000 mg', 'Amoksisilin + Klavulanik asit', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, yemekle birlikte, 7 gün'),
  ilac('Largopen 1 g', 'Amoksisilin', 'Antibiyotik', 'Tablet', '2x1', '12 saatte bir, 7 gün'),
  ilac('Klindan 300 mg', 'Klindamisin', 'Antibiyotik', 'Kapsül', '3x1', '8 saatte bir, bol su ile, 7 gün (penisilin alerjisinde)'),
  ilac('Flagyl 500 mg', 'Metronidazol', 'Antibiyotik', 'Film tablet', '3x1', '8 saatte bir, tok karnına, 7 gün; tedavi süresince alkol alınmamalı'),
  ilac('Zitromax 500 mg', 'Azitromisin', 'Antibiyotik', 'Film tablet', '1x1', 'Günde tek doz, 3 gün'),
  ilac('Arveles 25 mg', 'Deksketoprofen trometamol', 'Ağrı Kesici / NSAİİ', 'Film tablet', '2x1', 'Tok karnına, ağrı oldukça; günde en fazla 3 tablet'),
  ilac('Dexofen 25 mg', 'Deksketoprofen trometamol', 'Ağrı Kesici / NSAİİ', 'Film tablet', '2x1', 'Tok karnına, ağrı oldukça; günde en fazla 3 tablet'),
  ilac('Majezik 100 mg', 'Flurbiprofen', 'Ağrı Kesici / NSAİİ', 'Film tablet', '2x1', 'Tok karnına'),
  ilac('Apranax Fort 550 mg', 'Naproksen sodyum', 'Ağrı Kesici / NSAİİ', 'Film tablet', '2x1', 'Tok karnına'),
  ilac('Cataflam 50 mg', 'Diklofenak potasyum', 'Ağrı Kesici / NSAİİ', 'Draje', '2x1', 'Tok karnına'),
  ilac('Etol Fort 400 mg', 'Etodolak', 'Ağrı Kesici / NSAİİ', 'Film tablet', '2x1', 'Tok karnına'),
  ilac('Brufen 400 mg', 'İbuprofen', 'Ağrı Kesici / NSAİİ', 'Film tablet', '3x1', 'Tok karnına'),
  ilac('Parol 500 mg', 'Parasetamol', 'Ağrı Kesici / NSAİİ', 'Tablet', '3x1', 'Ağrı oldukça, en az 4-6 saat arayla; günde en fazla 8 tablet'),
  ilac('Kloroben gargara', 'Klorheksidin glukonat + Benzidamin HCl', 'Gargara / Antiseptik', 'Gargara', '3x1', '15 ml ile 30 saniye çalkalayın, yutmayın; çekimden 24 saat sonra başlayın'),
  ilac('Andorex gargara', 'Klorheksidin glukonat + Benzidamin HCl', 'Gargara / Antiseptik', 'Gargara', '3x1', '15 ml ile 30 saniye çalkalayın, yutmayın'),
  ilac('Tantum Verde gargara', 'Benzidamin HCl', 'Gargara / Antiseptik', 'Gargara', '3x1', '15 ml ile 30 saniye çalkalayın, yutmayın'),
  ilac('Prednol 16 mg', 'Metilprednizolon', 'Kortikosteroid', 'Tablet', '1x1', 'Sabah tok karnına, 3 gün'),
  ilac('Lansor 30 mg', 'Lansoprazol', 'Mide Koruyucu', 'Kapsül', '1x1', 'Sabah kahvaltıdan 30 dakika önce, aç karnına'),
  ilac('Nexium 40 mg', 'Esomeprazol', 'Mide Koruyucu', 'Tablet', '1x1', 'Sabah kahvaltıdan önce, aç karnına'),
  ilac('Mikostatin oral süspansiyon', 'Nistatin', 'Antifungal', 'Oral süspansiyon', '4x1', 'Yemeklerden sonra ağızda bir süre tutulup yutulur'),
  ilac('Zovirax %5 krem', 'Asiklovir', 'Antiviral', 'Krem', '5x1', 'Uçuk üzerine 4 saatte bir ince tabaka sürülür, 5 gün'),
  ilac('Aloclair Plus jel', 'Aloe vera + Hyalüronik asit', 'Topikal / Diğer', 'Jel', '3x1', 'Aft / yara üzerine yemeklerden sonra sürülür'),
];

export const DEFAULT_PRESETLER = [
  {
    ad: 'Üçlü Kuvvet',
    aciklama: 'Standart cerrahi / enfeksiyon sonrası protokol',
    ilacAdlari: ['Augmentin BID 1000 mg', 'Arveles 25 mg', 'Kloroben gargara'],
  },
  {
    ad: 'İmplant & İleri Cerrahi',
    aciklama: 'İmplant veya gömülü diş cerrahisi sonrası',
    ilacAdlari: ['Augmentin BID 1000 mg', 'Arveles 25 mg', 'Kloroben gargara', 'Prednol 16 mg', 'Lansor 30 mg'],
  },
];

export function normalizeIlacAdi(ad) {
  return String(ad || '').trim().toLocaleLowerCase('tr-TR');
}

export function toReceteItem(src = {}) {
  const adet = Number.parseInt(src.adet, 10);
  return {
    ilacId: src.ilacId || src.id || null,
    ad: String(src.ad || '').trim(),
    etkenMadde: String(src.etkenMadde || '').trim(),
    form: String(src.form || '').trim(),
    adet: Number.isFinite(adet) && adet > 0 ? adet : 1,
    kullanim: String(src.kullanim || '').trim(),
    aciklama: String(src.aciklama || '').trim(),
  };
}

export function formatReceteItemLines(item, index) {
  const form = String(item.form || '').toLocaleLowerCase('tr-TR');
  const showForm = form && !normalizeIlacAdi(item.ad).includes(form);
  const head = `${index + 1}) ${item.ad}${showForm ? ` ${form}` : ''} — ${item.adet} kutu`;
  const usage = [item.kullanim, item.aciklama].filter(Boolean).join(' — ');
  return usage ? [head, `   S: ${usage}`] : [head];
}

export function formatReceteText({ hasta, doktorAdi, tarihLabel, neden, items = [], not }) {
  const lines = [];
  if (tarihLabel) lines.push(`Tarih: ${tarihLabel}`);
  if (hasta) lines.push(`Hasta: ${hasta}`);
  if (doktorAdi) lines.push(`Hekim: ${doktorAdi}`);
  if (neden) lines.push(`Tanı / Neden: ${neden}`);
  if (lines.length) lines.push('');
  lines.push('Rp/');
  items.forEach((item, i) => lines.push(...formatReceteItemLines(item, i)));
  if (not) lines.push('', `Not: ${not}`);
  return lines.join('\n');
}
