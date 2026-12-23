import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDateShort } from '../lib/api';
import type { MarketStats } from '../types';

interface PerformanceViewProps {
  stats: MarketStats | null;
  loading: boolean;
}

export function PerformanceView({ stats, loading }: PerformanceViewProps) {
  if (loading || !stats) {
    return (
      <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-6">
        <div className="h-12 w-72 bg-slate-200 rounded animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
          <div className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-8">
      <div className="pb-6 border-b border-slate-200">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
          Performance Analytics
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Cumulative returns and success-to-failure distribution calculated from closed calls only.
        </p>
      </div>

      {/* Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-white overflow-hidden">
        <div className="p-5 border-r border-b lg:border-b-0 border-slate-200">
          <p className="text-xs text-slate-500">Closed Outcomes</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {stats.totalClosed}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.successCount} wins · {stats.failureCount} losses
          </p>
        </div>
        <div className="p-5 lg:border-r border-b lg:border-b-0 border-slate-200">
          <p className="text-xs text-slate-500">Win Rate</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
            {stats.winRatePct.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-500">Targets hit before SL</p>
        </div>
        <div className="p-5 border-r border-slate-200">
          <p className="text-xs text-slate-500">Best Closed Call</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-emerald-700">
            {stats.bestCall ? `+${stats.bestCall.returnPct.toFixed(2)}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.bestCall
              ? `${stats.bestCall.symbol} · ${formatDateShort(stats.bestCall.publishedDate)}`
              : 'No data'}
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Largest Stop-Loss</p>
          <p className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-red-700">
            {stats.worstCall ? `${stats.worstCall.returnPct.toFixed(2)}%` : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.worstCall
              ? `${stats.worstCall.symbol} · ${formatDateShort(stats.worstCall.publishedDate)}`
              : 'No data'}
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900">Cumulative Return Curve (%)</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Running sum of closed trade returns by exit month
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.monthlySeries}>
                <defs>
                  <linearGradient id="bfEquityGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F172A" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#0F172A" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '12px',
                    backgroundColor: '#FFFFFF',
                  }}
                  formatter={(value: unknown) => [`${Number(value).toFixed(2)}%`, 'Cumulative Return']}
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeReturn"
                  stroke="#0F172A"
                  strokeWidth={2}
                  fill="url(#bfEquityGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-slate-900">Monthly Success vs Failure</h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-5">
            Count of closed calls hitting target versus stop-loss
          </p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '12px',
                    backgroundColor: '#FFFFFF',
                  }}
                />
                <Bar dataKey="success" name="Success" fill="#15803D" radius={[4, 4, 0, 0]} />
                <Bar dataKey="failure" name="Failure" fill="#B91C1C" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Sector Performance Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Sector Attribution</h2>
          <p className="text-xs text-slate-500 mt-0.5">Win rate and average return grouped by NSE/BSE sector</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Sector</th>
                <th className="py-3 px-4 text-right">Closed Calls</th>
                <th className="py-3 px-4 text-right">Success</th>
                <th className="py-3 px-4 text-right">Failure</th>
                <th className="py-3 px-4 text-right">Win Rate</th>
                <th className="py-3 px-6 text-right">Avg Return</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {stats.sectorBreakdown.map((sec) => (
                <tr key={sec.sector} className="hover:bg-slate-50">
                  <td className="py-3 px-6 font-medium text-slate-900">{sec.sector}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">{sec.total}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">{sec.success}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">{sec.failure}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                    {sec.winRatePct.toFixed(1)}%
                  </td>
                  <td
                    className={`py-3 px-6 text-right font-mono tabular-nums font-medium ${
                      sec.avgReturnPct >= 0 ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {sec.avgReturnPct >= 0 ? '+' : ''}
                    {sec.avgReturnPct.toFixed(2)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
