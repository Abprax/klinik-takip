// "1 aydır ödeme yapmayanlar" hesabının testi (sahte veri).  Kullanım: node scripts/odeme-takip-test.mjs
import assert from 'node:assert/strict';
import { buildOdemeyenler, hesaplaOdemeDurumu } from '../src/lib/odemeTakip.js';

const todayIso = '2026-12-12';
const d = (borclar, odemeler = []) => hesaplaOdemeDurumu({ borclar, odemeler, todayIso });
const b = (tarih, tutar) => ({ tarih, tutar });

// Sınır: tam 1 ay olan gecikmiş sayılmaz, 1 gün fazlası sayılır
const borc = [b('2026-06-01', 10000)];
assert.equal(d(borc, [b('2026-11-12', 1000)]).gecikti, false);
assert.equal(d(borc, [b('2026-11-11', 1000)]).gecikti, true);
assert.equal(d(borc, [b('2026-11-11', 1000)]).gecenGun, 31);

// Borcu bitmiş ya da avansı olan hasta listeye girmez
assert.equal(d(borc, [b('2026-07-01', 10000)]).gecikti, false);
assert.equal(d([], [b('2026-07-01', 500)]).gecikti, false);

// Hiç ödeme yok: borcun başladığı günden sayılır, yeni hasta uyarılmaz
assert.equal(d([b('2026-12-01', 5000)]).gecikti, false);
const hic = d([b('2026-10-01', 5000), b('2026-12-10', 2000)]);
assert.deepEqual([hic.gecikti, hic.hicOdemedi, hic.borcTarihi], [true, true, '2026-10-01']);
assert.equal(d([b('', 5000)]).gecikti, true);

// Borcunu bitirip aylar sonra yeni tedaviye başlayan hasta hemen uyarılmaz
const yeniden = d([b('2025-01-01', 5000), b('2026-12-05', 8000)], [b('2025-02-01', 5000)]);
assert.deepEqual([yeniden.gecikti, yeniden.borcTarihi], [false, '2026-12-05']);

// Dosyadan aktarılan eski ödeme: sayaç sisteme geçiş gününden başlar
const devir = d([b('2026-03-01', 100000)], [{ tarih: '2026-03-01', tarihBitis: '2026-12-01', tutar: 40000, devir: true }]);
assert.deepEqual([devir.gecikti, devir.sonOdeme, devir.hicOdemedi], [false, '', false]);
// Yaklaşık tarihli ödemede aralığın sonu esas alınır
assert.equal(d(borc, [{ tarih: '2026-10-01', tarihBitis: '2026-11-30', tutar: 1000 }]).gecikti, false);

// Ortak hesap tek satır, en uzun bekleyen üstte
const p = (hastaAdi, gecenGun, x = {}) => ({ hastaAdi, odemeTakip: { gecikti: true, gecenGun }, ...x });
const liste = buildOdemeyenler([
  p('Can', 40), p('Ali', 60, { ortakHesap: 'k' }), p('Veli', 60, { ortakHesap: 'k' }), p('Deniz', null),
  { hastaAdi: 'Borçsuz', odemeTakip: { gecikti: false } },
]);
assert.deepEqual(liste.map((x) => x.hastaAdi), ['Deniz', 'Ali', 'Can']);
console.log('✓ Ödeme takibi testleri geçti');
