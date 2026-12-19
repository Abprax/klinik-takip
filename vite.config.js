import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  base: '/',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version || '1.0.0'),
  },
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        // Seyrek değişen kütüphaneler ayrı parçada: sürüm güncellemesinde tarayıcı önbellekten kullanır
        manualChunks: {
          react: ['react', 'react-dom'],
          supabase: ['@supabase/supabase-js'],
          lucide: ['lucide-react'],
        },
      },
    },
  },
  // On binlerce dosyalı klasörler izlenirse geliştirme sunucusu açılışta dakikalarca yanıt vermiyor
  server: {
    watch: { ignored: ['**/whatsapp-bridge/**', '**/backups/**', '**/releases/**', '**/android/**', '**/src-tauri/**'] },
  },
});
