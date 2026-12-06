import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  Camera,
  CheckCircle2,
  Crown,
  Heart,
  LayoutGrid,
  LogOut,
  MessageCircle,
  Moon,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useApp } from '../../context/AppContext.tsx';
import {
  BottomSheet,
  CoinAvatar,
  DEFAULT_USER_AVATAR,
  EmptyStateCard,
  formatNum,
  formatTimeAgo,
  SubPageHeader,
  translateStatusAr,
  translateTierAr,
  VerifiedBadge,
} from '../ui/PagePrimitives.tsx';

export const CommunityView: React.FC = () => {
  const { apiFetch, pushToast } = useApp();

  const [tab, setTab] = useState<'feed' | 'users'>('feed');
  const [data, setData] = useState<any>({ posts: [], groups: [], directory: [], followingIds: [] });
  const [postOpen, setPostOpen] = useState(false);
  const [content, setContent] = useState('');
  const [coinTag, setCoinTag] = useState('');

  const load = useCallback(() => {
    apiFetch('/api/community')
      .then(setData)
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  const publishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/community/posts', {
        method: 'POST',
        body: JSON.stringify({ content, coinTag: coinTag || undefined }),
      });
      pushToast('تم نشر المنشور', undefined, 'success');
      setPostOpen(false);
      setContent('');
      setCoinTag('');
      load();
    } catch (err: any) {
      pushToast('تعذر النشر', err.message, 'error');
    }
  };

  const likePost = async (postId: number) => {
    await apiFetch(`/api/community/posts/${postId}/like`, { method: 'POST' });
    load();
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="المجتمع"
        subtitle="منشورات ونقاشات داخل المنصة"
        action={
          <button
            type="button"
            onClick={() => setPostOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Send className="w-3.5 h-3.5" />
            <span>منشور</span>
          </button>
        }
      />

      <div className="gc-pill-track grid grid-cols-2 gap-1">
        <button
          type="button"
          onClick={() => setTab('feed')}
          className={`min-h-[40px] text-xs ${tab === 'feed' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          الكل
        </button>
        <button
          type="button"
          onClick={() => setTab('users')}
          className={`min-h-[40px] text-xs ${tab === 'users' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          المستخدمون ({data.directory?.length || 0})
        </button>
      </div>

      {tab === 'feed' ? (
        data.posts.length === 0 ? (
          <EmptyStateCard
            icon={<MessageCircle className="w-7 h-7" />}
            title="لا توجد منشورات بعد"
            description="شارك أول منشور مع مجتمع محفظة جي كوين."
          />
        ) : (
          <div className="space-y-3">
            {data.posts.map((row: any) => (
              <div key={row.post.id} className="gc-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={row.authorAvatar || DEFAULT_USER_AVATAR}
                      alt={row.authorUsername}
                      className="w-9 h-9 rounded-full object-cover"
                    />
                    <div>
                      <div className="flex items-center gap-1">
                        <span className="font-extrabold text-sm text-[#111827] dark:text-white">
                          {row.authorDisplayName}
                        </span>
                        {row.authorVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                      </div>
                      <p className="text-[11px] text-[#6B7280]">
                        @{row.authorUsername} · {formatTimeAgo(row.post.createdAt)}
                      </p>
                    </div>
                  </div>
                  {row.post.coinTag && (
                    <span className="text-xs font-extrabold text-[#9A7209]">${row.post.coinTag}</span>
                  )}
                </div>

                <p className="text-sm text-[#111827] dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                  {row.post.content}
                </p>

                <div className="flex items-center gap-4 pt-1 text-xs text-[#6B7280]">
                  <button
                    type="button"
                    onClick={() => likePost(row.post.id)}
                    className="flex items-center gap-1 hover:text-red-500 font-bold"
                  >
                    <Heart className="w-4 h-4" />
                    <span>{row.post.likesCount}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800">
          {(data.directory || []).map((u: any) => (
            <div key={u.id} className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img
                  src={u.avatarUrl || DEFAULT_USER_AVATAR}
                  alt={u.username}
                  className="w-10 h-10 rounded-full object-cover"
                />
                <div>
                  <div className="flex items-center gap-1">
                    <span className="font-bold text-sm text-[#111827] dark:text-white">
                      {u.displayName}
                    </span>
                    {u.isVerified && <VerifiedBadge className="w-3.5 h-3.5" />}
                  </div>
                  <p className="text-xs font-mono-num text-[#6B7280]">@{u.username}</p>
                </div>
              </div>
              <span className="text-xs font-bold text-[#9A7209]">
                {translateTierAr(u.membershipTier)}
              </span>
            </div>
          ))}
        </div>
      )}

      <BottomSheet
        open={postOpen}
        onClose={() => setPostOpen(false)}
        title="منشور جديد"
      >
        <form onSubmit={publishPost} className="space-y-4">
          <textarea
            rows={4}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="ما الجديد؟"
            className="gc-input py-3.5"
          />
          <input
            type="text"
            value={coinTag}
            onChange={(e) => setCoinTag(e.target.value.toUpperCase())}
            placeholder="رمز عملة مرتبط (اختياري مثال: GCO)"
            className="gc-input font-mono-num"
          />
          <p className="text-[11px] text-[#6B7280] text-center">
            المنشور عام لجميع مستخدمي المنصة، والحذف متاح لك وحدك.
          </p>
          <button type="submit" disabled={!content.trim()} className="w-full min-h-[48px] gc-btn-gold text-sm">
            نشر
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const MembershipsView: React.FC = () => {
  const { apiFetch, pushToast, refreshUser } = useApp();

  const [billing, setBilling] = useState<'monthly' | 'annual'>('monthly');
  const [info, setInfo] = useState<any>(null);
  const [busyTier, setBusyTier] = useState<string | null>(null);

  const load = useCallback(() => {
    apiFetch('/api/memberships')
      .then(setInfo)
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  const upgrade = async (tier: string) => {
    setBusyTier(tier);
    try {
      await apiFetch('/api/memberships/upgrade', {
        method: 'POST',
        body: JSON.stringify({ tier, billing }),
      });
      pushToast(`تم الترقية إلى الباقة ${translateTierAr(tier)}`, undefined, 'success');
      await refreshUser();
      load();
    } catch (err: any) {
      pushToast('خطأ في الترقية', err.message, 'error');
    } finally {
      setBusyTier(null);
    }
  };

  const cancelMembership = async () => {
    await apiFetch('/api/memberships/cancel', { method: 'POST' });
    pushToast('تم إلغاء التجديد التلقائي', undefined, 'info');
    load();
  };

  const toggleAutoRenew = async () => {
    const next = !info?.autoRenew;
    await apiFetch('/api/memberships/auto-renew', {
      method: 'POST',
      body: JSON.stringify({ enabled: next }),
    });
    load();
  };

  const tiers = [
    { id: 'Free', labelAr: 'المجانية', monthly: 0, annual: 0, discount: '0%', descAr: 'الباقة الأساسية المجانية' },
    { id: 'Silver', labelAr: 'الفضية', monthly: 50, annual: 500, discount: '10%', descAr: 'خصم 10% على الرسوم وأولوية الدعم' },
    { id: 'Gold', labelAr: 'الذهبية', monthly: 120, annual: 1200, discount: '25%', descAr: 'خصم 25% على الرسوم وشارة ذهبية' },
    { id: 'Platinum', labelAr: 'البلاتينية', monthly: 300, annual: 3000, discount: '40%', descAr: 'خصم 40% وحدود أعلى للتداول والتحويل' },
    { id: 'VIP', labelAr: 'كبار الشخصيات', monthly: 800, annual: 8000, discount: '60%', descAr: 'خصم 60% ودعم خاص وخدمات النخبة' },
  ];

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="العضويات"
        subtitle={`خطتك الحالية: ${translateTierAr(info?.currentTier || 'Free')}`}
      />

      {info?.currentTier && info.currentTier !== 'Free' && (
        <div className="gc-hero-pastel p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-extrabold text-[#111827] dark:text-white">
              الباقة {translateTierAr(info.currentTier)} {info.membershipCancelled ? '(ملغاة)' : ''}
            </p>
            <p className="text-xs text-[#6B7280] mt-0.5">
              {info.expiresAt
                ? `تنتهي في: ${new Date(info.expiresAt).toLocaleDateString('ar-SA')}`
                : ''}
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={toggleAutoRenew}
              className="min-h-[38px] px-3.5 rounded-full bg-white dark:bg-slate-800 border border-[#ECEEF2] text-xs font-bold"
            >
              {info.autoRenew ? 'إيقاف التجديد' : 'تفعيل التجديد'}
            </button>
            {!info.membershipCancelled && (
              <button
                type="button"
                onClick={cancelMembership}
                className="min-h-[38px] px-3.5 rounded-full bg-red-50 text-red-600 text-xs font-bold"
              >
                إلغاء العضوية
              </button>
            )}
          </div>
        </div>
      )}

      <div className="gc-pill-track grid grid-cols-2 gap-1 max-w-xs mx-auto">
        <button
          type="button"
          onClick={() => setBilling('monthly')}
          className={`min-h-[38px] text-xs ${billing === 'monthly' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          شهري
        </button>
        <button
          type="button"
          onClick={() => setBilling('annual')}
          className={`min-h-[38px] text-xs ${billing === 'annual' ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
        >
          سنوي (وفر 17%)
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {tiers.map((tier) => {
          const isCurrent = (info?.currentTier || 'Free') === tier.id;
          const price = billing === 'monthly' ? tier.monthly : tier.annual;
          return (
            <div key={tier.id} className={`gc-card p-5 space-y-4 ${isCurrent ? 'border-[#9A7209]' : ''}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Crown className="w-5 h-5 text-[#9A7209]" />
                  <span className="font-extrabold text-base text-[#111827] dark:text-white">
                    {tier.labelAr}
                  </span>
                </div>
                <span className="text-xs font-bold text-[#10B981]">-{tier.discount}</span>
              </div>

              <p className="font-mono-num text-2xl font-extrabold text-[#111827] dark:text-white">
                {price} <span className="text-xs font-bold text-[#9A7209]">GCO / {billing === 'monthly' ? 'شهر' : 'سنة'}</span>
              </p>

              <p className="text-xs text-[#6B7280]">{tier.descAr}</p>

              {tier.id !== 'Free' && (
                <button
                  type="button"
                  disabled={isCurrent || busyTier === tier.id}
                  onClick={() => upgrade(tier.id)}
                  className="w-full min-h-[42px] gc-btn-gold text-xs"
                >
                  {isCurrent
                    ? 'باقتك الحالية'
                    : busyTier === tier.id
                    ? 'جاري الترقية...'
                    : `الترقية إلى ${tier.labelAr}`}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const MiniAppsView: React.FC = () => {
  const { apiFetch, pushToast } = useApp();

  const [apps, setApps] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [endpointUrl, setEndpointUrl] = useState('');

  const load = useCallback(() => {
    apiFetch('/api/mini-apps')
      .then((res) => setApps(res.apps || []))
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  const submitApp = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/mini-apps', {
        method: 'POST',
        body: JSON.stringify({ name, description, endpointUrl }),
      });
      pushToast('تم إرسال التطبيق للمراجعة', undefined, 'success');
      setOpen(false);
      setName('');
      setDescription('');
      setEndpointUrl('');
      load();
    } catch (err: any) {
      pushToast('خطأ', err.message, 'error');
    }
  };

  const installApp = async (id: number) => {
    await apiFetch(`/api/mini-apps/${id}/install`, { method: 'POST' });
    pushToast('تم التثبيت بنجاح', undefined, 'success');
    load();
  };

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="التطبيقات المصغرة"
        subtitle="متجر الخدمات والتطبيقات المرتبطة بالمنظومة"
        action={
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="gc-btn-gold px-4 py-2 text-xs flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة تطبيق</span>
          </button>
        }
      />

      {apps.length === 0 ? (
        <EmptyStateCard
          icon={<LayoutGrid className="w-7 h-7" />}
          title="لا توجد تطبيقات مصغرة بعد"
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {apps.map((row) => (
            <div key={row.app.id} className="gc-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <p className="font-extrabold text-sm text-[#111827] dark:text-white">{row.app.name}</p>
                <span className="text-xs font-bold text-[#9A7209]">{translateStatusAr(row.app.status)}</span>
              </div>
              <p className="text-xs text-[#6B7280]">{row.app.description}</p>
              <button
                type="button"
                onClick={() => installApp(row.app.id)}
                className="w-full min-h-[40px] gc-btn-gold-soft text-xs"
              >
                تثبيت ({row.app.installCount})
              </button>
            </div>
          ))}
        </div>
      )}

      <BottomSheet
        open={open}
        onClose={() => setOpen(false)}
        title="تسجيل تطبيق مصغر"
      >
        <form onSubmit={submitApp} className="space-y-3.5">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="اسم التطبيق"
            className="gc-input"
          />
          <input
            type="url"
            required
            value={endpointUrl}
            onChange={(e) => setEndpointUrl(e.target.value)}
            placeholder="رابط التطبيق (https://...)"
            className="gc-input"
          />
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="الوصف"
            className="gc-input py-3"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            إرسال للمراجعة
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const ProfileView: React.FC = () => {
  const { user, apiFetch, pushToast, refreshUser, navigateMore } = useApp();

  const [meData, setMeData] = useState<any>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [telegramHandle, setTelegramHandle] = useState(user?.telegramHandle || '');

  useEffect(() => {
    apiFetch('/api/auth/me')
      .then((res) => {
        setMeData(res);
        setDisplayName(res.user.displayName || '');
        setBio(res.user.bio || '');
        setTelegramHandle(res.user.telegramHandle || '');
      })
      .catch(() => {});
  }, [apiFetch]);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ displayName, bio, telegramHandle }),
      });
      await refreshUser();
      pushToast('تم تحديث الملف الشخصي', undefined, 'success');
      setEditOpen(false);
    } catch (err: any) {
      pushToast('خطأ', err.message, 'error');
    }
  };

  const createdCoins: any[] = meData?.createdCoins || [];

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="الملف الشخصي"
        action={
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="gc-btn-gold-soft px-4 py-2 text-xs"
          >
            تعديل
          </button>
        }
      />

      <div className="gc-hero-pastel p-6 flex flex-col items-center text-center space-y-2">
        <div className="relative">
          <img
            src={user?.avatarUrl || DEFAULT_USER_AVATAR}
            alt={user?.username}
            className="w-20 h-20 rounded-full object-cover border-2 border-white shadow"
          />
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            aria-label="تعديل الصورة"
            className="absolute bottom-0 end-0 w-7 h-7 rounded-full bg-[#9A7209] text-white flex items-center justify-center shadow"
          >
            <Camera className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <h2 className="text-lg font-extrabold text-[#111827] dark:text-white">
            {user?.displayName}
          </h2>
          {user?.isVerified && <VerifiedBadge />}
        </div>
        <p className="text-xs font-mono-num text-[#6B7280]">
          @{user?.username} · المعرّف: {user?.uid}
        </p>
        {user?.bio && <p className="text-xs text-[#6B7280] max-w-sm">{user.bio}</p>}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="gc-card p-3.5 text-center">
          <p className="text-[11px] text-[#6B7280]">العضوية</p>
          <p className="text-sm font-extrabold text-[#9A7209] mt-0.5">
            {translateTierAr(user?.membershipTier)}
          </p>
        </div>
        <div className="gc-card p-3.5 text-center">
          <p className="text-[11px] text-[#6B7280]">النقاط</p>
          <p className="font-mono-num text-sm font-extrabold text-[#111827] dark:text-white mt-0.5">
            {user?.loyaltyPoints ?? 0}
          </p>
        </div>
        <div className="gc-card p-3.5 text-center">
          <p className="text-[11px] text-[#6B7280]">عملاتي</p>
          <p className="font-mono-num text-sm font-extrabold text-[#111827] dark:text-white mt-0.5">
            {createdCoins.length}
          </p>
        </div>
      </div>

      <div className="gc-card p-5 space-y-2 text-xs">
        <div className="flex justify-between">
          <span className="text-[#6B7280]">البريد الإلكتروني</span>
          <span className="font-bold text-[#111827] dark:text-white">{user?.email || '-'}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#6B7280]">حساب تيليجرام</span>
          <span className="font-bold text-[#111827] dark:text-white">{user?.telegramHandle || '-'}</span>
        </div>
      </div>

      {createdCoins.length > 0 && (
        <div className="gc-card p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-[#111827] dark:text-white">
            عملاتي المُصدرة
          </h3>
          <div className="divide-y divide-[#ECEEF2] dark:divide-slate-800">
            {createdCoins.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => navigateMore('coin_detail', c.symbol)}
                className="w-full py-3 flex items-center justify-between text-start"
              >
                <div className="flex items-center gap-2.5">
                  <CoinAvatar symbol={c.symbol} logoUrl={c.logoUrl} size="sm" />
                  <div className="flex items-center gap-1">
                    <span className="font-bold text-sm text-[#111827] dark:text-white">
                      {c.symbol} · {c.name}
                    </span>
                    {(c.isVerified || c.isNative) && <VerifiedBadge className="w-3.5 h-3.5" />}
                  </div>
                </div>
                <span className="font-mono-num text-xs font-bold text-[#9A7209]">
                  {formatNum(c.priceGco, 4)} GCO
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <BottomSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="تعديل الملف الشخصي"
      >
        <form onSubmit={saveProfile} className="space-y-3.5">
          <input
            type="text"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="الاسم الظاهر"
            className="gc-input"
          />
          <input
            type="text"
            value={telegramHandle}
            onChange={(e) => setTelegramHandle(e.target.value)}
            placeholder="معرف تيليجرام (مثال: @username)"
            className="gc-input"
          />
          <textarea
            rows={2}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="نبذة عنك"
            className="gc-input py-3"
          />
          <button type="submit" className="w-full min-h-[48px] gc-btn-gold text-sm">
            حفظ التغييرات
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};

export const SettingsView: React.FC = () => {
  const {
    theme,
    toggleTheme,
    soundEnabled,
    toggleSound,
    testNotificationSound,
    navigateMore,
    logout,
  } = useApp();

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <SubPageHeader
        title="الإعدادات"
        subtitle="تخصيص المظهر وأصوات التنبيهات وتفضيلات الحساب"
      />

      <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800 overflow-hidden">
        <button
          type="button"
          onClick={toggleTheme}
          className="w-full p-4 flex items-center justify-between text-start hover:bg-[#F8F9FB] dark:hover:bg-slate-800/40"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F1F3F5] dark:bg-slate-800 flex items-center justify-center">
              {theme === 'dark' ? (
                <Moon className="w-4 h-4 text-amber-400" />
              ) : (
                <Sun className="w-4 h-4 text-[#9A7209]" />
              )}
            </div>
            <div>
              <p className="text-sm font-bold text-[#111827] dark:text-white">الوضع الداكن</p>
              <p className="text-xs text-[#6B7280]">
                {theme === 'dark' ? 'مفعّل' : 'الوضع الفاتح الافتراضي'}
              </p>
            </div>
          </div>
          <span
            className={`w-11 h-6 rounded-full p-0.5 transition flex items-center ${
              theme === 'dark' ? 'bg-[#9A7209] justify-end' : 'bg-slate-200 dark:bg-slate-700 justify-start'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-white shadow" />
          </span>
        </button>

        <div className="w-full p-4 flex items-center justify-between gap-3 hover:bg-[#F8F9FB] dark:hover:bg-slate-800/40">
          <button
            type="button"
            onClick={toggleSound}
            className="flex items-center gap-3 text-start flex-1 min-w-0"
          >
            <div className="w-9 h-9 rounded-xl bg-[#F1F3F5] dark:bg-slate-800 flex items-center justify-center shrink-0">
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-[#9A7209]" />
              ) : (
                <VolumeX className="w-4 h-4 text-[#6B7280]" />
              )}
            </div>
            <div>
              <p className="text-sm font-bold text-[#111827] dark:text-white">أصوات الإشعارات</p>
              <p className="text-xs text-[#6B7280]">
                {soundEnabled ? 'نغمة مالية هادئة عند الإشعارات والمعاملات' : 'الصوت متوقف حالياً'}
              </p>
            </div>
          </button>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={testNotificationSound}
              className="px-3 py-1.5 rounded-full bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-300 text-xs font-bold"
            >
              تجربة الصوت
            </button>
            <button
              type="button"
              onClick={toggleSound}
              aria-label="تبديل صوت الإشعارات"
              className={`w-11 h-6 rounded-full p-0.5 transition flex items-center ${
                soundEnabled ? 'bg-[#9A7209] justify-end' : 'bg-slate-200 dark:bg-slate-700 justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => navigateMore('security')}
          className="w-full p-4 flex items-center justify-between text-start hover:bg-[#F8F9FB] dark:hover:bg-slate-800/40"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F1F3F5] dark:bg-slate-800 flex items-center justify-center">
              <Shield className="w-4 h-4" />
            </div>
            <span className="text-sm font-bold text-[#111827] dark:text-white">
              مركز الأمان والجلسات
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigateMore('service_status')}
          className="w-full p-4 flex items-center justify-between text-start hover:bg-[#F8F9FB] dark:hover:bg-slate-800/40"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#F1F3F5] dark:bg-slate-800 flex items-center justify-center">
              <Activity className="w-4 h-4 text-[#10B981]" />
            </div>
            <span className="text-sm font-bold text-[#111827] dark:text-white">
              حالة الخدمات
            </span>
          </div>
        </button>
      </div>

      <button
        type="button"
        onClick={logout}
        className="w-full min-h-[48px] rounded-full bg-red-50 dark:bg-red-500/15 text-red-600 dark:text-red-400 font-bold text-sm flex items-center justify-center gap-2"
      >
        <LogOut className="w-4 h-4" />
        <span>تسجيل الخروج</span>
      </button>
    </div>
  );
};

export const LearnNewsView: React.FC = () => {
  const { apiFetch } = useApp();

  const [category, setCategory] = useState<'all' | 'news' | 'tutorials' | 'faq'>('all');
  const [articles, setArticles] = useState<any[]>([]);

  useEffect(() => {
    const q = category === 'all' ? '' : `?category=${category}`;
    apiFetch(`/api/learn${q}`)
      .then((res) => setArticles(res.articles || []))
      .catch(() => {});
  }, [category, apiFetch]);

  return (
    <div className="space-y-5">
      <SubPageHeader
        title="التعلّم والأخبار"
        subtitle="أخبار المنصة، شروحات تعليمية، وأسئلة شائعة"
      />

      <div className="gc-pill-track grid grid-cols-4 gap-1">
        {[
          { id: 'all', ar: 'الكل' },
          { id: 'news', ar: 'أخبار المنصة' },
          { id: 'tutorials', ar: 'شروحات' },
          { id: 'faq', ar: 'الأسئلة الشائعة' },
        ].map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCategory(c.id as any)}
            className={`min-h-[38px] text-[11px] ${category === c.id ? 'gc-pill-active' : 'font-semibold text-[#6B7280]'}`}
          >
            {c.ar}
          </button>
        ))}
      </div>

      {articles.length === 0 ? (
        <EmptyStateCard
          icon={<BookOpen className="w-7 h-7" />}
          title="لا توجد مقالات في هذا القسم"
        />
      ) : (
        <div className="space-y-4">
          {articles.map((art) => (
            <article key={art.id} className="gc-card p-5 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#9A7209] font-bold">
                <span>
                  {art.category === 'news'
                    ? 'أخبار المنصة'
                    : art.category === 'tutorials'
                    ? 'شروحات'
                    : 'الأسئلة الشائعة'}
                </span>
                <span className="text-[#6B7280] font-normal">
                  {new Date(art.createdAt).toLocaleDateString('ar-SA')}
                </span>
              </div>
              <h3 className="text-base font-extrabold text-[#111827] dark:text-white">{art.title}</h3>
              {art.summary && <p className="text-xs font-semibold text-[#6B7280]">{art.summary}</p>}
              <p className="text-xs text-[#374151] dark:text-slate-300 leading-relaxed whitespace-pre-wrap pt-1">
                {art.content}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export const ServiceStatusView: React.FC = () => {
  const { apiFetch } = useApp();
  const [status, setStatus] = useState<any>(null);

  const load = useCallback(() => {
    apiFetch('/api/system/status')
      .then(setStatus)
      .catch(() => {});
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <SubPageHeader
        title="حالة الخدمات"
        subtitle="فحص فوري لسلامة الأنظمة ودفتر الأستاذ"
        action={
          <button
            type="button"
            onClick={load}
            aria-label="تحديث حالة الخدمات"
            className="w-10 h-10 rounded-full bg-[#F1F3F5] dark:bg-slate-800 flex items-center justify-center"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        }
      />

      <div className="gc-hero-pastel p-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="w-6 h-6 text-[#10B981]" />
          <div>
            <p className="text-sm font-extrabold text-[#111827] dark:text-white">
              {status?.overallStatus === 'operational'
                ? 'جميع الخدمات تعمل بشكل طبيعي'
                : 'جاري الفحص...'}
            </p>
            {status?.checkedAt && (
              <p className="text-[11px] font-mono-num text-[#6B7280]">
                {new Date(status.checkedAt).toLocaleTimeString('ar-SA')}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800">
        {(status?.services || []).map((svc: any) => (
          <div key={svc.key} className="p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-[#111827] dark:text-white">{svc.nameAr}</p>
              <p className="text-[11px] font-mono-num text-[#6B7280]">
                {svc.latencyMs !== undefined ? `${svc.latencyMs} مللي ثانية` : ''}
                {svc.entriesCount !== undefined ? `${svc.entriesCount} قيد محاسبي` : ''}
                {svc.activeOrders !== undefined ? `${svc.activeOrders} أمر نشط` : ''}
                {svc.activePools !== undefined ? `${svc.activePools} بركة سيولة` : ''}
              </p>
            </div>
            <span className="text-xs font-extrabold text-[#10B981]">
              {svc.status === 'operational' ? 'يعمل بكفاءة' : translateStatusAr(svc.status)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
