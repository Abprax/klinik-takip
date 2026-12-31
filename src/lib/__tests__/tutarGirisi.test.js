import { describe, it, expect } from 'vitest';
import { tutarAyikla, tutarGoster, tutarImleci } from '../money.js';
import { computePaymentCardLedger, formatPaymentDateLabel } from '../paymentCard.js';
import { ayOzeti } from '../tahsilat.js';

describe('tutar alanı', () => {
  it('binlik nokta koyar, kuruşu virgülle gösterir', () => {
    expect(['', '500', '15000', '150000', '1234567', '150000.', '150000.5', 12500.5, null].map(tutarGoster)).toEqual([
      '', '500', '15.000', '150.000', '1.234.567', '150.000,', '150.000,5', '12.500,5', '',
    ]);
  });

  it('yazılan metni Number() ile okunan sayıya çevirir', () => {
    expect(['150.000', '1.5002', '150.000,', '150.000,509', '0150', ',5', '12.000 ₺', '', 'abc'].map(tutarAyikla)).toEqual([
      '150000', '15002', '150000.', '150000.50', '150', '0.5', '12000', '', '',
    ]);
  });

  it('elle yazılan nokta tutarı küçültmez', () => {
    expect(Number(tutarAyikla('150.000'))).toBe(150000);
  });

  it('nokta eklenince imleç aynı rakamın yanında kalır', () => {
    expect(tutarImleci('150.000', 6)).toBe(7);
    expect(tutarImleci('1.500', 1)).toBe(1);
    expect(tutarImleci('15.000', 3)).toBe(4);
    expect(tutarImleci('', 0)).toBe(0);
  });
});

describe('tarihi belirsiz ödeme', () => {
  const satir = (id, tarih, toplamTutar, tutar) => ({
    id, tarih, toplamTutar, tutar, ortoTur: '', odemeYontemi: 'Nakit', createdAt: `2026-01-0${id}T10:00:00Z`,
  });
  const odemeler = [satir(1, '2025-03-10', 0, 1000), satir(2, '2025-04-10', 0, 2000), satir(3, '', 50000, 20000)];

  it('sonradan girilse de kartta en üstte durur, kalan doğru yürür', () => {
    const { rows, bakiye } = computePaymentCardLedger({ payments: odemeler });
    expect(rows.map((r) => [r.id, r.runningKalan])).toEqual([[3, 30000], [1, 29000], [2, 27000]]);
    expect(bakiye).toBe(27000);
    expect(formatPaymentDateLabel(rows[0])).toBe('Tarih belirsiz');
  });

  it('hiçbir ayın tahsilatına girmez', () => {
    expect(ayOzeti(odemeler, '2025-03').toplam).toBe(1000);
  });
});
