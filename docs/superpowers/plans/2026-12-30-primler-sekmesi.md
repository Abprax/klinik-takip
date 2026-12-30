# Finans > Primler Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Ayın prim getiren işlemlerini gün gün, hekim süzgeçli ve iki yönde sıralanabilir listelemek.

**Architecture:** Süzme, toplama ve sıralama saf modülde (`src/lib/primListesi.js`), görünüm `PrimlerTab.jsx` içinde. Ay gezgini Tahsilatlar'dan ortak bileşene çıkarılır. Veritabanı değişmez.

**Tech Stack:** React, Tailwind, Supabase, Vitest

**Spec:** docs/superpowers/specs/2026-12-30-primler-sekmesi-design.md

## Global Constraints
- Yalnızca yönetici görür; adres `/primler`; sıra: Tahsilatlar, Borçlar, Primler, Tarife.
- Prime göre sıralamada her satırda gün yazar, telefonda da gizlenmez.

## Review Focus
- Seçili hekimin o ay primi yoksa seçim korunur, 0 ₺ ile görünür.
- Tarihi "Belirsiz" primli kayıt hiçbir aya girmez, ayrıca bildirilir.
- Tarihi gerçek ama notunda [Tarih Belirsiz] olan kayıt ay toplamında kalır, günü "Tarih belirsiz" yazar.
- Hekimi atanmamış primli kayıt toplamdan ve düğmelerden düşmez.
- Saati olmayan kayıt aynı günün sonunda durur.

### Task 1: Hesap modülü
**Files:** Create `src/lib/primListesi.js`; Test `src/lib/__tests__/primListesi.test.js`

**Produces:** `primOzeti(kayitlar, ay, { hekim, alan: 'tarih'|'prim', yon: 'azalan'|'artan' })` → `{ toplam, adet, tumu: { toplam, adet }, hekimler: [{ doktorId, toplam, adet }], gruplar: [{ gun, toplam, kayitlar }], liste, belirsiz: { toplam, adet } }`; `gunAdi(gun)` → "30 Aralık Çarşamba"; `sonPrimAyi(kayitlar)` → "2026-12"

- [ ] Testleri yaz (Review Focus maddeleri dahil), kırıldığını gör, modülü yaz, `npx vitest run` geçsin.

### Task 2: Sayfa ve bağlantılar
**Files:** Create `src/components/AyGezgini.jsx`, `src/components/PrimlerTab.jsx`; Modify `src/components/TahsilatlarTab.jsx`, `src/lib/api.js` (`getPrimKayitlari()`), `src/App.jsx`

**Consumes:** Task 1 işlevleri.

- [ ] Sayfayı yaz, sekmeyi ve adresi bağla, `npm run build` geçsin, tarayıcıda masaüstü ve telefon genişliğinde bak, toplamı veritabanıyla karşılaştır.
