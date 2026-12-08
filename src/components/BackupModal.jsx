import { useRef, useState } from 'react';
import { Cloud, Download, HardDriveDownload, RefreshCw, Upload, X } from 'lucide-react';
import * as XLSX from 'xlsx';
import { exportAllBackupData, restoreBackupData } from '../lib/api';
import { getStorageProviderInfo } from '../lib/storageAdapter';
import { toIsoDateLocal } from '../lib/utils';

export function triggerJsonDownload(data, fileName) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const ilacOzeti = (row) => ({
  ...row,
  ilaclar: Array.isArray(row.ilaclar)
    ? row.ilaclar
        .map((i) => `${i.ad} (${i.adet || 1} kutu) ${[i.kullanim, i.aciklama].filter(Boolean).join(' — ')}`)
        .join('\n')
    : row.ilaclar,
});

export function triggerExcelBackupDownload(tables, fileName) {
  const wb = XLSX.utils.book_new();
  const sheets = [
    { name: 'Doktorlar', rows: tables.doktorlar || [] },
    { name: 'Tarife', rows: tables.tarife || [] },
    {
      name: 'Hastalar',
      rows: (tables.hastalar || []).map((h) => ({
        ...h,
        doktor_gecmisi: Array.isArray(h.doktor_gecmisi) ? JSON.stringify(h.doktor_gecmisi) : h.doktor_gecmisi,
      })),
    },
    { name: 'Kayıtlar', rows: tables.kayitlar || [] },
    { name: 'Ödemeler', rows: tables.odemeler || [] },
    { name: 'Tedavi Planları', rows: tables.tedavi_planlari || [] },
    { name: 'Filmler', rows: tables.filmler || [] },
    { name: 'Vardiyalar', rows: tables.vardiyalar || [] },
    { name: 'Randevular', rows: tables.randevular || [] },
    { name: 'Notlar', rows: tables.notlar || [] },
    { name: 'Lab İşleri', rows: tables.lab_isleri || [] },
    { name: 'İlaçlar', rows: tables.ilaclar || [] },
    { name: 'Reçete Presetleri', rows: (tables.recete_presetleri || []).map(ilacOzeti) },
    { name: 'Reçeteler', rows: (tables.receteler || []).map(ilacOzeti) },
    {
      name: 'Sağlık Bilgileri',
      rows: (tables.hasta_saglik || []).map((r) => ({
        ...r,
        etiketler: Array.isArray(r.etiketler) ? r.etiketler.join(', ') : r.etiketler,
        kullandigi_ilaclar: Array.isArray(r.kullandigi_ilaclar)
          ? r.kullandigi_ilaclar.map((m) => (typeof m === 'string' ? m : m.ad)).join(', ')
          : r.kullandigi_ilaclar || '',
      })),
    },
    {
      name: 'Konsültasyonlar',
      rows: (tables.konsultasyonlar || []).map((k) => ({
        ...k,
        hastaliklar: Array.isArray(k.hastaliklar) ? k.hastaliklar.join(', ') : k.hastaliklar,
        ilaclar: Array.isArray(k.ilaclar)
          ? k.ilaclar.map((m) => (typeof m === 'string' ? m : m.ad)).join(', ')
          : k.ilaclar,
        islemler: Array.isArray(k.islemler) ? k.islemler.join(', ') : k.islemler,
      })),
    },
  ];

  sheets.forEach(({ name, rows }) => {
    const safeRows = rows.length > 0 ? rows : [{ Bilgi: 'Kayıt bulunmuyor' }];
    const ws = XLSX.utils.json_to_sheet(safeRows);
    XLSX.utils.book_append_sheet(wb, ws, name);
  });

  XLSX.writeFile(wb, fileName);
}

