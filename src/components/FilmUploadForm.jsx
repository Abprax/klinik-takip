import { useEffect, useRef, useState } from 'react';
import { ClipboardPaste, Upload } from 'lucide-react';
import { FILM_TYPES } from '../lib/constants';
import { compressImageToJpeg, parseRecordTeeth, toIsoDateLocal, toTimeHHMM } from '../lib/utils';
import { uploadFilm } from '../lib/api';
import AutocompleteInput from './AutocompleteInput';
import DoctorSelect from './DoctorSelect';
import Odontogram from './Odontogram';

export default function FilmUploadForm({
  isActive = true,
  patients = [],
  doctors = [],
  lockedPatient = '',
  defaultDoktorId = '',
  onUploaded,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [hasta, setHasta] = useState(lockedPatient || '');
  const [doktorId, setDoktorId] = useState(defaultDoktorId || '');
  const [filmTarihi, setFilmTarihi] = useState(() => toIsoDateLocal(new Date()));
  const [filmSaati, setFilmSaati] = useState(() => toTimeHHMM(new Date()));
  const [filmTuru, setFilmTuru] = useState('Panoramik');
  const [disNo, setDisNo] = useState('');
  const [selectedTeeth, setSelectedTeeth] = useState([]);
  const [selectedArch, setSelectedArch] = useState('');
  const [showPrimaryTeeth, setShowPrimaryTeeth] = useState(false);
  const [showOptionalOdontogram, setShowOptionalOdontogram] = useState(false);
  const [not, setNot] = useState('');
  const [optimizedFilm, setOptimizedFilm] = useState(null);

  const fileInputRef = useRef(null);
  const hastaInputRef = useRef(null);

  useEffect(() => {
    if (lockedPatient) setHasta(lockedPatient);
    if (defaultDoktorId) setDoktorId(defaultDoktorId);
  }, [lockedPatient, defaultDoktorId]);

  const isToothFilmType =
    filmTuru === 'Periapikal' || filmTuru === 'Bitewing' || filmTuru === 'Bite-wing';

  const handleProcessFile = async (fileOrBlob, name, fromPaste = false) => {
    try {
      const res = await compressImageToJpeg(fileOrBlob, name);
      setOptimizedFilm(res);
      if (fromPaste) showToast('Panodaki görsel yapıştırıldı.', 'success');
    } catch (err) {
      showToast(err.message || 'Görsel işlenemedi.', 'error');
    }
  };

  useEffect(() => {
    const onPaste = (e) => {
      if (!isActive) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.includes('image')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            handleProcessFile(file, 'pano_goruntusu.jpg', true);
            break;
          }
        }
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive]);

  const handlePasteButton = async () => {
    if (!navigator.clipboard || !navigator.clipboard.read) {
      showToast('Doğrudan Ctrl+V ile yapıştırabilirsiniz.', 'error');
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (let i = 0; i < items.length; i++) {
        const imgType = items[i].types.find((t) => t.includes('image'));
        if (imgType) {
          const blob = await items[i].getType(imgType);
          await handleProcessFile(blob, 'pano_goruntusu.jpg', true);
          return;
        }
      }
      showToast('Panoda resim bulunamadı.', 'error');
    } catch {
      showToast('Pano izni reddedildi; Ctrl+V ile yapıştırabilirsiniz.', 'error');
    }
  };

  const handleToggleTooth = (num) => {
    setSelectedArch('');
    const next = selectedTeeth.includes(num)
      ? selectedTeeth.filter((t) => t !== num)
      : [...selectedTeeth, num];
    setSelectedTeeth(next);
    setDisNo(next.join(', '));
  };

  const handleSelectArch = (label) => {
    setSelectedTeeth([]);
    setSelectedArch(label);
    setDisNo(label);
  };

  const handleClearTeeth = () => {
    setSelectedTeeth([]);
    setSelectedArch('');
    setDisNo('');
  };

  const handleUpload = async () => {
    const cleanHasta = (lockedPatient || hasta).trim();
    if (!cleanHasta) {
      showToast('Lütfen Hasta Adı giriniz.', 'error');
      hastaInputRef.current?.focus();
      return;
    }
    if (!filmTarihi) {
      showToast('Lütfen film tarihini seçiniz.', 'error');
      return;
    }
    if (!optimizedFilm?.blob) {
      showToast('Lütfen yüklenecek bir radyografi/fotoğraf seçiniz.', 'error');
      return;
    }

    showLoading('Film özel arşive yükleniyor...');
    try {
      const res = await uploadFilm({
        hasta: cleanHasta,
        doktorId,
        filmTarihi,
        filmSaati,
        filmTuru,
        disNo: disNo.trim(),
        not: not.trim(),
        blob: optimizedFilm.blob,
        fileName: optimizedFilm.fileName,
      });
      hideLoading();
      showToast(res.message || 'Film yüklendi.', 'success');
      setNot('');
      setDisNo('');
      setSelectedTeeth([]);
      setSelectedArch('');
      setOptimizedFilm(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      onUploaded(res.film, optimizedFilm.dataUrl);
    } catch (err) {
      hideLoading();
      showToast(err.message || 'Film yüklenemedi.', 'error');
    }
  };

  const showOdontogram = isToothFilmType || showOptionalOdontogram;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Hasta Adı / Protokol No *
          </label>
          {lockedPatient ? (
            <input
              type="text"
              value={lockedPatient}
              disabled
              className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm font-semibold text-slate-700 cursor-not-allowed"
            />
          ) : (
            <AutocompleteInput
              inputRef={hastaInputRef}
              value={hasta}
              onChange={setHasta}
              options={patients}
              placeholder="Örn: Ahmet Yılmaz"
              className="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-500 outline-none"
            />
          )}
        </div>

        <DoctorSelect
          id="filmDoctor"
          label="İlgili Hekim"
          value={doktorId}
          onChange={setDoktorId}
          doctors={doctors}
        />

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Film Tarihi / Saati *</label>
          <div className="flex gap-1.5">
            <input
              type="date"
              value={filmTarihi}
              onChange={(e) => setFilmTarihi(e.target.value)}
              className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-slate-50/70 px-2.5 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-500 outline-none"
            />
            <input
              type="time"
              aria-label="Film Saati"
              value={filmSaati}
              onChange={(e) => setFilmSaati(e.target.value)}
              className="w-24 shrink-0 rounded-xl border border-slate-300 bg-slate-50/70 px-2 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-500 outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Film Türü *</label>
          <select
            value={filmTuru}
            onChange={(e) => setFilmTuru(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-500 outline-none"
          >
            {FILM_TYPES.map((ft) => (
              <option key={ft} value={ft}>
                {ft}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!isToothFilmType && (
        <div>
          <button
            type="button"
            onClick={() => setShowOptionalOdontogram((v) => !v)}
            className="text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 px-3 py-1.5 rounded-lg transition"
          >
            {showOptionalOdontogram ? '− Diş Seçimini Gizle' : '+ Diş Seçimi Ekle (Opsiyonel)'}
          </button>
        </div>
      )}

      {showOdontogram && (
        <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5">
          <div className="text-xs font-semibold text-slate-700">
            {isToothFilmType ? `${filmTuru} Filminin Kapsadığı Dişleri Seçin:` : 'İlgili Diş / Bölge:'}
          </div>
          <Odontogram
            mode="interactive"
            selectedTeeth={selectedTeeth}
            selectedArch={selectedArch}
            showPrimaryTeeth={showPrimaryTeeth}
            onTogglePrimary={() => setShowPrimaryTeeth((v) => !v)}
            onToggleTooth={handleToggleTooth}
            onSelectArch={handleSelectArch}
            onClearTeeth={handleClearTeeth}
          />
          <input
            type="text"
            value={disNo}
            onChange={(e) => {
              setDisNo(e.target.value);
              setSelectedArch('');
              setSelectedTeeth(parseRecordTeeth(e.target.value));
            }}
            placeholder="Örn: 16, 17"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 outline-none"
          />
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            Kısa Klinik Not <span className="font-normal text-slate-400">(Opsiyonel)</span>
          </label>
          <input
            type="text"
            value={not}
            onChange={(e) => setNot(e.target.value)}
            placeholder="Örn: 36 no'lu diş kanal kontrolü..."
            className="w-full rounded-xl border border-slate-300 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-500 outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5">
            Radyografi / Fotoğraf Seç *
          </label>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) setOptimizedFilm(null);
              else handleProcessFile(file, file.name, false);
            }}
            className="block w-full text-xs text-slate-600 file:mr-3 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 cursor-pointer border border-slate-300 rounded-xl bg-slate-50/50"
          />
        </div>
      </div>

      <div
        tabIndex={0}
        className="rounded-xl border-2 border-dashed border-slate-300 hover:border-teal-400 focus:border-teal-500 bg-slate-50/60 px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-2 outline-none transition"
      >
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <ClipboardPaste className="w-4 h-4 text-teal-600 shrink-0" />
          <span>
            Ekran görüntüsü veya kopyalanmış filmi <strong>Ctrl+V</strong> ile yapıştırabilirsiniz.
          </span>
        </div>
        <button
          type="button"
          onClick={handlePasteButton}
          className="px-3 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition shrink-0"
        >
          Panodan Yapıştır
        </button>
      </div>

      {optimizedFilm && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center gap-3">
          <img
            src={optimizedFilm.dataUrl}
            alt="Önizleme"
            className="w-16 h-16 object-cover rounded-lg border border-slate-200 bg-white"
          />
          <div className="text-xs text-slate-600 flex-1">
            <div className="font-semibold text-slate-800">
              {optimizedFilm.fileName} ({optimizedFilm.width}×{optimizedFilm.height}px)
            </div>
            <div className="text-slate-500">
              Maksimum 1600px genişliğe (JPEG 0.85) optimize edildi.
            </div>
          </div>
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={handleUpload}
          className="w-full sm:w-auto bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm px-6 py-3 rounded-xl shadow-sm transition flex items-center justify-center gap-2"
        >
          <Upload className="w-4 h-4" />
          Özel Arşive Yükle
        </button>
      </div>
    </div>
  );
}
