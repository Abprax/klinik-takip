// Endodonti düzenlemesi — kanal adı güncellemesi ve kanal ara seansı temizliği.
//
// Kullanım:
//   node scripts/endo-duzenleme.mjs            (varsayılan: --dry-run, veritabanına YAZMAZ)
//   node scripts/endo-duzenleme.mjs --dry-run
//   node scripts/endo-duzenleme.mjs --apply    (önce dry-run özetini basar, plan + geri alma
//                                               dosyasını yazar, sonra uygular)
//
// Okumalar Supabase CLI ile `db query --read-only` üzerinden yapılır (dry-run fiziksel olarak yazamaz).
// --apply yazmaları service_role anahtarıyla (.env SUPABASE_SERVICE_ROLE_KEY ya da
// `npx supabase projects api-keys --reveal`) supabase-js üzerinden yapılır.
// Gereksinim: `npx supabase login` yapılmış ve proje link'lenmiş olmalı (bkz. full-backup.mjs).
//
// Kapsam:
//  1. Ad güncellemesi (yalnız normal kanal; RT adları değişmez):
//       kayitlar.islem, randevular.islem, tedavi_planlari.islem, tarife.islem_adi
//       (şemada islem / islem_adi kolonu olan diğer tablolar da taranır ve raporlanır)
//  2. kayitlar temizliği (normal + RT ayrı):
//       2a. Tarihi belirsiz, "Kanal dolumuyla otomatik eklendi" notlu ara seanslar silinir.
//       2b. Aynı hasta + diş + tür + gün içinde Kanal Başlangıcı / Dolumu ile çakışan ara seans silinir
//           (çok dişli satır yalnızca TÜM dişleri çakışıyorsa silinir; kısmi çakışma raporlanır).
//       2c. Kalan tarihli bağımsız ara seanslara kronolojik "2.seans", "3.seans"... notu eklenir.
//  Anamnez, revize edilmiş ve "Dış Hasta (Kayıtsız)" kayıtları temizliğe girmez (sayıları raporlanır).

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createServer } from 'vite';

const args = new Set(process.argv.slice(2));
const APPLY = args.has('--apply');
if (APPLY && args.has('--dry-run')) {
  console.error('--apply ile --dry-run birlikte verilemez.');
  process.exit(1);
}

const rootDir = process.cwd();
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const REF = JSON.parse(await fs.readFile(path.join(rootDir, 'supabase', '.temp', 'linked-project.json'), 'utf8')).ref;

// ---------------------------------------------------------------------------
// Proje kuralları: src/lib/utils.js ve procedureCatalog.js birebir yüklenir
// ---------------------------------------------------------------------------
const vite = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
  optimizeDeps: { noDiscovery: true, include: [] },
});
let U;
let LEGACY_ENDO_RENAMES;
try {
  U = await vite.ssrLoadModule('/src/lib/utils.js');
  ({ LEGACY_ENDO_RENAMES } = await vite.ssrLoadModule('/src/lib/procedureCatalog.js'));
} finally {
  await vite.close();
}
const { parseNoteMetadata, buildNoteWithTags, parseRecordTeeth, isKayitsizDisHasta } = U;
const OLD_NAMES = Object.keys(LEGACY_ENDO_RENAMES);
const AUTO_NOTE = 'Kanal dolumuyla otomatik eklendi';

// api.js içindeki kanalAdimTuru ile aynı sınıflandırma
function kanalAdimTuru(islem) {
  const l = String(islem || '').toLocaleLowerCase('tr-TR');
  const tur = l.includes('(rt)') ? 'rt' : 'normal';
  if (l.includes('kanal dolumu')) return { tur, adim: 'dolum' };
  if (l.includes('kanal başlangıcı')) return { tur, adim: 'baslangic' };
  if (l.includes('kanal ara seansı')) return { tur, adim: 'ara' };
  return null;
}

// ---------------------------------------------------------------------------
// Salt okunur sorgu (Supabase CLI)
// ---------------------------------------------------------------------------
function runCli(cliArgs) {
  return spawnSync('npx', ['--no-install', 'supabase', ...cliArgs], {
    cwd: rootDir,
    shell: true,
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 512,
  });
}
let sqlCounter = 0;
async function q(sql) {
  const tmp = path.join(os.tmpdir(), `kt_endo_${process.pid}_${sqlCounter++}.sql`);
  await fs.writeFile(tmp, sql, 'utf8');
  try {
    const res = runCli(['db', 'query', `--remote=${REF}`, '--read-only', '--output-format', 'json', '-f', tmp]);
    const out = `${res.stdout || ''}`;
    const start = out.indexOf('{');
    if (start === -1) {
      throw new Error(`Sorgu başarısız:\n${sql.slice(0, 300)}\n--- stderr ---\n${(res.stderr || '').slice(0, 800)}`);
    }
    const parsed = JSON.parse(out.slice(start));
    if (parsed._tag === 'Error' || parsed.error) {
      throw new Error(`Sorgu hatası: ${JSON.stringify(parsed.error || parsed).slice(0, 800)}\nSQL: ${sql.slice(0, 300)}`);
    }
    return parsed.rows || [];
  } finally {
    await fs.rm(tmp, { force: true });
  }
}
const lit = (s) => `'${String(s).replace(/'/g, "''")}'`;
const qi = (s) => '"' + String(s).replace(/"/g, '""') + '"';
const inList = (arr) => arr.map(lit).join(', ');
const uuidList = (ids) => ids.map((id) => `${lit(id)}::uuid`).join(', ');

// ---------------------------------------------------------------------------
// Yardımcılar
// ---------------------------------------------------------------------------
const lower = (v) => String(v || '').trim().toLocaleLowerCase('tr-TR');
const isDated = (t) => /^\d{4}-\d{2}-\d{2}$/.test(String(t || '').trim());
const saatStart = (s) => {
  const m = String(s || '').match(/(\d{1,2}):(\d{2})/);
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : '';
};
const chrono = (a, b) =>
  String(a.tarih).localeCompare(String(b.tarih)) ||
  (saatStart(a.saat) || '99:99').localeCompare(saatStart(b.saat) || '99:99') ||
  String(a.created_at || '').localeCompare(String(b.created_at || '')) ||
  String(a.id).localeCompare(String(b.id));
const SEANS_RE = /(^|[^\d])(\d+)\s*\.\s*seans\b/i;
const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));
const brief = (r) => ({
  id: r.id,
  hasta: r.hasta,
  dis: r.dis_no,
  tarih: r.tarih,
  saat: r.saat,
  islem: r.islem,
  not: r.not_text,
});

