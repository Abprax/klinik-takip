import { roundMoney } from './money.js';
import { isOrtoKategori } from './orto.js';
import { detectProcedureMeta } from './procedureCatalog.js';
import { aktifSecenekler } from './teklifTakip.js';
import {
  formatDateTR,
  formatTL,
  getProcedureDefaultFee,
  isNonClinicalRecord,
  parseNoteMetadata,
} from './utils.js';

const FALLBACK_TOPLAM_RE = /\n?<!--TOPLAM:(-?[0-9]+(?:\.[0-9]+)?)-->/g;

const MONTHS_SHORT_TR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const MONTHS_LONG_TR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function lastDayOfMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

/** "YYYY-MM" → ayın ilk günü (YYYY-MM-01). */
export function monthStartIso(ym) {
  return /^\d{4}-\d{2}$/.test(String(ym || '')) ? `${ym}-01` : '';
}

/** "YYYY-MM" → ayın son günü. */
export function monthEndIso(ym) {
  if (!/^\d{4}-\d{2}$/.test(String(ym || ''))) return '';
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${String(lastDayOfMonth(y, m)).padStart(2, '0')}`;
}

/** Satırın tarihi yaklaşık mı (başlangıç–bitiş aralığı girilmiş mi)? */
export function isApproxPaymentDate(row) {
  const bas = String(row?.tarih || '');
  const bit = String(row?.tarihBitis || '');
  return ISO_DATE_RE.test(bit) && bit > bas;
}

/**
 * Ödeme kartı tarih hücresi metni. Aralık tam ay(lar)ı kapsıyorsa "Ocak 2026" /
 * "Oca–Mar 2026" biçiminde, aksi halde "01.01.2026 – 15.02.2026" biçiminde gösterir.
 * Tarihi boş satır, günü hiç bilinmeyen eski ödemedir.
 */
export function formatPaymentDateLabel(row) {
  const bas = String(row?.tarih || '');
  if (row?.tarih === '') return 'Tarih belirsiz';
  if (!isApproxPaymentDate(row)) return formatDateTR(bas) || bas;
  const bit = String(row.tarihBitis);
  const [y1, m1, d1] = bas.split('-').map(Number);
  const [y2, m2, d2] = bit.split('-').map(Number);
  const wholeMonths = d1 === 1 && d2 === lastDayOfMonth(y2, m2);
  if (wholeMonths) {
    if (y1 === y2 && m1 === m2) return `${MONTHS_LONG_TR[m1 - 1]} ${y1}`;
    if (y1 === y2) return `${MONTHS_SHORT_TR[m1 - 1]}–${MONTHS_SHORT_TR[m2 - 1]} ${y1}`;
    return `${MONTHS_SHORT_TR[m1 - 1]} ${y1} – ${MONTHS_SHORT_TR[m2 - 1]} ${y2}`;
  }
  return `${formatDateTR(bas)} – ${formatDateTR(bit)}`;
}

/**
 * Kuruş hassasiyetinde yuvarlama yapar (-0 oluşumunu engeller).
 */
export function roundCurrency(val) {
  return roundMoney(val);
}

/**
 * Veritabanı satırından toplam tutar ve temizlenmiş açıklamayı ayıklar.
 * Yerel `toplam_tutar` sütunu henüz açılmadıysa `aciklama` içindeki fallback işaretçisinden okur.
 */
export function unpackPaymentRowFields(row = {}) {
  const rawAciklama = String(row?.aciklama || '');
  let fallbackToplam = 0;

  for (const match of rawAciklama.matchAll(FALLBACK_TOPLAM_RE)) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed)) {
      fallbackToplam = roundCurrency(parsed);
    }
  }

  const aciklama = rawAciklama.replace(FALLBACK_TOPLAM_RE, '').trim();
  // Eksi toplam = vazgeçilen tedavi / indirim (kart toplamını düşürür).
  const nativeToplam = roundCurrency(Number(row?.toplam_tutar) || 0);
  const toplamTutar = nativeToplam !== 0 ? nativeToplam : fallbackToplam;

  return { toplamTutar, aciklama };
}

/**
 * Veritabanında `toplam_tutar` sütunu yoksa açıklamaya gizli TOPLAM işaretçisi ekler.
 */
export function packAciklamaWithFallbackToplam(aciklama, toplamTutar) {
  const base = String(aciklama || '').replace(FALLBACK_TOPLAM_RE, '').trim();
  const num = roundCurrency(Number(toplamTutar) || 0);
  if (num === 0) return base;
  const marker = `<!--TOPLAM:${num}-->`;
  return base ? `${base}\n${marker}` : marker;
}

/**
 * Ödeme kartı satırlarını kronolojik olarak eskiden yeniye sıralar.
 */
export function sortPaymentsChronologicalAsc(payments = []) {
  return [...(Array.isArray(payments) ? payments : [])].sort((a, b) => {
    const tCmp = String(a?.tarih || '').localeCompare(String(b?.tarih || ''));
    if (tCmp !== 0) return tCmp;
    const cCmp = String(a?.createdAt || '').localeCompare(String(b?.createdAt || ''));
    if (cCmp !== 0) return cCmp;
    return String(a?.id || '').localeCompare(String(b?.id || ''));
  });
}

/**
 * Ödeme kartı satırlarından kümülatif kalan bakiye ve özet değerleri hesaplar.
 * Hasta borcu yalnızca karta yazılan Anlaşılan Toplam (orto dışı satırların `toplamTutar`'ı) ve
 * Orto Toplam (`ortoTur` satırları) üzerinden hesaplanır. İşlem kayıtlarının tarifeden dolan
 * ücreti (`recordsTotalUcret`) yalnızca tahmini / tavsiye edilen tutardır: borca eklenmez,
 * sadece öneri göstermek için dönüş objesinde taşınır.
 * Eksi toplam satırları (vazgeçilen tedavi / indirim) kart toplamını ve kalanı düşürür.
 * `cardTotal` / `hasCardTotal` yalnızca genel (orto dışı) satırları anlatır. Ödeme alınmış ama
 * anlaşılan toplam yazılmamışsa `missingTotalWarning` true olur.
 */
export function computePaymentCardLedger({ payments = [], recordsTotalUcret = 0 } = {}) {
  const sorted = sortPaymentsChronologicalAsc(payments);
  const genel = sorted.filter((p) => !p?.ortoTur);
  const orto = sorted.filter((p) => p?.ortoTur);
  const sumOdenen = (list) =>
    roundCurrency(list.reduce((sum, p) => sum + Math.max(0, Number(p?.tutar) || 0), 0));
  const hasCardTotal = genel.some((p) => roundCurrency(Number(p?.toplamTutar) || 0) !== 0);
  const cardTotal = roundCurrency(genel.reduce((sum, p) => sum + (Number(p?.toplamTutar) || 0), 0));
  const ortoToplam = roundCurrency(orto.reduce((sum, p) => sum + (Number(p?.toplamTutar) || 0), 0));
  const ortoOdenen = sumOdenen(orto);
  const totalReduction = roundCurrency(
    sorted.reduce((sum, p) => sum + Math.min(0, Number(p?.toplamTutar) || 0), 0)
  );
  const recTotal = roundCurrency(Math.max(0, Number(recordsTotalUcret) || 0));
  const genelToplam = cardTotal;
  const effectiveTotal = roundCurrency(genelToplam + ortoToplam);
  const totalOdenen = sumOdenen(sorted);
  const bakiye = roundCurrency(effectiveTotal - totalOdenen);
  const missingTotalWarning = !hasCardTotal && sumOdenen(ortoToplam ? genel : sorted) > 0;
  const paidRowCount = sorted.filter((p) => (Number(p?.tutar) || 0) > 0).length;
  const unassignedPaidCount = sorted.filter((p) => (Number(p?.tutar) || 0) > 0 && !p?.doktorId).length;

  let running = 0;
  let runningToplam = 0;
  let seenToplam = false;

  const rows = sorted.map((p) => {
    const rowToplam = roundCurrency(Number(p?.toplamTutar) || 0);
    const rowOdenen = roundCurrency(Math.max(0, Number(p?.tutar) || 0));
    running = roundCurrency(running + rowToplam - rowOdenen);
    runningToplam = roundCurrency(runningToplam + rowToplam);
    const isExtraTotal = rowToplam > 0 && seenToplam && !p?.ortoTur;
    const isReduction = rowToplam < 0;
    if (rowToplam > 0 && !p?.ortoTur) seenToplam = true;
    return {
      ...p,
      toplamTutar: rowToplam,
      tutar: rowOdenen,
      runningKalan: running,
      runningToplam,
      isExtraTotal,
      isReduction,
      isApproxDate: isApproxPaymentDate(p),
    };
  });

  return {
    rows,
    hasCardTotal,
    cardTotal,
    totalReduction,
    recordsTotalUcret: recTotal,
    effectiveTotal,
    totalOdenen,
    bakiye,
    missingTotalWarning,
    paidRowCount,
    unassignedPaidCount,
    ortoToplam,
    ortoOdenen,
    ortoKalan: roundCurrency(ortoToplam - ortoOdenen),
    genelKalan: roundCurrency(genelToplam - sumOdenen(genel)),
  };
}

const trKey = (s) => String(s || '').trim().toLocaleLowerCase('tr-TR');
const isActivePlan = (p) => p?.durum !== 'İptal';
const planAdet = (p) => Math.max(1, Number(p?.adet) || 1);
const isOrtoPlan = (p) => isOrtoKategori(detectProcedureMeta(p.islem).kategori);

/** Plan kaleminin liste tutarı: kalemde ücret varsa o, yoksa tarifedeki birim fiyat × adet. */
export function planItemTotal(plan, tarife = []) {
  const toplam = roundCurrency(plan?.toplamUcret);
  return toplam > 0 ? toplam : roundCurrency(getProcedureDefaultFee(plan?.islem, tarife) * planAdet(plan));
}

// Ayrıca ücretlendirilmeyen adımlar: liste ücreti olmaması eksik sayılmaz
const UCRETSIZ_ISLEM_RE = /muayene|kontrol|konsültasyon|tomografi|pansuman|kanal başlangıcı|kanal ara seansı|sütür alımı/;

/** Kalemin liste ücreti girilmemiş mi? Girilmemişse "normal fiyat" eksik kalır ve indirim gösterilmez. */
export function planUcretiEksik(plan, tarife = []) {
  return planItemTotal(plan, tarife) <= 0 && !UCRETSIZ_ISLEM_RE.test(trKey(plan?.islem));
}

/**
 * İptal edilmemiş plan kalemlerinin tavsiye edilen (liste / plan) toplamı.
 * Orto ücreti karta ayrıca yazıldıysa `excludeOrto` ile orto kalemleri dışarıda bırakılır.
 */
export function computeRecommendedTotal(treatmentPlans = [], tarife = [], { excludeOrto = false } = {}) {
  return roundCurrency(
    treatmentPlans
      .filter((p) => isActivePlan(p) && !(excludeOrto && isOrtoPlan(p)))
      .reduce((sum, p) => sum + planItemTotal(p, tarife), 0)
  );
}

/** Henüz yapılmamış (bekleyen / onaylı) plan kalemlerinin liste toplamı: hastaya verilen fiyat bununla karşılaştırılır. */
export function computePlanListTotal(treatmentPlans = [], tarife = []) {
  return computeRecommendedTotal(
    treatmentPlans.filter((p) => p.durum === 'Planlandı' || p.durum === 'Onaylandı'),
    tarife
  );
}

/**
 * Hastaya verilecek fiyatın karşılaştırılacağı liste. Kartta anlaşılan toplam varsa eski kalemlerin fiyatı zaten
 * konuşulmuştur: teklif yalnızca son toplamdan sonra eklenen kalemleri kapsar.
 *  kartSatirlari: hastanın kendi kart satırları; bekleyenFiyat: karar bekleyen teklifin fiyatı (o günkü kart esastır)
 * Dönen grup: { liste, eksik, adet, tutar, kalemler }. adet ve tutar yapılan kalemleri de sayar (plan değişti mi?).
 * Seçilmemiş iki seçenek varsa `secenekler` dolu gelir; her birine ortak kalemler dahildir.
 */
export function computeOfferList({ treatmentPlans = [], tarife = [], kartSatirlari = [], bekleyenFiyat = null }) {
  const toplamlar = kartSatirlari.filter((r) => !r.ortoTur && roundCurrency(r.toplamTutar) !== 0);
  const kartToplam = roundCurrency(toplamlar.reduce((sum, r) => sum + Number(r.toplamTutar), 0));
  const anlasmaVar = (bekleyenFiyat ? Number(bekleyenFiyat.kartToplami) || 0 : kartToplam) > 0;
  const sonToplam = toplamlar.reduce((son, r) => (String(r.createdAt || '') > son ? String(r.createdAt) : son), '');
  const kapsam = (anlasmaVar ? treatmentPlans.filter((p) => String(p.createdAt || '') > sonToplam) : treatmentPlans).filter(
    isActivePlan
  );
  const grup = (plans) => {
    const kalemler = plans.filter((p) => p.durum !== 'Tamamlandı');
    return {
      liste: computePlanListTotal(kalemler, tarife),
      eksik: kalemler.filter((p) => planUcretiEksik(p, tarife)).length,
      adet: plans.reduce((sum, p) => sum + planAdet(p), 0),
      tutar: roundCurrency(plans.reduce((sum, p) => sum + planItemTotal(p, tarife), 0)),
      kalemler,
    };
  };
  const kodlar = aktifSecenekler(kapsam);
  return {
    ...grup(kapsam),
    kartToplam,
    secenekler:
      kodlar.length < 2 ? [] : kodlar.map((kod) => ({ kod, ...grup(kapsam.filter((p) => !p.secenek || p.secenek === kod)) })),
  };
}

/**
 * Fiyat penceresinin satırları: aynı gruptaki aynı ücretli aynı işlemler tek satırda.
 * Satır: { key, kod, islem, adet, disNo, birim, tarifeBirim, ucretsiz, kalemler: [{ id, adet, yazilmadi }] }
 */
export function fiyatSatirlari(kalemler = [], tarife = []) {
  const satirlar = new Map();
  kalemler.forEach((p) => {
    const adet = planAdet(p);
    const birim = roundCurrency(planItemTotal(p, tarife) / adet);
    const kod = p.secenek || '';
    const key = `${kod}|${trKey(p.islem)}|${birim}`;
    if (!satirlar.has(key)) {
      const tarifeBirim = roundCurrency(getProcedureDefaultFee(p.islem, tarife));
      satirlar.set(key, {
        key, kod, islem: p.islem, adet: 0, disler: [], birim, tarifeBirim, kalemler: [],
        ucretsiz: UCRETSIZ_ISLEM_RE.test(trKey(p.islem)),
      });
    }
    const s = satirlar.get(key);
    s.adet += adet;
    if (p.disNo) s.disler.push(p.disNo);
    s.kalemler.push({ id: p.id, adet, yazilmadi: roundCurrency(p.toplamUcret) <= 0 });
  });
  return [...satirlar.values()].map(({ disler, ...s }) => ({ ...s, disNo: disler.join(', ') }));
}

/** Liste ücretleri değişince planın alacağı hâl (kaydetmeden önceki hesap için). */
export function ucretleriUygula(plans = [], degisenler = []) {
  const yeni = new Map(degisenler.map((d) => [d.id, d]));
  return plans.map((p) => {
    const d = yeni.get(p.id);
    return d ? { ...p, birimUcret: d.birimUcret, toplamUcret: roundCurrency(d.birimUcret * d.adet) } : p;
  });
}

/** Planı hazır, hastaya henüz fiyat verilmemiş mi? (karar takibi, kart toplamı ya da ödeme yok) */
export function fiyatBekliyorMu({ teklif = null, teklifFiyat = null, plans = [], kartSatirlari = [] }) {
  return (
    !teklif &&
    !teklifFiyat &&
    plans.some((p) => p.durum === 'Planlandı' || p.durum === 'Onaylandı') &&
    !kartSatirlari.some((r) => roundCurrency(r.toplamTutar) !== 0 || roundCurrency(r.tutar) !== 0)
  );
}

/** İptal edilmemiş plan kalemlerini işlem adına göre gruplar (çok olandan aza). */
export function groupPlanItems(treatmentPlans = [], tarife = []) {
  const groups = new Map();
  treatmentPlans.filter(isActivePlan).forEach((p) => {
    const key = trKey(p.islem);
    if (!key) return;
    const g = groups.get(key) || { key, islem: String(p.islem).trim(), adet: 0, tamamlanan: 0, toplam: 0 };
    g.adet += planAdet(p);
    if (p.durum === 'Tamamlandı') g.tamamlanan += planAdet(p);
    g.toplam = roundCurrency(g.toplam + planItemTotal(p, tarife));
    groups.set(key, g);
  });
  return [...groups.values()]
    .map((g) => ({ ...g, birimFiyat: roundCurrency(g.toplam / g.adet) }))
    .sort((a, b) => b.adet - a.adet || a.islem.localeCompare(b.islem, 'tr-TR'));
}

/** Seçeneğin adı işlemlerinden türetilir: en çok iki işlem, fazlası "+1". */
export function planAltBasligi(plans = []) {
  const gruplar = groupPlanItems(plans);
  const ad = gruplar.slice(0, 2).map((g) => `${g.adet} ${g.islem.replace(/\s*\(.*\)$/, '')}`).join(', ');
  return gruplar.length > 2 ? `${ad} +${gruplar.length - 2}` : ad;
}

/** "2 İmplant, 1 Dolgu" biçiminde işlem özeti. */
export function formatPlanItems(groups = []) {
  return groups.map((g) => `${g.adet} ${g.islem}`).join(', ');
}

/**
 * Kartın genel toplamı en son yazıldıktan sonra plana eklenen kalemler (kart henüz güncellenmemiş).
 * Toplam, ödeme satırına sonradan işlenmiş olabilir; o satırın oluşturulma zamanı güvenilmez olduğundan
 * yalnızca kart, yeni kalemler hariç plan toplamına eşitse uyarılır. Böylece indirimli anlaşma alarm üretmez.
 */
export function findPlanItemsAddedAfterTotal({ treatmentPlans = [], tarife = [], ledger, excludeOrto = false }) {
  if (!ledger?.hasCardTotal) return [];
  const lastTotal = ledger.rows
    .filter((r) => !r.ortoTur && r.toplamTutar !== 0 && r.createdAt)
    .reduce((last, r) => (!last || r.createdAt > last.createdAt ? r : last), null);
  if (!lastTotal) return [];
  const added = treatmentPlans.filter(
    (p) => isActivePlan(p) && !(excludeOrto && isOrtoPlan(p)) && p.createdAt > lastTotal.createdAt
  );
  if (added.length === 0) return [];
  const recommended = computeRecommendedTotal(treatmentPlans, tarife, { excludeOrto });
  if (ledger.cardTotal >= recommended) return [];
  if (lastTotal.tutar > 0) {
    const before = recommended - computeRecommendedTotal(added, tarife);
    if (Math.abs(before - ledger.cardTotal) >= 1) return [];
  }
  return added;
}

/**
 * Hesap kesimi için yapılmış tedavileri kalem kalem çıkarır (eskiden yeniye).
 * Ücreti 0 olan kayıtta tarifedeki birim fiyat önerilir. Anamnez (önceden mevcut) ve revize edilmiş
 * ücretsiz kayıtlar listeye girmez; tarihi belirsiz ücretsiz kayıtlar işaretsiz gelir.
 */
export function buildSettlementItems(records = [], tarife = [], hasta = '') {
  return records
    .map((r) => {
      const meta = parseNoteMetadata(r.not);
      const adet = Math.max(1, Number(r.adet) || 1);
      const kayitUcreti = roundCurrency(r.toplamUcret);
      if (kayitUcreti <= 0 && (meta.isAnamnez || meta.revisedTo)) return null;
      return {
        id: r.id,
        hasta: r.hasta || hasta,
        tarih: r.tarih || '',
        tarihMetni: formatDateTR(r.tarih, r.not) || '—',
        islem: r.islem || '',
        disNo: r.disNo || '',
        adet,
        orto: isOrtoKategori(r.kategori),
        tutar: kayitUcreti > 0 ? kayitUcreti : roundCurrency(getProcedureDefaultFee(r.islem, tarife) * adet),
        tarifeden: kayitUcreti <= 0,
        dahil: !isNonClinicalRecord(r),
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.tarih.localeCompare(b.tarih));
}

const sumItems = (items) =>
  roundCurrency(items.reduce((sum, i) => sum + (i.dahil ? Math.max(0, Number(i.tutar) || 0) : 0), 0));

export const SETTLEMENT_LABELS = {
  iade: 'İade Edilecek Tutar',
  alacak: 'Hastadan Kalan Alacak',
  denk: 'Hesap Denk',
};

/** Yapılan tedaviler ile ödenen tutarın karşılaştırması. net > 0: iade, net < 0: alacak. */
export function computeSettlement(items = [], totalOdenen = 0) {
  const yapilanToplam = sumItems(items);
  const odenen = roundCurrency(totalOdenen);
  const net = roundCurrency(odenen - yapilanToplam);
  return { yapilanToplam, odenen, net, durum: net > 0 ? 'iade' : net < 0 ? 'alacak' : 'denk' };
}

/**
 * Kart toplamını yapılan tedavilere çekecek satırlar. Orto ücreti genel tedaviden ayrı izlendiği için
 * (hekim payı orto satırlarından hesaplanır) fark, orto anlaşması olan hastanın orto satırına ve genel satıra ayrılır.
 */
export function buildSettlementRows({ items = [], ledger, hastaAdi }) {
  const ortoAnlasma = new Map();
  ledger.rows
    .filter((r) => r.ortoTur && r.toplamTutar !== 0)
    .forEach((r) => {
      const key = trKey(r.hasta || hastaAdi);
      const prev = ortoAnlasma.get(key);
      ortoAnlasma.set(key, {
        hasta: r.hasta || hastaAdi,
        toplam: roundCurrency((prev?.toplam || 0) + r.toplamTutar),
      });
    });
  ortoAnlasma.forEach((v, key) => {
    if (v.toplam === 0) ortoAnlasma.delete(key);
  });
  const isOrtoItem = (i) => i.orto && ortoAnlasma.has(trKey(i.hasta));
  return [
    { hasta: hastaAdi, ortoTur: '', fark: sumItems(items.filter((i) => !isOrtoItem(i))) - ledger.cardTotal },
    ...[...ortoAnlasma].map(([key, v]) => ({
      hasta: v.hasta,
      ortoTur: 'orto',
      fark: sumItems(items.filter((i) => isOrtoItem(i) && trKey(i.hasta) === key)) - v.toplam,
    })),
  ]
    .map(({ fark, ...row }) => ({
      ...row,
      toplamTutar: roundCurrency(fark),
      tutar: 0,
      aciklama: fark < 0 ? 'Hesap kesimi — kalan tedaviler iptal' : 'Hesap kesimi — yapılan tedavi farkı',
    }))
    .filter((row) => row.toplamTutar !== 0);
}

function formatRemainingText(amount) {
  const num = roundCurrency(amount);
  if (num < 0) return `${formatTL(Math.abs(num))} (Avans)`;
  return formatTL(num);
}

/**
 * Fiziksel klinik ödeme kartı düzeninde güvenli DOM API'si ile yazdırma penceresi açar.
 */
export function printPaymentCardDocument({ hastaAdi = '', protokolNo = '', ledger = null, teklifTakip = null }) {
  const w = window.open('', '_blank', 'width=760,height=640');
  if (!w) return false;

  const doc = w.document;
  doc.open();
  doc.write('<!doctype html><html><head><meta charset="utf-8"><title></title></head><body></body></html>');
  doc.close();
  doc.title = `Ödeme Kartı - ${hastaAdi || ''}`;

  const safeLedger = ledger || computePaymentCardLedger();

  const style = doc.createElement('style');
  style.textContent = `
    @page { size: A5; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 16px;
      font-size: 13px;
    }
    .card {
      border: 2px solid #334155;
      background: #fff;
    }
    .card-head {
      padding: 12px 14px 10px;
      border-bottom: 1.5px solid #334155;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .field-row {
      display: flex;
      align-items: baseline;
      gap: 8px;
    }
    .field-label {
      min-width: 92px;
      font-weight: 600;
      color: #1e293b;
      font-size: 13px;
    }
    .field-val {
      flex: 1;
      border-bottom: 1.5px dotted #475569;
      padding: 0 4px 2px;
      font-weight: 700;
      font-size: 14px;
      min-height: 20px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }
    th, td {
      border-top: 1px solid #475569;
      border-right: 1px solid #475569;
      padding: 6px 8px;
      height: 28px;
      font-size: 12.5px;
      font-variant-numeric: tabular-nums;
    }
    th:last-child, td:last-child {
      border-right: none;
    }
    thead th {
      border-top: none;
      background: #f8fafc;
      font-weight: 700;
      text-align: center;
      color: #0f172a;
    }
    tbody td.date-cell {
      text-align: center;
      font-weight: 600;
    }
    tbody td.num-cell {
      text-align: right;
      font-weight: 600;
    }
    tbody tr.info-row td {
      color: #475569;
      font-style: italic;
      background: #f8fafc;
    }
    .summary-bar {
      margin-top: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      color: #334155;
      padding: 6px 10px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
    }
  `;
  doc.head.appendChild(style);

  const card = doc.createElement('div');
  card.className = 'card';

  const head = doc.createElement('div');
  head.className = 'card-head';

  const makeFieldRow = (labelText, valueText) => {
    const row = doc.createElement('div');
    row.className = 'field-row';
    const label = doc.createElement('span');
    label.className = 'field-label';
    label.textContent = labelText;
    const val = doc.createElement('span');
    val.className = 'field-val';
    val.textContent = valueText || '';
    row.append(label, val);
    return row;
  };

  head.append(
    makeFieldRow('Adı Soyadı :', hastaAdi),
    makeFieldRow('Protokol No :', protokolNo)
  );
  // Teklif kabul / red tarihi (varsa) tek satır bilgi olarak basılır.
  const kararIso = String(teklifTakip?.kararTarihi || '');
  if (/^\d{4}-\d{2}-\d{2}$/.test(kararIso) && (teklifTakip?.durum === 'kabul' || teklifTakip?.durum === 'red')) {
    const [ky, km, kd] = kararIso.split('-');
    head.append(
      makeFieldRow(teklifTakip.durum === 'kabul' ? 'Kabul Tarihi :' : 'Red Tarihi :', `${kd}.${km}.${ky}`)
    );
  }

  const table = doc.createElement('table');
  const thead = doc.createElement('thead');
  const headTr = doc.createElement('tr');
  ['Tarih', 'Toplam', 'Ödenen', 'Kalan'].forEach((col) => {
    const th = doc.createElement('th');
    th.textContent = col;
    headTr.appendChild(th);
  });
  thead.appendChild(headTr);

  const tbody = doc.createElement('tbody');

  const appendTableRow = (cells, className = '') => {
    const tr = doc.createElement('tr');
    if (className) tr.className = className;
    cells.forEach((txt, idx) => {
      const td = doc.createElement('td');
      td.className = idx === 0 ? 'date-cell' : 'num-cell';
      td.textContent = txt;
      tr.appendChild(td);
    });
    tbody.appendChild(tr);
  };

  let renderedRows = 0;

  (safeLedger.rows || []).forEach((row) => {
    appendTableRow([
      row.isApproxDate ? `~ ${formatPaymentDateLabel(row)}` : formatPaymentDateLabel(row),
      row.toplamTutar > 0
        ? formatTL(row.toplamTutar)
        : row.toplamTutar < 0
        ? `− ${formatTL(Math.abs(row.toplamTutar))}`
        : '',
      row.tutar > 0 ? formatTL(row.tutar) : '',
      formatRemainingText(row.runningKalan),
    ]);
    renderedRows += 1;
  });

  const emptyRows = Math.max(4, 8 - renderedRows);
  for (let i = 0; i < emptyRows; i += 1) {
    appendTableRow(['', '', '', '']);
  }

  table.append(thead, tbody);
  card.append(head, table);

  const summaryBar = doc.createElement('div');
  summaryBar.className = 'summary-bar';
  const summaryText = doc.createElement('span');
  summaryText.textContent = `Toplam: ${formatTL(safeLedger.effectiveTotal)} · Ödenen: ${formatTL(safeLedger.totalOdenen)} · Kalan: ${formatRemainingText(safeLedger.bakiye)}`;
  summaryBar.appendChild(summaryText);

  doc.body.append(card, summaryBar);
  w.focus();
  w.print();
  return true;
}

/**
 * İade / hesap kesim dökümü: yapılan tedaviler, ödenen ve net sonuç (hastaya gösterilmek üzere).
 */
export function printSettlementDocument({ hastaAdi = '', protokolNo = '', tarih = '', items = [], totalOdenen = 0, showHasta = false }) {
  const w = window.open('', '_blank', 'width=820,height=720');
  if (!w) return false;

  const doc = w.document;
  doc.open();
  doc.write('<!doctype html><html><head><meta charset="utf-8"><title></title></head><body></body></html>');
  doc.close();
  doc.title = `Hesap Kesim Dökümü - ${hastaAdi}`;

  const style = doc.createElement('style');
  style.textContent = `
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 16px;
      font-size: 13px;
    }
    h1 { font-size: 19px; margin: 0 0 12px; }
    .meta { display: flex; flex-wrap: wrap; gap: 4px 28px; padding-bottom: 12px; border-bottom: 1.5px solid #334155; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-variant-numeric: tabular-nums; }
    th, td { padding: 7px 8px; text-align: left; border-bottom: 1px solid #cbd5e1; vertical-align: top; }
    th { font-size: 12px; color: #475569; }
    th.num, td.num { text-align: right; white-space: nowrap; }
    tr { break-inside: avoid; }
    .summary { margin: 18px 0 0 auto; width: 100%; max-width: 360px; break-inside: avoid; }
    .summary div { display: flex; justify-content: space-between; gap: 16px; padding: 6px 8px; font-variant-numeric: tabular-nums; }
    .summary .net { margin-top: 4px; padding: 10px 8px; border: 1.5px solid #334155; font-size: 15px; font-weight: 700; }
    .sign { margin-top: 56px; display: flex; justify-content: space-between; color: #475569; break-inside: avoid; }
    .sign span { width: 200px; border-top: 1px solid #475569; padding-top: 6px; text-align: center; }
  `;
  doc.head.appendChild(style);

  const el = (tag, text = '', className = '') => {
    const node = doc.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  };

  const meta = el('div', '', 'meta');
  meta.append(
    el('span', `Adı Soyadı: ${hastaAdi}`),
    el('span', `Protokol No: ${protokolNo || '—'}`),
    el('span', `Tarih: ${formatDateTR(tarih)}`)
  );

  const columns = ['Tarih', ...(showHasta ? ['Hasta'] : []), 'Yapılan Tedavi', 'Diş', 'Adet', 'Tutar'];
  const numeric = new Set(['Adet', 'Tutar']);
  const makeRow = (tag, cells) => {
    const tr = doc.createElement('tr');
    cells.forEach((text, i) => tr.appendChild(el(tag, text, numeric.has(columns[i]) ? 'num' : '')));
    return tr;
  };
  const table = doc.createElement('table');
  const thead = doc.createElement('thead');
  thead.appendChild(makeRow('th', columns));
  const tbody = doc.createElement('tbody');
  items
    .filter((i) => i.dahil)
    .forEach((i) =>
      tbody.appendChild(
        makeRow('td', [
          i.tarihMetni,
          ...(showHasta ? [i.hasta] : []),
          i.islem,
          i.disNo || '—',
          String(i.adet),
          formatTL(Math.max(0, Number(i.tutar) || 0)),
        ])
      )
    );
  table.append(thead, tbody);

  const { yapilanToplam, odenen, net, durum } = computeSettlement(items, totalOdenen);
  const summary = el('div', '', 'summary');
  const addLine = (label, value, className = '') => {
    const line = el('div', '', className);
    line.append(el('span', label), el('span', value));
    summary.appendChild(line);
  };
  addLine('Yapılan Tedaviler Toplamı', formatTL(yapilanToplam));
  addLine('Toplam Ödeme', formatTL(odenen));
  addLine(SETTLEMENT_LABELS[durum], durum === 'denk' ? '' : formatTL(Math.abs(net)), 'net');

  const sign = el('div', '', 'sign');
  sign.append(el('span', 'Hasta / Yakını'), el('span', 'Klinik'));

  doc.body.append(el('h1', 'İade / Hesap Kesim Dökümü'), meta, table, summary, sign);
  w.focus();
  w.print();
  return true;
}
