import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Copy,
  Download,
  ExternalLink,
  Headphones,
  Key,
  Lock,
  LogOut,
  MessageSquare,
  Plus,
  Printer,
  ShieldAlert,
  Smartphone,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  Webhook,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BottomSheet,
  EmptyStateCard,
  formatTimeAgo,
  SubPageHeader,
  translateStatusAr,
} from '../ui/PagePrimitives.tsx';

export const NotificationsView: React.FC = () => {
  const { apiFetch, wsTick, soundEnabled, toggleSound, testNotificationSound } = useApp();

  const [items, setItems] = useState<any[]>([]);
  const [cat, setCat] = useState<'all' | 'finance' | 'trade' | 'market' | 'system'>('all');

  const load = useCallback(() => {
    apiFetch('/api/notifications')
      .then((res) => setItems(res.notifications || []))
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load, wsTick]);

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    load();
  };

  const dismissItem = async (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    await apiFetch(`/api/notifications/${id}`, { method: 'DELETE' });
    load();
  };

  const filtered = items.filter((n) => {
    if (cat === 'all') return true;
    if (cat === 'finance') return ['transfer', 'deposit', 'coin_created'].includes(n.category);
    if (cat === 'trade') return ['trade', 'p2p'].includes(n.category);
    if (cat === 'market') return n.category === 'market_alert';
    return !['transfer', 'deposit', 'coin_created', 'trade', 'p2p', 'market_alert'].includes(n.category);
  });

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="الإشعارات"
        subtitle="تنبيهات المعاملات والأسعار والنظام"
        action={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleSound}
              title={soundEnabled ? 'كتم الصوت' : 'تفعيل الصوت'}
              className={`w-9 h-9 rounded-full flex items-center justify-center ${
                soundEnabled
                  ? 'bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-300'
                  : 'bg-[#F1F3F5] dark:bg-slate-800 text-[#6B7280]'
              }`}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={testNotificationSound}
              className="gc-btn-gold-soft px-3 py-2 text-xs"
            >
              تجربة
            </button>
            <button
              type="button"
              onClick={markAllRead}
              className="gc-btn-gold-soft px-3.5 py-2 text-xs"
            >
              قراءة الكل
            </button>
          </div>
        }
      />

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'all', ar: 'الكل' },
          { id: 'finance', ar: 'مالية' },
          { id: 'trade', ar: 'تداول' },
          { id: 'market', ar: 'أسواق' },
          { id: 'system', ar: 'النظام' },
        ].map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCat(c.id as any)}
            className={`min-h-[36px] px-4 rounded-full text-xs font-bold shrink-0 ${
              cat === c.id
                ? 'gc-pill-active'
                : 'bg-white dark:bg-[#131A26] border border-[#ECEEF2] dark:border-slate-800 text-[#6B7280]'
            }`}
          >
            {c.ar}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyStateCard icon={<Bell className="w-7 h-7" />} title="لا توجد إشعارات" />
      ) : (
        <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800 overflow-hidden">
          {filtered.map((n) => (
            <div
              key={n.id}
              onClick={() => !n.isRead && apiFetch(`/api/notifications/${n.id}/read`, { method: 'POST' }).then(load)}
              className={`p-4 flex items-start justify-between gap-3 cursor-pointer ${
                !n.isRead ? 'bg-[#FBF8EE]/60 dark:bg-amber-500/5' : ''
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-[#111827] dark:text-white">{n.title}</p>
                <p className="text-xs text-[#6B7280] mt-0.5 leading-relaxed">{n.body}</p>
                <p className="text-[11px] text-[#9CA3AF] mt-1">{formatTimeAgo(n.createdAt)}</p>
              </div>
              <button
                type="button"
                onClick={(e) => dismissItem(n.id, e)}
                aria-label="حذف الإشعار"
                className="p-2 rounded-full text-slate-400 hover:text-red-500 shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const SupportView: React.FC = () => {
  const { apiFetch, pushToast } = useApp();

  const [tickets, setTickets] = useState<any[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [filter, setFilter] = useState<'open' | 'closed'>('open');
  const [createOpen, setCreateOpen] = useState(false);

  const [pubInfo, setPubInfo] = useState<{ telegramChannelUrl: string; supportUrl: string }>({
    telegramChannelUrl: 'https://t.me/GcoinWalletOfficial',
    supportUrl: 'https://t.me/GcoinSupport',
  });
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState('general');
  const [message, setMessage] = useState('');
  const [replyByTicket, setReplyByTicket] = useState<Record<number, string>>({});

  const load = useCallback(() => {
    apiFetch('/api/support/tickets')
      .then((res) => {
        setTickets(res.tickets || []);
        setMessages(res.messages || []);
      })
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
    fetch('/api/public/info')
      .then((r) => r.json())
      .then(setPubInfo)
      .catch(() => {});
  }, [load]);

  const createTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({ subject, category, message }),
      });
      setSubject('');
      setMessage('');
      setCreateOpen(false);
      pushToast('تم فتح تذكرة الدعم', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const sendReply = async (ticketId: number) => {
    const text = (replyByTicket[ticketId] || '').trim();
    if (!text) return;
    await apiFetch(`/api/support/tickets/${ticketId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ message: text }),
    });
    setReplyByTicket((prev) => ({ ...prev, [ticketId]: '' }));
    load();
  };

  const filtered = tickets.filter((tk) =>
    filter === 'open' ? tk.status !== 'resolved' : tk.status === 'resolved'
  );

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="الدعم الفني"
        subtitle="تذاكر الدعم وقنوات تيليجرام الرسمية"
        action={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>تذكرة</span>
          </button>
        }
      />

      <a
        href={pubInfo.supportUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="gc-hero-pastel p-4 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#F5EFE0] text-[#9A7209] flex items-center justify-center">
            <Headphones className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-extrabold text-[#111827] dark:text-white">
              الدعم المباشر عبر تيليجرام
            </p>
            <p className="text-xs text-[#6B7280]">{pubInfo.supportUrl}</p>
          </div>
        </div>
        <ExternalLink className="w-4 h-4 text-[#9A7209]" />
      </a>

      <div className="gc-pill-track grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => setFilter('open')}
          className={`min-h-[38px] text-xs ${filter === 'open' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          مفتوحة
        </button>
        <button
          type="button"
          onClick={() => setFilter('closed')}
          className={`min-h-[38px] text-xs ${filter === 'closed' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          مغلقة
        </button>
      </div>

      {filtered.length === 0 ? (
        <EmptyStateCard icon={<MessageSquare className="w-7 h-7" />} title="لا توجد تذاكر في هذا القسم" />
      ) : (
        <div className="space-y-4">
          {filtered.map((tk) => {
            const tkMsgs = messages.filter((m) => m.ticketId === tk.id);
            return (
              <div key={tk.id} className="gc-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="font-extrabold text-sm text-[#111827] dark:text-white">{tk.subject}</p>
                  <span className="font-mono-num text-xs text-[#9A7209]">{tk.ticketRef}</span>
                </div>
                <div className="space-y-2 pt-2 border-t border-[#ECEEF2] dark:border-slate-800">
                  {tkMsgs.map((m) => (
                    <div
                      key={m.id}
                      className={`text-xs p-3 rounded-2xl ${
                        m.isStaff
                          ? 'bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-300'
                          : 'bg-[#F8F9FB] dark:bg-slate-900'
                      }`}
                    >
                      <span className="font-bold me-1">{m.isStaff ? 'الدعم:' : 'أنت:'}</span>
                      {m.message}
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={replyByTicket[tk.id] || ''}
                    onChange={(e) => setReplyByTicket((prev) => ({ ...prev, [tk.id]: e.target.value }))}
                    placeholder="أضف رداً..."
                    className="gc-input flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => sendReply(tk.id)}
                    className="px-4 gc-btn-gold text-xs"
                  >
                    إرسال
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="فتح تذكرة دعم جديدة"
      >
        <form onSubmit={createTicket} className="space-y-3.5">
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="عنوان التذكرة"
            required
            className="gc-input"
          />
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="gc-input">
            <option value="general">استفسار عام</option>
            <option value="finance">الإيداع والسحب</option>
            <option value="p2p">نزاع التداول المباشر</option>
            <option value="security">أمان الحساب</option>
          </select>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={3}
            required
            placeholder="تفاصيل الطلب..."
            className="gc-input py-3"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            إرسال التذكرة
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const SecurityView: React.FC = () => {
  const { user, apiFetch, pushToast, refreshUser, logout } = useApp();

  const [meData, setMeData] = useState<{
    sessions: any[];
    loginLogs: any[];
    securityAlerts: any[];
    currentSessionId: number | null;
  }>({
    sessions: [],
    loginLogs: [],
    securityAlerts: [],
    currentSessionId: null,
  });

  const load = useCallback(() => {
    apiFetch('/api/auth/me')
      .then(setMeData)
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle2fa = async () => {
    try {
      const res = await apiFetch('/api/auth/2fa/toggle', {
        method: 'POST',
        body: JSON.stringify({ enabled: !user?.twoFactorEnabled }),
      });
      await refreshUser();
      load();
      pushToast(
        res.twoFactorEnabled ? 'تم تفعيل التحقق بخطوتين' : 'تم إيقاف التحقق بخطوتين',
        undefined,
        'success'
      );
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const toggleWalletLock = async () => {
    try {
      const res = await apiFetch('/api/auth/wallet-lock/toggle', {
        method: 'POST',
        body: JSON.stringify({ locked: !user?.walletLocked }),
      });
      await refreshUser();
      load();
      pushToast(
        res.walletLocked ? 'تم قفل المحفظة' : 'تم فتح المحفظة',
        undefined,
        'info'
      );
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const revokeSession = async (id: number) => {
    await apiFetch(`/api/auth/sessions/${id}/revoke`, { method: 'POST' });
    load();
  };

  const logoutAll = async () => {
    await apiFetch('/api/auth/logout-all', { method: 'POST' });
    await logout();
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="مركز الأمان"
        subtitle={`المعرّف: ${user?.uid} · @${user?.username}`}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="gc-card p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#111827] dark:text-white">التحقق بخطوتين</p>
            <p className="text-xs text-[#6B7280]">
              {user?.twoFactorEnabled ? 'مفعّل' : 'معطّل'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggle2fa}
            className={`min-h-[38px] px-4 rounded-full text-xs font-bold ${
              user?.twoFactorEnabled ? 'bg-[#10B981] text-white' : 'bg-[#F1F3F5] dark:bg-slate-800'
            }`}
          >
            {user?.twoFactorEnabled ? 'إيقاف' : 'تفعيل'}
          </button>
        </div>

        <div className="gc-card p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#111827] dark:text-white">قفل المحفظة</p>
            <p className="text-xs text-[#6B7280]">
              {user?.walletLocked ? 'مقفلة' : 'مفتوحة'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleWalletLock}
            className={`min-h-[38px] px-4 rounded-full text-xs font-bold flex items-center gap-1 ${
              user?.walletLocked ? 'bg-red-500 text-white' : 'bg-[#F1F3F5] dark:bg-slate-800'
            }`}
          >
            {user?.walletLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span>{user?.walletLocked ? 'فتح' : 'قفل'}</span>
          </button>
        </div>

        <div className="gc-card p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#111827] dark:text-white">الجلسات النشطة</p>
            <p className="text-xs text-[#6B7280]">{meData.sessions.length}</p>
          </div>
          <button
            type="button"
            onClick={logoutAll}
            className="min-h-[38px] px-3.5 rounded-full bg-red-50 dark:bg-red-500/15 text-red-600 text-xs font-bold flex items-center gap-1"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>إنهاء الكل</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="gc-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#9A7209]" />
            <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">الأجهزة النشطة</h3>
          </div>
          <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
            {meData.sessions.map((s) => (
              <div key={s.id} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-[#111827] dark:text-white">{s.deviceName}</p>
                  <p className="font-mono-num text-[#6B7280]">
                    {s.ipAddress || 'محلي'} · {new Date(s.lastActiveAt).toLocaleString('ar-SA')}
                  </p>
                </div>
                {s.id !== meData.currentSessionId && (
                  <button
                    type="button"
                    onClick={() => revokeSession(s.id)}
                    className="text-red-500 font-bold"
                  >
                    إخراج
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="gc-card p-5 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#9A7209]" />
            <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
              سجل الدخول والتنبيهات
            </h3>
          </div>
          <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800 max-h-64 overflow-y-auto">
            {meData.securityAlerts.map((a) => (
              <div key={a.id} className="py-2.5 text-xs">
                <p className="font-bold text-[#111827] dark:text-white">{a.title}</p>
                <p className="text-[#6B7280]">{a.description}</p>
              </div>
            ))}
            {meData.loginLogs.slice(0, 8).map((l) => (
              <div key={l.id} className="py-2 flex justify-between text-xs">
                <span>
                  {l.identifier} · {translateStatusAr(l.status)}
                </span>
                <span className="font-mono-num text-[#6B7280]">
                  {new Date(l.createdAt).toLocaleString('ar-SA')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export const DeveloperView: React.FC = () => {
  const { apiFetch, pushToast } = useApp();

  const [data, setData] = useState<{ keys: any[]; webhooks: any[]; usageLogs: any[] }>({
    keys: [],
    webhooks: [],
    usageLogs: [],
  });
  const [keyName, setKeyName] = useState('مفتاح التداول الآلي');
  const [permissions, setPermissions] = useState<'read' | 'read_write'>('read');
  const [isSandbox, setIsSandbox] = useState(true);
  const [rawSecretShown, setRawSecretShown] = useState<string | null>(null);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [sandboxOutput, setSandboxOutput] = useState<any>(null);

  const load = useCallback(() => {
    apiFetch('/api/developer')
      .then(setData)
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  const createKey = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/developer/keys', {
        method: 'POST',
        body: JSON.stringify({ name: keyName, permissions, isSandbox }),
      });
      setRawSecretShown(res.rawSecret);
      pushToast('تم إنشاء مفتاح الواجهة البرمجية', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const revokeKey = async (id: number) => {
    await apiFetch(`/api/developer/keys/${id}`, { method: 'DELETE' });
    load();
  };

  const addWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/developer/webhooks', {
        method: 'POST',
        body: JSON.stringify({ url: webhookUrl, events: ['transfer.completed', 'trade.matched'] }),
      });
      setWebhookUrl('');
      pushToast('تم تسجيل رابط التنبيهات البرمجي', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const runSandbox = async (apiKeyId: number) => {
    const res = await apiFetch('/api/developer/sandbox/test', {
      method: 'POST',
      body: JSON.stringify({ apiKeyId }),
    });
    setSandboxOutput(res);
    load();
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="بوابة المطورين"
        subtitle="مفاتيح الربط البرمجي والإشعارات الفورية وبيئة الاختبار"
      />

      {rawSecretShown && (
        <div className="gc-hero-pastel p-4 flex items-center justify-between gap-3">
          <code className="text-xs font-mono-num break-all text-[#111827] dark:text-white">
            {rawSecretShown}
          </code>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(rawSecretShown);
              pushToast('تم النسخ', undefined, 'success');
            }}
            aria-label="نسخ المفتاح"
            className="px-3 py-1.5 gc-btn-gold text-xs shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={createKey} className="gc-card p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Key className="w-4 h-4 text-[#9A7209]" />
            <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
              إصدار مفتاح ربط برمجي
            </h3>
          </div>
          <input value={keyName} onChange={(e) => setKeyName(e.target.value)} className="gc-input" />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={permissions}
              onChange={(e) => setPermissions(e.target.value as any)}
              className="gc-input"
            >
              <option value="read">قراءة فقط</option>
              <option value="read_write">قراءة وكتابة</option>
            </select>
            <label className="gc-input flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={isSandbox}
                onChange={(e) => setIsSandbox(e.target.checked)}
              />
              <span>بيئة تجريبية</span>
            </label>
          </div>
          <button type="submit" className="w-full min-h-[46px] gc-btn-gold text-xs">
            إنشاء المفتاح
          </button>
        </form>

        <form onSubmit={addWebhook} className="gc-card p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <Webhook className="w-4 h-4 text-sky-500" />
            <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
              إضافة رابط تنبيهات برمجي
            </h3>
          </div>
          <input
            value={webhookUrl}
            onChange={(e) => setWebhookUrl(e.target.value)}
            placeholder="https://example.com/webhook"
            required
            className="gc-input font-mono-num"
          />
          <button type="submit" className="w-full min-h-[46px] gc-btn-gold-soft text-xs">
            حفظ الرابط
          </button>
        </form>
      </div>

      <div className="gc-card p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">المفاتيح المسجلة</h3>
        {data.keys.map((k) => (
          <div
            key={k.id}
            className="py-2.5 flex items-center justify-between gap-2 text-xs border-b border-[#ECEEF2] dark:border-slate-800 last:border-0"
          >
            <div>
              <p className="font-bold text-[#111827] dark:text-white">
                {k.name} · <span className="font-mono-num">{k.keyPrefix}...</span>
              </p>
              <p className="text-[#6B7280]">
                {k.isSandbox ? 'تجريبي' : 'مباشر'} · {k.permissions === 'read_write' ? 'قراءة وكتابة' : 'قراءة فقط'}
              </p>
            </div>
            {k.isActive && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => runSandbox(k.id)}
                  className="px-3 py-1.5 rounded-full bg-emerald-50 text-[#10B981] font-bold"
                >
                  اختبار
                </button>
                <button
                  type="button"
                  onClick={() => revokeKey(k.id)}
                  className="px-3 py-1.5 rounded-full bg-red-50 text-red-500 font-bold"
                >
                  تعطيل
                </button>
              </div>
            )}
          </div>
        ))}
        {sandboxOutput && (
          <pre dir="ltr" className="rounded-2xl bg-slate-950 text-emerald-400 p-4 text-xs overflow-x-auto">
            {JSON.stringify(sandboxOutput, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
};

export const AnalyticsView: React.FC = () => {
  const { apiFetch } = useApp();
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    apiFetch('/api/analytics').then(setData).catch(() => {});
  }, [apiFetch]);

  const exportCsv = () => {
    if (!data?.recentLedger) return;
    const rows = [
      ['المرجع', 'النوع', 'الوصف', 'الرسوم GCO', 'التاريخ'],
      ...data.recentLedger.map((tx: any) => [
        tx.txRef,
        tx.txType,
        String(tx.description || '').replace(/,/g, ' '),
        tx.feeTotalGco,
        tx.createdAt,
      ]),
    ];
    const blob = new Blob(['\uFEFF' + rows.map((r) => r.join(',')).join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gcoin-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const m = data?.metrics || {};

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="التقارير والتحليلات"
        subtitle="إحصائيات المنصة وتصدير التقارير"
        action={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="gc-btn-gold-soft px-3 py-2 text-xs flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" /> تصدير جدول
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="gc-btn-gold px-3 py-2 text-xs flex items-center gap-1"
            >
              <Printer className="w-3.5 h-3.5" /> طباعة التقرير
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'المستخدمون', val: m.totalUsers ?? 0 },
          { label: 'العملات', val: m.totalCoins ?? 0 },
          { label: 'حجم التداول', val: Number(m.tradeVolumeGco || 0).toFixed(2) },
          { label: 'السيولة المحجوزة', val: Number(m.liquidityReserveGco || 0).toFixed(2) },
        ].map((kpi) => (
          <div key={kpi.label} className="gc-card p-4">
            <p className="text-xs text-[#6B7280]">{kpi.label}</p>
            <p className="font-mono-num text-xl font-extrabold text-[#111827] dark:text-white mt-1">
              {kpi.val}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};