// ---------------------------------------------------------------------------
// 0. Şema keşfi
// ---------------------------------------------------------------------------
console.log(`Endo düzenlemesi — mod: ${APPLY ? 'APPLY (yazar!)' : 'DRY-RUN (salt okunur)'} — proje ${REF}\n`);
console.log('[1/5] Şema taranıyor...');
const islemCols = await q(`
  select c.table_name, c.column_name
  from information_schema.columns c
  join information_schema.tables t on t.table_schema = c.table_schema and t.table_name = c.table_name
  where c.table_schema = 'public' and t.table_type = 'BASE TABLE' and c.column_name in ('islem', 'islem_adi')
  order by 1, 2`);
const allTables = (
  await q(`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`)
).map((r) => r.table_name);

// Tüm tablolarda eski adların (ve parantez içi terimlerin) geçtiği satır sayısı
const textScan = await q(
  allTables
    .map(
      (t) => `select ${lit(t)} as tablo,
        count(*) filter (where x::text like any (array[${inList(OLD_NAMES.map((n) => `%${n}%`))}]))::int as eski_ad,
        count(*) filter (where x::text ilike any (array['%obturasyon%', '%biyomekanik%', '%ekstirpasyon%']))::int as terim
      from public.${qi(t)} x`
    )
    .join('\nunion all\n')
);

// ---------------------------------------------------------------------------
// 1. Ad güncellemesi planı
// ---------------------------------------------------------------------------
console.log('[2/5] Eski adlı satırlar okunuyor...');
const renameRows = {}; // tablo.kolon → [{id, user_id, ad}]
for (const { table_name: t, column_name: c } of islemCols) {
  renameRows[`${t}.${c}`] = await q(
    `select id::text as id, user_id::text as user_id, ${qi(c)} as ad from public.${qi(t)} where ${qi(c)} in (${inList(OLD_NAMES)})`
  );
}

// Tarife: aynı klinikte hem eski hem yeni ad varsa çakışma (benzersiz kısıt yok; uygulama ilk eşleşeni okur)
const tarifeKanal = await q(`
  select id::text as id, user_id::text as user_id, islem_adi, kategori, alt_kategori, birim_prim, hasta_ucreti, created_at
  from public.tarife where islem_adi ilike '%kanal%' order by user_id, created_at`);
const tarifeCakisma = [];
const tarifeRenameIds = new Set();
for (const [oldName, newName] of Object.entries(LEGACY_ENDO_RENAMES)) {
  const byUser = new Map();
  tarifeKanal.forEach((r) => {
    if (r.islem_adi !== oldName && lower(r.islem_adi) !== lower(newName)) return;
    if (!byUser.has(r.user_id)) byUser.set(r.user_id, { eski: [], yeni: [] });
    byUser.get(r.user_id)[r.islem_adi === oldName ? 'eski' : 'yeni'].push(r);
  });
  byUser.forEach(({ eski, yeni }, userId) => {
    if (eski.length === 0) return;
    if (yeni.length === 0 && eski.length === 1) tarifeRenameIds.add(eski[0].id);
    else tarifeCakisma.push({ user_id: userId, eskiAd: oldName, yeniAd: newName, eski, yeni });
  });
}

// ---------------------------------------------------------------------------
// 2. kayitlar temizliği
// ---------------------------------------------------------------------------
console.log('[3/5] Kanal kayıtları okunuyor...');
const kanalRows = (
  await q(`
    select id::text as id, user_id::text as user_id, hasta, tarih, saat, dis_no, islem, not_text,
           doktor_id::text as doktor_id, adet, birim_prim, toplam_prim, birim_ucret, toplam_ucret, created_at
    from public.kayitlar where islem ilike '%kanal%'`)
).filter((r) => kanalAdimTuru(r.islem));

const haric = { anamnez: [], revize: [], kayitsiz: [] };
const aktif = [];
kanalRows.forEach((r) => {
  const m = parseNoteMetadata(r.not_text);
  r._meta = m;
  r._k = kanalAdimTuru(r.islem);
  r._teeth = parseRecordTeeth(r.dis_no);
  if (isKayitsizDisHasta(r.hasta)) haric.kayitsiz.push(r);
  else if (m.isAnamnez) haric.anamnez.push(r);
  else if (m.revisedTo) haric.revize.push(r);
  else aktif.push(r);
});
const hastaKey = (r) => `${r.user_id}|${lower(r.hasta)}`;

// 2a — otomatik eklenmiş, tarihi belirsiz ara seanslar
const sil2a = aktif.filter(
  (r) => r._k.adim === 'ara' && r.tarih === 'Belirsiz' && String(r.not_text || '').includes(AUTO_NOTE)
);
const silIds = new Set(sil2a.map((r) => r.id));

