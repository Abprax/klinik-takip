import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Check, ClipboardCheck, Trash2, X } from 'lucide-react';
import {
  cancelChangeRequest,
  decideChangeRequest,
  getChangeRequestFieldLabel,
  getChangeRequests,
} from '../lib/api';
import { useRole } from '../lib/role';
import { formatDateTR, formatTL } from '../lib/utils';
import { DoctorBadge } from './DoctorSelect';

const DURUM_STIL = {
  bekliyor: 'bg-amber-100 text-amber-900',
  onaylandi: 'bg-emerald-100 text-emerald-800',
  reddedildi: 'bg-rose-100 text-rose-800',
  iptal: 'bg-slate-200 text-slate-700',
};
const DURUM_ETIKET = { bekliyor: 'Onay Bekliyor', onaylandi: 'Onaylandı', reddedildi: 'Reddedildi', iptal: 'İptal Edildi' };
const PARA_ALANLARI = new Set(['birim_prim', 'toplam_prim']);
// İşlem ücreti kaldırıldı; eski sürüm (EXE / APK) taleplerinde hâlâ gelebilir, gösterilmez
const ESKI_ALANLAR = new Set(['birim_ucret', 'toplam_ucret']);

function formatValue(key, value) {
  if (value === null || value === undefined || value === '') return '—';
  if (PARA_ALANLARI.has(key)) return formatTL(Number(value) || 0);
  if (key === 'tarih' && /^\d{4}-\d{2}-\d{2}$/.test(String(value))) return formatDateTR(value);
  return String(value);
}

const degisenAlanlar = (t) => Object.keys(t.yeniDeger || {}).filter((k) => !ESKI_ALANLAR.has(k));

// Yalnızca prim içeren talep: doktorun geçmiş güne eklediği kaydın primi onay bekliyor
const primTalebiMi = (t) => {
  const alanlar = degisenAlanlar(t);
  return t.islem === 'guncelle' && alanlar.length > 0 && alanlar.every((k) => k === 'birim_prim' || k === 'toplam_prim');
};

function formatCreated(iso) {
  try {
    return new Date(iso).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

export default function ChangeRequestsModal({ open, doctors = [], onClose, onChanged, showLoading, hideLoading, showToast }) {
  const role = useRole();
  const [filter, setFilter] = useState('bekliyor');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notes, setNotes] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await getChangeRequests({ durum: filter === 'tumu' ? '' : filter }));
    } catch (err) {
      showToast?.(err?.message || 'Talepler yüklenemedi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [filter, showToast]);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  if (!open) return null;

  const act = async (message, fn) => {
    showLoading?.(message);
    try {
      const res = await fn();
      showToast?.(res?.message || 'İşlem tamamlandı.', 'success');
      await load();
      await onChanged?.();
    } catch (err) {
      showToast?.(err?.message || 'İşlem başarısız oldu.', 'error');
    } finally {
      hideLoading?.();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-3 sm:px-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-3xl border border-slate-100 max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {role.isAdmin ? 'Kayıt Değişiklik Talepleri' : 'Değişiklik Taleplerim'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600">
                {role.isAdmin
                  ? 'Hekimlerin geçmiş tarihli kayıtları için düzenleme, silme ve prim onayı talepleri.'
                  : 'Geçmiş tarihli kayıtlarınızın düzenleme, silme ve prim talepleri yönetici onayından sonra işlenir.'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-3 flex flex-wrap gap-1.5">
          {[
            ['bekliyor', 'Bekleyen'],
            ['onaylandi', 'Onaylanan'],
            ['reddedildi', 'Reddedilen'],
            ['tumu', 'Tümü'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-3 py-1 rounded-full text-xs sm:text-sm font-semibold border transition ${
                filter === id
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto space-y-3">
          {loading && <p className="text-sm text-slate-500">Yükleniyor...</p>}
          {!loading && items.length === 0 && (
            <p className="text-sm text-slate-500 text-center py-8">Bu filtrede talep yok.</p>
          )}
          {items.map((t) => {
            const eski = t.eskiDeger || {};
            const degisen = degisenAlanlar(t);
            return (
              <div key={t.id} className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-bold ${
                        t.islem === 'sil' ? 'bg-rose-600 text-white' : 'bg-sky-600 text-white'
                      }`}
                    >
                      {t.islem === 'sil' ? 'SİLME' : primTalebiMi(t) ? 'PRİM ONAYI' : 'DÜZENLEME'}
                    </span>
                    <DoctorBadge doktorId={t.doktorId} doctors={doctors} />
                    <span className="text-xs text-slate-500">{formatCreated(t.createdAt)}</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md text-xs font-bold ${DURUM_STIL[t.durum] || ''}`}>
                    {DURUM_ETIKET[t.durum] || t.durum}
                  </span>
                </div>

                <div className="text-sm text-slate-800">
                  <strong>{eski.hasta || '—'}</strong> · {formatValue('tarih', eski.tarih)} · {eski.islem || '—'}
                  {eski.dis_no ? ` · Diş ${eski.dis_no}` : ''}
                </div>

                {t.islem === 'guncelle' && degisen.length > 0 && (
                  <div className="rounded-lg bg-slate-50 border border-slate-100 divide-y divide-slate-100">
                    {degisen.map((k) => (
                      <div key={k} className="px-3 py-1.5 grid grid-cols-[7.5rem_1fr] gap-2 text-xs sm:text-sm">
                        <span className="font-semibold text-slate-600">{getChangeRequestFieldLabel(k)}</span>
                        <span className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="text-rose-700 line-through break-all">{formatValue(k, eski[k])}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="text-emerald-800 font-semibold break-all">{formatValue(k, t.yeniDeger[k])}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {t.aciklama && (
                  <p className="text-xs sm:text-sm text-slate-700">
                    <span className="font-semibold">Hekim açıklaması:</span> {t.aciklama}
                  </p>
                )}
                {t.yoneticiNotu && (
                  <p className="text-xs sm:text-sm text-slate-700">
                    <span className="font-semibold">Yönetici notu:</span> {t.yoneticiNotu}
                  </p>
                )}

                {t.durum === 'bekliyor' && role.isAdmin && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={notes[t.id] || ''}
                      onChange={(e) => setNotes((n) => ({ ...n, [t.id]: e.target.value }))}
                      placeholder="Not (isteğe bağlı)"
                      className="flex-1 rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-1.5 text-sm outline-none focus:bg-white focus:border-teal-500"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          act('Talep reddediliyor...', () => decideChangeRequest(t.id, false, notes[t.id] || ''))
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-semibold"
                      >
                        <X className="w-4 h-4" />
                        Reddet
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          act('Talep onaylanıyor...', () => decideChangeRequest(t.id, true, notes[t.id] || ''))
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
                      >
                        <Check className="w-4 h-4" />
                        {t.islem === 'sil' ? 'Onayla ve Sil' : 'Onayla'}
                      </button>
                    </div>
                  </div>
                )}
                {t.durum === 'bekliyor' && role.isDoctor && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => act('Talep iptal ediliyor...', () => cancelChangeRequest(t.id))}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold"
                    >
                      <Trash2 className="w-4 h-4" />
                      Talebi Geri Çek
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
