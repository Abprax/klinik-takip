// Global UI zoom (arayüz büyütme) helpers.
//
// Zoom is applied by changing the root <html> font-size as a percentage.
// Every Tailwind `rem`-based utility (text-*, p-*, gap-*, w-*, h-*, ...)
// scales with it, while `fixed` overlays and `vh`/`vw` sizes stay intact.
// This works identically on Web, the Tauri Windows EXE and Android WebView
// (unlike CSS `zoom`, which breaks fixed positioning / pointer math).

export const UI_ZOOM_STEPS = [85, 90, 95, 100, 105, 110, 115, 120, 125];
export const DEFAULT_UI_ZOOM = 100;
export const UI_ZOOM_STORAGE_KEY = 'klinik_takip_ui_zoom_v1';

const MIN_ZOOM = UI_ZOOM_STEPS[0];
const MAX_ZOOM = UI_ZOOM_STEPS[UI_ZOOM_STEPS.length - 1];

/** Snap any value to the closest valid zoom step (85..125). */
export function clampUiZoom(percent) {
  const n = Number(percent);
  if (!Number.isFinite(n)) return DEFAULT_UI_ZOOM;
  const bounded = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, n));
  let best = UI_ZOOM_STEPS[0];
  for (const step of UI_ZOOM_STEPS) {
    if (Math.abs(step - bounded) < Math.abs(best - bounded)) best = step;
  }
  return best;
}

export function readUiZoom() {
  try {
    const raw = window.localStorage.getItem(UI_ZOOM_STORAGE_KEY);
    if (raw == null || raw === '') return DEFAULT_UI_ZOOM;
    return clampUiZoom(Number.parseInt(raw, 10));
  } catch {
    return DEFAULT_UI_ZOOM;
  }
}

export function applyUiZoom(percent) {
  const clamped = clampUiZoom(percent);
  try {
    document.documentElement.style.fontSize = `${clamped}%`;
  } catch {
    /* noop (SSR / no DOM) */
  }
  return clamped;
}

export function saveUiZoom(percent) {
  const clamped = clampUiZoom(percent);
  try {
    window.localStorage.setItem(UI_ZOOM_STORAGE_KEY, String(clamped));
  } catch {
    /* storage unavailable (private mode etc.) — zoom still applies for session */
  }
  return clamped;
}

/** Move `delta` steps (e.g. +1 / -1) along UI_ZOOM_STEPS from `current`. */
export function stepUiZoom(current, delta) {
  const idx = UI_ZOOM_STEPS.indexOf(clampUiZoom(current));
  const nextIdx = Math.min(UI_ZOOM_STEPS.length - 1, Math.max(0, idx + Math.trunc(Number(delta) || 0)));
  return UI_ZOOM_STEPS[nextIdx];
}

export const UI_ZOOM_MIN = MIN_ZOOM;
export const UI_ZOOM_MAX = MAX_ZOOM;
