import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import * as XLSX from 'xlsx';
import { syncBackupDirectoryToDrive } from './drive-sync.mjs';

async function loadEnvFile(envPath) {
  try {
    const content = await fs.readFile(envPath, 'utf8');
    content.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) return;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    });
  } catch {
    // .env yoksa process.env kullanılır
  }
}

// Veritabanından gelen (kullanıcı kaynaklı) adları güvenli dosya/klasör adına çevirir;
// "..", ayraç ve kontrol karakterleri ile yedek klasörü dışına yazmayı engeller.
function sanitizeFolderName(name, maxLen = 80) {
  return String(name || 'Bilinmeyen_Hasta')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_')
    .replace(/^\.+/, '_')
    .slice(0, maxLen)
    .replace(/[. ]+$/, '') || 'Bilinmeyen_Hasta';
}

async function run() {
  const rootDir = process.cwd();
  await loadEnvFile(path.join(rootDir, '.env'));

  const syncDrive = process.argv.includes('--sync-drive');
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  const keyToUse = serviceKey || anonKey;

  if (!supabaseUrl || !keyToUse) {
    console.error(
      'Hata: .env içinde VITE_SUPABASE_URL ve anahtar (SUPABASE_SERVICE_ROLE_KEY veya VITE_SUPABASE_ANON_KEY) tanımlı olmalıdır.'
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, keyToUse);

  if (!serviceKey && process.env.BACKUP_EMAIL && process.env.BACKUP_PASSWORD) {
    const { error: authErr } = await supabase.auth.signInWithPassword({
      email: process.env.BACKUP_EMAIL,
      password: process.env.BACKUP_PASSWORD,
    });
    if (authErr) {
      console.error('Giriş hatası:', authErr.message);
      process.exit(1);
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const baseBackupRoot = process.env.LOCAL_BACKUP_DIR
    ? path.resolve(rootDir, process.env.LOCAL_BACKUP_DIR)
    : path.join(rootDir, 'backups');
  const backupDir = path.join(baseBackupRoot, today);
  const filmsDir = path.join(backupDir, 'filmler');
  await fs.mkdir(filmsDir, { recursive: true });

  const tableNames = [
    'doktorlar',
    'doktor_primsiz_donemleri',
    'tarife',
    'hastalar',
    'orto_hastalar',
    'orto_donemler',
    'cerrahi_hastalar',
    'cerrahi_bilgilendirmeler',
    'kayitlar',
    'prim_kontrolleri',
    'implantlar',
    'implant_katalog',
    'odemeler',
    'odeme_sozleri',
    'tedavi_planlari',
    'vardiyalar',
    'randevular',
    'filmler',
    'implant_film_kararlari',
    'notlar',
    'lab_isleri',
    'ilaclar',
    'recete_presetleri',
    'receteler',
    'hasta_saglik',
    'konsultasyonlar',
    'wa_gelen_mesajlar',
  ];

  const ISTEGE_BAGLI = { orto_donemler: 'supabase_orto_donem.sql', odeme_sozleri: 'supabase_borclar.sql', doktor_primsiz_donemleri: 'supabase_primsiz_donem.sql', wa_gelen_mesajlar: 'supabase_gelen_mesajlar.sql', prim_kontrolleri: 'supabase_prim_kontrol.sql', implant_film_kararlari: 'supabase_implant_film.sql' };
  const tables = {};
  let hadError = false;
  const PAGE_SIZE = 1000;

  const fetchAll = async (tbl) => {
    const rows = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await supabase
        .from(tbl)
        .select('*')
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1);
      if (error) return { data: null, error };
      rows.push(...(data || []));
      if (!data || data.length < PAGE_SIZE) break;
    }
    return { data: rows, error: null };
  };

  for (const tbl of tableNames) {
    const { data, error } = await fetchAll(tbl);
    if (error?.code === 'PGRST205' && ISTEGE_BAGLI[tbl]) {
      console.warn(`- ${tbl} henüz kurulmamış (${ISTEGE_BAGLI[tbl]}), atlandı.`);
      tables[tbl] = [];
    } else if (error) {
      console.error(`! ${tbl} tablosu okunamadı:`, error.message);
      hadError = true;
      tables[tbl] = [];
    } else {
      tables[tbl] = data || [];
      await fs.writeFile(
        path.join(backupDir, `${tbl}.json`),
        JSON.stringify(tables[tbl], null, 2),
        'utf8'
      );
      console.log(`✓ ${tbl}: ${tables[tbl].length} kayıt yedeklendi.`);
    }
  }

  await fs.writeFile(
    path.join(backupDir, 'database.json'),
    JSON.stringify(
      { version: 3, app: 'klinik-hasta-takip', exportedAt: new Date().toISOString(), tables },
      null,
      2
    ),
    'utf8'
  );

  // Çok sekmeli Excel yedeği
  const wb = XLSX.utils.book_new();
  for (const tbl of tableNames) {
    const rows = tables[tbl].length > 0 ? tables[tbl] : [{ Bilgi: 'Kayıt yok' }];
    const normalizedRows = rows.map((r) => {
      const copy = { ...r };
      Object.keys(copy).forEach((k) => {
        if (typeof copy[k] === 'object' && copy[k] !== null) {
          copy[k] = JSON.stringify(copy[k]);
        }
      });
      return copy;
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(normalizedRows), tbl.slice(0, 31));
  }
  XLSX.writeFile(wb, path.join(backupDir, `KlinikTakip_Yedek_${today}.xlsx`));

  // Hasta filmlerini hasta adına göre klasörleyerek lokale indir
  let downloadedFilms = 0;
  for (const film of tables.filmler) {
    if (!film.storage_path) continue;
    const { data: blob, error: dlErr } = await supabase.storage
      .from('hasta-filmleri')
      .download(film.storage_path);
    if (dlErr || !blob) {
      console.warn(`! Film indirilemedi (${film.storage_path}):`, dlErr?.message || 'Bilinmeyen hata');
      continue;
    }
    const patientFolder = path.join(filmsDir, sanitizeFolderName(film.hasta));
    await fs.mkdir(patientFolder, { recursive: true });
    const safeName = sanitizeFolderName(
      `${film.film_tarihi || 'tarihsiz'}_${film.id}_${path.basename(film.storage_path)}`,
      180
    );
    const buf = Buffer.from(await blob.arrayBuffer());
    await fs.writeFile(path.join(patientFolder, safeName), buf);
    downloadedFilms++;
  }

  console.log(`\n✓ Lokal yedekleme tamamlandı: ${backupDir}`);
  console.log(`✓ İndirilen radyografi dosyası: ${downloadedFilms}`);

  if (syncDrive) {
    await syncBackupDirectoryToDrive(backupDir, today);
  }

  if (hadError) {
    console.error('\nUYARI: Bazı tablolar okunamadı, yedek EKSİK olabilir.');
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Beklenmeyen hata:', err);
  process.exit(1);
});
