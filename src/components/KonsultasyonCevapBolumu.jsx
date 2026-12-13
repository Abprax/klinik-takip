import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  ExternalLink,
  MessageSquareReply,
  Pencil,
  Save,
  Stamp,
  Trash2,
  X,
} from 'lucide-react';
import {
  KONSULTASYON_CEVAP_SONUCLARI,
  deleteFilm,
  hasKonsultasyonCevap,
  saveKonsultasyonCevap,
  uploadFilm,
} from '../lib/api';
import { KONSULTASYON_KAGIDI } from '../lib/constants';
import {
  KONSULTASYON_BRANSLARI,
  formatHekimVeBolum,
  formatKaseVeTescil,
  parseHekimVeBolum,
  parseKaseVeTescil,
} from '../lib/konsultasyonData';
import { compressImageToJpeg, formatDateTR, toIsoDateLocal, toTimeHHMM } from '../lib/utils';
import { ConfirmModal } from './SharedUI';

const inputCls =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 outline-none';

const SONUC_STIL = {
  Uygun: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Koşullu uygun': 'bg-amber-50 text-amber-800 border-amber-200',
  'Uygun değil': 'bg-rose-50 text-rose-800 border-rose-200',
  'Ek tetkik istendi': 'bg-sky-50 text-sky-800 border-sky-200',
};

export function KonsultasyonSonucRozeti({ sonuc }) {
  if (!sonuc) return null;
  return (
    <span
      className={`px-2 py-0.5 rounded-md border text-xs font-bold ${
        SONUC_STIL[sonuc] || 'bg-slate-50 text-slate-700 border-slate-200'
      }`}
    >
      {sonuc}
    </span>
  );
}

