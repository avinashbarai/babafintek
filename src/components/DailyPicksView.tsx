import { ArrowUpRight, Bookmark, Lock } from 'lucide-react';
import { formatDateShort, formatInr } from '../lib/api';
import { SafeImage } from './SafeImage';
import type { AuthSession, MarketStats, StockRecommendation } from '../types';

interface DailyPicksViewProps {
  recommendations: StockRecommendation[];
  stats: MarketStats | null;
  loading: boolean;
  session: AuthSession | null;
  premiumUnlocked: boolean;
  watchlist: string[];
  onToggleWatchlist: (symbol: string, exchange: 'NSE' | 'BSE') => void;
  onOpenPricing: () => void;
  onOpenHistory: () => void;
  onOpenAuth: () => void;
}

const HERO_IMG = '/src/assets/images/hero_mumbai_market_1798039993682.jpg';
const DESK_IMG = '/src/assets/images/analyst_desk_1798039993492.jpg';
const ADMIN1_IMG = '/src/assets/images/avatar_admin_one_1798039995400.jpg';
const ADMIN2_IMG = '/src/assets/images/avatar_admin_two_1798039996320.jpg';

function calcRiskReward(rec: StockRecommendation): string {
  if (rec.locked || rec.entryPrice <= 0) return '—';
  const reward = Math.abs(rec.targetPrice - rec.entryPrice);
  const risk = Math.abs(rec.entryPrice - rec.stopLoss);
  if (risk === 0) return '—';
  return `1:${(reward / risk).toFixed(1)}`;
}

