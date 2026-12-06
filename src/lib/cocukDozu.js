export const COCUK_ILACLARI = [
  {
    id: 'amoksiklav',
    ad: 'Amoksisilin + Klavulanik asit süspansiyon',
    ornek: 'Augmentin BID 400 mg/5 ml',
    etkenMadde: 'Amoksisilin + Klavulanik asit',
    mgPer5ml: 400,
    mod: 'gunluk',
    min: 25,
    max: 45,
    varsayilan: 45,
    dozSayisi: 2,
    maxTekDozMg: 875,
    aciklama: '12 saatte bir, yemekle birlikte, 7 gün',
    not: 'Doz amoksisilin bileşenine göre hesaplanır.',
  },
  {
    id: 'amoksisilin',
    ad: 'Amoksisilin süspansiyon',
    ornek: '250 mg/5 ml',
    etkenMadde: 'Amoksisilin',
    mgPer5ml: 250,
    mod: 'gunluk',
    min: 25,
    max: 50,
    varsayilan: 40,
    dozSayisi: 3,
    maxTekDozMg: 500,
    aciklama: '8 saatte bir, 7 gün',
  },
  {
    id: 'azitromisin',
    ad: 'Azitromisin süspansiyon',
    ornek: 'Zitromax 200 mg/5 ml',
    etkenMadde: 'Azitromisin',
    mgPer5ml: 200,
    mod: 'gunluk',
    min: 10,
    max: 10,
    varsayilan: 10,
    dozSayisi: 1,
    maxTekDozMg: 500,
    aciklama: 'Günde tek doz, 3 gün',
    not: 'Penisilin alerjisinde alternatif.',
  },
  {
    id: 'ibuprofen',
    ad: 'İbuprofen süspansiyon',
    ornek: 'Pedifen 100 mg/5 ml',
    etkenMadde: 'İbuprofen',
    mgPer5ml: 100,
    mod: 'doz',
    min: 5,
    max: 10,
    varsayilan: 10,
    dozSayisi: 3,
    maxTekDozMg: 400,
    maxGunlukMgKg: 40,
    aciklama: '6-8 saatte bir, tok karnına, ağrı oldukça',
  },
  {
    id: 'parasetamol',
    ad: 'Parasetamol şurup',
    ornek: 'Calpol 120 mg/5 ml',
    etkenMadde: 'Parasetamol',
    mgPer5ml: 120,
    mod: 'doz',
    min: 10,
    max: 15,
    varsayilan: 15,
    dozSayisi: 4,
    maxTekDozMg: 1000,
    maxGunlukMgKg: 60,
    aciklama: '4-6 saat arayla, ağrı / ateş oldukça; günde en fazla 4 doz',
  },
];

const roundHalf = (n) => Math.round(n * 2) / 2;

export function hesaplaCocukDozu(ilac, { kilo, mgKg, mgPer5ml }) {
  const kg = Number(kilo);
  const dozMgKg = Number(mgKg);
  const kons = Number(mgPer5ml) || ilac.mgPer5ml;
  if (!(kg > 0) || !(dozMgKg > 0) || !(kons > 0)) return null;

  let tekDozMg = ilac.mod === 'gunluk' ? (kg * dozMgKg) / ilac.dozSayisi : kg * dozMgKg;
  let sinirlandi = false;
  if (ilac.maxTekDozMg && tekDozMg > ilac.maxTekDozMg) {
    tekDozMg = ilac.maxTekDozMg;
    sinirlandi = true;
  }
  if (ilac.maxGunlukMgKg) {
    const maxTek = (kg * ilac.maxGunlukMgKg) / ilac.dozSayisi;
    if (tekDozMg > maxTek) {
      tekDozMg = maxTek;
      sinirlandi = true;
    }
  }
  const tekDozMl = roundHalf((tekDozMg / kons) * 5);
  const gercekTekDozMg = (tekDozMl / 5) * kons;
  return {
    tekDozMg: Math.round(gercekTekDozMg),
    tekDozMl,
    gunlukMg: Math.round(gercekTekDozMg * ilac.dozSayisi),
    gunlukMgKg: Math.round(((gercekTekDozMg * ilac.dozSayisi) / kg) * 10) / 10,
    sinirlandi,
  };
}

const fmtMl = (ml) => String(ml).replace('.', ',');

export function cocukDozuReceteSatiri(ilac, { kilo, mgPer5ml }, sonuc) {
  const kons = Number(mgPer5ml) || ilac.mgPer5ml;
  return {
    ad: `${ilac.ad.replace(/ (süspansiyon|şurup)$/, '')} ${kons} mg/5 ml`,
    etkenMadde: ilac.etkenMadde,
    form: /şurup/.test(ilac.ad) ? 'Şurup' : 'Süspansiyon',
    adet: 1,
    kullanim: `${ilac.dozSayisi}x${fmtMl(sonuc.tekDozMl)} ml`,
    aciklama: `${ilac.aciklama} (${kilo} kg için ${sonuc.tekDozMg} mg/doz)`,
  };
}
