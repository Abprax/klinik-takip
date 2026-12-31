import { useEffect, useState } from 'react';
import { KeyRound, Power, ShieldCheck, Trash2, UserPlus, X } from 'lucide-react';
import {
  createDoctorAccount,
  deleteDoctorAccount,
  setDoctorAccountActive,
  setDoctorAccountPassword,
} from '../lib/api';
import { formatDoctorName } from '../lib/utils';

const INPUT =
  'w-full rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 focus:bg-white focus:border-teal-500 outline-none';

function formatDateTime(iso) {
  if (!iso) return 'Henüz giriş yapmadı';
  try {
    return new Date(iso).toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

// Yönetici: bir hekimin uygulamaya giriş hesabını oluşturur / yönetir.
export default function DoctorAccountModal({ doctor, account, onClose, onChanged, showLoading, hideLoading, showToast }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setEmail('');
    setPassword('');
    setNewPassword('');
    setConfirmDelete(false);
  }, [doctor?.id, account?.authUserId]);

  if (!doctor) return null;

  const run = async (message, fn, successMsg) => {
    showLoading?.(message);
    try {
      await fn();
      showToast?.(successMsg, 'success');
      await onChanged?.();
      return true;
    } catch (err) {
      showToast?.(err?.message || 'İşlem başarısız oldu.', 'error');
      return false;
    } finally {
      hideLoading?.();
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const ok = await run(
      'Giriş hesabı oluşturuluyor...',
      () => createDoctorAccount({ doktorId: doctor.id, email: email.trim(), password }),
      `${formatDoctorName(doctor)} için giriş hesabı oluşturuldu.`
    );
    if (ok) setPassword('');
  };

  const handlePassword = async (e) => {
    e.preventDefault();
    const ok = await run(
      'Şifre güncelleniyor...',
      () => setDoctorAccountPassword({ authUserId: account.authUserId, password: newPassword }),
      'Şifre güncellendi.'
    );
    if (ok) setNewPassword('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-xl max-w-lg w-full border border-slate-100 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Giriş Hesabı</h3>
              <p className="text-sm text-slate-600">{formatDoctorName(doctor)}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {!account ? (
            <form onSubmit={handleCreate} className="space-y-3">
              <p className="text-sm text-slate-600">
                Hekim bu e-posta ve şifreyle giriş yaptığında <strong>doktor yetkileriyle</strong> çalışır: tüm
                hastaları görür, yalnızca kendi kayıtlarını düzenler, kendi hakedişini görür; ödeme ve prim ayarları salt
                okunurdur. Geçmiş kayıt değişiklikleri onayınıza gelir.
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">E-posta</label>
                <input
                  type="email"
                  required
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={INPUT}
                  placeholder="hekim@ornek.com"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Şifre (en az 8 karakter)</label>
                <input
                  type="text"
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={INPUT}
                  placeholder="Hekime ileteceğiniz şifre"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Bu e-postayla daha önce açılmış (verisi olmayan) bir hesap varsa şifre boş bırakılabilir; hesap
                  doktor olarak bağlanır.
                </p>
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition"
              >
                <UserPlus className="w-4 h-4" />
                Giriş Hesabı Oluştur
              </button>
            </form>
          ) : (
            <>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 break-all">{account.email}</span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-xs font-bold ${
                      account.aktif ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {account.aktif ? 'Erişim Açık' : 'Erişim Kapalı'}
                  </span>
                </div>
                <div className="text-xs text-slate-500">Son giriş: {formatDateTime(account.lastSignInAt)}</div>
              </div>

              <form onSubmit={handlePassword} className="space-y-2">
                <label className="block text-xs font-semibold text-slate-600">Yeni şifre belirle</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    minLength={8}
                    required
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className={INPUT}
                    placeholder="En az 8 karakter"
                  />
                  <button
                    type="submit"
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold transition"
                  >
                    <KeyRound className="w-4 h-4" />
                    Kaydet
                  </button>
                </div>
              </form>

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={() =>
                    run(
                      account.aktif ? 'Erişim kapatılıyor...' : 'Erişim açılıyor...',
                      () => setDoctorAccountActive({ authUserId: account.authUserId, aktif: !account.aktif }),
                      account.aktif ? 'Hekimin erişimi kapatıldı.' : 'Hekimin erişimi açıldı.'
                    )
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 transition"
                >
                  <Power className="w-4 h-4" />
                  {account.aktif ? 'Erişimi Kapat' : 'Erişimi Aç'}
                </button>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-sm font-semibold text-rose-700 transition"
                  >
                    <Trash2 className="w-4 h-4" />
                    Hesabı Sil
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await run(
                        'Hesap siliniyor...',
                        () => deleteDoctorAccount({ authUserId: account.authUserId }),
                        'Giriş hesabı silindi. Hekimin kayıtları korunur.'
                      );
                      if (ok) onClose?.();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-sm font-semibold text-white transition"
                  >
                    <Trash2 className="w-4 h-4" />
                    Emin misiniz? Sil
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500">
                Erişimi kapatmak hesabı silmeden girişini durdurur. Hesabı silmek yalnızca giriş bilgisini kaldırır;
                hekimin işlem kayıtları, hastaları ve hakedişi korunur.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