export function DailyPicksView({
  recommendations,
  stats,
  loading,
  session,
  premiumUnlocked,
  watchlist,
  onToggleWatchlist,
  onOpenPricing,
  onOpenHistory,
  onOpenAuth,
}: DailyPicksViewProps) {
  const todayIso = stats?.todayDate || new Date().toISOString().slice(0, 10);
  const todaysPicks = recommendations.filter((r) => r.publishedDate === todayIso).slice(0, 3);
  const activeFallback = recommendations.filter((r) => r.status === 'ACTIVE').slice(0, 3);
  const displayPicks = todaysPicks.length > 0 ? todaysPicks : activeFallback;
  const recentClosed = recommendations
    .filter((r) => r.status === 'SUCCESS' || r.status === 'FAILURE')
    .slice(0, 4);

  return (
    <div className="space-y-16 pb-16">
      {/* Editorial Split Hero */}
      <section className="max-w-[1200px] mx-auto px-6 pt-8 lg:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between py-2">
            <div>
              <p className="text-xs font-medium text-slate-500 tracking-wide mb-4">
                Indian Equity Research · NSE &amp; BSE
              </p>
              <h1 className="text-[clamp(2.25rem,4vw,3.4rem)] font-semibold tracking-tight text-slate-900 leading-[1.1] max-w-xl">
                Three disciplined stock calls every market day.
              </h1>
              <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-lg">
                Published every morning by our two-desk research team with exact entry, target, and stop-loss levels—and a completely transparent success and failure ledger.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('todays-picks');
                  el?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="px-5 py-2.5 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                View Today&apos;s Picks
              </button>
              <button
                type="button"
                onClick={premiumUnlocked ? onOpenHistory : onOpenPricing}
                className="px-5 py-2.5 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                {premiumUnlocked ? 'Audit Track Record' : 'Explore Pro Plans'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-slate-200 min-h-[280px] lg:min-h-[380px]">
            <SafeImage
              src={HERO_IMG}
              alt="Mumbai BKC financial district skyline at dawn"
              className="w-full h-full object-cover"
              fallbackTitle="Mumbai Financial District"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between text-white">
              <div>
                <p className="text-xs text-slate-300">Active coverage</p>
                <p className="text-base font-medium mt-0.5">Large &amp; Mid-Cap Cash Equities</p>
              </div>
              <p className="text-xs font-mono tabular-nums text-slate-200">
                Max 3 Calls / Day
              </p>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column KPI Strip */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 border-y border-slate-200 bg-white">
          <div className="px-5 py-5 border-r border-b lg:border-b-0 border-slate-200">
            <p className="text-xs text-slate-500">Verified Win Rate</p>
            <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {stats ? `${stats.winRatePct.toFixed(1)}%` : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {stats ? `${stats.successCount} success · ${stats.failureCount} failure` : 'Closed outcomes'}
            </p>
          </div>
          <div className="px-5 py-5 lg:border-r border-b lg:border-b-0 border-slate-200">
            <p className="text-xs text-slate-500">Avg Return / Closed Call</p>
            <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
              {stats ? `${stats.avgReturnPct >= 0 ? '+' : ''}${stats.avgReturnPct.toFixed(2)}%` : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">Unleveraged price move</p>
          </div>
          <div className="px-5 py-5 border-r border-slate-200">
            <p className="text-xs text-slate-500">Cumulative Return</p>
            <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {stats ? `${stats.cumulativeReturnPct >= 0 ? '+' : ''}${stats.cumulativeReturnPct.toFixed(2)}%` : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Across {stats?.totalClosed ?? 0} closed calls
            </p>
          </div>
          <div className="px-5 py-5">
            <p className="text-xs text-slate-500">Published Today</p>
            <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
              {stats ? `${stats.todayCount} / 3` : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">{formatDateShort(todayIso)}</p>
          </div>
        </div>
      </section>

      {/* Today's 3 Daily Recommendations */}
      <section id="todays-picks" className="max-w-[1200px] mx-auto px-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              Today&apos;s Stock Recommendations
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              One free conviction preview and two Pro-exclusive setups published daily for NSE &amp; BSE.
            </p>
          </div>
          {!premiumUnlocked ? (
            <button
              type="button"
              onClick={session ? onOpenPricing : onOpenAuth}
              className="text-sm font-medium text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0 flex items-center gap-1"
            >
              <span>{session ? 'Unlock all 3 daily picks' : 'Sign in to unlock picks'}</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          ) : null}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : displayPicks.length === 0 ? (
          <div className="mt-6 bg-white border border-slate-200 rounded-xl p-10 text-center">
            <p className="text-sm text-slate-600">
              Today&apos;s picks have not been published yet. Check back before market open or browse past outcomes.
            </p>
            <button
              type="button"
              onClick={onOpenHistory}
              className="mt-4 px-4 py-2 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors"
            >
              View Historical Record
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
            {displayPicks.map((rec, idx) => {
              const saved = watchlist.includes(rec.symbol);
              return (
                <article
                  key={rec.id}
                  className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        0{idx + 1}. {rec.exchange} · {rec.sector} · {rec.horizon.charAt(0) + rec.horizon.slice(1).toLowerCase()}
                      </span>
                      {!rec.locked && session?.authProvider === 'google' ? (
                        <button
                          type="button"
                          onClick={() => onToggleWatchlist(rec.symbol, rec.exchange)}
                          aria-label={saved ? `Remove ${rec.symbol} from watchlist` : `Save ${rec.symbol} to watchlist`}
                          className={`p-1 rounded hover:bg-slate-100 transition-colors ${
                            saved ? 'text-slate-900' : 'text-slate-400'
                          }`}
                        >
                          <Bookmark className="w-4 h-4" fill={saved ? 'currentColor' : 'none'} />
                        </button>
                      ) : null}
                    </div>

                    <div className="mt-3 flex items-baseline justify-between gap-3">
                      <h3 className="text-xl font-semibold text-slate-900 tracking-tight">
                        {rec.locked ? 'Pro Member Pick' : rec.symbol}
                      </h3>
                      <span
                        className={`text-xs font-semibold font-mono ${
                          rec.action === 'BUY' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {rec.action}
                      </span>
                    </div>
                    <p className="text-sm text-slate-500 mt-0.5 truncate">
                      {rec.locked ? `${rec.sector} · ${rec.horizon}` : rec.companyName}
                    </p>

                    {rec.locked ? (
                      <div className="mt-6 py-6 px-4 bg-slate-50 border border-slate-200 rounded-lg text-center">
                        <Lock className="w-5 h-5 text-slate-500 mx-auto mb-2" />
                        <p className="text-sm font-medium text-slate-900">
                          Entry, target &amp; stop-loss locked
                        </p>
                        <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                          Available to Pro Monthly and Pro Annual subscribers.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="mt-5 grid grid-cols-3 gap-3 py-4 border-y border-slate-100 font-mono tabular-nums">
                          <div>
                            <p className="text-[11px] font-sans text-slate-500">Entry</p>
                            <p className="text-sm font-semibold text-slate-900 mt-0.5">
                              {formatInr(rec.entryPrice)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-sans text-slate-500">Target</p>
                            <p className="text-sm font-semibold text-emerald-700 mt-0.5">
                              {formatInr(rec.targetPrice)}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] font-sans text-slate-500">Stop Loss</p>
                            <p className="text-sm font-semibold text-red-700 mt-0.5">
                              {formatInr(rec.stopLoss)}
                            </p>
                          </div>
                        </div>
                        <p className="mt-4 text-sm text-slate-600 leading-relaxed line-clamp-3">
                          {rec.rationale}
                        </p>
                      </>
                    )}
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      {rec.tier === 'FREE' ? 'Free preview' : 'Pro call'} · R:R {calcRiskReward(rec)}
                    </span>
                    {rec.locked ? (
                      <button
                        type="button"
                        onClick={onOpenPricing}
                        className="font-semibold text-slate-900 hover:underline underline-offset-4"
                      >
                        Unlock Pro
                      </button>
                    ) : (
                      <span
                        className={`font-mono tabular-nums font-semibold ${
                          rec.returnPct >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {rec.status === 'ACTIVE'
                          ? `${rec.returnPct >= 0 ? '+' : ''}${rec.returnPct.toFixed(2)}% live`
                          : rec.status === 'SUCCESS'
                            ? `Success ${rec.returnPct >= 0 ? '+' : ''}${rec.returnPct.toFixed(2)}%`
                            : `Failure ${rec.returnPct.toFixed(2)}%`}
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Closed Outcomes Strip */}
      <section className="max-w-[1200px] mx-auto px-6">
        <div className="flex items-end justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              Recent Closed Calls
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Every target hit and stop-loss hit stays permanently on the public record.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenHistory}
            className="text-sm font-medium text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            View full history
          </button>
        </div>

        <div className="overflow-x-auto bg-white border border-slate-200 rounded-xl mt-6">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Stock</th>
                <th className="py-3 px-4">Call</th>
                <th className="py-3 px-4 text-right">Entry</th>
                <th className="py-3 px-4 text-right">Exit</th>
                <th className="py-3 px-4 text-right">Return</th>
                <th className="py-3 px-4">Outcome</th>
                <th className="py-3 px-4 text-right">Closed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {recentClosed.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3 px-4">
                    <span className="font-semibold text-slate-900">{rec.symbol}</span>
                    <span className="text-xs text-slate-500 ml-2">{rec.exchange}</span>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono font-medium">
                    <span className={rec.action === 'BUY' ? 'text-emerald-700' : 'text-red-700'}>
                      {rec.action}
                    </span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-600">{rec.horizon}</span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {formatInr(rec.entryPrice)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {formatInr(rec.currentPrice)}
                  </td>
                  <td
                    className={`py-3 px-4 text-right font-mono tabular-nums font-medium ${
                      rec.returnPct >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {rec.returnPct >= 0 ? '+' : ''}
                    {rec.returnPct.toFixed(2)}%
                  </td>
                  <td className="py-3 px-4 text-xs font-medium">
                    {rec.status === 'SUCCESS' ? (
                      <span className="text-emerald-800">Target Hit · Success</span>
                    ) : (
                      <span className="text-red-800">SL Hit · Failure</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right text-xs font-mono tabular-nums text-slate-500">
                    {formatDateShort(rec.closedDate || rec.publishedDate)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Two-Desk Research Governance Section */}
      <section className="max-w-[1200px] mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 min-h-[260px]">
            <SafeImage
              src={DESK_IMG}
              alt="Equity analyst desk with charts and ledger notebook"
              className="w-full h-full object-cover"
              fallbackTitle="Research Desk"
            />
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between py-2">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
                Two independent desks. One accountable ledger.
              </h2>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed max-w-2xl">
                Every recommendation published on babafintek.com originates from either our Equity Strategy desk or our Quantitative Research desk. Both administrators operate under separate credentials with a hard cap of three high-conviction ideas per trading day—eliminating noise and overtrading.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 mt-8 pt-6 border-t border-slate-200">
              <div className="flex items-center gap-4">
                <SafeImage
                  src={ADMIN1_IMG}
                  alt="Lead Equity Strategist portrait"
                  className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                  fallbackTitle="D1"
                />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Desk 01 · Equity Strategy</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Earnings breakouts &amp; positional setups
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <SafeImage
                  src={ADMIN2_IMG}
                  alt="Quantitative Research Director portrait"
                  className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                  fallbackTitle="D2"
                />
                <div>
                  <p className="text-sm font-semibold text-slate-900">Desk 02 · Quant Research</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Intraday momentum &amp; risk-managed shorts
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
