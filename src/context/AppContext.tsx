import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Lang } from '../i18n.ts';
import { initAudioUnlock, playNotificationSound } from '../utils/sound.ts';

export type MainTab = 'home' | 'wallet' | 'liquidity' | 'more';
export type MoreView =
  | 'hub'
  | 'search'
  | 'exchange'
  | 'convert'
  | 'p2p'
  | 'otc'
  | 'market_watch'
  | 'price_alerts'
  | 'conditional_orders'
  | 'earn'
  | 'ico'
  | 'rewards'
  | 'memberships'
  | 'featured_coins'
  | 'projects'
  | 'community'
  | 'coins_directory'
  | 'coin_create'
  | 'coin_detail'
  | 'portfolio_analysis'
  | 'vaults'
  | 'budget'
  | 'service_status'
  | 'transfer'
  | 'deposit'
  | 'merchant_pay'
  | 'merchant_receipt'
  | 'scheduled_transfers'
  | 'transactions'
  | 'profile'
  | 'notifications'
  | 'security'
  | 'learn_news'
  | 'settings'
  | 'support'
  | 'miniapps'
  | 'developer'
  | 'analytics'
  | 'admin'
  | 'treasuries';

export interface UserProfile {
  id: number;
  uid: string;
  username: string;
  email: string | null;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  role: string;
  membershipTier: string;
  membershipExpiresAt?: string | null;
  autoRenew?: boolean;
  membershipCancelled?: boolean;
  isVerified: boolean;
  walletLocked: boolean;
  twoFactorEnabled: boolean;
  referralCode: string;
  loyaltyPoints: number;
  telegramHandle: string | null;
}

export interface ToastItem {
  id: string;
  title: string;
  body?: string;
  kind: 'info' | 'success' | 'error';
}

interface AppContextValue {
  token: string | null;
  user: UserProfile | null;
  lang: Lang;
  theme: 'dark' | 'light';
  soundEnabled: boolean;
  activeTab: MainTab;
  moreView: MoreView;
  selectedCoinSymbol: string;
  merchantPayCode: string;
  hideBalances: boolean;
  toasts: ToastItem[];
  wsTick: number;
  setTokenAndUser: (token: string | null, user: UserProfile | null) => void;
  setLang: (lang: Lang) => void;
  toggleTheme: () => void;
  toggleSound: () => void;
  testNotificationSound: () => void;
  setActiveTab: (tab: MainTab) => void;
  navigateMore: (view: MoreView, coinSymbol?: string) => void;
  openMerchantReceipt: (code: string) => void;
  setSelectedCoinSymbol: (symbol: string) => void;
  toggleHideBalances: () => void;
  pushToast: (title: string, body?: string, kind?: 'info' | 'success' | 'error') => void;
  dismissToast: (id: string) => void;
  apiFetch: <T = any>(url: string, opts?: RequestInit) => Promise<T>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Keep auth token strictly in React memory
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  // 100% Arabic RTL across the whole application
  const [lang] = useState<Lang>('ar');
  // Light Mode default matching design screenshots, Dark Mode toggle in Settings
  const [theme, setTheme] = useState<'dark' | 'light'>('light');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('gcoin_sound') !== 'off';
    } catch {
      return true;
    }
  });
  const soundEnabledRef = useRef(soundEnabled);

  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [moreView, setMoreView] = useState<MoreView>('hub');
  const [selectedCoinSymbol, setSelectedCoinSymbol] = useState<string>('GCO');
  const [merchantPayCode, setMerchantPayCode] = useState<string>('');
  const [hideBalances, setHideBalances] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [wsTick, setWsTick] = useState(0);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
    try {
      localStorage.setItem('gcoin_sound', soundEnabled ? 'on' : 'off');
    } catch {
      // ignore storage failure
    }
  }, [soundEnabled]);

  useEffect(() => {
    const cleanupAudio = initAudioUnlock();
    return cleanupAudio;
  }, []);

  useEffect(() => {
    document.documentElement.lang = 'ar';
    document.documentElement.dir = 'rtl';
  }, [lang]);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const pay = params.get('pay');
      if (pay) {
        setMerchantPayCode(pay.toUpperCase());
        setActiveTab('more');
        setMoreView('merchant_receipt');
      }
    } catch {
      // ignore URL parsing issue
    }
  }, []);

  const pushToast = useCallback(
    (title: string, body?: string, kind: 'info' | 'success' | 'error' = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [{ id, title, body, kind }, ...prev].slice(0, 4));
      if (soundEnabledRef.current) {
        playNotificationSound(kind);
      }
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        playNotificationSound('info');
      }
      return next;
    });
  }, []);

  const testNotificationSound = useCallback(() => {
    playNotificationSound('alert');
  }, []);

  const apiFetch = useCallback(
    async <T = any>(url: string, opts: RequestInit = {}): Promise<T> => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...((opts.headers as Record<string, string>) || {}),
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await fetch(url, { ...opts, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || `فشل الطلب (${res.status})`);
      }
      return data as T;
    },
    [token]
  );

  const refreshUser = useCallback(async () => {
    if (!token) return;
    try {
      const data = await apiFetch<{ user: UserProfile }>('/api/auth/me');
      setUser(data.user);
    } catch {
      // ignore transient error
    }
  }, [token, apiFetch]);

  const setTokenAndUser = useCallback((nextToken: string | null, nextUser: UserProfile | null) => {
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(async () => {
    try {
      if (token) {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore
    } finally {
      setToken(null);
      setUser(null);
      setActiveTab('home');
      setMoreView('hub');
    }
  }, [token, apiFetch]);

  // Real-time WebSocket Connection
  useEffect(() => {
    if (!token) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'auth', token }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'notification:new' && msg.payload) {
            pushToast(msg.payload.title, msg.payload.body, 'success');
            setWsTick((n) => n + 1);
          } else if (msg.type === 'market:alert_triggered') {
            if (soundEnabledRef.current) playNotificationSound('alert');
            setWsTick((n) => n + 1);
          } else if (msg.type === 'p2p:trade_updated' || msg.type === 'p2p:message') {
            if (soundEnabledRef.current) playNotificationSound('info');
            setWsTick((n) => n + 1);
          } else if (
            msg.type === 'wallet:updated' ||
            msg.type === 'market:trade' ||
            msg.type === 'market:orderbook'
          ) {
            setWsTick((n) => n + 1);
          }
        } catch {
          // ignore
        }
      };

      ws.onclose = () => {
        if (!closed) {
          reconnectTimer = setTimeout(connect, 3500);
        }
      };
    };

    connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, [token, pushToast]);

  const navigateMore = useCallback((view: MoreView, coinSymbol?: string) => {
    if (coinSymbol) setSelectedCoinSymbol(coinSymbol);
    setActiveTab('more');
    setMoreView(view);
  }, []);

  const openMerchantReceipt = useCallback((code: string) => {
    setMerchantPayCode(code.toUpperCase());
    setActiveTab('more');
    setMoreView('merchant_receipt');
  }, []);

  return (
    <AppContext.Provider
      value={{
        token,
        user,
        lang,
        theme,
        soundEnabled,
        activeTab,
        moreView,
        selectedCoinSymbol,
        merchantPayCode,
        hideBalances,
        toasts,
        wsTick,
        setTokenAndUser,
        setLang: () => {},
        toggleTheme: () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark')),
        toggleSound,
        testNotificationSound,
        setActiveTab,
        navigateMore,
        openMerchantReceipt,
        setSelectedCoinSymbol,
        toggleHideBalances: () => setHideBalances((prev) => !prev),
        pushToast,
        dismissToast,
        apiFetch,
        refreshUser,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
