import { useEffect, useState } from 'react';
import { Check, Image as ImageIcon, Pencil, X } from 'lucide-react';
import { FILM_TYPES } from '../lib/constants';
import { updateFilm } from '../lib/api';
import { formatDateTimeTR } from '../lib/utils';
import AutocompleteInput from './AutocompleteInput';
import DoctorSelect from './DoctorSelect';

export default function EditFilmModal({
  film,
  imageUrl = '',
  patients = [],
  doctors = [],
  onClose,
  onSaved,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [hasta, setHasta] = useState('');
  const [doktorId, setDoktorId] = useState('');
  const [filmTuru, setFilmTuru] = useState('Panoramik');
  const [filmTarihi, setFilmTarihi] = useState('');
  const [filmSaati, setFilmSaati] = useState('');
  const [disNo, setDisNo] = useState('');
  const [not, setNot] = useState('');

  useEffect(() => {
    if (!film) return;
    setHasta(film.hasta || '');
    setDoktorId(film.doktorId || '');
    setFilmTuru(film.filmTuru || 'Panoramik');
    setFilmTarihi(film.filmTarihi || '');
    setFilmSaati(film.filmSaati || '');
    setDisNo(film.disNo || '');
    setNot(film.not || '');
  }, [film?.id]);

  if (!film) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!hasta.trim()) {
      showToast?.('Hasta Adı boş bırakılamaz.', 'error');
      return;
    }
    if (!filmTarihi) {
      showToast?.('Geçerli bir film tarihi seçiniz.', 'error');
      return;
    }

    showLoading?.('Film bilgileri güncelleniyor...');
    try {
      const res = await updateFilm(film.id, {
        hasta,
        doktorId,
        filmTarihi,
        filmSaati,
        filmTuru,
        disNo,
        not,
      });
      hideLoading?.();
      showToast?.(res.message || 'Film bilgileri güncellendi.', 'success');
      await onSaved?.(res.film);
      onClose?.();
    } catch (err) {
      hideLoading?.();
      showToast?.(err.message || 'Film güncellenemedi.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/55 px-3 sm:px-4 py-4 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-4 sm:p-5 border border-slate-100 space-y-4 my-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
            <Pencil className="w-4 h-4 text-teal-600" />
            Film Bilgilerini Düzenle
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            aria-label="Kapat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex items-center gap-3">
          <div className="w-20 h-14 rounded-lg bg-slate-900 flex items-center justify-center overflow-hidden shrink-0">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt={film.filmTuru || 'Radyografi'}
                className="w-full h-full object-cover"
              />
            ) : (
              <ImageIcon className="w-5 h-5 text-slate-400" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-slate-900 truncate">{film.hasta}</div>
            <div className="text-xs text-slate-500 truncate">
              {film.filmTuru} • {formatDateTimeTR(film.filmTarihi, film.filmSaati)}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="editFilmHasta"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Hasta Adı Soyadı *
              </label>
              <AutocompleteInput
                id="editFilmHasta"
                value={hasta}
                onChange={setHasta}
                options={patients}
                placeholder="Hasta adı..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-teal-500 outline-none"
              />
            </div>

            <DoctorSelect
              id="editFilmDoctor"
              label="İlgili Hekim"
              value={doktorId}
              onChange={setDoktorId}
              doctors={doctors}
              emptyLabel="Hekim Seçilmedi"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Film Türü *</label>
              <select
                value={filmTuru}
                onChange={(e) => setFilmTuru(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-teal-500 outline-none"
              >
                {FILM_TYPES.map((ft) => (
                  <option key={ft} value={ft}>
                    {ft}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Film Tarihi *</label>
              <input
                type="date"
                required
                value={filmTarihi}
                onChange={(e) => setFilmTarihi(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-teal-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Film Saati</label>
              <input
                type="time"
                value={filmSaati}
                onChange={(e) => setFilmSaati(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-teal-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Diş No (Ops.)</label>
              <input
                type="text"
                value={disNo}
                onChange={(e) => setDisNo(e.target.value)}
                placeholder="Örn: 26, 27"
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-teal-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Açıklama / Film Notu
            </label>
            <textarea
              rows={2}
              value={not}
              onChange={(e) => setNot(e.target.value)}
              placeholder="Örn: Kontrol filmi, implant sonrası..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-500 outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs sm:text-sm font-medium hover:bg-slate-50"
            >
              İptal
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold shadow-xs transition"
            >
              <Check className="w-4 h-4" />
              Kaydet
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