// Gün indeksi: hasta|tür|gün|diş → adımlar
const gunIdx = new Map();
aktif
  .filter((r) => isDated(r.tarih))
  .forEach((r) =>
    r._teeth.forEach((t) => {
      const k = `${hastaKey(r)}|${r._k.tur}|${r.tarih}|${t}`;
      if (!gunIdx.has(k)) gunIdx.set(k, []);
      gunIdx.get(k).push(r);
    })
  );

// 2b — aynı gün başlangıç / dolumla çakışan ara seanslar
const sil2b = [];
const kismiCakisma = [];
const disNoYok = [];
aktif
  .filter((r) => r._k.adim === 'ara' && isDated(r.tarih) && !silIds.has(r.id))
  .forEach((r) => {
    if (r._teeth.length === 0) {
      disNoYok.push(r);
      return;
    }
    const gunAdimlari = (t) => (gunIdx.get(`${hastaKey(r)}|${r._k.tur}|${r.tarih}|${t}`) || []).filter((x) => x._k.adim !== 'ara');
    const cakisan = r._teeth.filter((t) => gunAdimlari(t).length > 0);
    if (cakisan.length === 0) return;
    const yanindaki = [...new Set(cakisan.flatMap((t) => gunAdimlari(t).map((x) => x.islem)))];
    if (cakisan.length === r._teeth.length) {
      r._cakisan = cakisan;
      r._yanindaki = yanindaki;
      sil2b.push(r);
      silIds.add(r.id);
    } else {
      kismiCakisma.push({ ...brief(r), cakisanDisler: cakisan, tumDisler: r._teeth, yanindaki });
    }
  });

// 2c — kalan tarihli bağımsız ara seanslara sıra numarası
const araGruplari = new Map(); // hasta|tür|diş → ara seanslar
const dolumlar = new Map(); // hasta|tür|diş → tarihli dolum günleri
aktif.forEach((r) => {
  r._teeth.forEach((t) => {
    const k = `${hastaKey(r)}|${r._k.tur}|${t}`;
    if (r._k.adim === 'ara' && !silIds.has(r.id)) {
      if (!araGruplari.has(k)) araGruplari.set(k, []);
      araGruplari.get(k).push(r);
    } else if (r._k.adim === 'dolum' && isDated(r.tarih)) {
      if (!dolumlar.has(k)) dolumlar.set(k, []);
      dolumlar.get(k).push(r.tarih);
    }
  });
});

const belirsizManuel = new Map(); // tarihi belirsiz, otomatik olmayan ara seanslar (numaralanmaz)
const ayniGunCoklu = [];
const dolumSonrasi = []; // tarihli dolumdan SONRA gelen ara seans (yeni tedavi dönemi olabilir)
const numaraByRow = new Map(); // id → Map(diş → numara)
araGruplari.forEach((list, k) => {
  const tooth = Number(k.split('|').pop());
  const dated = list.filter((r) => isDated(r.tarih)).sort(chrono);
  list.filter((r) => !isDated(r.tarih)).forEach((r) => belirsizManuel.set(r.id, r));
  const ilkDolum = [...(dolumlar.get(k) || [])].sort()[0];
  const gunler = new Map();
  dated.forEach((r, i) => {
    if (!numaraByRow.has(r.id)) numaraByRow.set(r.id, new Map());
    numaraByRow.get(r.id).set(tooth, i + 2);
    gunler.set(r.tarih, [...(gunler.get(r.tarih) || []), r]);
    if (ilkDolum && r.tarih > ilkDolum) dolumSonrasi.push({ ...brief(r), dis: tooth, tur: r._k.tur, ilkDolum, numara: i + 2 });
  });
  gunler.forEach((rows, gun) => {
    if (rows.length > 1) {
      ayniGunCoklu.push({ hasta: rows[0].hasta, dis: tooth, tarih: gun, tur: rows[0]._k.tur, kayitlar: rows.map(brief) });
    }
  });
});

const aktifById = new Map(aktif.map((r) => [r.id, r]));
const notGuncelle = [];
const numaraCelisen = []; // çok dişli satırda dişlere göre farklı sıra
const mevcutSeansCelisen = []; // notta zaten farklı "N.seans" var
let mevcutSeansAyni = 0;
numaraByRow.forEach((perTooth, id) => {
  const r = aktifById.get(id);
  const nums = [...new Set(perTooth.values())];
  if (nums.length > 1) {
    numaraCelisen.push({ ...brief(r), dislereGore: Object.fromEntries(perTooth) });
    return;
  }
  const n = nums[0];
  const tag = `${n}.seans`;
  const m = r._meta;
  const mevcut = m.cleanNote.match(SEANS_RE);
  if (mevcut) {
    if (Number(mevcut[2]) === n) mevcutSeansAyni += 1;
    else mevcutSeansCelisen.push({ ...brief(r), mevcut: `${mevcut[2]}.seans`, hesaplanan: tag });
    return;
  }
  const yeniClean = m.cleanNote ? `${tag} — ${m.cleanNote}` : tag;
  const yeniNot = buildNoteWithTags({
    not: yeniClean,
    isPrimsiz: m.isPrimsiz,
    isAnamnez: m.isAnamnez,
    implantBrand: m.implantBrand,
    isTarihBelirsiz: m.isTarihBelirsiz,
    revisedTo: m.revisedTo,
    teslimFormu: m.teslimFormu,
    adet: m.adet,
  });
  notGuncelle.push({ ...brief(r), numara: n, eskiNot: r.not_text, yeniNot });
});

