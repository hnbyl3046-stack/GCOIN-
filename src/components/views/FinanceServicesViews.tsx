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
  VerifiedBadge,
} from '../ui/PagePrimitives.tsx';

export const TransferView: React.FC = () => {
  const { lang, apiFetch, pushToast, navigateMore } = useApp();
  const isAr = lang === 'ar';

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
      pushToast(isAr ? 'تم تنفيذ التحويل بنجاح' : 'Transfer completed', undefined, 'success');
      setReviewOpen(false);
      setAmount('');
      setRecipientIdentifier('');
      setNote('');
      navigateMore('transactions');
    } catch (err: any) {
      pushToast(isAr ? 'فشل التحويل' : 'Transfer failed', err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 max-w-xl mx-auto">
      <SubPageHeader
        title={isAr ? 'تحويل' : 'Transfer'}
        subtitle={isAr ? 'إرسال فوري عبر اسم المستخدم أو المعرّف' : 'Instant peer transfer'}
      />

      <div className="gc-card p-5 space-y-5">
        {/* Coin selector */}
        <div>
          <label className="block text-xs font-bold text-[#6B7280] mb-2">
            {isAr ? 'العملة' : 'Coin'}
          </label>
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

        {/* Amount + Max button */}
        <div>
          <label className="block text-xs font-bold text-[#6B7280] mb-2">
            {isAr ? 'المبلغ' : 'Amount'}
          </label>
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
              {isAr ? 'الأقصى' : 'MAX'}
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

        {/* Recipient Identifier + Search Button */}
        <div>
          <label className="block text-xs font-bold text-[#6B7280] mb-2">
            {isAr ? 'معرف المستلم' : 'Recipient ID / Username'}
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={isAr ? 'بحث عن مستخدم' : 'Search user'}
              className="w-12 h-12 rounded-2xl bg-[#F1F3F5] dark:bg-slate-800 flex items-center justify-center text-[#111827] dark:text-white shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>
            <input
              type="text"
              value={recipientIdentifier}
              onChange={(e) => setRecipientIdentifier(e.target.value)}
              placeholder={isAr ? 'مثال: ahmed12 أو GC-...' : 'e.g. ahmed12 or GC-...'}
              className="gc-input flex-1"
            />
          </div>
          <p className="text-[11px] text-[#6B7280] mt-1.5">
            {isAr ? 'ابحث بالمعرف الداخلي أو رقم الحساب' : 'Search by username or account UID'}
          </p>
        </div>

        {/* Fee & Balance Box */}
        <div className="p-4 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-[#6B7280]">{isAr ? 'رسوم التحويل' : 'Transfer Fee'}</span>
            <span className="font-mono-num font-extrabold text-[#111827] dark:text-white">
              0.5 GCO
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#6B7280]">{isAr ? 'رصيدك من GCO' : 'Your GCO Balance'}</span>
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
          <span>{isAr ? 'مراجعة التحويل' : 'Review Transfer'}</span>
        </button>
      </div>

      {/* Review Sheet */}
      <BottomSheet
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title={isAr ? 'تأكيد التحويل' : 'Confirm Transfer'}
      >
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-[#F8F9FB] dark:bg-slate-900 space-y-2.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[#6B7280]">{isAr ? 'المستلم' : 'Recipient'}</span>
              <span className="font-bold text-[#111827] dark:text-white">{recipientIdentifier}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">{isAr ? 'المبلغ' : 'Amount'}</span>
              <span className="font-mono-num font-extrabold text-[#111827] dark:text-white">
                {amount} {selectedCoin?.symbol}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B7280]">{isAr ? 'رسوم المنصة' : 'Fee'}</span>
              <span className="font-mono-num font-bold text-[#9A7209]">0.5 GCO</span>
            </div>
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={isAr ? 'ملاحظة (اختياري)' : 'Note (optional)'}
            className="gc-input"
          />

          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className="w-full min-h-[48px] gc-btn-gold text-sm"
          >
            {submitting ? (isAr ? 'جاري التنفيذ...' : 'Sending...') : isAr ? 'إرسال الآن' : 'Send Now'}
          </button>
        </div>
      </BottomSheet>

      {/* Search User Sheet */}
      <BottomSheet
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title={isAr ? 'اختر المستلم' : 'Select Recipient'}
      >
        <div className="space-y-3">
          <input
            type="text"
            value={userQuery}
            onChange={(e) => setUserQuery(e.target.value)}
            placeholder={isAr ? 'اكتب اسم المستخدم أو المعرف...' : 'Type username or UID...'}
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
  const { lang, apiFetch, pushToast } = useApp();
  const isAr = lang === 'ar';

  const [type, setType] = useState<'deposit' | 'withdrawal'>('deposit');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Zain Cash');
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
      pushToast(
        isAr ? 'تم إرسال الطلب للمراجعة بنجاح' : 'Request submitted for review',
        undefined,
        'success'
      );
      setAmount('');
      setPaymentDetails('');
      setProofReference('');
      load();
    } catch (err: any) {
      pushToast(isAr ? 'خطأ' : 'Error', err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <SubPageHeader
        title={isAr ? 'إيداع وسحب GCO' : 'Deposit & Withdraw GCO'}
        subtitle={isAr ? 'شحن أو سحب الرصيد المرتبط بالدولار (1 GCO = 1 USD)' : '1 GCO = 1 USD'}
      />

      <div className="gc-pill-track grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => setType('deposit')}
          className={`min-h-[42px] text-xs ${type === 'deposit' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          {isAr ? 'إيداع GCO' : 'Deposit GCO'}
        </button>
        <button
          type="button"
          onClick={() => setType('withdrawal')}
          className={`min-h-[42px] text-xs ${type === 'withdrawal' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          {isAr ? 'سحب GCO' : 'Withdraw GCO'}
        </button>
      </div>

      <form onSubmit={handleSubmit} className="gc-card p-5 space-y-4">
        <div>
          <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
            {isAr ? 'المبلغ (GCO / USD)' : 'Amount (GCO / USD)'}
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
          <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
            {isAr ? 'وسيلة الدفع' : 'Payment Method'}
          </label>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="gc-input"
          >
            <option value="Zain Cash">Zain Cash</option>
            <option value="Asia Hawala">Asia Hawala</option>
            <option value="FIB">First Iraqi Bank (FIB)</option>
            <option value="Bank Transfer">{isAr ? 'تحويل بنكي' : 'Bank Transfer'}</option>
            <option value="USDT TRC20">USDT TRC20</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
            {type === 'deposit'
              ? isAr ? 'رقم المحفظة / الحساب المرسِل' : 'Sender Account / Phone'
              : isAr ? 'رقم المحفظة / الحساب المستلِم' : 'Destination Account'}
          </label>
          <input
            type="text"
            required
            value={paymentDetails}
            onChange={(e) => setPaymentDetails(e.target.value)}
            placeholder={isAr ? 'مثال: 0770...' : 'Account details'}
            className="gc-input"
          />
        </div>

        {type === 'deposit' && (
          <div>
            <label className="block text-xs font-bold text-[#6B7280] mb-1.5">
              {isAr ? 'رقم المرجع / الإيصال' : 'Receipt / Proof Reference'}
            </label>
            <input
              type="text"
              value={proofReference}
              onChange={(e) => setProofReference(e.target.value)}
              placeholder="REF-..."
              className="gc-input font-mono-num"
            />
          </div>
        )}

        <button type="submit" disabled={submitting} className="w-full min-h-[48px] gc-btn-gold text-sm">
          {submitting
            ? isAr ? 'جاري الإرسال...' : 'Submitting...'
            : type === 'deposit'
            ? isAr ? 'إرسال طلب الإيداع' : 'Submit Deposit'
            : isAr ? 'إرسال طلب السحب' : 'Submit Withdrawal'}
        </button>
      </form>

      <div className="gc-card p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
          {isAr ? 'سجل الطلبات' : 'Request History'}
        </h3>
        {requests.length === 0 ? (
          <p className="text-xs text-[#6B7280]">{isAr ? 'لا توجد طلبات بعد.' : 'No requests yet.'}</p>
        ) : (
          <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
            {requests.map((r) => (
              <div key={r.id} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-[#111827] dark:text-white">
                    {r.kind === 'deposit' ? (isAr ? 'إيداع' : 'Deposit') : isAr ? 'سحب' : 'Withdraw'} ·{' '}
                    <span className="font-mono-num">{formatNum(r.amountGco, 2)} GCO</span>
                  </p>
                  <p className="text-[#6B7280] mt-0.5">
                    {r.method} · {r.accountDetails}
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
                  {r.status}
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
  const { lang, apiFetch, wsTick } = useApp();
  const isAr = lang === 'ar';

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

  // Group by date
  const grouped = filtered.reduce<Record<string, any[]>>((acc, row) => {
    const d = new Date(row.entry.createdAt).toLocaleDateString(isAr ? 'ar-EG' : 'en-US', {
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
        title={isAr ? 'سجل المعاملات' : 'Transaction History'}
        subtitle={`${filtered.length} ${isAr ? 'حركة' : 'entries'}`}
      />

      <div className="gc-pill-track grid grid-cols-4 gap-1">
        {[
          { id: 'all', ar: 'الكل', en: 'All' },
          { id: 'in', ar: 'وارد', en: 'In' },
          { id: 'out', ar: 'صادر', en: 'Out' },
          { id: 'fees', ar: 'رسوم', en: 'Fees' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id as any)}
            className={`min-h-[38px] text-xs ${filter === f.id ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
          >
            {isAr ? f.ar : f.en}
          </button>
        ))}
      </div>

      {/* 2 Summary Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="gc-card p-4">
          <p className="text-xs text-[#6B7280]">{isAr ? 'إجمالي الوارد' : 'Total Inflow'}</p>
          <p className="font-mono-num text-xl font-extrabold text-[#10B981] mt-1">
            {formatNum(totalIn, 2)}
          </p>
        </div>
        <div className="gc-card p-4">
          <p className="text-xs text-[#6B7280]">{isAr ? 'إجمالي الصادر' : 'Total Outflow'}</p>
          <p className="font-mono-num text-xl font-extrabold text-[#9A7209] mt-1">
            {formatNum(totalOut, 2)}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="gc-card p-6 text-center text-xs text-[#6B7280]">
          {isAr ? 'جاري التحميل...' : 'Loading...'}
        </div>
      ) : Object.keys(grouped).length === 0 ? (
        <EmptyStateCard
          icon={<Wallet className="w-7 h-7" />}
          title={isAr ? 'لا توجد معاملات مطابقة' : 'No matching entries'}
        />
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
                            {formatTimeAgo(row.entry.createdAt, lang)} · {row.tx.txRef}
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
  const { lang, apiFetch, pushToast } = useApp();
  const isAr = lang === 'ar';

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
      pushToast(isAr ? 'تمت إضافة الحركة' : 'Entry added', undefined, 'success');
      setEntryOpen(false);
      setAmountGco('');
      setNote('');
      load();
    } catch (err: any) {
      pushToast(isAr ? 'خطأ' : 'Error', err.message, 'error');
    }
  };

  const addLimit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/budget/limits', {
        method: 'POST',
        body: JSON.stringify({ category: limitCategory, limitGco, monthKey }),
      });
      pushToast(isAr ? 'تم حفظ حد الإنفاق الشهري' : 'Spending limit saved', undefined, 'success');
      setLimitOpen(false);
      setLimitGco('');
      load();
    } catch (err: any) {
      pushToast(isAr ? 'خطأ' : 'Error', err.message, 'error');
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
        title={isAr ? 'الميزانية الشخصية' : 'Personal Budget'}
        subtitle={isAr ? 'تتبع الدخل والمصروفات وحدود الإنفاق' : 'Income, expenses & limits'}
        action={
          <button
            type="button"
            onClick={() => setEntryOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'حركة' : 'Entry'}</span>
          </button>
        }
      />

      {/* Month Navigator */}
      <div className="flex items-center justify-between gc-card px-4 py-3">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          className="w-9 h-9 rounded-full bg-[#F1F3F5] dark:bg-slate-800 flex items-center justify-center"
        >
          {isAr ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
        <span className="font-mono-num text-sm font-extrabold text-[#111827] dark:text-white">
          {monthKey}
        </span>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          className="w-9 h-9 rounded-full bg-[#F1F3F5] dark:bg-slate-800 flex items-center justify-center"
        >
          {isAr ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>
      </div>

      {/* Pastel Net Card */}
      <div className="gc-hero-pastel p-5 space-y-4">
        <div>
          <p className="text-xs text-[#6B7280]">{isAr ? 'صافي الشهر' : 'Monthly Net'}</p>
          <p className="font-mono-num text-3xl font-extrabold text-[#111827] dark:text-white mt-1">
            {formatNum(summary.netGco, 2)} GCO
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#ECEEF2] dark:border-slate-800">
          <div>
            <p className="text-[#6B7280]">{isAr ? 'الإيرادات' : 'Income'}</p>
            <p className="font-mono-num font-extrabold text-[#10B981] mt-0.5">
              +{formatNum(summary.incomeGco, 2)} GCO
            </p>
          </div>
          <div>
            <p className="text-[#6B7280]">{isAr ? 'المصروفات' : 'Expenses'}</p>
            <p className="font-mono-num font-extrabold text-red-500 mt-0.5">
              -{formatNum(summary.expenseGco, 2)} GCO
            </p>
          </div>
        </div>
      </div>

      {/* Spending Limits */}
      <div className="gc-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
            {isAr ? 'حدود الإنفاق' : 'Spending Limits'}
          </h3>
          <button
            type="button"
            onClick={() => setLimitOpen(true)}
            className="text-xs font-bold text-[#9A7209] hover:underline"
          >
            {isAr ? '+ إضافة حد' : '+ Add Limit'}
          </button>
        </div>
        {limits.length === 0 ? (
          <p className="text-xs text-[#6B7280]">
            {isAr ? 'لم يتم تحديد سقوف إنفاق لهذا الشهر بعد.' : 'No monthly limits set yet.'}
          </p>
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

      {/* Filter & Entries */}
      <div className="gc-pill-track grid grid-cols-3 gap-1">
        {[
          { id: 'all', ar: 'الكل', en: 'All' },
          { id: 'expense', ar: 'مصروف', en: 'Expense' },
          { id: 'income', ar: 'إيراد', en: 'Income' },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id as any)}
            className={`min-h-[38px] text-xs ${filter === f.id ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
          >
            {isAr ? f.ar : f.en}
          </button>
        ))}
      </div>

      {entries.length === 0 ? (
        <EmptyStateCard
          icon={<PiggyBank className="w-7 h-7" />}
          title={isAr ? 'لا توجد حركات مسجلة' : 'No budget entries yet'}
        />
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
                  className="text-slate-400 hover:text-red-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Entry Sheet */}
      <BottomSheet
        open={entryOpen}
        onClose={() => setEntryOpen(false)}
        title={isAr ? 'إضافة حركة ميزانية' : 'Add Budget Entry'}
      >
        <form onSubmit={addEntry} className="space-y-3.5">
          <div className="gc-pill-track grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setEntryType('expense')}
              className={`min-h-[38px] text-xs ${entryType === 'expense' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
            >
              {isAr ? 'مصروف' : 'Expense'}
            </button>
            <button
              type="button"
              onClick={() => setEntryType('income')}
              className={`min-h-[38px] text-xs ${entryType === 'income' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
            >
              {isAr ? 'إيراد' : 'Income'}
            </button>
          </div>
          <input
            type="text"
            required
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder={isAr ? 'الفئة' : 'Category'}
            className="gc-input"
          />
          <input
            type="number"
            step="any"
            required
            value={amountGco}
            onChange={(e) => setAmountGco(e.target.value)}
            placeholder={isAr ? 'المبلغ GCO' : 'Amount GCO'}
            className="gc-input font-mono-num"
          />
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={isAr ? 'ملاحظة (اختياري)' : 'Note'}
            className="gc-input"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            {isAr ? 'حفظ' : 'Save'}
          </button>
        </form>
      </BottomSheet>

      {/* Add Limit Sheet */}
      <BottomSheet
        open={limitOpen}
        onClose={() => setLimitOpen(false)}
        title={isAr ? 'تحديد سقف إنفاق شهري' : 'Set Monthly Limit'}
      >
        <form onSubmit={addLimit} className="space-y-3.5">
          <input
            type="text"
            required
            value={limitCategory}
            onChange={(e) => setLimitCategory(e.target.value)}
            placeholder={isAr ? 'الفئة' : 'Category'}
            className="gc-input"
          />
          <input
            type="number"
            step="any"
            required
            value={limitGco}
            onChange={(e) => setLimitGco(e.target.value)}
            placeholder={isAr ? 'الحد الأقصى GCO' : 'Limit GCO'}
            className="gc-input font-mono-num"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            {isAr ? 'حفظ الحد' : 'Save Limit'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const PortfolioAnalysisView: React.FC = () => {
  const { lang, apiFetch, navigateMore } = useApp();
  const isAr = lang === 'ar';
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
        title={isAr ? 'تحليل المحفظة' : 'Portfolio Analysis'}
        subtitle={isAr ? 'الأرباح المحققة وغير المحققة وتوزيع الأصول' : 'P&L and asset breakdown'}
        action={
          <button
            type="button"
            onClick={load}
            className="w-10 h-10 rounded-full bg-[#F1F3F5] dark:bg-slate-800 flex items-center justify-center"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        }
      />

      <div className="gc-hero-pastel p-6 space-y-4">
        <div>
          <p className="text-xs text-[#6B7280]">{isAr ? 'إجمالي قيمة المحفظة' : 'Total Portfolio Value'}</p>
          <p className="font-mono-num text-3xl font-extrabold text-[#111827] dark:text-white mt-1">
            ${formatNum(data?.totalUsd || 0, 2)}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#ECEEF2] dark:border-slate-800 text-xs">
          <div>
            <p className="text-[#6B7280]">{isAr ? 'ربح محقق' : 'Realized P&L'}</p>
            <p className="font-mono-num font-extrabold text-[#10B981] mt-0.5">
              {formatNum(data?.realizedProfitGco || 0, 2)} GCO
            </p>
          </div>
          <div>
            <p className="text-[#6B7280]">{isAr ? 'ربح غير محقق' : 'Unrealized P&L'}</p>
            <p className="font-mono-num font-extrabold text-[#9A7209] mt-0.5">
              {formatNum(data?.unrealizedProfitGco || 0, 2)} GCO
            </p>
          </div>
        </div>
      </div>

      <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800">
        {(data?.assets || []).length === 0 ? (
          <div className="p-6 text-center text-xs text-[#6B7280]">
            {isAr ? 'لا توجد أصول برصيد حالياً.' : 'No positive asset balances.'}
          </div>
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
  const { lang, apiFetch, pushToast } = useApp();
  const isAr = lang === 'ar';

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
      pushToast(isAr ? 'تمت جدولة التحويل' : 'Scheduled transfer created', undefined, 'success');
      setOpen(false);
      setRecipientIdentifier('');
      setAmount('');
      setNote('');
      load();
    } catch (err: any) {
      pushToast(isAr ? 'خطأ' : 'Error', err.message, 'error');
    }
  };

  const removeScheduled = async (id: number) => {
    await apiFetch(`/api/scheduled-transfers/${id}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title={isAr ? 'التحويلات المجدولة' : 'Scheduled Transfers'}
        subtitle={isAr ? 'إرسال دفعات متكررة تلقائياً' : 'Automated recurring transfers'}
        action={
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'جديد' : 'New'}</span>
          </button>
        }
      />

      <div className="gc-card p-4 text-xs text-[#6B7280] dark:text-slate-300">
        {isAr
          ? 'يتم تنفيذ التحويلات المجدولة تلقائياً عبر المهام الخلفية للخادم وفق التكرار المحدد.'
          : 'Scheduled transfers are automatically executed by the server scheduler.'}
      </div>

      {items.length === 0 ? (
        <EmptyStateCard
          icon={<CalendarClock className="w-7 h-7" />}
          title={isAr ? 'لا توجد تحويلات مجدولة' : 'No scheduled transfers'}
        />
      ) : (
        <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800">
          {items.map((st) => (
            <div key={st.id} className="p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#111827] dark:text-white">
                  {formatNum(st.amount, 2)} · {isAr ? `كل ${st.intervalDays} يوم` : `Every ${st.intervalDays}d`}
                </p>
                <p className="text-xs text-[#6B7280]">
                  {st.note || (isAr ? 'تحويل تلقائي' : 'Auto transfer')} ·{' '}
                  {new Date(st.nextRunAt).toLocaleDateString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeScheduled(st.id)}
                className="p-2 rounded-full bg-red-50 dark:bg-red-500/10 text-red-500"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title={isAr ? 'جدولة تحويل جديد' : 'New Scheduled Transfer'}
      >
        <form onSubmit={createScheduled} className="space-y-3.5">
          <input
            type="text"
            required
            value={recipientIdentifier}
            onChange={(e) => setRecipientIdentifier(e.target.value)}
            placeholder={isAr ? 'معرف المستلم أو اسم المستخدم' : 'Recipient username or UID'}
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
            placeholder={isAr ? 'المبلغ' : 'Amount'}
            className="gc-input font-mono-num"
          />
          <select
            value={intervalDays}
            onChange={(e) => setIntervalDays(e.target.value)}
            className="gc-input"
          >
            <option value="1">{isAr ? 'يومياً' : 'Daily'}</option>
            <option value="7">{isAr ? 'أسبوعياً' : 'Weekly'}</option>
            <option value="30">{isAr ? 'شهرياً' : 'Monthly'}</option>
          </select>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={isAr ? 'ملاحظة (اختياري)' : 'Note'}
            className="gc-input"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            {isAr ? 'حفظ الجدولة' : 'Schedule'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const MerchantPayView: React.FC = () => {
  const { lang, apiFetch, pushToast, openMerchantReceipt } = useApp();
  const isAr = lang === 'ar';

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
      pushToast(isAr ? 'تم إنشاء رابط الدفع التجاري' : 'Payment request created', undefined, 'success');
      setCreateOpen(false);
      setAmountGco('');
      setDescription('');
      load();
    } catch (err: any) {
      pushToast(isAr ? 'خطأ' : 'Error', err.message, 'error');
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
        title={isAr ? 'الدفع التجاري' : 'Merchant Pay'}
        subtitle={isAr ? 'روابط تحصيل وفواتير GCO الفورية' : 'Instant GCO payment requests'}
        action={
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isAr ? 'طلب' : 'Request'}</span>
          </button>
        }
      />

      {/* 3 Stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="gc-card p-3.5 text-center">
          <p className="text-[11px] text-[#6B7280]">{isAr ? 'المدفوعة' : 'Paid'}</p>
          <p className="font-mono-num text-lg font-extrabold text-[#10B981] mt-0.5">
            {stats.paidCount}
          </p>
        </div>
        <div className="gc-card p-3.5 text-center">
          <p className="text-[11px] text-[#6B7280]">{isAr ? 'المفتوحة' : 'Open'}</p>
          <p className="font-mono-num text-lg font-extrabold text-[#9A7209] mt-0.5">
            {stats.openCount}
          </p>
        </div>
        <div className="gc-card p-3.5 text-center">
          <p className="text-[11px] text-[#6B7280]">{isAr ? 'المستلم GCO' : 'Received'}</p>
          <p className="font-mono-num text-lg font-extrabold text-[#111827] dark:text-white mt-0.5">
            {formatNum(stats.totalReceivedGco, 2)}
          </p>
        </div>
      </div>

      {/* Pay an existing code */}
      <div className="gc-card p-4 flex items-center gap-2">
        <input
          type="text"
          value={lookupCode}
          onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
          placeholder={isAr ? 'أدخل رمز طلب الدفع (PAY-...)' : 'Enter payment code (PAY-...)'}
          className="gc-input font-mono-num flex-1"
        />
        <button
          type="button"
          disabled={!lookupCode.trim()}
          onClick={() => openMerchantReceipt(lookupCode.trim())}
          className="min-h-[48px] px-4 gc-btn-gold text-xs shrink-0"
        >
          {isAr ? 'فتح الفاتورة' : 'Open'}
        </button>
      </div>

      {requests.length === 0 ? (
        <EmptyStateCard
          icon={<Store className="w-7 h-7" />}
          title={isAr ? 'لا توجد طلبات دفع تجارية' : 'No payment requests'}
          description={isAr ? 'أنشئ طلب دفع وشارك الرابط مع عملائك.' : 'Create a request to receive GCO.'}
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
                      {r.requestCode} · {r.status}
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
                      pushToast(isAr ? 'تم نسخ رابط الدفع' : 'Link copied', r.requestCode, 'success');
                    }}
                    className="min-h-[36px] px-3 rounded-full bg-[#F1F3F5] dark:bg-slate-800 text-xs font-bold flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{isAr ? 'نسخ الرابط' : 'Copy Link'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openMerchantReceipt(r.requestCode)}
                    className="min-h-[36px] px-3 rounded-full bg-[#F5EFE0] text-[#9A7209] text-xs font-bold flex items-center gap-1"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>{isAr ? 'معاينة' : 'Preview'}</span>
                  </button>
                  {r.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => cancelRequest(r.id)}
                      className="min-h-[36px] px-3 rounded-full bg-red-50 text-red-500 text-xs font-bold"
                    >
                      {isAr ? 'إلغاء' : 'Cancel'}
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
        title={isAr ? 'طلب دفع تجاري جديد' : 'New Merchant Request'}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <input
            type="number"
            step="any"
            required
            value={amountGco}
            onChange={(e) => setAmountGco(e.target.value)}
            placeholder={isAr ? 'المبلغ المطلوب (GCO)' : 'Amount (GCO)'}
            className="gc-input font-mono-num"
          />
          <input
            type="text"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={isAr ? 'وصف الطلب أو الفاتورة' : 'Invoice description'}
            className="gc-input"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            {isAr ? 'إنشاء رابط الدفع' : 'Create Payment Link'}
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const MerchantReceiptView: React.FC = () => {
  const { lang, merchantPayCode, apiFetch, pushToast, navigateMore } = useApp();
  const isAr = lang === 'ar';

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
      pushToast(isAr ? 'تم الدفع بنجاح' : 'Payment completed', res.request.requestCode, 'success');
      setInfo((prev: any) => ({ ...prev, request: res.request }));
    } catch (err: any) {
      pushToast(isAr ? 'فشل الدفع' : 'Payment failed', err.message, 'error');
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="space-y-5 max-w-md mx-auto">
      <SubPageHeader
        title={isAr ? 'طلب دفع GCO' : 'GCO Payment Request'}
        subtitle={merchantPayCode}
        onBack={() => navigateMore('merchant_pay')}
      />

      {error ? (
        <div className="gc-card p-6 text-center text-sm text-red-500 font-bold">{error}</div>
      ) : !info ? (
        <div className="gc-card p-6 text-center text-xs text-[#6B7280]">
          {isAr ? 'جاري تحميل الفاتورة...' : 'Loading invoice...'}
        </div>
      ) : (
        <div className="gc-hero-pastel p-6 space-y-5 text-center">
          <div className="w-14 h-14 rounded-2xl bg-[#F5EFE0] text-[#9A7209] flex items-center justify-center mx-auto">
            <Store className="w-7 h-7" />
          </div>
          <div>
            <p className="text-xs text-[#6B7280]">
              {isAr ? 'التاجر:' : 'Merchant:'} @{info.merchantUsername}
            </p>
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
              <span>{isAr ? 'تم سداد هذا الطلب بالكامل' : 'Invoice Paid'}</span>
            </div>
          ) : info.isOwnRequest ? (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-500/15 text-[#9A7209] text-xs font-bold">
              {isAr ? 'هذا طلبك — لا يمكنك دفعه لنفسك' : 'This is your own request'}
            </div>
          ) : (
            <button
              type="button"
              disabled={paying || info.request.status !== 'open'}
              onClick={payNow}
              className="w-full min-h-[50px] gc-btn-gold text-sm"
            >
              {paying
                ? isAr ? 'جاري الدفع...' : 'Paying...'
                : isAr ? 'تأكيد ودفع GCO' : 'Confirm & Pay GCO'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
