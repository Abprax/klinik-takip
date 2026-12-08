// İki ana grup altında sade ve net kategorilendirme:
// 1) Diş Hekimliği Reçete İlaçları (klinikte sık reçete edilenler)
// 2) Sistemik / Kronik Hasta İlaçları (anamnez & konsültasyon referansı)

export const DIS_ILAC_KATEGORILERI = [
  'Antibiyotik',
  'Ağrı Kesici / Antiinflamatuar',
  'Gargara & Ağız Bakımı',
  'Kortikosteroid',
  'Mide Koruyucu (PPİ)',
  'Antifungal & Antiviral',
  'Topikal & Destekleyici',
];

export const SISTEMIK_ILAC_KATEGORILERI = [
  'Kan Sulandırıcı & Antiagregan',
  'Kalp & Ritim Düzenleyici',
  'Tansiyon (Antihipertansif)',
  'Kolesterol (Lipid Düşürücü)',
  'Diyabet (Antidiyabetik)',
  'Kemik / Bifosfonat (MRONJ)',
  'Diğer Sistemik',
];

export const ILAC_KATEGORILERI = [...DIS_ILAC_KATEGORILERI, ...SISTEMIK_ILAC_KATEGORILERI];

const DIS_KAT_SET = new Set(DIS_ILAC_KATEGORILERI);
const SISTEMIK_KAT_SET = new Set(SISTEMIK_ILAC_KATEGORILERI);

// Eski/dağınık kategori isimlerini yeni düzenli kategorilere haritalar
const LEGACY_KATEGORI_MAP = {
  'ağrı kesici / nsaii': 'Ağrı Kesici / Antiinflamatuar',
  'ağrı kesici / nsaİİ': 'Ağrı Kesici / Antiinflamatuar',
  'gargara / antiseptik': 'Gargara & Ağız Bakımı',
  'mide koruyucu': 'Mide Koruyucu (PPİ)',
  antifungal: 'Antifungal & Antiviral',
  antiviral: 'Antifungal & Antiviral',
  'topikal / diğer': 'Topikal & Destekleyici',
  'antiagregan / kan sulandırıcı': 'Kan Sulandırıcı & Antiagregan',
  'antianginal / nitrat': 'Kalp & Ritim Düzenleyici',
  'beta bloker': 'Kalp & Ritim Düzenleyici',
  'antihipertansif (acei / arb)': 'Tansiyon (Antihipertansif)',
  'antihipertansif (aceİ / arb)': 'Tansiyon (Antihipertansif)',
  'lipid düşürücü (statin / fibrat)': 'Kolesterol (Lipid Düşürücü)',
};

export function normalizeIlacKategori(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return 'Topikal & Destekleyici';
  if (DIS_KAT_SET.has(clean) || SISTEMIK_KAT_SET.has(clean)) return clean;
  const low = clean.toLocaleLowerCase('tr-TR');
  if (LEGACY_KATEGORI_MAP[low]) return LEGACY_KATEGORI_MAP[low];
  if (low.includes('antibiyotik')) return 'Antibiyotik';
  if (low.includes('ağrı') || low.includes('nsai')) return 'Ağrı Kesici / Antiinflamatuar';
  if (low.includes('gargara') || low.includes('antiseptik')) return 'Gargara & Ağız Bakımı';
  if (low.includes('kortiko') || low.includes('steroid')) return 'Kortikosteroid';
  if (low.includes('mide') || low.includes('ppi') || low.includes('ppİ')) return 'Mide Koruyucu (PPİ)';
  if (low.includes('fungal') || low.includes('viral')) return 'Antifungal & Antiviral';
  if (low.includes('sulandır') || low.includes('antiagregan') || low.includes('antikoag')) return 'Kan Sulandırıcı & Antiagregan';
  if (low.includes('kalp') || low.includes('ritim') || low.includes('beta') || low.includes('nitrat') || low.includes('antianginal')) return 'Kalp & Ritim Düzenleyici';
  if (low.includes('tansiyon') || low.includes('hipertansif')) return 'Tansiyon (Antihipertansif)';
  if (low.includes('lipid') || low.includes('statin') || low.includes('kolesterol')) return 'Kolesterol (Lipid Düşürücü)';
  if (low.includes('diyabet') || low.includes('şeker') || low.includes('insülin')) return 'Diyabet (Antidiyabetik)';
  if (low.includes('bifosfonat') || low.includes('kemik') || low.includes('osteoporoz')) return 'Kemik / Bifosfonat (MRONJ)';
  return clean;
}