// Normal ve RT ara seansı aynı gün aynı dişte
const normalRtKarisik = [];
const turGun = new Map();
aktif
  .filter((r) => isDated(r.tarih) && r._k.adim === 'ara')
  .forEach((r) =>
    r._teeth.forEach((t) => {
      const k = `${hastaKey(r)}|${r.tarih}|${t}`;
      if (!turGun.has(k)) turGun.set(k, new Map());
      turGun.get(k).set(r._k.tur, r);
    })
  );
turGun.forEach((m, k) => {
  if (m.size > 1) normalRtKarisik.push({ anahtar: k.split('|').slice(1).join(' · '), kayitlar: [...m.values()].map(brief) });
});

// ---------------------------------------------------------------------------
// 3. Bağlantılı veriler (silinecek kayıtlara bağlı plan / talep / randevu, prim-ücret)
// ---------------------------------------------------------------------------
console.log('[4/5] Bağlantılı veriler kontrol ediliyor...');
const silinecek = [...sil2a, ...sil2b];
const silIdList = silinecek.map((r) => r.id);
const planBagli = [];
const talepBagli = [];
for (const part of chunk(silIdList, 300)) {
  planBagli.push(
    ...(await q(`select id::text as id, hasta, islem, durum, tamamlanan_kayit_id::text as kayit_id from public.tedavi_planlari
                 where tamamlanan_kayit_id in (${uuidList(part)})`))
  );
  talepBagli.push(
    ...(await q(`select id::text as id, kayit_id::text as kayit_id, islem, durum from public.degisiklik_talepleri
                 where durum = 'bekliyor' and kayit_id in (${uuidList(part)})`))
  );
}
const bekleyenTalepEskiAd = await q(`
  select id::text as id, kayit_id::text as kayit_id, islem, yeni_deger->>'islem' as yeni_islem, eski_deger->>'islem' as eski_islem
  from public.degisiklik_talepleri
  where durum = 'bekliyor' and (yeni_deger->>'islem' in (${inList(OLD_NAMES)}) or eski_deger->>'islem' in (${inList(OLD_NAMES)}))`);
const notluSilinecek = silinecek.filter((r) => r._meta.cleanNote && !r._meta.cleanNote.includes(AUTO_NOTE)).map(brief);
const paraliSilinecek = silinecek
  .filter((r) => Number(r.toplam_prim) > 0 || Number(r.toplam_ucret) > 0)
  .map((r) => ({ ...brief(r), toplam_prim: Number(r.toplam_prim), toplam_ucret: Number(r.toplam_ucret) }));

// Aynı gün silinen ara seansın tamamlanmış randevusu (kayıt silinince randevu çizelgede kalır)
const sil2bGunler = [...new Set(sil2b.map((r) => r.tarih))];
const randevuBagli = [];
for (const part of chunk(sil2bGunler, 200)) {
  const appts = await q(`select id::text as id, user_id::text as user_id, tarih, baslangic_saati, hasta, islem, durum
                         from public.randevular where tarih in (${inList(part)}) and islem ilike '%kanal ara seans%'`);
  sil2b.forEach((r) => {
    appts
      .filter(
        (a) =>
          a.user_id === r.user_id &&
          a.tarih === r.tarih &&
          lower(a.hasta) === lower(r.hasta) &&
          kanalAdimTuru(a.islem)?.tur === r._k.tur &&
          String(a.baslangic_saati || '').trim() === saatStart(r.saat)
      )
      .forEach((a) =>
        randevuBagli.push({ kayit: r.id, randevu: a.id, hasta: a.hasta, tarih: a.tarih, saat: a.baslangic_saati, islem: a.islem, durum: a.durum })
      );
  });
}
// ---------------------------------------------------------------------------
// Onaylı ek işlemler (2026-12-18): satır kimliği + içerik birebir eşleşirse uygulanır
// ---------------------------------------------------------------------------
const EK = {
  notTasima: {
    araId: '8ad0ac42-c4ac-4a71-bd49-8d1b724d89aa', // Yücel Ünlü, diş 15, 2026-11-27 ara seans (silinecek)
    hedefId: 'a232a82c-7870-43ce-add8-90fb7fdea8d5', // aynı günkü Kanal Başlangıcı
    not: 'Palatinal:20/Bukkal:21',
  },
  randevuSil: {
    id: '2826f780-7c2c-4e28-98fd-109cbfc26a23',
    user_id: '649cc587-b27f-4f85-8b30-b6232161e815',
    hasta: 'Oğuzhan Akınç',
    tarih: '2026-09-19',
    saat: '21:30',
    durum: 'Tamamlandı',
  },
  tarifeAlt: { islem_adi: 'Kanal İçi Pansuman / İlaç Değişimi', eski: 'Kanal Tedavisi', yeni: 'Diğer' },
};
const ekPlan = { notTasima: null, randevuSil: null, tarifeAlt: [], uyarilar: [] };
{
  const { araId, hedefId, not } = EK.notTasima;
  const [hedef] = await q(`select id::text as id, hasta, dis_no, tarih, islem, not_text from public.kayitlar where id = ${lit(hedefId)}::uuid`);
  const ara = kanalRows.find((r) => r.id === araId);
  if (!hedef) ekPlan.uyarilar.push('notTasima: hedef Kanal Başlangıcı bulunamadı');
  else if (hedef.hasta !== 'Yücel Ünlü' || hedef.tarih !== '2026-11-27' || kanalAdimTuru(hedef.islem)?.adim !== 'baslangic' || !parseRecordTeeth(hedef.dis_no).includes(15)) {
    ekPlan.uyarilar.push(`notTasima: hedef satır beklenenle eşleşmiyor ${JSON.stringify(hedef)}`);
  } else {
    const m = parseNoteMetadata(hedef.not_text);
    if (!m.cleanNote.includes(not)) {
      if (!ara || !silIds.has(araId) || !String(ara.not_text || '').includes(not)) {
        ekPlan.uyarilar.push('notTasima: kaynak ara seans silme listesinde / notuyla bulunamadı');
      } else {
        const yeniNot = buildNoteWithTags({
          not: m.cleanNote ? `${m.cleanNote} — ${not}` : not,
          isPrimsiz: m.isPrimsiz,
          isAnamnez: m.isAnamnez,
          implantBrand: m.implantBrand,
          isTarihBelirsiz: m.isTarihBelirsiz,
          revisedTo: m.revisedTo,
          teslimFormu: m.teslimFormu,
          adet: m.adet,
        });
        ekPlan.notTasima = { id: hedef.id, eskiNot: hedef.not_text, yeniNot };
      }
    }
  }
}
{
  const e = EK.randevuSil;
  const [a] = await q(`select id::text as id, user_id::text as user_id, hasta, tarih::text as tarih, baslangic_saati::text as saat, islem, durum
                       from public.randevular where id = ${lit(e.id)}::uuid`);
  if (a) {
    const k = kanalAdimTuru(a.islem);
    const eslesir =
      a.user_id === e.user_id && a.hasta === e.hasta && a.tarih === e.tarih && saatStart(a.saat) === e.saat &&
      a.durum === e.durum && k?.adim === 'ara' && k?.tur === 'normal';
    if (eslesir) ekPlan.randevuSil = a;
    else ekPlan.uyarilar.push(`randevuSil: satır beklenenle eşleşmiyor, silinmeyecek ${JSON.stringify(a)}`);
  }
}
ekPlan.tarifeAlt = await q(`select id::text as id, islem_adi, alt_kategori from public.tarife
                            where islem_adi = ${lit(EK.tarifeAlt.islem_adi)} and alt_kategori = ${lit(EK.tarifeAlt.eski)}`);

