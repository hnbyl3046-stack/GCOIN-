import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Link2,
  PiggyBank,
  Plus,
  RefreshCw,
  Search,
  Store,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BottomSheet,
  CoinAvatar,
  EmptyStateCard,
  formatNum,
  formatTimeAgo,
  SubPageHeader,
  translateStatusAr,
  VerifiedBadge,
} from '../ui/PagePrimitives.tsx';

export const TransferView: React.FC = () => {
  const { apiFetch, pushToast, navigateMore } = useApp();

  const [wallets, setWallets] = useState<any[]>([]);
  const [coins, setCoins] = useState<any[]>([]);
  const [coinId, setCoinId] = useState<number>(1);
  const [amount, setAmount] = useState('');
  const [recipientIdentifier, setRecipientIdentifier] = useState('');
  const [note, setNote] = useState('');

  const [reviewOpen, setReviewOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [userQuery, setUserQuery] = useState('');
  const [foundUsers, setFoundUsers] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiFetch('/api/overview')
      .then((res) => {
        setWallets(res.wallets || []);
        setCoins(res.coins || []);
        const gco = (res.coins || []).find((c: any) => c.isNative) || res.coins?.[0];
        if (gco) setCoinId(gco.id);
      })
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    if (!searchOpen || userQuery.trim().length < 2) {
      setFoundUsers([]);
      return;
    }
    const timer = setTimeout(() => {
      apiFetch(`/api/search?q=${encodeURIComponent(userQuery.trim())}`)
        .then((res) => setFoundUsers(res.users || []))
        .catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [userQuery, searchOpen, apiFetch]);

  const selectedWallet = wallets.find((w) => w.coinId === coinId);
  const selectedCoin = coins.find((c) => c.id === coinId);
  const gcoWallet = wallets.find((w) => w.isNative);
  const availNum = Number(selectedWallet?.available || 0);

  const setPct = (pct: number) => {
    const val = availNum * pct;
    setAmount(val > 0 ? String(Number(val.toFixed(4))) : '0');
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await apiFetch('/api/transfers', {
        method: 'POST',
        body: JSON.stringify({
          coinId,
          amount,
          recipientIdentifier: recipientIdentifier.trim(),
          note,
        }),
      });
      pushToast('تم تنفيذ التحويل بنجاح', undefined, 'success');
      setReviewOpen(false);
      setAmount('');
      setRecipientIdentifier('');
      setNote('');
      navigateMore('transactions');
    } catch (err: any) {
      pushToast('فشل التحويل', err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 max-w-xl mx-auto">
      <SubPageHeader
        title="تحويل"
        subtitle="إرسال فوري عبر اسم المستخدم أو المعرّف"
      />

      <div className="gc-card p-5 space-y-5">
        <div>
          <label className="block text-xs font-bold text-[#6B7280] mb-2">العملة</label>
          <select
            value={coinId}
            onChange={(e) => setCoinId(Number(e.target.value))}
            className="gc-input font-bold"
          >
            {coins.map((c) => {
              const w = wallets.find((row) => row.coinId === c.id);
              return (
                <option key={c.id} value={c.id}>
                  {c.symbol} — {c.name} ({formatNum(w?.available || 0, 2)})
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#6B7280] mb-2">المبلغ</label>
          <div className="relative flex items-center">
            <input
              type="number"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="gc-input font-mono-num text-lg font-extrabold pe-24"
            />
            <button
              type="button"
              onClick={() => setPct(1)}
              className="absolute end-2.5 px-3 py-1.5 rounded-full bg-[#F5EFE0] dark:bg-amber-500/20 text-[#9A7209] dark:text-amber-400 text-xs font-bold"
            >
              الأقصى
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 mt-2.5">
            {[0.25, 0.5, 0.75].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => setPct(pct)}
                className="min-h-[38px] rounded-2xl bg-[#F8F9FB] dark:bg-slate-900 border border-[#ECEEF2] dark:border-slate-800 text-xs font-extrabold font-mono-num text-[#111827] dark:text-white hover:border-[#9A7209]/50"
              >
                {pct * 100}%
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#6B7280] mb-2">معرف المستلم</label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="بحث عن مستخدم"
              className="w-12 h-12 rounded-2xl bg-[#F1F3F5] dark:bg-slate-800 flex items-center justify-center text-[#111827] dark:text-white shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>
            <input
              type="text"
              value={recipientIdentifier}
              onChange={(e) => setRecipientIdentifier(e.target.value)}
              placeholder="اسم المستخدم أو رقم الحساب"
              className="gc-input flex-1"
            />
          </div>
          <p className="text-[11px] text-[#6B7280] mt-1.5">
            ابحث بالمعرف الداخلي أو اسم المستخدم
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-[#6B7280]">رسوم التحويل</span>
            <span className="font-mono-num font-extrabold text-[#111827] dark:text-white">
              0.5 GCO
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#6B7280]">رصيدك من GCO</span>
            <span className="font-mono-num font-bold text-[#111827] dark:text-white">
              {formatNum(gcoWallet?.available || 0, 2)}
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={!amount || Number(amount) <= 0 || !recipientIdentifier.trim()}
          onClick={() => setReviewOpen(true)}
          className="w-full min-h-[50px] gc-btn-gold text-sm flex items-center justify-center gap-2"
        >
          <ArrowUpRight className="w-4 h-4" />
          <span>مراجعة التحويل</span>
        </button>
      </div>

      <BottomSheet
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="تأكيد التحويل"
      >
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900 space-y-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[#6B7280]">المستلم</span>
              <span className="font-bold text-[#111827] dark:text-white">{recipientIdentifier}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">المبلغ</span>
              <span className="font-mono-num font-extrabold text-[#111827] dark:text-white">
                {amount} {selectedCoin?.symbol}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">رسوم المنصة</span>
              <span className="font-mono-num font-bold text-[#9A7209]">0.5 GCO</span>
            </div>
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="ملاحظة (اختياري)"
            className="gc-input"
          />

          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className="w-full min-h-[48px] gc-btn-gold text-sm"
          >
            {submitting ? 'جاري التنفيذ...' : 'إرسال الآن'}
          </button>
        </div>
      </BottomSheet>

      <BottomSheet
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="اختر المستلم"
      >
        <div className="space-y-3">
          <input
            type="text"
            value={userQuery}
            onChange={(e) => setUserQuery(e.target.value)}
            placeholder="اكتب اسم المستخدم أو المعرف..."
            className="gc-input"
          />
          <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
            {foundUsers.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  setRecipientIdentifier(u.username);
                  setSearchOpen(false);
                }}
                className="w-full py-3 flex items-center justify-between text-start hover:bg-slate-50 dark:hover:bg-slate-800/40 px-2 rounded-xl"
              >
                <div>
                  <p className="text-sm font-bold text-[#111827] dark:text-white">
                    {u.displayName} {u.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                  </p>
                  <p className="text-xs font-mono-num text-[#6B7280]">@{u.username} · {u.uid}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};

export const DepositView: React.FC = () => {
  const { apiFetch, pushToast } = useApp();

  const [type, setType] = useState<'deposit' | 'withdrawal'>('deposit');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('زين كاش');
  const [paymentDetails, setPaymentDetails] = useState('');
  const [proofReference, setProofReference] = useState('');
  const [requests, setRequests] = useState<any[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(() => {
    apiFetch('/api/deposits-withdrawals')
      .then((res) => setRequests(res.requests || []))
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/deposits-withdrawals', {
        method: 'POST',
        body: JSON.stringify({
          type,
          amount,
          paymentMethod,
          paymentDetails,
          proofReference,
        }),
      });
      pushToast('تم إرسال الطلب للمراجعة بنجاح', undefined, 'success');
      setAmount('');
      setPaymentDetails('');
      setProofReference('');
      load();
    } catch (err: any) {
      pushToast('تعذر إرسال الطلب', err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <SubPageHeader
        title="إيداع وسحب GCO"
        subtitle="شحن أو سحب الرصيد المرتبط بالدولار (1 GCO = 1 دولار)"
      />

      <div className="gc-pill-track grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => setType('deposit')}
          className={`min-h-[42px] text-xs ${type === 'deposit' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          إيداع GCO
        </button>
        <button
          type="button"
          onClick={() => setType('withdrawal')}
          className={`min-h-[42px] text-xs ${type === 'withdrawal' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          سحب GCO
        </button>
      </div>

      <form onSubmit={handleSubmit} className="gc-card p-5 space-y-4">
        <div>
          <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
            المبلغ (GCO / دولار)
          </label>
          <input
            type="number"
            step="any"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="100.00"
            className="gc-input font-mono-num"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-[#6B7280] mb-1.5">وسيلة الدفع</label>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="gc-input"
          >
            <option value="زين كاش">زين كاش</option>
            <option value="آسيا حوالة">آسيا حوالة</option>
            <option value="مصرف العراق الأول">مصرف العراق الأول</option>
            <option value="تحويل بنكي">تحويل بنكي</option>
            <option value="USDT TRC20">تحويل رقمي USDT</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
            {type === 'deposit' ? 'رقم المحفظة / الحساب المرسِل' : 'رقم المحفظة / الحساب المستلِم'}
          </label>
          <input
            type="text"
            required
            value={paymentDetails}
            onChange={(e) => setPaymentDetails(e.target.value)}
            placeholder="مثال: 0770..."
            className="gc-input"
          />
        </div>

        {type === 'deposit' && (
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
              رقم المرجع / الإيصال
            </label>
            <input
              type="text"
              value={proofReference}
              onChange={(e) => setProofReference(e.target.value)}
              placeholder="رقم الحوالة المرجعي"
              className="gc-input font-mono-num"
            />
          </div>
        )}

        <button type="submit" disabled={submitting} className="w-full min-h-[48px] gc-btn-gold text-sm">
          {submitting
            ? 'جاري الإرسال...'
            : type === 'deposit'
            ? 'إرسال طلب الإيداع'
            : 'إرسال طلب السحب'}
        </button>
      </form>

      <div className="gc-card p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">سجل الطلبات</h3>
        {requests.length === 0 ? (
          <p className="text-xs text-[#6B7280]">لا توجد طلبات بعد.</p>
        ) : (
          <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
            {requests.map((r) => (
              <div key={r.id} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-[#111827] dark:text-white">
                    {r.type === 'deposit' ? 'إيداع' : 'سحب'} ·{' '}
                    <span className="font-mono-num">{formatNum(r.amount, 2)} GCO</span>
                  </p>
                  <p className="text-[#6B7280] mt-0.5">
                    {r.paymentMethod} · {r.paymentDetails}
                  </p>
                </div>
                <span
                  className={`font-bold ${
                    r.status === 'approved'
                      ? 'text-[#10B981]'
                      : r.status === 'rejected'
                      ? 'text-red-500'
                      : 'text-[#9A7209]'
                  }`}
                >
                  {translateStatusAr(r.status)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const TransactionsView: React.FC = () => {
  const { apiFetch, wsTick } = useApp();

  const [entries, setEntries] = useState<any[]>([]);
  const [filter, setFilter] = useState<'all' | 'in' | 'out' | 'fees'>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch('/api/ledger')
      .then((res) => setEntries(res.entries || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [apiFetch, wsTick]);

  const userEntries = entries.filter((row) => row.entry.accountType === 'user_wallet');

  let totalIn = 0;
  let totalOut = 0;
  for (const row of userEntries) {
    const amt = Number(row.entry.amount || 0);
    if (row.entry.direction === 'credit') totalIn += amt;
    else totalOut += amt;
  }

  const filtered = userEntries.filter((row) => {
    if (filter === 'in') return row.entry.direction === 'credit';
    if (filter === 'out') return row.entry.direction === 'debit';
    if (filter === 'fees') return Number(row.tx.feeTotalGco || 0) > 0;
    return true;
  });

  const grouped = filtered.reduce<Record<string, any[]>>((acc, row) => {
    const d = new Date(row.entry.createdAt).toLocaleDateString('ar-SA', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
    if (!acc[d]) acc[d] = [];
    acc[d].push(row);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="سجل المعاملات"
        subtitle={`${filtered.length} حركة`}
      />

      <div className="gc-pill-track grid grid-cols-4 gap-1">
        {[
          { id: 'all', ar: 'الكل' },
          { id: 'in', ar: 'وارد' },
          { id: 'out', ar: 'صادر' },
          { id: 'fees', ar: 'رسوم' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id as any)}
            className={`min-h-[38px] text-xs ${filter === f.id ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
          >
            {f.ar}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="gc-card p-4">
          <p className="text-xs text-[#6B7280]">إجمالي الوارد</p>
          <p className="font-mono-num text-xl font-extrabold text-[#10B981] mt-1">
            {formatNum(totalIn, 2)}
          </p>
        </div>
        <div className="gc-card p-4">
          <p className="text-xs text-[#6B7280]">إجمالي الصادر</p>
          <p className="font-mono-num text-xl font-extrabold text-[#9A7209] mt-1">
            {formatNum(totalOut, 2)}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="gc-card p-6 text-center text-xs text-[#6B7280]">جاري التحميل...</div>
      ) : Object.keys(grouped).length === 0 ? (
        <EmptyStateCard icon={<Wallet className="w-7 h-7" />} title="لا توجد معاملات مطابقة" />
      ) : (
        <div className="space-y-4">
          {Object.entries(grouped).map(([dateLabel, items]) => (
            <div key={dateLabel} className="space-y-2">
              <p className="text-xs font-bold text-[#6B7280] px-1">{dateLabel}</p>
              <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800 overflow-hidden">
                {items.map((row) => {
                  const isCredit = row.entry.direction === 'credit';
                  return (
                    <div key={row.entry.id} className="p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative">
                          <CoinAvatar symbol={row.coinSymbol} isNative={row.coinSymbol === 'GCO'} />
                          <span
                            className={`absolute -bottom-0.5 -end-0.5 w-4 h-4 rounded-full flex items-center justify-center text-white ${
                              isCredit ? 'bg-[#10B981]' : 'bg-red-500'
                            }`}
                          >
                            {isCredit ? (
                              <ArrowDownLeft className="w-2.5 h-2.5" />
                            ) : (
                              <ArrowUpRight className="w-2.5 h-2.5" />
                            )}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#111827] dark:text-white truncate">
                            {row.tx.description || row.tx.txType}
                          </p>
                          <p className="text-[11px] text-[#6B7280] mt-0.5">
                            {formatTimeAgo(row.entry.createdAt)} · {row.tx.txRef}
                          </p>
                        </div>
                      </div>
                      <div className="text-end shrink-0">
                        <p
                          className={`font-mono-num text-sm font-extrabold ${
                            isCredit ? 'text-[#10B981]' : 'text-[#111827] dark:text-white'
                          }`}
                        >
                          {isCredit ? '+' : '-'}
                          {formatNum(row.entry.amount, 2)}
                        </p>
                        <p className="text-[11px] text-[#6B7280]">{row.coinSymbol}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const BudgetView: React.FC = () => {
  const { apiFetch, pushToast } = useApp();

  const [monthKey, setMonthKey] = useState(() => new Date().toISOString().slice(0, 7));
  const [data, setData] = useState<any>(null);
  const [filter, setFilter] = useState<'all' | 'expense' | 'income'>('all');

  const [entryOpen, setEntryOpen] = useState(false);
  const [entryType, setEntryType] = useState<'expense' | 'income'>('expense');
  const [category, setCategory] = useState('طعام ومشروبات');
  const [amountGco, setAmountGco] = useState('');
  const [note, setNote] = useState('');

  const [limitOpen, setLimitOpen] = useState(false);
  const [limitCategory, setLimitCategory] = useState('طعام ومشروبات');
  const [limitGco, setLimitGco] = useState('');

  const load = useCallback(() => {
    apiFetch(`/api/budget?month=${monthKey}`)
      .then(setData)
      .catch(() => {});
  }, [apiFetch, monthKey]);

  useEffect(() => {
    load();
  }, [load]);

  const shiftMonth = (delta: number) => {
    const [y, m] = monthKey.split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1 + delta, 1));
    setMonthKey(d.toISOString().slice(0, 7));
  };

  const addEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/budget/entries', {
        method: 'POST',
        body: JSON.stringify({
          type: entryType,
          category,
          amountGco,
          note,
          entryDate: `${monthKey}-${new Date().toISOString().slice(8, 10)}`,
        }),
      });
      pushToast('تمت إضافة الحركة', undefined, 'success');
      setEntryOpen(false);
      setAmountGco('');
      setNote('');
      load();
    } catch (err: any) {
      pushToast('خطأ', err.message, 'error');
    }
  };

  const addLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/budget/limits', {
        method: 'POST',
        body: JSON.stringify({ category: limitCategory, limitGco, monthKey }),
      });
      pushToast('تم حفظ حد الإنفاق الشهري', undefined, 'success');
      setLimitOpen(false);
      setLimitGco('');
      load();
    } catch (err: any) {
      pushToast('خطأ', err.message, 'error');
    }
  };

  const deleteEntry = async (id: number) => {
    await apiFetch(`/api/budget/entries/${id}`, { method: 'DELETE' });
    load();
  };

  const summary = data?.summary || { incomeGco: '0', expenseGco: '0', netGco: '0' };
  const entries = (data?.entries || []).filter((e: any) =>
    filter === 'all' ? true : e.type === filter
  );
  const limits = data?.limits || [];

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="الميزانية الشخصية"
        subtitle="تتبع الدخل والمصروفات وحدود الإنفاق"
        action={
          <button
            type="button"
            onClick={() => setEntryOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>حركة</span>
          </button>
        }
      />

      <div className="flex items-center justify-between gc-card px-4 py-3">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          aria-label="الشهر السابق"
          className="w-9 h-9 rounded-full bg-[#F1F3F5] dark:bg-slate-800 flex items-center justify-center"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <span className="font-mono-num text-sm font-extrabold text-[#111827] dark:text-white">
          {monthKey}
        </span>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          aria-label="الشهر التالي"
          className="w-9 h-9 rounded-full bg-[#F1F3F5] dark:bg-slate-800 flex items-center justify-center"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      <div className="gc-hero-pastel p-5 space-y-4">
        <div>
          <p className="text-xs text-[#6B7280]">صافي الشهر</p>
          <p className="font-mono-num text-3xl font-extrabold text-[#111827] dark:text-white mt-1">
            {formatNum(summary.netGco, 2)} GCO
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#ECEEF2] dark:border-slate-800">
          <div>
            <p className="text-[#6B7280]">الإيرادات</p>
            <p className="font-mono-num font-extrabold text-[#10B981] mt-0.5">
              +{formatNum(summary.incomeGco, 2)} GCO
            </p>
          </div>
          <div>
            <p className="text-[#6B7280]">المصروفات</p>
            <p className="font-mono-num font-extrabold text-red-500 mt-0.5">
              -{formatNum(summary.expenseGco, 2)} GCO
            </p>
          </div>
        </div>
      </div>

      <div className="gc-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">حدود الإنفاق</h3>
          <button
            type="button"
            onClick={() => setLimitOpen(true)}
            className="text-xs font-bold text-[#9A7209] hover:underline"
          >
            + إضافة حد
          </button>
        </div>
        {limits.length === 0 ? (
          <p className="text-xs text-[#6B7280]">لم يتم تحديد سقوف إنفاق لهذا الشهر بعد.</p>
        ) : (
          <div className="space-y-3">
            {limits.map((l: any) => {
              const spent = Number(l.spentGco || 0);
              const lim = Math.max(1, Number(l.limitGco || 1));
              const pct = Math.min(100, Math.round((spent / lim) * 100));
              const over = spent > lim;
              return (
                <div key={l.id} className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-bold text-[#111827] dark:text-white">{l.category}</span>
                    <span className={`font-mono-num font-bold ${over ? 'text-red-500' : 'text-[#6B7280]'}`}>
                      {formatNum(spent, 2)} / {formatNum(lim, 2)} GCO
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#F1F3F5] dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${over ? 'bg-red-500' : 'bg-[#9A7209]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="gc-pill-track grid grid-cols-3 gap-1">
        {[
          { id: 'all', ar: 'الكل' },
          { id: 'expense', ar: 'مصروف' },
          { id: 'income', ar: 'إيراد' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id as any)}
            className={`min-h-[38px] text-xs ${filter === f.id ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
          >
            {f.ar}
          </button>
        ))}
      </div>

      {entries.length === 0 ? (
        <EmptyStateCard icon={<PiggyBank className="w-7 h-7" />} title="لا توجد حركات مسجلة" />
      ) : (
        <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800">
          {entries.map((entry: any) => (
            <div key={entry.id} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#111827] dark:text-white">{entry.category}</p>
                <p className="text-xs text-[#6B7280]">
                  {entry.entryDate} {entry.note ? `· ${entry.note}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`font-mono-num text-sm font-extrabold ${
                    entry.type === 'income' ? 'text-[#10B981]' : 'text-red-500'
                  }`}
                >
                  {entry.type === 'income' ? '+' : '-'}
                  {formatNum(entry.amountGco, 2)} GCO
                </span>
                <button
                  type="button"
                  onClick={() => deleteEntry(entry.id)}
                  aria-label="حذف الحركة"
                  className="text-slate-400 hover:text-red-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <BottomSheet open={entryOpen} onClose={() => setEntryOpen(false)} title="إضافة حركة ميزانية">
        <form onSubmit={addEntry} className="space-y-3.5">
          <div className="gc-pill-track grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setEntryType('expense')}
              className={`min-h-[38px] text-xs ${entryType === 'expense' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
            >
              مصروف
            </button>
            <button
              type="button"
              onClick={() => setEntryType('income')}
              className={`min-h-[38px] text-xs ${entryType === 'income' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
            >
              إيراد
            </button>
          </div>
          <input
            type="text"
            required
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="الفئة"
            className="gc-input"
          />
          <input
            type="number"
            step="any"
            required
            value={amountGco}
            onChange={(e) => setAmountGco(e.target.value)}
            placeholder="المبلغ GCO"
            className="gc-input font-mono-num"
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="ملاحظة (اختياري)"
            className="gc-input"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            حفظ
          </button>
        </form>
      </BottomSheet>

      <BottomSheet open={limitOpen} onClose={() => setLimitOpen(false)} title="تحديد سقف إنفاق شهري">
        <form onSubmit={addLimit} className="space-y-3.5">
          <input
            type="text"
            required
            value={limitCategory}
            onChange={(e) => setLimitCategory(e.target.value)}
            placeholder="الفئة"
            className="gc-input"
          />
          <input
            type="number"
            step="any"
            required
            value={limitGco}
            onChange={(e) => setLimitGco(e.target.value)}
            placeholder="الحد الأقصى GCO"
            className="gc-input font-mono-num"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            حفظ الحد
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const PortfolioAnalysisView: React.FC = () => {
  const { apiFetch, navigateMore } = useApp();
  const [data, setData] = useState<any>(null);

  const load = useCallback(() => {
    apiFetch('/api/portfolio/analysis')
      .then(setData)
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="تحليل المحفظة"
        subtitle="الأرباح المحققة وغير المحققة وتوزيع الأصول"
        action={
          <button
            type="button"
            onClick={load}
            aria-label="تحديث التحليل"
            className="w-10 h-10 rounded-full bg-[#F1F3F5] dark:bg-slate-800 flex items-center justify-center"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        }
      />

      <div className="gc-hero-pastel p-6 space-y-4">
        <div>
          <p className="text-xs text-[#6B7280]">إجمالي قيمة المحفظة</p>
          <p className="font-mono-num text-3xl font-extrabold text-[#111827] dark:text-white mt-1">
            ${formatNum(data?.totalUsd || 0, 2)}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#ECEEF2] dark:border-slate-800 text-xs">
          <div>
            <p className="text-[#6B7280]">ربح محقق</p>
            <p className="font-mono-num font-extrabold text-[#10B981] mt-0.5">
              {formatNum(data?.realizedProfitGco || 0, 2)} GCO
            </p>
          </div>
          <div>
            <p className="text-[#6B7280]">ربح غير محقق</p>
            <p className="font-mono-num font-extrabold text-[#9A7209] mt-0.5">
              {formatNum(data?.unrealizedProfitGco || 0, 2)} GCO
            </p>
          </div>
        </div>
      </div>

      <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800">
        {(data?.assets || []).length === 0 ? (
          <div className="p-6 text-center text-xs text-[#6B7280]">لا توجد أصول برصيد حالياً.</div>
        ) : (
          data.assets.map((a: any) => (
            <button
              key={a.coinId}
              type="button"
              onClick={() => navigateMore('coin_detail', a.symbol)}
              className="w-full p-4 flex items-center justify-between text-start hover:bg-[#F8F9FB] dark:hover:bg-slate-800/40"
            >
              <div className="flex items-center gap-3">
                <CoinAvatar symbol={a.symbol} logoUrl={a.logoUrl} isNative={a.isNative} />
                <div>
                  <p className="font-extrabold text-sm text-[#111827] dark:text-white">{a.symbol}</p>
                  <p className="text-xs text-[#6B7280]">
                    {formatNum(a.balance, 4)} · ${formatNum(a.priceGco, 4)}
                  </p>
                </div>
              </div>
              <div className="text-end font-mono-num">
                <p className="text-sm font-extrabold text-[#111827] dark:text-white">
                  ${formatNum(a.usdValue, 2)}
                </p>
                {!a.isNative && (
                  <p className="text-[11px] text-[#10B981]">
                    {formatNum(a.unrealizedPnlGco, 2)} GCO
                  </p>
                )}
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
};

export const ScheduledTransfersView: React.FC = () => {
  const { apiFetch, pushToast } = useApp();

  const [items, setItems] = useState<any[]>([]);
  const [coins, setCoins] = useState<any[]>([]);
  const [open, setOpen] = useState(false);

  const [recipientIdentifier, setRecipientIdentifier] = useState('');
  const [coinId, setCoinId] = useState<number>(1);
  const [amount, setAmount] = useState('');
  const [intervalDays, setIntervalDays] = useState('30');
  const [note, setNote] = useState('');

  const load = useCallback(() => {
    Promise.all([apiFetch('/api/treasuries'), apiFetch('/api/coins')])
      .then(([trRes, cRes]) => {
        setItems(trRes.scheduledTransfers || []);
        setCoins(cRes.coins || []);
      })
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  const createScheduled = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/scheduled-transfers', {
        method: 'POST',
        body: JSON.stringify({ recipientIdentifier, coinId, amount, intervalDays, note }),
      });
      pushToast('تمت جدولة التحويل', undefined, 'success');
      setOpen(false);
      setRecipientIdentifier('');
      setAmount('');
      setNote('');
      load();
    } catch (err: any) {
      pushToast('خطأ في الجدولة', err.message, 'error');
    }
  };

  const removeScheduled = async (id: number) => {
    await apiFetch(`/api/scheduled-transfers/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="التحويلات المجدولة"
        subtitle="إرسال دفعات متكررة تلقائياً"
        action={
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>جديد</span>
          </button>
        }
      />

      <div className="gc-card p-4 text-xs text-[#6B7280] dark:text-slate-300">
        يتم تنفيذ التحويلات المجدولة تلقائياً عبر المهام الخلفية للخادم وفق التكرار المحدد.
      </div>

      {items.length === 0 ? (
        <EmptyStateCard icon={<CalendarClock className="w-7 h-7" />} title="لا توجد تحويلات مجدولة" />
      ) : (
        <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800">
          {items.map((st) => (
            <div key={st.id} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#111827] dark:text-white">
                  {formatNum(st.amount, 2)} · كل {st.intervalDays} يوم
                </p>
                <p className="text-xs text-[#6B7280]">
                  {st.note || 'تحويل تلقائي'} · {new Date(st.nextRunAt).toLocaleDateString('ar-SA')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeScheduled(st.id)}
                aria-label="حذف التحويل المجدول"
                className="p-2 rounded-full bg-red-50 dark:bg-red-500/10 text-red-500"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <BottomSheet open={open} onClose={() => setOpen(false)} title="جدولة تحويل جديد">
        <form onSubmit={createScheduled} className="space-y-3.5">
          <input
            type="text"
            required
            value={recipientIdentifier}
            onChange={(e) => setRecipientIdentifier(e.target.value)}
            placeholder="معرف المستلم أو اسم المستخدم"
            className="gc-input"
          />
          <select value={coinId} onChange={(e) => setCoinId(Number(e.target.value))} className="gc-input">
            {coins.map((c) => (
              <option key={c.id} value={c.id}>
                {c.symbol} - {c.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            step="any"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="المبلغ"
            className="gc-input font-mono-num"
          />
          <select
            value={intervalDays}
            onChange={(e) => setIntervalDays(e.target.value)}
            className="gc-input"
          >
            <option value="1">يومياً</option>
            <option value="7">أسبوعياً</option>
            <option value="30">شهرياً</option>
          </select>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="ملاحظة (اختياري)"
            className="gc-input"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            حفظ الجدولة
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const MerchantPayView: React.FC = () => {
  const { apiFetch, pushToast, openMerchantReceipt } = useApp();

  const [data, setData] = useState<any>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [amountGco, setAmountGco] = useState('');
  const [description, setDescription] = useState('');
  const [lookupCode, setLookupCode] = useState('');

  const load = useCallback(() => {
    apiFetch('/api/merchant-pay')
      .then(setData)
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/merchant-pay', {
        method: 'POST',
        body: JSON.stringify({ amountGco, description }),
      });
      pushToast('تم إنشاء رابط الدفع التجاري', undefined, 'success');
      setCreateOpen(false);
      setAmountGco('');
      setDescription('');
      load();
    } catch (err: any) {
      pushToast('خطأ في إنشاء الفاتورة', err.message, 'error');
    }
  };

  const cancelRequest = async (id: number) => {
    await apiFetch(`/api/merchant-pay/${id}/cancel`, { method: 'POST' });
    load();
  };

  const stats = data?.stats || { paidCount: 0, openCount: 0, totalReceivedGco: '0' };
  const requests: any[] = data?.requests || [];

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="الدفع التجاري"
        subtitle="روابط تحصيل وفواتير GCO الفورية"
        action={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>طلب</span>
          </button>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <div className="gc-card p-3.5 text-center">
          <p className="text-[11px] text-[#6B7280]">المدفوعة</p>
          <p className="font-mono-num text-lg font-extrabold text-[#10B981] mt-0.5">
            {stats.paidCount}
          </p>
        </div>
        <div className="gc-card p-3.5 text-center">
          <p className="text-[11px] text-[#6B7280]">المفتوحة</p>
          <p className="font-mono-num text-lg font-extrabold text-[#9A7209] mt-0.5">
            {stats.openCount}
          </p>
        </div>
        <div className="gc-card p-3.5 text-center">
          <p className="text-[11px] text-[#6B7280]">المستلم GCO</p>
          <p className="font-mono-num text-lg font-extrabold text-[#111827] dark:text-white mt-0.5">
            {formatNum(stats.totalReceivedGco, 2)}
          </p>
        </div>
      </div>

      <div className="gc-card p-4 flex items-center gap-2">
        <input
          type="text"
          value={lookupCode}
          onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
          placeholder="أدخل رمز طلب الدفع..."
          className="gc-input font-mono-num flex-1"
        />
        <button
          type="button"
          disabled={!lookupCode.trim()}
          onClick={() => openMerchantReceipt(lookupCode.trim())}
          className="min-h-[48px] px-4 gc-btn-gold text-xs shrink-0"
        >
          فتح الفاتورة
        </button>
      </div>

      {requests.length === 0 ? (
        <EmptyStateCard
          icon={<Store className="w-7 h-7" />}
          title="لا توجد طلبات دفع تجارية"
          description="أنشئ طلب دفع وشارك الرابط مع عملائك."
        />
      ) : (
        <div className="space-y-3">
          {requests.map((r) => {
            const shareUrl = `${window.location.origin}/?pay=${r.requestCode}`;
            return (
              <div key={r.id} className="gc-card p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-extrabold text-[#111827] dark:text-white">
                      {r.description}
                    </p>
                    <p className="font-mono-num text-xs text-[#6B7280]">
                      {r.requestCode} · {translateStatusAr(r.status)}
                    </p>
                  </div>
                  <span className="font-mono-num text-base font-extrabold text-[#9A7209]">
                    {formatNum(r.amountGco, 2)} GCO
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(shareUrl);
                      pushToast('تم نسخ رابط الدفع', r.requestCode, 'success');
                    }}
                    className="min-h-[36px] px-3 rounded-full bg-[#F1F3F5] dark:bg-slate-800 text-xs font-bold flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ الرابط</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openMerchantReceipt(r.requestCode)}
                    className="min-h-[36px] px-3 rounded-full bg-[#F5EFE0] text-[#9A7209] text-xs font-bold flex items-center gap-1"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>معاينة</span>
                  </button>
                  {r.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => cancelRequest(r.id)}
                      className="min-h-[36px] px-3 rounded-full bg-red-50 text-red-500 text-xs font-bold"
                    >
                      إلغاء
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <BottomSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="طلب دفع تجاري جديد"
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <input
            type="number"
            step="any"
            required
            value={amountGco}
            onChange={(e) => setAmountGco(e.target.value)}
            placeholder="المبلغ المطلوب (GCO)"
            className="gc-input font-mono-num"
          />
          <input
            type="text"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="وصف الطلب أو الفاتورة"
            className="gc-input"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            إنشاء رابط الدفع
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const MerchantReceiptView: React.FC = () => {
  const { merchantPayCode, apiFetch, pushToast, navigateMore } = useApp();

  const [info, setInfo] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    if (!merchantPayCode) return;
    apiFetch(`/api/merchant-pay/${encodeURIComponent(merchantPayCode)}`)
      .then((res) => {
        setInfo(res);
        setError(null);
      })
      .catch((err) => setError(err.message));
  }, [merchantPayCode, apiFetch]);

  const payNow = async () => {
    setPaying(true);
    try {
      const res = await apiFetch(`/api/merchant-pay/${encodeURIComponent(merchantPayCode)}/pay`, {
        method: 'POST',
      });
      pushToast('تم الدفع بنجاح', res.request.requestCode, 'success');
      setInfo((prev: any) => ({ ...prev, request: res.request }));
    } catch (err: any) {
      pushToast('فشل الدفع', err.message, 'error');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="space-y-5 max-w-md mx-auto">
      <SubPageHeader
        title="طلب دفع GCO"
        subtitle={merchantPayCode}
        onBack={() => navigateMore('merchant_pay')}
      />

      {error ? (
        <div className="gc-card p-6 text-center text-sm text-red-500 font-bold">{error}</div>
      ) : !info ? (
        <div className="gc-card p-6 text-center text-xs text-[#6B7280]">جاري تحميل الفاتورة...</div>
      ) : (
        <div className="gc-hero-pastel p-6 space-y-5 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#F5EFE0] text-[#9A7209] flex items-center justify-center mx-auto">
            <Store className="w-7 h-7" />
          </div>
          <div>
            <p className="text-xs text-[#6B7280]">التاجر: @{info.merchantUsername}</p>
            <h2 className="text-lg font-extrabold text-[#111827] dark:text-white mt-1">
              {info.request.description}
            </h2>
            <p className="font-mono-num text-4xl font-extrabold text-[#9A7209] mt-3">
              {formatNum(info.request.amountGco, 2)} GCO
            </p>
          </div>

          {info.request.status === 'paid' ? (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-[#10B981] text-xs font-extrabold flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>تم سداد هذا الطلب بالكامل</span>
            </div>
          ) : info.isOwnRequest ? (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/15 text-[#9A7209] text-xs font-bold">
              هذا طلبك — لا يمكنك دفعه لنفسك
            </div>
          ) : (
            <button
              type="button"
              disabled={paying || info.request.status !== 'open'}
              onClick={payNow}
              className="w-full min-h-[50px] gc-btn-gold text-sm"
            >
              {paying ? 'جاري الدفع...' : 'تأكيد ودفع GCO'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
