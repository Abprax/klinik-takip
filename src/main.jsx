import { Component, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applyGorunum, readGorunum } from './lib/gorunum';
import { applyTheme, readTheme, watchSystemTheme } from './lib/theme';
import { applyUiZoom, readUiZoom } from './lib/uiZoom';
import './index.css';

// Apply the saved UI zoom and theme before React mounts so there is no "flash".
applyUiZoom(readUiZoom());
applyGorunum(readGorunum());
applyTheme(readTheme());
watchSystemTheme();

// Sekmeler ayrı parçalar halinde yüklenir. Yeni sürüm yayınlandıktan sonra açık kalan eski sayfa
// artık var olmayan bir parçayı isterse sayfa bir kez yenilenir (sonsuz döngüye karşı 30 sn kilit).
window.addEventListener('vite:preloadError', (event) => {
  const KEY = 'klinik_takip_chunk_reload_at';
  const son = Number(sessionStorage.getItem(KEY)) || 0;
  if (Date.now() - son < 30000) return;
  event.preventDefault();
  sessionStorage.setItem(KEY, String(Date.now()));
  window.location.reload();
});

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-white border border-rose-200 rounded-2xl p-6 shadow-sm space-y-3">
            <h1 className="text-base font-bold text-rose-800">Uygulama Başlatılamadı</h1>
            <p className="text-xs text-slate-600">
              Beklenmeyen bir hata oluştu. Lütfen sayfayı yenileyin veya ortam değişkenlerini
              kontrol edin.
            </p>
            <pre className="text-[11px] bg-slate-100 text-slate-700 p-3 rounded-xl overflow-auto max-h-40">
              {String(this.state.error?.message || this.state.error || 'Bilinmeyen hata')}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold py-2.5 rounded-xl transition"
            >
              Sayfayı Yenile
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const isNativeApp =
  window.location.protocol === 'app:' ||
  window.location.protocol === 'file:' ||
  window.location.hostname === 'tauri.localhost' ||
  Boolean(window.__TAURI_INTERNALS__) ||
  Boolean(window.Capacitor?.isNativePlatform?.());
if ('serviceWorker' in navigator && !isNativeApp) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
