import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Menu, X } from 'lucide-react';
import { AdminPortalView } from './components/AdminPortalView';
import { AuthModal } from './components/AuthModal';
import { CheckoutModal } from './components/CheckoutModal';
import { DailyPicksView } from './components/DailyPicksView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistoryView } from './components/HistoryView';
import { PerformanceView } from './components/PerformanceView';
import { PricingView } from './components/PricingView';
import { api } from './lib/api';
import {
  addToWatchlistFirestore,
  auth,
  loadWatchlistFromFirestore,
  removeFromWatchlistFirestore,
  signOutFirebase,
} from './lib/firebase';
import type {
  AuthSession,
  MarketStats,
  PaidPlan,
  PaymentConfig,
  PaymentRecord,
  StockRecommendation,
} from './types';

type ActiveRoute = 'picks' | 'history' | 'performance' | 'pricing' | 'admin';

export default function App() {
  const [route, setRoute] = useState<ActiveRoute>('picks');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState<PaidPlan | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [recommendations, setRecommendations] = useState<StockRecommendation[]>([]);
  const [premiumUnlocked, setPremiumUnlocked] = useState(false);
  const [stats, setStats] = useState<MarketStats | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [myPayments, setMyPayments] = useState<PaymentRecord[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 3500);
  }

  const refreshMarketData = useCallback(async (token?: string | null) => {
    const activeToken = token !== undefined ? token : session?.token;
    const [recData, statData] = await Promise.all([
      api.getRecommendations(activeToken),
      api.getStats(),
    ]);
    setRecommendations(recData.recommendations);
    setPremiumUnlocked(recData.premiumUnlocked);
    setStats(statData);
  }, [session?.token]);

  useEffect(() => {
    let mounted = true;
    async function boot() {
      try {
        const [recData, statData, pCfg] = await Promise.all([
          api.getRecommendations(null),
          api.getStats(),
          api.getPaymentConfig(),
        ]);
        if (!mounted) return;
        setRecommendations(recData.recommendations);
        setPremiumUnlocked(recData.premiumUnlocked);
        setStats(statData);
        setPaymentConfig(pCfg);
      } catch (err) {
        console.error('Failed to load initial data:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    void boot();
    return () => {
      mounted = false;
    };
  }, []);

  // Track Firebase Google auth readiness for Firestore watchlist sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUid(user?.uid || null);
      if (user?.uid) {
        void loadWatchlistFromFirestore(user.uid)
          .then((symbols) => setWatchlist(symbols))
          .catch(() => setWatchlist([]));
      } else {
        setWatchlist([]);
      }
    });
    return unsub;
  }, []);

  // Refresh receipts when signed in as user
  useEffect(() => {
    if (!session || session.role !== 'USER') {
      setMyPayments([]);
      return;
    }
    void api
      .getMyPayments(session.token)
      .then((res) => setMyPayments(res.payments))
      .catch(() => setMyPayments([]));
  }, [session]);

  async function handleAuthenticated(newSession: AuthSession) {
    setSession(newSession);
    await refreshMarketData(newSession.token);
    showToast(`Signed in as ${newSession.displayName}`);
  }

  async function handleSignOut() {
    setSession(null);
    setMyPayments([]);
    await signOutFirebase();
    await refreshMarketData(null);
    showToast('Signed out successfully');
  }

  async function handlePaymentSuccess(record: PaymentRecord, plan: PaidPlan, validUntil: string) {
    if (!session) return;
    const updated: AuthSession = { ...session, plan, validUntil };
    setSession(updated);
    setMyPayments((prev) => [record, ...prev]);
    await refreshMarketData(updated.token);
    showToast(`Subscription active: ${plan === 'PRO_ANNUAL' ? 'Pro Annual' : 'Pro Monthly'}`);
    setRoute('picks');
  }

  async function handleToggleWatchlist(symbol: string, exchange: 'NSE' | 'BSE') {
    if (!firebaseUid) return;
    const isSaved = watchlist.includes(symbol);
    try {
      if (isSaved) {
        await removeFromWatchlistFirestore(firebaseUid, symbol);
        setWatchlist((prev) => prev.filter((s) => s !== symbol));
      } else {
        await addToWatchlistFirestore(firebaseUid, symbol, exchange);
        setWatchlist((prev) => [...prev, symbol]);
      }
    } catch {
      showToast('Could not update watchlist.');
    }
  }

  const navItems: Array<{ id: ActiveRoute; label: string }> = [
    { id: 'picks', label: 'Daily Picks' },
    { id: 'history', label: 'History' },
    { id: 'performance', label: 'Performance' },
    { id: 'pricing', label: 'Pricing' },
    { id: 'admin', label: 'Admin' },
  ];

  function navigate(target: ActiveRoute) {
    setRoute(target);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
        {/* Top Bar Contract: 3 zones, gap-8, single-line controls */}
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
          <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
            {/* Zone 1: Single wordmark */}
            <button
              type="button"
              onClick={() => navigate('picks')}
              className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              babafintek.com
            </button>

            {/* Zone 2: 5 clean nav links */}
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b ${
                    route === item.id
                      ? 'text-slate-900 border-slate-900'
                      : 'border-transparent hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            {/* Zone 3: 1 primary action */}
            <div className="flex items-center gap-2 shrink-0">
              {session ? (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="px-4 py-2 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {session.displayName.split(' ')[0]} · Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              )}

              <button
                type="button"
                aria-label="Toggle navigation menu"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="md:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Mobile Drawer */}
          {mobileMenuOpen ? (
            <nav className="md:hidden border-t border-slate-200 bg-white px-6 py-3 flex flex-col gap-1">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`py-2.5 text-left text-sm font-medium rounded-lg px-2 ${
                    route === item.id ? 'bg-slate-100 text-slate-900' : 'text-slate-600'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          ) : null}
        </header>

        {/* Main Content */}
        <main className="flex-1">
          {route === 'picks' ? (
            <DailyPicksView
              recommendations={recommendations}
              stats={stats}
              loading={loading}
              session={session}
              premiumUnlocked={premiumUnlocked}
              watchlist={watchlist}
              onToggleWatchlist={(sym, ex) => void handleToggleWatchlist(sym, ex)}
              onOpenPricing={() => navigate('pricing')}
              onOpenHistory={() => navigate('history')}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          ) : null}

          {route === 'history' ? (
            <HistoryView
              recommendations={recommendations}
              loading={loading}
              onOpenPricing={() => navigate('pricing')}
            />
          ) : null}

          {route === 'performance' ? <PerformanceView stats={stats} loading={loading} /> : null}

          {route === 'pricing' ? (
            <PricingView
              paymentConfig={paymentConfig}
              session={session}
              myPayments={myPayments}
              onSelectPlan={(plan) => setCheckoutPlan(plan)}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          ) : null}

          {route === 'admin' ? (
            <AdminPortalView
              session={session}
              recommendations={recommendations}
              todayDate={stats?.todayDate || new Date().toISOString().slice(0, 10)}
              onAdminAuthenticated={(s) => void handleAuthenticated(s)}
              onRefreshData={() => refreshMarketData(session?.token)}
              onSignOut={() => void handleSignOut()}
            />
          ) : null}
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-200 bg-white mt-auto">
          <div className="max-w-[1200px] mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
            <div>
              <span className="font-semibold text-slate-900">babafintek.com</span>
              <span className="mx-2">·</span>
              <span>Indian Equity Research for NSE &amp; BSE</span>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <button type="button" onClick={() => navigate('history')} className="hover:text-slate-900">
                Track Record
              </button>
              <button type="button" onClick={() => navigate('pricing')} className="hover:text-slate-900">
                Pricing
              </button>
              <button type="button" onClick={() => navigate('admin')} className="hover:text-slate-900">
                Admin Desk
              </button>
              <span>Investments involve market risk. Research is for educational purposes.</span>
            </div>
          </div>
        </footer>

        {/* Modals */}
        <AuthModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          onAuthenticated={(s) => void handleAuthenticated(s)}
          onOpenAdmin={() => navigate('admin')}
        />

        <CheckoutModal
          open={Boolean(checkoutPlan)}
          planId={checkoutPlan}
          session={session}
          paymentConfig={paymentConfig}
          onClose={() => setCheckoutPlan(null)}
          onRequireSignIn={() => setAuthModalOpen(true)}
          onPaymentSuccess={(rec, plan, validUntil) => void handlePaymentSuccess(rec, plan, validUntil)}
        />

        {/* Quiet Toast */}
        {toast ? (
          <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg shadow-lg">
            {toast}
          </div>
        ) : null}
      </div>
    </ErrorBoundary>
  );
}
