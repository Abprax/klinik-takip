// Tam ve eksiksiz Supabase yedeği (Docker / pg_dump gerektirmez).
//
// Supabase CLI'nin yönetim API'si üzerinden SALT OKUNUR sorgularla:
//   - public şemasının tam yapısı (tablolar, kısıtlar, indeksler, fonksiyonlar,
//     tetikleyiciler, view'lar, RLS politikaları, yetkiler, publication)
//   - storage politikaları ve bucket tanımları
//   - public şemasındaki TÜM tabloların verisi
//   - auth.users ve auth.identities (giriş bilgileri dahil, birebir geri yükleme için)
//   - storage.objects meta verisi + tüm dosyaların kendisi (sha256 ile)
// ve bunlardan geri yükleme SQL dosyaları üretir.
//
// Kullanım:  node scripts/full-backup.mjs [etiket]
// Gereksinim: `npx supabase login` yapılmış ve proje link'lenmiş olmalı.

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const rootDir = process.cwd();
const label = (process.argv[2] || 'full').replace(/[^a-z0-9_-]/gi, '_');
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const backupDir = path.join(rootDir, 'backups', `${label}-${stamp}`);

const linked = JSON.parse(await fs.readFile(path.join(rootDir, 'supabase', '.temp', 'linked-project.json'), 'utf8'));
const REF = linked.ref;

function runCli(args) {
  const res = spawnSync('npx', ['--no-install', 'supabase', ...args], {
    cwd: rootDir,
    shell: true,
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 512,
  });
  return res;
}

function parseJsonFromOutput(text) {
  const start = text.indexOf('{');
  if (start === -1) throw new Error('JSON çıktısı bulunamadı: ' + text.slice(0, 400));
  return JSON.parse(text.slice(start));
}

let sqlCounter = 0;
async function q(sql) {
  const tmp = path.join(os.tmpdir(), `kt_backup_${process.pid}_${sqlCounter++}.sql`);
  await fs.writeFile(tmp, sql, 'utf8');
  try {
    const res = runCli(['db', 'query', `--remote=${REF}`, '--read-only', '--output-format', 'json', '-f', tmp]);
    const out = `${res.stdout || ''}`;
    let parsed;
    try {
      parsed = parseJsonFromOutput(out);
    } catch (e) {
      throw new Error(`Sorgu başarısız:\n${sql.slice(0, 300)}\n--- stdout ---\n${out.slice(0, 800)}\n--- stderr ---\n${(res.stderr || '').slice(0, 800)}`);
    }
    if (parsed._tag === 'Error' || parsed.error) {
      throw new Error(`Sorgu hatası: ${JSON.stringify(parsed.error || parsed).slice(0, 800)}\nSQL: ${sql.slice(0, 300)}`);
    }
    return parsed.rows || [];
  } finally {
    await fs.rm(tmp, { force: true });
  }
}

const writeJson = (rel, data) =>
  fs.mkdir(path.dirname(path.join(backupDir, rel)), { recursive: true }).then(() =>
    fs.writeFile(path.join(backupDir, rel), JSON.stringify(data, null, 2), 'utf8')
  );
