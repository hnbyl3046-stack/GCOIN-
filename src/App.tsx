/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Home,
  LogOut,
  Menu,
  Wallet as WalletIcon,
  Waves,
  X,
} from 'lucide-react';
import { AppProvider, MainTab, useApp } from './context/AppContext.tsx';
import { t } from './i18n.ts';
import { AuthScreen } from './components/AuthScreen.tsx';
import { HomeView } from './components/HomeView.tsx';
import { WalletView } from './components/WalletView.tsx';
import { LiquidityView } from './components/LiquidityView.tsx';
import { MoreHubView } from './components/MoreHubView.tsx';
import { OfflineIndicator } from './components/PWAInstallButton.tsx';
import { InstallerScreen, type InstallStatus } from './components/InstallerScreen.tsx';
import { NATIVE_GCO_LOGO } from './components/ui/PagePrimitives.tsx';
import {
  CoinCreateView,
  CoinDetailView,
  CoinsDirectoryView,
  FeaturedCoinsView,
} from './components/views/CoinStudioView.tsx';
import {
  ConditionalOrdersView,
  ConvertView,
  ExchangeProView,
} from './components/views/ExchangeConvertView.tsx';
import { OtcMarketView, P2pMarketView } from './components/views/P2pMarketView.tsx';
import { EarnView, RewardsView } from './components/views/EarnRewardsView.tsx';
import { ProjectsView, TreasuriesView } from './components/views/TreasuriesProjectsView.tsx';
import {
  CommunityView,
  LearnNewsView,
  MembershipsView,
  MiniAppsView,
  ProfileView,
  ServiceStatusView,
  SettingsView,
} from './components/views/CommunityEcosystemView.tsx';
import {
  AnalyticsView,
  DeveloperView,
  NotificationsView,
  SecurityView,
  SupportView,
} from './components/views/DeveloperSecuritySupportView.tsx';
import {
  BudgetView,
  DepositView,
  MerchantPayView,
  MerchantReceiptView,
  PortfolioAnalysisView,
  ScheduledTransfersView,
  TransactionsView,
  TransferView,
} from './components/views/FinanceServicesViews.tsx';
import {
  GlobalSearchView,
  MarketWatchView,
  PriceAlertsView,
} from './components/views/MarketDiscoveryViews.tsx';
import { AdminDashboardView } from './components/views/AdminDashboardView.tsx';

