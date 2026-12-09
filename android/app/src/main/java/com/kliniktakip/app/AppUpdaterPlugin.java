package com.kliniktakip.app;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    private static boolean isTrustedUpdateUrl(URL url) {
        if (url == null || !"https".equalsIgnoreCase(url.getProtocol())) {
            return false;
        }
        String host = url.getHost();
        if (host == null || host.isEmpty()) {
            return false;
        }
        String lower = host.toLowerCase(Locale.US);
        return lower.equals("github.com")
                || lower.endsWith(".github.com")
                || lower.endsWith(".githubusercontent.com");
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b));
        }
        return sb.toString();
    }

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            PackageManager pm = getContext().getPackageManager();
            PackageInfo info = pm.getPackageInfo(getContext().getPackageName(), 0);
            long versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? info.getLongVersionCode()
                    : info.versionCode;
            JSObject ret = new JSObject();
            ret.put("versionName", info.versionName != null ? info.versionName : "1.0.0");
            ret.put("versionCode", versionCode);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Uygulama sürümü okunamadı: " + e.getMessage());
        }
    }

    @PluginMethod
    public void canInstallPackages(PluginCall call) {
        JSObject ret = new JSObject();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            ret.put("allowed", getContext().getPackageManager().canRequestPackageInstalls());
        } else {
            ret.put("allowed", true);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent intent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getContext().getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("İzin ayarları açılamadı: " + e.getMessage());
        }
    }

    private HttpURLConnection openWithRedirects(String rawUrl, String acceptHeader) throws Exception {
        String currentUrl = rawUrl;
        for (int i = 0; i < 6; i++) {
            URL url = new URL(currentUrl);
            if (!isTrustedUpdateUrl(url)) {
                throw new Exception("Güvenilmeyen güncelleme adresi: " + url.getHost());
            }
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(60000);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("User-Agent", "KlinikTakip-Android-Updater/1.0");
            if (acceptHeader != null) {
                conn.setRequestProperty("Accept", acceptHeader);
            }
            int code = conn.getResponseCode();
            if (
                code == HttpURLConnection.HTTP_MOVED_PERM ||
                code == HttpURLConnection.HTTP_MOVED_TEMP ||
                code == HttpURLConnection.HTTP_SEE_OTHER ||
                code == 307 ||
                code == 308
            ) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.isEmpty()) {
                    throw new Exception("Geçersiz yönlendirme (HTTP " + code + ")");
                }
                URL next = new URL(url, location);
                if (!isTrustedUpdateUrl(next)) {
                    throw new Exception("Güvenilmeyen yönlendirme adresi: " + next.getHost());
                }
                currentUrl = next.toString();
                continue;
            }
            return conn;
        }
        throw new Exception("Çok fazla HTTP yönlendirmesi.");
    }

    @PluginMethod
    public void fetchUpdateManifest(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || url.trim().isEmpty()) {
            call.reject("Güncelleme manifest URL adresi eksik.");
            return;
        }
        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                conn = openWithRedirects(url.trim(), "application/json");
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    call.reject("Sürüm bilgisi alınamadı (HTTP " + code + ").");
                    return;
                }
                try (
                    InputStream is = new BufferedInputStream(conn.getInputStream());
                    ByteArrayOutputStream bos = new ByteArrayOutputStream()
                ) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = is.read(buf)) != -1) {
                        bos.write(buf, 0, n);
                    }
                    String body = bos.toString(StandardCharsets.UTF_8.name());
                    JSObject ret = new JSObject();
                    ret.put("body", body);
                    call.resolve(ret);
                }
            } catch (Exception e) {
                call.reject("Güncelleme kontrolü başarısız: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String url = call.getString("url", "");
        String fileName = call.getString("fileName", "update.apk");
        String rawSha256 = call.getString("sha256", "");
        final String expectedSha256 = rawSha256 != null ? rawSha256.trim().toLowerCase(Locale.US) : "";

        if (url == null || url.trim().isEmpty()) {
            call.reject("APK indirme adresi eksik.");
            return;
        }
        if (fileName == null || fileName.trim().isEmpty()) {
            fileName = "update.apk";
        }
        final String safeName = fileName.replaceAll("[^a-zA-Z0-9._-]", "_");

        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                conn = openWithRedirects(url.trim(), "application/vnd.android.package-archive,*/*");
                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    call.reject("APK indirilemedi (HTTP " + code + ").");
                    return;
                }

                long totalBytes = conn.getContentLengthLong();
                File updatesDir = new File(getContext().getCacheDir(), "updates");
                if (!updatesDir.exists()) {
                    updatesDir.mkdirs();
                }
                File[] existing = updatesDir.listFiles();
                if (existing != null) {
                    for (File f : existing) {
                        if (f.isFile() && f.getName().endsWith(".apk")) {
                            f.delete();
                        }
                    }
                }

                File apkFile = new File(updatesDir, safeName);
                long downloadedBytes = 0;
                long lastEmitMs = 0;
                MessageDigest digest = !expectedSha256.isEmpty()
                        ? MessageDigest.getInstance("SHA-256")
                        : null;

                try (
                    InputStream is = new BufferedInputStream(conn.getInputStream());
                    FileOutputStream fos = new FileOutputStream(apkFile)
                ) {
                    byte[] buffer = new byte[16384];
                    int bytesRead;
                    while ((bytesRead = is.read(buffer)) != -1) {
                        fos.write(buffer, 0, bytesRead);
                        if (digest != null) {
                            digest.update(buffer, 0, bytesRead);
                        }
                        downloadedBytes += bytesRead;
                        long now = System.currentTimeMillis();
                        if (now - lastEmitMs >= 100) {
                            lastEmitMs = now;
                            int progress = totalBytes > 0
                                    ? (int) Math.min(100, (downloadedBytes * 100L) / totalBytes)
                                    : 0;
                            JSObject ev = new JSObject();
                            ev.put("progress", progress);
                            ev.put("downloadedBytes", downloadedBytes);
                            ev.put("totalBytes", totalBytes);
                            notifyListeners("downloadProgress", ev);
                        }
                    }
                    fos.flush();
                }

                if (digest != null) {
                    String actualSha256 = toHex(digest.digest());
                    if (!actualSha256.equalsIgnoreCase(expectedSha256)) {
                        apkFile.delete();
                        call.reject("APK bütünlük doğrulaması (SHA-256) başarısız oldu.");
                        return;
                    }
                }

                JSObject doneEv = new JSObject();
                doneEv.put("progress", 100);
                doneEv.put("downloadedBytes", downloadedBytes);
                doneEv.put("totalBytes", totalBytes > 0 ? totalBytes : downloadedBytes);
                notifyListeners("downloadProgress", doneEv);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                        !getContext().getPackageManager().canRequestPackageInstalls()) {
                    call.reject("INSTALL_PERMISSION_REQUIRED");
                    return;
                }

                Uri apkUri = FileProvider.getUriForFile(
                        getContext(),
                        getContext().getPackageName() + ".fileprovider",
                        apkFile
                );
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(
                        Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK
                );
                getContext().startActivity(installIntent);

                JSObject ret = new JSObject();
                ret.put("installed", true);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("İndirme/kurulum hatası: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }
}
