export const COCUK_ILACLARI = [
  {
    id: 'amoksiklav',
    ad: 'Amoksisilin + Klavulanik asit süspansiyon',
    ornek: 'Augmentin BID 200 veya 400 mg/5 ml',
    etkenMadde: 'Amoksisilin + Klavulanik asit',
    atcKodu: 'J01CR02',
    mgPer5ml: 400,
    konsSecenekleri: [200, 400, 600],
    siseMl: 100,
    tedaviGun: 7,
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
    ornek: 'Largopen 125 veya 250 mg/5 ml',
    etkenMadde: 'Amoksisilin',
    atcKodu: 'J01CA04',
    mgPer5ml: 250,
    konsSecenekleri: [125, 250],
    siseMl: 100,
    tedaviGun: 7,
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
    atcKodu: 'J01FA10',
    mgPer5ml: 200,
    konsSecenekleri: [200],
    siseMl: 30,
    tedaviGun: 3,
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
    id: 'klaritromisin',
    ad: 'Klaritromisin süspansiyon',
    ornek: 'Macrol / Klacid 125 veya 250 mg/5 ml',
    etkenMadde: 'Klaritromisin',
    atcKodu: 'J01FA09',
    mgPer5ml: 250,
    konsSecenekleri: [125, 250],
    siseMl: 70,
    tedaviGun: 7,
    mod: 'gunluk',
    min: 15,
    max: 15,
    varsayilan: 15,
    dozSayisi: 2,
    maxTekDozMg: 500,
    aciklama: '12 saatte bir, 7 gün',
    not: 'Penisilin alerjisinde alternatif.',
  },
  {
    id: 'metronidazol',
    ad: 'Metronidazol süspansiyon',
    ornek: 'Flagyl / Nidazol 125 mg/5 ml',
    etkenMadde: 'Metronidazol',
    atcKodu: 'P01AB01',
    mgPer5ml: 125,
    konsSecenekleri: [125, 200],
    siseMl: 120,
    tedaviGun: 7,
    mod: 'gunluk',
    min: 20,
    max: 30,
    varsayilan: 30,
    dozSayisi: 3,
    maxTekDozMg: 500,
    aciklama: '8 saatte bir, tok karnına, 7 gün',
  },
  {
    id: 'sefuroksim',
    ad: 'Sefuroksim süspansiyon',
    ornek: 'Zinnat 125 veya 250 mg/5 ml',
    etkenMadde: 'Sefuroksim aksetil',
    atcKodu: 'J01DC02',
    mgPer5ml: 250,
    konsSecenekleri: [125, 250],
    siseMl: 100,
    tedaviGun: 7,
    mod: 'gunluk',
    min: 20,
    max: 30,
    varsayilan: 25,
    dozSayisi: 2,
    maxTekDozMg: 500,
    aciklama: '12 saatte bir, yemekten sonra, 7 gün',
  },
  {
    id: 'ibuprofen',
    ad: 'İbuprofen süspansiyon',
    ornek: 'Pedifen / Dolven 100 veya 200 mg/5 ml',
    etkenMadde: 'İbuprofen',
    atcKodu: 'M01AE01',
    mgPer5ml: 100,
    konsSecenekleri: [100, 200],
    siseMl: 100,
    tedaviGun: 5,
    mod: 'doz',
    min: 5,
    max: 10,
    varsayilan: 10,
    dozSayisi: 3,
    maxTekDozMg: 400,
    maxGunlukMgKg: 40,
    aciklama: '6-8 saatte bir, tok karnına, ağrı oldukça',
    not: '6 ay altındaki bebeklerde önerilmez.',
  },
  {
    id: 'parasetamol',
    ad: 'Parasetamol şurup',
    ornek: 'Calpol 120 veya 250 mg/5 ml',
    etkenMadde: 'Parasetamol',
    atcKodu: 'N02BE01',
    mgPer5ml: 120,
    konsSecenekleri: [120, 250],
    siseMl: 150,
    tedaviGun: 5,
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
  let sinirNedeni = '';

  if (ilac.maxTekDozMg && tekDozMg > ilac.maxTekDozMg) {
    tekDozMg = ilac.maxTekDozMg;
    sinirlandi = true;
    sinirNedeni = `Yetişkin maksimum tek dozu (${ilac.maxTekDozMg} mg) uygulandı.`;
  }
  if (ilac.maxGunlukMgKg) {
    const maxTek = (kg * ilac.maxGunlukMgKg) / ilac.dozSayisi;
    if (tekDozMg > maxTek) {
      tekDozMg = maxTek;
      sinirlandi = true;
      sinirNedeni = `Günlük maksimum sınır (${ilac.maxGunlukMgKg} mg/kg/gün) uygulandı.`;
    }
  }

  const rawMl = (tekDozMg / kons) * 5;
  const tekDozMl = rawMl < 0.5 ? Math.max(0.25, Math.round(rawMl * 4) / 4) : roundHalf(rawMl);
  const gercekTekDozMg = (tekDozMl / 5) * kons;
  const toplamMl = Math.ceil(tekDozMl * ilac.dozSayisi * (ilac.tedaviGun || 5));
  const onerilenKutu = ilac.siseMl ? Math.max(1, Math.ceil(toplamMl / ilac.siseMl)) : 1;

  return {
    tekDozMg: Math.round(gercekTekDozMg),
    tekDozMl,
    gunlukMg: Math.round(gercekTekDozMg * ilac.dozSayisi),
    gunlukMgKg: Math.round(((gercekTekDozMg * ilac.dozSayisi) / kg) * 10) / 10,
    sinirlandi,
    sinirNedeni,
    toplamMl,
    onerilenKutu,
  };
}

const fmtMl = (ml) => String(ml).replace('.', ',');

export function cocukDozuReceteSatiri(ilac, { kilo, mgPer5ml }, sonuc) {
  const kons = Number(mgPer5ml) || ilac.mgPer5ml;
  return {
    ad: `${ilac.ad.replace(/ (süspansiyon|şurup)$/, '')} ${kons} mg/5 ml`,
    etkenMadde: ilac.etkenMadde,
    atcKodu: ilac.atcKodu || '',
    form: /şurup/.test(ilac.ad) ? 'Şurup' : 'Süspansiyon',
    adet: sonuc.onerilenKutu || 1,
    kullanim: `${ilac.dozSayisi}x${fmtMl(sonuc.tekDozMl)} ml`,
    aciklama: `${ilac.aciklama} (${kilo} kg için ${sonuc.tekDozMg} mg/doz)`,
  };
}
