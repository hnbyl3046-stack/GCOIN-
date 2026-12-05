import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Globe, KeyRound } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

export const AuthScreen: React.FC = () => {
  const { lang, setLang, setTokenAndUser } = useApp();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [hasAdmin, setHasAdmin] = useState<boolean | null>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [twoFactorHint, setTwoFactorHint] = useState<string | null>(null);
  const [requires2fa, setRequires2fa] = useState(false);

  const [issuedRecoveryCode, setIssuedRecoveryCode] = useState<string | null>(null);
  const [pendingAuth, setPendingAuth] = useState<{ token: string; user: any } | null>(null);

  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/public/info')
      .then((r) => r.json())
      .then((d) => {
        if (typeof d.hasAdmin === 'boolean') setHasAdmin(d.hasAdmin);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: email.trim(),
            email: email.trim(),
            password,
            twoFactorCode: requires2fa ? twoFactorCode : undefined,
            deviceName: navigator.userAgent.slice(0, 48),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'فشل تسجيل الدخول');
        if (data.requiresTwoFactor) {
          setRequires2fa(true);
          setTwoFactorHint(data.twoFactorHint || null);
          return;
        }
        setTokenAndUser(data.token, data.user);
      } else {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim(),
            password,
            deviceName: navigator.userAgent.slice(0, 48),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'فشل إنشاء الحساب');
        setIssuedRecoveryCode(data.recoveryCode);
        setPendingAuth({ token: data.token, user: data.user });
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8F9FB] dark:bg-[#0B0F17] text-[#111827] dark:text-slate-100 px-4 py-8">
      <div className="w-full max-w-[420px] space-y-5">
        {/* Top bar: Language switch */}
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
            className="h-9 px-3.5 rounded-full bg-white dark:bg-[#131A26] border border-[#ECEEF2] dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 shadow-2xs"
          >
            <Globe className="w-3.5 h-3.5 text-[#9A7209]" />
            <span>{lang === 'ar' ? 'EN' : 'العربية'}</span>
          </button>
        </div>

        {/* Auth Card (Direct Login / Create Account — No Landing Page) */}
        <div className="gc-card p-6 sm:p-7 space-y-5">
          {/* Emblem + Brand */}
          <div className="flex flex-col items-center text-center gap-2.5 pt-1">
            <img
              src="/src/assets/images/gcoin_logo_emblem_1796506368969.jpg"
              alt="Gcoin Wallet"
              className="w-16 h-16 rounded-full object-cover ring-2 ring-[#EAB308]/40 shadow-sm"
            />
            <div>
              <h1 className="text-xl font-extrabold tracking-tight">Gcoin Wallet</h1>
              <p className="text-xs font-mono-num font-semibold text-[#9A7209] dark:text-amber-400 mt-0.5">
                1 GCO = 1.00 USD
              </p>
            </div>
          </div>

          {issuedRecoveryCode && pendingAuth ? (
            <div className="rounded-2xl border border-[#EAB308]/40 bg-[#FBF8EE] dark:bg-amber-950/20 p-4 space-y-3 text-center">
              <div className="flex items-center justify-center gap-2 text-[#9A7209] dark:text-amber-400 font-bold text-sm">
                <KeyRound className="w-4 h-4" />
                <span>
                  {lang === 'ar' ? 'احفظ رمز الاستعادة (يظهر مرة واحدة)' : 'Save Recovery Code (Shown Once)'}
                </span>
              </div>
              <p className="font-mono-num text-base font-bold tracking-wider select-all">
                {issuedRecoveryCode}
              </p>
              <button
                type="button"
                onClick={() => setTokenAndUser(pendingAuth.token, pendingAuth.user)}
                className="w-full min-h-[48px] gc-btn-gold text-sm"
              >
                {lang === 'ar' ? 'الدخول إلى المحفظة' : 'Enter Wallet'}
              </button>
            </div>
          ) : (
            <>
              {hasAdmin === false && (
                <div className="rounded-2xl bg-[#EFFAF5] dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-300 text-center">
                  {lang === 'ar'
                    ? 'أول حساب يتم إنشاؤه يحصل تلقائياً على صلاحيات الإدارة العامة.'
                    : 'The first account registered automatically receives Admin privileges.'}
                </div>
              )}

              {/* Segmented Pill Toggle */}
              <div className="gc-pill-track grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`min-h-[40px] text-xs transition ${
                    mode === 'login'
                      ? 'gc-pill-active'
                      : 'font-semibold text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {lang === 'ar' ? 'تسجيل الدخول' : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                    setRequires2fa(false);
                  }}
                  className={`min-h-[40px] text-xs transition ${
                    mode === 'register'
                      ? 'gc-pill-active'
                      : 'font-semibold text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {lang === 'ar' ? 'إنشاء حساب' : 'Create Account'}
                </button>
              </div>

              {error && (
                <div className="rounded-2xl bg-[#FEE2E2]/70 dark:bg-red-950/30 border border-[#FECACA] dark:border-red-800/50 px-4 py-3 text-xs text-[#DC2626] dark:text-red-300 font-medium">
                  {error}
                </div>
              )}

              {/* Email + Password ONLY (No referral code field) */}
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    {lang === 'ar' ? 'البريد الإلكتروني' : 'Email'}
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    dir="ltr"
                    className="gc-input text-left"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    {lang === 'ar' ? 'كلمة المرور' : 'Password'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      dir="ltr"
                      className="gc-input text-left pe-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label="Toggle password"
                      className="absolute inset-y-0 end-3 flex items-center text-slate-400 hover:text-slate-600"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {mode === 'login' && requires2fa && (
                  <div className="rounded-2xl border border-[#EAB308]/40 bg-[#FBF8EE] dark:bg-amber-950/20 p-3 space-y-2">
                    <p className="text-xs font-semibold text-[#9A7209] dark:text-amber-400">
                      {lang === 'ar' ? 'رمز المصادقة الثنائية' : 'Two-Factor Code'}
                      {twoFactorHint ? ` (${twoFactorHint})` : ''}
                    </p>
                    <input
                      type="text"
                      required
                      value={twoFactorCode}
                      onChange={(e) => setTwoFactorCode(e.target.value)}
                      placeholder="6-digit code"
                      className="gc-input font-mono-num text-center"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || !email.trim() || password.length < 6}
                  className="w-full min-h-[50px] gc-btn-gold text-sm mt-1"
                >
                  {loading
                    ? '...'
                    : mode === 'login'
                    ? lang === 'ar'
                      ? 'تسجيل الدخول'
                      : 'Sign In'
                    : lang === 'ar'
                    ? 'إنشاء حساب'
                    : 'Create Account'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
