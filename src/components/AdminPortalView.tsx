import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { api, formatDateShort, formatInr } from '../lib/api';
import { signInWithGooglePopup, syncFirebaseUserProfile } from '../lib/firebase';
import { SafeImage } from './SafeImage';
import type {
  AdminOverview,
  AdminSlot,
  AdminStatus,
  AuthSession,
  Exchange,
  StockRecommendation,
  TradeAction,
  TradeHorizon,
} from '../types';

interface AdminPortalViewProps {
  session: AuthSession | null;
  recommendations: StockRecommendation[];
  todayDate: string;
  onAdminAuthenticated: (session: AuthSession) => void;
  onRefreshData: () => Promise<void>;
  onSignOut: () => void;
}

const ADMIN1_IMG = '/src/assets/images/avatar_admin_one_1798039995400.jpg';
const ADMIN2_IMG = '/src/assets/images/avatar_admin_two_1798039996320.jpg';

export function AdminPortalView({
  session,
  recommendations,
  todayDate,
  onAdminAuthenticated,
  onRefreshData,
  onSignOut,
}: AdminPortalViewProps) {
  const [adminStatus, setAdminStatus] = useState<AdminStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [selectedSlot, setSelectedSlot] = useState<AdminSlot>('admin1');
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // First-run setup state
  const [a1User, setA1User] = useState('desk1_admin');
  const [a1Pass, setA1Pass] = useState('');
  const [a2User, setA2User] = useState('desk2_admin');
  const [a2Pass, setA2Pass] = useState('');

  // Admin workspace state
  const [subTab, setSubTab] = useState<'picks' | 'subscribers'>('picks');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [formMsg, setFormMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [publishing, setPublishing] = useState(false);

  // Publish form fields
  const [symbol, setSymbol] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [exchange, setExchange] = useState<Exchange>('NSE');
  const [sector, setSector] = useState('Banking');
  const [action, setAction] = useState<TradeAction>('BUY');
  const [horizon, setHorizon] = useState<TradeHorizon>('SWING');
  const [entryPrice, setEntryPrice] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [tier, setTier] = useState<'FREE' | 'PREMIUM'>('PREMIUM');
  const [rationale, setRationale] = useState('');
  const [publishedDate, setPublishedDate] = useState(todayDate);

  // Inline LTP price edit drafts
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  // Authorized Google admin emails management
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [emailMsg, setEmailMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);

  const isAdmin = session?.role === 'ADMIN';

  useEffect(() => {
    setPublishedDate(todayDate);
  }, [todayDate]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const s = await api.getAdminStatus();
        if (active) setAdminStatus(s);
      } catch {
        // ignore transient error
      } finally {
        if (active) setStatusLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isAdmin || !session) return;
    let active = true;
    async function loadOverview() {
      try {
        const data = await api.getAdminOverview(session!.token);
        if (active) setOverview(data);
      } catch {
        // ignore
      }
    }
    void loadOverview();
    return () => {
      active = false;
    };
  }, [isAdmin, session, recommendations.length]);

  async function handleSetupSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    if (a1User.trim().toLowerCase() === a2User.trim().toLowerCase()) {
      setAuthError('Desk 01 and Desk 02 must have different usernames.');
      return;
    }
    if (a1Pass === a2Pass) {
      setAuthError('Desk 01 and Desk 02 must use two different passwords.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await api.setupAdmins({
        admin1Username: a1User.trim(),
        admin1Password: a1Pass,
        admin2Username: a2User.trim(),
        admin2Password: a2Pass,
      });
      setAdminStatus(res.status);
      setLoginUser(a1User.trim());
      setA1Pass('');
      setA2Pass('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const adminSession = await api.adminLogin({
        slot: selectedSlot,
        username: loginUser.trim(),
        password: loginPass,
      });
      setLoginPass('');
      onAdminAuthenticated(adminSession);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleGoogleAdminLogin() {
    setAuthError(null);
    setGoogleBusy(true);
    try {
      const { user, idToken } = await signInWithGooglePopup();
      const adminSession = await api.adminGoogleLogin(idToken);
      try {
        await syncFirebaseUserProfile(user);
      } catch {
        // non-blocking profile sync
      }
      onAdminAuthenticated(adminSession);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google admin sign-in failed.');
    } finally {
      setGoogleBusy(false);
    }
  }

  async function handleAddGoogleAdmin(e: React.FormEvent) {
    e.preventDefault();
    if (!session) return;
    setEmailMsg(null);
    try {
      const res = await api.addAdminGoogleEmail(newAdminEmail.trim(), session.token);
      setOverview((prev) => (prev ? { ...prev, adminGoogleEmails: res.adminGoogleEmails } : prev));
      setNewAdminEmail('');
      setEmailMsg({ type: 'ok', text: 'Google admin email added.' });
    } catch (err) {
      setEmailMsg({ type: 'err', text: err instanceof Error ? err.message : 'Could not add email.' });
    }
  }

  async function handleRemoveGoogleAdmin(email: string) {
    if (!session) return;
    setEmailMsg(null);
    try {
      const res = await api.removeAdminGoogleEmail(email, session.token);
      setOverview((prev) => (prev ? { ...prev, adminGoogleEmails: res.adminGoogleEmails } : prev));
      setEmailMsg({ type: 'ok', text: 'Google admin email removed.' });
    } catch (err) {
      setEmailMsg({ type: 'err', text: err instanceof Error ? err.message : 'Could not remove email.' });
    }
  }

  async function handlePublishPick(e: React.FormEvent) {
    e.preventDefault();
    if (!session) return;
    setFormMsg(null);
    setPublishing(true);
    try {
      await api.createRecommendation(
        {
          symbol: symbol.trim().toUpperCase(),
          companyName: companyName.trim(),
          exchange,
          sector: sector.trim(),
          action,
          horizon,
          entryPrice: Number(entryPrice),
          targetPrice: Number(targetPrice),
          stopLoss: Number(stopLoss),
          tier,
          rationale: rationale.trim(),
          publishedDate,
        },
        session.token
      );
      setSymbol('');
      setCompanyName('');
      setEntryPrice('');
      setTargetPrice('');
      setStopLoss('');
      setRationale('');
      setFormMsg({ type: 'ok', text: 'Recommendation published successfully.' });
      await onRefreshData();
      const ov = await api.getAdminOverview(session.token);
      setOverview(ov);
    } catch (err) {
      setFormMsg({ type: 'err', text: err instanceof Error ? err.message : 'Could not publish pick.' });
    } finally {
      setPublishing(false);
    }
  }

  async function handleUpdateStatus(id: string, status: 'ACTIVE' | 'SUCCESS' | 'FAILURE') {
    if (!session) return;
    try {
      const draftVal = priceDrafts[id] ? Number(priceDrafts[id]) : undefined;
      await api.updateRecommendation(
        id,
        { status, currentPrice: draftVal && draftVal > 0 ? draftVal : undefined },
        session.token
      );
      await onRefreshData();
    } catch (err) {
      setFormMsg({ type: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    }
  }

  async function handleSavePrice(id: string) {
    if (!session) return;
    const num = Number(priceDrafts[id]);
    if (!Number.isFinite(num) || num <= 0) return;
    try {
      await api.updateRecommendation(id, { currentPrice: num }, session.token);
      setPriceDrafts((prev) => ({ ...prev, [id]: '' }));
      await onRefreshData();
    } catch (err) {
      setFormMsg({ type: 'err', text: err instanceof Error ? err.message : 'Price update failed.' });
    }
  }

  async function handleDelete(id: string) {
    if (!session) return;
    try {
      await api.deleteRecommendation(id, session.token);
      await onRefreshData();
    } catch (err) {
      setFormMsg({ type: 'err', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  }

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto px-6 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8">
          <p className="text-xs font-medium text-slate-500">Dual-Desk Research Access</p>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 mt-1">
            {adminStatus?.needsSetup ? 'Initialize Two Admin Accounts' : 'Admin Desk Sign-In'}
          </h1>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed">
            {adminStatus?.needsSetup
              ? 'No admin passwords are set in environment secrets yet. Claim separate credentials for Desk 01 and Desk 02 below (stored as salted scrypt hashes on the server).'
              : 'Select your desk and enter your individual username and password to publish daily picks and manage outcomes.'}
          </p>

          {authError ? (
            <div className="mt-5 px-3.5 py-2.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {authError}
            </div>
          ) : null}

          <div className="mt-6">
            <button
              type="button"
              onClick={() => void handleGoogleAdminLogin()}
              disabled={googleBusy || authBusy}
              className="w-full flex items-center justify-center gap-3 py-2.5 px-4 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#ffffff"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#E2E8F0"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
              </svg>
              <span>{googleBusy ? 'Verifying Google account...' : 'Continue with Google'}</span>
            </button>
            <p className="mt-2 text-xs text-slate-500 text-center">
              Restricted to approved admin Google accounts only.
            </p>
          </div>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs text-slate-400">or use Desk username &amp; password</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          {statusLoading ? (
            <div className="mt-4 h-40 bg-slate-100 rounded-lg animate-pulse" />
          ) : adminStatus?.needsSetup ? (
            <form onSubmit={(e) => void handleSetupSubmit(e)} className="space-y-6">
              <div className="p-4 border border-slate-200 rounded-lg space-y-3">
                <div className="flex items-center gap-3">
                  <SafeImage
                    src={ADMIN1_IMG}
                    alt="Desk 01"
                    className="w-9 h-9 rounded-md object-cover"
                    fallbackTitle="D1"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Admin 1 · Equity Strategy Desk</p>
                    <p className="text-xs text-slate-500">Separate username &amp; password</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={a1User}
                    onChange={(e) => setA1User(e.target.value)}
                    placeholder="Desk 1 Username"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={a1Pass}
                    onChange={(e) => setA1Pass(e.target.value)}
                    placeholder="Desk 1 Password"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="p-4 border border-slate-200 rounded-lg space-y-3">
                <div className="flex items-center gap-3">
                  <SafeImage
                    src={ADMIN2_IMG}
                    alt="Desk 02"
                    className="w-9 h-9 rounded-md object-cover"
                    fallbackTitle="D2"
                  />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Admin 2 · Quant Research Desk</p>
                    <p className="text-xs text-slate-500">Must differ from Admin 1 password</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={a2User}
                    onChange={(e) => setA2User(e.target.value)}
                    placeholder="Desk 2 Username"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={a2Pass}
                    onChange={(e) => setA2Pass(e.target.value)}
                    placeholder="Desk 2 Password"
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 px-4 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors"
              >
                {authBusy ? 'Saving credentials...' : 'Save Both Admin Accounts'}
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleLoginSubmit(e)} className="mt-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                {(['admin1', 'admin2'] as const).map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => {
                      setSelectedSlot(slot);
                      setAuthError(null);
                    }}
                    className={`flex items-center gap-3 p-3 rounded-lg border text-left transition-colors ${
                      selectedSlot === slot
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <SafeImage
                      src={slot === 'admin1' ? ADMIN1_IMG : ADMIN2_IMG}
                      alt={slot}
                      className="w-9 h-9 rounded-md object-cover shrink-0"
                      fallbackTitle={slot === 'admin1' ? 'D1' : 'D2'}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {slot === 'admin1' ? 'Admin 1' : 'Admin 2'}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {slot === 'admin1' ? 'Equity Strategy' : 'Quant Research'}
                      </p>
                    </div>
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="admin-user" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Username ({selectedSlot === 'admin1' ? 'Admin 1' : 'Admin 2'})
                </label>
                <input
                  id="admin-user"
                  type="text"
                  required
                  value={loginUser}
                  onChange={(e) => setLoginUser(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label htmlFor="admin-pass" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <input
                  id="admin-pass"
                  type="password"
                  required
                  value={loginPass}
                  onChange={(e) => setLoginPass(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 px-4 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors"
              >
                {authBusy ? 'Signing in...' : `Sign in as ${selectedSlot === 'admin1' ? 'Admin 1' : 'Admin 2'}`}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const countForSelectedDate = recommendations.filter((r) => r.publishedDate === publishedDate).length;

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Signed in as {session.displayName}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900 mt-1">
            Research Admin Desk
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setSubTab('picks')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subTab === 'picks' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Recommendations
            </button>
            <button
              type="button"
              onClick={() => setSubTab('subscribers')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                subTab === 'subscribers' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Subscribers &amp; Billing
            </button>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="px-3.5 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* Admin KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-white overflow-hidden">
        <div className="p-5 border-r border-b lg:border-b-0 border-slate-200">
          <p className="text-xs text-slate-500">Today&apos;s Daily Cap</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {overview ? `${overview.todayPicksCount} / ${overview.maxDailyPicks}` : '—'}
          </p>
        </div>
        <div className="p-5 lg:border-r border-b lg:border-b-0 border-slate-200">
          <p className="text-xs text-slate-500">Registered Members</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {overview?.totalMembers ?? 0}
          </p>
        </div>
        <div className="p-5 border-r border-slate-200">
          <p className="text-xs text-slate-500">Active Pro Subscribers</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
            {overview?.activeSubscribers ?? 0}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Total Revenue</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {formatInr(overview?.totalRevenueInr ?? 0)}
          </p>
        </div>
      </div>

      {subTab === 'picks' ? (
        <div className="space-y-8">
          {/* Publish New Pick Form */}
          <form
            onSubmit={(e) => void handlePublishPick(e)}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Publish Daily Recommendation</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Slot usage for {formatDateShort(publishedDate)}:{' '}
                  <span className="font-mono font-semibold text-slate-900">{countForSelectedDate} / 3</span>
                </p>
              </div>
              <input
                type="date"
                value={publishedDate}
                onChange={(e) => setPublishedDate(e.target.value)}
                aria-label="Published date"
                className="px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>

            {formMsg ? (
              <div
                className={`px-3.5 py-2.5 text-sm rounded-lg border ${
                  formMsg.type === 'ok'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-red-50 text-red-800 border-red-200'
                }`}
              >
                {formMsg.text}
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Symbol (e.g. RELIANCE)</label>
                <input
                  type="text"
                  required
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                  placeholder="RELIANCE"
                  className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Company Name</label>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Reliance Industries Ltd"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Sector</label>
                <input
                  type="text"
                  required
                  value={sector}
                  onChange={(e) => setSector(e.target.value)}
                  placeholder="Banking"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Exchange</label>
                <select
                  value={exchange}
                  onChange={(e) => setExchange(e.target.value as Exchange)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                >
                  <option value="NSE">NSE</option>
                  <option value="BSE">BSE</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Action</label>
                <select
                  value={action}
                  onChange={(e) => setAction(e.target.value as TradeAction)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="BUY">BUY</option>
                  <option value="SELL">SELL</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Horizon</label>
                <select
                  value={horizon}
                  onChange={(e) => setHorizon(e.target.value as TradeHorizon)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="INTRADAY">INTRADAY</option>
                  <option value="SWING">SWING</option>
                  <option value="POSITIONAL">POSITIONAL</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tier</label>
                <select
                  value={tier}
                  onChange={(e) => setTier(e.target.value as 'FREE' | 'PREMIUM')}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  <option value="PREMIUM">PREMIUM</option>
                  <option value="FREE">FREE</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Entry (₹)</label>
                <input
                  type="number"
                  required
                  step="0.05"
                  min="1"
                  value={entryPrice}
                  onChange={(e) => setEntryPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Target (₹)</label>
                <input
                  type="number"
                  required
                  step="0.05"
                  min="1"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Stop Loss (₹)</label>
                <input
                  type="number"
                  required
                  step="0.05"
                  min="1"
                  value={stopLoss}
                  onChange={(e) => setStopLoss(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Research Rationale</label>
              <textarea
                required
                minLength={10}
                maxLength={600}
                rows={2}
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                placeholder="Key technical level, volume confirmation, or fundamental catalyst..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={publishing || countForSelectedDate >= 3}
                className="px-5 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors"
              >
                {countForSelectedDate >= 3
                  ? 'Daily Limit Reached (3/3)'
                  : publishing
                    ? 'Publishing...'
                    : 'Publish Stock Pick'}
              </button>
            </div>
          </form>

          {/* Manage Calls Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Manage Recommendations &amp; Outcomes</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Stock</th>
                    <th className="py-3 px-4 text-right">Entry / LTP</th>
                    <th className="py-3 px-4">Update Price (₹)</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recommendations.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatDateShort(rec.publishedDate)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{rec.symbol}</div>
                        <div className="text-xs text-slate-500">
                          {rec.action} · {rec.tier} · T {formatInr(rec.targetPrice)} / SL {formatInr(rec.stopLoss)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                        <div className="text-slate-700">{formatInr(rec.entryPrice)}</div>
                        <div className={rec.returnPct >= 0 ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'}>
                          {formatInr(rec.currentPrice)} ({rec.returnPct >= 0 ? '+' : ''}
                          {rec.returnPct.toFixed(2)}%)
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            step="0.05"
                            placeholder={String(rec.currentPrice)}
                            value={priceDrafts[rec.id] || ''}
                            onChange={(e) =>
                              setPriceDrafts((prev) => ({ ...prev, [rec.id]: e.target.value }))
                            }
                            className="w-24 px-2 py-1 text-xs font-mono border border-slate-300 rounded"
                          />
                          <button
                            type="button"
                            onClick={() => void handleSavePrice(rec.id)}
                            className="px-2 py-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded"
                          >
                            Set
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                        {rec.status === 'SUCCESS' ? (
                          <span className="text-emerald-800">Success</span>
                        ) : rec.status === 'FAILURE' ? (
                          <span className="text-red-800">Failure</span>
                        ) : (
                          <span className="text-amber-800">Active</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleUpdateStatus(rec.id, 'SUCCESS')}
                            className="px-2 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded"
                          >
                            Win
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleUpdateStatus(rec.id, 'FAILURE')}
                            className="px-2 py-1 text-xs font-medium text-red-800 bg-red-50 hover:bg-red-100 border border-red-200 rounded"
                          >
                            Loss
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(rec.id)}
                            aria-label={`Delete ${rec.symbol}`}
                            className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Registered Members</h2>
            </div>
            {!overview || overview.members.length === 0 ? (
              <div className="p-8 text-sm text-slate-500 text-center">No members have registered yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-3 px-6">Member</th>
                      <th className="py-3 px-4">Auth</th>
                      <th className="py-3 px-4">Identifier</th>
                      <th className="py-3 px-4">Plan</th>
                      <th className="py-3 px-6 text-right">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overview.members.map((m) => (
                      <tr key={m.userKey}>
                        <td className="py-3 px-6 font-medium text-slate-900">{m.displayName}</td>
                        <td className="py-3 px-4 text-xs text-slate-600 capitalize">{m.provider}</td>
                        <td className="py-3 px-4 text-xs font-mono text-slate-600">{m.identifier}</td>
                        <td className="py-3 px-4 text-xs font-medium text-slate-900">{m.plan}</td>
                        <td className="py-3 px-6 text-right text-xs font-mono tabular-nums text-slate-500">
                          {formatDateShort(m.joinedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Verified Payments Ledger</h2>
            </div>
            {!overview || overview.payments.length === 0 ? (
              <div className="p-8 text-sm text-slate-500 text-center">No subscription payments recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-3 px-6">Date</th>
                      <th className="py-3 px-4">Member</th>
                      <th className="py-3 px-4">Order ID</th>
                      <th className="py-3 px-4">Plan</th>
                      <th className="py-3 px-4">Mode</th>
                      <th className="py-3 px-6 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overview.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 px-6 text-xs font-mono tabular-nums text-slate-500">
                          {formatDateShort(p.createdAt)}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-900">{p.displayName}</td>
                        <td className="py-3 px-4 text-xs font-mono text-slate-600">{p.orderId}</td>
                        <td className="py-3 px-4 text-xs text-slate-700">{p.plan}</td>
                        <td className="py-3 px-4 text-xs text-slate-500 capitalize">{p.mode}</td>
                        <td className="py-3 px-6 text-right font-mono tabular-nums font-medium text-slate-900">
                          {formatInr(p.amountInr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Authorized Google Admin Emails */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">Authorized Google Admin Accounts</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Add a second admin&apos;s Google email so they can sign in with Continue with Google.
              </p>
            </div>
            <div className="p-6 space-y-4">
              {emailMsg ? (
                <div
                  className={`px-3.5 py-2 text-xs rounded-lg border ${
                    emailMsg.type === 'ok'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-red-50 text-red-800 border-red-200'
                  }`}
                >
                  {emailMsg.text}
                </div>
              ) : null}

              <form onSubmit={(e) => void handleAddGoogleAdmin(e)} className="flex flex-col sm:flex-row gap-3">
                <input
                  type="email"
                  required
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="co-admin@gmail.com"
                  className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-slate-900"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Add Google Admin
                </button>
              </form>

              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {(overview?.adminGoogleEmails || []).map((item) => (
                  <li key={item.email} className="py-3 flex items-center justify-between gap-4 text-sm">
                    <div className="min-w-0">
                      <span className="font-mono text-slate-900 truncate">{item.email}</span>
                      <span className="text-xs text-slate-500 ml-2">
                        · {item.source === 'owner' ? 'Primary owner' : item.source === 'env' ? 'Environment secret' : 'Added by admin'}
                      </span>
                    </div>
                    {item.source === 'desk' ? (
                      <button
                        type="button"
                        onClick={() => void handleRemoveGoogleAdmin(item.email)}
                        className="text-xs font-medium text-red-700 hover:underline whitespace-nowrap shrink-0"
                      >
                        Remove
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
