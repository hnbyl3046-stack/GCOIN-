import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  BookOpen,
  Check,
  Coins,
  Edit3,
  FileText,
  Gift,
  Landmark,
  Layers,
  Lock,
  Megaphone,
  PiggyBank,
  RotateCcw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BottomSheet,
  CoinAvatar,
  EmptyStateCard,
  formatNum,
  SubPageHeader,
  translateRoleAr,
  translateStatusAr,
  translateTierAr,
  VerifiedBadge,
} from '../ui/PagePrimitives.tsx';

type AdminTab =
  | 'overview'
  | 'requests'
  | 'referrals'
  | 'users'
  | 'coins'
  | 'projects_ads'
  | 'earn'
  | 'treasuries'
  | 'ledger'
  | 'learn'
  | 'settings';

export const AdminDashboardView: React.FC = () => {
  const { navigateMore, apiFetch, pushToast, wsTick } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [data, setData] = useState<any>(null);

  const [userSearch, setUserSearch] = useState('');
  const [creditAmounts, setCreditAmounts] = useState<Record<number, string>>({});
  const [broadcastForm, setBroadcastForm] = useState({
    title: '',
    body: '',
    targetUserId: '',
  });
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  const [editingCoin, setEditingCoin] = useState<any>(null);
  const [coinEditForm, setCoinEditForm] = useState({
    name: '',
    description: '',
    priceGco: '',
    logoUrl: '',
    telegramUrl: '',
    twitterUrl: '',
    websiteUrl: '',
  });

  const [earnForm, setEarnForm] = useState({
    title: '',
    type: 'flexible',
    coinId: '',
    durationDays: '30',
    aprPct: '8',
    minAmount: '10',
    rewardBudgetRemaining: '10000',
  });

  const [settingsForm, setSettingsForm] = useState<any>({});
  const [trTransfer, setTrTransfer] = useState({
    fromTreasuryId: '',
    toTreasuryId: '',
    amount: '',
    reason: '',
  });
  const [ticketReply, setTicketReply] = useState<Record<number, string>>({});
  const [learnForm, setLearnForm] = useState({
    category: 'news' as 'news' | 'tutorials' | 'faq',
    title: '',
    summary: '',
    content: '',
  });

  const load = useCallback(() => {
    apiFetch('/api/admin/overview')
      .then((res) => {
        setData(res);
        setSettingsForm(res.settings || {});
      })
      .catch((err) => {
        pushToast(err.message || 'تعذر تحميل بيانات الإدارة', undefined, 'error');
      });
  }, [apiFetch, pushToast]);

  useEffect(() => {
    load();
  }, [load, wsTick]);

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingBroadcast(true);
    try {
      const res = await apiFetch('/api/admin/broadcast', {
        method: 'POST',
        body: JSON.stringify({
          title: broadcastForm.title,
          body: broadcastForm.body,
          targetUserId: broadcastForm.targetUserId ? Number(broadcastForm.targetUserId) : undefined,
        }),
      });
      setBroadcastForm({ title: '', body: '', targetUserId: '' });
      pushToast(`تم إرسال الإشعار إلى ${res.recipientsCount} مستخدم`, undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message || 'فشل إرسال الإشعار', undefined, 'error');
    } finally {
      setSendingBroadcast(false);
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(settingsForm),
      });
      pushToast('تم حفظ إعدادات المنصة وتطبيقها فوراً', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const userAction = async (userId: number, action: string, extra: Record<string, any> = {}) => {
    try {
      await apiFetch(`/api/admin/users/${userId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action, ...extra }),
      });
      pushToast('تم تنفيذ الإجراء الإداري بنجاح', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const coinAction = async (coinId: number, action: string, extra: Record<string, any> = {}) => {
    try {
      await apiFetch(`/api/admin/coins/${coinId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action, ...extra }),
      });
      pushToast('تم تحديث بيانات العملة بنجاح', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const openEditCoinModal = (c: any) => {
    setEditingCoin(c);
    setCoinEditForm({
      name: c.name || '',
      description: c.description || '',
      priceGco: c.priceGco || '1',
      logoUrl: c.logoUrl || '',
      telegramUrl: c.telegramUrl || '',
      twitterUrl: c.twitterUrl || '',
      websiteUrl: c.websiteUrl || '',
    });
  };

  const saveCoinEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCoin) return;
    await coinAction(editingCoin.id, 'update_info', {
      name: coinEditForm.name,
      description: coinEditForm.description,
      logoUrl: coinEditForm.logoUrl,
      telegramUrl: coinEditForm.telegramUrl,
      twitterUrl: coinEditForm.twitterUrl,
      websiteUrl: coinEditForm.websiteUrl,
      ...(editingCoin.isNative ? {} : { priceGco: coinEditForm.priceGco }),
    });
    setEditingCoin(null);
  };

  const updateProjectStatus = async (projectId: number, status: string) => {
    try {
      await apiFetch(`/api/admin/projects/${projectId}/action`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      pushToast('تم تحديث حالة المشروع', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const p2pAdAction = async (adId: number, action: 'toggle_active' | 'delete') => {
    try {
      await apiFetch(`/api/admin/p2p-ads/${adId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      pushToast(action === 'delete' ? 'تم حذف أو تعطيل الإعلان' : 'تم تحديث حالة الإعلان', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const createEarnProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/earn', {
        method: 'POST',
        body: JSON.stringify(earnForm),
      });
      setEarnForm({
        title: '',
        type: 'flexible',
        coinId: '',
        durationDays: '30',
        aprPct: '8',
        minAmount: '10',
        rewardBudgetRemaining: '10000',
      });
      pushToast('تم إنشاء خطة الادخار بنجاح', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const toggleEarnProduct = async (id: number) => {
    try {
      await apiFetch(`/api/admin/earn/${id}/toggle`, { method: 'POST' });
      pushToast('تم تحديث حالة خطة الادخار', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const reviewFinance = async (id: number, decision: 'approved' | 'rejected') => {
    try {
      await apiFetch(`/api/admin/deposits-withdrawals/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      pushToast(
        decision === 'approved' ? 'تمت الموافقة والتسوية في الدفتر المحاسبي' : 'تم رفض الطلب',
        undefined,
        'success'
      );
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const resolveDispute = async (
    tradeId: number,
    resolution: 'release_to_buyer' | 'refund_seller'
  ) => {
    try {
      await apiFetch(`/api/admin/p2p/${tradeId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ resolution }),
      });
      pushToast('تم حسم النزاع وتحديث الضمان المالي', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const reviewMiniApp = async (id: number, status: 'approved' | 'rejected') => {
    try {
      await apiFetch(`/api/admin/mini-apps/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      pushToast('تم تحديث حالة التطبيق المصغر', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const submitTreasuryTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/treasuries/transfer', {
        method: 'POST',
        body: JSON.stringify(trTransfer),
      });
      setTrTransfer({ fromTreasuryId: '', toTreasuryId: '', amount: '', reason: '' });
      pushToast('تم التحويل بين الخزائن بنجاح', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const reverseLedgerTx = async (txId: number) => {
    try {
      await apiFetch(`/api/admin/ledger/${txId}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'عكس إداري معتمد من لوحة التحكم' }),
      });
      pushToast('تم عكس القيد المحاسبي بأمان', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const replySupport = async (id: number) => {
    const msg = (ticketReply[id] || '').trim();
    if (!msg) return;
    try {
      await apiFetch(`/api/admin/support/tickets/${id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ message: msg, status: 'resolved' }),
      });
      setTicketReply((p) => ({ ...p, [id]: '' }));
      pushToast('تم إرسال الرد وإغلاق التذكرة', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const decideReferral = async (userId: number, decision: 'approved' | 'rejected') => {
    try {
      await apiFetch(`/api/admin/referrals/${userId}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      pushToast(
        decision === 'approved' ? 'تم اعتماد الإحالة وصرف 2 GCO للمُحيل' : 'تم رفض مكافأة الإحالة',
        undefined,
        'success'
      );
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const publishLearnArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/learn', {
        method: 'POST',
        body: JSON.stringify(learnForm),
      });
      setLearnForm({ category: 'news', title: '', summary: '', content: '' });
      pushToast('تم نشر المقال بنجاح', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const deleteLearnArticle = async (id: number) => {
    try {
      await apiFetch(`/api/admin/learn/${id}`, { method: 'DELETE' });
      pushToast('تم حذف المقال', undefined, 'info');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const stats = data?.stats || {};
  const pendingActionCount =
    (stats.pendingFinCount || 0) + (stats.disputedTradesCount || 0) + (stats.openTicketsCount || 0);

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ComponentType<any>; badge?: number }> = [
    { id: 'overview', label: 'نظرة وبث', icon: Megaphone },
    { id: 'requests', label: 'الطلبات والنزاعات', icon: FileText, badge: pendingActionCount },
    {
      id: 'referrals',
      label: 'مكافآت الإحالة',
      icon: Gift,
      badge: (data?.pendingReferrals || []).length,
    },
    { id: 'users', label: 'المستخدمون', icon: Users },
    { id: 'coins', label: 'العملات والتوثيق', icon: Coins },
    { id: 'projects_ads', label: 'المشاريع والإعلانات', icon: Layers },
    { id: 'earn', label: 'خطط الادخار', icon: PiggyBank },
    { id: 'treasuries', label: 'الخزائن', icon: Landmark },
    { id: 'ledger', label: 'الدفتر والتدقيق', icon: RotateCcw },
    { id: 'learn', label: 'الأخبار والتعلّم', icon: BookOpen },
    { id: 'settings', label: 'الرسوم والإعدادات', icon: Settings },
  ];

  const filteredUsers = (data?.users || []).filter((u: any) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(u.username || '').toLowerCase().includes(q) ||
      String(u.email || '').toLowerCase().includes(q) ||
      String(u.uid || '').toLowerCase().includes(q) ||
      String(u.displayName || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5 pb-4">
      <SubPageHeader
        title="لوحة الإدارة المركزية"
        subtitle="التحكم الكامل بالمستخدمين والعملات والتوثيق والخزائن والرسوم"
        onBack={() => navigateMore('hub')}
        action={
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-300 text-xs font-extrabold">
            <Shield className="w-3.5 h-3.5" />
            <span>صلاحية المسؤول الأعلى</span>
          </span>
        }
      />

      {/* Scrollable Navigation Pills */}
      <div className="gc-pill-track flex items-center gap-1 overflow-x-auto no-scrollbar">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[38px] px-3.5 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition ${
                active
                  ? 'gc-pill-active'
                  : 'text-[#6B7280] dark:text-slate-300 hover:text-[#111827] dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
              {!!item.badge && item.badge > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-mono-num leading-none">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Overview KPIs & Broadcast */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="gc-card p-4">
              <p className="text-[11px] font-semibold text-[#6B7280]">إجمالي المستخدمين</p>
              <p className="font-mono-num text-xl font-extrabold text-[#111827] dark:text-white mt-1">
                {stats.totalUsers ?? 0}
              </p>
              <p className="text-[11px] text-[#10B981] font-bold mt-0.5">
                موثق: {stats.verifiedUsers ?? 0} · محظور: {stats.bannedUsers ?? 0}
              </p>
            </div>
            <div className="gc-card p-4">
              <p className="text-[11px] font-semibold text-[#6B7280]">العملات المسجلة</p>
              <p className="font-mono-num text-xl font-extrabold text-[#9A7209] dark:text-amber-400 mt-1">
                {stats.totalCoins ?? 0}
              </p>
              <p className="text-[11px] text-[#6B7280] font-semibold mt-0.5">
                موثقة: {stats.verifiedCoins ?? 0} · موقوفة: {stats.suspendedCoins ?? 0}
              </p>
            </div>
            <div className="gc-card p-4">
              <p className="text-[11px] font-semibold text-[#6B7280]">المعلّقات والنزاعات</p>
              <p className="font-mono-num text-xl font-extrabold text-red-500 mt-1">
                {(stats.pendingFinCount ?? 0) + (stats.disputedTradesCount ?? 0)}
              </p>
              <p className="text-[11px] text-[#6B7280] font-semibold mt-0.5">
                مالية: {stats.pendingFinCount ?? 0} · نزاعات: {stats.disputedTradesCount ?? 0}
              </p>
            </div>
            <div className="gc-card p-4">
              <p className="text-[11px] font-semibold text-[#6B7280]">التذاكر والإعلانات</p>
              <p className="font-mono-num text-xl font-extrabold text-[#111827] dark:text-white mt-1">
                {stats.openTicketsCount ?? 0} تذكرة
              </p>
              <p className="text-[11px] text-[#6B7280] font-semibold mt-0.5">
                إعلانات نشطة: {stats.activeAdsCount ?? 0} · ادخار: {stats.activeEarnCount ?? 0}
              </p>
            </div>
          </div>

          <form onSubmit={sendBroadcast} className="gc-card p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#9A7209]" />
              <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
                بث إشعار فوري للمستخدمين (مع التنبيه الصوتي)
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                value={broadcastForm.title}
                onChange={(e) => setBroadcastForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="عنوان الإشعار..."
                required
                className="gc-input text-xs md:col-span-2"
              />
              <select
                value={broadcastForm.targetUserId}
                onChange={(e) => setBroadcastForm((p) => ({ ...p, targetUserId: e.target.value }))}
                className="gc-input text-xs"
              >
                <option value="">جميع المستخدمين النشطين</option>
                {(data?.users || []).map((u: any) => (
                  <option key={u.id} value={u.id}>
                    @{u.username} ({u.displayName})
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={3}
              value={broadcastForm.body}
              onChange={(e) => setBroadcastForm((p) => ({ ...p, body: e.target.value }))}
              placeholder="نص الرسالة أو التنبيه الذي سيصل إلى المستخدمين..."
              required
              className="gc-input py-3 text-xs"
            />
            <button
              type="submit"
              disabled={sendingBroadcast}
              className="gc-btn-gold min-h-[44px] px-6 text-xs"
            >
              {sendingBroadcast ? 'جاري الإرسال...' : 'إرسال الإشعار الآن'}
            </button>
          </form>

          {(data?.securityAlerts || []).length > 0 && (
            <section className="gc-card p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
                أحدث تنبيهات الأمان في النظام
              </h3>
              <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
                {data.securityAlerts.slice(0, 8).map((al: any) => (
                  <div key={al.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-bold text-[#111827] dark:text-white">{al.message}</p>
                      <p className="text-[11px] text-[#6B7280] mt-0.5">{al.eventType}</p>
                    </div>
                    <span className="font-mono-num text-[11px] text-[#6B7280] shrink-0">
                      {new Date(al.createdAt).toLocaleString('ar-SA')}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Tab 2: Requests & Disputes */}
      {tab === 'requests' && (
        <div className="space-y-5">
          <section className="gc-card p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
              طلبات الإيداع والسحب (GCO)
            </h2>
            {(data?.financeRequests || []).length === 0 ? (
              <p className="text-xs text-[#6B7280]">لا توجد طلبات حالياً.</p>
            ) : (
              <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
                {data.financeRequests.map((item: any) => {
                  const r = item.req;
                  return (
                    <div
                      key={r.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-[#111827] dark:text-white">
                          @{item.username} · {r.type === 'deposit' ? 'إيداع' : 'سحب'} ·{' '}
                          <span className="font-mono-num">{formatNum(r.amount, 2)} GCO</span>
                        </p>
                        <p className="text-xs text-[#6B7280] mt-0.5">
                          {r.paymentMethod} · {r.paymentDetails} · {translateStatusAr(r.status)}
                        </p>
                      </div>
                      {r.status === 'pending' && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => reviewFinance(r.id, 'approved')}
                            className="min-h-[36px] px-3.5 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>موافقة</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => reviewFinance(r.id, 'rejected')}
                            className="min-h-[36px] px-3.5 rounded-full bg-red-500 text-white text-xs font-bold flex items-center gap-1"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>رفض</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="gc-card p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
              صفقات ونزاعات التداول المباشر
            </h2>
            {(data?.p2pTrades || []).length === 0 ? (
              <p className="text-xs text-[#6B7280]">لا توجد صفقات حالياً.</p>
            ) : (
              <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
                {(data?.p2pTrades || []).map((tr: any) => (
                  <div
                    key={tr.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-bold font-mono-num text-[#111827] dark:text-white">
                        {tr.tradeRef} · {formatNum(tr.amount, 4)} · {translateStatusAr(tr.status)}
                      </p>
                      <p className="text-[11px] text-[#6B7280] mt-0.5">
                        {tr.disputeReason || tr.paymentMethod}
                      </p>
                    </div>
                    {(tr.status === 'disputed' ||
                      tr.status === 'pending_payment' ||
                      tr.status === 'paid') && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => resolveDispute(tr.id, 'release_to_buyer')}
                          className="min-h-[34px] px-3 rounded-full bg-emerald-600 text-white text-xs font-bold"
                        >
                          تحرير للمشتري
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveDispute(tr.id, 'refund_seller')}
                          className="min-h-[34px] px-3 rounded-full bg-red-500 text-white text-xs font-bold"
                        >
                          إرجاع للبائع
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="gc-card p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
                مراجعة التطبيقات المصغرة
              </h3>
              {(data?.miniApps || []).length === 0 ? (
                <p className="text-xs text-[#6B7280]">لا توجد طلبات تطبيقات مصغرة.</p>
              ) : (
                (data?.miniApps || []).map((app: any) => (
                  <div
                    key={app.id}
                    className="py-2.5 flex items-center justify-between gap-2 border-b border-[#ECEEF2] dark:border-slate-800 last:border-b-0"
                  >
                    <div>
                      <p className="text-xs font-bold text-[#111827] dark:text-white">{app.name}</p>
                      <p className="text-[11px] text-[#6B7280]">{translateStatusAr(app.status)}</p>
                    </div>
                    {app.status === 'pending' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => reviewMiniApp(app.id, 'approved')}
                          className="px-3 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-bold"
                        >
                          قبول
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewMiniApp(app.id, 'rejected')}
                          className="px-3 py-1.5 rounded-full bg-red-500 text-white text-xs font-bold"
                        >
                          رفض
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </section>

            <section className="gc-card p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
                تذاكر الدعم الفني الواردة
              </h3>
              {(data?.tickets || []).length === 0 ? (
                <p className="text-xs text-[#6B7280]">لا توجد تذاكر دعم حالياً.</p>
              ) : (
                (data?.tickets || []).map((tk: any) => (
                  <div
                    key={tk.id}
                    className="py-2.5 space-y-2 border-b border-[#ECEEF2] dark:border-slate-800 last:border-b-0"
                  >
                    <p className="text-xs font-bold text-[#111827] dark:text-white">
                      {tk.ticketRef} · {tk.subject} ({translateStatusAr(tk.status)})
                    </p>
                    <div className="flex gap-2">
                      <input
                        value={ticketReply[tk.id] || ''}
                        onChange={(e) =>
                          setTicketReply((p) => ({ ...p, [tk.id]: e.target.value }))
                        }
                        placeholder="اكتب الرد لإغلاق التذكرة..."
                        className="gc-input min-h-[38px] text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => replySupport(tk.id)}
                        className="gc-btn-gold px-4 min-h-[38px] text-xs shrink-0"
                      >
                        رد
                      </button>
                    </div>
                  </div>
                ))
              )}
            </section>
          </div>
        </div>
      )}

      {/* Tab 3: Pending Referrals */}
      {tab === 'referrals' && (
        <section className="gc-card p-5 space-y-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
              مراجعة مكافآت الإحالة المعلقة (2 GCO)
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              تُصرف مكافأة 2 GCO للمُحيل من خزينة مكافآت المنظومة بعد اعتماد الإدارة.
            </p>
          </div>
          {(data?.pendingReferrals || []).length === 0 ? (
            <EmptyStateCard
              icon={<Gift className="w-6 h-6" />}
              title="لا توجد إحالات بانتظار المراجعة"
            />
          ) : (
            <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
              {(data?.pendingReferrals || []).map((u: any) => (
                <div
                  key={u.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-bold text-[#111827] dark:text-white">
                      @{u.username} ({u.displayName})
                    </p>
                    <p className="text-xs font-mono-num text-[#6B7280] mt-0.5">
                      معرف الحساب: {u.uid} · بدعوة من المستخدم #{u.referredByUserId}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => decideReferral(u.id, 'approved')}
                      className="min-h-[36px] px-3.5 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>اعتماد (2 GCO)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => decideReferral(u.id, 'rejected')}
                      className="min-h-[36px] px-3.5 rounded-full bg-red-500 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>رفض</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Tab 4: Users Governance */}
      {tab === 'users' && (
        <section className="gc-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
              إدارة المستخدمين والأرصدة والصلاحيات ({filteredUsers.length})
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-[#6B7280] absolute top-1/2 -translate-y-1/2 start-3.5" />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="بحث بالاسم أو البريد أو المعرف..."
                className="gc-input min-h-[38px] ps-10 text-xs"
              />
            </div>
          </div>

          <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
            {filteredUsers.map((u: any) => (
              <div key={u.id} className="py-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-extrabold text-[#111827] dark:text-white">
                        {u.displayName} (@{u.username})
                      </span>
                      {u.isVerified && <VerifiedBadge className="w-4 h-4" />}
                      {u.isBanned && (
                        <span className="px-2 py-0.5 rounded-full bg-red-500/10 text-red-500 text-[10px] font-bold">
                          محظور
                        </span>
                      )}
                      {u.walletLocked && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 text-[10px] font-bold">
                          محفظة مقفلة
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-mono-num text-[#6B7280] mt-0.5">
                      {u.uid} · {u.email} · الدور: {translateRoleAr(u.role)} · العضوية: {translateTierAr(u.membershipTier)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={u.role}
                      onChange={(e) => userAction(u.id, 'set_role', { role: e.target.value })}
                      className="min-h-[34px] px-2.5 rounded-full border border-[#E5E7EB] dark:border-slate-700 bg-[#F8F9FB] dark:bg-slate-900 text-xs font-bold text-[#111827] dark:text-white"
                    >
                      <option value="user">مستخدم</option>
                      <option value="support">دعم فني</option>
                      <option value="moderator">مشرف</option>
                      <option value="admin">مسؤول</option>
                      <option value="super_admin">مدير أعلى</option>
                    </select>

                    <select
                      value={u.membershipTier}
                      onChange={(e) =>
                        userAction(u.id, 'set_membership', { membershipTier: e.target.value })
                      }
                      className="min-h-[34px] px-2.5 rounded-full border border-[#E5E7EB] dark:border-slate-700 bg-[#F8F9FB] dark:bg-slate-900 text-xs font-bold text-[#111827] dark:text-white"
                    >
                      <option value="Free">مجانية</option>
                      <option value="Silver">فضية</option>
                      <option value="Gold">ذهبية</option>
                      <option value="Platinum">بلاتينية</option>
                      <option value="VIP">كبار الشخصيات</option>
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={creditAmounts[u.id] || ''}
                    onChange={(e) => setCreditAmounts((p) => ({ ...p, [u.id]: e.target.value }))}
                    placeholder="كمية GCO"
                    type="number"
                    step="0.01"
                    className="w-28 min-h-[34px] px-3 rounded-full border border-[#E5E7EB] dark:border-slate-700 bg-[#F8F9FB] dark:bg-slate-900 text-xs font-mono-num text-[#111827] dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      userAction(u.id, 'credit_gco', {
                        creditGcoAmount: creditAmounts[u.id] || '10',
                      })
                    }
                    className="min-h-[34px] px-3 rounded-full bg-emerald-600 text-white text-xs font-bold"
                  >
                    + إضافة GCO
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      userAction(u.id, 'debit_gco', {
                        debitGcoAmount: creditAmounts[u.id] || '10',
                      })
                    }
                    className="min-h-[34px] px-3 rounded-full bg-amber-600 text-white text-xs font-bold"
                  >
                    - خصم GCO
                  </button>
                  <button
                    type="button"
                    onClick={() => userAction(u.id, u.isVerified ? 'unverify' : 'verify')}
                    className={`min-h-[34px] px-3 rounded-full text-xs font-bold ${
                      u.isVerified
                        ? 'border border-[#E5E7EB] dark:border-slate-700 text-[#6B7280]'
                        : 'gc-btn-gold-soft'
                    }`}
                  >
                    {u.isVerified ? 'إلغاء توثيق الحساب' : 'توثيق الحساب'}
                  </button>
                  <button
                    type="button"
                    onClick={() => userAction(u.id, u.walletLocked ? 'unlock_wallet' : 'lock_wallet')}
                    className="min-h-[34px] px-3 rounded-full border border-[#E5E7EB] dark:border-slate-700 text-xs font-bold text-[#111827] dark:text-slate-200 flex items-center gap-1"
                  >
                    {u.walletLocked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                    <span>{u.walletLocked ? 'فك قفل المحفظة' : 'قفل المحفظة'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => userAction(u.id, u.isBanned ? 'unban' : 'ban')}
                    className="min-h-[34px] px-3 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-bold flex items-center gap-1"
                  >
                    <Ban className="w-3 h-3" />
                    <span>{u.isBanned ? 'إلغاء الحظر' : 'حظر'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tab 5: Coins Verification & Management */}
      {tab === 'coins' && (
        <section className="gc-card p-5 space-y-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
              إدارة العملات وتوثيق شارة التحقق
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              يمكنك منح شارة التوثيق الرسمية للعملات المعتمدة، تمييزها، تعديل بياناتها، أو إيقاف تداولها (عملة GCO ثابتة 1 دولار وموثقة دائماً).
            </p>
          </div>
          <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
            {(data?.coins || []).map((c: any) => {
              const verified = c.isNative || c.isVerified;
              return (
                <div key={c.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CoinAvatar symbol={c.symbol} logoUrl={c.logoUrl} isNative={c.isNative} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-sm font-extrabold text-[#111827] dark:text-white">
                          {c.symbol} · {c.name}
                        </span>
                        {verified && <VerifiedBadge />}
                        {c.isFeatured && (
                          <span className="px-2 py-0.5 rounded-full bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-300 text-[10px] font-bold">
                            مميزة
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-mono-num text-[#6B7280] mt-0.5">
                        {c.internalCoinId} · {formatNum(c.priceGco, c.isNative ? 2 : 6)} GCO ·{' '}
                        {c.tradingSuspended ? 'تداول موقوف' : 'تداول نشط'}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!c.isNative && (
                      <button
                        type="button"
                        onClick={() => coinAction(c.id, 'toggle_verified')}
                        className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold flex items-center gap-1.5 ${
                          c.isVerified
                            ? 'bg-amber-500 text-white'
                            : 'gc-btn-gold-soft'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{c.isVerified ? 'موثقة (إلغاء التوثيق)' : 'توثيق العملة'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => coinAction(c.id, 'toggle_featured')}
                      className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold ${
                        c.isFeatured
                          ? 'gc-pill-active'
                          : 'border border-[#E5E7EB] dark:border-slate-700 text-[#6B7280] dark:text-slate-300'
                      }`}
                    >
                      {c.isFeatured ? 'مميزة' : 'تمييز'}
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditCoinModal(c)}
                      className="min-h-[36px] px-3 rounded-full border border-[#E5E7EB] dark:border-slate-700 text-xs font-bold text-[#111827] dark:text-slate-200 flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>تعديل</span>
                    </button>

                    {!c.isNative && (
                      <button
                        type="button"
                        onClick={() => coinAction(c.id, 'toggle_suspend')}
                        className="min-h-[36px] px-3.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-bold"
                      >
                        {c.tradingSuspended ? 'تفعيل التداول' : 'إيقاف التداول'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Tab 6: Projects & P2P/OTC Ads */}
      {tab === 'projects_ads' && (
        <div className="space-y-5">
          <section className="gc-card p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
              إدارة مشاريع التمويل والاستثمار
            </h2>
            {(data?.projects || []).length === 0 ? (
              <p className="text-xs text-[#6B7280]">لا توجد مشاريع مسجلة.</p>
            ) : (
              <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
                {(data?.projects || []).map((p: any) => (
                  <div
                    key={p.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-[#111827] dark:text-white">{p.name}</p>
                      <p className="text-xs font-mono-num text-[#6B7280] mt-0.5">
                        الهدف: {formatNum(p.fundingGoalGco, 2)} GCO · المجموع: {formatNum(p.raisedGco, 2)} GCO · {translateStatusAr(p.status)}
                      </p>
                    </div>
                    <select
                      value={p.status}
                      onChange={(e) => updateProjectStatus(p.id, e.target.value)}
                      className="min-h-[36px] px-3 rounded-full border border-[#E5E7EB] dark:border-slate-700 bg-[#F8F9FB] dark:bg-slate-900 text-xs font-bold text-[#111827] dark:text-white"
                    >
                      <option value="active">نشط</option>
                      <option value="funded">ممول</option>
                      <option value="completed">مكتمل</option>
                      <option value="suspended">موقوف</option>
                    </select>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="gc-card p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
              إعلانات سوق التداول المباشر والصفقات الكبيرة
            </h2>
            {(data?.p2pAds || []).length === 0 ? (
              <p className="text-xs text-[#6B7280]">لا توجد إعلانات نشطة.</p>
            ) : (
              <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
                {(data?.p2pAds || []).map((row: any) => {
                  const ad = row.ad;
                  return (
                    <div
                      key={ad.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-[#111827] dark:text-white">
                          @{row.username} · {ad.side === 'sell' ? 'بيع' : 'شراء'} {row.coinSymbol} ·{' '}
                          {ad.adType === 'otc' ? 'صفقات كبيرة' : 'تداول مباشر'}
                        </p>
                        <p className="text-xs font-mono-num text-[#6B7280] mt-0.5">
                          السعر: {formatNum(ad.priceUsd, 4)} · المتاح: {formatNum(ad.availableAmount, 2)} ·{' '}
                          {ad.isActive ? 'نشط' : 'متوقف'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => p2pAdAction(ad.id, 'toggle_active')}
                          className="min-h-[34px] px-3 rounded-full border border-[#E5E7EB] dark:border-slate-700 text-xs font-bold text-[#111827] dark:text-white"
                        >
                          {ad.isActive ? 'إيقاف' : 'تفعيل'}
                        </button>
                        <button
                          type="button"
                          onClick={() => p2pAdAction(ad.id, 'delete')}
                          className="min-h-[34px] px-3 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-bold"
                        >
                          حذف
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Tab 7: Earn Products Management */}
      {tab === 'earn' && (
        <div className="space-y-5">
          <form onSubmit={createEarnProduct} className="gc-card p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
              إضافة خطة ادخار وعوائد جديدة
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={earnForm.title}
                onChange={(e) => setEarnForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="اسم الخطة (مثال: ادخار ذهبي 60 يوم)"
                required
                className="gc-input text-xs sm:col-span-2"
              />
              <select
                value={earnForm.type}
                onChange={(e) => setEarnForm((p) => ({ ...p, type: e.target.value }))}
                className="gc-input text-xs"
              >
                <option value="flexible">مرن (سحب بأي وقت)</option>
                <option value="fixed">ثابت المدة</option>
                <option value="launchpool">مجمع إطلاق</option>
              </select>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <select
                value={earnForm.coinId}
                onChange={(e) => setEarnForm((p) => ({ ...p, coinId: e.target.value }))}
                className="gc-input text-xs"
              >
                <option value="">عملة GCO الأساسية</option>
                {(data?.coins || []).map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.symbol}
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={earnForm.durationDays}
                onChange={(e) => setEarnForm((p) => ({ ...p, durationDays: e.target.value }))}
                placeholder="المدة بالأيام"
                className="gc-input text-xs font-mono-num"
              />
              <input
                type="number"
                step="0.1"
                value={earnForm.aprPct}
                onChange={(e) => setEarnForm((p) => ({ ...p, aprPct: e.target.value }))}
                placeholder="العائد السنوي %"
                className="gc-input text-xs font-mono-num"
              />
              <input
                type="number"
                step="0.01"
                value={earnForm.minAmount}
                onChange={(e) => setEarnForm((p) => ({ ...p, minAmount: e.target.value }))}
                placeholder="الحد الأدنى"
                className="gc-input text-xs font-mono-num"
              />
              <input
                type="number"
                step="1"
                value={earnForm.rewardBudgetRemaining}
                onChange={(e) =>
                  setEarnForm((p) => ({ ...p, rewardBudgetRemaining: e.target.value }))
                }
                placeholder="ميزانية المكافآت"
                className="gc-input text-xs font-mono-num"
              />
            </div>
            <button type="submit" className="gc-btn-gold min-h-[42px] px-6 text-xs">
              إنشاء خطة الادخار
            </button>
          </form>

          <section className="gc-card p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
              خطط الادخار الحالية
            </h3>
            <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
              {(data?.earnProducts || []).map((row: any) => {
                const p = row.product;
                return (
                  <div key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#111827] dark:text-white">
                        {p.title} ({row.coinSymbol})
                      </p>
                      <p className="text-xs font-mono-num text-[#6B7280] mt-0.5">
                        عائد {formatNum(p.aprPct, 2)}% · المدة: {p.durationDays} يوم · الأدنى: {formatNum(p.minAmount, 2)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleEarnProduct(p.id)}
                      className={`min-h-[34px] px-3.5 rounded-full text-xs font-bold ${
                        p.isActive ? 'bg-emerald-600 text-white' : 'bg-red-500/10 text-red-500'
                      }`}
                    >
                      {p.isActive ? 'نشطة (إيقاف)' : 'معطلة (تفعيل)'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Tab 8: Treasuries */}
      {tab === 'treasuries' && (
        <div className="space-y-5">
          <form onSubmit={submitTreasuryTransfer} className="gc-card p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
              تحويل إداري بين الخزائن (بنفس العملة)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select
                value={trTransfer.fromTreasuryId}
                onChange={(e) =>
                  setTrTransfer((p) => ({ ...p, fromTreasuryId: e.target.value }))
                }
                required
                className="gc-input min-h-[42px] text-xs"
              >
                <option value="">من الخزينة</option>
                {(data?.treasuries || []).map((row: any) => (
                  <option key={row.treasury.id} value={row.treasury.id}>
                    {row.treasury.treasuryCode} ({formatNum(row.treasury.availableBalance, 2)})
                  </option>
                ))}
              </select>
              <select
                value={trTransfer.toTreasuryId}
                onChange={(e) => setTrTransfer((p) => ({ ...p, toTreasuryId: e.target.value }))}
                required
                className="gc-input min-h-[42px] text-xs"
              >
                <option value="">إلى الخزينة</option>
                {(data?.treasuries || []).map((row: any) => (
                  <option key={row.treasury.id} value={row.treasury.id}>
                    {row.treasury.treasuryCode} ({formatNum(row.treasury.availableBalance, 2)})
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.0001"
                value={trTransfer.amount}
                onChange={(e) => setTrTransfer((p) => ({ ...p, amount: e.target.value }))}
                placeholder="المبلغ"
                required
                className="gc-input min-h-[42px] text-xs font-mono-num"
              />
              <button type="submit" className="gc-btn-gold min-h-[42px] px-4 text-xs">
                تنفيذ التحويل
              </button>
            </div>
          </form>

          <section className="gc-card p-5 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#ECEEF2] dark:border-slate-800 text-[#6B7280]">
                  <th className="py-2 text-start">الرمز</th>
                  <th className="py-2 text-start">الاسم</th>
                  <th className="py-2 text-start">النوع</th>
                  <th className="py-2 text-end">المتاح</th>
                  <th className="py-2 text-end">العائدات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
                {(data?.treasuries || []).map((row: any) => (
                  <tr key={row.treasury.id}>
                    <td className="py-2.5 font-mono-num font-bold text-[#111827] dark:text-white">
                      {row.treasury.treasuryCode}
                    </td>
                    <td className="py-2.5 text-[#111827] dark:text-slate-200">{row.treasury.name}</td>
                    <td className="py-2.5 text-[#6B7280]">{row.treasury.treasuryType}</td>
                    <td className="py-2.5 text-end font-mono-num font-semibold text-[#111827] dark:text-white">
                      {formatNum(row.treasury.availableBalance, 4)}
                    </td>
                    <td className="py-2.5 text-end font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatNum(row.treasury.totalRevenue, 4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {/* Tab 9: Ledger & Audit */}
      {tab === 'ledger' && (
        <div className="space-y-5">
          <section className="gc-card p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
              سجل القيود المزدوجة (مع إمكانية العكس المعتمد)
            </h2>
            <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
              {(data?.ledgerTransactions || []).map((tx: any) => (
                <div
                  key={tx.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-bold text-[#111827] dark:text-white">
                      {tx.description}
                    </p>
                    <p className="text-[11px] font-mono-num text-[#6B7280] mt-0.5">
                      {tx.txRef} · {tx.txType} · الرسوم: {formatNum(tx.feeTotalGco, 4)} GCO
                    </p>
                  </div>
                  {tx.txType !== 'reversal' && (
                    <button
                      type="button"
                      onClick={() => reverseLedgerTx(tx.id)}
                      className="min-h-[34px] px-3 rounded-full border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-bold flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>عكس القيد</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="gc-card p-5 space-y-2">
            <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
              سجل التدقيق الإداري
            </h3>
            <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800 max-h-72 overflow-y-auto">
              {(data?.auditLogs || []).map((a: any) => (
                <div key={a.id} className="py-2.5 flex items-center justify-between text-xs gap-2">
                  <span className="font-mono-num font-semibold text-[#111827] dark:text-slate-200">
                    {a.action} · {a.targetType}:{a.targetId}
                  </span>
                  <span className="font-mono-num text-[#6B7280] shrink-0">
                    {new Date(a.createdAt).toLocaleString('ar-SA')}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Tab 10: Learn & News CMS */}
      {tab === 'learn' && (
        <div className="space-y-5">
          <form onSubmit={publishLearnArticle} className="gc-card p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
              نشر مقال أو خبر في مركز التعلّم
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                value={learnForm.category}
                onChange={(e) =>
                  setLearnForm((p) => ({ ...p, category: e.target.value as any }))
                }
                className="gc-input min-h-[44px] text-xs"
              >
                <option value="news">أخبار المنصة</option>
                <option value="tutorials">دليل الاستخدام</option>
                <option value="faq">الأسئلة الشائعة</option>
              </select>
              <input
                value={learnForm.title}
                onChange={(e) => setLearnForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="عنوان المقال"
                required
                className="gc-input min-h-[44px] text-xs md:col-span-2"
              />
            </div>
            <input
              value={learnForm.summary}
              onChange={(e) => setLearnForm((p) => ({ ...p, summary: e.target.value }))}
              placeholder="ملخص قصير (اختياري)"
              className="gc-input min-h-[44px] text-xs"
            />
            <textarea
              value={learnForm.content}
              onChange={(e) => setLearnForm((p) => ({ ...p, content: e.target.value }))}
              placeholder="محتوى المقال الكامل..."
              required
              rows={4}
              className="gc-input py-3 text-xs"
            />
            <button type="submit" className="gc-btn-gold px-6 min-h-[44px] text-xs">
              نشر المقال الآن
            </button>
          </form>

          <section className="gc-card p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
              المقالات المنشورة
            </h3>
            {(data?.learnArticles || []).length === 0 ? (
              <p className="text-xs text-[#6B7280]">لا توجد مقالات مخصصة بعد.</p>
            ) : (
              <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
                {(data?.learnArticles || []).map((art: any) => (
                  <div
                    key={art.id}
                    className="py-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-300 text-[10px] font-bold mb-1">
                        {art.category === 'news'
                          ? 'أخبار'
                          : art.category === 'tutorials'
                          ? 'شروحات'
                          : 'أسئلة شائعة'}
                      </span>
                      <p className="text-sm font-bold text-[#111827] dark:text-white">
                        {art.title}
                      </p>
                      <p className="text-xs text-[#6B7280] mt-0.5 line-clamp-2">
                        {art.summary || art.content}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteLearnArticle(art.id)}
                      className="w-9 h-9 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Tab 11: Settings */}
      {tab === 'settings' && (
        <form onSubmit={saveSettings} className="gc-card p-5 space-y-4">
          <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
            إعدادات الرسوم ونسب التوزيع وروابط المنصة
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { key: 'appName', label: 'اسم المنصة' },
              { key: 'coinCreationFeeGco', label: 'رسوم إنشاء العملة (GCO)' },
              { key: 'creatorAllocationPct', label: 'نسبة تخصيص المنشئ (%)' },
              { key: 'defaultTransferFeeGco', label: 'رسوم التحويل (GCO)' },
              { key: 'tradingFeePct', label: 'نسبة رسوم التداول (%)' },
              { key: 'p2pFeePct', label: 'نسبة رسوم التداول المباشر (%)' },
              { key: 'platformFeeSharePct', label: 'حصة المنصة من الرسوم (%)' },
              { key: 'creatorFeeSharePct', label: 'حصة منشئ العملة (%)' },
              { key: 'dailyTransferLimitGco', label: 'الحد اليومي للتحويل (GCO)' },
              { key: 'telegramChannelUrl', label: 'رابط قناة تيليجرام' },
              { key: 'supportUrl', label: 'رابط الدعم الفني' },
            ].map((field) => (
              <div key={field.key}>
                <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                  {field.label}
                </label>
                <input
                  value={settingsForm[field.key] ?? ''}
                  onChange={(e) =>
                    setSettingsForm((p: any) => ({ ...p, [field.key]: e.target.value }))
                  }
                  className="gc-input min-h-[42px] text-xs font-mono-num"
                />
              </div>
            ))}
          </div>
          <button type="submit" className="gc-btn-gold min-h-[46px] px-6 text-sm">
            حفظ الإعدادات وتطبيقها فوراً
          </button>
        </form>
      )}

      {/* Coin Edit Modal */}
      <BottomSheet
        open={!!editingCoin}
        onClose={() => setEditingCoin(null)}
        title={editingCoin ? `تعديل عملة ${editingCoin.symbol}` : 'تعديل العملة'}
      >
        <form onSubmit={saveCoinEdit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">اسم العملة</label>
            <input
              type="text"
              required
              value={coinEditForm.name}
              onChange={(e) => setCoinEditForm((p) => ({ ...p, name: e.target.value }))}
              className="gc-input"
            />
          </div>
          {editingCoin && !editingCoin.isNative && (
            <div>
              <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
                السعر المرجعي (GCO)
              </label>
              <input
                type="number"
                step="any"
                required
                value={coinEditForm.priceGco}
                onChange={(e) => setCoinEditForm((p) => ({ ...p, priceGco: e.target.value }))}
                className="gc-input font-mono-num"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">رابط الشعار</label>
            <input
              type="url"
              value={coinEditForm.logoUrl}
              onChange={(e) => setCoinEditForm((p) => ({ ...p, logoUrl: e.target.value }))}
              placeholder="https://..."
              className="gc-input"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">الوصف</label>
            <textarea
              rows={2}
              value={coinEditForm.description}
              onChange={(e) => setCoinEditForm((p) => ({ ...p, description: e.target.value }))}
              className="gc-input py-2.5"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="url"
              value={coinEditForm.telegramUrl}
              onChange={(e) => setCoinEditForm((p) => ({ ...p, telegramUrl: e.target.value }))}
              placeholder="رابط تيليجرام"
              className="gc-input text-xs"
            />
            <input
              type="url"
              value={coinEditForm.twitterUrl}
              onChange={(e) => setCoinEditForm((p) => ({ ...p, twitterUrl: e.target.value }))}
              placeholder="رابط منصة إكس"
              className="gc-input text-xs"
            />
            <input
              type="url"
              value={coinEditForm.websiteUrl}
              onChange={(e) => setCoinEditForm((p) => ({ ...p, websiteUrl: e.target.value }))}
              placeholder="رابط الموقع"
              className="gc-input text-xs"
            />
          </div>
          <button type="submit" className="w-full min-h-[46px] gc-btn-gold text-sm">
            حفظ التغييرات
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
