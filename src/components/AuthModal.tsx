import { useState } from 'react';
import { X, ArrowRight } from 'lucide-react';
import { api } from '../lib/api';
import { signInWithGooglePopup, syncFirebaseUserProfile } from '../lib/firebase';
import type { AuthSession } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (session: AuthSession) => void;
  onOpenAdmin: () => void;
}

export function AuthModal({ open, onClose, onAuthenticated, onOpenAdmin }: AuthModalProps) {
  const [tab, setTab] = useState<'userid' | 'google'>('google');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [userId, setUserId] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleGoogle() {
    setError(null);
    setLoading(true);
    try {
      const { user, idToken } = await signInWithGooglePopup();
      const session = await api.exchangeGoogleToken(idToken);
      try {
        await syncFirebaseUserProfile(user);
      } catch (err) {
        console.warn('Profile sync skipped:', err);
      }
      onAuthenticated(session);
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google sign-in was cancelled.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  async function handleUserIdSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session =
        mode === 'login'
          ? await api.loginUser({ userId: userId.trim(), password })
          : await api.registerUser({
              userId: userId.trim(),
              displayName: displayName.trim(),
              phone: phone.trim() || undefined,
              password,
            });
      onAuthenticated(session);
      onClose();
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 px-4 py-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="w-full max-w-md bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-slate-100">
          <div>
            <h2 id="auth-modal-title" className="text-lg font-semibold text-slate-900">
              Sign in to babafintek.com
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Access daily stock recommendations, history, and subscriptions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 pt-5">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setTab('google');
                setError(null);
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'google'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Google Account
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('userid');
                setError(null);
              }}
              className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === 'userid'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              User ID & Password
            </button>
          </div>
        </div>

        <div className="p-6">
          {error ? (
            <div className="mb-4 px-3.5 py-2.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          ) : null}

          {tab === 'google' ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">
                Sign in with your Google account to save watchlists, manage your Pro subscription, and unlock research calls across sessions.
              </p>
              <button
                type="button"
                onClick={() => void handleGoogle()}
                disabled={loading}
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
                <span>{loading ? 'Connecting to Google...' : 'Continue with Google'}</span>
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleUserIdSubmit(e)} className="space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>{mode === 'login' ? 'Sign in with your User ID' : 'Create a new User ID'}</span>
                <button
                  type="button"
                  onClick={() => {
                    setMode(mode === 'login' ? 'register' : 'login');
                    setError(null);
                  }}
                  className="font-medium text-slate-900 underline underline-offset-4 hover:text-slate-700"
                >
                  {mode === 'login' ? 'Create account' : 'Have an ID? Sign in'}
                </button>
              </div>

              <div>
                <label htmlFor="auth-userid" className="block text-xs font-medium text-slate-700 mb-1.5">
                  User ID
                </label>
                <input
                  id="auth-userid"
                  type="text"
                  required
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="e.g. arjun_investor"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
                />
              </div>

              {mode === 'register' ? (
                <>
                  <div>
                    <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Arjun Mehta"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Mobile Number (optional)
                    </label>
                    <input
                      id="auth-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98200 00000"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
                    />
                  </div>
                </>
              ) : null}

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors"
              >
                <span>
                  {loading
                    ? 'Please wait...'
                    : mode === 'login'
                      ? 'Sign In'
                      : 'Create Account'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>Research desk team member?</span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAdmin();
              }}
              className="font-medium text-slate-900 hover:underline underline-offset-4"
            >
              Open Admin Login
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
