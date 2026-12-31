// MACRODENTAL İŞLEM EŞLEŞTİRME
// MacroDental randevularında işlem serbest metindir ("dolgu", "2 üye iyileşme başlığı", "knal dolum",
// "çekim+dolgu"). Burada metin, uygulamadaki işlem adına çevrilir; randevu penceresi sonucu seçili açar.
//
// - Ham metin veritabanında değişmez; kullanıcı randevuyu kaydedince seçilen işlem yazılır.
// - Protez aşamasının ("ölçü", "metal prova", "teslim") malzemesi hastanın devam eden protez vakasından
//   bulunur. Vaka belirsizse tahmin yürütülmez, seçim kullanıcıya bırakılır.
// - Klinik yazımı (2026-12-23): numaralı ölçü implant üstüdür (1. ölçü = ölçü postu, 2. ölçü = abutment);
//   sabit protezde ölçü numarasız yazılır. Klinikte teslim edilmiş proteze "simantasyon" yazıldıysa
//   protez düşmüştür: türüne göre resimantasyon seçilir.
import {
  GOMULU_CEKIM_ISLEM,
  IMPLANT_RESIMANTASYON_ISLEM,
  IMPLANT_SOKUMU_ISLEM,
  IYILESME_BASLIGI_ISLEM,
  KRON_KOPRU_SOKUMU_ISLEM,
  PROCEDURE_TREE,
  PROTEZ_3LEVEL,
  PROTEZ_TAMIR_ISLEM,
  PROTEZ_YUKSEKLIK_ISLEM,
  SABIT_PROTEZ_RESIMANTASYON_ISLEM,
} from './procedureCatalog';
import { buildProtezVakalari, getActiveProtezQuickPresets, getMaterialDef, stageKeyOf } from './protezVakalari';
import { parseRecordTeeth, resolvePatientOdontogram } from './utils';

export const MACRODENTAL_ETIKET = '[MacroDental]';
const VARSAYILAN_IMPLANT_MALZEME = 'İmplant Üstü Porselen';
const VARSAYILAN_SABIT_MALZEME = 'Porselen Kron / Köprü';
const MUAYENE_ILK = 'İlk Muayene & Teşhis';
const MUAYENE_KONTROL = 'Kontrol Muayenesi';

const trKey = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');

