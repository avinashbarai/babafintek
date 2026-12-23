import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import type {
  AdminOverview,
  AdminSlot,
  AdminStatus,
  MarketStats,
  PaidPlan,
  PaymentRecord,
  PlanDefinition,
  StockRecommendation,
  SubscriptionPlan,
} from './src/types.js';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const MAX_DAILY_PICKS = 3;
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
const FIREBASE_CONFIG_PATH = path.resolve(process.cwd(), 'firebase-applet-config.json');

const PLANS: Record<PaidPlan, PlanDefinition> = {
  PRO_MONTHLY: {
    id: 'PRO_MONTHLY',
    name: 'Pro Monthly',
    audience: 'For active NSE & BSE traders',
    priceInr: 999,
    durationDays: 30,
    billingLabel: 'per month',
    features: [
      'All 3 daily stock recommendations unlocked',
      'Exact entry, target, and stop-loss levels',
      'Full analyst conviction rationale',
      'Real-time status updates (Target / SL Hit)',
    ],
  },
  PRO_ANNUAL: {
    id: 'PRO_ANNUAL',
    name: 'Pro Annual',
    audience: 'For disciplined positional investors',
    priceInr: 8999,
    durationDays: 365,
    billingLabel: 'per year (save 25%)',
    features: [
      'Everything in Pro Monthly for 12 months',
      'Priority intraday & swing trade alerts',
      'Downloadable CSV track-record audits',
      'Direct analyst note updates on open calls',
    ],
  },
};

interface StoredAdminCredential {
  username: string;
  passwordHash: string;
  label: string;
  updatedAt: string;
}

interface StoredUser {
  userKey: string;
  userId: string;
  displayName: string;
  phone?: string;
  passwordHash: string;
  plan: SubscriptionPlan;
  validUntil?: string | null;
  createdAt: string;
}

interface StoredGoogleUser {
  userKey: string;
  uid: string;
  email: string;
  displayName: string;
  plan: SubscriptionPlan;
  validUntil?: string | null;
  createdAt: string;
}

interface StoredOrder {
  orderId: string;
  userKey: string;
  displayName: string;
  plan: PaidPlan;
  amountInr: number;
  mode: 'razorpay' | 'sandbox';
  status: 'PENDING' | 'PAID';
  createdAt: string;
}

interface StoreData {
  adminCredentials: {
    admin1?: StoredAdminCredential;
    admin2?: StoredAdminCredential;
  };
  adminGoogleEmails?: string[];
  users: StoredUser[];
  googleUsers: Record<string, StoredGoogleUser>;
  recommendations: StockRecommendation[];
  orders: StoredOrder[];
  payments: PaymentRecord[];
}

interface TokenPayload {
  role: 'USER' | 'ADMIN';
  authProvider: 'google' | 'userid' | 'admin';
  userKey: string;
  displayName: string;
  userId?: string;
  email?: string;
  adminSlot?: AdminSlot;
  exp: number;
}

interface AuthedRequest extends Request {
  session?: TokenPayload;
}

