import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  UserPlus,
} from 'lucide-react';
import { isSupabaseConfigured, MIN_PASSWORD_LENGTH, supabase } from '../lib/supabase';
import { ThemeToggle } from './HeaderNav';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PRODUCTION_WEB_URL = String(
  import.meta.env.VITE_API_BASE_URL || 'https://klinik-takip-eosin.vercel.app'
).replace(/\/+$/, '');

function getAuthRedirectUrl(path = '') {
  const cleanPath = path ? (path.startsWith('/') ? path : `/${path}`) : '';
  if (typeof window !== 'undefined') {
    const origin = String(window.location.origin || '');
    if (
      origin.startsWith('https://') &&
      !origin.includes('localhost') &&
      !origin.includes('127.0.0.1')
    ) {
      return `${origin}${cleanPath}`;
    }
  }
  return `${PRODUCTION_WEB_URL}${cleanPath}`;
}

function translateAuthError(err) {
  const raw = String(err?.message || err || '').trim();
  const low = raw.toLocaleLowerCase('en-US');
  if (low.includes('invalid login credentials')) {
    return 'E-posta adresi veya şifre hatalı.';
  }
  if (low.includes('email not confirmed')) {
    return 'E-posta adresiniz henüz doğrulanmamış. Gelen kutunuzdaki onay bağlantısına tıklayınız.';
  }
  if (low.includes('signups not allowed') || low.includes('signup_disabled')) {
    return 'Yeni hesap oluşturma kapalı. Hesap açılması için klinik yöneticisine başvurunuz.';
  }
  if (low.includes('user already registered') || low.includes('already been registered')) {
    return 'Bu e-posta adresi zaten kayıtlı. Giriş yapabilir veya şifrenizi sıfırlayabilirsiniz.';
  }
  if (low.includes('password should be at least') || /at least \d+ characters/.test(low)) {
    return `Şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalıdır.`;
  }
  if (low.includes('weak') || low.includes('pwned') || low.includes('leaked')) {
    return 'Bu şifre çok zayıf veya sızdırılmış şifre listelerinde yer alıyor. Lütfen daha güçlü bir şifre seçiniz.';
  }
  if (
    low.includes('rate limit') ||
    low.includes('only request this after') ||
    low.includes('over_email_send_rate_limit')
  ) {
    return 'Çok fazla istek gönderildi. Lütfen birkaç dakika bekleyip tekrar deneyiniz.';
  }
  if (low.includes('different from the old password')) {
    return 'Yeni şifre mevcut şifrenizden farklı olmalıdır.';
  }
  if (low.includes('otp_expired') || low.includes('expired') || low.includes('invalid')) {
    return 'Bağlantının süresi dolmuş veya geçersiz. Lütfen yeni bir şifre sıfırlama bağlantısı isteyiniz.';
  }
  return raw || 'İşlem sırasında bir hata oluştu.';
}

