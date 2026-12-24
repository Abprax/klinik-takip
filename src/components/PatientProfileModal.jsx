import { useEffect, useState } from 'react';
import { UserRound, X } from 'lucide-react';
import DoctorSelect from './DoctorSelect';
import PhoneInput from './PhoneInput';
import { sorumluOlabilenler } from '../lib/utils';
import { formatTurkishPhoneInput } from '../lib/whatsappReminderUtils';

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
  const [telefon2, setTelefon2] = useState('');
  const [iletisimKisi, setIletisimKisi] = useState('');
  const [hatirlatmaIletisim, setHatirlatmaIletisim] = useState(true);
  const [tcNo, setTcNo] = useState('');
  const [dogumTarihi, setDogumTarihi] = useState('');
  const [doktorId, setDoktorId] = useState('');
  const [doktorDegisiklikNotu, setDoktorDegisiklikNotu] = useState('');
  const [not, setNot] = useState('');

  useEffect(() => {
    if (!open) return;
    setHastaAdi(initialProfile?.hastaAdi || '');
    setProtokolNo(initialProfile?.protokolNo || '');
    setTelefon(formatTurkishPhoneInput(initialProfile?.telefon || ''));
    setTelefon2(formatTurkishPhoneInput(initialProfile?.telefon2 || ''));
    setIletisimKisi(initialProfile?.iletisimKisi || '');
    // Yeni girilen iletişim kişisine hatırlatma varsayılan olarak gider.
    setHatirlatmaIletisim(initialProfile?.telefon2 ? initialProfile.hatirlatmaIletisim === true : true);
    setTcNo(initialProfile?.tcNo || '');
    setDogumTarihi(initialProfile?.dogumTarihi || '');
    setDoktorId(initialProfile?.doktorId || '');
    setDoktorDegisiklikNotu('');
    setNot(initialProfile?.not || '');
  }, [open, initialProfile]);

  if (!open) return null;

  // Doktorsuz hastaya ilk kez doktor eklemek değişiklik sayılmaz (neden sorulmaz).
  const isDoctorChanged =
    Boolean(initialProfile?.id) && Boolean(initialProfile?.doktorId) && doktorId !== initialProfile.doktorId;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!hastaAdi.trim()) return;
    onSave({
      id: initialProfile?.id || '',
      hastaAdi: hastaAdi.trim(),
      protokolNo: protokolNo.trim(),
      telefon: telefon.trim(),
      telefon2: telefon2.trim(),
      iletisimKisi: iletisimKisi.trim(),
      hatirlatmaIletisim,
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
              <PhoneInput value={telefon} onChange={setTelefon} />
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

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  2. Telefon (İletişim Kişisi)
                </label>
                <PhoneInput value={telefon2} onChange={setTelefon2} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Kim?</label>
                <input
                  type="text"
                  value={iletisimKisi}
                  onChange={(e) => setIletisimKisi(e.target.value)}
                  placeholder="Örn: Kızı Ayşe, Annesi (veli)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
                />
              </div>
            </div>
            {telefon2.trim() && (
              <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={hatirlatmaIletisim}
                  onChange={(e) => setHatirlatmaIletisim(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-teal-600"
                />
                <span>
                  Randevu hatırlatma mesajları bu numaraya gitsin
                  <span className="block text-[11px] text-slate-500">
                    İşaretli değilse hastanın kendi numarasına gider; hastanın numarası yoksa yine bu numaraya gider.
                  </span>
                </span>
              </label>
            )}
          </div>

          <DoctorSelect
            id="patientProfileDoctor"
            label="Sorumlu Doktor"
            value={doktorId}
            onChange={setDoktorId}
            doctors={sorumluOlabilenler(doctors)}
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
