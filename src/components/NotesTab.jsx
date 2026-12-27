import { useMemo, useState } from 'react';
import { Calendar, Check, Pencil, Plus, Search, StickyNote, Trash2, X } from 'lucide-react';
import { addNote, deleteNote, updateNote } from '../lib/api';
import { formatDateTR, toIsoDateLocal } from '../lib/utils';
import DoctorSelect, { DoctorBadge } from './DoctorSelect';
import { ConfirmModal } from './SharedUI';

const NOTE_COLORS = [
  { id: 'yellow', label: 'Sarı', paperCls: 'bg-[#fef08a] border-[#eab308]/40 dark:bg-[#3f3514] dark:border-[#a16207]/60', swatchCls: 'bg-[#fef08a] border-[#ca8a04]', pinHex: '#dc2626' },
  { id: 'cream', label: 'Krem', paperCls: 'bg-[#fffbeb] border-[#d97706]/30 dark:bg-[#2f2920] dark:border-[#b45309]/50', swatchCls: 'bg-[#fffbeb] border-[#d97706]', pinHex: '#0d9488' },
  { id: 'pink', label: 'Pembe', paperCls: 'bg-[#fce7f3] border-[#ec4899]/35 dark:bg-[#3f1c2e] dark:border-[#be185d]/55', swatchCls: 'bg-[#fce7f3] border-[#db2777]', pinHex: '#e11d48' },
  { id: 'mint', label: 'Nane', paperCls: 'bg-[#dcfce7] border-[#22c55e]/35 dark:bg-[#163425] dark:border-[#15803d]/55', swatchCls: 'bg-[#dcfce7] border-[#16a34a]', pinHex: '#059669' },
  { id: 'sky', label: 'Mavi', paperCls: 'bg-[#e0f2fe] border-[#0ea5e9]/35 dark:bg-[#162d42] dark:border-[#0369a1]/55', swatchCls: 'bg-[#e0f2fe] border-[#0284c7]', pinHex: '#2563eb' },
  { id: 'lavender', label: 'Lavanta', paperCls: 'bg-[#f3e8ff] border-[#a855f7]/35 dark:bg-[#2c1d42] dark:border-[#7e22ce]/55', swatchCls: 'bg-[#f3e8ff] border-[#9333ea]', pinHex: '#7c3aed' },
];

const ROTATION_CLASSES = ['-rotate-1', 'rotate-1', '-rotate-[1.5deg]', 'rotate-[1.2deg]', '-rotate-[0.6deg]', 'rotate-[0.7deg]'];

function getNoteRotationClass(id) {
  const str = String(id || '');
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = (hash * 31 + str.charCodeAt(i)) | 0;
  return ROTATION_CLASSES[Math.abs(hash) % ROTATION_CLASSES.length];
}

function getColorTheme(renkId) {
  return NOTE_COLORS.find((c) => c.id === renkId) || NOTE_COLORS[0];
}

