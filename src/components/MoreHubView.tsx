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
  label: string;
  icon: React.ReactNode;
  accentBg?: string;
  accentText?: string;
}

interface MenuSection {
  title: string;
  items: MenuItem[];
}

export const MoreHubView: React.FC = () => {
  const { user, navigateMore, apiFetch } = useApp();
  const isAdmin = ['admin', 'super_admin'].includes(user?.role || '');
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    apiFetch('/api/overview')
      .then((res) => setUnreadCount(Number(res.unreadNotificationsCount || 0)))
      .catch(() => {});
  }, [apiFetch]);

  const sections: MenuSection[] = [
    {
      title: 'التداول',
      items: [
        { id: 'exchange', label: 'التداول الفوري', icon: <TrendingUp className="w-4 h-4" /> },
        { id: 'convert', label: 'التبديل السريع', icon: <ArrowLeftRight className="w-4 h-4" /> },
        { id: 'p2p', label: 'التداول المباشر', icon: <Users className="w-4 h-4" /> },
        { id: 'otc', label: 'الصفقات المباشرة الكبيرة', icon: <Handshake className="w-4 h-4" /> },
        { id: 'market_watch', label: 'متابعة السوق', icon: <LineChart className="w-4 h-4" /> },
        { id: 'price_alerts', label: 'تنبيهات الأسعار', icon: <BellRing className="w-4 h-4" /> },
        { id: 'conditional_orders', label: 'الأوامر المشروطة', icon: <BarChart3 className="w-4 h-4" /> },
      ],
    },
    {
      title: 'الاستثمار والفرص',
      items: [
        { id: 'earn', label: 'فرص الادخار', icon: <Sparkles className="w-4 h-4" /> },
        { id: 'ico', label: 'حملات الاكتتاب', icon: <Rocket className="w-4 h-4" /> },
        { id: 'rewards', label: 'الإحالات والمكافآت', icon: <Gift className="w-4 h-4" /> },
        { id: 'memberships', label: 'العضويات', icon: <Crown className="w-4 h-4" /> },
        { id: 'featured_coins', label: 'العملات المميزة', icon: <Award className="w-4 h-4" /> },
      ],
    },
    {
      title: 'المشاريع والمجتمع',
      items: [
        { id: 'projects', label: 'المشاريع', icon: <Briefcase className="w-4 h-4" /> },
        { id: 'community', label: 'المجتمع', icon: <Users className="w-4 h-4" /> },
        { id: 'miniapps', label: 'التطبيقات المصغرة', icon: <LayoutGrid className="w-4 h-4" /> },
      ],
    },
    {
      title: 'العملات والإصدار',
      items: [
        { id: 'coins_directory', label: 'استكشاف العملات', icon: <Coins className="w-4 h-4" /> },
        { id: 'coin_create', label: 'إنشاء عملة جديدة', icon: <PlusCircle className="w-4 h-4" /> },
      ],
    },
    {
      title: 'الأصول والتحليلات',
      items: [
        { id: 'portfolio_analysis', label: 'تحليل المحفظة', icon: <PieChart className="w-4 h-4" /> },
        { id: 'vaults', label: 'الخزائن', icon: <Vault className="w-4 h-4" /> },
        { id: 'budget', label: 'الميزانية الشخصية', icon: <Wallet className="w-4 h-4" /> },
        { id: 'service_status', label: 'حالة الخدمات', icon: <Activity className="w-4 h-4" /> },
      ],
    },
    {
      title: 'الخدمات المالية',
      items: [
        { id: 'transfer', label: 'تحويل', icon: <ArrowUpRight className="w-4 h-4" /> },
        { id: 'deposit', label: 'إيداع GCO', icon: <ArrowDownToLine className="w-4 h-4" /> },
        { id: 'merchant_pay', label: 'الدفع التجاري', icon: <Store className="w-4 h-4" /> },
        { id: 'scheduled_transfers', label: 'التحويلات المجدولة', icon: <CalendarClock className="w-4 h-4" /> },
        { id: 'transactions', label: 'سجل المعاملات', icon: <ReceiptText className="w-4 h-4" /> },
      ],
    },
    {
      title: 'الحساب',
      items: [
        { id: 'profile', label: 'الملف الشخصي', icon: <User className="w-4 h-4" /> },
        { id: 'notifications', label: 'الإشعارات', icon: <Bell className="w-4 h-4" /> },
        { id: 'security', label: 'مركز الأمان', icon: <Shield className="w-4 h-4" /> },
        { id: 'learn_news', label: 'التعلّم والأخبار', icon: <BookOpen className="w-4 h-4" /> },
        { id: 'developer', label: 'بوابة المطورين', icon: <Terminal className="w-4 h-4" /> },
        { id: 'settings', label: 'الإعدادات', icon: <Settings className="w-4 h-4" /> },
        { id: 'support', label: 'الدعم الفني', icon: <HelpCircle className="w-4 h-4" /> },
      ],
    },
  ];

  // Hidden from normal users — visible strictly to platform admins
  if (isAdmin) {
    sections.push({
      title: 'الإدارة المركزية',
      items: [
        {
          id: 'admin',
          label: 'لوحة الإدارة',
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
        <h1 className="text-2xl font-extrabold text-[#111827] dark:text-white">المزيد</h1>
        <button
          type="button"
          onClick={() => navigateMore('search')}
          aria-label="بحث"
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
            <p className="text-sm font-extrabold text-[#111827] dark:text-white truncate">مميزة</p>
            <p className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate">عملات مختارة</p>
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
              الإشعارات
            </p>
            <p className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate">
              {unreadCount > 0 ? `${unreadCount} غير مقروءة` : 'كل التنبيهات'}
            </p>
          </div>
        </button>
      </div>

      {/* Grouped Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {sections.map((section) => (
          <div key={section.title}>
            <h2 className="text-xs font-bold text-[#6B7280] dark:text-slate-400 px-2 mb-2">
              {section.title}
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
                      {item.label}
                    </span>
                  </div>
                  <ChevronLeft className="w-4 h-4 text-[#9CA3AF] shrink-0" />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
