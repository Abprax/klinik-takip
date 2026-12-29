import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileArchive,
  Upload,
  X,
} from 'lucide-react';
import { FILM_TYPES } from '../lib/constants';
import { getProcessedWhatsAppMessageIds, importWhatsAppFilmItem } from '../lib/api';
import { compressImageToJpeg } from '../lib/utils';
import { parseWhatsAppZipFile } from '../lib/whatsappZipParser';

export default function WhatsAppZipImportModal({
  open,
  patients = [],
  onClose,
  onImported,
  showToast,
}) {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ totalImages: 0, missingMediaCount: 0, chatFileFound: false, fileName: '' });
  const [unmatchedMode, setUnmatchedMode] = useState('queue'); // 'queue' | 'direct'
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const previewUrlsRef = useRef([]);
  const fileInputRef = useRef(null);

  const revokePreviews = () => {
    previewUrlsRef.current.forEach((u) => {
      try {
        URL.revokeObjectURL(u);
      } catch {
        // ignore
      }
    });
    previewUrlsRef.current = [];
  };

  useEffect(() => {
    if (!open) {
      revokePreviews();
      setRows([]);
      setMeta({ totalImages: 0, missingMediaCount: 0, chatFileFound: false, fileName: '' });
      setUnmatchedMode('queue');
      setParsing(false);
      setImporting(false);
      setProgress({ done: 0, total: 0 });
    }
    return () => {
      revokePreviews();
    };
  }, [open]);

  const handleSelectZip = async (file) => {
    if (!file) return;
    revokePreviews();
    setParsing(true);
    try {
      const parsed = await parseWhatsAppZipFile(file, patients);
      const existingIds = await getProcessedWhatsAppMessageIds(parsed.items.map((it) => it.id));

      const builtRows = parsed.items.map((it) => {
        const previewUrl = URL.createObjectURL(it.blob);
        previewUrlsRef.current.push(previewUrl);
        const alreadyImported = existingIds.has(it.id);
        const isDuplicate = Boolean(it.isDuplicate);
        const isAuto = it.action === 'auto_match' && Boolean(it.matchedPatient);
        return {
          ...it,
          previewUrl,
          alreadyImported,
          isDuplicate,
          duplicateReason: it.duplicateReason || '',
          selected: !alreadyImported && !isDuplicate,
          hasta: isAuto ? it.matchedPatient : it.parsedName || '',
          not: it.parsedNote || '',
          destination: isAuto ? 'direct' : it.ayniAdli ? 'queue' : unmatchedMode,
        };
      });

      setRows(builtRows);
      setMeta({
        totalImages: parsed.totalImages,
        missingMediaCount: parsed.missingMediaCount,
        chatFileFound: parsed.chatFileFound,
        fileName: file.name,
      });
    } catch (err) {
      showToast?.(err.message || 'ZIP dosyası okunamadı.', 'error');
    } finally {
      setParsing(false);
    }
  };

  const applyUnmatchedMode = (nextMode) => {
    setUnmatchedMode(nextMode);
    setRows((prev) =>
      prev.map((r) =>
        (r.action === 'auto_match' && r.matchedPatient) || r.ayniAdli
          ? r
          : { ...r, destination: nextMode }
      )
    );
  };

  const stats = useMemo(() => {
    const selectedCount = rows.filter((r) => r.selected).length;
    const autoCount = rows.filter((r) => r.action === 'auto_match').length;
    const dupCount = rows.filter((r) => r.alreadyImported).length;
    const burstDupCount = rows.filter((r) => r.isDuplicate).length;
    const reviewOrNewCount = rows.length - autoCount;
    return { selectedCount, autoCount, dupCount, burstDupCount, reviewOrNewCount };
  }, [rows]);

  if (!open) return null;

  const updateRow = (id, patch) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleImport = async () => {
    const selectedRows = rows.filter((r) => r.selected);
    if (selectedRows.length === 0) {
      showToast?.('Lütfen içe aktarılacak en az bir film seçin.', 'error');
      return;
    }

    setImporting(true);
    setProgress({ done: 0, total: selectedRows.length });

    let directCount = 0;
    let queueCount = 0;
    let errorCount = 0;

    for (let i = 0; i < selectedRows.length; i += 1) {
      const row = selectedRows[i];
      try {
        const compressed = await compressImageToJpeg(row.blob, row.fileName);
        const res = await importWhatsAppFilmItem({
          waMessageId: row.id,
          waGroupName: 'WhatsApp ZIP İçe Aktarım',
          waSender: row.sender,
          rawCaption: row.rawCaption,
          parsedName: row.parsedName,
          parsedNote: row.parsedNote,
          hasta: row.hasta,
          filmTarihi: row.filmTarihi,
          filmSaati: row.filmSaati || '',
          filmTuru: row.filmTuru,
          disNo: row.disNo,
          not: row.not,
          blob: compressed.blob,
          fileName: row.fileName,
          destination: row.destination,
          suggestedPatient: row.candidates?.[0]?.hastaAdi || row.matchedPatient || '',
          matchConfidence: row.confidence,
          matchCandidates: row.candidates,
        });
        if (res.destination === 'direct') directCount += 1;
        else queueCount += 1;
        updateRow(row.id, { alreadyImported: true, selected: false });
      } catch {
        errorCount += 1;
      }
      setProgress({ done: i + 1, total: selectedRows.length });
    }

    setImporting(false);
    await onImported?.();

    const parts = [];
    if (directCount > 0) parts.push(`${directCount} film doğrudan hastaya işlendi`);
    if (queueCount > 0) parts.push(`${queueCount} film onay kuyruğuna eklendi`);
    if (errorCount > 0) parts.push(`${errorCount} filmde hata oluştu`);

    showToast?.(parts.join(', ') || 'Aktarım tamamlandı.', errorCount > 0 ? 'error' : 'success');
    if (errorCount === 0) onClose?.();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-1.5 sm:p-2.5 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-[98vw] max-w-[2200px] p-4 sm:p-6 border border-slate-200 space-y-4 my-auto h-[95vh] flex flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <FileArchive className="w-6 h-6 text-teal-600" />
              WhatsApp Sohbet ZIP Dosyasından Toplu Film Aktarımı
            </h3>
            <p className="text-sm text-slate-500">
              WhatsApp grubundan <strong>“Medyayı Dahil Et”</strong> ile dışa aktardığınız <code>.zip</code> dosyasını seçin; geçmiş tüm filmler isimlere göre ayrıştırılsın.
            </p>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            title="Kapat"
            className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition disabled:opacity-40"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* ZIP Seçim Alanı */}
        <div
          onClick={() => !importing && fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (importing) return;
            const dropped = e.dataTransfer?.files?.[0];
            if (dropped) handleSelectZip(dropped);
          }}
          className="rounded-2xl border-2 border-dashed border-slate-300 hover:border-teal-500 bg-slate-50/70 p-4 sm:p-5 text-center cursor-pointer transition shrink-0"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleSelectZip(f);
            }}
          />
          <Upload className="w-7 h-7 text-teal-600 mx-auto mb-1.5" />
          <div className="text-base font-semibold text-slate-800">
            {parsing
              ? 'ZIP dosyası çözümleniyor...'
              : meta.fileName
              ? `Seçili ZIP: ${meta.fileName} (Değiştirmek için tıklayın)`
              : 'WhatsApp Dışa Aktarma (.zip) Dosyasını Seçin veya Sürükleyin'}
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Türkçe karakter &amp; yazım hatası toleranslı hasta eşleştirici otomatik çalışır.
          </p>
        </div>

        {/* Medyasız ZIP uyarısı */}
        {meta.fileName && meta.totalImages === 0 && !parsing && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 flex items-start gap-2.5 text-sm text-amber-950 shrink-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Bu ZIP dosyasında hiç röntgen görseli bulunamadı</strong>
              {meta.missingMediaCount > 0 && ` (${meta.missingMediaCount} mesajda “görsel dahil edilmedi” görünüyor)`}.
              WhatsApp&apos;ta sohbeti dışa aktarırken mutlaka <strong>“Medyayı Dahil Et”</strong> seçeneğini seçin.
            </div>
          </div>
        )}

        {/* Özet & Toplu Ayarlar */}
        {rows.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-semibold">
                Toplam: {rows.length}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 font-semibold">
                Otomatik Eşleşen: {stats.autoCount}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-semibold">
                Yeni / Şüpheli: {stats.reviewOrNewCount}
              </span>
              {stats.dupCount > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 font-semibold">
                  Zaten Aktarılmış: {stats.dupCount}
                </span>
              )}
              {stats.burstDupCount > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 font-semibold">
                  Çifte Kopya (Atlandı): {stats.burstDupCount}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-600 font-medium">Eşleşmeyenler:</span>
              <select
                value={unmatchedMode}
                disabled={importing}
                onChange={(e) => applyUnmatchedMode(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-sm font-semibold outline-none"
              >
                <option value="queue">Onay Kuyruğuna Gönder (Detaylı Giriş İçin)</option>
                <option value="direct">Yeni Hasta Olarak Doğrudan Kaydet</option>
              </select>
              <button
                type="button"
                disabled={importing}
                onClick={() =>
                  setRows((prev) =>
                    prev.map((r) => ({ ...r, selected: !r.alreadyImported && !r.isDuplicate }))
                  )
                }
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold"
              >
                Yenileri Seç
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={() => setRows((prev) => prev.map((r) => ({ ...r, selected: false })))}
                className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold"
              >
                Seçimi Kaldır
              </button>
            </div>
          </div>
        )}

        {/* Ayrıştırılan Filmler Listesi */}
        {rows.length > 0 && (
          <div className="flex-1 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 min-h-[12.5rem]">
            {rows.map((r) => (
              <div
                key={r.id}
                className={`px-3 py-2 flex flex-col md:flex-row md:items-center gap-3 bg-white ${
                  r.alreadyImported || (r.isDuplicate && !r.selected) ? 'opacity-60 bg-slate-50/70' : ''
                }`}
              >
                <div className="flex items-center gap-2.5 shrink-0">
                  <input
                    type="checkbox"
                    checked={r.selected}
                    disabled={importing}
                    onChange={(e) => updateRow(r.id, { selected: e.target.checked })}
                    className="w-4 h-4 rounded accent-teal-600"
                  />
                  <img
                    src={r.previewUrl}
                    alt={r.fileName}
                    className="w-20 h-14 object-cover rounded-lg border border-slate-200 bg-slate-900"
                  />
                </div>

                <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center min-w-0">
                  <div className="sm:col-span-4 min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      {r.alreadyImported ? (
                        <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                          Zaten Aktarılmış
                        </span>
                      ) : r.isDuplicate ? (
                        <span
                          title={r.duplicateReason}
                          className="text-xs font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800"
                        >
                          Çifte Kopya
                        </span>
                      ) : r.action === 'auto_match' ? (
                        <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                          Eşleşti (%{Math.round(r.confidence * 100)})
                        </span>
                      ) : r.action === 'review' ? (
                        <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                          Şüpheli Eşleşme
                        </span>
                      ) : (
                        <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800">
                          Yeni Hasta
                        </span>
                      )}
                      {r.rawCaption && (
                        <span className="text-xs text-slate-400 truncate" title={r.rawCaption}>
                          “{r.rawCaption}”
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      list="zipExistingPatientsList"
                      disabled={importing}
                      value={r.hasta}
                      onChange={(e) => updateRow(r.id, { hasta: e.target.value })}
                      placeholder="Hasta Adı Soyadı"
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-sm font-semibold outline-none focus:border-teal-500"
                    />
                  </div>

                  <div className="sm:col-span-2 flex flex-col 2xl:flex-row gap-1">
                    <input
                      type="date"
                      disabled={importing}
                      value={r.filmTarihi}
                      onChange={(e) => updateRow(r.id, { filmTarihi: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm outline-none"
                    />
                    <input
                      type="time"
                      aria-label="Film Saati"
                      disabled={importing}
                      value={r.filmSaati || ''}
                      onChange={(e) => updateRow(r.id, { filmSaati: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <select
                      disabled={importing}
                      value={r.filmTuru}
                      onChange={(e) => updateRow(r.id, { filmTuru: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm outline-none bg-white"
                    >
                      {FILM_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      disabled={importing}
                      value={r.not}
                      onChange={(e) => updateRow(r.id, { not: e.target.value })}
                      placeholder="Not..."
                      className="w-full rounded-lg border border-slate-300 px-2 py-1 text-sm outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <select
                      disabled={importing}
                      value={r.destination}
                      onChange={(e) => updateRow(r.id, { destination: e.target.value })}
                      className={`w-full rounded-lg border px-2 py-1 text-xs font-semibold outline-none ${
                        r.destination === 'direct'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-amber-300 bg-amber-50 text-amber-900'
                      }`}
                    >
                      <option value="direct">Doğrudan Kaydet</option>
                      <option value="queue">Onay Kuyruğuna</option>
                    </select>
                  </div>
                </div>
              </div>
            ))}
            <datalist id="zipExistingPatientsList">
              {patients.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </div>
        )}

        {/* Alt İlerleme & Başlat Butonu */}
        <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-sm text-slate-600">
            {importing ? (
              <span className="font-bold text-teal-700">
                Aktarılıyor: {progress.done} / {progress.total}...
              </span>
            ) : (
              <span>Seçili filmler: <strong>{stats.selectedCount}</strong></span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={importing}
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm sm:text-base font-medium hover:bg-slate-50 disabled:opacity-40"
            >
              Kapat
            </button>
            <button
              type="button"
              disabled={importing || stats.selectedCount === 0}
              onClick={handleImport}
              className={`inline-flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm sm:text-base font-semibold text-white transition ${
                importing || stats.selectedCount === 0
                  ? 'bg-slate-300 cursor-not-allowed'
                  : 'bg-teal-600 hover:bg-teal-700'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              {importing
                ? `Yükleniyor (${progress.done}/${progress.total})...`
                : `Seçili Filmleri İçe Aktar (${stats.selectedCount})`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
