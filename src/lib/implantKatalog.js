// İmplant REF kodu ↔ çap / boy eşleşmeleri. Saf modüldür.
//
// Her markanın REF yazımı farklıdır (OMNIcon "C-4310", Venüs "SLV 4313"); formül yerine liste tutulur.
// Bilinen markaların listesi burada; yeni REF'ler kullanılırken öğrenilip implant_katalog tablosuna yazılır.

/** Boşluk, tire, nokta atılmış büyük harf: "c 4310" = "C-4310" */
export const refAnahtar = (ref) =>
  String(ref || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

/** Görünen REF: büyük harf, tek boşluk */
export const refDuzelt = (ref) =>
  String(ref || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');

const ikiHane = (n) => String(Math.floor(n)).padStart(2, '0');

// OMNIcon: "C-" + çap (3.7 → 37) + boy (11.5 → 11). Kaynak: hangimplant.com.tr ve klinikteki sticker'lar.
const OMNICON_CAP = [3.2, 3.7, 4.3, 5];
const OMNICON_BOY = [8, 10, 11.5, 13];
// 6 mm yayımlanan listede yok ama klinikte kullanılıyor: ölçü seçilebilir, REF'i sticker'dan yazılınca öğrenilir.
const OMNICON_BOY_REFSIZ = [6];

export const SABIT_KATALOG = OMNICON_CAP.flatMap((cap) =>
  OMNICON_BOY.map((boy) => ({ marka: 'OMNIcon', ref: `C-${Math.round(cap * 10)}${ikiHane(boy)}`, cap, boy }))
);

/**
 * Markanın çap / boy listesi.
 *  kesin: true → ölçü listeden seçilir (marka listesi tamdır).
 *  kesin: false → elle yazılır, liste öneri olarak çıkar (ör. Venüs'ün başka serisi de var).
 */
export const MARKA_OLCULERI = {
  OMNIcon: { cap: OMNICON_CAP, boy: [...OMNICON_BOY_REFSIZ, ...OMNICON_BOY], kesin: true },
  // Venüscon: Ø3.2 (8-16), Ø3.7 / 4.3 / 5 (6-16). Merkürhex serisinde 4.2 / 4.7 / 5.2 da vardır.
  'Venüs': { cap: [3.2, 3.7, 4.2, 4.3, 4.7, 5, 5.2], boy: [6, 8, 10, 11, 13, 16], kesin: false },
};

const ayniMarka = (a, b) => String(a || '').trim().toLocaleLowerCase('tr-TR') === String(b || '').trim().toLocaleLowerCase('tr-TR');
const ayniSayi = (a, b) => a !== '' && b !== '' && a !== null && b !== null && Math.abs(Number(a) - Number(b)) < 0.001;
export const sayiOku = (v) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

/** Sabit liste + öğrenilenler (aynı marka + REF tekrarlanmaz, sabit liste önceliklidir) */
export function katalogBirlestir(ogrenilen = []) {
  const goruldu = new Set();
  return [...SABIT_KATALOG.map((k) => ({ ...k, sabit: true })), ...ogrenilen]
    .map((k) => ({ ...k, anahtar: refAnahtar(k.ref), cap: Number(k.cap), boy: Number(k.boy) }))
    .filter((k) => {
      const key = `${String(k.marka).toLocaleLowerCase('tr-TR')}|${k.anahtar}`;
      if (!k.anahtar || goruldu.has(key)) return false;
      goruldu.add(key);
      return true;
    });
}

/** REF'in kaydı. Marka boşsa bütün markalarda tek eşleşme aranır. */
export function refBul(katalog, marka, ref) {
  const a = refAnahtar(ref);
  if (!a) return null;
  const adaylar = katalog.filter((k) => k.anahtar === a);
  if (marka) return adaylar.find((k) => ayniMarka(k.marka, marka)) || null;
  return adaylar.length === 1 ? adaylar[0] : null;
}

/** Markada bu çap × boyun REF'i (tek eşleşme varsa) */
export function olcudenRef(katalog, marka, cap, boy) {
  if (!marka) return null;
  const c = sayiOku(cap);
  const b = sayiOku(boy);
  if (c === null || b === null) return null;
  const adaylar = katalog.filter((k) => ayniMarka(k.marka, marka) && ayniSayi(k.cap, c) && ayniSayi(k.boy, b));
  return adaylar.length === 1 ? adaylar[0] : null;
}

/** Markanın bilinen REF'leri (yazarken öneri) */
export const markaRefleri = (katalog, marka) => katalog.filter((k) => !marka || ayniMarka(k.marka, marka));

/**
 * Satırın REF'i listedekinden farklı bir ölçüye aitse uyarı metni, yoksa ''.
 * (REF listede yoksa uyarı yok: kaydedilince öğrenilir.)
 */
export function refUyarisi(katalog, satir) {
  const k = refBul(katalog, satir.marka, satir.ref);
  if (!k) return '';
  const c = sayiOku(satir.cap);
  const b = sayiOku(satir.boy);
  if (c === null || b === null || (ayniSayi(k.cap, c) && ayniSayi(k.boy, b))) return '';
  const yaz = (n) => String(n).replace('.', ',');
  return `${k.ref} daha önce Ø${yaz(k.cap)} × ${yaz(k.boy)} mm olarak kayıtlı.`;
}

/**
 * Satır düzenlenince REF ↔ ölçü eşleştirmesi.
 *  - REF yazıldı: listede varsa çap, boy (marka boşsa marka da) doldurulur.
 *  - Çap / boy / marka değişti: markada bu ölçünün tek REF'i varsa REF doldurulur;
 *    yazılı REF listede başka ölçüye aitse silinir (yanlış REF kalmasın). Bilinmeyen REF'e dokunulmaz.
 */
export function satirEslestir(katalog, onceki, patch) {
  const s = { ...onceki, ...patch };
  if ('ref' in patch) {
    const k = refBul(katalog, s.marka, s.ref);
    if (k) return { ...s, marka: s.marka || k.marka, cap: k.cap, boy: k.boy };
    return s;
  }
  if (!['cap', 'boy', 'marka'].some((a) => a in patch)) return s;
  const eslesen = olcudenRef(katalog, s.marka, s.cap, s.boy);
  if (eslesen) return { ...s, ref: eslesen.ref };
  const mevcut = refBul(katalog, s.marka, s.ref);
  // Marka değişti ve REF başka markanın kodu: yeni markaya yanlış öğretilmesin
  const anahtar = refAnahtar(s.ref);
  if ('marka' in patch && !mevcut && anahtar && katalog.some((k) => k.anahtar === anahtar)) return { ...s, ref: '' };
  if (mevcut && !(ayniSayi(mevcut.cap, sayiOku(s.cap)) && ayniSayi(mevcut.boy, sayiOku(s.boy)))) return { ...s, ref: '' };
  return s;
}

/** Kaydedilen satırlardan listeye eklenecek yeni REF'ler (bilinen ya da çelişen REF eklenmez) */
export function ogrenilecekler(katalog, satirlar) {
  const yeni = new Map();
  satirlar.forEach((s) => {
    const anahtar = refAnahtar(s.ref);
    const cap = sayiOku(s.cap);
    const boy = sayiOku(s.boy);
    const marka = String(s.marka || '').trim();
    if (!anahtar || !marka || marka === 'Diğer' || cap === null || boy === null) return;
    if (katalog.some((k) => k.anahtar === anahtar && ayniMarka(k.marka, marka))) return;
    const key = `${marka.toLocaleLowerCase('tr-TR')}|${anahtar}`;
    if (!yeni.has(key)) yeni.set(key, { marka, ref: refDuzelt(s.ref), ref_anahtar: anahtar, cap, boy });
  });
  return [...yeni.values()];
}