// Katalogda olmayan serbest metin kanal adları (ör. MacroDental'den gelen "kanal dolum"); dokunulmaz
const bilinenAdlar = new Set(
  [
    ...OLD_NAMES,
    ...Object.values(LEGACY_ENDO_RENAMES),
    'Kanal İçi Pansuman / İlaç Değişimi',
    'Kanal Başlangıcı (RT)',
    'Kanal Ara Seansı (RT)',
    'Kanal İçi Pansuman / İlaç Değişimi (RT)',
    'Kanal Dolumu (RT)',
    'Kanal Dolumu — Tek Kanallı (Obturasyon)',
    'Kanal Dolumu — Çok Kanallı (Obturasyon)',
    'Kanal Tedavisi Yenileme (Retreatment)',
    'Kanal Tedavisi (Anamnez)',
    'Kanal Üstü Dolgu',
    'Kanal',
    'Süt Dişi Kanal Tedavisi (Pulpektomi)',
  ].map(lower)
);
const serbestAdlar = (
  await q(`select 'kayitlar' as tablo, islem as ad, count(*)::int as n from public.kayitlar where islem ilike '%kanal%' group by 2
           union all select 'randevular', islem, count(*)::int from public.randevular where islem ilike '%kanal%' group by 2
           union all select 'tedavi_planlari', islem, count(*)::int from public.tedavi_planlari where islem ilike '%kanal%' group by 2`)
).filter((r) => !bilinenAdlar.has(lower(r.ad)));
const notEskiAd = (
  await q(`select count(*)::int as n from public.kayitlar where not_text like any (array[${inList(OLD_NAMES.map((n) => `%${n}%`))}])`)
)[0]?.n;

// ---------------------------------------------------------------------------
// 4. Rapor
// ---------------------------------------------------------------------------
console.log('[5/5] Rapor hazırlanıyor...');
const hr = (s) => console.log(`\n=== ${s} ${'='.repeat(Math.max(0, 70 - s.length))}`);
const renameRaporu = Object.entries(renameRows).map(([k, rows]) => ({
  kolon: k,
  toplam: rows.length,
  adlara: Object.fromEntries(OLD_NAMES.map((n) => [n, rows.filter((r) => r.ad === n).length])),
}));
const tarifeRename = (renameRows['tarife.islem_adi'] || []).filter((r) => tarifeRenameIds.has(r.id));
const turSay = (arr) =>
  `normal ${arr.filter((r) => r._k.tur === 'normal').length} / RT ${arr.filter((r) => r._k.tur === 'rt').length}`;

hr('1. AD GÜNCELLEMESİ');
renameRaporu.forEach((r) => {
  console.log(`  ${r.kolon.padEnd(30)} ${String(r.toplam).padStart(5)} satır`);
  Object.entries(r.adlara).forEach(([n, c]) => c && console.log(`      ${n} → ${LEGACY_ENDO_RENAMES[n]}: ${c}`));
});
console.log(`  tarife: güvenle yeniden adlandırılacak ${tarifeRename.length}, çakışma ${tarifeCakisma.length}`);
tarifeKanal
  .filter((r) => OLD_NAMES.includes(r.islem_adi) || /^kanal( dolumu| başlangıcı| ara seansı)?$/i.test(lower(r.islem_adi)) || lower(r.islem_adi) === 'kanal')
  .forEach((r) =>
    console.log(`      ${r.islem_adi} | prim ${r.birim_prim} | ücret ${r.hasta_ucreti} | ${r.kategori} › ${r.alt_kategori}${OLD_NAMES.includes(r.islem_adi) ? ` → "${LEGACY_ENDO_RENAMES[r.islem_adi]}" (prim/ücret korunur)` : ''}`)
  );
