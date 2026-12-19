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
