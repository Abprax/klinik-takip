import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Kliniğe özel Google Drive senkronizasyon modülü.
 * Harici npm paketi gerektirmeden Node yerleşik crypto + fetch ile Google Drive v3 REST API kullanır.
 *
 * Desteklenen kimlik doğrulama yöntemleri (.env):
 * 1) Service Account:
 *    - GDRIVE_FOLDER_ID=...
 *    - GDRIVE_SERVICE_ACCOUNT_JSON=... (JSON dosya yolu veya tek satır ham JSON)
 * 2) OAuth2 Refresh Token:
 *    - GDRIVE_FOLDER_ID=...
 *    - GDRIVE_CLIENT_ID=...
 *    - GDRIVE_CLIENT_SECRET=...
 *    - GDRIVE_REFRESH_TOKEN=...
 */

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function getAccessTokenFromServiceAccount(rawOrPath) {
  let jsonStr = rawOrPath.trim();
  if (!jsonStr.startsWith('{')) {
    jsonStr = await fs.readFile(path.resolve(jsonStr), 'utf8');
  }
  const sa = JSON.parse(jsonStr);
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/drive.file',
      aud: 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    })
  );
  const signInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signInput);
  const signature = base64Url(signer.sign(sa.private_key));

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${signInput}.${signature}`,
    }),
  });
  if (!res.ok) {
    throw new Error(`Service Account token alınamadı: ${await res.text()}`);
  }
  const json = await res.json();
  return json.access_token;
}

async function getAccessTokenFromOAuth({ clientId, clientSecret, refreshToken }) {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) {
    throw new Error(`OAuth token yenilenemedi: ${await res.text()}`);
  }
  const json = await res.json();
  return json.access_token;
}

async function findOrCreateDriveFolder(token, name, parentId) {
  const q = [
    `name = '${name.replace(/'/g, "\\'")}'`,
    `mimeType = 'application/vnd.google-apps.folder'`,
    `'${parentId}' in parents`,
    'trashed = false',
  ].join(' and ');

  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!searchRes.ok) throw new Error(`Drive klasör araması hatası: ${await searchRes.text()}`);
  const searchJson = await searchRes.json();
  if (searchJson.files?.length > 0) return searchJson.files[0].id;

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId],
    }),
  });
  if (!createRes.ok) throw new Error(`Drive klasör oluşturma hatası: ${await createRes.text()}`);
  const created = await createRes.json();
  return created.id;
}

async function uploadFileToDrive(token, { filePath, fileName, mimeType, parentId }) {
  const q = `name = '${fileName.replace(/'/g, "\\'")}' and '${parentId}' in parents and trashed = false`;
  const checkRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const checkJson = checkRes.ok ? await checkRes.json() : { files: [] };
  const existingId = checkJson.files?.[0]?.id || null;

  const fileBuf = await fs.readFile(filePath);
  const boundary = `kliniktakip_${Date.now()}`;
  const metadata = existingId
    ? { name: fileName }
    : { name: fileName, parents: [parentId] };

  const headerPart = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
      metadata
    )}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
    'utf8'
  );
  const footerPart = Buffer.from(`\r\n--${boundary}--`, 'utf8');
  const body = Buffer.concat([headerPart, fileBuf, footerPart]);

  const url = existingId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=multipart`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

  const res = await fetch(url, {
    method: existingId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });
  if (!res.ok) {
    throw new Error(`Drive dosya yükleme hatası (${fileName}): ${await res.text()}`);
  }
  return res.json();
}

function guessMime(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.json') return 'application/json';
  if (ext === '.xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (ext === '.png') return 'image/png';
  return 'image/jpeg';
}

async function walkAndSyncDir(token, localDir, driveParentId) {
  let count = 0;
  const entries = await fs.readdir(localDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(localDir, entry.name);
    if (entry.isDirectory()) {
      const subId = await findOrCreateDriveFolder(token, entry.name, driveParentId);
      count += await walkAndSyncDir(token, fullPath, subId);
    } else if (entry.isFile()) {
      await uploadFileToDrive(token, {
        filePath: fullPath,
        fileName: entry.name,
        mimeType: guessMime(entry.name),
        parentId: driveParentId,
      });
      count += 1;
    }
  }
  return count;
}

export async function syncBackupDirectoryToDrive(localBackupDir, folderLabel) {
  const rootFolderId = String(process.env.GDRIVE_FOLDER_ID || '').trim();
  const saJson = String(process.env.GDRIVE_SERVICE_ACCOUNT_JSON || '').trim();
  const clientId = String(process.env.GDRIVE_CLIENT_ID || '').trim();
  const clientSecret = String(process.env.GDRIVE_CLIENT_SECRET || '').trim();
  const refreshToken = String(process.env.GDRIVE_REFRESH_TOKEN || '').trim();

  if (!rootFolderId || (!saJson && !(clientId && clientSecret && refreshToken))) {
    console.log('\n[Google Drive] Henüz yapılandırılmamış.');
    console.log('Kliniğe özel Google Drive hesabı açıldığında .env içine şu alanları ekleyin:');
    console.log('  GDRIVE_FOLDER_ID=<Drive Klasör ID>');
    console.log('  GDRIVE_SERVICE_ACCOUNT_JSON=<Service Account JSON yolu veya içeriği>');
    console.log('  (veya GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, GDRIVE_REFRESH_TOKEN)');
    return { skipped: true, uploadedCount: 0 };
  }

  const token = saJson
    ? await getAccessTokenFromServiceAccount(saJson)
    : await getAccessTokenFromOAuth({ clientId, clientSecret, refreshToken });

  const dateFolderId = await findOrCreateDriveFolder(token, folderLabel, rootFolderId);
  const uploadedCount = await walkAndSyncDir(token, localBackupDir, dateFolderId);
  console.log(`✓ Google Drive senkronizasyonu tamamlandı: ${uploadedCount} dosya yüklendi.`);
  return { skipped: false, uploadedCount };
}
