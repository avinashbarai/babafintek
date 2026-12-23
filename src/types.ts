export type Exchange = 'NSE' | 'BSE';
export type TradeAction = 'BUY' | 'SELL';
export type TradeHorizon = 'INTRADAY' | 'SWING' | 'POSITIONAL';
export type CallStatus = 'ACTIVE' | 'SUCCESS' | 'FAILURE';
export type CallTier = 'FREE' | 'PREMIUM';
export type SubscriptionPlan = 'FREE' | 'PRO_MONTHLY' | 'PRO_ANNUAL';
export type PaidPlan = 'PRO_MONTHLY' | 'PRO_ANNUAL';
export type AdminSlot = 'admin1' | 'admin2';

export interface StockRecommendation {
  id: string;
  symbol: string;
  companyName: string;
  exchange: Exchange;
  sector: string;
  action: TradeAction;
  horizon: TradeHorizon;
  entryPrice: number;
  targetPrice: number;
  stopLoss: number;
  currentPrice: number;
  status: CallStatus;
  returnPct: number;
  tier: CallTier;
  rationale: string;
  publishedDate: string; // YYYY-MM-DD
  closedDate?: string;
  analystLabel: string;
  analystSlot?: AdminSlot;
  locked?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PerformancePoint {
  label: string;
  cumulativeReturn: number;
  success: number;
  failure: number;
}

export interface SectorStat {
  sector: string;
  total: number;
  success: number;
  failure: number;
  winRatePct: number;
  avgReturnPct: number;
}

export interface MarketStats {
  totalCalls: number;
  totalClosed: number;
  successCount: number;
  failureCount: number;
  activeCount: number;
  todayCount: number;
  todayDate: string;
  winRatePct: number;
  avgReturnPct: number;
  cumulativeReturnPct: number;
  bestCall: { symbol: string; returnPct: number; publishedDate: string } | null;
  worstCall: { symbol: string; returnPct: number; publishedDate: string } | null;
  monthlySeries: PerformancePoint[];
  sectorBreakdown: SectorStat[];
}

export interface AdminStatus {
  needsSetup: boolean;
  admin1Configured: boolean;
  admin2Configured: boolean;
  admin1Source: 'env' | 'claimed' | 'none';
  admin2Source: 'env' | 'claimed' | 'none';
  admin1Label: string;
  admin2Label: string;
}

export interface AuthSession {
  token: string;
  role: 'USER' | 'ADMIN';
  authProvider: 'google' | 'userid' | 'admin';
  userKey: string;
  displayName: string;
  userId?: string;
  email?: string;
  adminSlot?: AdminSlot;
  plan: SubscriptionPlan;
  validUntil?: string | null;
}

export interface PlanDefinition {
  id: PaidPlan;
  name: string;
  audience: string;
  priceInr: number;
  durationDays: number;
  billingLabel: string;
  features: string[];
}

export interface PaymentConfig {
  mode: 'razorpay' | 'sandbox';
  keyId?: string;
  plans: PlanDefinition[];
}

export interface PaymentRecord {
  id: string;
  userKey: string;
  displayName: string;
  plan: PaidPlan;
  amountInr: number;
  orderId: string;
  paymentId: string;
  method: string;
  mode: 'razorpay' | 'sandbox';
  status: 'PAID';
  validUntil: string;
  createdAt: string;
}

export interface AdminOverview {
  totalMembers: number;
  activeSubscribers: number;
  totalRevenueInr: number;
  todayPicksCount: number;
  maxDailyPicks: number;
  adminGoogleEmails: Array<{ email: string; source: 'owner' | 'env' | 'desk' }>;
  payments: PaymentRecord[];
  members: Array<{
    userKey: string;
    displayName: string;
    provider: 'google' | 'userid';
    identifier: string;
    plan: SubscriptionPlan;
    validUntil?: string | null;
    joinedAt: string;
  }>;
}
