// Cerrahi takibi: ameliyat, dikiş alma, aylık kontrol, iyileşme süresi ve üst yapıya geçiş.
// Saf modüldür (veritabanı / React bağımlılığı yoktur).
//
// Takip, işlem kayıtlarından türetilir: bir kayıt silinir / düzeltilirse takip de düzelir.
// Cerrahi kartı yalnızca kayıtlardan bilinemeyenleri tutar (ameliyat öncesi aşama, plan, elle verilen tarih).
import { aralikEkle, gunEkle, gunFarki, randevuluSirala, randevuSirala } from './orto.js';
import { kontrolZinciri } from './implantKontrol.js';
import { detectProcedureMeta, isIyilesmeBasligi, isPrimsizCerrahi, IYILESME_BASLIGI_ISLEM } from './procedureCatalog.js';
import { formatDateTR, isImplantPlacementProcedure, parseNoteMetadata, parseRecordTeeth } from './utils.js';

export { gunEkle };
export const CERRAHI_KATEGORI = 'Cerrahi & İmplantoloji';
export const CERRAHI_UZMANLIK = 'Ağız, Diş ve Çene Cerrahisi';

export const CERRAHI_ISLEM = {
  implant: 'İmplant Yerleştirme',
  immediat: 'İmmediat İmplant Yerleştirme',
  greft: 'Kemik Grefti',
  membran: 'Kemik Grefti ve Membran', // eski birleşik işlem; yeni kayıtlarda greft ve membran ayrı girilir
  tekMembran: 'Membran',
  kapaliSinus: 'Kapalı Sinüs Lifting',
  acikSinus: 'Açık Sinüs Lifting',
  sokum: 'İmplant Sökümü',
  baslik: IYILESME_BASLIGI_ISLEM,
  dikisAlma: 'Alveolit Pansumanı / Sütür Alımı',
  kontrol: 'Kontrol Muayenesi',
  muayene: 'İlk Muayene & Teşhis',
};

/** Ameliyat penceresinde implanta ek seçilebilen işlemler (hepsi katalogda vardır). */
export const CERRAHI_EK_ISLEMLER = [
  CERRAHI_ISLEM.greft,
  CERRAHI_ISLEM.tekMembran,
  CERRAHI_ISLEM.membran,
  CERRAHI_ISLEM.kapaliSinus,
  CERRAHI_ISLEM.acikSinus,
  CERRAHI_ISLEM.sokum,
  'Gömülü Diş Çekimi (Mukoza Retansiyonlu)',
  'Gömülü Diş Çekimi (Kemik Retansiyonlu)',
  'Apikal Rezeksiyon',
  'Kist Enükleasyonu',
  'Alveoloplasti / Kemik Düzeltme',
  'Frenektomi',
];

const trLower = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
const kume = (list) => new Set(list.map(trLower));
const GREFT = kume([
  CERRAHI_ISLEM.greft,
  CERRAHI_ISLEM.tekMembran,
  CERRAHI_ISLEM.membran,
  CERRAHI_ISLEM.kapaliSinus,
  CERRAHI_ISLEM.acikSinus,
]);
const AMELIYAT = kume([CERRAHI_ISLEM.implant, CERRAHI_ISLEM.immediat, ...CERRAHI_EK_ISLEMLER]);
// Bunlarda dikiş atıldığı varsayılır. Çekim, gömülü çekim ve frenektomide ancak "Sütür Atma" girildiyse takip edilir.
const DIKISLI = kume([
  CERRAHI_ISLEM.implant,
  CERRAHI_ISLEM.immediat,
  CERRAHI_ISLEM.greft,
  CERRAHI_ISLEM.tekMembran,
  CERRAHI_ISLEM.membran,
  CERRAHI_ISLEM.kapaliSinus,
  CERRAHI_ISLEM.acikSinus,
  CERRAHI_ISLEM.sokum,
  'Apikal Rezeksiyon',
  'Kist Enükleasyonu',
  'Alveoloplasti / Kemik Düzeltme',
]);

export const SUTUR_ISLEM = 'Sütür Atma';
/** Başlık takılı implantta ilk protez adımı; malzemesi belli değilse varsayılan */
export const ILK_OLCU_ISLEM = 'İmplant Üstü Porselen — Ölçü Postu ile Ölçü (1. Ölçü)';
export const isSutur = (islem) => trLower(islem) === trLower(SUTUR_ISLEM);
/** "Dikiş atıldı mı?" sorusuna Hayır denince işlemin notuna yazılır; dikiş hatırlatması çıkmaz */
export const DIKIS_ATILMADI = 'Dikiş atılmadı';
const dikisAtilmadi = (r) => trLower(r.not).includes(trLower(DIKIS_ATILMADI));
/** Kaydedilirken "Dikiş atıldı mı?" sorulan işlemler: implant, immediat implant, iyileşme başlığı */
export const dikisSorulur = (islem) => isImplantPlacementProcedure(islem) || isIyilesmeBasligi(islem);
/** Kaydedilirken "İyileşme başlığı takıldı mı?" sorulan işlemler: implant, immediat implant */
export const baslikSorulur = (islem) => isImplantPlacementProcedure(islem);

export const CEKIM_ISLEM = 'Çekim';
/** Doktor hesabında "Başka hekim çekti" yanıtı: o hekim adına kayıt açılamaz */
export const BASKA_HEKIM = 'baska';
export const isCekim = (islem) => trLower(islem).includes('çekim');
/** Kaydedilirken "Çekimi kim yaptı?" sorulan işlem: immediat implant */
export const cekimSorulur = (islem) => trLower(islem) === trLower(CERRAHI_ISLEM.immediat);
/** Dişlerden klinikte çekimi henüz kaydedilmemiş olanlar (bir diş bir kez çekilir; ikinci kayıt ikinci prim olurdu) */
export function cekimiKayitsizDisler(records, disNo) {
  const kayitli = new Set(
    (records || [])
      .filter((r) => {
        const meta = parseNoteMetadata(r.not);
        return isCekim(r.islem) && !meta.isAnamnez && !meta.revisedTo;
      })
      .flatMap((r) => parseRecordTeeth(r.disNo))
  );
  return parseRecordTeeth(disNo).filter((d) => !kayitli.has(d));
}

export const isCerrahiAmeliyat = (islem) => AMELIYAT.has(trLower(islem));
export const isGreftIslemi = (islem) => GREFT.has(trLower(islem));
export const isCerrahUzmanlik = (uzmanlik) => trLower(uzmanlik) === trLower(CERRAHI_UZMANLIK);
/** "Geldi" denince cerrahi ameliyat penceresinin açılacağı randevular */
export const isAmeliyatRandevusu = (islem) => isImplantPlacementProcedure(islem) || isGreftIslemi(islem) || trLower(islem) === trLower(CERRAHI_ISLEM.sokum);

