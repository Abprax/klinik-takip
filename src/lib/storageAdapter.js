import { supabase } from './supabase';

export const FILM_URL_TTL_SECONDS = 3600;
const BUCKET_NAME = 'hasta-filmleri';

export function getActiveStorageProvider() {
  const envVal = String(import.meta.env.VITE_STORAGE_PROVIDER || 'supabase').trim().toLowerCase();
  if (envVal === 'google_drive' && import.meta.env.VITE_GDRIVE_READY === 'true') {
    return 'google_drive';
  }
  return 'supabase';
}

export function getStorageProviderInfo() {
  const active = getActiveStorageProvider();
  return {
    provider: active,
    label:
      active === 'google_drive'
        ? 'Kliniğe Özel Google Drive + Lokal Yedek'
        : 'Supabase Private Storage (Lokal & Drive Senkrona Hazır)',
    googleDriveConnected: active === 'google_drive',
    bucket: BUCKET_NAME,
  };
}

export async function uploadFilmFile({ userId, storagePath, blob, contentType = 'image/jpeg' }) {
  const provider = getActiveStorageProvider();
  if (provider === 'google_drive') {
    throw new Error(
      'Google Drive canlı yükleme adaptörü henüz etkinleştirilmedi. Lütfen .env içinde VITE_STORAGE_PROVIDER=supabase kullanın.'
    );
  }

  const finalPath = storagePath.startsWith(`${userId}/`) ? storagePath : `${userId}/${storagePath}`;
  const { error } = await supabase.storage.from(BUCKET_NAME).upload(finalPath, blob, {
    contentType,
    upsert: false,
  });
  if (error) throw error;

  return {
    storageProvider: 'supabase',
    storagePath: finalPath,
    driveFileId: '',
  };
}

export async function getSignedFilmUrls(paths = []) {
  const uniquePaths = [...new Set((paths || []).filter(Boolean))];
  if (uniquePaths.length === 0) return {};

  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .createSignedUrls(uniquePaths, FILM_URL_TTL_SECONDS);

  if (error || !Array.isArray(data)) return {};
  const map = {};
  data.forEach((entry) => {
    if (entry?.path && entry?.signedUrl) {
      map[entry.path] = entry.signedUrl;
    }
  });
  return map;
}

export async function deleteFilmFile({ storagePath }) {
  if (!storagePath) return;
  const { error } = await supabase.storage.from(BUCKET_NAME).remove([storagePath]);
  if (error) throw error;
}