const writeText = (rel, text) =>
  fs.mkdir(path.dirname(path.join(backupDir, rel)), { recursive: true }).then(() =>
    fs.writeFile(path.join(backupDir, rel), text, 'utf8')
  );

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const qi = (s) => '"' + String(s).replace(/"/g, '""') + '"';
const dollarTag = () => '$kt' + crypto.randomBytes(6).toString('hex') + '$';

async function main() {
  await fs.mkdir(backupDir, { recursive: true });
  console.log(`Yedek klasörü: ${backupDir}`);
  const summary = { createdAt: new Date().toISOString(), projectRef: REF, projectName: linked.name, tables: {}, auth: {}, storage: {}, schema: {} };

  // -------------------------------------------------------------------------
  // 1) ŞEMA
  // -------------------------------------------------------------------------
  console.log('\n[1/4] Şema okunuyor...');
  const columns = await q(`
    select c.relname as table_name, a.attnum, a.attname as column_name,
           format_type(a.atttypid, a.atttypmod) as data_type,
           pg_get_expr(d.adbin, d.adrelid) as default_expr,
           a.attnotnull as not_null, a.attidentity as identity, a.attgenerated as generated
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
    where n.nspname = 'public' and c.relkind in ('r','p')
    order by c.relname, a.attnum;`);
  const tablesMeta = await q(`
    select c.relname as table_name, c.relrowsecurity as rls, c.relforcerowsecurity as force_rls
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r','p') order by 1;`);
  const constraints = await q(`
    select cl.relname as table_name, con.conname, con.contype, pg_get_constraintdef(con.oid) as def,
           ref.relname as ref_table
    from pg_constraint con
    join pg_class cl on cl.oid = con.conrelid
    join pg_namespace n on n.oid = cl.relnamespace
    left join pg_class ref on ref.oid = con.confrelid
    where n.nspname = 'public'
    order by cl.relname, con.contype, con.conname;`);
  const indexes = await q(`
    select i.tablename as table_name, i.indexname, i.indexdef
    from pg_indexes i
    where i.schemaname = 'public'
      and i.indexname not in (select conname from pg_constraint where connamespace = 'public'::regnamespace)
    order by 1, 2;`);
  const functions = await q(`
    select p.proname, pg_get_function_identity_arguments(p.oid) as args, pg_get_functiondef(p.oid) as def
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prokind in ('f','p')
      and not exists (select 1 from pg_depend dp where dp.objid = p.oid and dp.deptype = 'e')
    order by 1, 2;`);
  const triggers = await q(`
    select n.nspname as schema_name, c.relname as table_name, t.tgname, pg_get_triggerdef(t.oid) as def
    from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
    where not t.tgisinternal and n.nspname in ('public','storage')
    order by 1, 2, 3;`);
  const views = await q(`select viewname, definition from pg_views where schemaname = 'public' order by 1;`);
  const policies = await q(`
    select schemaname, tablename, policyname, permissive, roles::text[] as roles, cmd, qual, with_check
    from pg_policies where schemaname in ('public','storage') order by 1, 2, 3;`);
  const grants = await q(`
    select table_name, grantee, string_agg(privilege_type, ', ' order by privilege_type) as privileges
    from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon','authenticated','service_role')
    group by 1, 2 order by 1, 2;`);
  const funcGrants = await q(`
    select p.proname, pg_get_function_identity_arguments(p.oid) as args, p.proacl::text as acl
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind in ('f','p') order by 1;`);
  const publications = await q(`select pubname, schemaname, tablename from pg_publication_tables order by 1, 2, 3;`);
  const extensions = await q(`
    select e.extname, e.extversion, n.nspname as schema from pg_extension e
    join pg_namespace n on n.oid = e.extnamespace order by 1;`);
  const buckets = await q(`select * from storage.buckets order by id;`);
  const sequences = await q(`select sequence_name from information_schema.sequences where sequence_schema='public';`);

  const schemaRaw = { columns, tablesMeta, constraints, indexes, functions, triggers, views, policies, grants, funcGrants, publications, extensions, buckets, sequences };
  await writeJson('schema/schema_raw.json', schemaRaw);
  summary.schema = {
    tables: tablesMeta.length, constraints: constraints.length, indexes: indexes.length,
    functions: functions.length, triggers: triggers.length, views: views.length,
    policies: policies.length, grants: grants.length, buckets: buckets.length,
  };

  // Policy DDL üretici
  const policySql = (p) => {
    const roles = (Array.isArray(p.roles) ? p.roles : String(p.roles || '').replace(/[{}]/g, '').split(','))
      .filter(Boolean).join(', ');
    let s = `create policy ${qi(p.policyname)} on ${qi(p.schemaname)}.${qi(p.tablename)}\n  as ${String(p.permissive).toLowerCase()} for ${String(p.cmd).toLowerCase()} to ${roles || 'public'}`;
    if (p.qual) s += `\n  using (${p.qual})`;
    if (p.with_check) s += `\n  with check (${p.with_check})`;
    return s + ';';
  };

  // schema_full.sql — sıfır bir veritabanına şemayı yeniden kurmak için
  const byTable = {};
  for (const c of columns) (byTable[c.table_name] ||= []).push(c);
  let ddl = `-- Klinik Takip tam şema yedeği\n-- Proje: ${linked.name} (${REF})\n-- Tarih: ${summary.createdAt}\n\n`;
  ddl += `-- EKLENTİLER (bilgi amaçlı)\n${extensions.map((e) => `-- ${e.extname} ${e.extversion} (${e.schema})`).join('\n')}\n\n`;
  ddl += `-- TABLOLAR\n`;
  for (const t of tablesMeta) {
    const cols = (byTable[t.table_name] || []).map((c) => {
      let line = `  ${qi(c.column_name)} ${c.data_type}`;
      if (c.generated === 's') line += ` generated always as (${c.default_expr}) stored`;
      else if (c.identity === 'a') line += ' generated always as identity';
      else if (c.identity === 'd') line += ' generated by default as identity';
      else if (c.default_expr) line += ` default ${c.default_expr}`;
      if (c.not_null) line += ' not null';
      return line;
    });
    ddl += `create table if not exists public.${qi(t.table_name)} (\n${cols.join(',\n')}\n);\n\n`;
  }
  ddl += `-- KISITLAR (PK/UNIQUE/CHECK önce, FK sonra)\n`;
  const conOrder = { p: 0, u: 1, c: 2, x: 3, f: 4 };
  for (const c of [...constraints].sort((a, b) => (conOrder[a.contype] ?? 9) - (conOrder[b.contype] ?? 9))) {
    ddl += `alter table public.${qi(c.table_name)} add constraint ${qi(c.conname)} ${c.def};\n`;
  }
  ddl += `\n-- İNDEKSLER\n${indexes.map((i) => i.indexdef + ';').join('\n')}\n\n`;
  ddl += `-- FONKSİYONLAR\n${functions.map((f) => f.def.trim() + ';').join('\n\n')}\n\n`;
  ddl += `-- VIEW'LAR\n${views.map((v) => `create or replace view public.${qi(v.viewname)} as\n${v.definition.trim()}`).join('\n\n')}\n\n`;
  ddl += `-- TETİKLEYİCİLER (public)\n${triggers.filter((t) => t.schema_name === 'public').map((t) => t.def + ';').join('\n')}\n\n`;
  ddl += `-- RLS\n${tablesMeta.map((t) => `alter table public.${qi(t.table_name)} ${t.rls ? 'enable' : 'disable'} row level security;${t.force_rls ? `\nalter table public.${qi(t.table_name)} force row level security;` : ''}`).join('\n')}\n\n`;
  ddl += `-- POLİTİKALAR (public + storage)\n${policies.map(policySql).join('\n\n')}\n\n`;
  ddl += `-- TABLO YETKİLERİ\n${grants.map((g) => `grant ${g.privileges.toLowerCase()} on public.${qi(g.table_name)} to ${g.grantee};`).join('\n')}\n\n`;
  ddl += `-- REALTIME PUBLICATION\n${publications.filter((p) => p.schemaname === 'public').map((p) => `-- alter publication ${p.pubname} add table public.${qi(p.tablename)};`).join('\n')}\n\n`;
  ddl += `-- STORAGE BUCKET'LARI\n${buckets.map((b) => `insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('${b.id}', '${b.name}', ${b.public}, ${b.file_size_limit ?? 'null'}, ${b.allowed_mime_types ? `array[${b.allowed_mime_types.map((m) => `'${m}'`).join(',')}]` : 'null'}) on conflict (id) do nothing;`).join('\n')}\n`;
  await writeText('schema/schema_full.sql', ddl);

  // rollback_policies_and_functions.sql — RLS/rol migration'ı geri almak için
  const fnKeep = new Set(functions.map((f) => `${f.proname}(${f.args})`));
  let rb = `-- RLS / ROL MIGRATION GERİ ALMA\n-- Bu yedekten SONRA eklenen public politikalarını, fonksiyonlarını, tetikleyicilerini ve view'larını siler;\n-- yedekteki politika/fonksiyon/tetikleyici/RLS durumunu birebir geri kurar. VERİYE DOKUNMAZ.\n-- Yedek: ${summary.createdAt}\n\nbegin;\n\n`;
  rb += `-- 1) Mevcut tüm public + storage politikalarını sil\ndo $$\ndeclare r record;\nbegin\n  for r in select schemaname, tablename, policyname from pg_policies where schemaname = 'public'\n    or (schemaname = 'storage' and policyname in (${policies.filter((p) => p.schemaname === 'storage').map((p) => `'${p.policyname.replace(/'/g, "''")}'`).join(', ') || "''"}))\n    or (schemaname = 'storage' and tablename = 'objects' and policyname not like 'supabase_%')\n  loop\n    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);\n  end loop;\nend $$;\n\n`;
  rb += `-- 2) Yedekte olmayan public tetikleyicileri sil\ndo $$\ndeclare r record;\nbegin\n  for r in select c.relname, t.tgname from pg_trigger t join pg_class c on c.oid = t.tgrelid\n    where c.relnamespace = 'public'::regnamespace and not t.tgisinternal\n      and (c.relname || '.' || t.tgname) not in (${triggers.filter((t) => t.schema_name === 'public').map((t) => `'${t.table_name}.${t.tgname}'`).join(', ') || "''"})\n  loop\n    execute format('drop trigger if exists %I on public.%I', r.tgname, r.relname);\n  end loop;\nend $$;\n\n`;
  rb += `-- 3) Yedekte olmayan public view'ları sil\ndo $$\ndeclare r record;\nbegin\n  for r in select viewname from pg_views where schemaname = 'public'\n    and viewname not in (${views.map((v) => `'${v.viewname}'`).join(', ') || "''"})\n  loop\n    execute format('drop view if exists public.%I cascade', r.viewname);\n  end loop;\nend $$;\n\n`;
  rb += `-- 4) Yedekteki fonksiyonları geri kur\n${functions.map((f) => f.def.trim() + ';').join('\n\n')}\n\n`;
  rb += `-- 5) Yedekteki tetikleyicileri geri kur\n${triggers.filter((t) => t.schema_name === 'public').map((t) => `drop trigger if exists ${qi(t.tgname)} on public.${qi(t.table_name)};\n${t.def};`).join('\n')}\n\n`;
  rb += `-- 6) RLS durumu\n${tablesMeta.map((t) => `alter table public.${qi(t.table_name)} ${t.rls ? 'enable' : 'disable'} row level security;`).join('\n')}\n\n`;
  rb += `-- 7) Politikaları geri kur\n${policies.map(policySql).join('\n\n')}\n\n`;
  rb += `-- 8) Yedekte olmayan public fonksiyonları sil (politikalar kaldırıldıktan sonra)\ndo $$\ndeclare r record;\nbegin\n  for r in select p.proname, pg_get_function_identity_arguments(p.oid) as args from pg_proc p\n    where p.pronamespace = 'public'::regnamespace and p.prokind in ('f','p')\n      and not exists (select 1 from pg_depend dp where dp.objid = p.oid and dp.deptype = 'e')\n      and (p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')') not in (${[...fnKeep].map((s) => `'${s.replace(/'/g, "''")}'`).join(', ') || "''"})\n  loop\n    execute format('drop function if exists public.%I(%s) cascade', r.proname, r.args);\n  end loop;\nend $$;\n\ncommit;\n`;
  await writeText('restore/rollback_policies_and_functions.sql', rb);
  console.log(`  ✓ ${tablesMeta.length} tablo, ${constraints.length} kısıt, ${indexes.length} indeks, ${functions.length} fonksiyon, ${triggers.length} tetikleyici, ${policies.length} politika`);

  // -------------------------------------------------------------------------
  // 2) VERİ (public)
  // -------------------------------------------------------------------------
  console.log('\n[2/4] public verisi okunuyor...');
  // FK'lara göre topolojik sıra
  const deps = {};
  for (const t of tablesMeta) deps[t.table_name] = new Set();
  for (const c of constraints) if (c.contype === 'f' && c.ref_table && c.ref_table !== c.table_name && deps[c.ref_table]) deps[c.table_name].add(c.ref_table);
  const order = [];
  const seen = new Set();
  const visit = (t, stack = new Set()) => {
    if (seen.has(t) || stack.has(t)) return;
    stack.add(t);
    for (const d of deps[t] || []) visit(d, stack);
    seen.add(t);
    order.push(t);
  };
  Object.keys(deps).sort().forEach((t) => visit(t));

  const counts = await q(order.map((t) => `select '${t}' as t, count(*)::bigint as n from public.${qi(t)}`).join('\nunion all\n') + ';');
  const countMap = Object.fromEntries(counts.map((r) => [r.t, Number(r.n)]));

  const tableData = {};
  for (const t of order) {
    const rows = [];
    const PAGE = 2000;
    for (let off = 0; ; off += PAGE) {
      const page = await q(`select to_jsonb(x) as r from (select * from public.${qi(t)} order by 1 offset ${off} limit ${PAGE}) x;`);
      rows.push(...page.map((p) => (typeof p.r === 'string' ? JSON.parse(p.r) : p.r)));
      if (page.length < PAGE) break;
    }
    tableData[t] = rows;
    await writeJson(`data/${t}.json`, rows);
    const ok = rows.length === countMap[t];
    summary.tables[t] = { rows: rows.length, dbCount: countMap[t], verified: ok };
    console.log(`  ${ok ? '✓' : '✗'} ${t}: ${rows.length}/${countMap[t]}`);
    if (!ok) throw new Error(`${t} satır sayısı tutmuyor!`);
  }

  // data_restore.sql — veriyi geri yüklemek için (mevcut veriyi SİLER)
  let dr = `-- VERİ GERİ YÜKLEME — public tablolarındaki MEVCUT VERİYİ SİLİP yedekteki veriyi yükler.\n-- Yedek: ${summary.createdAt}\n\nbegin;\n\n`;
  dr += `truncate ${order.map((t) => `public.${qi(t)}`).join(', ')} cascade;\n\n`;
  for (const t of order) {
    const rows = tableData[t];
    if (!rows.length) continue;
    const insertable = (byTable[t] || []).filter((c) => c.generated !== 's' && c.identity !== 'a').map((c) => c.column_name);
    const tag = dollarTag();
    const colList = insertable.map(qi).join(', ');
    dr += `insert into public.${qi(t)} (${colList})\nselect ${colList} from jsonb_populate_recordset(null::public.${qi(t)}, ${tag}${JSON.stringify(rows)}${tag}::jsonb);\n\n`;
  }
  dr += `commit;\n`;
  await writeText('restore/data_restore.sql', dr);

  // -------------------------------------------------------------------------
  // 3) AUTH
  // -------------------------------------------------------------------------
  console.log('\n[3/4] auth kullanıcıları okunuyor...');
  const authUsers = (await q(`select to_jsonb(u) as r from auth.users u order by created_at;`)).map((p) => (typeof p.r === 'string' ? JSON.parse(p.r) : p.r));
  const authIdentities = (await q(`select to_jsonb(i) as r from auth.identities i order by created_at;`)).map((p) => (typeof p.r === 'string' ? JSON.parse(p.r) : p.r));
  await writeJson('auth/users.json', authUsers);
  await writeJson('auth/identities.json', authIdentities);
  summary.auth = { users: authUsers.length, identities: authIdentities.length, emails: authUsers.map((u) => u.email) };
  console.log(`  ✓ ${authUsers.length} kullanıcı, ${authIdentities.length} kimlik`);

  // -------------------------------------------------------------------------
  // 4) STORAGE
  // -------------------------------------------------------------------------
  console.log('\n[4/4] storage dosyaları indiriliyor...');
  const objects = (await q(`select to_jsonb(o) as r from (select id, bucket_id, name, owner, owner_id, created_at, updated_at, last_accessed_at, metadata, user_metadata, version from storage.objects order by bucket_id, name) o;`)).map((p) => (typeof p.r === 'string' ? JSON.parse(p.r) : p.r));
  await writeJson('storage/objects_meta.json', objects);

  const keysRes = runCli(['projects', 'api-keys', `--remote=${REF}`, '--reveal', '--output-format', 'json']);
  const keysParsed = parseJsonFromOutput(keysRes.stdout || '');
  const keyList = Array.isArray(keysParsed) ? keysParsed : keysParsed.keys || keysParsed.api_keys || keysParsed.data || [];
  const secret =
    keyList.find((k) => k.type === 'secret' && k.api_key)?.api_key ||
    keyList.find((k) => k.name === 'service_role' && k.api_key)?.api_key;
  if (!secret) throw new Error('Service anahtarı alınamadı; storage indirilemiyor.');

  const env = await fs.readFile(path.join(rootDir, '.env'), 'utf8');
  const url = (env.match(/^VITE_SUPABASE_URL=(.*)$/m) || [])[1]?.trim().replace(/^["']|["']$/g, '');
  const admin = createClient(url, secret, { auth: { persistSession: false } });

  const manifest = [];
  let bytes = 0;
  let failed = 0;
  const CONC = 6;
  for (let i = 0; i < objects.length; i += CONC) {
    await Promise.all(
      objects.slice(i, i + CONC).map(async (o) => {
        const expected = Number(o.metadata?.size ?? -1);
        for (let attempt = 1; attempt <= 3; attempt++) {
          const { data, error } = await admin.storage.from(o.bucket_id).download(o.name);
          if (!error && data) {
            const buf = Buffer.from(await data.arrayBuffer());
            if (expected >= 0 && buf.length !== expected) {
              if (attempt < 3) continue;
              manifest.push({ bucket: o.bucket_id, name: o.name, ok: false, error: `boyut uyuşmuyor ${buf.length}/${expected}` });
              failed++;
              return;
            }
            const dest = path.join(backupDir, 'storage', 'files', o.bucket_id, ...o.name.split('/'));
            await fs.mkdir(path.dirname(dest), { recursive: true });
            await fs.writeFile(dest, buf);
            bytes += buf.length;
            manifest.push({ bucket: o.bucket_id, name: o.name, size: buf.length, sha256: sha256(buf), ok: true });
            return;
          }
          if (attempt === 3) {
            manifest.push({ bucket: o.bucket_id, name: o.name, ok: false, error: error?.message || 'bilinmeyen' });
            failed++;
          }
        }
      })
    );
    process.stdout.write(`\r  ${Math.min(i + CONC, objects.length)}/${objects.length}`);
  }
  process.stdout.write('\n');
  await writeJson('storage/manifest.json', manifest);
  summary.storage = { objects: objects.length, downloaded: objects.length - failed, failed, bytes };
  console.log(`  ${failed ? '✗' : '✓'} ${objects.length - failed}/${objects.length} dosya, ${(bytes / 1024 / 1024).toFixed(1)} MB`);

  // Storage geri yükleme betiği
  await writeText(
    'restore/README.md',
    `# Geri yükleme\n\nYedek: ${summary.createdAt} — proje ${linked.name} (${REF})\n\n` +
      `| Senaryo | Dosya |\n|---|---|\n` +
      `| Rol/RLS migration'ını geri al (veri korunur) | \`restore/rollback_policies_and_functions.sql\` |\n` +
      `| Veriyi yedekteki haline döndür (mevcut veri silinir) | \`restore/data_restore.sql\` |\n` +
      `| Sıfır projeye şemayı kur | \`schema/schema_full.sql\` |\n` +
      `| Storage dosyalarını geri yükle | \`node scripts/restore-storage.mjs "<bu klasör>"\` |\n\n` +
      `Çalıştırma: \`npx supabase db query --remote=${REF} -f <dosya>\` (onay gerektirir) veya Supabase SQL Editor.\n\n` +
      `auth/users.json ve auth/identities.json şifre hash'leri dahil birebir kopyadır; GİZLİ tutun.\n`
  );

  await writeJson('summary.json', summary);
  if (failed) throw new Error(`${failed} storage dosyası indirilemedi.`);
  console.log(`\n✓ TAM YEDEK TAMAMLANDI: ${backupDir}`);
}

main().catch((err) => {
  console.error('\n✗ YEDEK BAŞARISIZ:', err.message);
  process.exit(1);
});
