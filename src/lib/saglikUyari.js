export const SAGLIK_GRUPLARI = [
  {
    baslik: 'Alerjiler',
    etiketler: [
      'Penisilin alerjisi',
      'NSAİİ / aspirin alerjisi',
      'Lokal anestezik alerjisi',
      'Lateks alerjisi',
      'Klorheksidin alerjisi',
    ],
  },
  {
    baslik: 'Kullandığı İlaçlar',
    etiketler: ['Kan sulandırıcı (Coumadin, Xarelto, Coraspin vb.)', 'Bifosfonat (osteoporoz / kanser tedavisi)'],
  },
  {
    baslik: 'Sistemik Hastalıklar',
    etiketler: [
      'Diyabet',
      'Hipertansiyon',
      'Kalp hastalığı / kalp yetmezliği',
      'Kalp kapak protezi / endokardit öyküsü',
      'Kanama bozukluğu',
      'Astım',
      'Mide ülseri / gastrit',
      'Böbrek yetmezliği',
      'Karaciğer hastalığı',
      'Epilepsi',
      'Baş-boyun radyoterapisi',
      'Kemoterapi / bağışıklık baskılanması',
    ],
  },
  { baslik: 'Durum', etiketler: ['Gebelik', 'Emzirme'] },
];

export const TUM_SAGLIK_ETIKETLERI = SAGLIK_GRUPLARI.flatMap((g) => g.etiketler);
export const ALERJI_ETIKETLERI = new Set(SAGLIK_GRUPLARI[0].etiketler);

const T = {
  penisilin: 'Penisilin alerjisi',
  nsaiiAlerji: 'NSAİİ / aspirin alerjisi',
  lokal: 'Lokal anestezik alerjisi',
  lateks: 'Lateks alerjisi',
  klorheksidin: 'Klorheksidin alerjisi',
  antikoagulan: 'Kan sulandırıcı (Coumadin, Xarelto, Coraspin vb.)',
  bifosfonat: 'Bifosfonat (osteoporoz / kanser tedavisi)',
  diyabet: 'Diyabet',
  hipertansiyon: 'Hipertansiyon',
  kalp: 'Kalp hastalığı / kalp yetmezliği',
  kapak: 'Kalp kapak protezi / endokardit öyküsü',
  kanama: 'Kanama bozukluğu',
  astim: 'Astım',
  ulser: 'Mide ülseri / gastrit',
  bobrek: 'Böbrek yetmezliği',
  karaciger: 'Karaciğer hastalığı',
  radyoterapi: 'Baş-boyun radyoterapisi',
  immun: 'Kemoterapi / bağışıklık baskılanması',
  gebelik: 'Gebelik',
  emzirme: 'Emzirme',
};

const low = (s) => String(s || '').toLocaleLowerCase('tr-TR');
const text = (item) => low(`${item?.ad || ''} ${item?.etkenMadde || ''}`);

export const ilacSinifi = {
  penisilin: (i) => /amoksisilin|ampisilin|sultamisilin|penisilin|augmentin|amoklavin|largopen|klamoks|croxilex|alfasid/.test(text(i)),
  nsaii: (i) =>
    /ibuprofen|deksketoprofen|ketoprofen|flurbiprofen|naproksen|diklofenak|etodolak|tenoksikam|aspirin|asetilsalisilik|meloksikam|nimesulid|lornoksikam|arveles|dexofen|dex-forte|dexday|oksamen|tilcotil|majezik|apranax|aprol|cataflam|voltaren|dikloron|dolorex|brufen|nurofen|etol|melox/.test(
      text(i)
    ),
  parasetamol: (i) => /parasetamol|parol|calpol|tylol/.test(text(i)),
  metronidazol: (i) => /metronidazol|flagyl|ornidazol|biteral/.test(text(i)),
  makrolid: (i) => /azitromisin|klaritromisin|eritromisin|zitromax|azitro|macrol/.test(text(i)),
  kortikosteroid: (i) =>
    /prednizolon|metilprednizolon|deksametazon|betametazon|prednol|dekort|deltacortril|diprospan/.test(text(i)) ||
    low(i?.kategori).includes('kortikosteroid'),
  klorheksidin: (i) => /klorheksidin|kloroben|andorex|klorhex|fargen/.test(text(i)),
  antibiyotik: (i) =>
    low(i?.kategori).includes('antibiyotik') ||
    /amoksisilin|sultamisilin|klindamisin|metronidazol|ornidazol|azitromisin|klaritromisin|sefuroksim|siprofloksasin/.test(text(i)),
};

