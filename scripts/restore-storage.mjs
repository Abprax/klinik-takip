// full-backup.mjs ile alınan yedekteki storage dosyalarını geri yükler.
// Kullanım: node scripts/restore-storage.mjs "backups/<yedek-klasörü>" [--overwrite]
// Varsayılan: yalnızca eksik dosyaları yükler. --overwrite ile var olanların üzerine yazar.

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const rootDir = process.cwd();
const backupDir = path.resolve(rootDir, process.argv[2] || '');
const overwrite = process.argv.includes('--overwrite');

const linked = JSON.parse(await fs.readFile(path.join(rootDir, 'supabase', '.temp', 'linked-project.json'), 'utf8'));
const res = spawnSync('npx', ['--no-install', 'supabase', 'projects', 'api-keys', `--remote=${linked.ref}`, '--reveal', '--output-format', 'json'], {
  cwd: rootDir, shell: true, encoding: 'utf8', maxBuffer: 1024 * 1024 * 16,
});
const out = res.stdout || '';
const keys = JSON.parse(out.slice(out.indexOf('{'))).keys || [];
const secret = keys.find((k) => k.type === 'secret')?.api_key || keys.find((k) => k.name === 'service_role')?.api_key;
if (!secret) throw new Error('Service anahtarı alınamadı.');

const env = await fs.readFile(path.join(rootDir, '.env'), 'utf8');
const url = (env.match(/^VITE_SUPABASE_URL=(.*)$/m) || [])[1]?.trim().replace(/^["']|["']$/g, '');
const admin = createClient(url, secret, { auth: { persistSession: false } });

const manifest = JSON.parse(await fs.readFile(path.join(backupDir, 'storage', 'manifest.json'), 'utf8'));
const meta = JSON.parse(await fs.readFile(path.join(backupDir, 'storage', 'objects_meta.json'), 'utf8'));
const metaByKey = Object.fromEntries(meta.map((m) => [`${m.bucket_id}/${m.name}`, m]));

let ok = 0, skipped = 0, failed = 0;
for (const item of manifest.filter((m) => m.ok)) {
  const file = path.join(backupDir, 'storage', 'files', item.bucket, ...item.name.split('/'));
  const buf = await fs.readFile(file);
  if (crypto.createHash('sha256').update(buf).digest('hex') !== item.sha256) {
    console.error(`✗ sha256 uyuşmuyor: ${item.name}`);
    failed++;
    continue;
  }
  const contentType = metaByKey[`${item.bucket}/${item.name}`]?.metadata?.mimetype || 'application/octet-stream';
  const { error } = await admin.storage.from(item.bucket).upload(item.name, buf, { contentType, upsert: overwrite });
  if (!error) ok++;
  else if (/exists|duplicate/i.test(error.message)) skipped++;
  else { console.error(`✗ ${item.name}: ${error.message}`); failed++; }
}
console.log(`Yüklendi: ${ok}, zaten vardı: ${skipped}, hata: ${failed}`);
if (failed) process.exit(1);
