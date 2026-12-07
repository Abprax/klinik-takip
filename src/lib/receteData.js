export const ILAC_KATEGORILERI = [
  'Antibiyotik',
  'Ağrı Kesici / NSAİİ',
  'Gargara / Antiseptik',
  'Kortikosteroid',
  'Mide Koruyucu',
  'Antianginal / Nitrat',
  'Beta Bloker',
  'Antihipertansif (ACEİ / ARB)',
  'Lipid Düşürücü (Statin / Fibrat)',
  'Antiagregan / Kan Sulandırıcı',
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

  // Antibiyotikler
  ilac('Klamoks BID 1000 mg', 'Amoksisilin + Klavulanik asit', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, yemekle birlikte, 7 gün'),
  ilac('Croxilex BID 1000 mg', 'Amoksisilin + Klavulanik asit', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, yemekle birlikte, 7 gün'),
  ilac('Alfasid 750 mg', 'Sultamisilin (Ampisilin + Sulbaktam)', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, yemekle birlikte, 7 gün'),
  ilac('Biteral 500 mg', 'Ornidazol', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, tok karnına, 5-7 gün; alkol alınmamalı'),
  ilac('Zinnat 500 mg', 'Sefuroksim aksetil', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, yemekten sonra, 7 gün'),
  ilac('Macrol 500 mg', 'Klaritromisin', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, 7 gün (penisilin alerjisinde alternatif)'),
  ilac('Cipro 500 mg', 'Siprofloksasin', 'Antibiyotik', 'Film tablet', '2x1', '12 saatte bir, bol su ile'),

  // Ağrı Kesici / NSAİİ
  ilac('Dex-Forte 50 mg', 'Deksketoprofen trometamol', 'Ağrı Kesici / NSAİİ', 'Film tablet', '1x1', 'Tok karnına; günlük maksimum doz 75 mg aşılmamalı'),
  ilac('Dexday 50 mg', 'Deksketoprofen trometamol', 'Ağrı Kesici / NSAİİ', 'Efervesan tablet', '1x1', 'Bir bardak suda eritilerek tok karnına; günde maks 75 mg'),
  ilac('Oksamen-L 20 mg', 'Tenoksikam', 'Ağrı Kesici / NSAİİ', 'Flakon', '1x1', 'IM / IV uygulama; akut şiddetli ağrı ve enflamasyonda'),
  ilac('Tilcotil 20 mg', 'Tenoksikam', 'Ağrı Kesici / NSAİİ', 'Film tablet', '1x1', 'Günde tek doz, tok karnına'),
  ilac('Voltaren 75 mg/3 mL', 'Diklofenak sodyum', 'Ağrı Kesici / NSAİİ', 'Ampul', '1x1', 'Derin IM enjeksiyon; akut şiddetli ağrıda'),
  ilac('Dikloron 75 mg/3 mL', 'Diklofenak sodyum', 'Ağrı Kesici / NSAİİ', 'Ampul', '1x1', 'Derin IM enjeksiyon; akut şiddetli ağrıda'),
  ilac('Dolorex 50 mg', 'Diklofenak potasyum', 'Ağrı Kesici / NSAİİ', 'Draje', '2x1', 'Tok karnına'),
  ilac('Nurofen 400 mg', 'İbuprofen', 'Ağrı Kesici / NSAİİ', 'Film tablet', '3x1', 'Tok karnına'),
  ilac('Aprol Fort 550 mg', 'Naproksen sodyum', 'Ağrı Kesici / NSAİİ', 'Film tablet', '2x1', 'Tok karnına'),
  ilac('Melox Fort 15 mg', 'Meloksikam', 'Ağrı Kesici / NSAİİ', 'Tablet', '1x1', 'Günde tek doz, tok karnına'),

  // Gargara / Antiseptik
  ilac('Klorheksidin %0,12 gargara', 'Klorheksidin glukonat %0,12', 'Gargara / Antiseptik', 'Gargara', '2x1', '15 ml ile 30 saniye çalkalayın, yutmayın; 14 günden uzun kullanılmamalı'),
  ilac('Klorhex %0,2 gargara', 'Klorheksidin glukonat %0,2', 'Gargara / Antiseptik', 'Gargara', '2x1', '15 ml ile 30 saniye çalkalayın, yutmayın; 7-14 gün'),
  ilac('Klorhex Plus gargara', 'Klorheksidin glukonat + Benzidamin HCl', 'Gargara / Antiseptik', 'Gargara', '3x1', '15 ml ile 30 saniye çalkalayın, yutmayın'),
  ilac('Fargen gargara', 'Klorheksidin glukonat + Benzidamin HCl', 'Gargara / Antiseptik', 'Gargara', '3x1', '15 ml ile 30 saniye çalkalayın, yutmayın'),
  ilac('Hexoral %0,1 gargara', 'Heksetidin %0,1', 'Gargara / Antiseptik', 'Gargara', '2x1', '15 ml ile 30 saniye çalkalayın, yutmayın'),

  // Kortikosteroid
  ilac('Dekort 8 mg/2 mL', 'Deksametazon fosfat', 'Kortikosteroid', 'Ampul', '1x1', 'IM / IV uygulama; cerrahi sonrası ödem ve enflamasyon kontrolü'),
  ilac('Dekort 0,5 mg', 'Deksametazon', 'Kortikosteroid', 'Tablet', '2x1', 'Tok karnına, kısa süreli hekim önerisiyle'),
  ilac('Prednol-L 40 mg', 'Metilprednizolon sodyum süksinat', 'Kortikosteroid', 'Flakon', '1x1', 'IM / IV uygulama; akut ödem ve alerjik reaksiyonlarda'),
  ilac('Diprospan 7 mg/1 mL', 'Betametazon', 'Kortikosteroid', 'Ampul', '1x1', 'Depo IM enjeksiyon; uzun etkili kortikosteroid'),
  ilac('Deltacortril 5 mg', 'Prednizolon', 'Kortikosteroid', 'Tablet', '1x1', 'Sabah tok karnına, hekim önerisine göre'),

  // Mide Koruyucu (PPİ)
  ilac('Panto 40 mg', 'Pantoprazol sodyum', 'Mide Koruyucu', 'Enterik tablet', '1x1', 'Sabah kahvaltıdan 30 dakika önce, aç karnına (PPİ)'),
  ilac('Pantpas 40 mg', 'Pantoprazol sodyum', 'Mide Koruyucu', 'Enterik tablet', '1x1', 'Sabah kahvaltıdan 30 dakika önce, aç karnına (PPİ)'),
  ilac('Pulcet 40 mg', 'Pantoprazol sodyum', 'Mide Koruyucu', 'Enterik tablet', '1x1', 'Sabah kahvaltıdan 30 dakika önce, aç karnına (PPİ)'),
  ilac('Pariet 20 mg', 'Rabeprazol sodyum', 'Mide Koruyucu', 'Enterik tablet', '1x1', 'Sabah kahvaltıdan önce, aç karnına (PPİ)'),
  ilac('Omeprol 20 mg', 'Omeprazol', 'Mide Koruyucu', 'Kapsül', '1x1', 'Sabah kahvaltıdan önce, aç karnına (PPİ)'),

  // Antianginal / Nitrat
  ilac('Monoket 40 mg', 'İzosorbid-5-mononitrat', 'Antianginal / Nitrat', 'Tablet', '1x1', 'Nitrat (antianginal); kardiyoloji takibinde düzenli kullanım'),
  ilac('Monoket Long 50 mg', 'İzosorbid-5-mononitrat', 'Antianginal / Nitrat', 'Uzatılmış salımlı kapsül', '1x1', 'Sabah tek doz, bütün olarak yutulur (nitrat / antianginal)'),
  ilac('Monodur 60 mg', 'İzosorbid-5-mononitrat', 'Antianginal / Nitrat', 'Uzatılmış salımlı tablet', '1x1', 'Sabah tek doz (nitrat / antianginal)'),
  ilac('Razina 375 mg', 'Ranolazin', 'Antianginal / Nitrat', 'Uzatılmış salımlı tablet', '2x1', '12 saatte bir, çiğnenmeden yutulur (antianginal)'),
  ilac('Ranexa 375 mg', 'Ranolazin', 'Antianginal / Nitrat', 'Uzatılmış salımlı tablet', '2x1', '12 saatte bir, çiğnenmeden yutulur (antianginal)'),
  ilac('İsordil 5 mg', 'İzosorbid dinitrat', 'Antianginal / Nitrat', 'Dilaltı tablet', '1x1', 'Akut anjina atağında dilaltı (nitrat)'),
  ilac('Vastarel MR 35 mg', 'Trimetazidin dihidroklorür', 'Antianginal / Nitrat', 'Modifiye salımlı tablet', '2x1', 'Sabah-akşam yemekle birlikte (antianginal)'),

  // Beta Bloker
  ilac('Calbicor 25 mg', 'Karvedilol', 'Beta Bloker', 'Tablet', '2x1', 'Yemekle birlikte; beta + alfa-1 bloker (HT / KKY / KAH)'),
  ilac('Dilatrend 25 mg', 'Karvedilol', 'Beta Bloker', 'Tablet', '2x1', 'Yemekle birlikte; beta + alfa-1 bloker'),
  ilac('Beloc ZOK 50 mg', 'Metoprolol süksinat', 'Beta Bloker', 'Uzatılmış salımlı tablet', '1x1', 'Sabah tek doz; kardiyoselektif beta bloker'),
  ilac('Concor 5 mg', 'Bisoprolol fumarat', 'Beta Bloker', 'Film tablet', '1x1', 'Sabah tek doz; kardiyoselektif beta bloker'),
  ilac('Vasoxen 5 mg', 'Nebivolol', 'Beta Bloker', 'Tablet', '1x1', 'Günde tek doz; kardiyoselektif beta bloker'),
  ilac('Dideral 40 mg', 'Propranolol HCl', 'Beta Bloker', 'Tablet', '2x1', 'Non-selektif beta bloker; adrenalinli anesteziklerde dikkat'),

  // Antihipertansif (ACEİ / ARB)
  ilac('Delix 2,5 mg', 'Ramipril', 'Antihipertansif (ACEİ / ARB)', 'Tablet', '1x1', 'Günde tek doz; ACE inhibitörü'),
  ilac('Delix 5 mg', 'Ramipril', 'Antihipertansif (ACEİ / ARB)', 'Tablet', '1x1', 'Günde tek doz; ACE inhibitörü'),
  ilac('Coversyl 5 mg', 'Perindopril arjinin', 'Antihipertansif (ACEİ / ARB)', 'Film tablet', '1x1', 'Sabah yemekten önce; ACE inhibitörü'),
  ilac('Zestril 10 mg', 'Lizinopril', 'Antihipertansif (ACEİ / ARB)', 'Tablet', '1x1', 'Günde tek doz; ACE inhibitörü'),
  ilac('Enapril 10 mg', 'Enalapril maleat', 'Antihipertansif (ACEİ / ARB)', 'Tablet', '1x1', 'Günde tek doz; ACE inhibitörü'),
  ilac('Atacand 16 mg', 'Kandesartan sileksetil', 'Antihipertansif (ACEİ / ARB)', 'Tablet', '1x1', 'Günde tek doz; ARB (anjiyotensin II reseptör blokeri)'),
  ilac('Diovan 160 mg', 'Valsartan', 'Antihipertansif (ACEİ / ARB)', 'Film tablet', '1x1', 'Günde tek doz; ARB'),
  ilac('Cozaar 50 mg', 'Losartan potasyum', 'Antihipertansif (ACEİ / ARB)', 'Film tablet', '1x1', 'Günde tek doz; ARB'),

  // Lipid Düşürücü (Statin / Fibrat)
  ilac('Lipanthyl 267 mg', 'Fenofibrat', 'Lipid Düşürücü (Statin / Fibrat)', 'Sert kapsül', '1x1', 'Ana öğünle birlikte; fibrat (trigliserid/lipid düşürücü)'),
  ilac('Lipofen SR 250 mg', 'Fenofibrat', 'Lipid Düşürücü (Statin / Fibrat)', 'Uzatılmış salımlı kapsül', '1x1', 'Akşam yemeğiyle birlikte; fibrat'),
  ilac('Ator 40 mg', 'Atorvastatin kalsiyum', 'Lipid Düşürücü (Statin / Fibrat)', 'Film tablet', '1x1', 'Günde tek doz; statin (kolesterol/lipid düşürücü)'),
  ilac('Lipitor 20 mg', 'Atorvastatin kalsiyum', 'Lipid Düşürücü (Statin / Fibrat)', 'Film tablet', '1x1', 'Günde tek doz; statin'),
  ilac('Crestor 20 mg', 'Rosuvastatin kalsiyum', 'Lipid Düşürücü (Statin / Fibrat)', 'Film tablet', '1x1', 'Günde tek doz; statin'),
  ilac('Zocor 20 mg', 'Simvastatin', 'Lipid Düşürücü (Statin / Fibrat)', 'Film tablet', '1x1', 'Akşam tek doz; statin'),
  ilac('Ezetrol 10 mg', 'Ezetimib', 'Lipid Düşürücü (Statin / Fibrat)', 'Tablet', '1x1', 'Günde tek doz; kolesterol emilim inhibitörü'),

  // Antiagregan / Kan Sulandırıcı
  ilac('Ecoprin 100 mg', 'Asetilsalisilik asit', 'Antiagregan / Kan Sulandırıcı', 'Enterik tablet', '1x1', 'Antiagregan; cerrahi işlem öncesi hekim konsültasyonu ile değerlendirilir'),
  ilac('Coraspin 100 mg', 'Asetilsalisilik asit', 'Antiagregan / Kan Sulandırıcı', 'Enterik tablet', '1x1', 'Antiagregan; cerrahi öncesi kanama riski değerlendirilir'),
  ilac('Plavix 75 mg', 'Klopidogrel bisülfat', 'Antiagregan / Kan Sulandırıcı', 'Film tablet', '1x1', 'P2Y12 antiagregan; cerrahi öncesi kardiyoloji konsültasyonu önerilir'),
  ilac('Pingel 75 mg', 'Klopidogrel bisülfat', 'Antiagregan / Kan Sulandırıcı', 'Film tablet', '1x1', 'P2Y12 antiagregan; cerrahi öncesi kardiyoloji konsültasyonu önerilir'),
  ilac('Brilinta 90 mg', 'Tikagrelor', 'Antiagregan / Kan Sulandırıcı', 'Film tablet', '2x1', 'P2Y12 antiagregan; cerrahi öncesi kardiyoloji konsültasyonu gerektirir'),
  ilac('Coumadin 5 mg', 'Varfarin sodyum', 'Antiagregan / Kan Sulandırıcı', 'Tablet', '1x1', 'Oral antikoagülan; cerrahi öncesi güncel INR kontrolü gerektirir'),
  ilac('Xarelto 20 mg', 'Rivaroksaban', 'Antiagregan / Kan Sulandırıcı', 'Film tablet', '1x1', 'DOAC antikoagülan; cerrahi öncesi hekim konsültasyonu gerektirir'),
  ilac('Eliquis 5 mg', 'Apiksaban', 'Antiagregan / Kan Sulandırıcı', 'Film tablet', '2x1', 'DOAC antikoagülan; cerrahi öncesi hekim konsültasyonu gerektirir'),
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