export default function NotesTab({
  notes = [],
  notesLoaded = false,
  doctors = [],
  onRefreshNotes,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('ALL');
  const [completingIds, setCompletingIds] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [baslik, setBaslik] = useState('');
  const [icerik, setIcerik] = useState('');
  const [tarih, setTarih] = useState('');
  const [renk, setRenk] = useState('yellow');
  const [doktorId, setDoktorId] = useState('');

  const todayIso = toIsoDateLocal(new Date());

  const visibleNotes = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    return [...(notes || [])]
      .filter((n) => {
        if (doctorFilter !== 'ALL' && n.doktorId !== doctorFilter) return false;
        if (!q) return true;
        return (
          String(n.baslik || '').toLocaleLowerCase('tr-TR').includes(q) ||
          String(n.icerik || '').toLocaleLowerCase('tr-TR').includes(q)
        );
      })
      .sort((a, b) => {
        const da = String(a?.tarih || '').trim();
        const db = String(b?.tarih || '').trim();
        if (da && db && da !== db) return da.localeCompare(db);
        if (da !== db) return da ? -1 : 1;
        return String(b?.createdAt || '').localeCompare(String(a?.createdAt || ''));
      });
  }, [notes, searchQuery, doctorFilter]);

  const openCreateModal = () => {
    setEditingNote(null);
    setBaslik('');
    setIcerik('');
    setTarih('');
    setRenk('yellow');
    setDoktorId('');
    setModalOpen(true);
  };

  const openEditModal = (note) => {
    setEditingNote(note);
    setBaslik(note.baslik || '');
    setIcerik(note.icerik || '');
    setTarih(note.tarih || '');
    setRenk(note.renk || 'yellow');
    setDoktorId(note.doktorId || '');
    setModalOpen(true);
  };

  const handleSaveNote = async () => {
    if (!icerik.trim()) {
      showToast?.('Lütfen not içeriğini yazınız.', 'error');
      return;
    }
    showLoading?.(editingNote ? 'Not güncelleniyor...' : 'Not panoya iğneleniyor...');
    try {
      if (editingNote) {
        await updateNote({ id: editingNote.id, doktorId, baslik, icerik, tarih, renk });
        showToast?.('Not güncellendi.', 'success');
      } else {
        await addNote({ doktorId, baslik, icerik, tarih, renk });
        showToast?.('Yeni not mantar panoya eklendi.', 'success');
      }
      setModalOpen(false);
      await onRefreshNotes?.();
    } catch (err) {
      showToast?.(err?.message || 'Not kaydedilemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  const handleCompleteNote = (note) => {
    if (!note?.id || completingIds.includes(note.id)) return;
    setCompletingIds((prev) => [...prev, note.id]);
    setTimeout(async () => {
      try {
        await deleteNote(note.id);
        await onRefreshNotes?.();
        showToast?.('Not tamamlandı ve panodan kaldırıldı!', 'success');
      } catch (err) {
        setCompletingIds((prev) => prev.filter((id) => id !== note.id));
        showToast?.(err?.message || 'Not tamamlanamadı.', 'error');
      }
    }, 420);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget?.id) return;
    const targetId = deleteTarget.id;
    setDeleteTarget(null);
    showLoading?.('Not siliniyor...');
    try {
      await deleteNote(targetId);
      await onRefreshNotes?.();
      showToast?.('Not panodan silindi.', 'success');
    } catch (err) {
      showToast?.(err?.message || 'Not silinemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  return (
    <section className="space-y-3">
      <div className="bg-white border border-slate-200 rounded-2xl px-4 sm:px-5 py-3 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">Klinik Mantar Pano — Notlar</h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 border border-amber-200 tabular-nums">
              {notes.length} aktif not
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-0.5">
            Klinik genel veya hekim bazlı hatırlatmaları raptiyeyle sabitleyin.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <div className="w-full sm:w-52">
            <DoctorSelect
              id="notesDocFilter"
              label=""
              value={doctorFilter}
              onChange={setDoctorFilter}
              doctors={doctors}
              includeAllOption
              allLabel="Tüm Notlar"
              onlyActive={false}
            />
          </div>
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Notlarda ara..."
              className="w-full sm:w-56 rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-500 outline-none"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold shadow-sm transition shrink-0"
          >
            <Plus className="w-4 h-4" />
            Yeni Not Ekle
          </button>
        </div>
      </div>

      <div className="corkboard-frame">
        <div className="corkboard-surface p-4 sm:p-6 min-h-[26.25rem]">
          {!notesLoaded ? (
            <div className="flex items-center justify-center h-64 text-amber-950 font-semibold text-sm">
              Mantar pano yükleniyor...
            </div>
          ) : visibleNotes.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-100/90 text-amber-800 flex items-center justify-center shadow-sm">
                <StickyNote className="w-6 h-6" />
              </div>
              <p className="text-base font-bold text-amber-950">Mantar panoda henüz not yok</p>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-900 hover:bg-amber-950 text-white text-sm font-semibold shadow-sm transition"
              >
                <Plus className="w-4 h-4" />
                İlk Notu İğnele
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 sm:gap-6 items-start">
              {visibleNotes.map((note) => {
                const theme = getColorTheme(note.renk);
                const rot = getNoteRotationClass(note.id);
                const isCompleting = completingIds.includes(note.id);
                const isOverdue = Boolean(note.tarih) && note.tarih < todayIso;
                const isToday = Boolean(note.tarih) && note.tarih === todayIso;

                return (
                  <article
                    key={note.id}
                    className={`pinned-note-paper relative rounded-lg border p-4 pt-6 transition-transform duration-200 hover:rotate-0 hover:scale-[1.01] ${theme.paperCls} ${rot} ${
                      isCompleting ? 'note-completing' : ''
                    }`}
                  >
                    <div
                      aria-hidden="true"
                      className="absolute -top-2 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full shadow-md border-2 border-white/80 dark:border-white/40"
                      style={{ backgroundColor: theme.pinHex }}
                    />

                    <div className="flex items-start justify-between gap-2 mb-2.5">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        {note.baslik && (
                          <h3 className="text-base font-extrabold text-slate-900 leading-snug break-words">
                            {note.baslik}
                          </h3>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5">
                          {note.doktorId && (
                            <DoctorBadge doktorId={note.doktorId} doctors={doctors} size="md" />
                          )}
                          {note.tarih && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                                isOverdue
                                  ? 'bg-rose-600 text-white'
                                  : isToday
                                  ? 'bg-teal-700 text-white'
                                  : 'bg-black/10 dark:bg-white/10 text-slate-800'
                              }`}
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              {formatDateTR(note.tarih)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(note)}
                          title="Notu Düzenle"
                          className="p-1.5 rounded-lg bg-[#ffffff]/60 hover:bg-[#ffffff] dark:bg-white/10 dark:hover:bg-white/20 text-slate-700 transition"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(note)}
                          title="Notu Sil"
                          className="p-1.5 rounded-lg bg-[#ffffff]/60 hover:bg-rose-50 dark:bg-white/10 dark:hover:bg-rose-500/20 text-rose-700 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <p className="text-sm text-slate-800 whitespace-pre-wrap break-words leading-relaxed min-h-[4.5rem]">
                      {note.icerik}
                    </p>

                    <div className="mt-4 pt-2.5 border-t border-black/10 dark:border-white/10 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleCompleteNote(note)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs transition"
                      >
                        <Check className="w-4 h-4" />
                        Tamamlandı
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-1.5 sm:p-2.5">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-[94vw] max-w-xl p-5 space-y-4 max-h-[94vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                {editingNote ? 'Notu Düzenle' : 'Mantar Panoya Yeni Not'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-1">
                  Başlık (opsiyonel)
                </label>
                <input
                  type="text"
                  value={baslik}
                  onChange={(e) => setBaslik(e.target.value)}
                  placeholder="Başlık (opsiyonel)"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:bg-white focus:border-teal-500 outline-none"
                />
              </div>
              <div>
                <label htmlFor="noteDoctor" className="block text-sm font-semibold text-slate-600 mb-1">
                  İlgili Hekim (opsiyonel)
                </label>
                <DoctorSelect
                  id="noteDoctor"
                  label=""
                  value={doktorId}
                  onChange={setDoktorId}
                  doctors={doctors}
                  emptyLabel="Genel Klinik Notu"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-1">
                  Not İçeriği *
                </label>
                <textarea
                  rows={4}
                  value={icerik}
                  onChange={(e) => setIcerik(e.target.value)}
                  placeholder="Not içeriği..."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:bg-white focus:border-teal-500 outline-none resize-y"
                />
              </div>
              <div>
                <label htmlFor="noteDate" className="block text-sm font-semibold text-slate-600 mb-1">
                  Hatırlatma Tarihi (opsiyonel)
                </label>
                <input
                  id="noteDate"
                  type="date"
                  value={tarih}
                  onChange={(e) => setTarih(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm focus:bg-white focus:border-teal-500 outline-none"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Boş bırakırsanız sürekli hatırlatılır. Tarih girerseniz o günden itibaren hatırlatılır.
                </p>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-1.5">
                  Kağıt Rengi
                </label>
                <div className="flex flex-wrap gap-2">
                  {NOTE_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setRenk(c.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold text-slate-700 transition ${
                        renk === c.id
                          ? 'border-teal-600 ring-2 ring-teal-500/25 bg-teal-50/40'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span className={`w-3.5 h-3.5 rounded-full border ${c.swatchCls}`} />
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleSaveNote}
                className="px-5 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition"
              >
                {editingNote ? 'Güncelle' : 'Panoya İğnele'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Notu Sil"
        message={`"${deleteTarget?.baslik || deleteTarget?.icerik?.slice(0, 40) || 'Bu not'}" notunu silmek istediğinize emin misiniz?`}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
