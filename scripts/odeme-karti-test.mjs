// Ödeme kartı: güncel toplam, liste fiyatı, plan özeti ve hesap kesimi testleri (sahte veri).
// Kullanım: node scripts/odeme-karti-test.mjs
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const {
    buildSettlementItems,
    buildSettlementRows,
    computePaymentCardLedger,
    computeRecommendedTotal,
    computeSettlement,
    findPlanItemsAddedAfterTotal,
    formatPlanItems,
    groupPlanItems,
  } = await vite.ssrLoadModule('/src/lib/paymentCard.js');

  const tarife = [
    { islemAdi: 'Dolgu', hastaUcreti: 5000 },
    { islemAdi: 'Çekim', hastaUcreti: 3000 },
  ];
  let sira = 0;
  const row = (x) => {
    sira += 1;
    const createdAt = `2026-12-01T10:00:${String(sira).padStart(2, '0')}Z`;
    return { id: `r${sira}`, hasta: 'Ali', tarih: '2026-12-01', toplamTutar: 0, tutar: 0, createdAt, ...x };
  };
  const L = (payments, recordsTotalUcret = 0) => computePaymentCardLedger({ payments, recordsTotalUcret });

  // Satır sonrası güncel toplam
  const l = L([
    row({ toplamTutar: 100000 }),
    row({ tutar: 20000 }),
    row({ toplamTutar: 5000, tarih: '2026-12-02' }),
    row({ toplamTutar: -8000, tarih: '2026-12-03' }),
  ]);
  assert.deepEqual(l.rows.map((r) => r.runningToplam), [100000, 100000, 105000, 97000]);
  assert.equal(l.rows.at(-1).runningToplam, l.effectiveTotal);
  assert.equal(L([row({ tutar: 1000 })], 5000).rows[0].runningToplam, 5000);

  // Liste fiyatı: ücretsiz kalemde tarife × adet, iptal hariç
  const plan = (x) => ({
    islem: 'Dolgu', adet: 1, toplamUcret: 0, durum: 'Planlandı', createdAt: '2026-11-01T10:00:00Z', ...x,
  });
  const plans = [
    plan({ adet: 3 }),
    plan({ islem: 'Çekim', toplamUcret: 2500, durum: 'Tamamlandı' }),
    plan({ durum: 'İptal', adet: 9 }),
  ];
  assert.equal(computeRecommendedTotal(plans, tarife), 17500);
  const groups = groupPlanItems([...plans, plan({ islem: 'dolgu ' })], tarife);
  assert.deepEqual(
    groups.map((g) => [g.islem, g.adet, g.tamamlanan, g.birimFiyat]),
    [['Dolgu', 4, 0, 5000], ['Çekim', 1, 1, 2500]]
  );
  assert.equal(formatPlanItems(groups), '4 Dolgu, 1 Çekim');
  const orto = plan({ islem: 'Ortodontik Kontrol', toplamUcret: 1000 });
  assert.equal(computeRecommendedTotal([orto], tarife), 1000);
  assert.equal(computeRecommendedTotal([orto], tarife, { excludeOrto: true }), 0);

  // Bilinçli indirim uyarı üretmez; toplamdan sonra plana eklenen kalem üretir
  const yeni = plan({ islem: 'Çekim', createdAt: '2026-12-05T10:00:00Z' });
  const added = (payments, treatmentPlans) =>
    findPlanItemsAddedAfterTotal({ treatmentPlans, tarife, ledger: L(payments) }).length;
  assert.equal(added([row({ toplamTutar: 10000 })], plans), 0);
  assert.equal(added([row({ toplamTutar: 10000 })], [...plans, yeni]), 1);
  // Toplam eski ödeme satırına işlendiyse zaman güvenilmez: yalnızca eski planla birebir eşleşince uyarır
  assert.equal(added([row({ toplamTutar: 10000, tutar: 500 })], [...plans, yeni]), 0);
  assert.equal(added([row({ toplamTutar: 17500, tutar: 500 })], [...plans, yeni]), 1);

  // Hesap kesimi kalemleri
  const rec = (x) => ({
    id: 'k', hasta: 'Ali', tarih: '2026-12-01', islem: 'Dolgu', adet: 1, toplamUcret: 0, toplamPrim: 0,
    kategori: 'Restoratif / Tedavi', not: '', ...x,
  });
  const items = buildSettlementItems(
    [
      rec({ toplamUcret: 4000, tarih: '2026-12-03' }),
      rec({ adet: 2 }),
      rec({ not: '[Anamnez] [Tarih Belirsiz]' }),
      rec({ not: '[Revize Edildi → Çekim]' }),
      rec({ not: '[Tarih Belirsiz]', tarih: '2026-12-09' }),
    ],
    tarife
  );
  assert.deepEqual(
    items.map((i) => [i.tutar, i.tarifeden, i.dahil]),
    [[10000, true, true], [4000, false, true], [5000, true, false]]
  );
  assert.deepEqual(computeSettlement(items, 20000), { yapilanToplam: 14000, odenen: 20000, net: 6000, durum: 'iade' });
  assert.equal(computeSettlement(items, 10000).durum, 'alacak');
  assert.equal(computeSettlement(items, 14000).durum, 'denk');

  // Kartı yapılanlara çek: kart toplamı her durumda yapılan toplama iner
  const kes = (payments, its, recordsTotal = 0) => {
    const rows = buildSettlementRows({ items: its, ledger: L(payments, recordsTotal), hastaAdi: 'Ali' });
    const after = L([...payments, ...rows.map((r) => row({ ...r, tarih: '2026-12-30' }))], recordsTotal);
    return { rows, after };
  };
  const k1 = kes([row({ toplamTutar: 100000, tutar: 20000 })], items);
  assert.deepEqual(
    k1.rows.map((r) => [r.toplamTutar, r.aciklama]),
    [[-86000, 'Hesap kesimi — kalan tedaviler iptal']]
  );
  assert.deepEqual([k1.after.effectiveTotal, k1.after.bakiye], [14000, -6000]);
  // Kartta toplam yokken (işlem kayıtlarından) toplam eksiye düşmemeli
  const k2 = kes([row({ tutar: 20000 })], items, 24000);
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