tarifeCakisma.forEach((c) => {
  console.log(`   ! ÇAKIŞMA klinik ${c.user_id.slice(0, 8)}…: "${c.eskiAd}" (${c.eski.length}) ve "${c.yeniAd}" (${c.yeni.length}) birlikte`);
  [...c.eski, ...c.yeni].forEach((r) =>
    console.log(`       - ${r.islem_adi} | prim ${r.birim_prim} | ücret ${r.hasta_ucreti} | ${r.kategori} › ${r.alt_kategori}`)
  );
});
console.log('  Tüm tablolarda metin taraması (eski tam ad / parantez terimi geçen satır):');
textScan
  .filter((r) => r.eski_ad || r.terim)
  .forEach((r) => console.log(`      ${r.tablo.padEnd(30)} eski ad: ${r.eski_ad}  terim: ${r.terim}`));
console.log(`  kayitlar.not_text içinde eski ad geçen (revize notu vb., DEĞİŞTİRİLMEZ): ${notEskiAd}`);
console.log(`  Bekleyen değişiklik talebi (eski/yeni değerde eski ad, DEĞİŞTİRİLMEZ): ${bekleyenTalepEskiAd.length}`);

hr('2. KAYITLAR TEMİZLİĞİ');
console.log(`  Kanal adımı kaydı (toplam): ${kanalRows.length} — başlangıç ${kanalRows.filter((r) => r._k.adim === 'baslangic').length}, ara seans ${kanalRows.filter((r) => r._k.adim === 'ara').length}, dolum ${kanalRows.filter((r) => r._k.adim === 'dolum').length}`);
console.log(`  Kapsam dışı: anamnez ${haric.anamnez.length}, revize ${haric.revize.length}, Dış Hasta (Kayıtsız) ${haric.kayitsiz.length}`);
console.log(`  2a  Silinecek otomatik Belirsiz ara seans: ${sil2a.length} (${turSay(sil2a)})`);
console.log(`  2b  Silinecek aynı gün çakışan ara seans: ${sil2b.length} (${turSay(sil2b)})`);
const dagilim = notGuncelle.reduce((a, r) => ({ ...a, [`${r.numara}.seans`]: (a[`${r.numara}.seans`] || 0) + 1 }), {});
console.log(`  2c  "N.seans" eklenecek not: ${notGuncelle.length} ${JSON.stringify(dagilim)}`);
console.log(`      Notunda zaten aynı numara olan: ${mevcutSeansAyni}`);
console.log(`  TOPLAM silinecek: ${silinecek.length}`);
console.log('  Onaylı ek işlemler:');
console.log(`      Not taşıma (Yücel Ünlü 15): ${ekPlan.notTasima ? `"${ekPlan.notTasima.eskiNot}" → "${ekPlan.notTasima.yeniNot}"` : 'bekleyen yok'}`);
console.log(`      Randevu silme (Oğuzhan Akınç 2026-09-19 21:30): ${ekPlan.randevuSil ? `${ekPlan.randevuSil.id} | ${ekPlan.randevuSil.islem}` : 'bekleyen yok'}`);
console.log(`      Tarife alt kategori → "${EK.tarifeAlt.yeni}": ${ekPlan.tarifeAlt.length}`);
ekPlan.uyarilar.forEach((u) => console.log(`   ! ${u}`));
const bekleyenToplam =
  Object.entries(renameRows)
    .filter(([k]) => ['kayitlar', 'randevular','tedavi_planlari', 'tarife'].includes(k.split('.')[0]))
    .reduce((s, [k, rows]) => s + rows.filter((r) => !silIds.has(r.id) && (!k.startsWith('tarife.') || tarifeRenameIds.has(r.id))).length, 0) +
  silinecek.length +
  notGuncelle.length +
  (ekPlan.notTasima ? 1 : 0) +
  (ekPlan.randevuSil ? 1 : 0) +
  ekPlan.tarifeAlt.length;
console.log(`  BEKLEYEN TOPLAM DEĞİŞİKLİK: ${bekleyenToplam}`);