export default function BackupModal({
  open,
  onClose,
  onRestored,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [autoBackup, setAutoBackup] = useState(
    () => localStorage.getItem('klinik_takip_auto_backup') === 'true'
  );
  const [lastBackupAt, setLastBackupAt] = useState(
    () => localStorage.getItem('klinik_takip_last_backup_at') || ''
  );
  const restoreInputRef = useRef(null);

  if (!open) return null;

  const storageInfo = getStorageProviderInfo();

  const handleToggleAuto = (checked) => {
    setAutoBackup(checked);
    localStorage.setItem('klinik_takip_auto_backup', checked ? 'true' : 'false');
    showToast(
      checked ? '24 saatlik otomatik PC yedekleme açıldı.' : 'Otomatik yedekleme kapatıldı.',
      'success'
    );
  };

  const handleFullBackup = async () => {
    showLoading('Tüm klinik veritabanı yedekleniyor...');
    try {
      const data = await exportAllBackupData();
      const today = toIsoDateLocal(new Date());
      triggerJsonDownload(data, `KlinikTakip_Yedek_${today}.json`);
      triggerExcelBackupDownload(data.tables, `KlinikTakip_Yedek_${today}.xlsx`);

      const nowIso = new Date().toISOString();
      localStorage.setItem('klinik_takip_last_backup_at', nowIso);
      setLastBackupAt(nowIso);
      showToast('Tam yedek (JSON + Excel) indirildi.', 'success');
    } catch (err) {
      showToast(err.message || 'Yedek alınırken hata oluştu.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    showLoading('Yedek dosyası geri yükleniyor...');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await restoreBackupData(parsed);
      const summary = Object.entries(res.stats || {})
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ');
      showToast(`Geri yükleme tamamlandı (${summary || 'kayıt yok'}).`, 'success');
      await onRestored?.();
    } catch (err) {
      showToast(err.message || 'Yedek dosyası geri yüklenemedi.', 'error');
    } finally {
      hideLoading();
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  const formattedLastBackup = lastBackupAt
    ? new Date(lastBackupAt).toLocaleString('tr-TR')
    : 'Henüz alınmadı';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 py-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-5 border border-slate-100 space-y-4 my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <HardDriveDownload className="w-5 h-5 text-teal-600" />
            <h3 className="text-base font-bold text-slate-900">Lokal &amp; Google Drive Yedekleme</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Depolama ve Drive Durumu */}
        <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-sky-950">
            <Cloud className="w-4 h-4 text-sky-600" />
            Hasta Filmleri &amp; Yedek Depolama Durumu
          </div>
          <p className="text-xs text-sky-900">
            Aktif film depolama: <strong>{storageInfo.label}</strong>
          </p>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Klinik bilgisayarınızda tüm tabloları ve röntgen dosyalarını lokale kaydetmek için{' '}
            <code>npm run backup</code>, kliniğe özel Google Drive açıldığında otomatik senkronlamak
            için <code>npm run backup:drive</code> komutunu kullanın.
          </p>
        </div>

        {/* Tam Yedek Al */}
        <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 space-y-3">
          <div>
            <h4 className="text-sm font-bold text-teal-950">Tam Yedek Al (JSON + Excel)</h4>
            <p className="text-xs text-teal-800 mt-0.5">
              Tüm 16 klinik tablosunu (<code>doktorlar</code>, <code>hastalar</code>,{' '}
              <code>kayitlar</code>, <code>odemeler</code>, <code>tedavi_planlari</code>,{' '}
              <code>randevular</code>, <code>filmler</code> vb.) geri yüklenebilir JSON ve Excel
              olarak indirir.
            </p>
          </div>
          <button
            type="button"
            onClick={handleFullBackup}
            className="w-full bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold py-2.5 px-4 rounded-xl shadow-sm transition flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            Tam Yedek İndir (.json + .xlsx)
          </button>
          <div className="text-[11px] text-slate-600">
            Son yedekleme: <strong>{formattedLastBackup}</strong>
          </div>
        </div>

        {/* Otomatik Yedekleme */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-slate-800">Otomatik PC Yedekleme (24 Saat)</div>
            <div className="text-xs text-slate-500 mt-0.5">
              Masaüstü tarayıcıdan girişte son yedeğin üzerinden 24 saat geçtiyse otomatik indirir.
            </div>
          </div>
          <input
            type="checkbox"
            checked={autoBackup}
            onChange={(e) => handleToggleAuto(e.target.checked)}
            className="w-5 h-5 rounded text-teal-600 cursor-pointer shrink-0"
          />
        </div>

        {/* Geri Yükle */}
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <RefreshCw className="w-4 h-4 text-amber-700" />
            <h4 className="text-sm font-bold text-amber-950">Yedekten Geri Yükle (.json)</h4>
          </div>
          <input
            ref={restoreInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => restoreInputRef.current?.click()}
            className="w-full bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 text-sm font-semibold py-2.5 px-4 rounded-xl transition flex items-center justify-center gap-2"
          >
            <Upload className="w-4 h-4" />
            JSON Yedeği Seç ve Geri Yükle
          </button>
        </div>
      </div>
    </div>
  );
}