export function getIlacGrubu(kategori) {
  const norm = normalizeIlacKategori(kategori);
  if (SISTEMIK_KAT_SET.has(norm)) return 'sistemik';
  return 'dis';
}

export const KULLANIM_SECENEKLERI = ['1x1', '2x1', '3x1', '4x1', '5x1', '1x2', '2x2', 'Lüzum halinde'];

export const NEDEN_SECENEKLERI = [
  'Post-op (çekim sonrası)',
  'İmplant cerrahisi sonrası',
  'Gömülü diş operasyonu sonrası',
  'Akut apse / enfeksiyon',
  'Diş ağrısı',
  'Kanal tedavisi',
  'Periodontal tedavi',
  'Aft / mukozal lezyon',
  'Endokardit profilaksisi',
];

const ilac = (ad, etkenMadde, kategori, form, kullanim, aciklama, adet = 1, atcKodu = '') => ({
  ad,
  etkenMadde,
  kategori,
  form,
  adet,
  kullanim,
  aciklama,
  atcKodu,
});

export const DEFAULT_ILACLAR = [
  // ================= DİŞ HEKİMLİĞİ REÇETE İLAÇLARI =================
  // Antibiyotik
  ilac('Augmentin BID 1000 mg', 'Amoksisilin + Klavulanik asit', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, yemekle birlikte, 7 gün', 1, 'J01CR02'),
  ilac('Amoklavin BID 1000 mg', 'Amoksisilin + Klavulanik asit', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, yemekle birlikte, 7 gün', 1, 'J01CR02'),
  ilac('Klamoks BID 1000 mg', 'Amoksisilin + Klavulanik asit', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, yemekle birlikte, 7 gün', 1, 'J01CR02'),
  ilac('Croxilex BID 1000 mg', 'Amoksisilin + Klavulanik asit', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, yemekle birlikte, 7 gün', 1, 'J01CR02'),
  ilac('Largopen 1 g', 'Amoksisilin', 'Antibiyotik', 'Tablet', '2x1', '12 saatte bir, 7 gün', 1, 'J01CA04'),
  ilac('Alfasid 750 mg', 'Sultamisilin (Ampisilin + Sulbaktam)', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, yemekle birlikte, 7 gün', 1, 'J01CR04'),
  ilac('Klindan 300 mg', 'Klindamisin', 'Antibiyotik', 'Kapsül', '3x1', '8 saatte bir, bol su ile, 7 gün (penisilin alerjisinde)', 1, 'J01FF01'),
  ilac('Flagyl 500 mg', 'Metronidazol', 'Antibiyotik', 'Film tablet', '3x1', '8 saatte bir, tok karnına, 7 gün; tedavi süresince alkol alınmamalı', 1, 'P01AB01'),
  ilac('Biteral 500 mg', 'Ornidazol', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, tok karnına, 5-7 gün; alkol alınmamalı', 1, 'P01AB03'),
  ilac('Zitromax 500 mg', 'Azitromisin', 'Antibiyotik', 'Film tablet', '1x1', 'Günde tek doz, 3 gün', 1, 'J01FA10'),
  ilac('Macrol 500 mg', 'Klaritromisin', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, 7 gün (penisilin alerjisinde alternatif)', 1, 'J01FA09'),
  ilac('Zinnat 500 mg', 'Sefuroksim aksetil', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, yemekten sonra, 7 gün', 1, 'J01DC02'),
  ilac('Cipro 500 mg', 'Siprofloksasin', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, bol su ile', 1, 'J01MA02'),

  // Ağrı Kesici / Antiinflamatuar
  ilac('Arveles 25 mg', 'Deksketoprofen trometamol', 'Ağrı Kesici / Antiinflamatuar', 'Film tablet', '2x1', 'Tok karnına, ağrı oldukça; günde en fazla 3 tablet', 1, 'M01AE17'),
  ilac('Dexofen 25 mg', 'Deksketoprofen trometamol', 'Ağrı Kesici / Antiinflamatuar', 'Film tablet', '2x1', 'Tok karnına, ağrı oldukça; günde en fazla 3 tablet', 1, 'M01AE17'),
  ilac('Dex-Forte 50 mg', 'Deksketoprofen trometamol', 'Ağrı Kesici / Antiinflamatuar', 'Film tablet', '1x1', 'Tok karnına; günlük maksimum doz 75 mg aşılmamalı', 1, 'M01AE17'),
  ilac('Dexday 50 mg', 'Deksketoprofen trometamol', 'Ağrı Kesici / Antiinflamatuar', 'Efervesan tablet', '1x1', 'Bir bardak suda eritilerek tok karnına; günde maks 75 mg', 1, 'M01AE17'),
  ilac('Majezik 100 mg', 'Flurbiprofen', 'Ağrı Kesici / Antiinflamatuar', 'Film tablet', '2x1', 'Tok karnına', 1, 'M01AE09'),
  ilac('Apranax Fort 550 mg', 'Naproksen sodyum', 'Ağrı Kesici / Antiinflamatuar', 'Film tablet', '2x1', 'Tok karnına', 1, 'M01AE02'),
  ilac('Aprol Fort 550 mg', 'Naproksen sodyum', 'Ağrı Kesici / Antiinflamatuar', 'Film tablet', '2x1', 'Tok karnına', 1, 'M01AE02'),
  ilac('Cataflam 50 mg', 'Diklofenak potasyum', 'Ağrı Kesici / Antiinflamatuar', 'Draje', '2x1', 'Tok karnına', 1, 'M01AB05'),
  ilac('Dolorex 50 mg', 'Diklofenak potasyum', 'Ağrı Kesici / Antiinflamatuar', 'Draje', '2x1', 'Tok karnına', 1, 'M01AB05'),
  ilac('Voltaren 75 mg/3 mL', 'Diklofenak sodyum', 'Ağrı Kesici / Antiinflamatuar', 'Ampul', '1x1', 'Derin IM enjeksiyon; akut şiddetli ağrıda', 1, 'M01AB05'),
  ilac('Dikloron 75 mg/3 mL', 'Diklofenak sodyum', 'Ağrı Kesici / Antiinflamatuar', 'Ampul', '1x1', 'Derin IM enjeksiyon; akut şiddetli ağrıda', 1, 'M01AB05'),
  ilac('Etol Fort 400 mg', 'Etodolak', 'Ağrı Kesici / Antiinflamatuar', 'Film tablet', '2x1', 'Tok karnına', 1, 'M01AB08'),
  ilac('Brufen 400 mg', 'İbuprofen', 'Ağrı Kesici / Antiinflamatuar', 'Film tablet', '3x1', 'Tok karnına', 1, 'M01AE01'),
  ilac('Nurofen 400 mg', 'İbuprofen', 'Ağrı Kesici / Antiinflamatuar', 'Film tablet', '3x1', 'Tok karnına', 1, 'M01AE01'),
  ilac('Oksamen-L 20 mg', 'Tenoksikam', 'Ağrı Kesici / Antiinflamatuar', 'Flakon', '1x1', 'IM / IV uygulama; akut şiddetli ağrı ve enflamasyonda', 1, 'M01AC02'),
  ilac('Tilcotil 20 mg', 'Tenoksikam', 'Ağrı Kesici / Antiinflamatuar', 'Film tablet', '1x1', 'Günde tek doz, tok karnına', 1, 'M01AC02'),
  ilac('Melox Fort 15 mg', 'Meloksikam', 'Ağrı Kesici / Antiinflamatuar', 'Tablet', '1x1', 'Günde tek doz, tok karnına', 1, 'M01AC06'),
  ilac('Parol 500 mg', 'Parasetamol', 'Ağrı Kesici / Antiinflamatuar', 'Tablet', '3x1', 'Ağrı oldukça, en az 4-6 saat arayla; günde en fazla 8 tablet', 1, 'N02BE01'),

  // Gargara & Ağız Bakımı
  ilac('Kloroben gargara', 'Klorheksidin glukonat + Benzidamin HCl', 'Gargara & Ağız Bakımı', 'Gargara', '3x1', '15 ml ile 30 saniye çalkalayın, yutmayın; çekimden 24 saat sonra başlayın', 1, 'A01AD02'),
  ilac('Andorex gargara', 'Klorheksidin glukonat + Benzidamin HCl', 'Gargara & Ağız Bakımı', 'Gargara', '3x1', '15 ml ile 30 saniye çalkalayın, yutmayın', 1, 'A01AD02'),
  ilac('Klorhex Plus gargara', 'Klorheksidin glukonat + Benzidamin HCl', 'Gargara & Ağız Bakımı', 'Gargara', '3x1', '15 ml ile 30 saniye çalkalayın, yutmayın', 1, 'A01AD02'),
  ilac('Fargen gargara', 'Klorheksidin glukonat + Benzidamin HCl', 'Gargara & Ağız Bakımı', 'Gargara', '3x1', '15 ml ile 30 saniye çalkalayın, yutmayın', 1, 'A01AD02'),
  ilac('Tantum Verde gargara', 'Benzidamin HCl', 'Gargara & Ağız Bakımı', 'Gargara', '3x1', '15 ml ile 30 saniye çalkalayın, yutmayın', 1, 'A01AD02'),
  ilac('Klorheksidin %0,12 gargara', 'Klorheksidin glukonat %0,12', 'Gargara & Ağız Bakımı', 'Gargara', '2x1', '15 ml ile 30 saniye çalkalayın, yutmayın; 14 günden uzun kullanılmamalı', 1, 'A01AB03'),
  ilac('Klorhex %0,2 gargara', 'Klorheksidin glukonat %0,2', 'Gargara & Ağız Bakımı', 'Gargara', '2x1', '15 ml ile 30 saniye çalkalayın, yutmayın; 7-14 gün', 1, 'A01AB03'),
  ilac('Hexoral %0,1 gargara', 'Heksetidin %0,1', 'Gargara & Ağız Bakımı', 'Gargara', '2x1', '15 ml ile 30 saniye çalkalayın, yutmayın', 1, 'A01AB12'),

  // Kortikosteroid
  ilac('Prednol 16 mg', 'Metilprednizolon', 'Kortikosteroid', 'Tablet', '1x1', 'Sabah tok karnına, 3 gün', 1, 'H02AB04'),
  ilac('Prednol-L 40 mg', 'Metilprednizolon sodyum süksinat', 'Kortikosteroid', 'Flakon', '1x1', 'IM / IV uygulama; akut ödem ve alerjik reaksiyonlarda', 1, 'H02AB04'),
  ilac('Dekort 8 mg/2 mL', 'Deksametazon fosfat', 'Kortikosteroid', 'Ampul', '1x1', 'IM / IV uygulama; cerrahi sonrası ödem ve enflamasyon kontrolü', 1, 'H02AB02'),
  ilac('Dekort 0,5 mg', 'Deksametazon', 'Kortikosteroid', 'Tablet', '2x1', 'Tok karnına, kısa süreli hekim önerisiyle', 1, 'H02AB02'),
  ilac('Diprospan 7 mg/1 mL', 'Betametazon', 'Kortikosteroid', 'Ampul', '1x1', 'Depo IM enjeksiyon; uzun etkili kortikosteroid', 1, 'H02AB01'),
  ilac('Deltacortril 5 mg', 'Prednizolon', 'Kortikosteroid', 'Tablet', '1x1', 'Sabah tok karnına, hekim önerisine göre', 1, 'H02AB06'),

  // Mide Koruyucu (PPİ)
  ilac('Lansor 30 mg', 'Lansoprazol', 'Mide Koruyucu (PPİ)', 'Kapsül', '1x1', 'Sabah kahvaltıdan 30 dakika önce, aç karnına', 1, 'A02BC03'),
  ilac('Nexium 40 mg', 'Esomeprazol', 'Mide Koruyucu (PPİ)', 'Tablet', '1x1', 'Sabah kahvaltıdan önce, aç karnına', 1, 'A02BC05'),
  ilac('Panto 40 mg', 'Pantoprazol sodyum', 'Mide Koruyucu (PPİ)', 'Enterik tablet', '1x1', 'Sabah kahvaltıdan 30 dakika önce, aç karnına', 1, 'A02BC02'),
  ilac('Pantpas 40 mg', 'Pantoprazol sodyum', 'Mide Koruyucu (PPİ)', 'Enterik tablet', '1x1', 'Sabah kahvaltıdan 30 dakika önce, aç karnına', 1, 'A02BC02'),
  ilac('Pulcet 40 mg', 'Pantoprazol sodyum', 'Mide Koruyucu (PPİ)', 'Enterik tablet', '1x1', 'Sabah kahvaltıdan 30 dakika önce, aç karnına', 1, 'A02BC02'),
  ilac('Pariet 20 mg', 'Rabeprazol sodyum', 'Mide Koruyucu (PPİ)', 'Enterik tablet', '1x1', 'Sabah kahvaltıdan önce, aç karnına', 1, 'A02BC04'),
  ilac('Omeprol 20 mg', 'Omeprazol', 'Mide Koruyucu (PPİ)', 'Kapsül', '1x1', 'Sabah kahvaltıdan önce, aç karnına', 1, 'A02BC01'),

  // Antifungal & Antiviral
  ilac('Mikostatin oral süspansiyon', 'Nistatin', 'Antifungal & Antiviral', 'Oral süspansiyon', '4x1', 'Yemeklerden sonra ağızda bir süre tutulup yutulur', 1, 'A07AA02'),
  ilac('Zovirax %5 krem', 'Asiklovir', 'Antifungal & Antiviral', 'Krem', '5x1', 'Uçuk üzerine 4 saatte bir ince tabaka sürülür, 5 gün', 1, 'D06BB03'),

  // Topikal & Destekleyici
  ilac('Aloclair Plus jel', 'Aloe vera + Hyalüronik asit', 'Topikal & Destekleyici', 'Jel', '3x1', 'Aft / yara üzerine yemeklerden sonra sürülür', 1, 'A01AD11'),

  // ================= SİSTEMİK / KRONİK HASTA İLAÇLARI (ANAMNEZ & KONSÜLTASYON) =================
  // Kan Sulandırıcı & Antiagregan
  ilac('Coraspin 100 mg', 'Asetilsalisilik asit', 'Kan Sulandırıcı & Antiagregan', 'Enterik tablet', '1x1', 'Antiagregan; cerrahi öncesi kanama riski değerlendirilir', 1, 'B01AC06'),
  ilac('Ecoprin 100 mg', 'Asetilsalisilik asit', 'Kan Sulandırıcı & Antiagregan', 'Enterik tablet', '1x1', 'Antiagregan; cerrahi öncesi hekim konsültasyonu ile değerlendirilir', 1, 'B01AC06'),
  ilac('Plavix 75 mg', 'Klopidogrel bisülfat', 'Kan Sulandırıcı & Antiagregan', 'Film tablet', '1x1', 'P2Y12 antiagregan; cerrahi öncesi kardiyoloji konsültasyonu önerilir', 1, 'B01AC04'),
  ilac('Pingel 75 mg', 'Klopidogrel bisülfat', 'Kan Sulandırıcı & Antiagregan', 'Film tablet', '1x1', 'P2Y12 antiagregan; cerrahi öncesi kardiyoloji konsültasyonu önerilir', 1, 'B01AC04'),
  ilac('Brilinta 90 mg', 'Tikagrelor', 'Kan Sulandırıcı & Antiagregan', 'Film tablet', '2x1', 'P2Y12 antiagregan; cerrahi öncesi kardiyoloji konsültasyonu gerektirir', 1, 'B01AC24'),
  ilac('Coumadin / Warfmadin 5 mg', 'Varfarin sodyum', 'Kan Sulandırıcı & Antiagregan', 'Tablet', '1x1', 'Oral antikoagülan; cerrahi öncesi güncel INR kontrolü gerektirir', 1, 'B01AA03'),
  ilac('Xarelto 20 mg', 'Rivaroksaban', 'Kan Sulandırıcı & Antiagregan', 'Film tablet', '1x1', 'DOAC antikoagülan; cerrahi öncesi hekim konsültasyonu gerektirir', 1, 'B01AF01'),
  ilac('Eliquis 5 mg', 'Apiksaban', 'Kan Sulandırıcı & Antiagregan', 'Film tablet', '2x1', 'DOAC antikoagülan; cerrahi öncesi hekim konsültasyonu gerektirir', 1, 'B01AF02'),
  ilac('Pradaxa 150 mg', 'Dabigatran eteksilat', 'Kan Sulandırıcı & Antiagregan', 'Kapsül', '2x1', 'DOAC antikoagülan; cerrahi öncesi hekim konsültasyonu gerektirir', 1, 'B01AE07'),
  ilac('Lixiana 60 mg', 'Edoksaban', 'Kan Sulandırıcı & Antiagregan', 'Film tablet', '1x1', 'DOAC antikoagülan; cerrahi öncesi hekim konsültasyonu gerektirir', 1, 'B01AF03'),
  ilac('Clexane 0,4 mL', 'Enoksaparin sodyum', 'Kan Sulandırıcı & Antiagregan', 'Enjeksiyon', '1x1', 'DMAH antikoagülan (köprüleme tedavisi)', 1, 'B01AB05'),

  // Kalp & Ritim Düzenleyici
  ilac('Cordarone 200 mg', 'Amiodaron HCl', 'Kalp & Ritim Düzenleyici', 'Tablet', '1x1', 'Sınıf III antiaritmik; kardiyoloji takibinde', 1, 'C01BD01'),
  ilac('Rytmonorm 150 mg', 'Propafenon HCl', 'Kalp & Ritim Düzenleyici', 'Film tablet', '2x1', 'Sınıf IC antiaritmik; ritim düzenleyici', 1, 'C01BC03'),
  ilac('Digoxin 0,25 mg', 'Digoksin', 'Kalp & Ritim Düzenleyici', 'Tablet', '1x1', 'Kardiyak glikozid; dar terapötik aralık, makrolid etkileşimi', 1, 'C01AA05'),
  ilac('Beloc ZOK 50 mg', 'Metoprolol süksinat', 'Kalp & Ritim Düzenleyici', 'Uzatılmış salımlı tablet', '1x1', 'Kardiyoselektif beta bloker', 1, 'C07AB02'),
  ilac('Concor 5 mg', 'Bisoprolol fumarat', 'Kalp & Ritim Düzenleyici', 'Film tablet', '1x1', 'Kardiyoselektif beta bloker', 1, 'C07AB07'),
  ilac('Vasoxen 5 mg', 'Nebivolol', 'Kalp & Ritim Düzenleyici', 'Tablet', '1x1', 'Kardiyoselektif beta bloker', 1, 'C07AB12'),
  ilac('Dilatrend 25 mg', 'Karvedilol', 'Kalp & Ritim Düzenleyici', 'Tablet', '2x1', 'Beta + alfa-1 bloker (HT / KKY / KAH)', 1, 'C07AG02'),
  ilac('Calbicor 25 mg', 'Karvedilol', 'Kalp & Ritim Düzenleyici', 'Tablet', '2x1', 'Beta + alfa-1 bloker (HT / KKY / KAH)', 1, 'C07AG02'),
  ilac('Dideral 40 mg', 'Propranolol HCl', 'Kalp & Ritim Düzenleyici', 'Tablet', '2x1', 'Non-selektif beta bloker; adrenalinli anesteziklerde dikkat', 1, 'C07AA05'),
  ilac('Monoket 40 mg', 'İzosorbid-5-mononitrat', 'Kalp & Ritim Düzenleyici', 'Tablet', '1x1', 'Nitrat (antianginal); kardiyoloji takibinde', 1, 'C01DA14'),
  ilac('Monoket Long 50 mg', 'İzosorbid-5-mononitrat', 'Kalp & Ritim Düzenleyici', 'Uzatılmış salımlı kapsül', '1x1', 'Nitrat / antianginal', 1, 'C01DA14'),
  ilac('Monodur 60 mg', 'İzosorbid-5-mononitrat', 'Kalp & Ritim Düzenleyici', 'Uzatılmış salımlı tablet', '1x1', 'Nitrat / antianginal', 1, 'C01DA14'),
  ilac('İsordil 5 mg', 'İzosorbid dinitrat', 'Kalp & Ritim Düzenleyici', 'Dilaltı tablet', '1x1', 'Akut anjina atağında dilaltı nitrat', 1, 'C01DA08'),
  ilac('Vastarel MR 35 mg', 'Trimetazidin dihidroklorür', 'Kalp & Ritim Düzenleyici', 'Modifiye salımlı tablet', '2x1', 'Antianginal', 1, 'C01EB15'),
  ilac('Ranexa 375 mg', 'Ranolazin', 'Kalp & Ritim Düzenleyici', 'Uzatılmış salımlı tablet', '2x1', 'Antianginal', 1, 'C01EB18'),
  ilac('Razina 375 mg', 'Ranolazin', 'Kalp & Ritim Düzenleyici', 'Uzatılmış salımlı tablet', '2x1', 'Antianginal', 1, 'C01EB18'),

  // Tansiyon (Antihipertansif)
  ilac('Delix 5 mg', 'Ramipril', 'Tansiyon (Antihipertansif)', 'Tablet', '1x1', 'ACE inhibitörü', 1, 'C09AA05'),
  ilac('Delix 2,5 mg', 'Ramipril', 'Tansiyon (Antihipertansif)', 'Tablet', '1x1', 'ACE inhibitörü', 1, 'C09AA05'),
  ilac('Coversyl 5 mg', 'Perindopril arjinin', 'Tansiyon (Antihipertansif)', 'Film tablet', '1x1', 'ACE inhibitörü', 1, 'C09AA04'),
  ilac('Zestril 10 mg', 'Lizinopril', 'Tansiyon (Antihipertansif)', 'Tablet', '1x1', 'ACE inhibitörü', 1, 'C09AA03'),
  ilac('Enapril 10 mg', 'Enalapril maleat', 'Tansiyon (Antihipertansif)', 'Tablet', '1x1', 'ACE inhibitörü', 1, 'C09AA02'),
  ilac('Atacand 16 mg', 'Kandesartan sileksetil', 'Tansiyon (Antihipertansif)', 'Tablet', '1x1', 'ARB', 1, 'C09CA06'),
  ilac('Diovan 160 mg', 'Valsartan', 'Tansiyon (Antihipertansif)', 'Film tablet', '1x1', 'ARB', 1, 'C09CA03'),
  ilac('Cozaar 50 mg', 'Losartan potasyum', 'Tansiyon (Antihipertansif)', 'Film tablet', '1x1', 'ARB', 1, 'C09CA01'),
  ilac('Norvasc 5 mg', 'Amlodipin', 'Tansiyon (Antihipertansif)', 'Tablet', '1x1', 'Kalsiyum kanal blokeri (diş eti büyümesi yapabilir)', 1, 'C08CA01'),

  // Kolesterol (Lipid Düşürücü)
  ilac('Ator 40 mg', 'Atorvastatin kalsiyum', 'Kolesterol (Lipid Düşürücü)', 'Film tablet', '1x1', 'Statin (klaritromisin etkileşimi)', 1, 'C10AA05'),
  ilac('Lipitor 20 mg', 'Atorvastatin kalsiyum', 'Kolesterol (Lipid Düşürücü)', 'Film tablet', '1x1', 'Statin', 1, 'C10AA05'),
  ilac('Crestor 20 mg', 'Rosuvastatin kalsiyum', 'Kolesterol (Lipid Düşürücü)', 'Film tablet', '1x1', 'Statin', 1, 'C10AA07'),
  ilac('Zocor 20 mg', 'Simvastatin', 'Kolesterol (Lipid Düşürücü)', 'Film tablet', '1x1', 'Statin (klaritromisin kontrendike)', 1, 'C10AA01'),
  ilac('Lipanthyl 267 mg', 'Fenofibrat', 'Kolesterol (Lipid Düşürücü)', 'Sert kapsül', '1x1', 'Fibrat', 1, 'C10AB05'),
  ilac('Lipofen SR 250 mg', 'Fenofibrat', 'Kolesterol (Lipid Düşürücü)', 'Uzatılmış salımlı kapsül', '1x1', 'Fibrat', 1, 'C10AB05'),
  ilac('Ezetrol 10 mg', 'Ezetimib', 'Kolesterol (Lipid Düşürücü)', 'Tablet', '1x1', 'Kolesterol emilim inhibitörü', 1, 'C10AX09'),

  // Diyabet (Antidiyabetik)
  ilac('Glucophage 1000 mg', 'Metformin HCl', 'Diyabet (Antidiyabetik)', 'Film tablet', '2x1', 'Oral antidiyabetik', 1, 'A10BA02'),
  ilac('Jardiance 10 mg', 'Empagliflozin', 'Diyabet (Antidiyabetik)', 'Film tablet', '1x1', 'SGLT2 inhibitörü (diyabet / kalp yetmezliği)', 1, 'A10BK03'),

  // Kemik / Bifosfonat (MRONJ)
  ilac('Fosamax 70 mg', 'Alendronat sodyum', 'Kemik / Bifosfonat (MRONJ)', 'Tablet', 'Haftada 1', 'Oral bifosfonat; çene osteonekrozu (MRONJ) riski', 1, 'M05BA04'),
  ilac('Prolia 60 mg', 'Denosumab', 'Kemik / Bifosfonat (MRONJ)', 'Enjeksiyon', '6 ayda 1', 'Antirezorptif; cerrahi öncesi MRONJ konsültasyonu gerektirir', 1, 'M05BX04'),
  ilac('Zometa / Aclasta', 'Zoledronik asit', 'Kemik / Bifosfonat (MRONJ)', 'Flakon', 'IV', 'IV bifosfonat; yüksek MRONJ riski', 1, 'M05BA08'),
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
  {
    ad: 'Penisilin Alerjisi Cerrahi',
    aciklama: 'Penisilin alerjisi olan hastalarda cerrahi protokol',
    ilacAdlari: ['Klindan 300 mg', 'Arveles 25 mg', 'Kloroben gargara'],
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
    atcKodu: String(src.atcKodu || '').trim().toUpperCase(),
    barkod: String(src.barkod || '').trim(),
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

export function formatReceteText({ hasta, tcNo, dogumTarihi, doktorAdi, tarihLabel, neden, items = [], not }) {
  const lines = [];
  if (tarihLabel) lines.push(`Tarih: ${tarihLabel}`);
  if (hasta) {
    const extras = [tcNo ? `TC: ${tcNo}` : '', dogumTarihi ? `D.T.: ${dogumTarihi}` : ''].filter(Boolean).join(' · ');
    lines.push(`Hasta: ${hasta}${extras ? ` (${extras})` : ''}`);
  }
  if (doktorAdi) lines.push(`Hekim: ${doktorAdi}`);
  if (neden) lines.push(`Tanı / Neden: ${neden}`);
  if (lines.length) lines.push('');
  lines.push('Rp/');
  items.forEach((item, i) => lines.push(...formatReceteItemLines(item, i)));
  if (not) lines.push('', `Not: ${not}`);
  return lines.join('\n');
}
