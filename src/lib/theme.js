// Gece modu (dark mode) tercihi: cihaz başına localStorage'da saklanır.
// Kayıtlı tercih yoksa işletim sisteminin açık/koyu ayarı kullanılır.

const STORAGE_KEY = 'klinik-theme';
const LIGHT_THEME_COLOR = '#0f766e';
const DARK_THEME_COLOR = '#0b1220';
// Yeni görünümde (lib/gorunum.js) adres çubuğu sayfa zeminiyle aynı renkte
const DEFTER_RENKLERI = { light: '#fafaf6', dark: '#141714' };

function systemPrefersDark() {
  try {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches === true;
  } catch {
    return false;
  }
}

export function readSavedTheme() {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === 'dark' || v === 'light' ? v : null;
  } catch {
    return null;
  }
}

export function readTheme() {
  return readSavedTheme() || (systemPrefersDark() ? 'dark' : 'light');
}

export function applyTheme(theme) {
  const dark = theme === 'dark';
  document.documentElement.classList.toggle('dark', dark);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const defter = document.documentElement.classList.contains('defter');
  meta.setAttribute(
    'content',
    defter ? DEFTER_RENKLERI[dark ? 'dark' : 'light'] : dark ? DARK_THEME_COLOR : LIGHT_THEME_COLOR
  );
}

export function saveTheme(theme) {
  try {
    window.localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Depolama kapalıysa tercih yalnızca bu oturumda geçerli olur.
  }
  applyTheme(theme);
}

// Kullanıcı bir tercih kaydetmediyse sistem teması değişince uygulamayı takip ettirir.
export function watchSystemTheme() {
  try {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    mq?.addEventListener?.('change', (e) => {
      if (!readSavedTheme()) applyTheme(e.matches ? 'dark' : 'light');
    });
  } catch {
    // matchMedia yoksa sorun değil.
  }
}
