// Ödeme kartı: güncel toplam, plan özeti ve hesap kesimi testleri (sahte veri).
// Kullanım: node scripts/odeme-karti-test.mjs
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const {
    buildSettlementItems,
    buildSettlementRows,
    computePaymentCardLedger,
    computeSettlement,
    findPlanItemsAddedAfterTotal,
    formatPlanItems,
    groupPlanItems,
  } = await vite.ssrLoadModule('/src/lib/paymentCard.js');

  let sira = 0;
  const row = (x) => {
    sira += 1;
    const createdAt = `2026-12-01T10:00:${String(sira).padStart(2, '0')}Z`;
    return { id: `r${sira}`, hasta: 'Ali', tarih: '2026-12-01', toplamTutar: 0, tutar: 0, createdAt, ...x };
  };
  const L = (payments) => computePaymentCardLedger({ payments });

  // Satır sonrası güncel toplam
  const l = L([
    row({ toplamTutar: 100000 }),
    row({ tutar: 20000 }),
    row({ toplamTutar: 5000, tarih: '2026-12-02' }),
    row({ toplamTutar: -8000, tarih: '2026-12-03' }),
  ]);
  assert.deepEqual(l.rows.map((r) => r.runningToplam), [100000, 100000, 105000, 97000]);
  assert.equal(l.rows.at(-1).runningToplam, l.effectiveTotal);

  // Plan özeti: iptal hariç
  const plan = (x) => ({
    islem: 'Dolgu', adet: 1, durum: 'Planlandı', createdAt: '2026-11-01T10:00:00Z', ...x,
  });
  const plans = [
    plan({ adet: 3 }),
    plan({ islem: 'Çekim', durum: 'Tamamlandı' }),
    plan({ durum: 'İptal', adet: 9 }),
  ];
  const groups = groupPlanItems([...plans, plan({ islem: 'dolgu ' })]);
  assert.deepEqual(
    groups.map((g) => [g.islem, g.adet, g.tamamlanan]),
    [['Dolgu', 4, 0], ['Çekim', 1, 1]]
  );
  assert.equal(formatPlanItems(groups), '4 Dolgu, 1 Çekim');

  // Toplamdan sonra plana eklenen kalem uyarı üretir
  const yeni = plan({ islem: 'Çekim', createdAt: '2026-12-05T10:00:00Z' });
  const added = (payments, treatmentPlans) =>
    findPlanItemsAddedAfterTotal({ treatmentPlans, ledger: L(payments) }).length;
  assert.equal(added([row({ toplamTutar: 10000 })], plans), 0);
  assert.equal(added([row({ toplamTutar: 10000 })], [...plans, yeni]), 1);
  // Toplam eski ödeme satırına işlendiyse zaman güvenilmez: uyarmaz
  assert.equal(added([row({ toplamTutar: 10000, tutar: 500 })], [...plans, yeni]), 0);

  // Hesap kesimi kalemleri
  const rec = (x) => ({
    id: 'k', hasta: 'Ali', tarih: '2026-12-01', islem: 'Dolgu', adet: 1, toplamPrim: 0,
    kategori: 'Restoratif / Tedavi', not: '', ...x,
  });
  const kalemler = buildSettlementItems([
    rec({ tarih: '2026-12-03' }),
    rec({ adet: 2 }),
    rec({ not: '[Anamnez] [Tarih Belirsiz]' }),
    rec({ not: '[Revize Edildi → Çekim]' }),
    rec({ not: '[Tarih Belirsiz]', tarih: '2026-12-09' }),
  ]);
  assert.deepEqual(kalemler.map((i) => [i.adet, i.tutar, i.dahil]), [[2, '', true], [1, '', true], [1, '', false]]);
  // Tutarlar elle yazılır
  const items = kalemler.map((i, n) => ({ ...i, tutar: ['10000', '4000', '5000'][n] }));
  assert.deepEqual(computeSettlement(items, 20000), { yapilanToplam: 14000, odenen: 20000, net: 6000, durum: 'iade' });
  assert.equal(computeSettlement(items, 10000).durum, 'alacak');
  assert.equal(computeSettlement(items, 14000).durum, 'denk');

  // Kartı yapılanlara çek: kart toplamı her durumda yapılan toplama iner
  const kes = (payments, its) => {
    const rows = buildSettlementRows({ items: its, ledger: L(payments), hastaAdi: 'Ali' });
    const after = L([...payments, ...rows.map((r) => row({ ...r, tarih: '2026-12-30' }))]);
    return { rows, after };
  };
  const k1 = kes([row({ toplamTutar: 100000, tutar: 20000 })], items);
  assert.deepEqual(
    k1.rows.map((r) => [r.toplamTutar, r.aciklama]),
    [[-86000, 'Hesap kesimi — kalan tedaviler iptal']]
  );
  assert.deepEqual([k1.after.effectiveTotal, k1.after.bakiye], [14000, -6000]);
  // Kartta toplam yokken yapılanlar karta yazılır
  const k2 = kes([row({ tutar: 20000 })], items);
  assert.deepEqual([k2.after.effectiveTotal, k2.after.bakiye], [14000, -6000]);
  // Orto ücreti kendi satırından düşer; ortak hesapta anlaşmanın sahibi korunur
  const k3 = kes(
    [row({ toplamTutar: 50000 }), row({ toplamTutar: 100000, ortoTur: 'orto', hasta: 'Veli' })],
    [...items, { ...items[0], hasta: 'Veli', orto: true, tutar: 30000 }]
  );
  assert.deepEqual(
    k3.rows.map((r) => [r.hasta, r.ortoTur, r.toplamTutar]),
    [['Ali', '', -36000], ['Veli', 'orto', -70000]]
  );
  assert.deepEqual([k3.after.effectiveTotal, k3.after.ortoToplam], [44000, 30000]);
} finally {
  await vite.close();
}
console.log('✓ Ödeme kartı testleri geçti');
