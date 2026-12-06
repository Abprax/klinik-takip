import { useState } from 'react';
import { Banknote, Plus, Trash2 } from 'lucide-react';
import { PAYMENT_METHODS } from '../lib/constants';
import { addPayment, deletePayment } from '../lib/api';
import { formatDateTR, formatTL, toIsoDateLocal } from '../lib/utils';
import DoctorSelect, { DoctorBadge } from './DoctorSelect';

export default function PatientPaymentsPanel({
  hastaAdi,
  defaultDoktorId = '',
  doctors = [],
  totalUcret = 0,
  totalOdenen = 0,
  bakiye = 0,
  payments = [],
  onChanged,
  showLoading,
  hideLoading,
  showToast,
}) {
  const [showForm, setShowForm] = useState(false);
  const [tarih, setTarih] = useState(() => toIsoDateLocal(new Date()));
  const [tutar, setTutar] = useState('');
  const [odemeYontemi, setOdemeYontemi] = useState('Nakit');
  const [doktorId, setDoktorId] = useState(defaultDoktorId || '');
  const [aciklama, setAciklama] = useState('');

  const handleAdd = async (e) => {
    e.preventDefault();
    const val = Number(tutar);
    if (Number.isNaN(val) || val <= 0) {
      showToast('Lütfen geçerli bir ödeme tutarı giriniz.', 'error');
      return;
    }

    showLoading('Ödeme kaydediliyor...');
    try {
      const res = await addPayment({
        hasta: hastaAdi,
        doktorId: doktorId || defaultDoktorId || '',
        tarih,
        tutar: val,
        odemeYontemi,
        aciklama,
      });
      showToast(res.message || 'Ödeme kaydedildi.', 'success');
      setTutar('');
      setAciklama('');
      setShowForm(false);
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Ödeme kaydedilemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  const handleDelete = async (p) => {
    if (!window.confirm(`${formatDateTR(p.tarih)} tarihli ${formatTL(p.tutar)} ödemesini silmek istiyor musunuz?`)) {
      return;
    }
    showLoading('Ödeme siliniyor...');
    try {
      await deletePayment(p.id);
      showToast('Ödeme kaydı silindi.', 'success');
      await onChanged?.();
    } catch (err) {
      showToast(err.message || 'Ödeme silinemedi.', 'error');
    } finally {
      hideLoading();
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Banknote className="w-5 h-5 text-emerald-600" />
          <h3 className="text-sm sm:text-base font-bold text-slate-900">
            Hasta Cari &amp; Ödeme Takibi
          </h3>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowForm((v) => !v);
            if (!tutar && bakiye > 0) setTutar(String(bakiye));
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
        >
          <Plus className="w-3.5 h-3.5" />
          {showForm ? 'Formu Kapat' : 'Ödeme / Tahsilat Ekle'}
        </button>
      </div>

      {/* Cari Özet Kutuları */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
          <div className="text-[11px] font-semibold text-slate-500">Toplam Tedavi Tutarı</div>
          <div className="text-sm sm:text-lg font-extrabold text-slate-900 mt-0.5">
            {formatTL(totalUcret)}
          </div>
        </div>
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
          <div className="text-[11px] font-semibold text-emerald-700">Toplam Ödenen</div>
          <div className="text-sm sm:text-lg font-extrabold text-emerald-800 mt-0.5">
            {formatTL(totalOdenen)}
          </div>
        </div>
        <div
          className={`rounded-xl border p-3 ${
            bakiye > 0
              ? 'bg-rose-50 border-rose-200'
              : bakiye < 0
              ? 'bg-sky-50 border-sky-200'
              : 'bg-teal-50 border-teal-200'
          }`}
        >
          <div
            className={`text-[11px] font-semibold ${
              bakiye > 0 ? 'text-rose-700' : bakiye < 0 ? 'text-sky-700' : 'text-teal-700'
            }`}
          >
            {bakiye > 0 ? 'Kalan Borç' : bakiye < 0 ? 'Fazla Ödeme / Avans' : 'Bakiye'}
          </div>
          <div
            className={`text-sm sm:text-lg font-extrabold mt-0.5 ${
              bakiye > 0 ? 'text-rose-800' : bakiye < 0 ? 'text-sky-800' : 'text-teal-800'
            }`}
          >
            {formatTL(Math.abs(bakiye))}
          </div>
        </div>
      </div>

      {/* Ödeme Ekleme Formu */}
      {showForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Tarih *</label>
              <input
                type="date"
                required
                value={tarih}
                onChange={(e) => setTarih(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Tutar (₺) *</label>
              <input
                type="number"
                min={1}
                step="any"
                required
                value={tutar}
                onChange={(e) => setTutar(e.target.value)}
                placeholder="Örn: 3000"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Yöntem</label>
              <select
                value={odemeYontemi}
                onChange={(e) => setOdemeYontemi(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <DoctorSelect
              id="paymentDoctor"
              label="İlgili Hekim"
              value={doktorId || defaultDoktorId}
              onChange={setDoktorId}
              doctors={doctors}
            />
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={aciklama}
              onChange={(e) => setAciklama(e.target.value)}
              placeholder="Açıklama (örn: İmplant 1. taksit, ön ödeme...)"
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
            />
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition shrink-0"
            >
              Ödemeyi Kaydet
            </button>
          </div>
        </form>
      )}

      {/* Ödeme Geçmişi */}
      {payments.length === 0 ? (
        <p className="text-xs text-slate-400">Henüz kayıtlı ödeme bulunmuyor.</p>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
          {payments.map((p) => (
            <div
              key={p.id}
              className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white hover:bg-slate-50/70"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md">
                    {formatDateTR(p.tarih)}
                  </span>
                  <span className="text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                    {p.odemeYontemi}
                  </span>
                  {p.doktorId && <DoctorBadge doktorId={p.doktorId} doctors={doctors} size="xs" />}
                </div>
                {p.aciklama && <p className="text-xs text-slate-500 mt-1">{p.aciklama}</p>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-sm font-extrabold text-emerald-700">
                  +{formatTL(p.tutar)}
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(p)}
                  title="Ödemeyi Sil"
                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
