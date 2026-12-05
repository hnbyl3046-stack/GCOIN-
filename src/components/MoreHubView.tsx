import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowDownToLine,
  ArrowLeftRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Bell,
  BellRing,
  BookOpen,
  Briefcase,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Coins,
  Crown,
  Gift,
  Handshake,
  HelpCircle,
  LayoutGrid,
  LineChart,
  PieChart,
  PlusCircle,
  ReceiptText,
  Rocket,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Terminal,
  TrendingUp,
  User,
  Users,
  Vault,
  Wallet,
} from 'lucide-react';
import { MoreView, useApp } from '../context/AppContext.tsx';

interface MenuItem {
  id: MoreView;
  labelAr: string;
  labelEn: string;
  icon: React.ReactNode;
  accentBg?: string;
  accentText?: string;
}

interface MenuSection {
  titleAr: string;
  titleEn: string;
  items: MenuItem[];
}

export const MoreHubView: React.FC = () => {
  const { lang, user, navigateMore, apiFetch } = useApp();
  const isAr = lang === 'ar';
  const DisclosureChevron = isAr ? ChevronLeft : ChevronRight;
  const isAdmin = ['admin', 'super_admin'].includes(user?.role || '');
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    apiFetch('/api/overview')
      .then((res) => setUnreadCount(Number(res.unreadNotificationsCount || 0)))
      .catch(() => {});
  }, [apiFetch]);

  const sections: MenuSection[] = [
    {
      titleAr: 'التداول',
      titleEn: 'Trading',
      items: [
        { id: 'exchange', labelAr: 'التداول الفوري', labelEn: 'Spot Exchange', icon: <TrendingUp className="w-4 h-4" /> },
        { id: 'convert', labelAr: 'التبديل السريع', labelEn: 'Instant Convert', icon: <ArrowLeftRight className="w-4 h-4" /> },
        { id: 'p2p', labelAr: 'سوق P2P', labelEn: 'P2P Market', icon: <Users className="w-4 h-4" /> },
        { id: 'otc', labelAr: 'سوق OTC', labelEn: 'OTC Market', icon: <Handshake className="w-4 h-4" /> },
        { id: 'market_watch', labelAr: 'متابعة السوق', labelEn: 'Market Watch', icon: <LineChart className="w-4 h-4" /> },
        { id: 'price_alerts', labelAr: 'تنبيهات الأسعار', labelEn: 'Price Alerts', icon: <BellRing className="w-4 h-4" /> },
        { id: 'conditional_orders', labelAr: 'الأوامر المشروطة', labelEn: 'Conditional Orders', icon: <BarChart3 className="w-4 h-4" /> },
      ],
    },
    {
      titleAr: 'الاستثمار والفرص',
      titleEn: 'Investment & Opportunities',
      items: [
        { id: 'earn', labelAr: 'فرص الادخار', labelEn: 'Earn & Savings', icon: <Sparkles className="w-4 h-4" /> },
        { id: 'ico', labelAr: 'حملات الاكتتاب', labelEn: 'ICO Launchpad', icon: <Rocket className="w-4 h-4" /> },
        { id: 'rewards', labelAr: 'الإحالات والمكافآت', labelEn: 'Referrals & Rewards', icon: <Gift className="w-4 h-4" /> },
        { id: 'memberships', labelAr: 'العضويات', labelEn: 'Memberships', icon: <Crown className="w-4 h-4" /> },
        { id: 'featured_coins', labelAr: 'العملات المميزة', labelEn: 'Featured Coins', icon: <Award className="w-4 h-4" /> },
      ],
    },
    {
      titleAr: 'المشاريع والمجتمع',
      titleEn: 'Projects & Community',
      items: [
        { id: 'projects', labelAr: 'المشاريع', labelEn: 'Projects', icon: <Briefcase className="w-4 h-4" /> },
        { id: 'community', labelAr: 'المجتمع', labelEn: 'Community', icon: <Users className="w-4 h-4" /> },
        { id: 'miniapps', labelAr: 'التطبيقات المصغرة', labelEn: 'Mini Apps', icon: <LayoutGrid className="w-4 h-4" /> },
      ],
    },
    {
      titleAr: 'العملات والإصدار',
      titleEn: 'Coins & Issuance',
      items: [
        { id: 'coins_directory', labelAr: 'استكشاف العملات', labelEn: 'Explore Coins', icon: <Coins className="w-4 h-4" /> },
        { id: 'coin_create', labelAr: 'إنشاء عملة جديدة', labelEn: 'Create New Coin', icon: <PlusCircle className="w-4 h-4" /> },
      ],
    },
    {
      titleAr: 'الأصول والتحليلات',
      titleEn: 'Assets & Analytics',
      items: [
        { id: 'portfolio_analysis', labelAr: 'تحليل المحفظة', labelEn: 'Portfolio Analysis', icon: <PieChart className="w-4 h-4" /> },
        { id: 'vaults', labelAr: 'الخزائن', labelEn: 'Vaults', icon: <Vault className="w-4 h-4" /> },
        { id: 'budget', labelAr: 'الميزانية الشخصية', labelEn: 'Personal Budget', icon: <Wallet className="w-4 h-4" /> },
        { id: 'service_status', labelAr: 'حالة الخدمات', labelEn: 'Service Status', icon: <Activity className="w-4 h-4" /> },
      ],
    },
    {
      titleAr: 'الخدمات المالية',
      titleEn: 'Financial Services',
      items: [
        { id: 'transfer', labelAr: 'تحويل', labelEn: 'Transfer', icon: <ArrowUpRight className="w-4 h-4" /> },
        { id: 'deposit', labelAr: 'إيداع GCO', labelEn: 'Deposit GCO', icon: <ArrowDownToLine className="w-4 h-4" /> },
        { id: 'merchant_pay', labelAr: 'الدفع التجاري', labelEn: 'Merchant Pay', icon: <Store className="w-4 h-4" /> },
        { id: 'scheduled_transfers', labelAr: 'التحويلات المجدولة', labelEn: 'Scheduled Transfers', icon: <CalendarClock className="w-4 h-4" /> },
        { id: 'transactions', labelAr: 'سجل المعاملات', labelEn: 'Transaction History', icon: <ReceiptText className="w-4 h-4" /> },
      ],
    },
    {
      titleAr: 'الحساب',
      titleEn: 'Account',
      items: [
        { id: 'profile', labelAr: 'الملف الشخصي', labelEn: 'Profile', icon: <User className="w-4 h-4" /> },
        { id: 'notifications', labelAr: 'الإشعارات', labelEn: 'Notifications', icon: <Bell className="w-4 h-4" /> },
        { id: 'security', labelAr: 'مركز الأمان', labelEn: 'Security Center', icon: <Shield className="w-4 h-4" /> },
        { id: 'learn_news', labelAr: 'التعلّم والأخبار', labelEn: 'Learn & News', icon: <BookOpen className="w-4 h-4" /> },
        { id: 'developer', labelAr: 'بوابة المطورين', labelEn: 'Developer Portal', icon: <Terminal className="w-4 h-4" /> },
        { id: 'settings', labelAr: 'الإعدادات', labelEn: 'Settings', icon: <Settings className="w-4 h-4" /> },
        { id: 'support', labelAr: 'الدعم الفني', labelEn: 'Support', icon: <HelpCircle className="w-4 h-4" /> },
      ],
    },
  ];

  if (isAdmin) {
    sections.push({
      titleAr: 'الإدارة',
      titleEn: 'Administration',
      items: [
        {
          id: 'admin',
          labelAr: 'لوحة الإدارة',
          labelEn: 'Admin Dashboard',
          icon: <ShieldCheck className="w-4 h-4" />,
          accentBg: 'bg-[#F5EFE0] dark:bg-amber-500/15',
          accentText: 'text-[#9A7209] dark:text-amber-400',
        },
      ],
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-[#111827] dark:text-white">
          {isAr ? 'المزيد' : 'More'}
        </h1>
        <button
          type="button"
          onClick={() => navigateMore('search')}
          aria-label={isAr ? 'بحث' : 'Search'}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#131A26] border border-[#ECEEF2] dark:border-slate-800 flex items-center justify-center text-[#111827] dark:text-slate-200"
        >
          <Search className="w-4 h-4" />
        </button>
      </div>

      {/* Top 2 Quick Highlight Cards */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => navigateMore('featured_coins')}
          className="gc-card p-4 flex items-center gap-3 text-start hover:border-[#9A7209]/40 transition"
        >
          <div className="w-10 h-10 rounded-2xl bg-[#F5EFE0] dark:bg-amber-500/15 text-[#9A7209] dark:text-amber-400 flex items-center justify-center shrink-0">
            <Star className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-[#111827] dark:text-white truncate">
              {isAr ? 'مميزة' : 'Featured'}
            </p>
            <p className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate">
              {isAr ? 'عملات مختارة' : 'Top coins'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => navigateMore('notifications')}
          className="gc-card p-4 flex items-center gap-3 text-start hover:border-[#9A7209]/40 transition"
        >
          <div className="relative w-10 h-10 rounded-2xl bg-[#F1F3F5] dark:bg-slate-800 text-[#111827] dark:text-slate-200 flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#9A7209] text-white text-[10px] font-bold flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-[#111827] dark:text-white truncate">
              {isAr ? 'الإشعارات' : 'Notifications'}
            </p>
            <p className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate">
              {unreadCount > 0
                ? isAr ? `${unreadCount} غير مقروءة` : `${unreadCount} unread`
                : isAr ? 'كل التنبيهات' : 'All alerts'}
            </p>
          </div>
        </button>
      </div>

      {/* Grouped Sections (2 columns on lg desktop, stacked on mobile) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {sections.map((section) => (
          <div key={section.titleEn}>
            <h2 className="text-xs font-bold text-[#6B7280] dark:text-slate-400 px-2 mb-2">
              {isAr ? section.titleAr : section.titleEn}
            </h2>
            <div className="gc-card divide-y divide-[#ECEEF2] dark:divide-slate-800 overflow-hidden">
              {section.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateMore(item.id)}
                  className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8F9FB] dark:hover:bg-slate-800/50 transition text-start"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        item.accentBg || 'bg-[#F1F3F5] dark:bg-slate-800'
                      } ${item.accentText || 'text-[#374151] dark:text-slate-200'}`}
                    >
                      {item.icon}
                    </div>
                    <span className="text-sm font-bold text-[#111827] dark:text-white truncate">
                      {isAr ? item.labelAr : item.labelEn}
                    </span>
                  </div>
                  <DisclosureChevron className="w-4 h-4 text-[#9CA3AF] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
