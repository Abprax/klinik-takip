// Görünüm seçimi: 'defter' (yeni, sade görünüm) ya da 'eski' (ilk görünüm). Cihaz başına saklanır.
// Yeni görünüm deneme aşamasında: bütün farkları <html class="defter"> altında ve components/defter
// klasöründe durur. Kalıcı olarak vazgeçilirse VARSAYILAN_GORUNUM 'eski' yapılır.
import { useSyncExternalStore } from 'react';
import { applyTheme, readTheme } from './theme';

const STORAGE_KEY = 'klinik_takip_gorunum_v1';
export const VARSAYILAN_GORUNUM = 'defter';

const dinleyiciler = new Set();

export function readGorunum() {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === 'defter' || v === 'eski' ? v : VARSAYILAN_GORUNUM;
  } catch {
    return VARSAYILAN_GORUNUM;
  }
}

export function applyGorunum(gorunum) {
  document.documentElement.classList.toggle('defter', gorunum === 'defter');
}

export function saveGorunum(gorunum) {
  try {
    window.localStorage.setItem(STORAGE_KEY, gorunum);
  } catch {
    // Depolama kapalıysa seçim yalnızca bu oturumda geçerli olur.
  }
  applyGorunum(gorunum);
  applyTheme(readTheme());
  dinleyiciler.forEach((f) => f());
}

const abone = (f) => {
  dinleyiciler.add(f);
  return () => dinleyiciler.delete(f);
};
const anlik = () => document.documentElement.classList.contains('defter');

/** Yeni görünüm açık mı? Değişince bileşen yeniden çizilir. */
export function useDefter() {
  return useSyncExternalStore(abone, anlik, () => false);
}
