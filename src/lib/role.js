// Oturum açan hesabın klinikteki rolü (yönetici / doktor).
// Asıl yetki denetimi veritabanında (RLS) yapılır; buradaki bilgi arayüzü
// role göre şekillendirmek ve doğru tabloları/yolları seçmek içindir.
import { createContext, useContext } from 'react';
import { supabase } from './supabase';

let current = null;

export async function loadCurrentRole() {
  const { data: userData, error: userErr } = await supabase.auth.getUser();
  const user = userData?.user;
  if (userErr || !user) {
    current = null;
    return null;
  }
  const { data, error } = await supabase
    .from('klinik_uyeleri')
    .select('rol, klinik_id, doktor_id, aktif')
    .eq('auth_user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  current = data
    ? {
        rol: data.aktif ? data.rol : 'pasif',
        klinikId: data.klinik_id,
        doktorId: data.doktor_id || '',
        userId: user.id,
      }
    : // Klinik üyeliği olmayan hesap hiçbir veriye erişemez (veritabanı da yetki vermez)
      { rol: 'pasif', klinikId: '', doktorId: '', userId: user.id };
  return current;
}

export function clearCurrentRole() {
  current = null;
}

export function isDoctorRole() {
  return current?.rol === 'doktor';
}

// Doktor hesabının hekim kimliği (yöneticide boş)
export function getDoktorId() {
  return isDoctorRole() ? current.doktorId : '';
}

// Storage dosya yollarının öneki = klinik kimliği
export function getKlinikId(fallbackUserId = '') {
  return current?.klinikId || fallbackUserId;
}

// Doktor kendi geçmiş tarihli işlem kaydını onaysız değiştiremez (bugün ve sonrası serbest).
export function todayIsoIstanbul() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function isRecordDirectlyEditable(tarih) {
  if (!isDoctorRole()) return true;
  const t = String(tarih || '');
  return /^\d{4}-\d{2}-\d{2}$/.test(t) && t >= todayIsoIstanbul();
}

// Bu doktor_id'ye ait kayıt üzerinde değişiklik yapılabilir mi?
export function canWriteDoctorItem(doktorId) {
  if (!current) return false;
  if (current.rol === 'yonetici') return true;
  if (current.rol === 'doktor') return Boolean(doktorId) && doktorId === current.doktorId;
  return false;
}

const DEFAULT_ROLE_VALUE = {
  rol: 'yonetici',
  isDoctor: false,
  isAdmin: true,
  doktorId: '',
  klinikId: '',
  canWrite: () => true,
};

export const RoleContext = createContext(DEFAULT_ROLE_VALUE);

export function buildRoleValue(role) {
  if (!role) return DEFAULT_ROLE_VALUE;
  const isDoctor = role.rol === 'doktor';
  return {
    rol: role.rol,
    isDoctor,
    isAdmin: role.rol === 'yonetici',
    doktorId: role.doktorId || '',
    klinikId: role.klinikId || '',
    canWrite: (doktorId) => (isDoctor ? Boolean(doktorId) && doktorId === role.doktorId : role.rol === 'yonetici'),
  };
}

export function useRole() {
  return useContext(RoleContext);
}
