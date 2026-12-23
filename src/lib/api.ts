import type {
  AdminOverview,
  AdminSlot,
  AdminStatus,
  AuthSession,
  MarketStats,
  PaidPlan,
  PaymentConfig,
  PaymentRecord,
  PlanDefinition,
  StockRecommendation,
} from '../types';

async function request<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data: unknown = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }
  if (!res.ok) {
    const msg =
      typeof data === 'object' && data !== null && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export const api = {
  getRecommendations(token?: string | null) {
    return request<{ recommendations: StockRecommendation[]; premiumUnlocked: boolean }>(
      '/api/recommendations',
      { method: 'GET' },
      token
    );
  },

  getStats() {
    return request<MarketStats>('/api/stats');
  },

  getAdminStatus() {
    return request<AdminStatus>('/api/admin/status');
  },

  setupAdmins(payload: {
    admin1Username: string;
    admin1Password: string;
    admin1Label?: string;
    admin2Username: string;
    admin2Password: string;
    admin2Label?: string;
  }) {
    return request<{ ok: boolean; status: AdminStatus }>('/api/admin/setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  adminLogin(payload: { slot: AdminSlot; username: string; password: string }) {
    return request<AuthSession>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  adminGoogleLogin(idToken: string) {
    return request<AuthSession>('/api/admin/google-login', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
  },

  addAdminGoogleEmail(email: string, token: string) {
    return request<{ adminGoogleEmails: Array<{ email: string; source: 'owner' | 'env' | 'desk' }> }>(
      '/api/admin/google-emails',
      { method: 'POST', body: JSON.stringify({ email }) },
      token
    );
  },

  removeAdminGoogleEmail(email: string, token: string) {
    return request<{ adminGoogleEmails: Array<{ email: string; source: 'owner' | 'env' | 'desk' }> }>(
      `/api/admin/google-emails/${encodeURIComponent(email)}`,
      { method: 'DELETE' },
      token
    );
  },

  registerUser(payload: { userId: string; displayName: string; phone?: string; password: string }) {
    return request<AuthSession>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  loginUser(payload: { userId: string; password: string }) {
    return request<AuthSession>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  exchangeGoogleToken(idToken: string) {
    return request<AuthSession>('/api/auth/google-session', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
  },

  getMe(token: string) {
    return request<Omit<AuthSession, 'token'>>('/api/auth/me', { method: 'GET' }, token);
  },

  createRecommendation(
    payload: {
      symbol: string;
      companyName: string;
      exchange: 'NSE' | 'BSE';
      sector: string;
      action: 'BUY' | 'SELL';
      horizon: 'INTRADAY' | 'SWING' | 'POSITIONAL';
      entryPrice: number;
      targetPrice: number;
      stopLoss: number;
      currentPrice?: number;
      tier: 'FREE' | 'PREMIUM';
      rationale: string;
      publishedDate?: string;
    },
    token: string
  ) {
    return request<{ recommendation: StockRecommendation }>(
      '/api/recommendations',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },

  updateRecommendation(
    id: string,
    payload: {
      currentPrice?: number;
      targetPrice?: number;
      stopLoss?: number;
      status?: 'ACTIVE' | 'SUCCESS' | 'FAILURE';
      tier?: 'FREE' | 'PREMIUM';
      rationale?: string;
      closedDate?: string;
    },
    token: string
  ) {
    return request<{ recommendation: StockRecommendation }>(
      `/api/recommendations/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token
    );
  },

  deleteRecommendation(id: string, token: string) {
    return request<{ ok: boolean }>(
      `/api/recommendations/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      token
    );
  },

  getAdminOverview(token: string) {
    return request<AdminOverview>('/api/admin/overview', { method: 'GET' }, token);
  },

  getPaymentConfig() {
    return request<PaymentConfig>('/api/payments/config');
  },

  createPaymentOrder(plan: PaidPlan, token: string) {
    return request<{
      orderId: string;
      amountInr: number;
      currency: string;
      keyId?: string;
      mode: 'razorpay' | 'sandbox';
      plan: PlanDefinition;
    }>('/api/payments/create-order', { method: 'POST', body: JSON.stringify({ plan }) }, token);
  },

  verifyPayment(
    payload: { orderId: string; paymentId: string; signature?: string; method?: string },
    token: string
  ) {
    return request<{ ok: boolean; payment: PaymentRecord; plan: PaidPlan; validUntil: string }>(
      '/api/payments/verify',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    );
  },

  getMyPayments(token: string) {
    return request<{ payments: PaymentRecord[] }>('/api/payments/my', { method: 'GET' }, token);
  },
};

export function formatInr(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export function formatDateShort(iso: string): string {
  if (!iso) return '—';
  const parts = iso.slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const m = months[Math.max(0, Number(parts[1]) - 1)];
  return `${Number(parts[2])} ${m} ${parts[0]}`;
}
