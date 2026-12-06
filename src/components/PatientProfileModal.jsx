import { useEffect, useState } from 'react';
import { UserRound, X } from 'lucide-react';
import DoctorSelect from './DoctorSelect';

export default function PatientProfileModal({
  open,
  initialProfile,
  doctors = [],
  onClose,
  onSave,
}) {
  const [hastaAdi, setHastaAdi] = useState('');
  const [protokolNo, setProtokolNo] = useState('');
  const [telefon, setTelefon] = useState('');
  const [tcNo, setTcNo] = useState('');
  const [dogumTarihi, setDogumTarihi] = useState('');
  const [doktorId, setDoktorId] = useState('');
  const [doktorDegisiklikNotu, setDoktorDegisiklikNotu] = useState('');
  const [not, setNot] = useState('');

  useEffect(() => {
    if (!open) return;
    setHastaAdi(initialProfile?.hastaAdi || '');
    setProtokolNo(initialProfile?.protokolNo || '');
    setTelefon(initialProfile?.telefon || '');
    setTcNo(initialProfile?.tcNo || '');
    setDogumTarihi(initialProfile?.dogumTarihi || '');
    setDoktorId(initialProfile?.doktorId || '');
    setDoktorDegisiklikNotu('');
    setNot(initialProfile?.not || '');
  }, [open, initialProfile]);

  if (!open) return null;

  const isDoctorChanged = Boolean(initialProfile?.id) && doktorId !== (initialProfile?.doktorId || '');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!hastaAdi.trim()) return;
    onSave({
      id: initialProfile?.id || '',
      hastaAdi: hastaAdi.trim(),
      protokolNo: protokolNo.trim(),
      telefon: telefon.trim(),
      tcNo: tcNo.trim(),
      dogumTarihi,
      doktorId,
      doktorDegisiklikNotu: doktorDegisiklikNotu.trim(),
      not: not.trim(),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 py-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-5 border border-slate-100 space-y-4 my-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <UserRound className="w-5 h-5 text-teal-600" />
            <h3 className="text-base font-bold text-slate-900">
              {initialProfile?.hastaAdi ? 'Hasta Kartını Düzenle' : 'Yeni Hasta Ekle'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Hasta Adı Soyadı *
              </label>
              <input
                type="text"
                required
                value={hastaAdi}
                onChange={(e) => setHastaAdi(e.target.value)}
                placeholder="Örn: Mehmet Demir"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Protokol No
              </label>
              <input
                type="text"
                value={protokolNo}
                onChange={(e) => setProtokolNo(e.target.value)}
                placeholder="Örn: 2026-104"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Telefon</label>
              <input
                type="text"
                value={telefon}
                onChange={(e) => setTelefon(e.target.value)}
                placeholder="05XX XXX XX XX"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">TC Kimlik No</label>
              <input
                type="text"
                maxLength={11}
                value={tcNo}
                onChange={(e) => setTcNo(e.target.value)}
                placeholder="11 haneli TC"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Doğum Tarihi
              </label>
              <input
                type="date"
                value={dogumTarihi}
                onChange={(e) => setDogumTarihi(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
              />
            </div>
          </div>

          <DoctorSelect
            id="patientProfileDoctor"
            label="Sorumlu Doktor"
            value={doktorId}
            onChange={setDoktorId}
            doctors={doctors}
            emptyLabel="Doktor Atanmadı"
          />

          {isDoctorChanged && (
            <div>
              <label className="block text-xs font-semibold text-amber-800 mb-1">
                Doktor Değişikliği Nedeni (opsiyonel)
              </label>
              <input
                type="text"
                value={doktorDegisiklikNotu}
                onChange={(e) => setDoktorDegisiklikNotu(e.target.value)}
                placeholder="Örn: Protez aşaması için devredildi"
                className="w-full rounded-xl border border-amber-300 bg-amber-50/50 px-3 py-2 text-sm outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Hasta Notu</label>
            <textarea
              rows={2}
              value={not}
              onChange={(e) => setNot(e.target.value)}
              placeholder="Adres, referans, özel notlar..."
              className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none focus:bg-white focus:border-teal-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition"
            >
              Kaydet
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
