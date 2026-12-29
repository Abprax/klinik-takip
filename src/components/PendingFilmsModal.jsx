import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  MessageSquare,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { FILM_TYPES } from '../lib/constants';
import { approvePendingFilm, approvePendingFilmsBulk, rejectPendingFilm } from '../lib/api';
import { ayniAdliHastalar, normalizeTurkishForMatch } from '../lib/patientNameMatcher';
import { formatDateTR, formatDateTimeTR, sorumluOlabilenler, toIsoDateLocal } from '../lib/utils';
import AutocompleteInput from './AutocompleteInput';
import DoctorSelect from './DoctorSelect';
import PhoneInput from './PhoneInput';

export default function PendingFilmsModal({
  open,
  pendingFilms = [],
  filmUrlCache = {},
  patients = [],
  doctors = [],
  onClose,
  onApproved,
  onRejected,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [selectedId, setSelectedId] = useState('');
  const [mode, setMode] = useState('new'); // 'new' | 'existing'
  const [existingHasta, setExistingHasta] = useState('');
  const [hastaAdi, setHastaAdi] = useState('');
  const [telefon, setTelefon] = useState('');
  const [tcNo, setTcNo] = useState('');
  const [dogumTarihi, setDogumTarihi] = useState('');
  const [protokolNo, setProtokolNo] = useState('');
  const [profileNot, setProfileNot] = useState('');
  const [doktorId, setDoktorId] = useState('');
  const [filmTuru, setFilmTuru] = useState('Panoramik');
  const [disNo, setDisNo] = useState('');
  const [filmTarihi, setFilmTarihi] = useState('');
  const [filmSaati, setFilmSaati] = useState('');
  const [filmNot, setFilmNot] = useState('');
  const [zoomed, setZoomed] = useState(false);
  const [bulkProgress, setBulkProgress] = useState(null);

  const activeItem = useMemo(() => {
    if (!Array.isArray(pendingFilms) || pendingFilms.length === 0) return null;
    return pendingFilms.find((p) => p.id === selectedId) || pendingFilms[0];
  }, [pendingFilms, selectedId]);

  const { countByNormName, hasMultiDatePatients } = useMemo(() => {
    const counts = new Map();
    (pendingFilms || []).forEach((item) => {
      const norm = normalizeTurkishForMatch(item.parsedName);
      if (!norm) return;
      counts.set(norm, (counts.get(norm) || 0) + 1);
    });
    const hasMulti = [...counts.values()].some((c) => c > 1);
    return { countByNormName: counts, hasMultiDatePatients: hasMulti };
  }, [pendingFilms]);

  useEffect(() => {
    if (!open || !activeItem) return;
    setSelectedId(activeItem.id);
    const hasSuggested = Boolean(activeItem.suggestedPatient);
    setMode(hasSuggested ? 'existing' : 'new');
    // Aynı adlı birden fazla hasta varsa öneri seçili gelmez: hastayı kullanıcı seçer
    const adaylar = (activeItem.matchCandidates || []).map((c) => c.hastaAdi);
    const ayniAdli =
      ayniAdliHastalar(activeItem.suggestedPatient, [...(patients || []), ...adaylar]).length > 1;
    setExistingHasta(ayniAdli ? '' : activeItem.suggestedPatient || '');
    setHastaAdi(activeItem.parsedName || '');
    setTelefon('');
    setTcNo('');
    setDogumTarihi('');
    setProtokolNo('');
    setProfileNot('');
    setDoktorId(''); // Asla otomatik doktor seçilmez
    setFilmTuru(activeItem.filmTuru || 'Panoramik');
    setDisNo(activeItem.disNo || '');
    setFilmTarihi(activeItem.filmTarihi || toIsoDateLocal(new Date()));
    setFilmSaati(activeItem.filmSaati || '');
    setFilmNot(activeItem.parsedNote || '');
    setZoomed(false);
  }, [open, activeItem?.id]);

  if (!open) return null;

  const handleApprove = async (e) => {
    e.preventDefault();
    if (!activeItem) return;

    if (mode === 'existing' && !existingHasta.trim()) {
      showToast?.('Lütfen bağlanacak mevcut hastayı seçiniz.', 'error');
      return;
    }
    if (mode === 'new' && !hastaAdi.trim()) {
      showToast?.('Yeni hasta için Ad Soyad giriniz.', 'error');
      return;
    }

    showLoading?.('Film onaylanıyor ve kaydediliyor...');
    try {
      const res = await approvePendingFilm(activeItem, {
        mode,
        existingHasta,
        newPatientProfile: {
          hastaAdi,
          telefon,
          tcNo,
          dogumTarihi,
          protokolNo,
          not: profileNot,
        },
        filmTuru,
        disNo,
        filmTarihi,
        filmSaati,
        not: filmNot,
        doktorId,
      });
      hideLoading?.();
      showToast?.(res.message || 'Film onaylandı ve kaydedildi.', 'success');
      await onApproved?.(res);
      if (pendingFilms.length <= 1) {
        onClose?.();
      }
    } catch (err) {
      hideLoading?.();
      showToast?.(err.message || 'Film onaylanamadı.', 'error');
    }
  };

  const handleReject = async () => {
    if (!activeItem) return;
    if (
      !window.confirm(
        `"${activeItem.parsedName || activeItem.rawCaption || 'Bu film'}" kaydını gelen kutusundan silmek istediğinize emin misiniz?`
      )
    ) {
      return;
    }
    showLoading?.('Film siliniyor...');
    try {
      const res = await rejectPendingFilm(activeItem);
      hideLoading?.();
      showToast?.(res.message || 'Film silindi.', 'success');
      await onRejected?.(activeItem);
      if (pendingFilms.length <= 1) {
        onClose?.();
      }
    } catch (err) {
      hideLoading?.();
      showToast?.(err.message || 'Film silinemedi.', 'error');
    }
  };

  const handleBulkApprove = async () => {
    if (!Array.isArray(pendingFilms) || pendingFilms.length === 0 || bulkProgress) return;
    if (
      !window.confirm(
        `Bekleyen ${pendingFilms.length} film tarih sırasıyla akıllı olarak işlenecek:\n\n• Benzer yazımlar ve aynı hastanın kontrol filmleri tek kartta birleştirilir.\n• Doktor ataması yapılmaz (sonra manuel seçebilirsiniz).\n• Aynı adlı birden fazla hasta varsa film kuyrukta kalır, elle onaylanır.\n\nDevam edilsin mi?`
      )
    ) {
      return;
    }

    setBulkProgress({ done: 0, total: pendingFilms.length });
    showLoading?.(`Akıllı toplu onay yapılıyor (0 / ${pendingFilms.length})...`);
    try {
      const res = await approvePendingFilmsBulk(pendingFilms, patients, (done, total) => {
        setBulkProgress({ done, total });
        showLoading?.(`Akıllı toplu onay yapılıyor (${done} / ${total})...`);
      });
      hideLoading?.();
      setBulkProgress(null);

      const summary = [
        `${res.createdCount} yeni hasta açıldı`,
        `${res.mergedCount} film mevcut hastaya birleştirildi`,
      ];
      if (res.skippedCount > 0) summary.push(`${res.skippedCount} isimsiz veya aynı adlı hastası olan kayıt kuyrukta bırakıldı`);
      if (res.errorCount > 0) summary.push(`${res.errorCount} hata oluştu`);

      showToast?.(summary.join(', ') + '.', res.errorCount > 0 ? 'error' : 'success');
      await onApproved?.(res);
      if (res.skippedCount === 0 && res.errorCount === 0) {
        onClose?.();
      }
    } catch (err) {
      hideLoading?.();
      setBulkProgress(null);
      showToast?.(err.message || 'Toplu onay sırasında hata oluştu.', 'error');
    }
  };

  const previewUrl = activeItem
    ? filmUrlCache[activeItem.storagePath] || filmUrlCache[activeItem.thumbPath] || ''
    : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-1.5 sm:p-2.5 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-[98vw] max-w-[2200px] p-4 sm:p-6 border border-slate-200 space-y-4 my-auto h-[95vh] overflow-y-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="min-w-0">
            <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <MessageSquare className="w-6 h-6 text-amber-600" />
              WhatsApp Onay Bekleyen Filmler ({pendingFilms.length})
            </h3>
            <p className="text-sm text-slate-500">
              Sistemde otomatik eşleşmeyen veya yeni gelen hastaların filmlerini inceleyip kaydedin.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {pendingFilms.length > 1 && (
              <button
                type="button"
                disabled={Boolean(bulkProgress)}
                onClick={handleBulkApprove}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-semibold shadow-xs transition"
              >
                <Sparkles className="w-4 h-4" />
                {bulkProgress
                  ? `Onaylanıyor (${bulkProgress.done}/${bulkProgress.total})...`
                  : `Tümünü Akıllı Toplu Onayla (${pendingFilms.length})`}
              </button>
            )}
            <button
              type="button"
              disabled={Boolean(bulkProgress)}
              onClick={onClose}
              title="Kapat"
              className="shrink-0 p-2 rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition disabled:opacity-40"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {pendingFilms.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <ImageIcon className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-600">
              Onay bekleyen WhatsApp filmi bulunmuyor.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Sol Kuyruk Listesi + Görsel Önizleme */}
            <div className="lg:col-span-5 space-y-3">
              {pendingFilms.length > 1 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-2 space-y-1 max-h-40 xl:max-h-[24vh] overflow-y-auto">
                  <div className="px-1">
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-900">
                      Bekleyen Kuyruk ({pendingFilms.length})
                    </div>
                    {hasMultiDatePatients && (
                      <div className="text-xs text-amber-800/90 leading-tight mt-0.5">
                        Aynı hastanın farklı tarihlerdeki kontrol filmleri Akıllı Toplu Onay ile tek hasta kartında birleştirilir.
                      </div>
                    )}
                  </div>
                  {pendingFilms.map((item) => {
                    const isSel = item.id === activeItem?.id;
                    const norm = normalizeTurkishForMatch(item.parsedName);
                    const nameCount = norm ? countByNormName.get(norm) || 0 : 0;
                    const noteShort = String(item.parsedNote || '').trim();
                    const badgeLabel =
                      noteShort || (nameCount > 1 ? `${nameCount} tarih` : '');
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-sm transition flex items-center justify-between gap-2 ${
                          isSel
                            ? 'bg-amber-600 text-white font-semibold'
                            : 'bg-white text-slate-700 hover:bg-amber-100/70'
                        }`}
                      >
                        <span className="truncate min-w-0">
                          {item.parsedName || item.rawCaption || 'İsimsiz Görsel'}
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          {badgeLabel && (
                            <span
                              className={`text-xs font-bold px-1.5 py-0.5 rounded max-w-[8rem] truncate ${
                                isSel
                                  ? 'bg-amber-500/80 text-white'
                                  : 'bg-amber-100 text-amber-900'
                              }`}
                              title={badgeLabel}
                            >
                              {badgeLabel}
                            </span>
                          )}
                          <span className={`text-xs ${isSel ? 'text-amber-100' : 'text-slate-400'}`}>
                            {formatDateTimeTR(item.filmTarihi, item.filmSaati)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="rounded-2xl border border-slate-200 bg-slate-950 overflow-hidden">
                <div className="px-3 py-2 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-200 truncate">
                    {activeItem?.filmTuru} • {formatDateTimeTR(activeItem?.filmTarihi, activeItem?.filmSaati)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoomed((z) => !z)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
                  >
                    {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                    {zoomed ? 'Küçült' : 'Yakınlaştır'}
                  </button>
                </div>
                <div
                  className={`flex items-center justify-center bg-slate-950 overflow-auto ${
                    zoomed ? 'h-96 xl:h-[62vh]' : 'h-64 xl:h-[46vh]'
                  }`}
                >
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={activeItem?.parsedName || 'WhatsApp Röntgeni'}
                      className={zoomed ? 'max-w-none h-full object-contain' : 'max-h-full max-w-full object-contain'}
                    />
                  ) : (
                    <div className="text-xs text-slate-400">Görsel yükleniyor...</div>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1 text-sm text-slate-600">
                <div>
                  <span className="font-semibold text-slate-800">WhatsApp Mesajı:</span>{' '}
                  {activeItem?.rawCaption || '(Açıklama yok)'}
                </div>
                {activeItem?.waSender && (
                  <div>
                    <span className="font-semibold text-slate-800">Gönderen:</span> {activeItem.waSender}
                  </div>
                )}
                {activeItem?.waGroupName && (
                  <div>
                    <span className="font-semibold text-slate-800">Grup:</span> {activeItem.waGroupName}
                  </div>
                )}
              </div>

              {Array.isArray(activeItem?.matchCandidates) && activeItem.matchCandidates.length > 0 && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-1.5">
                  <div className="text-xs font-bold text-indigo-950">
                    Olası Mevcut Hasta Önerileri (Tıklayarak Seçin)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeItem.matchCandidates.map((cand, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setMode('existing');
                          setExistingHasta(cand.hastaAdi);
                        }}
                        className={`px-2.5 py-1 rounded-lg border text-sm font-semibold transition ${
                          mode === 'existing' && existingHasta === cand.hastaAdi
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-indigo-200 bg-white text-indigo-900 hover:bg-indigo-100'
                        }`}
                      >
                        {cand.hastaAdi} (
                        {cand.dogumTarihi
                          ? `doğum: ${formatDateTR(cand.dogumTarihi)}`
                          : `${Math.round((Number(cand.score) || 0) * 100)}%`}
                        )
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Sağ Onay & Kayıt Formu */}
            <form onSubmit={handleApprove} className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 border border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setMode('new');
                    // Film hekimi olarak uzman seçiliyse yeni hastanın sorumlusu olarak taşınmaz
                    if (!sorumluOlabilenler(doctors).some((d) => d.id === doktorId)) setDoktorId('');
                  }}
                  className={`py-2 px-3 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-1.5 transition ${
                    mode === 'new'
                      ? 'bg-white text-teal-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  Yeni Hasta Oluştur
                </button>
                <button
                  type="button"
                  onClick={() => setMode('existing')}
                  className={`py-2 px-3 rounded-lg text-sm font-bold inline-flex items-center justify-center gap-1.5 transition ${
                    mode === 'existing'
                      ? 'bg-white text-teal-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  Mevcut Hastaya Bağla
                </button>
              </div>

              {mode === 'existing' ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
                  <AutocompleteInput
                    id="pendingExistingHasta"
                    label="Mevcut Hasta Seçimi *"
                    value={existingHasta}
                    onChange={setExistingHasta}
                    options={patients}
                    placeholder="Hasta adını yazıp listeden seçin..."
                  />
                  <DoctorSelect
                    id="pendingExistingDoktor"
                    label="Film Hekimi (Opsiyonel / Manuel)"
                    value={doktorId}
                    onChange={setDoktorId}
                    doctors={doctors}
                    emptyLabel="Atama Yapma / Sonra Seç"
                  />
                </div>
              ) : (
                <div className="rounded-xl border border-teal-200 bg-teal-50/35 p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1">
                        Hasta Adı Soyadı *
                      </label>
                      <input
                        type="text"
                        required
                        value={hastaAdi}
                        onChange={(e) => setHastaAdi(e.target.value)}
                        placeholder="Ad Soyad"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-teal-500"
                      />
                    </div>
                    <DoctorSelect
                      id="pendingNewDoktor"
                      label="Sorumlu Hekim (Manuel)"
                      value={doktorId}
                      onChange={setDoktorId}
                      doctors={sorumluOlabilenler(doctors)}
                      emptyLabel="Hekim Seçilmedi"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-sm font-semibold text-slate-600 mb-1">Telefon</label>
                      <PhoneInput
                        value={telefon}
                        onChange={setTelefon}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-600 mb-1">TC Kimlik No</label>
                      <input
                        type="text"
                        maxLength={11}
                        value={tcNo}
                        onChange={(e) => setTcNo(e.target.value)}
                        placeholder="11 hane"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-600 mb-1">Protokol No</label>
                      <input
                        type="text"
                        value={protokolNo}
                        onChange={(e) => setProtokolNo(e.target.value)}
                        placeholder="Opsiyonel"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-semibold text-slate-600 mb-1">Doğum Tarihi</label>
                      <input
                        type="date"
                        value={dogumTarihi}
                        onChange={(e) => setDogumTarihi(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-600 mb-1">Hasta Kart Notu</label>
                      <input
                        type="text"
                        value={profileNot}
                        onChange={(e) => setProfileNot(e.target.value)}
                        placeholder="Opsiyonel..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Film Bilgileri */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
                <div className="text-sm font-bold uppercase tracking-wider text-slate-500">
                  Film Detayları
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-sm font-semibold text-slate-600 mb-1">Film Türü</label>
                    <select
                      value={filmTuru}
                      onChange={(e) => setFilmTuru(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                    >
                      {FILM_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-600 mb-1">Film Tarihi</label>
                    <input
                      type="date"
                      value={filmTarihi}
                      onChange={(e) => setFilmTarihi(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-600 mb-1">Film Saati</label>
                    <input
                      type="time"
                      value={filmSaati}
                      onChange={(e) => setFilmSaati(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-600 mb-1">Diş No (Ops.)</label>
                    <input
                      type="text"
                      value={disNo}
                      onChange={(e) => setDisNo(e.target.value)}
                      placeholder="Örn: 26"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-600 mb-1">Film Notu</label>
                  <input
                    type="text"
                    value={filmNot}
                    onChange={(e) => setFilmNot(e.target.value)}
                    placeholder="Örn: Kontrol filmi..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleReject}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm sm:text-base font-semibold transition"
                >
                  <Trash2 className="w-4 h-4" />
                  Reddet &amp; Sil
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm sm:text-base font-medium hover:bg-slate-50"
                  >
                    Kapat
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm sm:text-base font-semibold shadow-xs transition"
                  >
                    <Check className="w-4 h-4" />
                    Onayla ve Kaydet
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
