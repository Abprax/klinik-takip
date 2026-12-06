const { app, BrowserWindow, protocol, shell } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const APP_ORIGIN_HOST = 'klinik-takip';
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  let mainWindow = null;

  app.setAppUserModelId('com.kliniktakip.desktop');

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  function resolveSafeDistFile(reqUrl) {
    let pathname = '/';
    try {
      const parsed = new URL(reqUrl);
      pathname = decodeURIComponent(parsed.pathname || '/');
    } catch {
      pathname = '/';
    }

    const relPath = pathname.replace(/^\/+/, '');
    const indexHtml = path.join(DIST_DIR, 'index.html');
    if (!relPath) return indexHtml;

    const candidate = path.resolve(DIST_DIR, relPath);
    const relCheck = path.relative(DIST_DIR, candidate);
    if (!relCheck || relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
      return indexHtml;
    }

    try {
      const stat = fs.statSync(candidate);
      if (stat.isFile()) return candidate;
    } catch {
      // Fallback to index.html for SPA routes
    }
    return indexHtml;
  }

  function createMainWindow() {
    const iconPath = path.join(__dirname, '..', 'build', 'icon.png');
    mainWindow = new BrowserWindow({
      width: 1360,
      height: 860,
      minWidth: 960,
      minHeight: 640,
      title: 'Klinik Hasta & Hekim Takip',
      icon: fs.existsSync(iconPath) ? iconPath : undefined,
      autoHideMenuBar: true,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false,
      },
    });

    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
      if (!url || url === 'about:blank') {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            autoHideMenuBar: true,
            width: 720,
            height: 820,
            title: 'Yazdır',
          },
        };
      }
      if (url.startsWith('http://') || url.startsWith('https://')) {
        shell.openExternal(url).catch(() => {});
        return { action: 'deny' };
      }
      return { action: 'deny' };
    });

    mainWindow.on('closed', () => {
      mainWindow = null;
    });

    mainWindow.loadURL(`app://${APP_ORIGIN_HOST}/`);
  }

  app.whenReady().then(() => {
    protocol.handle('app', async (request) => {
      const targetFile = resolveSafeDistFile(request.url);
      try {
        const data = await fs.promises.readFile(targetFile);
        const ext = path.extname(targetFile).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        return new Response(data, {
          status: 200,
          headers: { 'Content-Type': contentType },
        });
      } catch {
        return new Response('Not Found', { status: 404 });
      }
    });

    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