/** Küçük harf, Türkçe harfler sade, boşluklar tek: "İYİLEŞME  BAŞLIĞI" → "iyilesme basligi" */
const sade = (s) =>
  trKey(String(s || '').normalize('NFC'))
    .replace(/[çğıöşüâîû]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' })[c])
    .replace(/\s+/g, ' ');

// Seçicideki işlem adları: küçük harfli ad → tam ad
const KATALOG = new Map();
PROCEDURE_TREE.forEach((c) => c.subs.forEach((s) => s.items.forEach((ad) => KATALOG.set(trKey(ad), ad))));
PROTEZ_3LEVEL.forEach((g) =>
  g.materials.forEach((m) =>
    m.stages.forEach((st) => {
      const ad = `${m.name} — ${st.replace(/^\d+\.\s*/, '')}`;
      KATALOG.set(trKey(ad), ad);
    })
  )
);

const katalogAdi = (islem, tarife = []) =>
  KATALOG.get(trKey(islem)) ||
  String((tarife || []).find((t) => trKey(t.islemAdi) === trKey(islem))?.islemAdi || '').trim();

/** MacroDental'den gelmiş, işlemi henüz uygulamadaki bir işleme çevrilmemiş planlı randevu mu? */
export function isHamMacrodentalRandevu(appt, tarife = []) {
  if (!appt || appt.durum !== 'Planlandı' || !String(appt.not || '').includes(MACRODENTAL_ETIKET)) return false;
  const islem = String(appt.islem || '').trim();
  return !islem || katalogAdi(islem, tarife) !== islem;
}

const islem = (ad) => () => ({ islem: ad });
const asama = (key, ek = {}) => () => ({ asama: key, ...ek });

// Sıra önemlidir: ilk uyan kural geçerlidir. Desenler sadeleştirilmiş metne bakar.
const KURALLAR = [
  // İşlem olmayan notlar
  [/\biade\b|\bodeme|\bpara\b|arani?[ln]?[ai]?cak|\baranacak/, () => null],
  // Düşen / çıkan işler
  [/dolgu\w* (dus|kiril|cik)/, islem('Dolgu')],
  [/\bi\.? ?ba?sli\w* dus|iyiles\w* ba?sli\w* dus/, asama('iyilesme')],
  [/(kaplama|kron|kuron|kopru|protez)\w* .*dus(mus|tu)|resimantasyon/, () => ({ resimantasyon: true })],
  [/(kaplama|kron|kuron|kopru|protez)\w* .*(kiril|kirik)|(kirik|tamir)\w* .*protez/, islem(PROTEZ_TAMIR_ISLEM)],
  // Yükseklik
  [/dolgu.*yuksek|yuksek.*dolgu/, islem('Dolgu Yükseklik Kontrolü / Oklüzal Uyumlama')],
  [/yuksek.*(abu?t?ment|kaplama|kron|kuron|kopru|protez)|(kaplama|kron|kuron|kopru|protez).*yuksek/, islem(PROTEZ_YUKSEKLIK_ISLEM)],
  // Şikayetler: hangi işlemin yapılacağı muayenede belli olur
  [/yuksek|oynama|oynuyor|sallan|ayril(di|mis)|(kaplama|kron|kuron|kopru|protez|imp).*agri|yenileme/, () => null],
  [/\bagri/, islem('Acil Müdahale / Ağrı Giderme')],

  // Ortodonti
  [/essix|pekistirme plagi/, (t) => ({ islem: `Pekiştirme Plağı (Essix) — ${/olcu/.test(t) ? 'Ölçü' : 'Teslim'}` })],
  [/seffaf plak|aligner/, (t) => ({ islem: /olcu/.test(t) ? 'Şeffaf Plak (Aligner) — Ölçü' : 'Şeffaf Plak (Aligner) Tedavisi' })],
  [/(braket|tel)\w* .*(kop|kiril|cik|tamir|bat)/, islem('Braket Kopması / Tel Tamiri')],
  [/braket\w* .*sokum|debonding/, islem('Braket Sökümü (Debonding)')],
  [/lingual retainer|pekistirme teli/, islem('Sabit Pekiştirme Teli (Lingual Retainer)')],
  [/\borto\w*/, (t) => ({ islem: /muayene|analiz/.test(t) ? 'Ortodontik Muayene & Analiz' : 'Ortodontik Aylık Kontrol / Aktivasyon' })],

  // Muayene (parantezdeki şikayetten önce: "muayene (kanal)")
  [/\bmuay[ae]n|\bilk muayene/, (t, b) => ({ islem: /kontrol/.test(t) || b.klinikKaydiVar ? MUAYENE_KONTROL : MUAYENE_ILK, zayif: true })],
  [/tomografi|cbct/, islem('3D Tomografi (CBCT)')],
  [/konsultasyon/, islem('Konsültasyon')],

  // İmplant ve protez aşamaları
  [/iyiles|\bi\.? ?ba?sli|\bi\.b\b|gingiva|healing|multi.?unit/, asama('iyilesme')],
  [/gecici.*(kron|kuron|kopru|kaplama|simant|dis\b)/, asama('gecici', { aile: 'sabit' })],
  [/(bir\w*sel|kisisel|fonksiyonel).*olcu/, asama('olcu2', { aile: 'hareketli' })],
  [/(\b(2|ii|iki|ikinci)[. ]*olcu)|(abu?t?ment.*olcu)|(olcu.*abu?t?ment)/, asama('olcu2', { aile: 'implant' })],
  [/\b(1|i|ilk|birinci)[. ]*olcu|olcu postu/, asama('olcu1', { aile: 'implant' })],
  [/gece plagi|bruksizm|splint(?!le)/, (t) => ({
    islem: `Gece Plağı / Bruksizm Splinti — ${/olcu/.test(t) ? 'Ölçü' : /kontrol/.test(t) ? 'Kontrol / Uyumlama' : 'Protez Uyumlama ve Teslim'}`,
  })],
  [/\bolcu/, asama('olcu')],
  [/\bkesim|\bprep/, asama('preparasyon', { aile: 'sabit' })],
  [/iskelet/, asama('iskelet')],
  [/mum duvar|kapanis|dikey boyut/, asama('kapanis')],
  [/disli p/, asama('disli')],
  [/dentin/, asama('dentin')],
  [/\bmetal|alt ?yapi|zirkon\w* p[ir]/, asama('altyapi')],
  [/\bprova|\bpirava|\bpova/, asama('prova')],
  [/\bvuruk/, asama('kontrol', { aile: 'hareketli' })],
  [/\bteslim/, asama('teslim')],
  [/simant|yapistir/, () => ({ simante: true })],
  [/\bust ?yapi/, asama('siradaki', { aile: 'implant' })],
  [/besleme|reline/, islem('Protez Besleme (Reline)')],

  // Söküm ve dikiş
  [/(imp\w*) .*sokum/, islem(IMPLANT_SOKUMU_ISLEM)],
  [/(dikis|sutur)\w* at/, islem('Sütür Atma')],
  [/dikis|sutur|alveolit/, islem('Alveolit Pansumanı / Sütür Alımı')],
  [/sokum/, islem(KRON_KOPRU_SOKUMU_ISLEM)],

  // Endodonti
  [/kanal ustu/, islem('Kanal Üstü Dolgu')],
  [/sut.*(kanal|pulpektomi)/, islem('Süt Dişi Kanal Tedavisi (Pulpektomi)')],
  [/amputasyon|pulpotomi/, islem('Süt Dişi Amputasyonu (Pulpotomi)')],
  [/\bk?a?nal|\brt\b|retreat|\bkanl/, (t) => ({ kanal: true, metin: t })],
  [/\bpost\b|\bfiber/, islem('Fiber Post / Vidalı Post Uygulaması')],
  [/kuafaj/, islem('Kuafaj (Direkt / İndirekt)')],

  // Cerrahi
  [/apikal|rezeksiyon/, islem('Apikal Rezeksiyon')],
  [/\bkist/, islem('Kist Enükleasyonu')],
  [/frenektomi/, islem('Frenektomi')],
  [/sinus/, (t) => ({ islem: /acik/.test(t) ? 'Açık Sinüs Lifting' : /kapali/.test(t) ? 'Kapalı Sinüs Lifting' : '' })],
  [/greft/, (t) => ({ islem: /membran/.test(t) ? 'Kemik Grefti ve Membran' : 'Kemik Grefti' })],
  [/membran/, islem('Membran')],
  [/immediat.*imp|imp.*immediat/, islem('İmmediat İmplant Yerleştirme')],
  [/gomulu/, (t) => ({ islem: /mukoza/.test(t) ? 'Gömülü Diş Çekimi (Mukoza Retansiyonlu)' : GOMULU_CEKIM_ISLEM })],
  [/sut.*cekim/, islem('Süt Dişi Çekimi')],
  [/(kok|komplike).*cekim/, islem('Kök Artığı / Komplike Çekim')],
  [/\bcekim/, islem('Çekim')],
  [/^\d* ?(uye|adet)? ?(imp|implant)( yerlestirme| cerrahi\w*| ameliyat\w*)?$/, islem('İmplant Yerleştirme')],

  // Periodontoloji, koruyucu, restoratif
  [/detpol|detert|detart|dis tasi|temizlik/, islem('Detpol (Diş Taşı Temizliği & Polisaj)')],
  [/kuretaj/, islem('Subgingival Küretaj (Bölge)')],
  [/gingiv/, islem('Gingivektomi / Gingivoplasti')],
  [/\bflep/, islem('Flep Operasyonu (Bölge)')],
  [/k[ru]*on boyu/, islem('Kuron Boyu Uzatma')],
  [/fissur/, islem('Fissür Örtücü (Sealant)')],
  [/\bflor/, islem('Topikal Flor Uygulaması')],
  [/yer tutucu/, (t) => ({ islem: /hareketli/.test(t) ? 'Yer Tutucu (Hareketli)' : /sabit/.test(t) ? 'Yer Tutucu (Sabit)' : '' })],
  [/beyazlatma|bleaching/, islem('Beyazlatma (Bleaching)')],
  [/diastema|bonding/, islem('Diastema Kapatma (Kompozit Bonding)')],
  [/sut.*dolgu/, islem('Süt Dişi Dolgusu (Kompomer/Kompozit)')],
  [/gecici dolgu|pansuman/, islem('Geçici Dolgu / Pansuman')],
  [/dolgu.*(tamir|polisaj|parlat)|(tamir|polisaj|parlat).*dolgu/, islem('Dolgu Tamiri / Polisaj')],
  [/(estetik|bonding).*dolgu/, islem('Estetik Dolgu')],
  [/dolgu|kompozit/, islem('Dolgu')],

  [/kontrol|\bfilm|\brvg|rontgen/, () => ({ islem: MUAYENE_KONTROL, zayif: true })],
];

// Metindeki malzeme adı, vaka seçimini daraltır; vaka yoksa malzemeyi belirler
const MALZEME_IPUCLARI = [
  [/monolitik/, 'Monolitik Zirkon Kron / Köprü', 'İmplant Üstü Monolitik Zirkon'],
  [/zirkon/, 'Zirkon Kron / Köprü', 'İmplant Üstü Zirkon'],
  [/e-?max|tam seramik/, 'E-max / Tam Seramik Kron', ''],
  [/lamin/, 'Porselen Lamine Veneer', ''],
  [/vakumlu/, 'Vakumlu Total Protez', ''],
  [/\btotal|damak/, 'Total Protez', ''],
  [/parsiyel|\bhbp|bolumlu/, 'Hareketli Bölümlü Protez (HBP)', ''],
];

const PROVA_ASAMALARI = new Set(['altyapi', 'dentin', 'disli', 'iskelet']);
const DISLERI_BELLI_ASAMALAR = new Set(['iyilesme', 'olcu1', 'olcu2', 'olcu']);

const KRON_SOZU = /kron|kuron|kaplama|porselen/;

const asamaIslemi = (material, key) => {
  if (key === 'iyilesme') return IYILESME_BASLIGI_ISLEM; // cerrahi işlem, malzemeye bağlı değil
  const def = getMaterialDef(material);
  if (!def) return '';
  const bul = (k) => def.stages.find((s) => stageKeyOf(s) === k);
  // "Ölçü" sabit protezde tek, implant ve hareketlide iki aşamadır
  const st = bul(key) || (key === 'olcu' ? bul('olcu1') : key === 'olcu1' ? bul('olcu') : '');
  return st ? `${def.name} — ${st}` : '';
};

/** Hastanın kayıtlarından eşleştirmede kullanılan bilgiler */
function hastaBaglami(records, tarih) {
  const list = Array.isArray(records) ? records : [];
  const disler = (kosul) => new Set(list.filter((r) => kosul(trKey(r.islem))).flatMap((r) => parseRecordTeeth(r.disNo)));
  const kanalBiten = disler((i) => i.startsWith('kanal dolumu') || i === 'kanal' || i.startsWith('kanal tedavisi yenileme'));
  const acik = (rt) =>
    [...disler((i) => i.startsWith('kanal başlangıcı') && i.includes('(rt)') === rt)].filter((t) => !kanalBiten.has(t));

  let vakalar = [];
  let odontogram = {};
  try {
    vakalar = (buildProtezVakalari({ records: list }).vakalar || []).filter((v) => !v.events.every((e) => e.anamnez));
    odontogram = resolvePatientOdontogram(list) || {};
  } catch {
    // Bozuk kayıt eşleştirmeyi durdurmaz; yalnızca protez aşaması otomatik seçilemez
  }
  const implantDisleri = Object.keys(odontogram).filter((t) => odontogram[t]?.implant).map(Number);
  return {
    klinikKaydiVar: list.some((r) => !String(r.not || '').includes('[Anamnez]')),
    kanalAcik: acik(false),
    kanalAcikRt: acik(true),
    vakalar: vakalar.filter((v) => (v.material || v.stageKeys.includes('iyilesme')) && !v.teslim),
    // Randevudan önce klinikte teslim edilmiş, sökülmemiş sabit / implant üstü protezler
    teslimEdilenler: vakalar.filter(
      (v) => v.teslim && !v.sokuldu && v.aile !== 'hareketli' && !(tarih && v.teslimTarihi && v.teslimTarihi >= tarih)
    ),
    presetler: getActiveProtezQuickPresets(list),
    implantDisleri,
    ustYapisizImplantlar: implantDisleri.filter((t) => !odontogram[t].crown),
    dogalKronVar: Object.values(odontogram).some((s) => s?.crown === 'delivered' && !s.implant),
  };
}

function kanalCoz(metin, b) {
  const rtYazili = /\brt\b|retreat/.test(metin);
  const rt = rtYazili || (!b.kanalAcik.length && b.kanalAcikRt.length > 0);
  const acik = rt ? b.kanalAcikRt : b.kanalAcik;
  const ek = rt ? ' (RT)' : '';
  const adim = /pansuman|ilac/.test(metin)
    ? 'Kanal İçi Pansuman / İlaç Değişimi'
    : /\bara\b/.test(metin)
    ? 'Kanal Ara Seansı'
    : /dol|bitim|bitir/.test(metin) || (acik.length && !/basla/.test(metin))
    ? 'Kanal Dolumu'
    : 'Kanal Başlangıcı';
  return { islem: adim + ek, disler: adim !== 'Kanal Başlangıcı' && acik.length === 1 ? acik : [] };
}

function asamaCoz({ asama: key, aile = '' }, metin, b) {
  const ipucu = MALZEME_IPUCLARI.find(([re]) => re.test(metin));
  // Numaralı ölçü implantındır; yalnız implantı olmayan ve hareketli protezi süren hastada onun ölçüsüdür
  const hareketliOlcu =
    aile === 'implant' &&
    /^olcu/.test(key) &&
    !b.implantDisleri.length &&
    !b.vakalar.some((v) => v.aile === 'implant') &&
    b.vakalar.some((v) => v.aile === 'hareketli');
  const istenenAile = hareketliOlcu ? 'hareketli' : aile || (/\bimp|abu?t?ment/.test(metin) || key === 'iyilesme' ? 'implant' : '');
  const malzemeli = new Set(b.vakalar.filter((v) => v.material).map((v) => v.id));
  let adaylar = b.vakalar
    // Yalnız başlığı takılmış implantın malzemesi belli değildir: yazılan malzeme, yoksa varsayılan
    .map((v) => (v.material ? v : { ...v, material: ipucu?.[2] || VARSAYILAN_IMPLANT_MALZEME }))
    .filter((v) => (istenenAile ? v.aile === istenenAile : v.aile !== 'hareketli' || !KRON_SOZU.test(metin)))
    .filter((v) => !ipucu || v.material === ipucu[1] || v.material === ipucu[2])
    .map((v) => {
      const preset = b.presetler.find((p) => p.id === v.id);
      const siradaki = preset?.siradakiKey || '';
      const hedef =
        key === 'siradaki' || (key === 'prova' && PROVA_ASAMALARI.has(siradaki)) ? siradaki : key;
      const ad = hedef === 'prova' ? '' : asamaIslemi(v.material, hedef);
      const sirada = Boolean(siradaki) && ad === asamaIslemi(v.material, siradaki);
      const tahmin = v.aile === 'implant' && istenenAile !== 'implant' && !(malzemeli.has(v.id) && sirada);
      return { islem: ad, sirada, disler: sirada ? preset.siradakiDisler : [], tahmin };
    })
    .filter((x) => x.islem);
  if (adaylar.some((x) => x.sirada)) adaylar = adaylar.filter((x) => x.sirada);
  if (adaylar.length === 1) return { islem: adaylar[0].islem, disler: adaylar[0].disler, tahmin: adaylar[0].tahmin };
  if (adaylar.length > 1 && key === 'iyilesme') return { islem: IYILESME_BASLIGI_ISLEM, disler: [] };
  if (adaylar.length > 1) return { neden: 'Hastanın birden fazla devam eden protezi var; hangisi olduğunu seçin.' };

  // Devam eden vaka yok: yalnız ne olduğu belli olan işte varsayılan malzeme kullanılır
  if (key === 'siradaki' || key === 'prova') return { neden: 'Hastanın devam eden protez kaydı bulunamadı.' };
  let material = '';
  if (ipucu && !(istenenAile === 'implant' || b.ustYapisizImplantlar.length)) material = ipucu[1];
  else if (istenenAile === 'implant' || (!istenenAile && b.ustYapisizImplantlar.length && !/kron|kuron|kaplama/.test(metin))) {
    material = ipucu?.[2] || VARSAYILAN_IMPLANT_MALZEME;
  } else if (istenenAile === 'sabit' || KRON_SOZU.test(metin)) material = VARSAYILAN_SABIT_MALZEME;
  const ad = material ? asamaIslemi(material, key) : '';
  if (!ad) return { neden: 'Hastanın devam eden protez kaydı bulunamadı.' };
  const implant = getMaterialDef(material).aile === 'implant';
  return {
    islem: ad,
    disler: implant && DISLERI_BELLI_ASAMALAR.has(key) ? b.ustYapisizImplantlar : [],
    varsayilanMalzeme: ipucu || key === 'iyilesme' ? '' : material,
    tahmin: implant && istenenAile !== 'implant',
  };
}

function resimantasyonCoz(metin, b) {
  const implantYazili = /\bimp|abu?t?ment/.test(metin);
  const teslimler = b.teslimEdilenler.filter((v) => !implantYazili || v.aile === 'implant');
  const aileSayisi = new Set(teslimler.map((v) => v.aile)).size;
  const ikiTur = 'Hastada hem implant üstü hem diş destekli kaplama var; hangisi olduğunu seçin.';
  if (aileSayisi > 1) return { neden: ikiTur };
  if (aileSayisi === 1) {
    return {
      islem: teslimler[0].aile === 'implant' ? IMPLANT_RESIMANTASYON_ISLEM : SABIT_PROTEZ_RESIMANTASYON_ISLEM,
      disler: teslimler.length === 1 ? teslimler[0].teeth : [],
    };
  }
  if (implantYazili) return { islem: IMPLANT_RESIMANTASYON_ISLEM };
  const implantKronu = b.implantDisleri.length > b.ustYapisizImplantlar.length;
  if (implantKronu && b.dogalKronVar) {
    return { neden: ikiTur };
  }
  return { islem: implantKronu ? IMPLANT_RESIMANTASYON_ISLEM : SABIT_PROTEZ_RESIMANTASYON_ISLEM };
}

/** "Simantasyon": bitmek üzere olan protezin teslimi, yoksa klinikte teslim edilmiş protezin resimantasyonu */
function simanteCoz(metin, b) {
  const bitmekUzere = b.presetler.some((p) => p.siradakiKey === 'dentin' || p.siradakiKey === 'teslim');
  if (bitmekUzere) return asamaCoz({ asama: 'teslim' }, metin, b);
  if (b.teslimEdilenler.length || /yapistir/.test(metin)) return resimantasyonCoz(metin, b);
  if (b.vakalar.length) return { neden: 'Hastanın protezi henüz simantasyon aşamasında görünmüyor.' };
  return asamaCoz({ asama: 'teslim' }, metin, b);
}

function parcaCoz(ham, b, tarife) {
  const birebir = katalogAdi(ham, tarife);
  if (birebir) return { islem: birebir };
  const metin = sade(ham);
  const kural = KURALLAR.find(([re]) => re.test(metin));
  const s = kural?.[1](metin, b);
  if (!s) return {};
  if (s.kanal) return kanalCoz(metin, b);
  if (s.asama) return asamaCoz(s, metin, b);
  if (s.resimantasyon) return resimantasyonCoz(metin, b);
  if (s.simante) return simanteCoz(metin, b);
  return s;
}

/**
 * MacroDental işlem metninin uygulamadaki karşılığı.
 * @param metin    randevudaki ham metin
 * @param records  hastanın kayıtları (protez malzemesi, açık kanal ve implant dişleri buradan bulunur)
 * @param tarih    randevu tarihi; bu tarihten önce teslim edilmiş protez "simantasyon"da resimantasyon sayılır
 * @returns { islem, disler, adet, digerleri, varsayilanMalzeme, neden, tahmin }
 *   islem boşsa eşleşme yoktur · digerleri: metinde geçen öteki işlemler · neden: seçilememe açıklaması
 *   tahmin: metin implant demiyor ve süren implant protezinin sıradaki işi de değil; implant olduğu varsayıldı
 */
export function macrodentalIslemOner(metin, { records = [], tarife = [], tarih = '' } = {}) {
  const ham = String(metin || '').trim();
  const bos = { islem: '', disler: [], adet: 0, digerleri: [], varsayilanMalzeme: '', neden: '' };
  if (!ham || trKey(ham) === 'randevu') return { ...bos, neden: "MacroDental'de işlem yazılmamış." };
  const birebir = katalogAdi(ham, tarife);
  if (birebir) return { ...bos, islem: birebir };

  const b = hastaBaglami(records, tarih);
  const parcalar = ham
    .replace(/(post)\s+(dolgu)/i, '$1 + $2')
    .split(/\s*[+&,;]\s*|\s+-\s+|\s+ve\s+/i)
    .filter(Boolean);
  const sonuclar = parcalar.map((p) => ({ ...parcaCoz(p, b, tarife), ham: p }));
  const bulunan = sonuclar.filter((s) => s.islem);
  // "Kontrol filmi + iyileşme başlığı": asıl iş muayene / kontrol değil, öteki işlemdir
  const asil = bulunan.find((s) => !s.zayif) || bulunan[0];
  if (!asil) return { ...bos, neden: sonuclar.find((s) => s.neden)?.neden || 'Bu metin bir işlemle eşleşmedi.' };

  const adet = Number(sade(asil.ham).match(/\b(\d{1,2}) ?(?:uye|adet|tane)\b/)?.[1]) || 0;
  const disler = asil.disler || [];
  return {
    ...bos,
    islem: asil.islem,
    adet,
    // Yazılan sayı bulunan dişlerle tutmuyorsa diş seçimi kullanıcıya kalır
    disler: adet && adet !== disler.length ? [] : disler,
    digerleri: [
      ...new Set(sonuclar.filter((s) => s !== asil && s.islem !== asil.islem).map((s) => s.islem || s.ham)),
    ],
    varsayilanMalzeme: asil.varsayilanMalzeme || '',
    ...(asil.tahmin ? { tahmin: true } : {}),
  };
}