hr('3. EDGE CASE / ONAY GEREKENLER');
const edges = [
  ['Belirsiz tarihli, otomatik OLMAYAN ara seans (silinmez, numaralanmaz)', [...belirsizManuel.values()].map(brief)],
  ['Çok dişli ara seans — KISMİ aynı gün çakışması (silinmez, elle karar)', kismiCakisma],
  ['Çok dişli ara seans — TÜM dişleri çakıştığı için silinecek', sil2b.filter((r) => r._teeth.length > 1).map(brief)],
  ['Çok dişli satırda dişlere göre farklı seans numarası (not eklenmez)', numaraCelisen],
  ['Notunda farklı "N.seans" olan (değiştirilmez)', mevcutSeansCelisen],
  ['Aynı gün aynı dişte birden fazla ara seans (kalanlar; sırayla numaralanır)', ayniGunCoklu],
  ['Aynı gün aynı dişte normal + RT ara seans karışık', normalRtKarisik],
  ['Tarihli dolumdan SONRA gelen ara seans (yeni tedavi dönemi olabilir; numara kesintisiz devam eder)', dolumSonrasi],
  ['Diş numarası okunamayan tarihli ara seans (dokunulmaz)', disNoYok.map(brief)],
  ['Dış Hasta (Kayıtsız) kanal kayıtları (dokunulmaz)', haric.kayitsiz.map(brief)],
  ['Silinecek ama prim/ücreti > 0 olan kayıt', paraliSilinecek],
  ['Silinecek ve notu DOLU olan kayıt (not kaybolur; gerekirse aynı günkü başlangıca taşıyın)', notluSilinecek],
  ['Katalogda olmayan serbest metin kanal adı (dokunulmaz)', serbestAdlar],
  ['Silinecek kayda bağlı tedavi planı (tamamlanan_kayit_id NULL olur)', planBagli],
  ['Silinecek kayda bağlı BEKLEYEN değişiklik talebi', talepBagli],
  ['Silinecek aynı gün ara seansın randevusu (çizelgede kalır)', randevuBagli],
  ['Bekleyen değişiklik talebinde eski ad', bekleyenTalepEskiAd],
  [
    'Tarife çakışması',
    tarifeCakisma.map((c) => ({
      klinik: c.user_id,
      ad: c.yeniAd,
      eski: c.eski.map((r) => ({ prim: r.birim_prim, ucret: r.hasta_ucreti })),
      yeni: c.yeni.map((r) => ({ prim: r.birim_prim, ucret: r.hasta_ucreti })),
    })),
  ],
];
edges.forEach(([baslik, list]) => {
  console.log(`  [${String(list.length).padStart(4)}] ${baslik}`);
  list.slice(0, 8).forEach((x) => console.log(`         ${JSON.stringify(x)}`));
  if (list.length > 8) console.log(`         … +${list.length - 8} (tam liste rapor dosyasında)`);
});

hr('4. ÖRNEKLER');
console.log('  Silinecek (ilk 20):');
silinecek.slice(0, 20).forEach((r) =>
  console.log(
    `   - [${silIds.has(r.id) && sil2a.includes(r) ? '2a' : '2b'}] ${r.hasta} | diş ${r.dis_no} | ${r.tarih} ${r.saat || ''} | ${r.islem} | not: "${r.not_text}"${r._yanindaki ? ` | aynı gün: ${r._yanindaki.join(', ')}` : ''}`
  )
);
console.log('  2b örnekleri (ilk 15):');
sil2b.slice(0, 15).forEach((r) =>
  console.log(`   - ${r.hasta} | diş ${r.dis_no} | ${r.tarih} ${r.saat || ''} | ${r.islem} | aynı gün: ${r._yanindaki.join(', ')} | not: "${r.not_text}"`)
);
console.log('  Not güncellemesi (ilk 20):');
notGuncelle
  .slice(0, 20)
  .forEach((r) => console.log(`   - ${r.hasta} | diş ${r.dis} | ${r.tarih} | ${r.islem} | "${r.eskiNot}" → "${r.yeniNot}"`));

const report = {
  createdAt: new Date().toISOString(),
  mode: APPLY ? 'apply' : 'dry-run',
  ref: REF,
  rename: { kolonlar: renameRaporu, tarifeRenameIds: [...tarifeRenameIds], tarifeCakisma, textScan, notEskiAd, bekleyenTalepEskiAd },
  cleanup: {
    kanalKayit: kanalRows.length,
    haric: Object.fromEntries(Object.entries(haric).map(([k, v]) => [k, v.length])),
    sil2a: sil2a.map(brief),
    sil2b: sil2b.map((r) => ({ ...brief(r), cakisanDisler: r._cakisan, yanindaki: r._yanindaki })),
    notGuncelle,
    mevcutSeansAyni,
  },
  ekIslemler: ekPlan,
  bekleyenToplam,
  edges: Object.fromEntries(edges),
};
await fs.mkdir(path.join(rootDir, 'backups'), { recursive: true });
const reportPath = path.join(rootDir, 'backups', `endo-duzenleme-${APPLY ? 'apply' : 'dryrun'}-${stamp}.json`);
await fs.writeFile(reportPath, JSON.stringify(report, null, 2), 'utf8');
console.log(`\nTam rapor: ${reportPath}`);

if (!APPLY) {
  console.log('\nDRY-RUN: veritabanına hiçbir şey yazılmadı. Uygulamak için: node scripts/endo-duzenleme.mjs --apply');
  process.exit(0);
}