export function getIlacUyarilari(etiketler = [], item) {
  const has = (t) => etiketler.includes(t);
  const out = [];
  const add = (seviye, mesaj) => out.push({ seviye, mesaj });
  const c = ilacSinifi;

  if (has(T.penisilin) && c.penisilin(item)) {
    add('tehlike', 'Penisilin alerjisi! Bu ilaç penisilin grubundandır. Alternatif: klindamisin veya azitromisin.');
  }
  if (has(T.nsaiiAlerji) && c.nsaii(item)) {
    add('tehlike', 'NSAİİ / aspirin alerjisi! Ağrı kesici olarak parasetamol tercih edin.');
  }
  if (has(T.klorheksidin) && c.klorheksidin(item)) {
    add('tehlike', 'Klorheksidin alerjisi! Bu gargara klorheksidin içerir.');
  }
  if (c.nsaii(item)) {
    if (has(T.antikoagulan)) add('tehlike', 'Kan sulandırıcı kullanıyor: NSAİİ kanama riskini artırır; parasetamol tercih edin.');
    if (has(T.kanama)) add('tehlike', 'Kanama bozukluğu: NSAİİ kanama riskini artırır.');
    if (has(T.ulser)) add('tehlike', 'Mide ülseri / gastrit: NSAİİ önerilmez; gerekirse mide koruyucu ekleyin.');
    if (has(T.gebelik)) add('tehlike', 'Gebelikte NSAİİ önerilmez (özellikle 20. haftadan sonra); parasetamol tercih edin.');
    if (has(T.bobrek)) add('tehlike', 'Böbrek yetmezliği: NSAİİ böbrek fonksiyonunu bozabilir.');
    if (has(T.astim)) add('dikkat', 'Astım: NSAİİ bazı hastalarda atağı tetikleyebilir.');
    if (has(T.hipertansiyon)) add('dikkat', 'Hipertansiyon: NSAİİ kan basıncını yükseltebilir.');
    if (has(T.kalp)) add('dikkat', 'Kalp hastalığı: NSAİİ kalp yetmezliğini kötüleştirebilir.');
  }
  if (c.metronidazol(item)) {
    if (has(T.antikoagulan)) add('dikkat', 'Metronidazol varfarinin (Coumadin) etkisini artırır; INR yükselebilir.');
    if (has(T.gebelik)) add('dikkat', 'Gebelik: metronidazolden ilk trimesterde kaçınılması önerilir.');
    if (has(T.emzirme)) add('dikkat', 'Emzirme: metronidazol süte geçer; emzirmeye ara verilmesi gerekebilir.');
    if (has(T.karaciger)) add('dikkat', 'Karaciğer hastalığı: metronidazol dozu azaltılmalıdır.');
  }
  if (c.makrolid(item) && has(T.antikoagulan)) {
    add('dikkat', 'Azitromisin varfarinin etkisini artırabilir.');
  }
  if (c.parasetamol(item) && has(T.karaciger)) {
    add('dikkat', 'Karaciğer hastalığı: parasetamol günlük dozu düşük tutulmalı (en fazla 2 g).');
  }
  if (c.kortikosteroid(item)) {
    if (has(T.diyabet)) add('dikkat', 'Diyabet: kortikosteroid kan şekerini yükseltir.');
    if (has(T.ulser)) add('dikkat', 'Mide ülseri / gastrit: kortikosteroid mideyi tahriş eder.');
    if (has(T.hipertansiyon)) add('dikkat', 'Hipertansiyon: kortikosteroid tansiyonu yükseltebilir.');
    if (has(T.gebelik)) add('dikkat', 'Gebelik: kortikosteroid için kadın doğum hekimine danışın.');
  }
  if (c.antibiyotik(item) && has(T.bobrek)) {
    add('dikkat', 'Böbrek yetmezliği: antibiyotik dozunun ayarlanması gerekebilir.');
  }
  return out;
}

export function getReceteGenelUyarilari(items = []) {
  const out = [];
  const nsaiiler = items.filter(ilacSinifi.nsaii);
  if (nsaiiler.length > 1) {
    out.push({
      seviye: 'dikkat',
      mesaj: `Reçetede birden fazla NSAİİ var (${nsaiiler.map((i) => i.ad).join(', ')}).`,
    });
  }
  return out;
}

const CERRAHI_RE = /çekim|implant yerleştirme|sinüs|greft|gömülü|kist|rezeksiyon|cerrahi|flep|frenektomi|gingivektomi|operasyon/;

export function isCerrahiIslem(islem) {
  return CERRAHI_RE.test(low(islem));
}

export function getIslemUyarilari(etiketler = [], islem = '') {
  const has = (t) => etiketler.includes(t);
  const proc = low(islem);
  const cerrahi = isCerrahiIslem(islem);
  const kemik = /çekim|implant|sinüs|greft|gömülü/.test(proc);
  const out = [];
  const add = (seviye, mesaj) => out.push({ seviye, mesaj });

  if (has(T.lokal)) add('tehlike', 'Lokal anestezik alerjisi! Anestezi öncesi alerji öyküsünü kontrol edin.');
  if (has(T.lateks)) add('tehlike', 'Lateks alerjisi! Lateks içermeyen eldiven ve malzeme kullanın.');
  if (cerrahi) {
    if (has(T.antikoagulan)) add('tehlike', 'Kan sulandırıcı: işlem öncesi INR / kanama kontrolü, lokal hemostaz hazırlığı.');
    if (has(T.kanama)) add('tehlike', 'Kanama bozukluğu: cerrahi öncesi hematoloji görüşü alın.');
    if (has(T.diyabet)) add('dikkat', 'Diyabet: kan şekeri kontrolü; yara iyileşmesi gecikebilir.');
    if (has(T.hipertansiyon)) add('dikkat', 'Hipertansiyon: işlem öncesi tansiyon ölçün; adrenalinli anestezikte dikkat.');
    if (has(T.immun)) add('dikkat', 'Bağışıklık baskılanması: enfeksiyon riski; kan değerlerini kontrol edin.');
  }
  if (kemik) {
    if (has(T.bifosfonat)) add('tehlike', 'Bifosfonat: çene kemiği osteonekrozu (MRONJ) riski.');
    if (has(T.radyoterapi)) add('tehlike', 'Baş-boyun radyoterapisi: osteoradyonekroz riski.');
  }
  if ((cerrahi || /detpol|küretaj/.test(proc)) && has(T.kapak)) {
    add('tehlike', 'Kalp kapak protezi / endokardit öyküsü: endokardit profilaksisi gerekebilir (işlemden 30-60 dk önce 2 g amoksisilin).');
  }
  if (has(T.gebelik)) add('dikkat', 'Gebelik: röntgen çekimi ve ilaç seçiminde dikkat.');
  return out;
}
