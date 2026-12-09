import { Capacitor, registerPlugin } from '@capacitor/core';

const AppUpdater = registerPlugin('AppUpdater');

export const APP_VERSION = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';

export const ANDROID_UPDATE_MANIFEST_URL =
  'https://github.com/Abprax/klinik-takip/releases/latest/download/version.json';

export function isAndroidNative() {
  return (
    typeof window !== 'undefined' &&
    Capacitor.isNativePlatform() &&
    Capacitor.getPlatform() === 'android'
  );
}

export function isTauriDesktop() {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
}

export function isNativeUpdatable() {
  return isAndroidNative() || isTauriDesktop();
}

export function compareSemver(a, b) {
  const parse = (v) =>
    String(v || '')
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((n) => parseInt(n, 10) || 0);

  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < 3; i += 1) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function evaluateAndroidUpdate({ local, remote }) {
  const localCode = Number(local?.versionCode || 10000);
  const localName = String(local?.versionName || APP_VERSION);
  const remoteCode = Number(remote?.versionCode || 0);
  const hasUpdate =
    remoteCode > 0
      ? remoteCode > localCode
      : compareSemver(remote?.version, localName) > 0;

  return {
    platform: 'android',
    hasUpdate,
    currentVersion: localName,
    currentVersionCode: localCode,
    latest: remote || null,
  };
}

export async function getCurrentAndroidVersion() {
  if (!isAndroidNative()) {
    return { versionName: APP_VERSION, versionCode: 10000 };
  }
  const info = await AppUpdater.getAppVersion();
  return {
    versionName: String(info?.versionName || APP_VERSION),
    versionCode: Number(info?.versionCode || 10000),
  };
}

export async function checkForAndroidUpdate() {
  const local = await getCurrentAndroidVersion();
  const manifestUrl = `${ANDROID_UPDATE_MANIFEST_URL}?t=${Date.now()}`;

  let remote = null;
  if (isAndroidNative()) {
    const res = await AppUpdater.fetchUpdateManifest({ url: manifestUrl });
    remote = JSON.parse(res?.body || '{}');
  } else {
    const res = await fetch(manifestUrl);
    if (!res.ok) throw new Error(`Sürüm bilgisi alınamadı (HTTP ${res.status}).`);
    remote = await res.json();
  }

  return evaluateAndroidUpdate({ local, remote });
}

export async function canInstallPackages() {
  if (!isAndroidNative()) return true;
  const res = await AppUpdater.canInstallPackages();
  return Boolean(res?.allowed);
}

export async function openInstallPermissionSettings() {
  if (!isAndroidNative()) return;
  await AppUpdater.openInstallPermissionSettings();
}

export async function downloadAndInstallApk({ url, fileName, sha256 = '', onProgress }) {
  if (!isAndroidNative()) {
    throw new Error('Uygulama içi APK kurulumu yalnızca Android uygulamasında desteklenir.');
  }
  let handle = null;
  try {
    if (onProgress) {
      handle = await AppUpdater.addListener('downloadProgress', onProgress);
    }
    return await AppUpdater.downloadAndInstall({ url, fileName, sha256 });
  } finally {
    if (handle && typeof handle.remove === 'function') {
      await handle.remove();
    }
  }
}

export async function checkForDesktopUpdate() {
  if (!isTauriDesktop()) {
    return {
      platform: 'desktop',
      hasUpdate: false,
      currentVersion: APP_VERSION,
      latest: null,
      tauriUpdate: null,
    };
  }
  const { check } = await import('@tauri-apps/plugin-updater');
  const result = await check();
  if (!result) {
    return {
      platform: 'desktop',
      hasUpdate: false,
      currentVersion: APP_VERSION,
      latest: null,
      tauriUpdate: null,
    };
  }
  return {
    platform: 'desktop',
    hasUpdate: true,
    currentVersion: result.currentVersion || APP_VERSION,
    latest: {
      version: result.version,
      notes: result.body || '',
      publishedAt: result.date || '',
    },
    tauriUpdate: result,
  };
}

export async function installDesktopUpdate(tauriUpdate, { onProgress, onInstalling } = {}) {
  if (!isTauriDesktop() || !tauriUpdate) {
    throw new Error('Masaüstü güncelleme nesnesi bulunamadı.');
  }
  let done = 0;
  let total = 0;
  await tauriUpdate.downloadAndInstall((event) => {
    if (event.event === 'Started') {
      total = Number(event.data?.contentLength || 0);
      done = 0;
      onProgress?.({ progress: 0, downloadedBytes: 0, totalBytes: total });
    } else if (event.event === 'Progress') {
      done += Number(event.data?.chunkLength || 0);
      const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
      onProgress?.({ progress: pct, downloadedBytes: done, totalBytes: total });
    } else if (event.event === 'Finished') {
      onProgress?.({
        progress: 100,
        downloadedBytes: total || done,
        totalBytes: total || done,
      });
      onInstalling?.();
    }
  });
  const { relaunch } = await import('@tauri-apps/plugin-process');
  await relaunch();
}

export async function checkForAppUpdate() {
  if (isAndroidNative()) {
    return checkForAndroidUpdate();
  }
  if (isTauriDesktop()) {
    return checkForDesktopUpdate();
  }
  return {
    platform: 'web',
    hasUpdate: false,
    currentVersion: APP_VERSION,
    latest: null,
  };
}
