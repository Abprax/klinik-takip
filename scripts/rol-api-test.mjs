// Rol sistemi uçtan uca API testi (gerçek REST / Storage / Edge Function üzerinden).
// Yönetici ve doktor hesapları için e-posta göndermeden oturum açar (admin generateLink + verifyOtp).
// Kalıcı değişiklik bırakmaz: oluşturduğu test dosyalarını/kayıtları siler.
// Kullanım: node scripts/rol-api-test.mjs <yonetici-email> <doktor-email>
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';

const [adminEmail, doctorEmail] = process.argv.slice(2);
if (!adminEmail || !doctorEmail) {
  console.error('Kullanım: node scripts/rol-api-test.mjs <yonetici-email> <doktor-email>');
  process.exit(1);
}
const root = process.cwd();
const env = await fs.readFile(path.join(root, '.env'), 'utf8');
const getEnv = (k) => (env.match(new RegExp(`^${k}=(.*)$`, 'm')) || [])[1]?.trim().replace(/^["']|["']$/g, '');
const url = getEnv('VITE_SUPABASE_URL');
const anon = getEnv('VITE_SUPABASE_ANON_KEY');
const ref = JSON.parse(await fs.readFile(path.join(root, 'supabase', '.temp', 'linked-project.json'), 'utf8')).ref;
const res = spawnSync('npx', ['--no-install', 'supabase', 'projects', 'api-keys', `--remote=${ref}`, '--reveal', '--output-format', 'json'], { cwd: root, shell: true, encoding: 'utf8' });
const keys = JSON.parse(res.stdout.slice(res.stdout.indexOf('{'))).keys;
const service = keys.find((k) => k.name === 'service_role').api_key;
const admin = createClient(url, service, { auth: { persistSession: false } });

async function sessionFor(email) {
  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (error) throw error;
  const c = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: vErr } = await c.auth.verifyOtp({ token_hash: data.properties.hashed_token, type: 'magiclink' });
  if (vErr) throw vErr;
  return c;
}

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
};
const fnErr = async (error) => {
  try { return (await error.context.json()).error; } catch { return error?.message; }
};

const Y = await sessionFor(adminEmail);
const D = await sessionFor(doctorEmail);
const { data: yUser } = await Y.auth.getUser();
const { data: dMember } = await D.from('klinik_uyeleri').select('*').maybeSingle();
check('Doktor üyelik satırını okur', dMember?.rol === 'doktor', JSON.stringify({ rol: dMember?.rol }));
const klinik = dMember.klinik_id;
check('Yönetici = klinik sahibi', yUser.user.id === klinik);

// Edge function
{
  const { data, error } = await Y.functions.invoke('doktor-hesap', { body: { action: 'list' } });
  check('Yönetici doktor hesaplarını listeler', !error && Array.isArray(data?.accounts), error ? await fnErr(error) : `${data.accounts.length} hesap: ${data.accounts.map((a) => a.email).join(', ')}`);
}
{
  const { error } = await D.functions.invoke('doktor-hesap', { body: { action: 'list' } });
  check('Doktor hesap yönetimini çağıramaz', Boolean(error), error ? await fnErr(error) : 'İZİN VERİLDİ');
}
{
  const { error } = await Y.functions.invoke('doktor-hesap', { body: { action: 'create', doktor_id: dMember.doktor_id, email: 'x@example.invalid', password: '12345678' } });
  check('Aynı doktora ikinci hesap açılamaz', Boolean(error), error ? await fnErr(error) : 'İZİN VERİLDİ');
}

// REST
{
  const { data: g } = await D.from('kayitlar_gorunum').select('doktor_id, toplam_prim');
  const leaked = (g || []).filter((r) => r.doktor_id !== dMember.doktor_id && r.toplam_prim !== null);
  check('Doktor başka hekim primini göremez (REST)', g?.length > 0 && leaked.length === 0, `${g?.length} kayıt, sızan ${leaked.length}`);
  const { data: odm, error: oErr } = await D.from('odemeler').insert({ hasta: '__API_TEST__', tarih: '2026-01-01', tutar: 1 }).select();
  check('Doktor ödeme ekleyemez (REST)', Boolean(oErr) && !odm, oErr?.message);
  const { data: tr } = await D.from('tarife').update({ birim_prim: 1 }).neq('id', '00000000-0000-0000-0000-000000000000').select('id');
  check('Doktor tarife değiştiremez (REST)', (tr || []).length === 0);
}

// Storage
const testPath = `${klinik}/__rol_api_test__${Date.now()}.txt`;
{
  const { error } = await D.storage.from('hasta-filmleri').upload(testPath, new Blob(['test'], { type: 'image/png' }), { contentType: 'image/png' });
  check('Doktor klinik klasörüne yükler', !error, error?.message);
  const { error: e2 } = await D.storage.from('hasta-filmleri').upload(`${dMember.auth_user_id}/__x__.png`, new Blob(['x'], { type: 'image/png' }), { contentType: 'image/png' });
  check('Doktor başka klasöre yükleyemez', Boolean(e2), e2?.message);
  const { data: otherFilm } = await D.from('filmler').select('storage_path, doktor_id').neq('doktor_id', dMember.doktor_id).not('storage_path', 'is', null).limit(1).maybeSingle();
  if (otherFilm?.storage_path) {
    const { data: removed } = await D.storage.from('hasta-filmleri').remove([otherFilm.storage_path]);
    const { data: stillThere } = await admin.storage.from('hasta-filmleri').list(otherFilm.storage_path.split('/').slice(0, -1).join('/'), { search: otherFilm.storage_path.split('/').pop() });
    check('Doktor başka hekimin film dosyasını silemez', (removed || []).length === 0 && (stillThere || []).length > 0, `silinen ${removed?.length || 0}`);
  }
  const { data: signed, error: sErr } = await D.storage.from('hasta-filmleri').createSignedUrl(otherFilm?.storage_path || testPath, 60);
  check('Doktor klinik filmlerini görüntüler', !sErr && Boolean(signed?.signedUrl), sErr?.message);
  // Test dosyasını yönetici siler
  const { data: rm } = await Y.storage.from('hasta-filmleri').remove([testPath]);
  check('Yönetici test dosyasını siler', (rm || []).length === 1);
}

await Y.auth.signOut();
await D.auth.signOut();
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} başarılı`);
process.exit(failed ? 1 : 0);