// ---------------------------------------------------------------------------
// 5. APPLY
// ---------------------------------------------------------------------------
const { createClient } = await import('@supabase/supabase-js');
const envText = await fs.readFile(path.join(rootDir, '.env'), 'utf8').catch(() => '');
const getEnv = (k) =>
  process.env[k] || (envText.match(new RegExp(`^${k}=(.*)$`, 'm')) || [])[1]?.trim().replace(/^["']|["']$/g, '');
const url = getEnv('VITE_SUPABASE_URL') || `https://${REF}.supabase.co`;
let serviceKey = getEnv('SUPABASE_SERVICE_ROLE_KEY');
if (!serviceKey) {
  const res = runCli(['projects', 'api-keys', `--remote=${REF}`, '--reveal', '--output-format', 'json']);
  const keys = JSON.parse(res.stdout.slice(res.stdout.indexOf('{'))).keys;
  serviceKey = keys.find((k) => k.name === 'service_role')?.api_key;
}
if (!serviceKey) throw new Error('service_role anahtarı bulunamadı.');
const db = createClient(url, serviceKey, { auth: { persistSession: false } });

// Geri alma: dokunulan tüm satırların orijinali
const renameIds = (k) => (renameRows[k] || []).map((r) => r.id);
const touchedKayit = new Set([
  ...silIdList,
  ...notGuncelle.map((r) => r.id),
  ...renameIds('kayitlar.islem'),
  ...(ekPlan.notTasima ? [ekPlan.notTasima.id] : []),
]);
const fetchByIds = async (table, ids) => {
  const out = [];
  for (const part of chunk([...ids], 200)) {
    const { data, error } = await db.from(table).select('*').in('id', part);
    if (error) throw error;
    out.push(...data);
  }
  return out;
};
const rollback = {
  kayitlar: await fetchByIds('kayitlar', touchedKayit),
  randevular: await fetchByIds('randevular', [
    ...new Set([...renameIds('randevular.islem'), ...(ekPlan.randevuSil ? [ekPlan.randevuSil.id] : [])]),
  ]),
  tedavi_planlari: await fetchByIds('tedavi_planlari', renameIds('tedavi_planlari.islem')),
  tarife: await fetchByIds('tarife', [...new Set([...tarifeRenameIds, ...ekPlan.tarifeAlt.map((r) => r.id)])]),
  ekIslemler: ekPlan,
};
const rollbackPath = path.join(rootDir, 'backups', `endo-duzenleme-rollback-${stamp}.json`);
await fs.writeFile(rollbackPath, JSON.stringify(rollback, null, 2), 'utf8');
console.log(`\nGeri alma dosyası (orijinal satırlar): ${rollbackPath}`);

const sonuc = { ek: {}, rename: {}, silinen: 0, notGuncellenen: 0, hatalar: [] };
if (ekPlan.uyarilar.length) {
  console.error('Ek işlem uyarıları var, uygulama durduruldu:', ekPlan.uyarilar);
  process.exit(1);
}
// 5.0a Not taşıma (ara seans silinmeden ÖNCE; not bu arada değişmediyse)
if (ekPlan.notTasima) {
  const { data, error } = await db
    .from('kayitlar')
    .update({ not_text: ekPlan.notTasima.yeniNot })
    .eq('id', ekPlan.notTasima.id)
    .eq('not_text', ekPlan.notTasima.eskiNot)
    .select('id');
  if (error || data.length !== 1) {
    console.error('Not taşıma başarısız, uygulama durduruldu:', error?.message || 'satır değişmiş');
    process.exit(1);
  }
  sonuc.ek.notTasima = 1;
}
// 5.0b Randevu silme (id + hasta + tarih + islem + durum birebir)
if (ekPlan.randevuSil) {
  const a = ekPlan.randevuSil;
  const { data, error } = await db
    .from('randevular')
    .delete()
    .eq('id', a.id)
    .eq('user_id', a.user_id)
    .eq('hasta', a.hasta)
    .eq('tarih', a.tarih)
    .eq('islem', a.islem)
    .eq('durum', a.durum)
    .select('id');
  if (error) sonuc.hatalar.push(`randevu silme: ${error.message}`);
  else sonuc.ek.randevuSilinen = data.length;
}
// 5.0c Tarife alt kategori
if (ekPlan.tarifeAlt.length) {
  const { data, error } = await db
    .from('tarife')
    .update({ alt_kategori: EK.tarifeAlt.yeni })
    .in('id', ekPlan.tarifeAlt.map((r) => r.id))
    .eq('islem_adi', EK.tarifeAlt.islem_adi)
    .eq('alt_kategori', EK.tarifeAlt.eski)
    .select('id');
  if (error) sonuc.hatalar.push(`tarife alt kategori: ${error.message}`);
  else sonuc.ek.tarifeAlt = data.length;
}
// 5.1 Ad güncellemesi (tarife yalnızca çakışmasız satırlar); silinecek kayıtlar atlanır
for (const [k, rows] of Object.entries(renameRows)) {
  const [table, col] = k.split('.');
  if (!['kayitlar', 'randevular', 'tedavi_planlari', 'tarife'].includes(table)) continue;
  let n = 0;
  for (const oldName of OLD_NAMES) {
    const ids = rows
      .filter((r) => r.ad === oldName && !silIds.has(r.id) && (table !== 'tarife' || tarifeRenameIds.has(r.id)))
      .map((r) => r.id);
    for (const part of chunk(ids, 200)) {
      const { data, error } = await db
        .from(table)
        .update({ [col]: LEGACY_ENDO_RENAMES[oldName] })
        .in('id', part)
        .eq(col, oldName)
        .select('id');
      if (error) sonuc.hatalar.push(`${k} ${oldName}: ${error.message}`);
      else n += data.length;
    }
  }
  sonuc.rename[k] = n;
}
// 5.2 Silme
for (const part of chunk(silIdList, 200)) {
  const { data, error } = await db.from('kayitlar').delete().in('id', part).select('id');
  if (error) sonuc.hatalar.push(`silme: ${error.message}`);
  else sonuc.silinen += data.length;
}
// 5.3 Seans notları (not bu arada değişmediyse yazılır)
for (const r of notGuncelle) {
  const { data, error } = await db
    .from('kayitlar')
    .update({ not_text: r.yeniNot })
    .eq('id', r.id)
    .eq('not_text', r.eskiNot)
    .select('id');
  if (error) sonuc.hatalar.push(`not ${r.id}: ${error.message}`);
  else if (data.length === 0) sonuc.hatalar.push(`not ${r.id}: kayıt değişmiş / bulunamadı, atlandı`);
  else sonuc.notGuncellenen += 1;
}
console.log('\nAPPLY sonucu:', JSON.stringify(sonuc, null, 2));
await fs.writeFile(
  path.join(rootDir, 'backups', `endo-duzenleme-apply-sonuc-${stamp}.json`),
  JSON.stringify(sonuc, null, 2),
  'utf8'
);
process.exit(sonuc.hatalar.length ? 1 : 0);
