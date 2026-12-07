import React, { useState } from 'react';
import { CheckCircle2, Database, Loader2, Server, ShieldCheck } from 'lucide-react';
import { NATIVE_GCO_LOGO } from './ui/PagePrimitives.tsx';

export interface InstallStatus {
  needsInstall: boolean;
  dbConfigured: boolean;
  dbConnected: boolean;
  schemaReady: boolean;
  hasAdmin: boolean;
  dbError?: string | null;
}

interface Props {
  status: InstallStatus;
  onCompleted: (auth?: { token: string; user: any }) => void;
}

export const InstallerScreen: React.FC<Props> = ({ status, onCompleted }) => {
  const [dbMode, setDbMode] = useState<'url' | 'fields'>('fields');
  const [databaseUrl, setDatabaseUrl] = useState('');
  const [host, setHost] = useState('localhost');
  const [port, setPort] = useState('3306');
  const [database, setDatabase] = useState('');
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [useSsl, setUseSsl] = useState(false);

  const [appName, setAppName] = useState('محفظة جي كوين');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminDisplayName, setAdminDisplayName] = useState('مسؤول المنصة');

  const [submitting, setSubmitting] = useState(false);
  const [testingDb, setTestingDb] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [error, setError] = useState('');

  const buildDbPayload = () => {
    if (dbMode === 'url') {
      return { databaseUrl, useSsl };
    }
    return {
      host,
      port: Number(port || 3306),
      database,
      user,
      password,
      useSsl,
    };
  };

  const handleTestDb = async () => {
    setError('');
    setTestResult(null);
    setTestingDb(true);
    try {
      const res = await fetch('/api/installer/test-db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildDbPayload()),
      });
      const data = await res.json();
      if (!res.ok) {
        setTestResult({ ok: false, text: data?.error || 'فشل الاتصال بقاعدة البيانات' });
        return;
      }
      setTestResult({
        ok: true,
        text: `تم الاتصال بنجاح (${data?.version || 'MySQL'})`,
      });
    } catch (err: any) {
      setTestResult({ ok: false, text: err?.message || 'تعذر اختبار الاتصال' });
    } finally {
      setTestingDb(false);
    }
  };

  const handleInstall = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        appName,
        adminEmail,
        adminPassword,
        adminDisplayName,
      };
      if (!status.dbConnected) {
        Object.assign(payload, buildDbPayload());
      }

      const res = await fetch('/api/installer/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'فشل إكمال التنصيب');
      }
      if (data.token && data.user) {
        onCompleted({ token: data.token, user: data.user });
      } else {
        onCompleted();
      }
    } catch (err: any) {
      setError(err?.message || 'حدث خطأ أثناء التنصيب');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] dark:bg-[#0B0F17] flex items-center justify-center p-4">
      <div className="w-full max-w-lg gc-card p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <img
            src={NATIVE_GCO_LOGO}
            alt="محفظة جي كوين"
            className="w-16 h-16 rounded-full mx-auto object-cover border-2 border-[#F5C518] shadow-md"
          />
          <h1 className="text-2xl font-extrabold text-[#111827] dark:text-white">
            تنصيب المنصة التلقائي
          </h1>
          <p className="text-xs text-[#6B7280] dark:text-slate-400">
            معالج التهيئة السريع على خوادم Node.js و Hostinger
          </p>
        </div>

        {/* Auto-check status list */}
        <div className="rounded-2xl bg-[#F8F9FB] dark:bg-slate-900 border border-[#ECEEF2] dark:border-slate-800 p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-bold text-[#111827] dark:text-slate-200">
              <Server className="w-4 h-4 text-[#9A7209]" />
              <span>خادم Node.js و Express</span>
            </span>
            <span className="flex items-center gap-1 text-[#10B981] font-bold">
              <CheckCircle2 className="w-4 h-4" />
              <span>يعمل</span>
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-bold text-[#111827] dark:text-slate-200">
              <Database className="w-4 h-4 text-[#9A7209]" />
              <span>قاعدة بيانات MySQL</span>
            </span>
            <span
              className={`font-bold ${
                status.dbConnected ? 'text-[#10B981]' : 'text-amber-600'
              }`}
            >
              {status.dbConnected ? 'متصلة تلقائياً' : 'بانتظار الإعداد'}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-bold text-[#111827] dark:text-slate-200">
              <ShieldCheck className="w-4 h-4 text-[#9A7209]" />
              <span>حساب المدير الأعلى</span>
            </span>
            <span className="font-bold text-amber-600">
              {status.hasAdmin ? 'مُعد' : 'مطلوب الإنشاء'}
            </span>
          </div>
        </div>

        {status.dbError && !status.dbConnected && (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-3 text-xs text-amber-800 dark:text-amber-200">
            ملاحظة اتصال: {status.dbError}
          </div>
        )}

        <form onSubmit={handleInstall} className="space-y-4">
          {!status.dbConnected && (
            <div className="space-y-3 pt-1 border-t border-[#ECEEF2] dark:border-slate-800">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold text-[#111827] dark:text-white">
                  1. ربط قاعدة بيانات MySQL
                </p>
                <div className="gc-pill-track flex gap-1">
                  <button
                    type="button"
                    onClick={() => setDbMode('fields')}
                    className={`px-3 py-1 text-[11px] rounded-full ${
                      dbMode === 'fields' ? 'gc-pill-active' : 'text-[#6B7280]'
                    }`}
                  >
                    حقول منفصلة
                  </button>
                  <button
                    type="button"
                    onClick={() => setDbMode('url')}
                    className={`px-3 py-1 text-[11px] rounded-full ${
                      dbMode === 'url' ? 'gc-pill-active' : 'text-[#6B7280]'
                    }`}
                  >
                    رابط الاتصال
                  </button>
                </div>
              </div>

              {dbMode === 'url' ? (
                <div>
                  <label className="block text-xs font-bold text-[#6B7280] mb-1">
                    رابط MySQL (DATABASE_URL)
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={databaseUrl}
                    onChange={(e) => setDatabaseUrl(e.target.value)}
                    placeholder="mysql://user:password@localhost:3306/dbname"
                    className="gc-input font-mono-num"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-[#6B7280] mb-1">المضيف (Host)</label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      value={host}
                      onChange={(e) => setHost(e.target.value)}
                      className="gc-input font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#6B7280] mb-1">المنفذ (Port)</label>
                    <input
                      type="number"
                      required
                      dir="ltr"
                      value={port}
                      onChange={(e) => setPort(e.target.value)}
                      className="gc-input font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#6B7280] mb-1">اسم القاعدة</label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      value={database}
                      onChange={(e) => setDatabase(e.target.value)}
                      className="gc-input font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#6B7280] mb-1">اسم المستخدم</label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      value={user}
                      onChange={(e) => setUser(e.target.value)}
                      className="gc-input font-mono-num"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-bold text-[#6B7280] mb-1">كلمة مرور القاعدة</label>
                    <input
                      type="password"
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="gc-input font-mono-num"
                    />
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2 text-xs font-semibold text-[#6B7280] cursor-pointer">
                <input
                  type="checkbox"
                  checked={useSsl}
                  onChange={(e) => setUseSsl(e.target.checked)}
                  className="rounded accent-[#9A7209]"
                />
                <span>تفعيل الاتصال المشفر SSL (للقواعد السحابية فقط — اتركه مغلقاً في هوستنجر المحلي)</span>
              </label>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleTestDb}
                  disabled={testingDb || submitting}
                  className="gc-btn-gold-soft px-4 py-2 text-xs font-bold flex items-center gap-2"
                >
                  {testingDb && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{testingDb ? 'جاري فحص الاتصال...' : 'فحص الاتصال بقاعدة البيانات'}</span>
                </button>
                {testResult && (
                  <span
                    className={`text-xs font-bold ${
                      testResult.ok ? 'text-[#10B981]' : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {testResult.text}
                  </span>
                )}
              </div>
            </div>
          )}

          {!status.hasAdmin && (
            <div className="space-y-3 pt-2 border-t border-[#ECEEF2] dark:border-slate-800">
              <p className="text-xs font-extrabold text-[#111827] dark:text-white">
                {status.dbConnected ? '1.' : '2.'} إعداد حساب المدير الأعلى
              </p>

              <div>
                <label className="block text-xs font-bold text-[#6B7280] mb-1">اسم التطبيق</label>
                <input
                  type="text"
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  className="gc-input"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#6B7280] mb-1">الاسم الظاهر</label>
                <input
                  type="text"
                  required
                  value={adminDisplayName}
                  onChange={(e) => setAdminDisplayName(e.target.value)}
                  className="gc-input"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#6B7280] mb-1">البريد الإلكتروني للمدير</label>
                <input
                  type="email"
                  required
                  dir="ltr"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="info@gcoinwallet.online"
                  className="gc-input font-mono-num"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#6B7280] mb-1">كلمة المرور (6 أحرف على الأقل)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  dir="ltr"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="gc-input font-mono-num"
                />
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-2xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 p-3 text-xs text-red-600 dark:text-red-300 font-semibold">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] gc-btn-gold text-sm flex items-center justify-center gap-2"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{submitting ? 'جاري التنصيب وإنشاء الجداول...' : 'بدء التنصيب التلقائي الآن'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