// Kayıtlı bir konsültasyonun altındaki "Cevap" bölümü: dış hekimin cevabı, kaşe bilgisi
// ve konsültasyon kağıdının fotoğrafları.
export default function KonsultasyonCevapBolumu({
  kons,
  papers = [],
  urls = {},
  canEdit = true,
  onChanged,
  showLoading,
  hideLoading,
  showToast,
}) {
  const cevap = kons.cevap || {};
  const hasCevap = hasKonsultasyonCevap(kons);
  const { hekimAdi, bolum } = parseHekimVeBolum(cevap.hekim);
  const { kase, tescilNo } = parseKaseVeTescil(cevap.kase);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(cevap);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [dateVal, setDateVal] = useState(null); // null: cevap tarihi satır içinde düzenlenmiyor
  const fileRef = useRef(null);

  useEffect(() => {
    if (!editing) setForm(kons.cevap || {});
  }, [kons, editing]);

  const handleSaveDate = async () => {
    if (!dateVal) {
      showToast?.('Geçerli bir cevap tarihi seçiniz.', 'error');
      return;
    }
    showLoading?.('Cevap tarihi kaydediliyor...');
    try {
      await saveKonsultasyonCevap(kons.id, { ...cevap, tarih: dateVal });
      setDateVal(null);
      await onChanged?.();
      showToast?.('Cevap tarihi güncellendi.', 'success');
    } catch (err) {
      showToast?.(err?.message || 'Cevap tarihi kaydedilemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  const startEdit = () => {
    setDateVal(null);
    const ilkBolum = bolum || (hekimAdi ? '' : kons.brans || '');
    setForm({
      ...cevap,
      tarih: cevap.tarih || toIsoDateLocal(new Date()),
      hekimAdi,
      bolum: ilkBolum,
      bolumDiger: Boolean(ilkBolum) && !KONSULTASYON_BRANSLARI.includes(ilkBolum),
      kase,
      tescilNo,
    });
    setEditing(true);
  };

  const setField = (key, val) => setForm((prev) => ({ ...prev, [key]: val }));

  const handleSave = async () => {
    showLoading?.('Konsültasyon cevabı kaydediliyor...');
    try {
      const yeniKase = formatKaseVeTescil(form.kase, form.tescilNo);
      // Yeni cevapta yalnızca otomatik gelen bölüm duruyorsa "cevaplandı" sayılmasın.
      const bosCevap =
        !hasCevap &&
        !form.hekimAdi?.trim() &&
        !form.metin?.trim() &&
        !form.sonuc &&
        !yeniKase &&
        form.bolum === kons.brans;
      await saveKonsultasyonCevap(kons.id, {
        ...form,
        hekim: bosCevap ? '' : formatHekimVeBolum(form.hekimAdi, form.bolum),
        kase: yeniKase,
      });
      setEditing(false);
      await onChanged?.();
      showToast?.('Konsültasyon cevabı kaydedildi.', 'success');
    } catch (err) {
      showToast?.(err?.message || 'Cevap kaydedilemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  const handleFile = async (file) => {
    if (!file) return;
    showLoading?.('Konsültasyon kağıdı yükleniyor...');
    try {
      const img = await compressImageToJpeg(file, file.name || 'konsultasyon_kagidi.jpg');
      const now = new Date();
      await uploadFilm({
        hasta: kons.hasta,
        doktorId: kons.doktorId,
        filmTarihi: toIsoDateLocal(now),
        filmSaati: toTimeHHMM(now),
        filmTuru: KONSULTASYON_KAGIDI,
        not: kons.brans ? `${kons.brans} konsültasyonu` : '',
        blob: img.blob,
        fileName: img.fileName,
        konsultasyonId: kons.id,
      });
      await onChanged?.();
      showToast?.('Konsültasyon kağıdı yüklendi.', 'success');
    } catch (err) {
      showToast?.(err?.message || 'Kağıt yüklenemedi.', 'error');
    } finally {
      hideLoading?.();
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleDeletePaper = async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!target) return;
    showLoading?.('Kağıt siliniyor...');
    try {
      await deleteFilm(target.id, target.storagePath, target.thumbPath);
      await onChanged?.();
      showToast?.('Konsültasyon kağıdı silindi.', 'success');
    } catch (err) {
      showToast?.(err?.message || 'Silinemedi.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  return (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/30 px-3 py-2.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-indigo-950">
            <MessageSquareReply className="w-4 h-4 text-indigo-700" />
            Konsültasyon Cevabı
          </span>
          {hasCevap ? (
            <>
              <KonsultasyonSonucRozeti sonuc={cevap.sonuc} />
              {!canEdit || editing ? (
                cevap.tarih && (
                  <span className="text-xs font-semibold text-slate-600 tabular-nums">{formatDateTR(cevap.tarih)}</span>
                )
              ) : dateVal !== null ? (
                <span className="inline-flex items-center gap-1">
                  <input
                    type="date"
                    autoFocus
                    aria-label="Cevap tarihi"
                    value={dateVal}
                    onChange={(e) => setDateVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveDate();
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        e.stopPropagation();
                        setDateVal(null);
                      }
                    }}
                    className="rounded-lg border border-indigo-300 bg-white px-2 py-0.5 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleSaveDate}
                    title="Tarihi kaydet"
                    className="p-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white transition"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDateVal(null)}
                    title="Vazgeç"
                    className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setDateVal(cevap.tarih || toIsoDateLocal(new Date()))}
                  title="Cevap tarihini değiştir"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-indigo-200 bg-white hover:bg-indigo-50 text-slate-700 text-xs font-semibold tabular-nums transition"
                >
                  {cevap.tarih ? formatDateTR(cevap.tarih) : 'Tarih ekle'}
                  <Pencil className="w-3 h-3" />
                </button>
              )}
            </>
          ) : (
            <span className="text-xs font-medium text-slate-500">Henüz cevap girilmedi</span>
          )}
        </div>
        {canEdit && !editing && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-indigo-200 bg-white hover:bg-indigo-50 text-indigo-800 text-xs sm:text-sm font-semibold transition"
            >
              <Camera className="w-4 h-4" />
              Kağıt Fotoğrafı Yükle
            </button>
            <button
              type="button"
              onClick={startEdit}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold transition"
            >
              {hasCevap ? <Pencil className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
              {hasCevap ? 'Cevabı Düzenle' : 'Cevap Ekle'}
            </button>
          </div>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
      </div>

      {editing ? (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-start">
            <label className="block">
              <span className="block text-xs font-semibold text-slate-600 mb-1">Cevap Tarihi</span>
              <input
                type="date"
                value={form.tarih || ''}
                onChange={(e) => setField('tarih', e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-slate-600 mb-1">Cevap Veren Hekim</span>
              <input
                type="text"
                value={form.hekimAdi || ''}
                onChange={(e) => setField('hekimAdi', e.target.value)}
                placeholder="Örn: Uzm. Dr. Ayşe Yılmaz"
                className={inputCls}
              />
            </label>
            <div className="space-y-1.5">
              <label className="block">
                <span className="block text-xs font-semibold text-slate-600 mb-1">Bölüm / Branş</span>
                <select
                  value={form.bolumDiger ? '__diger__' : form.bolum || ''}
                  onChange={(e) => {
                    const diger = e.target.value === '__diger__';
                    setForm((prev) => ({ ...prev, bolumDiger: diger, bolum: diger ? '' : e.target.value }));
                  }}
                  className={inputCls}
                >
                  <option value="">Seçiniz...</option>
                  {KONSULTASYON_BRANSLARI.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                  <option value="__diger__">Diğer...</option>
                </select>
              </label>
              {form.bolumDiger && (
                <input
                  type="text"
                  aria-label="Bölüm / Branş adı"
                  value={form.bolum || ''}
                  onChange={(e) => setField('bolum', e.target.value)}
                  placeholder="Bölüm adını yazınız"
                  className={inputCls}
                />
              )}
            </div>
            <label className="block">
              <span className="block text-xs font-semibold text-slate-600 mb-1">Dip. Tescil No</span>
              <input
                type="text"
                inputMode="numeric"
                value={form.tescilNo || ''}
                onChange={(e) => setField('tescilNo', e.target.value)}
                placeholder="Örn: 123456"
                className={inputCls}
              />
            </label>
          </div>
          <div>
            <span className="block text-xs font-semibold text-slate-600 mb-1">Sonuç</span>
            <div className="flex flex-wrap gap-1.5">
              {KONSULTASYON_CEVAP_SONUCLARI.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setField('sonuc', form.sonuc === s ? '' : s)}
                  className={`py-1.5 px-3 rounded-lg border text-xs sm:text-sm font-semibold transition ${
                    form.sonuc === s
                      ? 'border-indigo-600 bg-indigo-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-indigo-400'
                  }`}
                >
                  {form.sonuc === s ? '✓ ' : ''}
                  {s}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="block text-xs font-semibold text-slate-600 mb-1">
              Kaşe Bilgisi / Kurum <span className="font-normal text-slate-500">(kurum, hastane, unvan)</span>
            </span>
            <input
              type="text"
              value={form.kase || ''}
              onChange={(e) => setField('kase', e.target.value)}
              placeholder="Örn: X Devlet Hastanesi Kardiyoloji Kliniği"
              className={inputCls}
            />
          </label>
          <label className="block">
            <span className="block text-xs font-semibold text-slate-600 mb-1">Cevap Metni</span>
            <textarea
              rows={4}
              value={form.metin || ''}
              onChange={(e) => setField('metin', e.target.value)}
              placeholder="Örn: Hastanın dental işlemine kardiyolojik açıdan engel yoktur. Coraspin kesilmeden işlem yapılabilir; adrenalinli anestezik 2 ampulü geçmeyecek şekilde kullanılabilir."
              className={`${inputCls} resize-y`}
            />
          </label>
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
            >
              <X className="w-4 h-4" />
              Vazgeç
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
            >
              <Save className="w-4 h-4" />
              Cevabı Kaydet
            </button>
          </div>
        </div>
      ) : (
        hasCevap && (
          <div className="space-y-1.5 text-sm text-slate-800">
            {(cevap.hekim || cevap.kase) && (
              <div className="flex items-start gap-1.5 text-xs sm:text-sm text-slate-700">
                <Stamp className="w-4 h-4 mt-0.5 shrink-0 text-indigo-600" />
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                  {hekimAdi && <strong className="font-semibold text-slate-900">{hekimAdi}</strong>}
                  {bolum && (
                    <span className="px-2 py-0.5 rounded-md bg-indigo-100/70 text-indigo-800 text-xs font-semibold">
                      {bolum}
                    </span>
                  )}
                  {tescilNo && <span className="tabular-nums">Dip. Tes. No: {tescilNo}</span>}
                  {kase && <span className="break-words">{kase}</span>}
                </div>
              </div>
            )}
            {cevap.metin && (
              <p className="whitespace-pre-wrap bg-white rounded-lg border border-indigo-100 px-3 py-2 text-xs sm:text-sm">
                {cevap.metin}
              </p>
            )}
          </div>
        )
      )}

      {papers.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {papers.map((p) => {
            const full = urls[p.storagePath];
            const thumb = urls[p.thumbPath] || full;
            return (
              <div key={p.id} className="relative group">
                <a
                  href={full || undefined}
                  target="_blank"
                  rel="noreferrer"
                  title={`Konsültasyon kağıdı — ${formatDateTR(p.filmTarihi)} (büyütmek için tıklayın)`}
                  className="block w-24 h-32 rounded-lg border border-indigo-200 bg-white overflow-hidden hover:ring-2 hover:ring-indigo-400 transition"
                >
                  {thumb ? (
                    <img src={thumb} alt="Konsültasyon kağıdı" className="w-full h-full object-cover" />
                  ) : (
                    <span className="flex items-center justify-center h-full text-xs text-slate-400">Görsel yok</span>
                  )}
                </a>
                <span className="absolute bottom-1 left-1 inline-flex items-center gap-0.5 rounded bg-slate-900/70 px-1 text-[0.65rem] font-semibold text-white">
                  <ExternalLink className="w-3 h-3" />
                  {formatDateTR(p.filmTarihi)}
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(p)}
                    title="Kağıdı sil"
                    className="absolute top-1 right-1 p-1 rounded-md bg-white/90 text-rose-600 border border-rose-200 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Konsültasyon Kağıdını Sil"
        message="Bu konsültasyon kağıdı fotoğrafı film arşivinden de kalıcı olarak silinecek. Emin misiniz?"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDeletePaper}
      />
    </div>
  );
}