export const CERRAHI_ASAMALAR = [
  { id: 'muayene', label: 'Muayene Olacak', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  { id: 'tomo', label: 'Tomo Bekliyor', cls: 'bg-amber-50 text-amber-900 border-amber-200' },
  { id: 'karar', label: 'Karar / Ücret Bekliyor', cls: 'bg-orange-50 text-orange-900 border-orange-200' },
  { id: 'hazir', label: 'Ameliyat Bekliyor', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
  { id: 'takip', label: 'Ameliyat Oldu', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  { id: 'bitti', label: 'Tamamlandı', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  { id: 'birakti', label: 'Vazgeçti', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
];
export const AMELIYAT_ONCESI = ['muayene', 'tomo', 'karar', 'hazir'];
export const cerrahiAsama = (id) => CERRAHI_ASAMALAR.find((a) => a.id === id) || CERRAHI_ASAMALAR[0];

export const GOREV_TURLERI = {
  dikis: 'Dikiş Alımı',
  kontrol: 'Aylık Kontrol',
  ust_yapi: 'Üst Yapı Zamanı',
  implant: 'İmplant Zamanı (Greft Sonrası)',
};

const DIKIS_MIN = 7;
const DIKIS_MAX = 10;
const DIKIS_HABER = 2; // dikiş gününden kaç gün önce listeye girer
export const PANSUMAN_GUN = 5; // daha erken yapılan pansuman dikiş alma sayılmaz (aynı işlem adı kullanılıyor)
const DIKIS_UNUTULDU = 30; // kaydı girilmemiş eski dikişler listeyi doldurmasın
const UST_YAPI_HABER = 7;
/** Bu kadar günden eski ameliyatta "bilgilendirme verilmedi" uyarısı çıkmaz */
export const BILGI_GUN = 14;
/** Köprüyle otomatik gönderilen bilgilendirme formunun WhatsApp kaydındaki türü */
export const CERRAHI_BILGI_TUR = 'cerrahi_bilgi';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Sadece implant: en az 3 ay. Greft / membran / sinüs lifting varsa 6 ay. */
export function iyilesmeSuresi(tarih, greftli) {
  const bitis = aralikEkle(tarih, greftli ? '6a' : '3a');
  return { min: bitis, hedef: bitis };
}

/** Yalnızca diş numaraları; "Üst Çene" gibi bölge yazılmışsa diş diş bilinmiyor demektir. */
const disler = (disNo) => (/çene|bölge/i.test(String(disNo || '')) ? [] : parseRecordTeeth(disNo));
/** İmplant satırlarının (implantlar.dis_no) anahtarı: diş diş, diş belli değilse kayıttaki metin */
export const implantDisleri = (disNo) => {
  const d = [...new Set(disler(disNo).map(String))];
  return d.length ? d : [String(disNo || '').trim()];
};
/** Başlık sorusunun yanıtından ({ answer, haric }) başlık takılan dişler */
export const baslikTakilanDisler = (disNo, baslik) =>
  baslik?.answer === 'Evet' ? implantDisleri(disNo).filter((d) => !(baslik.haric || []).includes(d)) : [];
/**
 * Kayıtlı başlıklardan sorunun yanıtı (kayıt düzenlenirken). kayitli: başlık takılı dişler, okunamadıysa undefined.
 * Kayda düzenlemede eklenen diş, yeni kayıttaki gibi "Evet"e dahildir; başlıklı diş kalmadıysa yanıt "Hayır"dır.
 */
export function baslikYaniti(kayitli, eskiDisNo, disNo = eskiDisNo) {
  if (!kayitli) return { answer: '', haric: [] };
  const evet = { answer: 'Evet', haric: implantDisleri(eskiDisNo).filter((d) => !kayitli.includes(d)) };
  const takili = implantDisleri(eskiDisNo).some((d) => kayitli.includes(d)) && baslikTakilanDisler(disNo, evet).length > 0;
  return takili ? evet : { answer: 'Hayır', haric: [] };
}
const kesisir = (a, b) => a.length === 0 || b.length === 0 || a.some((d) => b.includes(d));
const tarihAzalan = (a, b) => b.tarih.localeCompare(a.tarih);

/** İmplant takibini bıraktırabilen randevu: ölçü ve sonrası ya da iyileşme başlığı. takip: serbest yazılmış adın anlamı */
export const takibiBirakan = (a) => isImplantUstuSonrasi((a.takip || a).islem) || isIyilesmeBasligi((a.takip || a).islem);
/** İyileşme başlığından sonraki protez aşaması randevusu mu (serbest yazılmış olabilir) */
export const isProtezAsamasiRandevusu = (a) => isImplantUstuSonrasi((a.takip || a).islem);
const randevuDisleri = (a) => disler((a.takip || a).disNo);

/** Bir hastanın kartı + kayıtlarından güncel cerrahi durumu */
/**
 * Ameliyatın bilgilendirme formu: elle verildiyse (elden / WhatsApp) o kayıt,
 * yoksa köprünün WhatsApp kaydı esas alınır.
 *   teslim: verildi · sirada: köprü gönderecek · hata: otomatik gönderilemedi · yok: verilmedi
 */
export function bilgiDurumu(tarih, bilgiler = [], loglar = []) {
  const elle = bilgiler.find((b) => b.ameliyatTarihi === tarih);
  if (elle) return { durum: 'teslim', yontem: elle.yontem, tarih: elle.teslimTarihi || '' };
  const ilgili = loglar.filter((l) => l.tarih === tarih).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const gonderilen = ilgili.find((l) => l.durum === 'gonderildi');
  if (gonderilen) return { durum: 'teslim', yontem: 'otomatik', zaman: gonderilen.zaman || gonderilen.createdAt };
  const aktif = ilgili.find((l) => l.durum === 'bekliyor' || l.durum === 'gonderiliyor');
  if (aktif) return { durum: 'sirada', logId: aktif.id, gonderiliyor: aktif.durum === 'gonderiliyor' };
  if (ilgili.length) return { durum: 'hata', hata: ilgili[0].hata || '', logDurum: ilgili[0].durum };
  return { durum: 'yok' };
}

export function hesaplaCerrahiDurum({
  hasta,
  kart = null,
  records = [],
  olculer = [],
  appointments = [],
  bilgiler = [],
  bilgiLoglari = [],
  bilgiTakibi = false,
  filmler = [],
  kararHazir = false,
  todayIso,
}) {
  // Anamnez / tarihi belirsiz kayıtlarda tarih alanı "Belirsiz" olabilir: bunlar tarihsiz ('') tutulur
  const tumKayitlar = records
    .map((r) => ({ ...r, ad: trLower(r.islem), meta: parseNoteMetadata(r.not), dis: disler(r.disNo) }))
    .map((r) => (ISO.test(r.tarih || '') || !(r.meta.isAnamnez || r.meta.isTarihBelirsiz) ? r : { ...r, tarih: '' }))
    .filter(
      (r) =>
        (ISO.test(r.tarih || '') && r.tarih <= todayIso) ||
        (r.tarih === '' && (r.meta.isAnamnez || r.meta.isTarihBelirsiz))
    );
  const kayitlar = tumKayitlar.filter((r) => !r.meta.isAnamnez && !r.meta.isTarihBelirsiz);

  const ameliyatKayitlari = kayitlar.filter((r) => AMELIYAT.has(r.ad));
  const yerlestirme = kayitlar.filter((r) => isImplantPlacementProcedure(r.islem));
  // İmplant yerleştirildikten sonraki adımlar: iyileşme başlığı ve implant üstü protez işlemleri
  const ustYapilar = kayitlar.filter((r) => isImplantSonrasi(r.ad));
  const basliklar = ustYapilar.filter((r) => r.ad.includes('iyileşme başlığı'));
  const tumUstYapilar = tumKayitlar.filter((r) => isImplantSonrasi(r.ad));
  // İmplantla aynı gün aynı dişe takılan başlık ameliyatın parçasıdır: iyileşme beklenir, üst yapıya geçilmiş sayılmaz.
  // Normalde ameliyat penceresindeki kutuyla (olculer.baslik) girilir; ayrı işlem olarak girilmişse de öyle okunur.
  const ameliyattaTakilan = (b, dis) =>
    b.ad.includes('iyileşme başlığı') && yerlestirme.some((y) => y.tarih === b.tarih && y.dis.includes(dis) && b.dis.includes(dis));
  // Dişe daha önce protez işlemi girildiyse (ör. protez abutment ile çıktı, diş eti kapandı) başlık yeniden açılmıştır:
  // ameliyat sonrası takip değildir, hastayı cerrahi listesine almaz. Anamnez / tarihi belirsiz protez de sayılır.
  const yenidenAcilis = (b) =>
    tumUstYapilar.some(
      (u) => u !== b && (!u.tarih || u.tarih <= b.tarih) && !u.ad.includes('iyileşme başlığı') && kesisir(u.dis, b.dis)
    );
  const alimlar = kayitlar.filter((r) => r.ad.startsWith('alveolit pansumanı')).map((r) => r.tarih);
  const kontroller = kayitlar.filter((r) => r.ad === trLower(CERRAHI_ISLEM.kontrol)).map((r) => r.tarih);
  const suturler = kayitlar.filter((r) => r.ad.startsWith('sütür atma'));
  const suturGunleri = new Set(suturler.map((r) => r.tarih));

  // Takipten çıkarılan hastada ancak o günden sonraki ameliyatlar yeni takip başlatır
  const kapanis = kart && ['bitti', 'birakti'].includes(kart.asama) ? kart.asamaTarihi || '' : '';
  const acik = (tarih) => !kapanis || tarih > kapanis;

  const olcuByKey = new Map(olculer.map((o) => [`${o.kayitId}|${o.disNo}`, o]));
  // Anamnez / tarihi belirsiz implantlar (başka yerde ya da sistem öncesi yapılmış) yalnızca ölçü girmek için
  // listelenir: ameliyat, görev ve hatırlatma oluşturmaz. Tarihleri kaydın giriliş tarihidir.
  const eskiYerlestirme = tumKayitlar.filter(
    (r) => isImplantPlacementProcedure(r.islem) && (r.meta.isAnamnez || r.meta.isTarihBelirsiz)
  );
  const tumSokumler = tumKayitlar.filter((r) => r.ad === trLower(CERRAHI_ISLEM.sokum));
  const implantlar = [...yerlestirme, ...eskiYerlestirme]
    .flatMap((r) => {
      const eski = r.meta.isAnamnez || r.meta.isTarihBelirsiz;
      const sonra = (eski ? tumUstYapilar : ustYapilar)
        .filter((u) => eski || u.tarih >= r.tarih)
        .sort((a, b) => a.tarih.localeCompare(b.tarih)); // tarihsiz (anamnez) kayıtlar en eskidir
      // Tarihi bilinmeyen (anamnez) söküm her implantı kapatır; tarihli söküm yalnızca kendinden önceki implantı
      const sokuldu = (d) =>
        tumSokumler.some(
          (s) =>
            (eski || s.meta.isAnamnez || s.meta.isTarihBelirsiz || s.tarih > r.tarih) && kesisir(s.dis, d ? [d] : [])
        );
      // Dişin son protez işlemi: teslim / resimantasyon → takıldı, desimantasyon → çıktı, diğerleri → devam ediyor
      const ustYapilari = (d) => sonra.filter((u) => kesisir(u.dis, d ? [d] : []) && !ameliyattaTakilan(u, d));
      const protezDurumu = (d) => {
        const son = ustYapilari(d).at(-1);
        if (!son) return '';
        if (son.ad.includes('desimantasyon')) return 'cikti';
        if (son.ad.includes('teslim') || son.ad.includes('resimantasyon')) return 'takildi';
        // Anamnezde aşamasız girilen protez ("İmplant Üstü Porselen") ağızda olan protezdir
        if ((son.meta.isAnamnez || son.meta.isTarihBelirsiz) && !son.ad.includes(' — ')) return 'takildi';
        return 'devam';
      };
      // Dişin iyileşme takibi hangi gün bitti (üst yapıya geçildi ya da söküldü); sürüyorsa ''
      const takipSonu = (d) =>
        [...ustYapilari(d), ...tumSokumler.filter((s) => s.tarih > r.tarih && kesisir(s.dis, d ? [d] : []))]
          .map((u) => u.tarih)
          .sort()[0] || '';
      const satir = (d) => {
        const o = olcuByKey.get(`${r.id}|${d || r.disNo}`);
        const baslikKaydi = !eski && sonra.some((u) => u.tarih === r.tarih && ameliyattaTakilan(u, d));
        return {
          kayitId: r.id,
          tarih: r.tarih,
          tarihBelirsiz: r.meta.isTarihBelirsiz,
          dis: d ? String(d) : r.disNo || '',
          immediat: r.ad === trLower(CERRAHI_ISLEM.immediat),
          eski,
          marka: o?.marka || r.meta.implantBrand || '',
          cap: o?.cap ?? null,
          boy: o?.boy ?? null,
          ref: o?.ref || '',
          lot: o?.lot || '',
          olcuEksik: !(o?.marka || r.meta.implantBrand) || !o?.cap || !o?.boy,
          baslik: Boolean(o?.baslik) || baslikKaydi, // iyileşme başlığı ameliyatta takıldı
          baslikKaydi,
          ustYapida: ustYapilari(d).length > 0,
          takipSonu: takipSonu(d),
          protez: protezDurumu(d),
          sokuldu: sokuldu(d),
        };
      };
      return r.dis.length ? r.dis.map(satir) : [satir(0)];
    })
    .sort((a, b) => a.eski - b.eski || tarihAzalan(a, b) || a.dis.localeCompare(b.dis));

  // Aynı gün yapılanlar tek ameliyattır
  const ameliyatlar = [...new Set(ameliyatKayitlari.map((r) => r.tarih))]
    .map((tarih) => {
      const gun = ameliyatKayitlari.filter((r) => r.tarih === tarih);
      return {
        tarih,
        doktorId: gun.find((r) => r.doktorId)?.doktorId || '',
        islemler: gun.map((r) => ({ id: r.id, islem: r.islem, disNo: r.disNo || '', not: r.meta.cleanNote })),
        implantlar: implantlar.filter((i) => i.tarih === tarih && !i.eski),
        dikisYok: !suturGunleri.has(tarih) && gun.some(dikisAtilmadi),
        bilgi: bilgiTakibi ? bilgiDurumu(tarih, bilgiler, bilgiLoglari) : null,
      };
    })
    .sort(tarihAzalan);

  const planliTumu = appointments.filter((a) => a.durum === 'Planlandı' && a.tarih >= todayIso).sort(randevuSirala);
  // İyileşme başlığından sonraki protez aşaması randevuları (1. ölçü, prova, teslim vb.) cerrahi randevusu değildir
  const planli = planliTumu.filter((a) => !isProtezAsamasiRandevusu(a));

  const gorevler = [];
  const ekle = ({ birakan = null, bekleyenDis, ...g }) => {
    const kalanGun = gunFarki(todayIso, g.tarih);
    const sonGun = gunFarki(todayIso, g.son);
    // Aylar sonraki başka bir randevu, bugün alınması gereken dikişi "randevulu" göstermemeli
    const sinir = gunEkle(g.son > todayIso ? g.son : todayIso, g.tur === 'dikis' ? 7 : 45);
    gorevler.push({
      ...g,
      kalanGun,
      gecikmeGun: Math.max(0, -sonGun),
      durum: kalanGun > g.haber ? 'bekliyor' : kalanGun > 0 ? 'yaklasan' : sonGun >= 0 ? 'zamani' : 'gecmis',
      birakildi: Boolean(birakan),
      // Dikişli başlıkta ölçü randevusunda dikiş de alınır. Yalnızca başka dişe ait ölçü / başlık randevusu bu işin
      // randevusu değildir. Takibi bırakan randevu ne kadar ileride olursa olsun işin randevusudur.
      randevu:
        birakan ||
        (g.olcuRandevusu ? planliTumu : planli).find(
          (a) =>
            a.tarih <= sinir &&
            (g.tur === 'dikis' || !takibiBirakan(a) || kesisir(randevuDisleri(a), disler(bekleyenDis ?? g.dis)))
        ) ||
        null,
    });
  };

  // Dikiş: 7-10 gün, dikiş alımı işlenince kapanır.
  const dikisTarihleri = new Map();
  const sonradanTakilan = basliklar
    .map((r) => ({ ...r, dis: r.dis.filter((d) => !ameliyattaTakilan(r, d)), disli: r.dis.length > 0 }))
    .filter((r) => r.dis.length > 0 || !r.disli);
  [...kayitlar.filter((r) => DIKISLI.has(r.ad) && !dikisAtilmadi(r)), ...suturler].forEach((r) => {
    const dis = dikisTarihleri.get(r.tarih) || new Set();
    r.dis.forEach((d) => dis.add(d));
    dikisTarihleri.set(r.tarih, dis);
  });
  dikisTarihleri.forEach((disSet, tarih) => {
    const dis = [...disSet];
    const baslikliDikis = sonradanTakilan.some((b) => b.tarih === tarih);
    if (!acik(tarih) || gunFarki(tarih, todayIso) > DIKIS_UNUTULDU) return;
    if (alimlar.some((a) => gunFarki(tarih, a) >= PANSUMAN_GUN)) return;
    // Ölçü / prova için gelen hastanın dikişi de alınmıştır
    if (
      baslikliDikis &&
      ustYapilar.some((u) => !basliklar.includes(u) && gunFarki(tarih, u.tarih) >= PANSUMAN_GUN && kesisir(u.dis, dis))
    )
      return;
    ekle({
      tur: 'dikis',
      kaynak: tarih,
      olcuRandevusu: baslikliDikis,
      dis: dis.join(', '),
      tarih: gunEkle(tarih, DIKIS_MIN),
      son: gunEkle(tarih, DIKIS_MAX),
      haber: DIKIS_HABER,
    });
  });

  // Protez sekmesine geçen işler: başlığı takılmış, dikişi kalmamış ve henüz protez adımı girilmemiş dişler.
  // Dikişi alınmamış başlık cerrahide "Dikiş Alımı" olarak bekler. Cerrahi görevi değildir.
  const protezIsleri = [];
  const dikisBekliyor = (r) =>
    gorevler.some((g) => g.tur === 'dikis' && g.kaynak >= r.tarih && kesisir(disler(g.dis), r.dis));
  const baslikIsleri = new Map();
  sonradanTakilan
    .filter(
      (r) =>
        acik(r.tarih) &&
        !dikisBekliyor(r) &&
        !ustYapilar.some((u) => u.tarih > r.tarih && !basliklar.includes(u) && kesisir(u.dis, r.dis)) &&
        !kayitlar.some((s) => s.ad === trLower(CERRAHI_ISLEM.sokum) && s.tarih >= r.tarih && kesisir(s.dis, r.dis))
    )
    .forEach((r) => {
      const yeniden = yenidenAcilis(r);
      const key = `${r.tarih}|${yeniden}`;
      const is = baslikIsleri.get(key) || { tarih: r.tarih, yeniden, dis: new Set() };
      r.dis.forEach((d) => is.dis.add(d));
      baslikIsleri.set(key, is);
    });
  baslikIsleri.forEach((is) => protezIsleri.push({ tur: 'baslik', ...is, dis: [...is.dis] }));

  // Anamnez / tarihi belirsiz girilen başlık: dişe protez işlemi girilmemişse ölçü zamanı gelmiş sayılır.
  // Dişte başka protez kaydı (eski ya da yeni, anamnez dahil) veya söküm varsa beklenmez.
  const eskiBaslikDisleri = new Set();
  let eskiBaslikVar = false;
  tumKayitlar
    .filter((r) => (r.meta.isAnamnez || r.meta.isTarihBelirsiz) && r.ad.includes('iyileşme başlığı'))
    .filter((r) => acik(r.tarih))
    .forEach((r) => {
      const protezli = (d) =>
        tumKayitlar.some(
          (u) =>
            ((u.ad.startsWith('implant üstü') && !u.ad.includes('iyileşme başlığı')) || u.ad === trLower(CERRAHI_ISLEM.sokum)) &&
            kesisir(u.dis, d)
        );
      const dis = r.dis.filter((d) => !protezli([d]));
      if (r.dis.length ? dis.length === 0 : protezli([])) return;
      eskiBaslikVar = true;
      dis.forEach((d) => eskiBaslikDisleri.add(d));
    });
  if (eskiBaslikVar) {
    protezIsleri.push({ tur: 'baslik', tarih: '', yeniden: false, dis: [...eskiBaslikDisleri] });
  }

  // Üst yapı: implantın üstüne protez işlemi girilene ya da implant sökülene kadar beklenir
  const elleUstYapi = ISO.test(kart?.ustYapiTarihi || '') ? kart.ustYapiTarihi : '';
  const disKumesi = (i) => (i.dis ? disler(i.dis) : []);
  const greftliMi = (i) =>
    kayitlar.some((g) => g.tarih === i.tarih && GREFT.has(g.ad) && kesisir(g.dis, disKumesi(i)));
  // Planlanmış ölçü (ve sonraki protez adımları) ya da başlıksız implantta başlık randevusu takibi bıraktırır.
  // Randevu silinir, iptal edilir ya da günü işlemsiz geçerse listede kalmaz ve takip kendiliğinden geri başlar.
  const birakanRandevu = (i) =>
    planliTumu.find(
      (a) =>
        (isProtezAsamasiRandevusu(a) || (!i.baslik && takibiBirakan(a))) && kesisir(randevuDisleri(a), disKumesi(i))
    ) || null;
  const bekleyenGruplar = new Map();
  yerlestirme.forEach((r) => {
    if (!acik(r.tarih)) return;
    implantlar
      .filter((i) => i.kayitId === r.id && !i.ustYapida && !i.sokuldu)
      .forEach((i) => {
        const greftli = greftliMi(i);
        const birakan = birakanRandevu(i);
        const key = `${r.tarih}|${greftli}|${birakan?.id || ''}`;
        const grup = bekleyenGruplar.get(key) || { tarih: r.tarih, greftli, birakan, dis: [], basliksiz: [], baslikli: false };
        if (i.dis) grup.dis.push(i.dis);
        if (!i.baslik) grup.basliksiz.push(i.dis);
        grup.baslikli = grup.baslikli || i.baslik;
        bekleyenGruplar.set(key, grup);
      });
  });
  const iyilesenler = [...bekleyenGruplar.values()].map((g) => ({ ...g, tur: 'ust_yapi' }));

  // Yalnızca greft yapıldıysa beklenen adım implanttır
  kayitlar
    .filter(
      (r) =>
        GREFT.has(r.ad) &&
        acik(r.tarih) &&
        !yerlestirme.some((y) => y.tarih >= r.tarih && (y.tarih === r.tarih || kesisir(y.dis, r.dis))) &&
        // Dişte önceden yapılmış (anamnez) implant varsa greft sonrası implant beklenmez
        !eskiYerlestirme.some((y) => kesisir(y.dis, r.dis)) &&
        !ustYapilar.some((u) => u.tarih > r.tarih && kesisir(u.dis, r.dis))
    )
    .forEach((r) => {
      const var_ = iyilesenler.find((g) => g.tur === 'implant' && g.tarih === r.tarih);
      if (var_) var_.dis.push(...r.dis.map(String).filter((d) => !var_.dis.includes(d)));
      else iyilesenler.push({ tur: 'implant', tarih: r.tarih, greftli: true, dis: r.dis.map(String) });
    });

  const iyilesmeBitisi = (g) => {
    const elle = elleUstYapi && g.tarih <= (kart.ustYapiBaz || '') ? elleUstYapi : '';
    return { elle: Boolean(elle), ...(elle ? { min: elle, hedef: elle } : iyilesmeSuresi(g.tarih, g.greftli)) };
  };
  iyilesenler.forEach((g) => {
    const sure = iyilesmeBitisi(g);
    ekle({
      tur: g.tur,
      kaynak: g.tarih,
      dis: g.dis.join(', '),
      // Başlığı ameliyatta takılan implantta açma yapılmaz, süre dolunca doğrudan ölçü alınır
      baslikli: Boolean(g.baslikli),
      basliksizDis: (g.basliksiz || []).filter(Boolean).join(', '),
      hepsiBaslikli: Boolean(g.baslikli) && g.basliksiz.length === 0,
      olcuRandevusu: Boolean(g.baslikli),
      greftli: g.greftli,
      elle: sure.elle,
      birakan: g.birakan || null,
      tarih: sure.min,
      hedef: sure.hedef,
      son: gunEkle(sure.hedef, 30),
      haber: UST_YAPI_HABER,
    });
  });

  // Aylık kontrol: ameliyattan sonra, bekleyen son implantın süresi dolana kadar ayda bir. Film gelince kapanır.
  // Beklenen implant kalmadıysa son ameliyatın filmleri yine gösterilir, ama kontrol beklenmez.
  const surenler = iyilesenler.filter((g) => !g.birakan);
  const sonYerlestirme = yerlestirme.map((r) => r.tarih).sort().pop() || '';
  const izlenen = iyilesenler.length
    ? iyilesenler
    : implantlar
        .filter((i) => !i.eski && i.tarih === sonYerlestirme)
        .map((i) => ({ tarih: i.tarih, greftli: greftliMi(i), dis: disKumesi(i) }));
  let kontrolFilmleri = null;
  if (izlenen.length > 0) {
    const esas = surenler.length ? surenler : izlenen;
    // Beklenenlerle aynı anda iyileşmiş, takibi biten implantlar: o dönemin filmleri ve kontrolleri şeritte kalır
    const birlikte = [];
    const gunler = izlenen.map((g) => g.tarih);
    for (let yeni = null; !yeni || yeni.length; ) {
      yeni = implantlar.filter(
        (i) => !i.eski && acik(i.tarih) && !birlikte.includes(i) && gunler.some((t) => i.tarih <= t && i.takipSonu > t)
      );
      birlikte.push(...yeni);
      gunler.push(...yeni.map((i) => i.tarih));
    }
    const ameliyatGunleri = [...new Set(gunler)].sort();
    // Dişi bilinmeyen implant varsa hiçbir periapikal "başka dişin" sayılmaz
    const disListeleri = izlenen.map((g) => disler(g.dis.join(', ')));
    const izlenenDisler = disListeleri.some((d) => d.length === 0) ? [] : [...new Set(disListeleri.flat())];
    const elleTarih = ISO.test(kart?.sonrakiKontrol || '') ? kart.sonrakiKontrol : '';
    const elleBaz = kart?.sonrakiKontrolBaz || '';
    const sureler = esas.map(iyilesmeBitisi);
    const bitis = sureler.map((s) => s.hedef).sort().pop();
    const girdi = {
      ameliyatlar: ameliyatGunleri,
      bitis,
      disler: izlenenDisler,
      gecmisDisler: birlikte.map((i) => ({ dis: disKumesi(i), son: i.takipSonu })),
      filmler,
      kayitlar: kontroller,
      elleTarih,
      elleBaz,
      todayIso,
    };
    const zincir = kontrolZinciri(girdi);
    const baz = [ameliyatGunleri.at(-1), zincir.sonKontrol].sort().pop();
    const elle = Boolean(elleTarih) && baz <= elleBaz;
    kontrolFilmleri = {
      ...zincir,
      girdi, // kontrol günü elle değişirken geçmişi sabitlemek için (sabitlenecekKararlar)
      siradaki: surenler.length ? zincir.siradaki : '',
      elle,
      filmEksik: surenler.length > 0 && zincir.filmEksik,
      ameliyatTarihi: ameliyatGunleri[0],
      disler: izlenenDisler,
      greftli: esas.some((g) => g.greftli),
      bitis,
      olaganSure: sureler.some((s) => !s.elle && s.hedef === bitis), // süre sonu elle verilmedi
      birakildi: iyilesenler.length > 0 && surenler.length === 0,
      kararHazir,
    };
    if (kontrolFilmleri.siradaki && !gorevler.some((g) => g.tur === 'dikis')) {
      ekle({
        tur: 'kontrol',
        kaynak: baz,
        dis: '',
        bekleyenDis: surenler.some((g) => g.dis.length === 0) ? '' : surenler.flatMap((g) => g.dis).join(', '),
        elle,
        tarih: zincir.siradaki,
        son: zincir.siradaki,
        haber: 3,
      });
    }
  }

  // Bütün dişlerinde başlık ameliyatta takılmış implantın süresi dolunca doğrudan ölçü alınır: iş proteze geçer
  for (let i = gorevler.length - 1; i >= 0; i -= 1) {
    const g = gorevler[i];
    if (g.tur !== 'ust_yapi' || !g.hepsiBaslikli || g.hedef > todayIso) continue;
    gorevler.splice(i, 1);
    protezIsleri.push({ tur: 'ust_yapi', tarih: g.hedef, yeniden: false, dis: disler(g.dis) });
  }

  const SIRA = { gecmis: 0, zamani: 1, yaklasan: 2, bekliyor: 3 };
  gorevler.sort((a, b) => SIRA[a.durum] - SIRA[b.durum] || a.tarih.localeCompare(b.tarih));

  // Ameliyat kaydı girilince ameliyat öncesi aşama kendiliğinden kapanır
  const bekleyenAsama =
    kart &&
    AMELIYAT_ONCESI.includes(kart.asama) &&
    !ameliyatlar.some((a) => a.tarih >= (kart.asamaTarihi || ''))
      ? kart.asama
      : '';
  const asama =
    bekleyenAsama || (gorevler.length > 0 ? 'takip' : kart?.asama === 'birakti' ? 'birakti' : 'bitti');

  return {
    ...(kart || {}),
    hasta,
    kartId: kart?.id || '',
    kartAsama: kart?.asama || '',
    asama,
    bekleyenAsama,
    ameliyatlar,
    implantlar,
    olcuEksik: implantlar.filter((i) => !i.sokuldu && i.olcuEksik).length,
    // Son günlerdeki ameliyatlardan formu verilmeyenler (ameliyat tarihleri)
    bilgiEksik: ameliyatlar
      .filter(
        (a) =>
          a.bilgi &&
          ['yok', 'hata'].includes(a.bilgi.durum) &&
          acik(a.tarih) &&
          gunFarki(a.tarih, todayIso) <= BILGI_GUN
      )
      .map((a) => a.tarih),
    gorevler,
    protezIsleri,
    kontrolFilmleri,
    filmEksik: Boolean(kontrolFilmleri?.filmEksik),
    sonKontrol: kontrolFilmleri?.sonKontrol || '',
    sonAmeliyat: ameliyatlar[0]?.tarih || '',
    randevu: planli[0] || null,
    randevular: planli,
    // Bugün / yakında ilgilenilmesi gereken ve randevusu olmayan işler
    acilGorevler: gorevler.filter((g) => g.durum !== 'bekliyor' && !g.randevu),
    takipEdilir: Boolean(kart) || gorevler.length > 0 || implantlar.length > 0,
    // Yalnızca önceden yapılmış (anamnez) implantı olan hasta, ölçü girilebilsin diye takipEdilir ama cerrahi hastası değildir
    cerrahiHastasi: Boolean(kart) || gorevler.length > 0 || implantlar.some((i) => !i.eski),
  };
}

const ACILIYET = { gecmis: 0, zamani: 1, yaklasan: 2 };
const aciliyet = (i) => {
  const bilgi = i.bilgiEksik.length ? ACILIYET.zamani : 9;
  if (i.acilGorevler.length) return Math.min(ACILIYET[i.acilGorevler[0].durum], bilgi);
  if (bilgi < 9) return bilgi;
  if (i.bekleyenAsama) return i.bekleyenAsama === 'hazir' && !i.randevu ? 3 : 4;
  return i.gorevler.length ? 5 : 6;
};

/** Kaydı veya kartı olan bütün hastaların cerrahi durumu (takip gerektirmeyenler dahil), en acil en üstte. */
export function cerrahiDurumlari({
  kartlar = [],
  hastalar = [],
  records = [],
  olculer = [],
  appointments = [],
  bilgiler = [],
  bilgiLoglari = [],
  bilgiTakibi = false,
  filmler = [],
  kararHazir = false,
  todayIso,
}) {
  const grupla = (rows) => {
    const map = new Map();
    rows.forEach((r) => {
      const key = trLower(r.hasta);
      if (!key) return;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(r);
    });
    return map;
  };
  const rec = grupla(records);
  const apt = grupla(appointments);
  const filmByName = grupla(filmler);
  const bilgiByName = grupla(bilgiler);
  const bilgiLogByName = grupla(bilgiLoglari);
  const kartByName = new Map(kartlar.map((k) => [trLower(k.hasta), k]));
  const hastaByName = new Map(hastalar.map((h) => [trLower(h.hasta), h]));
  const olcuByKayit = new Map();
  olculer.forEach((o) => {
    if (!olcuByKayit.has(o.kayitId)) olcuByKayit.set(o.kayitId, []);
    olcuByKayit.get(o.kayitId).push(o);
  });

  return [...new Set([...kartByName.keys(), ...rec.keys()])]
    .map((key) => {
      const kart = kartByName.get(key) || null;
      const kayitlar = rec.get(key) || [];
      const profil = hastaByName.get(key);
      return {
        ...hesaplaCerrahiDurum({
          hasta: profil?.hasta || kart?.hasta || kayitlar[0]?.hasta || '',
          kart,
          records: kayitlar,
          olculer: kayitlar.flatMap((r) => olcuByKayit.get(r.id) || []),
          appointments: apt.get(key) || [],
          bilgiler: bilgiByName.get(key) || [],
          bilgiLoglari: bilgiLogByName.get(key) || [],
          bilgiTakibi,
          filmler: filmByName.get(key) || [],
          kararHazir,
          todayIso,
        }),
        hastaId: profil?.id || kart?.hastaId || '',
        telefon: profil?.telefon || '',
      };
    })
    .sort(
      (a, b) =>
        aciliyet(a) - aciliyet(b) ||
        (a.acilGorevler[0]?.tarih || a.gorevler[0]?.tarih || '9999').localeCompare(
          b.acilGorevler[0]?.tarih || b.gorevler[0]?.tarih || '9999'
        ) ||
        a.hasta.localeCompare(b.hasta, 'tr-TR')
    );
}

/** Kartı olan veya takip gerektiren kaydı bulunan hastalar */
export const cerrahiTakipListesi = (durumlar) => durumlar.filter((i) => i.takipEdilir);
export const buildCerrahiListe = (veri) => cerrahiTakipListesi(cerrahiDurumlari(veri));

/** Cerrahi listesi, filtre ve sayımlar için: yalnızca anamnez implantı olanlar hariç */
export const cerrahiHastalari = (items) => (items || []).filter((i) => i.cerrahiHastasi);

/** Randevusu olan liste hastaları + kartı / takibi olmayan ama cerrahi randevusu bulunanlar */
export function cerrahiRandevuluListe({ items = [], appointments = [], hastalar = [], todayIso }) {
  const listede = new Set(items.map((i) => trLower(i.hasta)));
  const hastaByName = new Map(hastalar.map((h) => [trLower(h.hasta), h]));
  const kartsiz = new Map();
  appointments
    .filter((a) => a.durum === 'Planlandı' && a.tarih >= todayIso && !isProtezAsamasiRandevusu(a))
    .forEach((a) => {
      const key = trLower(a.hasta);
      if (!key || listede.has(key)) return;
      if (!kartsiz.has(key)) kartsiz.set(key, []);
      kartsiz.get(key).push(a);
    });
  const yeni = [...kartsiz.entries()].map(([key, rows]) => {
    const profil = hastaByName.get(key);
    const randevular = rows.sort(randevuSirala);
    return {
      hasta: profil?.hasta || String(randevular[0].hasta).trim(),
      hastaId: profil?.id || '',
      telefon: profil?.telefon || '',
      kartsiz: true,
      randevu: randevular[0],
      randevular,
      gorevler: [],
      acilGorevler: [],
      bilgiEksik: [],
      implantlar: [],
      olcuEksik: 0,
    };
  });
  return [...items.filter((i) => i.randevular.length > 0), ...yeni].sort(randevuluSirala);
}

export function findCerrahiItem(items, hastaAdi) {
  const key = trLower(hastaAdi);
  return (items || []).find((i) => trLower(i.hasta) === key) || null;
}

/** Diş şeması için ağızdaki implantlar: { 36: "OMNIcon Ø4,3 × 10 mm" } (sökülenler hariç, en son yapılan geçerli) */
export function disImplantOzetleri(item) {
  const ozet = {};
  (item?.implantlar || [])
    .filter((i) => !i.sokuldu && i.dis)
    .forEach((i) => {
      if (ozet[i.dis]) return; // liste yeniden eskiye sıralı
      ozet[i.dis] = [i.marka, implantOlcuMetni(i)].filter(Boolean).join(' ') || 'marka / ölçü girilmedi';
    });
  return ozet;
}

/** "Ø4,1 × 10 mm" */
export function implantOlcuMetni(i) {
  const sayi = (n) => String(n).replace('.', ',');
  if (!i?.cap && !i?.boy) return '';
  return `Ø${i.cap ? sayi(i.cap) : '?'} × ${i.boy ? sayi(i.boy) : '?'} mm`;
}

export const sonrakiCumartesi = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return gunEkle(iso, (6 - new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 7) % 7);
};

/** Randevu penceresine gelecek hazır değerler. Ameliyat ve cerrahi muayene cerraha, gerisi boş hekimle açılır. */
export function cerrahiRandevuTaslagi(item, gorev, { todayIso, cerrahId = '' }) {
  const enErken = (t) => (t > todayIso ? t : todayIso);
  const cerrah = item.doktorId || cerrahId;
  if (!gorev) {
    return {
      tarih: sonrakiCumartesi(todayIso),
      doktorId: cerrah,
      islem: item.bekleyenAsama === 'hazir' ? CERRAHI_ISLEM.implant : CERRAHI_ISLEM.muayene,
      disNo: '',
    };
  }
  if (gorev.tur === 'implant') {
    return { tarih: sonrakiCumartesi(enErken(gorev.tarih)), doktorId: cerrah, islem: CERRAHI_ISLEM.implant, disNo: gorev.dis };
  }
  const islem = {
    dikis: CERRAHI_ISLEM.dikisAlma,
    kontrol: CERRAHI_ISLEM.kontrol,
    ust_yapi: gorev.hepsiBaslikli
      ? ILK_OLCU_ISLEM
      : CERRAHI_ISLEM.baslik,
  }[gorev.tur];
  // Bir kısmında başlık zaten takılıysa açma randevusu yalnızca kalan dişler içindir
  const disNo = gorev.baslikli && !gorev.hepsiBaslikli ? gorev.basliksizDis : gorev.dis;
  return { tarih: enErken(gorev.tarih), doktorId: '', islem, disNo };
}

/** Randevusu olmayan hastaya elle gönderilecek mesaj (WhatsApp'ta göndermeden önce düzenlenebilir). */
export function cerrahiMesaji(item, gorev, klinik = 'Kliniğimiz') {
  const konu = {
    dikis: 'ameliyat sonrası dikişlerinizin alınma zamanı geldi.',
    kontrol: 'implant tedavinizin aylık kontrol zamanı geldi.',
    ust_yapi: 'implantınızın iyileşme süresi tamamlanıyor. Üst yapı (diş) aşaması için sizi kontrole bekliyoruz.',
    implant: 'kemik grefti sonrası iyileşme süreniz tamamlanıyor. İmplant aşaması için sizi kontrole bekliyoruz.',
  }[gorev?.tur];
  return [
    `Merhaba ${String(item?.hasta || '').trim()},`,
    konu || 'cerrahi tedaviniz için sizinle randevu planlamak istiyoruz.',
    'Size uygun bir randevu planlayabilmemiz için bu mesaja yanıt verebilirsiniz.',
    `Sağlıklı günler dileriz. ${klinik}`,
  ].join(' ');
}

// ---------------------------------------------------------------------------
// Ameliyat penceresi: adet, malzeme bedeli ve prim özeti
// ---------------------------------------------------------------------------

/** "0,5" / "0.5" → 0.5; geçersizse 0 */
export function ondalikSayi(v) {
  const n = Number(String(v ?? '').trim().replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export const kemikTozuBedeli = (cc, birimFiyat) => Math.round(ondalikSayi(cc) * (Number(birimFiyat) || 0));

/**
 * Ek işlemin kayda girecek adedi. Kemik tozu cc ile ücretlendiği için hep 1'dir.
 * Açık sinüs lifting implant başınadır: elle girilen adet > seçilen diş sayısı > o seanstaki implant sayısı.
 */
export function ekIslemAdedi(e, implantSayisi = 0) {
  if (e.islem === CERRAHI_ISLEM.greft) return 1;
  const elle = [CERRAHI_ISLEM.acikSinus, CERRAHI_ISLEM.tekMembran].includes(e.islem) ? Math.trunc(Number(e.adet) || 0) : 0;
  if (elle >= 1) return elle;
  if (e.islem === CERRAHI_ISLEM.tekMembran) return 1;
  return Math.max(1, disler(e.disNo).length || (e.islem === CERRAHI_ISLEM.acikSinus ? implantSayisi : 0));
}

/** Kemik tozu / membranın hasta bedeli: elle yazıldıysa o tutar, yoksa tarifeden. Diğer işlemlerde null. */
export function malzemeBedeli(e, birimUcret) {
  if (e.islem !== CERRAHI_ISLEM.greft && e.islem !== CERRAHI_ISLEM.tekMembran) return null;
  if (String(e.ucret ?? '').trim() !== '') return Math.max(0, Number(e.ucret) || 0);
  const birim = Number(birimUcret(e.islem)) || 0;
  return e.islem === CERRAHI_ISLEM.greft ? kemikTozuBedeli(e.cc, birim) : ekIslemAdedi(e) * birim;
}

const OZET_ADI = {
  [CERRAHI_ISLEM.implant]: 'İmplant',
  [CERRAHI_ISLEM.immediat]: 'İmmediat İmplant',
  [CERRAHI_ISLEM.acikSinus]: 'Açık Sinüs',
};

/** Kaydetmeden önce gösterilen tahmin. birimPrim / birimUcret: (islem) => tarifedeki tutar */
export function ameliyatOzeti({ implantlar = [], ekIslemler = [], primsiz = false, birimPrim, birimUcret }) {
  const immediat = implantlar.filter((i) => i.immediat).length;
  const prim = [
    { islem: CERRAHI_ISLEM.implant, adet: implantlar.length - immediat },
    { islem: CERRAHI_ISLEM.immediat, adet: immediat },
    ...ekIslemler.map((e) => ({ islem: e.islem, adet: ekIslemAdedi(e, implantlar.length) })),
  ]
    .filter((p) => p.adet > 0 && !primsiz && !isPrimsizCerrahi(p.islem))
    .map((p) => ({ etiket: `${OZET_ADI[p.islem] || p.islem} (${p.adet})`, tutar: p.adet * (Number(birimPrim(p.islem)) || 0) }))
    .filter((p) => p.tutar > 0);
  const malzeme = ekIslemler
    .map((e) => ({
      etiket:
        e.islem === CERRAHI_ISLEM.greft
          ? `Kemik tozu ${String(ondalikSayi(e.cc)).replace('.', ',')} cc`
          : `Membran (${ekIslemAdedi(e)})`,
      tutar: malzemeBedeli(e, birimUcret),
    }))
    .filter((m) => m.tutar !== null);
  const topla = (list) => list.reduce((s, x) => s + x.tutar, 0);
  return { prim, toplamPrim: topla(prim), malzeme, toplamMalzeme: topla(malzeme) };
}

// ---------------------------------------------------------------------------
// Cerrahi günü listesi: mevcut işlem listesindeki adlarla gösterilir
// ---------------------------------------------------------------------------

export { isIyilesmeBasligi };
const isImplantSonrasi = (ad) => ad.startsWith('implant üstü') || isIyilesmeBasligi(ad);
/** İyileşme başlığından sonraki implant üstü protez aşamaları (1. ölçü, prova, teslim, desimantasyon vb.) */
export const isImplantUstuSonrasi = (islem) => {
  const ad = trLower(islem);
  return ad.startsWith('implant üstü') && !isIyilesmeBasligi(islem);
};

/** Nottaki [Adet: N] > seçili diş sayısı > (implantta) cerrahi kartındaki sayı. Bilinmiyorsa 0. */
export function randevuAdedi(randevu, implantSayisi = 0) {
  return (
    parseNoteMetadata(randevu.not).adet ||
    disler(randevu.disNo).length ||
    (isImplantPlacementProcedure(randevu.islem) ? Number(implantSayisi) || 0 : 0)
  );
}

export const CERRAHI_RANDEVU_ISLEM_GRUPLARI = [
  { id: 'implant', label: 'İmplant' },
  { id: 'baslik', label: 'İyileşme Başlığı' },
  { id: 'greft', label: 'Greft / Sinüs' },
  { id: 'dikis_kontrol', label: 'Dikiş / Kontrol' },
  { id: 'muayene', label: 'Muayene' },
  { id: 'diger', label: 'Diğer' },
];
export function cerrahiRandevuIslemGrubu(islem) {
  const ad = trLower(islem);
  if (isImplantPlacementProcedure(islem)) return 'implant';
  if (isIyilesmeBasligi(islem)) return 'baslik';
  if (isGreftIslemi(islem)) return 'greft';
  if (ad.startsWith('alveolit pansumanı') || ad.startsWith('sütür') || ad === trLower(CERRAHI_ISLEM.kontrol)) return 'dikis_kontrol';
  if (ad.includes('muayene')) return 'muayene';
  return 'diger';
}

function defterSatiri(randevular, implantSayisi = 0) {
  const implantlar = randevular.filter((r) => isImplantPlacementProcedure(r.islem));
  const basliklar = randevular.filter((r) => isIyilesmeBasligi(r.islem));
  const topla = (list, sayi) => list.reduce((s, r) => s + randevuAdedi(r, sayi), 0);
  const imp = topla(implantlar, implantlar.length === 1 ? implantSayisi : 0);
  const ib = topla(basliklar, 0);

  const islemler = new Map();
  randevular.forEach((r) => {
    const ad = String(r.islem || '').trim();
    if (!ad) return;
    const adet =
      isImplantPlacementProcedure(ad) || isIyilesmeBasligi(ad)
        ? randevuAdedi(r, implantlar.length === 1 ? implantSayisi : 0)
        : 0;
    islemler.set(ad, (islemler.get(ad) || 0) + adet);
  });

  const etiket = [...islemler.entries()]
    .map(([ad, adet]) => (adet > 0 ? `${adet} × ${ad}` : ad))
    .join(' + ');

  // Sayısı girilmemiş randevu gün toplamına en az 1 olarak girer
  return { etiket, implant: imp || Math.min(1, implantlar.length), baslik: ib || Math.min(1, basliklar.length) };
}

/** Tek randevunun cerrahi liste etiketi (mevcut işlem listesindeki adıyla) */
export const defterEtiketi = (randevu, { implantSayisi = 0 } = {}) => defterSatiri([randevu], implantSayisi).etiket;

/**
 * Seçilen gün ve cerrahın listesi. Aynı hastanın aynı saatteki randevuları (ameliyat işlenince her işlem ayrı
 * satır olur) tek satırda toplanır. İptal edilen ve gelinmeyen randevular listeye girmez.
 * doktorId boşsa bütün hekimlerin yalnızca cerrahi randevuları listelenir.
 */
export function cerrahiGunListesi({ randevular = [], tarih, doktorId = '', items = [] }) {
  const secilir = (r) =>
    doktorId
      ? r.doktorId === doktorId
      : isIyilesmeBasligi(r.islem) || detectProcedureMeta(r.islem).kategori === CERRAHI_KATEGORI;
  const gruplar = new Map();
  randevular
    .filter((r) => r.tarih === tarih && secilir(r) && !['İptal', 'Gelmedi'].includes(r.durum))
    .forEach((r) => {
      const k = `${r.baslangicSaati}|${trLower(r.hasta)}`;
      if (!gruplar.has(k)) gruplar.set(k, []);
      gruplar.get(k).push(r);
    });
  const satirlar = [...gruplar.entries()]
    .map(([k, list]) => ({
      key: k,
      saat: list[0].baslangicSaati || '',
      hasta: String(list[0].hasta || '').trim(),
      ...defterSatiri(list, findCerrahiItem(items, list[0].hasta)?.implantSayisi),
    }))
    .sort((a, b) => a.saat.localeCompare(b.saat) || a.hasta.localeCompare(b.hasta, 'tr-TR'));
  return {
    tarih,
    satirlar,
    hastaSayisi: new Set(satirlar.map((s) => trLower(s.hasta))).size,
    toplamImplant: satirlar.reduce((s, x) => s + x.implant, 0),
    toplamBaslik: satirlar.reduce((s, x) => s + x.baslik, 0),
  };
}

/** "7 hasta · 8 implant · 24 iyileşme başlığı" */
export function cerrahiGunOzeti(liste) {
  return [
    `${liste.hastaSayisi} hasta`,
    liste.toplamImplant && `${liste.toplamImplant} implant`,
    liste.toplamBaslik && `${liste.toplamBaslik} iyileşme başlığı`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Panoya / WhatsApp'a kopyalanan düz metin: ilk satır tarih, sonra her satır bir hasta */
export function cerrahiGunMetni(liste) {
  return [formatDateTR(liste.tarih), ...liste.satirlar.map((s) => `${s.saat} — ${s.hasta} (${s.etiket})`)].join('\n');
}
