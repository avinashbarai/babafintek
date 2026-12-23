import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Download, Search } from 'lucide-react';
import { formatDateShort, formatInr } from '../lib/api';
import type { CallStatus, Exchange, StockRecommendation } from '../types';

interface HistoryViewProps {
  recommendations: StockRecommendation[];
  loading: boolean;
  onOpenPricing: () => void;
}

export function HistoryView({ recommendations, loading, onOpenPricing }: HistoryViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CallStatus>('ALL');
  const [exchangeFilter, setExchangeFilter] = useState<'ALL' | Exchange>('ALL');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recommendations.filter((rec) => {
      if (statusFilter !== 'ALL' && rec.status !== statusFilter) return false;
      if (exchangeFilter !== 'ALL' && rec.exchange !== exchangeFilter) return false;
      if (!q) return true;
      return (
        rec.symbol.toLowerCase().includes(q) ||
        rec.companyName.toLowerCase().includes(q) ||
        rec.sector.toLowerCase().includes(q)
      );
    });
  }, [recommendations, search, statusFilter, exchangeFilter]);

  const counts = useMemo(() => {
    return {
      ALL: recommendations.length,
      SUCCESS: recommendations.filter((r) => r.status === 'SUCCESS').length,
      FAILURE: recommendations.filter((r) => r.status === 'FAILURE').length,
      ACTIVE: recommendations.filter((r) => r.status === 'ACTIVE').length,
    };
  }, [recommendations]);

  function handleExportCsv() {
    const rows = [
      ['Date', 'Closed', 'Symbol', 'Exchange', 'Sector', 'Action', 'Horizon', 'Entry', 'Target', 'StopLoss', 'CurrentOrExit', 'ReturnPct', 'Status', 'Tier'],
      ...filtered
        .filter((r) => !r.locked)
        .map((r) => [
          r.publishedDate,
          r.closedDate || '',
          r.symbol,
          r.exchange,
          r.sector,
          r.action,
          r.horizon,
          String(r.entryPrice),
          String(r.targetPrice),
          String(r.stopLoss),
          String(r.currentPrice),
          String(r.returnPct),
          r.status,
          r.tier,
        ]),
    ];
    const csv = rows.map((row) => row.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `babafintek-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
            Recommendation History
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Auditable log of every success, failure, and active trade call published on babafintek.com.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {([
              { id: 'ALL', label: `All (${counts.ALL})` },
              { id: 'SUCCESS', label: `Success (${counts.SUCCESS})` },
              { id: 'FAILURE', label: `Failure (${counts.FAILURE})` },
              { id: 'ACTIVE', label: `Active (${counts.ACTIVE})` },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStatusFilter(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  statusFilter === item.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['ALL', 'NSE', 'BSE'] as const).map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => setExchangeFilter(ex)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  exchangeFilter === ex
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {ex === 'ALL' ? 'All Exchanges' : ex}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search symbol or sector..."
            aria-label="Search recommendations"
            className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
          />
        </div>
      </div>

      {/* Data Table */}
      <div className="overflow-x-auto bg-white border border-slate-200 rounded-xl">
        {loading ? (
          <div className="p-8 space-y-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-slate-600">No calls match your current filters.</p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('ALL');
                setExchangeFilter('ALL');
              }}
              className="mt-3 text-sm font-medium text-slate-900 underline underline-offset-4"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4">Published</th>
                <th className="py-3 px-4">Stock</th>
                <th className="py-3 px-4">Side / Horizon</th>
                <th className="py-3 px-4 text-right">Entry</th>
                <th className="py-3 px-4 text-right">Target</th>
                <th className="py-3 px-4 text-right">SL</th>
                <th className="py-3 px-4 text-right">Exit / LTP</th>
                <th className="py-3 px-4 text-right">Return</th>
                <th className="py-3 px-4">Outcome</th>
                <th className="py-3 px-4 w-10" aria-label="Details" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((rec) => {
                const isOpen = expandedId === rec.id;
                return (
                  <Fragment key={rec.id}>
                    <tr
                      onClick={() => setExpandedId(isOpen ? null : rec.id)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {formatDateShort(rec.publishedDate)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {rec.locked ? 'Locked Pro Pick' : rec.symbol}
                        </div>
                        <div className="text-xs text-slate-500">
                          {rec.exchange} · {rec.sector}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono whitespace-nowrap">
                        <span className={rec.action === 'BUY' ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
                          {rec.action}
                        </span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="text-slate-600">{rec.horizon}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {rec.locked ? '—' : formatInr(rec.entryPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700">
                        {rec.locked ? '—' : formatInr(rec.targetPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-red-700">
                        {rec.locked ? '—' : formatInr(rec.stopLoss)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {rec.locked ? '—' : formatInr(rec.currentPrice)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono tabular-nums font-medium ${
                          rec.locked
                            ? 'text-slate-400'
                            : rec.returnPct >= 0
                              ? 'text-emerald-700'
                              : 'text-red-700'
                        }`}
                      >
                        {rec.locked ? '—' : `${rec.returnPct >= 0 ? '+' : ''}${rec.returnPct.toFixed(2)}%`}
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
                      <td className="py-3 px-4 text-slate-400">
                        {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </td>
                    </tr>
                    {isOpen ? (
                      <tr className="bg-slate-50/80">
                        <td colSpan={10} className="px-6 py-4">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="max-w-3xl">
                              <p className="text-xs font-medium text-slate-500">
                                {rec.analystLabel} · {rec.tier === 'FREE' ? 'Free Tier' : 'Pro Tier'}
                                {rec.closedDate ? ` · Closed ${formatDateShort(rec.closedDate)}` : ''}
                              </p>
                              <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
                                {rec.rationale}
                              </p>
                            </div>
                            {rec.locked ? (
                              <button
                                type="button"
                                onClick={onOpenPricing}
                                className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 whitespace-nowrap shrink-0"
                              >
                                Upgrade to Unlock
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