export default function LoginScreen({
  initialMode = 'login',
  recoveryReady = false,
  onRecoveryComplete,
  onCancelRecovery,
}) {
  const [mode, setMode] = useState(initialMode); // 'login' | 'signup' | 'forgot' | 'update-password'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [resetCooldown, setResetCooldown] = useState(0);

  useEffect(() => {
    if (initialMode === 'update-password') {
      setMode('update-password');
      setErrorMsg('');
      setSuccessMsg('');
    }
  }, [initialMode]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const searchParams = new URLSearchParams(window.location.search);
    const errCode = hashParams.get('error_code') || searchParams.get('error_code') || '';
    const errDesc =
      hashParams.get('error_description') ||
      searchParams.get('error_description') ||
      hashParams.get('error') ||
      searchParams.get('error') ||
      '';

    if (errCode || errDesc) {
      setErrorMsg(translateAuthError(`${errCode} ${errDesc}`));
      window.history.replaceState(null, '', window.location.pathname || '/');
    }
  }, []);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const timer = setInterval(() => {
      setResetCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resetCooldown]);

  const switchMode = (nextMode) => {
    setErrorMsg('');
    setSuccessMsg('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setMode(nextMode);
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg('Lütfen e-posta ve şifrenizi giriniz.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error) throw error;
    } catch (err) {
      setErrorMsg(translateAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSignUpSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const cleanEmail = email.trim();

    if (!EMAIL_REGEX.test(cleanEmail)) {
      setErrorMsg('Lütfen geçerli bir e-posta adresi giriniz.');
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setErrorMsg(`Şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalıdır.`);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Şifreler birbiriyle eşleşmiyor.');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo: getAuthRedirectUrl('/'),
        },
      });
      if (error) throw error;

      if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setErrorMsg(
          'Bu e-posta adresi zaten kayıtlı. Giriş yapabilir veya şifrenizi sıfırlayabilirsiniz.'
        );
        return;
      }

      if (!data?.session) {
        setSuccessMsg(
          'Kayıt oluşturuldu! E-posta adresinize gönderilen doğrulama bağlantısına tıkladıktan sonra giriş yapabilirsiniz.'
        );
        setPassword('');
        setConfirmPassword('');
      }
    } catch (err) {
      setErrorMsg(translateAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const cleanEmail = email.trim();

    if (!EMAIL_REGEX.test(cleanEmail)) {
      setErrorMsg('Lütfen geçerli bir e-posta adresi giriniz.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: getAuthRedirectUrl('/sifre-sifirla'),
      });
      if (error) throw error;

      setResetCooldown(60);
      setSuccessMsg(
        'Şifre sıfırlama bağlantısı gönderildi. E-posta adresiniz sistemde kayıtlıysa gelen kutunuza (veya spam klasörünüze) birkaç dakika içinde ulaşacaktır.'
      );
    } catch (err) {
      setErrorMsg(translateAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePasswordSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (password.length < MIN_PASSWORD_LENGTH) {
      setErrorMsg(`Yeni şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalıdır.`);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Şifreler birbiriyle eşleşmiyor.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      setSuccessMsg('Şifreniz başarıyla güncellendi. Uygulamaya yönlendiriliyorsunuz...');
      setPassword('');
      setConfirmPassword('');
      if (typeof window !== 'undefined') {
        window.history.replaceState(null, '', '/bugun');
      }
      setTimeout(() => {
        onRecoveryComplete?.();
      }, 800);
    } catch (err) {
      setErrorMsg(translateAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-slate-50 flex flex-col items-center justify-center px-4 py-8">
      <div className="absolute top-3 right-3">
        <ThemeToggle className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 bg-white hover:bg-teal-50 hover:text-teal-700 text-sm font-semibold text-slate-600 transition" />
      </div>
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8 space-y-5">
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-sm">
            {mode === 'forgot' || mode === 'update-password' ? (
              <KeyRound className="w-6 h-6" />
            ) : (
              <Building2 className="w-6 h-6" />
            )}
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Klinik Hasta &amp; Hekim Takip</h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              {mode === 'forgot'
                ? 'Kayıtlı e-posta adresinizi girin; şifrenizi yenilemeniz için sıfırlama bağlantısı gönderelim.'
                : mode === 'update-password'
                ? 'Hesabınız için yeni bir giriş şifresi belirleyin.'
                : 'Ortak Klinik Otomasyonu, Hekim Takibi & Radyografi'}
            </p>
          </div>
        </div>

        {(mode === 'login' || mode === 'signup') && (
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition ${
                mode === 'login'
                  ? 'bg-white text-teal-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LogIn className="w-4 h-4" />
              Giriş Yap
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold transition ${
                mode === 'signup'
                  ? 'bg-white text-teal-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              Kayıt Ol
            </button>
          </div>
        )}

        {!isSupabaseConfigured && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5 text-xs text-amber-900">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Supabase Yapılandırması Eksik:</strong> Lütfen proje kök dizininde{' '}
              <code>.env</code> dosyası oluşturup yeni Klinik Takip Supabase projesinin{' '}
              <code>VITE_SUPABASE_URL</code> ve <code>VITE_SUPABASE_ANON_KEY</code> değerlerini tanımlayın.
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 flex items-start gap-2 text-xs sm:text-sm text-rose-800">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 flex items-start gap-2 text-xs sm:text-sm text-emerald-800">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label htmlFor="loginEmail" className="block text-xs font-semibold text-slate-600 mb-1.5">
                Klinik Ortak E-posta Adresi
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  id="loginEmail"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="klinik@ornek.com"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="loginPassword" className="block text-xs font-semibold text-slate-600">
                  Şifre
                </label>
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-xs font-semibold text-teal-600 hover:text-teal-700 hover:underline transition"
                >
                  Şifremi Unuttum?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  id="loginPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/50 pl-10 pr-10 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold text-sm py-3 rounded-xl shadow-sm transition"
            >
              {loading ? 'Giriş Yapılıyor...' : 'Kliniğe Giriş Yap'}
            </button>
          </form>
        )}

        {mode === 'signup' && (
          <form onSubmit={handleSignUpSubmit} className="space-y-4">
            <div>
              <label htmlFor="signupEmail" className="block text-xs font-semibold text-slate-600 mb-1.5">
                E-posta Adresi
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  id="signupEmail"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="klinik@ornek.com"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
                />
              </div>
            </div>

            <div>
              <label htmlFor="signupPassword" className="block text-xs font-semibold text-slate-600 mb-1.5">
                Şifre (En az {MIN_PASSWORD_LENGTH} karakter)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  id="signupPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/50 pl-10 pr-10 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="signupConfirmPassword" className="block text-xs font-semibold text-slate-600 mb-1.5">
                Şifre Tekrar
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  id="signupConfirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold text-sm py-3 rounded-xl shadow-sm transition"
            >
              {loading ? 'Hesap Oluşturuluyor...' : 'Kayıt Ol'}
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <div>
              <label htmlFor="forgotEmail" className="block text-xs font-semibold text-slate-600 mb-1.5">
                Kayıtlı E-posta Adresi
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                <input
                  id="forgotEmail"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="klinik@ornek.com"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || resetCooldown > 0}
              className="w-full bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold text-sm py-3 rounded-xl shadow-sm transition"
            >
              {loading
                ? 'Gönderiliyor...'
                : resetCooldown > 0
                ? `Tekrar Gönder (${resetCooldown} sn)`
                : 'Şifre Sıfırlama Bağlantısı Gönder'}
            </button>

            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full flex items-center justify-center gap-1.5 py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Giriş Ekranına Dön
            </button>
          </form>
        )}

        {mode === 'update-password' && (
          <div className="space-y-4">
            {!recoveryReady ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 flex items-start gap-2.5 text-xs sm:text-sm text-amber-900">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Şifre sıfırlama oturumu doğrulanıyor... Bağlantının süresi dolmuşsa yeni bir
                    sıfırlama bağlantısı isteyebilirsiniz.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onCancelRecovery?.();
                    switchMode('forgot');
                  }}
                  className="w-full bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm py-3 rounded-xl shadow-sm transition"
                >
                  Yeni Sıfırlama Bağlantısı İste
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCancelRecovery?.();
                    switchMode('login');
                  }}
                  className="w-full flex items-center justify-center gap-1.5 py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 transition"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Giriş Ekranına Dön
                </button>
              </div>
            ) : (
              <form onSubmit={handleUpdatePasswordSubmit} className="space-y-4">
                <div>
                  <label htmlFor="newPassword" className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Yeni Şifre (En az {MIN_PASSWORD_LENGTH} karakter)
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      id="newPassword"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={MIN_PASSWORD_LENGTH}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-slate-300 bg-slate-50/50 pl-10 pr-10 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="confirmNewPassword" className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Yeni Şifre (Tekrar)
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      id="confirmNewPassword"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={MIN_PASSWORD_LENGTH}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-slate-300 bg-slate-50/50 pl-10 pr-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 outline-none transition"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-semibold text-sm py-3 rounded-xl shadow-sm transition"
                >
                  {loading ? 'Kaydediliyor...' : 'Yeni Şifreyi Kaydet'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
