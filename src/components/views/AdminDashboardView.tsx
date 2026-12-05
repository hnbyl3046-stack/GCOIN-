import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  BookOpen,
  Check,
  Coins,
  FileText,
  Gift,
  Landmark,
  RotateCcw,
  Settings,
  Shield,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import { t } from '../../i18n.ts';
import { EmptyStateCard, SubPageHeader, formatNum } from '../ui/PagePrimitives.tsx';

type AdminTab =
  | 'requests'
  | 'users'
  | 'coins'
  | 'treasuries'
  | 'ledger'
  | 'referrals'
  | 'learn'
  | 'settings';

export const AdminDashboardView: React.FC = () => {
  const { lang, navigateMore, apiFetch, pushToast, wsTick } = useApp();
  const [tab, setTab] = useState<AdminTab>('requests');
  const [data, setData] = useState<any>(null);
  const [creditAmounts, setCreditAmounts] = useState<Record<number, string>>({});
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
        pushToast(err.message, undefined, 'error');
      });
  }, [apiFetch, pushToast]);

  useEffect(() => {
    load();
  }, [load, wsTick]);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(settingsForm),
      });
      pushToast(
        lang === 'ar' ? 'تم حفظ إعدادات المنصة' : 'Platform settings saved',
        undefined,
        'success'
      );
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
      pushToast(lang === 'ar' ? 'تم تنفيذ الإجراء' : 'Action completed', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const coinAction = async (coinId: number, action: string) => {
    try {
      await apiFetch(`/api/admin/coins/${coinId}/action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      pushToast(lang === 'ar' ? 'تم تحديث العملة' : 'Coin updated', undefined, 'success');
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
        decision === 'approved'
          ? lang === 'ar'
            ? 'تمت الموافقة والتسوية في الدفتر المحاسبي'
            : 'Approved and settled'
          : lang === 'ar'
          ? 'تم رفض الطلب'
          : 'Rejected',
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
      pushToast(lang === 'ar' ? 'تم حسم النزاع' : 'Dispute resolved', undefined, 'success');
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
      pushToast(lang === 'ar' ? 'تم تحديث حالة التطبيق' : 'Mini-App updated', undefined, 'success');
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
      pushToast(
        lang === 'ar' ? 'تم التحويل بين الخزائن' : 'Treasury transfer executed',
        undefined,
        'success'
      );
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const reverseLedgerTx = async (txId: number) => {
    try {
      await apiFetch(`/api/admin/ledger/${txId}/reverse`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Admin Master Reversal' }),
      });
      pushToast(
        lang === 'ar' ? 'تم عكس القيد المحاسبي بأمان' : 'Ledger transaction reversed',
        undefined,
        'success'
      );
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
      pushToast(lang === 'ar' ? 'تم إرسال الرد وإغلاق التذكرة' : 'Replied and resolved', undefined, 'success');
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
        decision === 'approved'
          ? lang === 'ar'
            ? 'تم اعتماد الإحالة وصرف 2 GCO للمُحيل'
            : 'Referral approved & 2 GCO credited'
          : lang === 'ar'
          ? 'تم رفض مكافأة الإحالة'
          : 'Referral rejected',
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
      pushToast(lang === 'ar' ? 'تم نشر المقال بنجاح' : 'Article published', undefined, 'success');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const deleteLearnArticle = async (id: number) => {
    try {
      await apiFetch(`/api/admin/learn/${id}`, { method: 'DELETE' });
      pushToast(lang === 'ar' ? 'تم حذف المقال' : 'Article deleted', undefined, 'info');
      load();
    } catch (err: any) {
      pushToast(err.message, undefined, 'error');
    }
  };

  const tabs: Array<{ id: AdminTab; ar: string; en: string; icon: React.ComponentType<any>; badge?: number }> = [
    { id: 'requests', ar: 'الطلبات والنزاعات', en: 'Requests', icon: FileText },
    {
      id: 'referrals',
      ar: 'مكافآت الإحالة',
      en: 'Referrals',
      icon: Gift,
      badge: (data?.pendingReferrals || []).length,
    },
    { id: 'users', ar: 'المستخدمون', en: 'Users', icon: Users },
    { id: 'coins', ar: 'العملات', en: 'Coins', icon: Coins },
    { id: 'treasuries', ar: 'الخزائن', en: 'Treasuries', icon: Landmark },
    { id: 'ledger', ar: 'الدفتر والتدقيق', en: 'Ledger', icon: RotateCcw },
    { id: 'learn', ar: 'الأخبار والتعلّم', en: 'Learn CMS', icon: BookOpen },
    { id: 'settings', ar: 'الرسوم والإعدادات', en: 'Settings', icon: Settings },
  ];

  return (
    <div className="space-y-5 pb-4">
      <SubPageHeader
        title={t(lang, 'admin')}
        subtitle={
          lang === 'ar'
            ? 'التحكم الكامل بالمنصة والرسوم والخزائن والدفتر المزدوج'
            : 'Full Platform Governance & Double-Entry Ledger Control'
        }
        onBack={() => navigateMore('hub')}
        action={
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-bold">
            <Shield className="w-3.5 h-3.5" />
            <span>Admin</span>
          </span>
        }
      />

      {/* Scrollable Pill Navigation */}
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
              <span>{lang === 'ar' ? item.ar : item.en}</span>
              {!!item.badge && item.badge > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-mono-num leading-none">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab: Finance Requests, P2P Disputes, Mini-Apps & Support Tickets */}
      {tab === 'requests' && (
        <div className="space-y-5">
          <section className="gc-card p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
              {lang === 'ar' ? 'طلبات الإيداع والسحب (GCO)' : 'Deposit & Withdrawal Requests'}
            </h2>
            {(data?.financeRequests || []).length === 0 ? (
              <p className="text-xs text-[#6B7280] dark:text-slate-400">
                {lang === 'ar' ? 'لا توجد طلبات حالياً.' : 'No requests yet.'}
              </p>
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
                          @{item.username} · {r.kind.toUpperCase()} ·{' '}
                          <span className="font-mono-num">{formatNum(r.amountGco, 2)} GCO</span>
                        </p>
                        <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
                          {r.method} · {r.accountDetails} · {r.status}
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
                            <span>{lang === 'ar' ? 'موافقة' : 'Approve'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => reviewFinance(r.id, 'rejected')}
                            className="min-h-[36px] px-3.5 rounded-full bg-red-500 text-white text-xs font-bold flex items-center gap-1"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>{lang === 'ar' ? 'رفض' : 'Reject'}</span>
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
              {lang === 'ar' ? 'صفقات ونزاعات P2P' : 'P2P Trades & Disputes'}
            </h2>
            {(data?.p2pTrades || []).length === 0 ? (
              <p className="text-xs text-[#6B7280] dark:text-slate-400">
                {lang === 'ar' ? 'لا توجد صفقات P2P.' : 'No P2P trades.'}
              </p>
            ) : (
              <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
                {(data?.p2pTrades || []).map((tr: any) => (
                  <div
                    key={tr.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-bold font-mono-num text-[#111827] dark:text-white">
                        {tr.tradeRef} · {formatNum(tr.amount, 4)} · {tr.status}
                      </p>
                      <p className="text-[11px] text-[#6B7280] dark:text-slate-400">
                        {tr.disputeReason || tr.fiatMethod}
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
                          {lang === 'ar' ? 'تحرير للمشتري' : 'Release Buyer'}
                        </button>
                        <button
                          type="button"
                          onClick={() => resolveDispute(tr.id, 'refund_seller')}
                          className="min-h-[34px] px-3 rounded-full bg-red-500 text-white text-xs font-bold"
                        >
                          {lang === 'ar' ? 'إرجاع للبائع' : 'Refund Seller'}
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
                {lang === 'ar' ? 'مراجعة التطبيقات المصغرة' : 'Mini-Apps Review'}
              </h3>
              {(data?.miniApps || []).length === 0 ? (
                <p className="text-xs text-[#6B7280] dark:text-slate-400">
                  {lang === 'ar' ? 'لا توجد طلبات.' : 'No submissions.'}
                </p>
              ) : (
                (data?.miniApps || []).map((app: any) => (
                  <div
                    key={app.id}
                    className="py-2.5 flex items-center justify-between gap-2 border-b border-[#ECEEF2] dark:border-slate-800 last:border-b-0"
                  >
                    <div>
                      <p className="text-xs font-bold text-[#111827] dark:text-white">{app.name}</p>
                      <p className="text-[11px] text-[#6B7280] dark:text-slate-400">{app.status}</p>
                    </div>
                    {app.status === 'pending' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => reviewMiniApp(app.id, 'approved')}
                          className="px-3 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-bold"
                        >
                          {lang === 'ar' ? 'قبول' : 'Approve'}
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewMiniApp(app.id, 'rejected')}
                          className="px-3 py-1.5 rounded-full bg-red-500 text-white text-xs font-bold"
                        >
                          {lang === 'ar' ? 'رفض' : 'Reject'}
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </section>

            <section className="gc-card p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
                {lang === 'ar' ? 'تذاكر الدعم الواردة' : 'Incoming Support Tickets'}
              </h3>
              {(data?.tickets || []).length === 0 ? (
                <p className="text-xs text-[#6B7280] dark:text-slate-400">
                  {lang === 'ar' ? 'لا توجد تذاكر.' : 'No tickets.'}
                </p>
              ) : (
                (data?.tickets || []).map((tk: any) => (
                  <div
                    key={tk.id}
                    className="py-2.5 space-y-2 border-b border-[#ECEEF2] dark:border-slate-800 last:border-b-0"
                  >
                    <p className="text-xs font-bold text-[#111827] dark:text-white">
                      {tk.ticketRef} · {tk.subject} ({tk.status})
                    </p>
                    <div className="flex gap-2">
                      <input
                        value={ticketReply[tk.id] || ''}
                        onChange={(e) =>
                          setTicketReply((p) => ({ ...p, [tk.id]: e.target.value }))
                        }
                        placeholder={lang === 'ar' ? 'رد وحل التذكرة...' : 'Reply & resolve...'}
                        className="gc-input min-h-[38px] text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => replySupport(tk.id)}
                        className="gc-btn-gold px-4 min-h-[38px] text-xs shrink-0"
                      >
                        {lang === 'ar' ? 'رد' : 'Reply'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </section>
          </div>
        </div>
      )}

      {/* Tab: Pending Referrals Review (2 GCO) */}
      {tab === 'referrals' && (
        <section className="gc-card p-5 space-y-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
              {lang === 'ar'
                ? 'مراجعة مكافآت الإحالة المعلقة (2 GCO)'
                : 'Pending Referral Rewards Review (2 GCO)'}
            </h2>
            <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5">
              {lang === 'ar'
                ? 'تُصرف مكافأة 2 GCO للمُحيل من خزينة المكافآت بعد اعتماد الإدارة.'
                : 'Rewards are paid from TR-GCO-REWARDS upon admin approval.'}
            </p>
          </div>
          {(data?.pendingReferrals || []).length === 0 ? (
            <EmptyStateCard
              icon={<Gift className="w-6 h-6" />}
              title={lang === 'ar' ? 'لا توجد إحالات بانتظار المراجعة' : 'No pending referrals'}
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
                    <p className="text-xs font-mono-num text-[#6B7280] dark:text-slate-400">
                      UID: {u.uid} · Invited by User #{u.referredByUserId}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => decideReferral(u.id, 'approved')}
                      className="min-h-[36px] px-3.5 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'اعتماد (2 GCO)' : 'Approve (2 GCO)'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => decideReferral(u.id, 'rejected')}
                      className="min-h-[36px] px-3.5 rounded-full bg-red-500 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>{lang === 'ar' ? 'رفض' : 'Reject'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Tab: Users */}
      {tab === 'users' && (
        <section className="gc-card p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
            {lang === 'ar'
              ? 'إدارة المستخدمين والأرصدة والصلاحيات'
              : 'User Governance & GCO Credit'}
          </h2>
          <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
            {(data?.users || []).map((u: any) => (
              <div key={u.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-[#111827] dark:text-white">
                    @{u.username} · {u.role} {u.isBanned ? '(BANNED)' : ''}
                  </p>
                  <p className="text-xs font-mono-num text-[#6B7280] dark:text-slate-400 mt-0.5">
                    {u.uid} · {u.membershipTier} · {u.isVerified ? 'Verified' : 'Unverified'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={creditAmounts[u.id] || ''}
                    onChange={(e) => setCreditAmounts((p) => ({ ...p, [u.id]: e.target.value }))}
                    placeholder="GCO"
                    type="number"
                    step="0.01"
                    className="w-24 min-h-[36px] px-3 rounded-full border border-[#E5E7EB] dark:border-slate-700 bg-[#F8F9FB] dark:bg-slate-900 text-xs font-mono-num text-[#111827] dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      userAction(u.id, 'credit_gco', {
                        creditGcoAmount: creditAmounts[u.id] || '10',
                      })
                    }
                    className="min-h-[36px] px-3 rounded-full bg-emerald-600 text-white text-xs font-bold"
                  >
                    + GCO
                  </button>
                  {!u.isVerified && (
                    <button
                      type="button"
                      onClick={() => userAction(u.id, 'verify')}
                      className="gc-btn-gold-soft min-h-[36px] px-3 text-xs"
                    >
                      {lang === 'ar' ? 'توثيق' : 'Verify'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => userAction(u.id, u.isBanned ? 'unban' : 'ban')}
                    className="min-h-[36px] px-3 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-bold flex items-center gap-1"
                  >
                    <Ban className="w-3 h-3" />
                    <span>
                      {u.isBanned
                        ? lang === 'ar'
                          ? 'إلغاء الحظر'
                          : 'Unban'
                        : lang === 'ar'
                        ? 'حظر'
                        : 'Ban'}
                    </span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tab: Coins */}
      {tab === 'coins' && (
        <section className="gc-card p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
            {lang === 'ar'
              ? 'إدارة العملات (GCO لا يمكن تعديل سعرها أو حذفها)'
              : 'Coins Management'}
          </h2>
          <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
            {(data?.coins || []).map((c: any) => (
              <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-[#111827] dark:text-white">
                    {c.symbol} · {c.name}
                  </p>
                  <p className="text-xs font-mono-num text-[#6B7280] dark:text-slate-400 mt-0.5">
                    {c.internalCoinId} · {formatNum(c.priceGco, 6)} GCO ·{' '}
                    {c.tradingSuspended ? 'SUSPENDED' : 'ACTIVE'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => coinAction(c.id, 'toggle_featured')}
                    className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold ${
                      c.isFeatured
                        ? 'gc-pill-active'
                        : 'border border-[#E5E7EB] dark:border-slate-700 text-[#6B7280] dark:text-slate-300'
                    }`}
                  >
                    {c.isFeatured
                      ? lang === 'ar'
                        ? 'مميزة'
                        : 'Featured'
                      : lang === 'ar'
                      ? 'تمييز'
                      : 'Feature'}
                  </button>
                  {!c.isNative && (
                    <button
                      type="button"
                      onClick={() => coinAction(c.id, 'toggle_suspend')}
                      className="min-h-[36px] px-3.5 rounded-full bg-red-500/10 text-red-600 dark:text-red-400 text-xs font-bold"
                    >
                      {c.tradingSuspended
                        ? lang === 'ar'
                          ? 'تفعيل التداول'
                          : 'Resume'
                        : lang === 'ar'
                        ? 'إيقاف التداول'
                        : 'Suspend'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Tab: Treasuries */}
      {tab === 'treasuries' && (
        <div className="space-y-5">
          <form onSubmit={submitTreasuryTransfer} className="gc-card p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
              {lang === 'ar' ? 'تحويل إداري بين الخزائن (بنفس العملة)' : 'Admin Treasury Transfer'}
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
                <option value="">{lang === 'ar' ? 'من الخزينة' : 'From Treasury'}</option>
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
                <option value="">{lang === 'ar' ? 'إلى الخزينة' : 'To Treasury'}</option>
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
                placeholder={lang === 'ar' ? 'المبلغ' : 'Amount'}
                required
                className="gc-input min-h-[42px] text-xs font-mono-num"
              />
              <button type="submit" className="gc-btn-gold min-h-[42px] px-4 text-xs">
                {lang === 'ar' ? 'تنفيذ التحويل' : 'Execute Transfer'}
              </button>
            </div>
          </form>

          <section className="gc-card p-5 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#ECEEF2] dark:border-slate-800 text-[#6B7280] dark:text-slate-400">
                  <th className="py-2 text-start">Code</th>
                  <th className="py-2 text-start">{lang === 'ar' ? 'الاسم' : 'Name'}</th>
                  <th className="py-2 text-start">{lang === 'ar' ? 'النوع' : 'Type'}</th>
                  <th className="py-2 text-end">{lang === 'ar' ? 'المتاح' : 'Available'}</th>
                  <th className="py-2 text-end">{lang === 'ar' ? 'العائدات' : 'Revenue'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
                {(data?.treasuries || []).map((row: any) => (
                  <tr key={row.treasury.id}>
                    <td className="py-2.5 font-mono-num font-bold text-[#111827] dark:text-white">
                      {row.treasury.treasuryCode}
                    </td>
                    <td className="py-2.5 text-[#111827] dark:text-slate-200">{row.treasury.name}</td>
                    <td className="py-2.5 text-[#6B7280] dark:text-slate-400">
                      {row.treasury.treasuryType}
                    </td>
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

      {/* Tab: Ledger & Audit */}
      {tab === 'ledger' && (
        <div className="space-y-5">
          <section className="gc-card p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
              {lang === 'ar'
                ? 'سجل القيود المزدوجة (مع إمكانية العكس المعتمد)'
                : 'Double-Entry Ledger Transactions'}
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
                    <p className="text-[11px] font-mono-num text-[#6B7280] dark:text-slate-400 mt-0.5">
                      {tx.txRef} · {tx.txType} · Fee: {formatNum(tx.feeTotalGco, 4)} GCO
                    </p>
                  </div>
                  {tx.txType !== 'reversal' && (
                    <button
                      type="button"
                      onClick={() => reverseLedgerTx(tx.id)}
                      className="min-h-[34px] px-3 rounded-full border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-bold flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{lang === 'ar' ? 'عكس القيد' : 'Reverse'}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="gc-card p-5 space-y-2">
            <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
              {lang === 'ar' ? 'سجل التدقيق الإداري Audit Log' : 'Admin Audit Log'}
            </h3>
            <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800 max-h-72 overflow-y-auto">
              {(data?.auditLogs || []).map((a: any) => (
                <div key={a.id} className="py-2.5 flex items-center justify-between text-xs gap-2">
                  <span className="font-mono-num font-semibold text-[#111827] dark:text-slate-200">
                    {a.action} · {a.targetType}:{a.targetId}
                  </span>
                  <span className="font-mono-num text-[#6B7280] dark:text-slate-400 shrink-0">
                    {new Date(a.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Tab: Learn & News CMS */}
      {tab === 'learn' && (
        <div className="space-y-5">
          <form onSubmit={publishLearnArticle} className="gc-card p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
              {lang === 'ar' ? 'نشر مقال أو خبر في مركز التعلّم' : 'Publish Learn / News Article'}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select
                value={learnForm.category}
                onChange={(e) =>
                  setLearnForm((p) => ({ ...p, category: e.target.value as any }))
                }
                className="gc-input min-h-[44px] text-xs"
              >
                <option value="news">{lang === 'ar' ? 'أخبار المنصة' : 'News'}</option>
                <option value="tutorials">{lang === 'ar' ? 'دليل الاستخدام' : 'Tutorial'}</option>
                <option value="faq">{lang === 'ar' ? 'الأسئلة الشائعة' : 'FAQ'}</option>
              </select>
              <input
                value={learnForm.title}
                onChange={(e) => setLearnForm((p) => ({ ...p, title: e.target.value }))}
                placeholder={lang === 'ar' ? 'عنوان المقال' : 'Article Title'}
                required
                className="gc-input min-h-[44px] text-xs md:col-span-2"
              />
            </div>
            <input
              value={learnForm.summary}
              onChange={(e) => setLearnForm((p) => ({ ...p, summary: e.target.value }))}
              placeholder={lang === 'ar' ? 'ملخص قصير (اختياري)' : 'Short summary (optional)'}
              className="gc-input min-h-[44px] text-xs"
            />
            <textarea
              value={learnForm.content}
              onChange={(e) => setLearnForm((p) => ({ ...p, content: e.target.value }))}
              placeholder={lang === 'ar' ? 'محتوى المقال الكامل...' : 'Full article body...'}
              required
              rows={4}
              className="gc-input py-3 text-xs"
            />
            <button type="submit" className="gc-btn-gold px-6 min-h-[44px] text-xs">
              {lang === 'ar' ? 'نشر المقال الآن' : 'Publish Article'}
            </button>
          </form>

          <section className="gc-card p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
              {lang === 'ar' ? 'المقالات المنشورة' : 'Published Articles'}
            </h3>
            {(data?.learnArticles || []).length === 0 ? (
              <p className="text-xs text-[#6B7280] dark:text-slate-400">
                {lang === 'ar' ? 'لا توجد مقالات مخصصة بعد.' : 'No custom articles yet.'}
              </p>
            ) : (
              <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
                {(data?.learnArticles || []).map((art: any) => (
                  <div
                    key={art.id}
                    className="py-3 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-300 text-[10px] font-bold mb-1">
                        {art.category}
                      </span>
                      <p className="text-sm font-bold text-[#111827] dark:text-white">
                        {art.title}
                      </p>
                      <p className="text-xs text-[#6B7280] dark:text-slate-400 mt-0.5 line-clamp-2">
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

      {/* Tab: Settings */}
      {tab === 'settings' && (
        <form onSubmit={saveSettings} className="gc-card p-5 space-y-4">
          <h2 className="text-sm font-extrabold text-[#111827] dark:text-white">
            {lang === 'ar'
              ? 'إعدادات الرسوم ونسب التوزيع التلقائي'
              : 'Fee Rules & Split Ratios'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                key: 'coinCreationFeeGco',
                label: lang === 'ar' ? 'رسوم إنشاء العملة (GCO)' : 'Coin Creation Fee (GCO)',
              },
              {
                key: 'creatorAllocationPct',
                label: lang === 'ar' ? 'نسبة تخصيص المنشئ (%)' : 'Creator Allocation (%)',
              },
              {
                key: 'defaultTransferFeeGco',
                label: lang === 'ar' ? 'رسوم التحويل (GCO)' : 'Transfer Fee (GCO)',
              },
              {
                key: 'tradingFeePct',
                label: lang === 'ar' ? 'نسبة رسوم التداول (%)' : 'Trading Fee (%)',
              },
              {
                key: 'p2pFeePct',
                label: lang === 'ar' ? 'نسبة رسوم P2P (%)' : 'P2P Fee (%)',
              },
              {
                key: 'platformFeeSharePct',
                label: lang === 'ar' ? 'حصة المنصة من الرسوم (%)' : 'Platform Fee Share (%)',
              },
              {
                key: 'creatorFeeSharePct',
                label: lang === 'ar' ? 'حصة منشئ العملة (%)' : 'Creator Fee Share (%)',
              },
              {
                key: 'dailyTransferLimitGco',
                label: lang === 'ar' ? 'الحد اليومي للتحويل (GCO)' : 'Daily Transfer Limit (GCO)',
              },
              {
                key: 'telegramChannelUrl',
                label: lang === 'ar' ? 'رابط قناة Telegram' : 'Telegram Channel URL',
              },
            ].map((field) => (
              <div key={field.key}>
                <label className="block text-xs font-bold text-[#6B7280] dark:text-slate-400 mb-1.5">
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
            {lang === 'ar' ? 'حفظ الإعدادات وتطبيقها فوراً' : 'Save & Apply Settings'}
          </button>
        </form>
      )}
    </div>
  );
};
