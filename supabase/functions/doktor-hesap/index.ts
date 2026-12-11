// Doktor giriş hesabı yönetimi — yalnızca kliniğin YÖNETİCİSİ çağırabilir.
// İşlemler: list | create | set_password | set_active | delete
// Service role anahtarı Supabase tarafından ortam değişkeni olarak sağlanır; istemciye asla çıkmaz.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validatePassword(pw: unknown) {
  const s = String(pw || '');
  if (s.length < 8) throw new HttpError(400, 'Şifre en az 8 karakter olmalıdır.');
  return s;
}

async function findUserByEmail(admin: SupabaseClient, email: string) {
  const target = email.toLowerCase();
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const hit = data.users.find((u) => (u.email || '').toLowerCase() === target);
    if (hit) return hit;
    if (data.users.length < 200) break;
  }
  return null;
}

// Var olan bir hesabın doktor olarak bağlanmasına yalnızca hesabın kendi verisi yoksa izin verilir
// (başka bir kliniğin yöneticisini ele geçirmeyi önler).
async function assertLinkableExistingUser(admin: SupabaseClient, userId: string) {
  const { data: m, error } = await admin
    .from('klinik_uyeleri')
    .select('rol, klinik_id')
    .eq('auth_user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (m && !(m.rol === 'yonetici' && m.klinik_id === userId)) {
    throw new HttpError(409, 'Bu e-posta adresi zaten başka bir kliniğe/doktora bağlı.');
  }
  for (const table of ['doktorlar', 'hastalar', 'kayitlar', 'randevular']) {
    const { count, error: cErr } = await admin
      .from(table)
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId);
    if (cErr) throw cErr;
    if ((count || 0) > 0) {
      throw new HttpError(409, 'Bu e-posta ile kayıtlı, kendi verisi olan bir hesap var; doktor hesabı yapılamaz.');
    }
  }
}

async function getClinicDoctorMember(admin: SupabaseClient, klinikId: string, authUserId: string) {
  const { data, error } = await admin
    .from('klinik_uyeleri')
    .select('auth_user_id, doktor_id, aktif, rol, klinik_id')
    .eq('auth_user_id', authUserId)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.klinik_id !== klinikId || data.rol !== 'doktor') {
    throw new HttpError(404, 'Doktor hesabı bulunamadı.');
  }
  return data;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Yalnızca POST desteklenir.' }, 405);

  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (!token) throw new HttpError(401, 'Oturum bulunamadı.');
    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    if (userErr || !userData?.user) throw new HttpError(401, 'Oturum geçersiz. Lütfen tekrar giriş yapın.');
    const caller = userData.user;

    // Çağıran yönetici mi? Üyelik kaydı yoksa kendi kliniğinin yöneticisidir.
    const { data: callerMember, error: mErr } = await admin
      .from('klinik_uyeleri')
      .select('rol, klinik_id, aktif')
      .eq('auth_user_id', caller.id)
      .maybeSingle();
    if (mErr) throw mErr;
    const isAdmin = !callerMember || (callerMember.rol === 'yonetici' && callerMember.aktif);
    if (!isAdmin) throw new HttpError(403, 'Bu işlem için yönetici yetkisi gerekir.');
    const klinikId: string = callerMember?.klinik_id || caller.id;

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || '');

    if (action === 'list') {
      const { data: members, error } = await admin
        .from('klinik_uyeleri')
        .select('auth_user_id, doktor_id, aktif, created_at')
        .eq('klinik_id', klinikId)
        .eq('rol', 'doktor');
      if (error) throw error;
      const accounts = [];
      for (const m of members || []) {
        const { data: u } = await admin.auth.admin.getUserById(m.auth_user_id);
        accounts.push({
          authUserId: m.auth_user_id,
          doktorId: m.doktor_id,
          aktif: m.aktif,
          email: u?.user?.email || '',
          lastSignInAt: u?.user?.last_sign_in_at || '',
          createdAt: m.created_at,
        });
      }
      return json({ accounts });
    }

    if (action === 'create') {
      const doktorId = String(body?.doktor_id || '');
      const email = String(body?.email || '').trim().toLowerCase();
      if (!doktorId) throw new HttpError(400, 'Doktor seçilmedi.');
      if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Geçerli bir e-posta adresi giriniz.');

      const { data: doc, error: dErr } = await admin
        .from('doktorlar')
        .select('id, user_id')
        .eq('id', doktorId)
        .maybeSingle();
      if (dErr) throw dErr;
      if (!doc || doc.user_id !== klinikId) throw new HttpError(404, 'Doktor bu klinikte bulunamadı.');

      const { data: existingLink } = await admin
        .from('klinik_uyeleri')
        .select('auth_user_id')
        .eq('doktor_id', doktorId)
        .maybeSingle();
      if (existingLink) throw new HttpError(409, 'Bu doktorun zaten bir giriş hesabı var.');

      let userId = '';
      let created = false;
      const existing = await findUserByEmail(admin, email);
      if (existing) {
        if (existing.id === caller.id) throw new HttpError(400, 'Kendi yönetici hesabınızı doktor yapamazsınız.');
        await assertLinkableExistingUser(admin, existing.id);
        userId = existing.id;
        if (body?.password) {
          const { error: pErr } = await admin.auth.admin.updateUserById(userId, { password: validatePassword(body.password) });
          if (pErr) throw pErr;
        }
      } else {
        const password = validatePassword(body?.password);
        const { data: cu, error: cErr } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
        if (cErr || !cu?.user) throw new HttpError(400, cErr?.message || 'Hesap oluşturulamadı.');
        userId = cu.user.id;
        created = true;
      }

      const { error: upErr } = await admin.from('klinik_uyeleri').upsert(
        { auth_user_id: userId, klinik_id: klinikId, rol: 'doktor', doktor_id: doktorId, aktif: true },
        { onConflict: 'auth_user_id' }
      );
      if (upErr) {
        if (created) await admin.auth.admin.deleteUser(userId).catch(() => {});
        throw upErr;
      }
      return json({ ok: true, authUserId: userId, linkedExisting: !created });
    }

    if (action === 'set_password') {
      const m = await getClinicDoctorMember(admin, klinikId, String(body?.auth_user_id || ''));
      const { error } = await admin.auth.admin.updateUserById(m.auth_user_id, {
        password: validatePassword(body?.password),
      });
      if (error) throw error;
      return json({ ok: true });
    }

    if (action === 'set_active') {
      const m = await getClinicDoctorMember(admin, klinikId, String(body?.auth_user_id || ''));
      const { error } = await admin
        .from('klinik_uyeleri')
        .update({ aktif: Boolean(body?.aktif) })
        .eq('auth_user_id', m.auth_user_id);
      if (error) throw error;
      return json({ ok: true });
    }

    if (action === 'delete') {
      const m = await getClinicDoctorMember(admin, klinikId, String(body?.auth_user_id || ''));
      const { error: delMErr } = await admin.from('klinik_uyeleri').delete().eq('auth_user_id', m.auth_user_id);
      if (delMErr) throw delMErr;
      const { error: delUErr } = await admin.auth.admin.deleteUser(m.auth_user_id);
      if (delUErr) throw delUErr;
      return json({ ok: true });
    }

    throw new HttpError(400, 'Bilinmeyen işlem.');
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    const message = err instanceof Error ? err.message : String(err);
    return json({ error: message }, status);
  }
});