const ShellContent: React.FC = () => {
  const {
    user,
    token,
    lang,
    activeTab,
    moreView,
    setActiveTab,
    navigateMore,
    toasts,
    dismissToast,
    setTokenAndUser,
    logout,
  } = useApp();

  const [installStatus, setInstallStatus] = React.useState<InstallStatus | null>(null);
  const [isInstallPath, setIsInstallPath] = React.useState(() =>
    typeof window !== 'undefined' && /^\/install\/?$/i.test(window.location.pathname)
  );

  React.useEffect(() => {
    if (token && user && !isInstallPath) return;
    let cancelled = false;
    fetch('/api/installer/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data) setInstallStatus(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [token, user, isInstallPath]);

  const leaveInstallRoute = () => {
    if (typeof window !== 'undefined' && /^\/install\/?$/i.test(window.location.pathname)) {
      window.history.replaceState(null, '', '/');
    }
    setIsInstallPath(false);
  };

  if (isInstallPath && installStatus === null) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] dark:bg-[#0B0F17] flex items-center justify-center p-4">
        <div className="gc-card p-6 text-center text-sm font-bold text-[#6B7280]">
          جاري فحص حالة التثبيت...
        </div>
      </div>
    );
  }

  if (installStatus?.needsInstall) {
    return (
      <>
        <OfflineIndicator />
        <InstallerScreen
          status={installStatus}
          onCompleted={(auth) => {
            setInstallStatus({
              ...installStatus,
              needsInstall: false,
              hasAdmin: true,
              dbConnected: true,
              schemaReady: true,
            });
            leaveInstallRoute();
            if (auth?.token && auth?.user) {
              setTokenAndUser(auth.token, auth.user);
            }
          }}
        />
      </>
    );
  }

  if (isInstallPath && installStatus && !installStatus.needsInstall) {
    return (
      <div className="min-h-screen bg-[#F8F9FB] dark:bg-[#0B0F17] flex items-center justify-center p-4">
        <div className="w-full max-w-md gc-card p-6 sm:p-8 text-center space-y-4">
          <img
            src={NATIVE_GCO_LOGO}
            alt="محفظة جي كوين"
            className="w-16 h-16 rounded-full mx-auto object-cover border-2 border-[#F5C518]"
          />
          <h1 className="text-xl font-extrabold text-[#111827] dark:text-white">
            تم تثبيت المنصة وتأمينها بالفعل
          </h1>
          <p className="text-xs text-[#6B7280] dark:text-slate-400">
            تم تعطيل معالج التثبيت تلقائياً لحماية قاعدة البيانات وحساب المدير الأعلى.
          </p>
          <button
            type="button"
            onClick={leaveInstallRoute}
            className="w-full min-h-[46px] gc-btn-gold text-sm"
          >
            الانتقال إلى المحفظة
          </button>
        </div>
      </div>
    );
  }

  if (!token || !user) {
    return (
      <>
        <OfflineIndicator />
        <AuthScreen />
      </>
    );
  }

  const renderMoreView = () => {
    switch (moreView) {
      case 'search':
        return <GlobalSearchView />;
      case 'exchange':
        return <ExchangeProView />;
      case 'convert':
        return <ConvertView />;
      case 'conditional_orders':
        return <ConditionalOrdersView />;
      case 'coin_create':
        return <CoinCreateView />;
      case 'coin_detail':
        return <CoinDetailView />;
      case 'coins_directory':
        return <CoinsDirectoryView />;
      case 'featured_coins':
        return <FeaturedCoinsView />;
      case 'p2p':
        return <P2pMarketView />;
      case 'otc':
        return <OtcMarketView />;
      case 'market_watch':
        return <MarketWatchView />;
      case 'price_alerts':
        return <PriceAlertsView />;
      case 'earn':
        return <EarnView />;
      case 'ico':
        return <LiquidityView />;
      case 'rewards':
        return <RewardsView />;
      case 'vaults':
      case 'treasuries':
        return <TreasuriesView />;
      case 'budget':
        return <BudgetView />;
      case 'portfolio_analysis':
        return <PortfolioAnalysisView />;
      case 'service_status':
        return <ServiceStatusView />;
      case 'transfer':
        return <TransferView />;
      case 'deposit':
        return <DepositView />;
      case 'merchant_pay':
        return <MerchantPayView />;
      case 'merchant_receipt':
        return <MerchantReceiptView />;
      case 'scheduled_transfers':
        return <ScheduledTransfersView />;
      case 'transactions':
        return <TransactionsView />;
      case 'projects':
        return <ProjectsView />;
      case 'community':
        return <CommunityView />;
      case 'memberships':
        return <MembershipsView />;
      case 'miniapps':
        return <MiniAppsView />;
      case 'profile':
        return <ProfileView />;
      case 'settings':
        return <SettingsView />;
      case 'learn_news':
        return <LearnNewsView />;
      case 'developer':
        return <DeveloperView />;
      case 'security':
        return <SecurityView />;
      case 'support':
        return <SupportView />;
      case 'analytics':
        return <AnalyticsView />;
      case 'notifications':
        return <NotificationsView />;
      case 'admin':
        return ['admin', 'super_admin'].includes(user.role) ? (
          <AdminDashboardView />
        ) : (
          <MoreHubView />
        );
      case 'hub':
      default:
        return <MoreHubView />;
    }
  };

  const navItems: Array<{ id: MainTab; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: t(lang, 'home'), icon: <Home className="w-[22px] h-[22px]" /> },
    { id: 'wallet', label: t(lang, 'wallet'), icon: <WalletIcon className="w-[22px] h-[22px]" /> },
    { id: 'liquidity', label: t(lang, 'liquidity'), icon: <Waves className="w-[22px] h-[22px]" /> },
    { id: 'more', label: t(lang, 'more'), icon: <Menu className="w-[22px] h-[22px]" /> },
  ];

  const handleTabClick = (tab: MainTab) => {
    setActiveTab(tab);
    if (tab === 'more') {
      navigateMore('hub');
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FB] dark:bg-[#0B0F17] text-[#111827] dark:text-slate-100 pb-24 md:pb-10">
      <OfflineIndicator />

      {/* Toast Stack */}
      <div className="fixed top-4 end-4 z-50 space-y-2 max-w-xs w-full pointer-events-none no-print">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-2xl border p-3.5 shadow-xl backdrop-blur-md flex items-start justify-between gap-2 ${
              toast.kind === 'error'
                ? 'bg-red-950/95 border-red-500/40 text-red-100'
                : toast.kind === 'success'
                ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-100'
                : 'bg-[#111827]/95 border-slate-700 text-slate-100'
            }`}
          >
            <div className="min-w-0">
              <p className="text-xs font-bold">{toast.title}</p>
              {toast.body && <p className="text-[11px] opacity-85 mt-0.5">{toast.body}</p>}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="opacity-70 hover:opacity-100 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Desktop Top Navigation */}
      <header className="hidden md:block sticky top-0 z-30 border-b border-[#ECEEF2] dark:border-slate-800 bg-white/90 dark:bg-[#0B0F17]/90 backdrop-blur-xl no-print">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => handleTabClick('home')}
            className="flex items-center gap-3 text-start"
          >
            <img
              src={NATIVE_GCO_LOGO}
              alt="محفظة جي كوين"
              className="w-9 h-9 rounded-full object-cover border border-amber-400/50"
            />
            <div>
              <p className="text-sm font-extrabold leading-none text-[#111827] dark:text-white">
                محفظة جي كوين
              </p>
              <p className="text-[11px] font-mono-num text-[#9A7209] dark:text-amber-400 mt-1">
                1 GCO = 1 دولار ثابت
              </p>
            </div>
          </button>

          <nav className="gc-pill-track flex items-center gap-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleTabClick(item.id)}
                className={`min-h-[38px] px-4 rounded-full text-xs font-bold flex items-center gap-2 transition ${
                  activeTab === item.id
                    ? 'gc-pill-active'
                    : 'text-[#6B7280] dark:text-slate-300 hover:text-[#111827] dark:hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={logout}
            className="min-h-[38px] px-4 rounded-full border border-[#E5E7EB] dark:border-slate-700 text-xs font-bold text-[#6B7280] dark:text-slate-300 hover:text-red-500 flex items-center gap-1.5 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t(lang, 'logout')}</span>
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-6">
        {activeTab === 'home' && <HomeView />}
        {activeTab === 'wallet' && <WalletView />}
        {activeTab === 'liquidity' && <LiquidityView />}
        {activeTab === 'more' && renderMoreView()}
      </main>

      {/* Fixed Mobile Bottom Navigation (4 Tabs, Top Gold Line Indicator) */}
      <nav
        aria-label="التنقل السفلي"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 border-t border-[#ECEEF2] dark:border-slate-800 bg-white/95 dark:bg-[#0B0F17]/95 backdrop-blur-xl px-2 flex items-center justify-around no-print pb-safe"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleTabClick(item.id)}
              className={`relative min-w-[68px] h-full flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition ${
                isActive
                  ? 'text-[#9A7209] dark:text-amber-400'
                  : 'text-[#6B7280] dark:text-slate-400'
              }`}
            >
              {isActive && (
                <span className="absolute top-0 w-8 h-[3px] rounded-full bg-[#9A7209] dark:bg-amber-400" />
              )}
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <ShellContent />
    </AppProvider>
  );
}