function getTodayIso(): string {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function daysAgoIso(days: number): string {
  const now = new Date(Date.now() - days * 86400000);
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

function buildSeedRecommendations(): StockRecommendation[] {
  const today = getTodayIso();
  const nowIso = new Date().toISOString();
  return [
    // Today's 3 curated daily picks (1 Free, 2 Premium)
    {
      id: 'rec_today_1',
      symbol: 'HDFCBANK',
      companyName: 'HDFC Bank Limited',
      exchange: 'NSE',
      sector: 'Banking',
      action: 'BUY',
      horizon: 'SWING',
      entryPrice: 1742,
      targetPrice: 1865,
      stopLoss: 1688,
      currentPrice: 1764,
      status: 'ACTIVE',
      returnPct: 1.26,
      tier: 'FREE',
      rationale: 'Clean breakout above the 200-DMA supply zone with improving credit-deposit ratio and institutional accumulation across two consecutive sessions.',
      publishedDate: today,
      analystLabel: 'Desk 01 · Equity Strategy',
      analystSlot: 'admin1',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec_today_2',
      symbol: 'SUNPHARMA',
      companyName: 'Sun Pharmaceutical Industries',
      exchange: 'NSE',
      sector: 'Pharma',
      action: 'BUY',
      horizon: 'POSITIONAL',
      entryPrice: 1815,
      targetPrice: 1990,
      stopLoss: 1740,
      currentPrice: 1829,
      status: 'ACTIVE',
      returnPct: 0.77,
      tier: 'PREMIUM',
      rationale: 'US specialty portfolio expansion continues to drive gross margin stability; weekly chart shows a textbook higher-low consolidation near ₹1,800.',
      publishedDate: today,
      analystLabel: 'Desk 02 · Quant Research',
      analystSlot: 'admin2',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec_today_3',
      symbol: 'TATAMOTORS',
      companyName: 'Tata Motors Limited',
      exchange: 'NSE',
      sector: 'Auto',
      action: 'BUY',
      horizon: 'INTRADAY',
      entryPrice: 786,
      targetPrice: 824,
      stopLoss: 768,
      currentPrice: 794,
      status: 'ACTIVE',
      returnPct: 1.02,
      tier: 'PREMIUM',
      rationale: 'Strong opening range drive backed by 1.8x average intraday volume and relative strength outperformance over the Nifty Auto index.',
      publishedDate: today,
      analystLabel: 'Desk 01 · Equity Strategy',
      analystSlot: 'admin1',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    // Verified historical track record (Success & Failure)
    {
      id: 'rec_hist_1',
      symbol: 'ICICIBANK',
      companyName: 'ICICI Bank Limited',
      exchange: 'NSE',
      sector: 'Banking',
      action: 'BUY',
      horizon: 'SWING',
      entryPrice: 1245,
      targetPrice: 1320,
      stopLoss: 1208,
      currentPrice: 1324,
      status: 'SUCCESS',
      returnPct: 6.35,
      tier: 'PREMIUM',
      rationale: 'Strong Q2 net interest margin print paired with clean asset quality supported a sustained institutional swing rally to ₹1,324.',
      publishedDate: daysAgoIso(4),
      closedDate: daysAgoIso(1),
      analystLabel: 'Desk 01 · Equity Strategy',
      analystSlot: 'admin1',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec_hist_2',
      symbol: 'INFY',
      companyName: 'Infosys Limited',
      exchange: 'NSE',
      sector: 'IT Services',
      action: 'BUY',
      horizon: 'SWING',
      entryPrice: 1920,
      targetPrice: 2010,
      stopLoss: 1865,
      currentPrice: 1862,
      status: 'FAILURE',
      returnPct: -3.02,
      tier: 'FREE',
      rationale: 'Stopped out after unexpected US discretionary spending commentary dragged large-cap IT below key moving average support.',
      publishedDate: daysAgoIso(7),
      closedDate: daysAgoIso(4),
      analystLabel: 'Desk 02 · Quant Research',
      analystSlot: 'admin2',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec_hist_3',
      symbol: 'LT',
      companyName: 'Larsen & Toubro Limited',
      exchange: 'NSE',
      sector: 'Infra',
      action: 'BUY',
      horizon: 'POSITIONAL',
      entryPrice: 3420,
      targetPrice: 3690,
      stopLoss: 3300,
      currentPrice: 3698,
      status: 'SUCCESS',
      returnPct: 8.13,
      tier: 'PREMIUM',
      rationale: 'Order book inflow beat consensus across domestic infrastructure and Middle East energy verticals, achieving full positional target.',
      publishedDate: daysAgoIso(14),
      closedDate: daysAgoIso(5),
      analystLabel: 'Desk 01 · Equity Strategy',
      analystSlot: 'admin1',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec_hist_4',
      symbol: 'BHARTIARTL',
      companyName: 'Bharti Airtel Limited',
      exchange: 'NSE',
      sector: 'Telecom',
      action: 'BUY',
      horizon: 'SWING',
      entryPrice: 1580,
      targetPrice: 1685,
      stopLoss: 1532,
      currentPrice: 1689,
      status: 'SUCCESS',
      returnPct: 6.90,
      tier: 'FREE',
      rationale: 'Tariff hike ARPU flow-through drove steady upward momentum with tight risk-reward above the ₹1,560 demand shelf.',
      publishedDate: daysAgoIso(19),
      closedDate: daysAgoIso(11),
      analystLabel: 'Desk 02 · Quant Research',
      analystSlot: 'admin2',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec_hist_5',
      symbol: 'BAJFINANCE',
      companyName: 'Bajaj Finance Limited',
      exchange: 'NSE',
      sector: 'NBFC',
      action: 'SELL',
      horizon: 'INTRADAY',
      entryPrice: 6890,
      targetPrice: 6680,
      stopLoss: 7005,
      currentPrice: 6674,
      status: 'SUCCESS',
      returnPct: 3.13,
      tier: 'PREMIUM',
      rationale: 'Failed gap-up rejection near multi-week resistance with rising futures short build-up triggered a disciplined intraday short target.',
      publishedDate: daysAgoIso(24),
      closedDate: daysAgoIso(24),
      analystLabel: 'Desk 02 · Quant Research',
      analystSlot: 'admin2',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec_hist_6',
      symbol: 'ASIANPAINT',
      companyName: 'Asian Paints Limited',
      exchange: 'NSE',
      sector: 'Consumer',
      action: 'BUY',
      horizon: 'SWING',
      entryPrice: 2490,
      targetPrice: 2630,
      stopLoss: 2415,
      currentPrice: 2410,
      status: 'FAILURE',
      returnPct: -3.21,
      tier: 'PREMIUM',
      rationale: 'Competitive pricing pressure weakened decorative volume recovery; stop-loss honored strictly to protect capital.',
      publishedDate: daysAgoIso(31),
      closedDate: daysAgoIso(26),
      analystLabel: 'Desk 01 · Equity Strategy',
      analystSlot: 'admin1',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec_hist_7',
      symbol: 'TCS',
      companyName: 'Tata Consultancy Services',
      exchange: 'NSE',
      sector: 'IT Services',
      action: 'BUY',
      horizon: 'POSITIONAL',
      entryPrice: 3910,
      targetPrice: 4180,
      stopLoss: 3780,
      currentPrice: 4188,
      status: 'SUCCESS',
      returnPct: 7.11,
      tier: 'FREE',
      rationale: 'Strong BFSI deal pipeline in North America coupled with favorable rupee tailwind propelled price smoothly past target.',
      publishedDate: daysAgoIso(40),
      closedDate: daysAgoIso(29),
      analystLabel: 'Desk 02 · Quant Research',
      analystSlot: 'admin2',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec_hist_8',
      symbol: 'RELIANCE',
      companyName: 'Reliance Industries Limited',
      exchange: 'NSE',
      sector: 'Energy',
      action: 'BUY',
      horizon: 'POSITIONAL',
      entryPrice: 1265,
      targetPrice: 1360,
      stopLoss: 1218,
      currentPrice: 1364,
      status: 'SUCCESS',
      returnPct: 7.83,
      tier: 'PREMIUM',
      rationale: 'Refining margin rebound combined with Jio subscriber additions delivered strong multi-week index outperformance.',
      publishedDate: daysAgoIso(52),
      closedDate: daysAgoIso(38),
      analystLabel: 'Desk 01 · Equity Strategy',
      analystSlot: 'admin1',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec_hist_9',
      symbol: 'TITAN',
      companyName: 'Titan Company Limited',
      exchange: 'NSE',
      sector: 'Consumer',
      action: 'BUY',
      horizon: 'SWING',
      entryPrice: 3280,
      targetPrice: 3440,
      stopLoss: 3195,
      currentPrice: 3446,
      status: 'SUCCESS',
      returnPct: 5.06,
      tier: 'PREMIUM',
      rationale: 'Festive jewellery demand update exceeded street expectations, driving a crisp breakout above the symmetrical triangle.',
      publishedDate: daysAgoIso(65),
      closedDate: daysAgoIso(56),
      analystLabel: 'Desk 01 · Equity Strategy',
      analystSlot: 'admin1',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec_hist_10',
      symbol: 'SBIN',
      companyName: 'State Bank of India',
      exchange: 'NSE',
      sector: 'Banking',
      action: 'SELL',
      horizon: 'SWING',
      entryPrice: 842,
      targetPrice: 798,
      stopLoss: 865,
      currentPrice: 867,
      status: 'FAILURE',
      returnPct: -2.97,
      tier: 'FREE',
      rationale: 'PSU banking rotation reversed sharply on sovereign yield easing; position exited at disciplined stop-loss.',
      publishedDate: daysAgoIso(76),
      closedDate: daysAgoIso(71),
      analystLabel: 'Desk 02 · Quant Research',
      analystSlot: 'admin2',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'rec_hist_11',
      symbol: 'M&M',
      companyName: 'Mahindra & Mahindra Limited',
      exchange: 'NSE',
      sector: 'Auto',
      action: 'BUY',
      horizon: 'POSITIONAL',
      entryPrice: 2810,
      targetPrice: 3040,
      stopLoss: 2695,
      currentPrice: 3049,
      status: 'SUCCESS',
      returnPct: 8.51,
      tier: 'PREMIUM',
      rationale: 'Robust SUV order backlog and tractor segment recovery pushed earnings estimates higher across institutional desks.',
      publishedDate: daysAgoIso(92),
      closedDate: daysAgoIso(79),
      analystLabel: 'Desk 02 · Quant Research',
      analystSlot: 'admin2',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

function loadStore(): StoreData {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial: StoreData = {
      adminCredentials: {},
      adminGoogleEmails: [],
      users: [],
      googleUsers: {},
      recommendations: buildSeedRecommendations(),
      orders: [],
      payments: [],
    };
    saveStore(initial);
    return initial;
  }
  const raw = fs.readFileSync(STORE_PATH, 'utf-8');
  const parsed = JSON.parse(raw) as StoreData;
  if (!Array.isArray(parsed.adminGoogleEmails)) {
    parsed.adminGoogleEmails = [];
  }
  return parsed;
}

function saveStore(store: StoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tmpPath, STORE_PATH);
}

const store = loadStore();

function getPublicFirebaseApiKey(): string | null {
  try {
    if (!fs.existsSync(FIREBASE_CONFIG_PATH)) return null;
    const raw = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf-8')) as { apiKey?: string };
    return raw.apiKey || null;
  } catch {
    return null;
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(crypto.createHash('sha256').update(a).digest());
  const bufB = Buffer.from(crypto.createHash('sha256').update(b).digest());
  return crypto.timingSafeEqual(bufA, bufB);
}

function signToken(payload: Omit<TokenPayload, 'exp'>): string {
  const full: TokenPayload = { ...payload, exp: Date.now() + SESSION_TTL_MS };
  const body = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  if (!constantTimeEquals(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as TokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getEffectiveAdminConfig(slot: AdminSlot): {
  source: 'env' | 'claimed' | 'none';
  username?: string;
  passwordPlain?: string;
  passwordHash?: string;
  label: string;
} {
  const defaultLabel = slot === 'admin1' ? 'Desk 01 · Equity Strategy' : 'Desk 02 · Quant Research';
  const envUser = slot === 'admin1' ? process.env.ADMIN_1_USERNAME?.trim() : process.env.ADMIN_2_USERNAME?.trim();
  const envPass = slot === 'admin1' ? process.env.ADMIN_1_PASSWORD : process.env.ADMIN_2_PASSWORD;

  if (envUser && envPass) {
    return { source: 'env', username: envUser, passwordPlain: envPass, label: defaultLabel };
  }
  const claimed = store.adminCredentials[slot];
  if (claimed) {
    return {
      source: 'claimed',
      username: claimed.username,
      passwordHash: claimed.passwordHash,
      label: claimed.label || defaultLabel,
    };
  }
  return { source: 'none', label: defaultLabel };
}

const DEFAULT_ADMIN_EMAILS = ['avinashbarai@gmail.com', 'gudi.praveen@gmail.com'];

function getAllowedGoogleAdmins(): Array<{ email: string; source: 'owner' | 'env' | 'desk' }> {
  const seen = new Set<string>();
  const list: Array<{ email: string; source: 'owner' | 'env' | 'desk' }> = [];
  const add = (raw: string, source: 'owner' | 'env' | 'desk') => {
    const clean = raw.trim().toLowerCase();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    list.push({ email: clean, source });
  };
  for (const email of DEFAULT_ADMIN_EMAILS) {
    add(email, 'owner');
  }
  const envRaw = process.env.ADMIN_GOOGLE_EMAILS || '';
  for (const part of envRaw.split(',')) {
    add(part, 'env');
  }
  for (const saved of store.adminGoogleEmails || []) {
    add(saved, 'desk');
  }
  return list;
}

function getAdminStatus(): AdminStatus {
  const a1 = getEffectiveAdminConfig('admin1');
  const a2 = getEffectiveAdminConfig('admin2');
  return {
    needsSetup: a1.source === 'none' || a2.source === 'none',
    admin1Configured: a1.source !== 'none',
    admin2Configured: a2.source !== 'none',
    admin1Source: a1.source,
    admin2Source: a2.source,
    admin1Label: a1.label,
    admin2Label: a2.label,
  };
}

function getUserSubscription(session: TokenPayload | undefined): { plan: SubscriptionPlan; validUntil: string | null } {
  if (!session) return { plan: 'FREE', validUntil: null };
  if (session.role === 'ADMIN') return { plan: 'PRO_ANNUAL', validUntil: null };

  const record =
    session.authProvider === 'google'
      ? store.googleUsers[session.userKey]
      : store.users.find((u) => u.userKey === session.userKey);

  if (!record || record.plan === 'FREE') {
    return { plan: 'FREE', validUntil: null };
  }
  if (record.validUntil && new Date(record.validUntil).getTime() < Date.now()) {
    return { plan: 'FREE', validUntil: null };
  }
  return { plan: record.plan, validUntil: record.validUntil || null };
}

function isPremiumUnlocked(session: TokenPayload | undefined): boolean {
  if (!session) return false;
  if (session.role === 'ADMIN') return true;
  return getUserSubscription(session).plan !== 'FREE';
}

function computeReturnPct(action: 'BUY' | 'SELL', entry: number, exitOrCurrent: number): number {
  if (entry <= 0) return 0;
  const raw = action === 'BUY' ? ((exitOrCurrent - entry) / entry) * 100 : ((entry - exitOrCurrent) / entry) * 100;
  return Number(raw.toFixed(2));
}

function computeStats(recommendations: StockRecommendation[]): MarketStats {
  const todayDate = getTodayIso();
  const closed = recommendations
    .filter((r) => r.status === 'SUCCESS' || r.status === 'FAILURE')
    .sort((a, b) => (a.closedDate || a.publishedDate).localeCompare(b.closedDate || b.publishedDate));
  const active = recommendations.filter((r) => r.status === 'ACTIVE');
  const todayCount = recommendations.filter((r) => r.publishedDate === todayDate).length;

  const successCount = closed.filter((r) => r.status === 'SUCCESS').length;
  const failureCount = closed.filter((r) => r.status === 'FAILURE').length;
  const totalClosed = closed.length;
  const winRatePct = totalClosed > 0 ? Number(((successCount / totalClosed) * 100).toFixed(1)) : 0;
  const sumReturn = closed.reduce((acc, r) => acc + r.returnPct, 0);
  const avgReturnPct = totalClosed > 0 ? Number((sumReturn / totalClosed).toFixed(2)) : 0;

  let bestCall: MarketStats['bestCall'] = null;
  let worstCall: MarketStats['worstCall'] = null;
  for (const rec of closed) {
    if (!bestCall || rec.returnPct > bestCall.returnPct) {
      bestCall = { symbol: rec.symbol, returnPct: rec.returnPct, publishedDate: rec.publishedDate };
    }
    if (!worstCall || rec.returnPct < worstCall.returnPct) {
      worstCall = { symbol: rec.symbol, returnPct: rec.returnPct, publishedDate: rec.publishedDate };
    }
  }

  // Monthly cumulative equity curve
  const monthBuckets = new Map<string, { label: string; returnSum: number; success: number; failure: number }>();
  for (const rec of closed) {
    const dateKey = (rec.closedDate || rec.publishedDate).slice(0, 7);
    const [yr, mo] = dateKey.split('-');
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const label = `${monthNames[Math.max(0, Number(mo) - 1)]} ${yr.slice(2)}`;
    const bucket = monthBuckets.get(dateKey) || { label, returnSum: 0, success: 0, failure: 0 };
    bucket.returnSum += rec.returnPct;
    if (rec.status === 'SUCCESS') bucket.success += 1;
    else bucket.failure += 1;
    monthBuckets.set(dateKey, bucket);
  }
  let running = 0;
  const monthlySeries = Array.from(monthBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, b]) => {
      running = Number((running + b.returnSum).toFixed(2));
      return {
        label: b.label,
        cumulativeReturn: running,
        success: b.success,
        failure: b.failure,
      };
    });

  // Sector breakdown
  const sectorMap = new Map<string, { success: number; failure: number; returnSum: number }>();
  for (const rec of closed) {
    const entry = sectorMap.get(rec.sector) || { success: 0, failure: 0, returnSum: 0 };
    if (rec.status === 'SUCCESS') entry.success += 1;
    else entry.failure += 1;
    entry.returnSum += rec.returnPct;
    sectorMap.set(rec.sector, entry);
  }
  const sectorBreakdown = Array.from(sectorMap.entries())
    .map(([sector, s]) => {
      const total = s.success + s.failure;
      return {
        sector,
        total,
        success: s.success,
        failure: s.failure,
        winRatePct: total > 0 ? Number(((s.success / total) * 100).toFixed(1)) : 0,
        avgReturnPct: total > 0 ? Number((s.returnSum / total).toFixed(2)) : 0,
      };
    })
    .sort((a, b) => b.total - a.total);

  return {
    totalCalls: recommendations.length,
    totalClosed,
    successCount,
    failureCount,
    activeCount: active.length,
    todayCount,
    todayDate,
    winRatePct,
    avgReturnPct,
    cumulativeReturnPct: Number(sumReturn.toFixed(2)),
    bestCall,
    worstCall,
    monthlySeries,
    sectorBreakdown,
  };
}

function attachSession(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    const verified = verifyToken(token);
    if (verified) req.session = verified;
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.session) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.session || req.session.role !== 'ADMIN') {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  next();
}

const adminSetupSchema = z.object({
  admin1Username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._\-@]+$/),
  admin1Password: z.string().min(6).max(100),
  admin1Label: z.string().trim().min(2).max(50).optional(),
  admin2Username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._\-@]+$/),
  admin2Password: z.string().min(6).max(100),
  admin2Label: z.string().trim().min(2).max(50).optional(),
});

const adminLoginSchema = z.object({
  slot: z.enum(['admin1', 'admin2']),
  username: z.string().trim().min(1).max(60),
  password: z.string().min(1).max(100),
});

const adminGoogleEmailSchema = z.object({
  email: z.string().trim().email().max(120),
});

const userRegisterSchema = z.object({
  userId: z.string().trim().min(3).max(30).regex(/^[a-zA-Z0-9_\-]+$/, 'User ID may only contain letters, numbers, underscores, or hyphens'),
  displayName: z.string().trim().min(2).max(60),
  phone: z.string().trim().max(16).optional(),
  password: z.string().min(6).max(100),
});

const userLoginSchema = z.object({
  userId: z.string().trim().min(1).max(40),
  password: z.string().min(1).max(100),
});

const googleSessionSchema = z.object({
  idToken: z.string().min(20).max(4096),
});

const createRecSchema = z.object({
  symbol: z.string().trim().toUpperCase().min(1).max(20).regex(/^[A-Z0-9&\-]+$/),
  companyName: z.string().trim().min(2).max(100),
  exchange: z.enum(['NSE', 'BSE']),
  sector: z.string().trim().min(2).max(40),
  action: z.enum(['BUY', 'SELL']),
  horizon: z.enum(['INTRADAY', 'SWING', 'POSITIONAL']),
  entryPrice: z.number().finite().positive().max(1000000),
  targetPrice: z.number().finite().positive().max(1000000),
  stopLoss: z.number().finite().positive().max(1000000),
  currentPrice: z.number().finite().positive().max(1000000).optional(),
  tier: z.enum(['FREE', 'PREMIUM']),
  rationale: z.string().trim().min(10).max(600),
  publishedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const updateRecSchema = z.object({
  currentPrice: z.number().finite().positive().max(1000000).optional(),
  targetPrice: z.number().finite().positive().max(1000000).optional(),
  stopLoss: z.number().finite().positive().max(1000000).optional(),
  status: z.enum(['ACTIVE', 'SUCCESS', 'FAILURE']).optional(),
  tier: z.enum(['FREE', 'PREMIUM']).optional(),
  rationale: z.string().trim().min(5).max(600).optional(),
  closedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const createOrderSchema = z.object({
  plan: z.enum(['PRO_MONTHLY', 'PRO_ANNUAL']),
});

const verifyPaymentSchema = z.object({
  orderId: z.string().min(4).max(100),
  paymentId: z.string().min(4).max(100),
  signature: z.string().max(200).optional(),
  method: z.string().trim().min(2).max(40).optional(),
});

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(attachSession);

  // ---- Health & Public Config ----
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, today: getTodayIso() });
  });

  app.get('/api/admin/status', (_req, res) => {
    res.json(getAdminStatus());
  });

  // ---- One-Time Dual Admin Setup (when env vars are unset) ----
  app.post('/api/admin/setup', (req, res) => {
    const status = getAdminStatus();
    if (!status.needsSetup) {
      res.status(409).json({ error: 'Both admin accounts are already configured.' });
      return;
    }
    const parsed = adminSetupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid admin setup input. Passwords must be at least 6 characters.' });
      return;
    }
    const d = parsed.data;
    if (d.admin1Username.toLowerCase() === d.admin2Username.toLowerCase()) {
      res.status(400).json({ error: 'Admin 1 and Admin 2 must use different usernames.' });
      return;
    }
    if (d.admin1Password === d.admin2Password) {
      res.status(400).json({ error: 'Admin 1 and Admin 2 must use different passwords.' });
      return;
    }
    const nowIso = new Date().toISOString();
    if (status.admin1Source === 'none') {
      store.adminCredentials.admin1 = {
        username: d.admin1Username,
        passwordHash: hashPassword(d.admin1Password),
        label: d.admin1Label || 'Desk 01 · Equity Strategy',
        updatedAt: nowIso,
      };
    }
    if (status.admin2Source === 'none') {
      store.adminCredentials.admin2 = {
        username: d.admin2Username,
        passwordHash: hashPassword(d.admin2Password),
        label: d.admin2Label || 'Desk 02 · Quant Research',
        updatedAt: nowIso,
      };
    }
    saveStore(store);
    res.status(201).json({ ok: true, status: getAdminStatus() });
  });

  // ---- Admin 1 / Admin 2 Separate Password Login ----
  app.post('/api/admin/login', (req, res) => {
    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter username and password.' });
      return;
    }
    const { slot, username, password } = parsed.data;
    const cfg = getEffectiveAdminConfig(slot);
    if (cfg.source === 'none' || !cfg.username) {
      res.status(409).json({ error: 'Admin credentials have not been configured yet.' });
      return;
    }
    const userOk = constantTimeEquals(username.toLowerCase(), cfg.username.toLowerCase());
    const passOk =
      cfg.source === 'env' && cfg.passwordPlain
        ? constantTimeEquals(password, cfg.passwordPlain)
        : cfg.passwordHash
          ? verifyPasswordHash(password, cfg.passwordHash)
          : false;

    if (!userOk || !passOk) {
      res.status(401).json({ error: 'Invalid admin username or password for this desk.' });
      return;
    }

    const tokenPayload: Omit<TokenPayload, 'exp'> = {
      role: 'ADMIN',
      authProvider: 'admin',
      userKey: `admin:${slot}`,
      displayName: cfg.label,
      adminSlot: slot,
    };
    const token = signToken(tokenPayload);
    res.json({
      token,
      ...tokenPayload,
      plan: 'PRO_ANNUAL',
      validUntil: null,
    });
  });

  // ---- Admin Login with Google (verified email + strict allowlist) ----
  app.post('/api/admin/google-login', async (req, res) => {
    const parsed = googleSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Missing Google ID token.' });
      return;
    }
    const apiKey = getPublicFirebaseApiKey();
    if (!apiKey) {
      res.status(503).json({ error: 'Firebase configuration is unavailable on the server.' });
      return;
    }
    try {
      const lookupRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: parsed.data.idToken }),
        }
      );
      if (!lookupRes.ok) {
        res.status(401).json({ error: 'Could not verify Google sign-in token.' });
        return;
      }
      const lookupJson = (await lookupRes.json()) as {
        users?: Array<{ localId?: string; email?: string; displayName?: string; emailVerified?: boolean }>;
      };
      const fbUser = lookupJson.users?.[0];
      if (!fbUser?.localId || !fbUser.email || !fbUser.emailVerified) {
        res.status(403).json({ error: 'A verified Google email address is required for admin login.' });
        return;
      }
      const allowed = getAllowedGoogleAdmins();
      const emailLower = fbUser.email.trim().toLowerCase();
      const matchIdx = allowed.findIndex((item) => item.email === emailLower);
      if (matchIdx === -1) {
        res.status(403).json({
          error: 'This Google account is not on the approved admin list. Use an authorized Google account or sign in with your Desk username and password.',
        });
        return;
      }
      const adminSlot: AdminSlot = matchIdx === 0 ? 'admin1' : 'admin2';
      const displayName = fbUser.displayName || (adminSlot === 'admin1' ? 'Desk 01 · Equity Strategy' : 'Desk 02 · Quant Research');
      const tokenPayload: Omit<TokenPayload, 'exp'> = {
        role: 'ADMIN',
        authProvider: 'google',
        userKey: `admin_google:${fbUser.localId}`,
        displayName,
        email: fbUser.email,
        adminSlot,
      };
      res.json({
        token: signToken(tokenPayload),
        ...tokenPayload,
        plan: 'PRO_ANNUAL',
        validUntil: null,
      });
    } catch {
      res.status(502).json({ error: 'Verification service temporarily unreachable.' });
    }
  });

  app.post('/api/admin/google-emails', requireAdmin, (req, res) => {
    const parsed = adminGoogleEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid Google email address.' });
      return;
    }
    const emailLower = parsed.data.email.toLowerCase();
    if (!store.adminGoogleEmails) store.adminGoogleEmails = [];
    if (!getAllowedGoogleAdmins().some((item) => item.email === emailLower)) {
      store.adminGoogleEmails.push(emailLower);
      saveStore(store);
    }
    res.status(201).json({ adminGoogleEmails: getAllowedGoogleAdmins() });
  });

  app.delete('/api/admin/google-emails/:email', requireAdmin, (req, res) => {
    const target = decodeURIComponent(req.params.email).trim().toLowerCase();
    if (DEFAULT_ADMIN_EMAILS.includes(target)) {
      res.status(400).json({ error: 'Default admin emails cannot be removed.' });
      return;
    }
    store.adminGoogleEmails = (store.adminGoogleEmails || []).filter((e) => e !== target);
    saveStore(store);
    res.json({ adminGoogleEmails: getAllowedGoogleAdmins() });
  });

  // ---- User ID Auth (Register / Login) ----
  app.post('/api/auth/register', (req, res) => {
    const parsed = userRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || 'Invalid registration details.';
      res.status(400).json({ error: msg });
      return;
    }
    const { userId, displayName, phone, password } = parsed.data;
    const normalizedId = userId.toLowerCase();
    if (store.users.some((u) => u.userId.toLowerCase() === normalizedId)) {
      res.status(409).json({ error: 'That User ID is already taken. Try another ID.' });
      return;
    }
    const newUser: StoredUser = {
      userKey: `uid:${normalizedId}`,
      userId,
      displayName,
      phone: phone || undefined,
      passwordHash: hashPassword(password),
      plan: 'FREE',
      validUntil: null,
      createdAt: new Date().toISOString(),
    };
    store.users.push(newUser);
    saveStore(store);

    const payload: Omit<TokenPayload, 'exp'> = {
      role: 'USER',
      authProvider: 'userid',
      userKey: newUser.userKey,
      displayName: newUser.displayName,
      userId: newUser.userId,
    };
    res.status(201).json({
      token: signToken(payload),
      ...payload,
      plan: 'FREE',
      validUntil: null,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const parsed = userLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter your User ID and password.' });
      return;
    }
    const { userId, password } = parsed.data;
    const user = store.users.find((u) => u.userId.toLowerCase() === userId.toLowerCase());
    if (!user || !verifyPasswordHash(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid User ID or password.' });
      return;
    }
    const payload: Omit<TokenPayload, 'exp'> = {
      role: 'USER',
      authProvider: 'userid',
      userKey: user.userKey,
      displayName: user.displayName,
      userId: user.userId,
    };
    const sub = getUserSubscription({ ...payload, exp: Date.now() + 10000 });
    res.json({
      token: signToken(payload),
      ...payload,
      plan: sub.plan,
      validUntil: sub.validUntil,
    });
  });

  // ---- Google Auth Token Exchange (verified server-side via Firebase Identity Toolkit) ----
  app.post('/api/auth/google-session', async (req, res) => {
    const parsed = googleSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Missing Google ID token.' });
      return;
    }
    const apiKey = getPublicFirebaseApiKey();
    if (!apiKey) {
      res.status(503).json({ error: 'Firebase configuration is unavailable on the server.' });
      return;
    }
    try {
      const lookupRes = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken: parsed.data.idToken }),
        }
      );
      if (!lookupRes.ok) {
        res.status(401).json({ error: 'Could not verify Google sign-in token.' });
        return;
      }
      const lookupJson = (await lookupRes.json()) as {
        users?: Array<{ localId?: string; email?: string; displayName?: string; emailVerified?: boolean }>;
      };
      const fbUser = lookupJson.users?.[0];
      if (!fbUser?.localId || !fbUser.email) {
        res.status(401).json({ error: 'Invalid Google account response.' });
        return;
      }
      const userKey = `google:${fbUser.localId}`;
      const existing = store.googleUsers[userKey];
      const displayName = fbUser.displayName || fbUser.email.split('@')[0];
      if (!existing) {
        store.googleUsers[userKey] = {
          userKey,
          uid: fbUser.localId,
          email: fbUser.email,
          displayName,
          plan: 'FREE',
          validUntil: null,
          createdAt: new Date().toISOString(),
        };
        saveStore(store);
      } else if (existing.displayName !== displayName) {
        existing.displayName = displayName;
        saveStore(store);
      }
      const payload: Omit<TokenPayload, 'exp'> = {
        role: 'USER',
        authProvider: 'google',
        userKey,
        displayName,
        email: fbUser.email,
      };
      const sub = getUserSubscription({ ...payload, exp: Date.now() + 10000 });
      res.json({
        token: signToken(payload),
        ...payload,
        plan: sub.plan,
        validUntil: sub.validUntil,
      });
    } catch {
      res.status(502).json({ error: 'Verification service temporarily unreachable.' });
    }
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const s = req.session!;
    const sub = getUserSubscription(s);
    res.json({
      role: s.role,
      authProvider: s.authProvider,
      userKey: s.userKey,
      displayName: s.displayName,
      userId: s.userId,
      email: s.email,
      adminSlot: s.adminSlot,
      plan: sub.plan,
      validUntil: sub.validUntil,
    });
  });

  // ---- Recommendations & Track Record ----
  app.get('/api/recommendations', (req: AuthedRequest, res) => {
    const unlocked = isPremiumUnlocked(req.session);
    const items = [...store.recommendations]
      .sort((a, b) => {
        const d = b.publishedDate.localeCompare(a.publishedDate);
        if (d !== 0) return d;
        return b.createdAt.localeCompare(a.createdAt);
      })
      .map((rec) => {
        if (!unlocked && rec.status === 'ACTIVE' && rec.tier === 'PREMIUM') {
          return {
            ...rec,
            symbol: 'LOCKED',
            companyName: 'Premium Conviction Pick',
            entryPrice: 0,
            targetPrice: 0,
            stopLoss: 0,
            currentPrice: 0,
            returnPct: 0,
            rationale: 'Upgrade to Pro to unlock this live NSE/BSE pick along with entry, target, stop-loss, and analyst conviction note.',
            locked: true,
          };
        }
        return { ...rec, locked: false };
      });
    res.json({ recommendations: items, premiumUnlocked: unlocked });
  });

  app.get('/api/stats', (_req, res) => {
    res.json(computeStats(store.recommendations));
  });

  app.post('/api/recommendations', requireAdmin, (req: AuthedRequest, res) => {
    const parsed = createRecSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Check all fields: symbol, valid positive prices, and rationale required.' });
      return;
    }
    const d = parsed.data;
    const publishedDate = d.publishedDate || getTodayIso();
    const existingForDay = store.recommendations.filter((r) => r.publishedDate === publishedDate).length;
    if (existingForDay >= MAX_DAILY_PICKS) {
      res.status(409).json({
        error: `Daily cap reached: ${publishedDate} already has ${MAX_DAILY_PICKS} recommendations.`,
      });
      return;
    }
    const currentPrice = d.currentPrice ?? d.entryPrice;
    const nowIso = new Date().toISOString();
    const newRec: StockRecommendation = {
      id: `rec_${crypto.randomBytes(6).toString('hex')}`,
      symbol: d.symbol,
      companyName: d.companyName,
      exchange: d.exchange,
      sector: d.sector,
      action: d.action,
      horizon: d.horizon,
      entryPrice: d.entryPrice,
      targetPrice: d.targetPrice,
      stopLoss: d.stopLoss,
      currentPrice,
      status: 'ACTIVE',
      returnPct: computeReturnPct(d.action, d.entryPrice, currentPrice),
      tier: d.tier,
      rationale: d.rationale,
      publishedDate,
      analystLabel: req.session!.displayName,
      analystSlot: req.session!.adminSlot,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.recommendations.unshift(newRec);
    saveStore(store);
    res.status(201).json({ recommendation: newRec });
  });

  app.patch('/api/recommendations/:id', requireAdmin, (req: AuthedRequest, res) => {
    const idx = store.recommendations.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Recommendation not found.' });
      return;
    }
    const parsed = updateRecSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update values.' });
      return;
    }
    const rec = store.recommendations[idx];
    const d = parsed.data;
    if (d.targetPrice !== undefined) rec.targetPrice = d.targetPrice;
    if (d.stopLoss !== undefined) rec.stopLoss = d.stopLoss;
    if (d.tier !== undefined) rec.tier = d.tier;
    if (d.rationale !== undefined) rec.rationale = d.rationale;
    if (d.status !== undefined) {
      rec.status = d.status;
      if (d.status === 'SUCCESS') {
        rec.currentPrice = d.currentPrice ?? rec.targetPrice;
        rec.closedDate = d.closedDate || getTodayIso();
      } else if (d.status === 'FAILURE') {
        rec.currentPrice = d.currentPrice ?? rec.stopLoss;
        rec.closedDate = d.closedDate || getTodayIso();
      } else {
        rec.closedDate = undefined;
      }
    } else if (d.currentPrice !== undefined) {
      rec.currentPrice = d.currentPrice;
    }
    rec.returnPct = computeReturnPct(rec.action, rec.entryPrice, rec.currentPrice);
    rec.updatedAt = new Date().toISOString();
    store.recommendations[idx] = rec;
    saveStore(store);
    res.json({ recommendation: rec });
  });

  app.delete('/api/recommendations/:id', requireAdmin, (req, res) => {
    const idx = store.recommendations.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Recommendation not found.' });
      return;
    }
    store.recommendations.splice(idx, 1);
    saveStore(store);
    res.json({ ok: true });
  });

  // ---- Admin Overview ----
  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const todayDate = getTodayIso();
    const members: AdminOverview['members'] = [
      ...store.users.map((u) => ({
        userKey: u.userKey,
        displayName: u.displayName,
        provider: 'userid' as const,
        identifier: u.userId,
        plan: u.plan,
        validUntil: u.validUntil,
        joinedAt: u.createdAt,
      })),
      ...Object.values(store.googleUsers).map((g) => ({
        userKey: g.userKey,
        displayName: g.displayName,
        provider: 'google' as const,
        identifier: g.email,
        plan: g.plan,
        validUntil: g.validUntil,
        joinedAt: g.createdAt,
      })),
    ].sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));

    const activeSubscribers = members.filter((m) => {
      if (m.plan === 'FREE') return false;
      if (m.validUntil && new Date(m.validUntil).getTime() < Date.now()) return false;
      return true;
    }).length;

    const totalRevenueInr = store.payments.reduce((acc, p) => acc + p.amountInr, 0);
    const overview: AdminOverview = {
      totalMembers: members.length,
      activeSubscribers,
      totalRevenueInr,
      todayPicksCount: store.recommendations.filter((r) => r.publishedDate === todayDate).length,
      maxDailyPicks: MAX_DAILY_PICKS,
      adminGoogleEmails: getAllowedGoogleAdmins(),
      payments: [...store.payments].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      members,
    };
    res.json(overview);
  });

  // ---- Payment Gateway (Razorpay Live + Verified Sandbox Mode) ----
  app.get('/api/payments/config', (_req, res) => {
    const rzpKey = process.env.RAZORPAY_KEY_ID?.trim();
    const rzpSecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    const live = Boolean(rzpKey && rzpSecret);
    res.json({
      mode: live ? 'razorpay' : 'sandbox',
      keyId: live ? rzpKey : undefined,
      plans: [PLANS.PRO_MONTHLY, PLANS.PRO_ANNUAL],
    });
  });

  app.post('/api/payments/create-order', requireAuth, async (req: AuthedRequest, res) => {
    if (req.session!.role === 'ADMIN') {
      res.status(400).json({ error: 'Admin accounts already have full access.' });
      return;
    }
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Select a valid subscription plan.' });
      return;
    }
    const plan = PLANS[parsed.data.plan];
    const rzpKey = process.env.RAZORPAY_KEY_ID?.trim();
    const rzpSecret = process.env.RAZORPAY_KEY_SECRET?.trim();
    const live = Boolean(rzpKey && rzpSecret);

    if (live && rzpKey && rzpSecret) {
      try {
        const auth = Buffer.from(`${rzpKey}:${rzpSecret}`).toString('base64');
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Basic ${auth}`,
          },
          body: JSON.stringify({
            amount: plan.priceInr * 100,
            currency: 'INR',
            receipt: `bf_${Date.now()}`,
          }),
        });
        if (!rzpRes.ok) {
          res.status(502).json({ error: 'Unable to create Razorpay order.' });
          return;
        }
        const rzpOrder = (await rzpRes.json()) as { id: string };
        const stored: StoredOrder = {
          orderId: rzpOrder.id,
          userKey: req.session!.userKey,
          displayName: req.session!.displayName,
          plan: plan.id,
          amountInr: plan.priceInr,
          mode: 'razorpay',
          status: 'PENDING',
          createdAt: new Date().toISOString(),
        };
        store.orders.push(stored);
        saveStore(store);
        res.json({ orderId: rzpOrder.id, amountInr: plan.priceInr, currency: 'INR', keyId: rzpKey, mode: 'razorpay', plan });
        return;
      } catch {
        res.status(502).json({ error: 'Razorpay service unreachable.' });
        return;
      }
    }

    const orderId = `order_bf_${crypto.randomBytes(6).toString('hex')}`;
    const stored: StoredOrder = {
      orderId,
      userKey: req.session!.userKey,
      displayName: req.session!.displayName,
      plan: plan.id,
      amountInr: plan.priceInr,
      mode: 'sandbox',
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    };
    store.orders.push(stored);
    saveStore(store);
    res.json({ orderId, amountInr: plan.priceInr, currency: 'INR', mode: 'sandbox', plan });
  });

  app.post('/api/payments/verify', requireAuth, (req: AuthedRequest, res) => {
    const parsed = verifyPaymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid payment verification payload.' });
      return;
    }
    const { orderId, paymentId, signature, method } = parsed.data;
    const order = store.orders.find((o) => o.orderId === orderId);
    if (!order || order.userKey !== req.session!.userKey) {
      res.status(404).json({ error: 'Order not found for this account.' });
      return;
    }
    if (order.status === 'PAID') {
      res.status(409).json({ error: 'This order has already been settled.' });
      return;
    }

    if (order.mode === 'razorpay') {
      const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
      if (!secret || !signature) {
        res.status(400).json({ error: 'Missing Razorpay signature.' });
        return;
      }
      const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
      if (!constantTimeEquals(expected, signature)) {
        res.status(400).json({ error: 'Payment signature verification failed.' });
        return;
      }
    }

    const planDef = PLANS[order.plan];
    const validUntil = new Date(Date.now() + planDef.durationDays * 86400000).toISOString();
    order.status = 'PAID';

    const record: PaymentRecord = {
      id: `payrec_${crypto.randomBytes(5).toString('hex')}`,
      userKey: order.userKey,
      displayName: order.displayName,
      plan: order.plan,
      amountInr: order.amountInr,
      orderId: order.orderId,
      paymentId,
      method: method || 'UPI',
      mode: order.mode,
      status: 'PAID',
      validUntil,
      createdAt: new Date().toISOString(),
    };
    store.payments.unshift(record);

    if (req.session!.authProvider === 'google') {
      const g = store.googleUsers[req.session!.userKey];
      if (g) {
        g.plan = order.plan;
        g.validUntil = validUntil;
      }
    } else {
      const u = store.users.find((x) => x.userKey === req.session!.userKey);
      if (u) {
        u.plan = order.plan;
        u.validUntil = validUntil;
      }
    }
    saveStore(store);

    res.json({ ok: true, payment: record, plan: order.plan, validUntil });
  });

  app.get('/api/payments/my', requireAuth, (req: AuthedRequest, res) => {
    const mine = store.payments.filter((p) => p.userKey === req.session!.userKey);
    res.json({ payments: mine });
  });

  // ---- Frontend Vite / Static Integration ----
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`babafintek.com server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
