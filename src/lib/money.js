// Para hesapları için ortak yuvarlama. Saf modüldür (bağımlılığı yoktur).

/**
 * Kuruş (2 basamak) hassasiyetinde, yarımı sıfırdan uzağa yuvarlar.
 * `Math.round(x * 100) / 100` kayan nokta temsili yüzünden 1.005'i 1'e indirir;
 * küçük bir epsilon payı bunu düzeltir. -0 ve sayı olmayan girdi 0 döner.
 */
export function roundMoney(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  const x = n * 100;
  const y = (Math.sign(x) * Math.round(Math.abs(x) * (1 + 4 * Number.EPSILON))) / 100;
  return y === 0 ? 0 : y;
}

/** Tutar alanının değeri ("150000.5") → ekranda görünen metin ("150.000,5"). */
export function tutarGoster(deger) {
  const [tam, kurus] = String(deger ?? '').split('.');
  const noktali = tam.replace(/\B(?=(\d{3})+$)/g, '.');
  return kurus === undefined ? noktali : `${noktali},${kurus}`;
}

/**
 * Yazılan metin → sayı metni: "150.000,50" → "150000.50". Noktalar yalnızca binlik ayraçtır, elle yazılsa da
 * yok sayılır; kuruş virgülle girilir. Yarım kalan "1500," yazılmaya devam edilebilsin diye "1500." döner.
 */
export function tutarAyikla(metin) {
  const [tam, ...kurus] = String(metin ?? '').replace(/[^\d,]/g, '').split(',');
  const lira = tam.replace(/^0+(?=\d)/, '');
  return kurus.length ? `${lira || '0'}.${kurus.join('').slice(0, 2)}` : lira;
}

/** Noktalar yeniden dizilince imleç aynı rakamın yanında kalsın: önündeki rakam / virgül sayısına göre yeri. */
export function tutarImleci(gorunen, onundeki) {
  let i = 0;
  for (let kalan = onundeki; i < gorunen.length && kalan > 0; i += 1) {
    if (gorunen[i] !== '.') kalan -= 1;
  }
  return i;
}
