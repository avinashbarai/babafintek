import { Check } from 'lucide-react';
import { formatDateShort, formatInr } from '../lib/api';
import type { AuthSession, PaidPlan, PaymentConfig, PaymentRecord } from '../types';

interface PricingViewProps {
  paymentConfig: PaymentConfig | null;
  session: AuthSession | null;
  myPayments: PaymentRecord[];
  onSelectPlan: (plan: PaidPlan) => void;
  onOpenAuth: () => void;
}

export function PricingView({
  paymentConfig,
  session,
  myPayments,
  onSelectPlan,
  onOpenAuth,
}: PricingViewProps) {
  const plans = paymentConfig?.plans || [];
  const isPro = session?.plan === 'PRO_MONTHLY' || session?.plan === 'PRO_ANNUAL';

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-12">
      <div className="max-w-2xl pb-6 border-b border-slate-200">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
          Simple, Transparent Pricing
        </h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          Start with one free stock idea every trading day and full access to our historical ledger. Upgrade anytime to unlock all three daily calls with live targets and stop-loss updates.
        </p>
      </div>

      {/* Pricing Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Free Plan */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">For curious market watchers</p>
            <h2 className="text-xl font-semibold text-slate-900 mt-1">Free Access</h2>
            <p className="mt-4 flex items-baseline gap-1.5">
              <span className="text-3xl font-semibold font-mono tabular-nums text-slate-900">₹0</span>
              <span className="text-xs text-slate-500">forever</span>
            </p>
            <ul className="mt-6 space-y-2.5 text-sm text-slate-600">
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-slate-700 mt-0.5 shrink-0" />
                <span>1 free daily stock recommendation</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-slate-700 mt-0.5 shrink-0" />
                <span>Full closed success &amp; failure history</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-slate-700 mt-0.5 shrink-0" />
                <span>Performance charts &amp; sector audits</span>
              </li>
            </ul>
          </div>
          <button
            type="button"
            onClick={session ? undefined : onOpenAuth}
            disabled={Boolean(session)}
            className="mt-8 w-full py-2.5 px-4 text-sm font-medium border border-slate-300 text-slate-900 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors"
          >
            {session ? 'Included in account' : 'Create Free Account'}
          </button>
        </div>

        {/* Paid Plans */}
        {plans.map((plan) => {
          const isAnnual = plan.id === 'PRO_ANNUAL';
          const isCurrent = session?.plan === plan.id;
          return (
            <div
              key={plan.id}
              className={`rounded-xl p-6 flex flex-col justify-between ${
                isAnnual
                  ? 'bg-slate-900 text-white border border-slate-900'
                  : 'bg-white text-slate-900 border border-slate-200'
              }`}
            >
              <div>
                <p className={`text-xs font-medium ${isAnnual ? 'text-slate-300' : 'text-slate-500'}`}>
                  {plan.audience}
                </p>
                <h2 className="text-xl font-semibold mt-1">{plan.name}</h2>
                <p className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-3xl font-semibold font-mono tabular-nums">
                    {formatInr(plan.priceInr)}
                  </span>
                  <span className={`text-xs ${isAnnual ? 'text-slate-300' : 'text-slate-500'}`}>
                    {plan.billingLabel}
                  </span>
                </p>
                <ul className={`mt-6 space-y-2.5 text-sm ${isAnnual ? 'text-slate-200' : 'text-slate-600'}`}>
                  {plan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          isAnnual ? 'text-emerald-400' : 'text-emerald-700'
                        }`}
                      />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                disabled={isCurrent || session?.role === 'ADMIN'}
                onClick={() => onSelectPlan(plan.id)}
                className={`mt-8 w-full py-2.5 px-4 text-sm font-medium rounded-lg transition-colors disabled:opacity-60 ${
                  isAnnual
                    ? 'bg-white text-slate-900 hover:bg-slate-100'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {session?.role === 'ADMIN'
                  ? 'Unlocked for Admin'
                  : isCurrent
                    ? 'Active Plan'
                    : `Subscribe — ${formatInr(plan.priceInr)}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Plan Comparison Matrix */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">Plan Limits &amp; Access Comparison</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Capability</th>
                <th className="py-3 px-4">Free</th>
                <th className="py-3 px-4">Pro Monthly</th>
                <th className="py-3 px-6">Pro Annual</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-3 px-6 text-slate-900 font-medium">Daily Stock Picks</td>
                <td className="py-3 px-4 text-slate-600 font-mono">1 / day</td>
                <td className="py-3 px-4 text-slate-900 font-mono">3 / day</td>
                <td className="py-3 px-6 text-slate-900 font-mono">3 / day</td>
              </tr>
              <tr>
                <td className="py-3 px-6 text-slate-900 font-medium">Closed Track Record</td>
                <td className="py-3 px-4 text-slate-600">Full history</td>
                <td className="py-3 px-4 text-slate-900">Full history</td>
                <td className="py-3 px-6 text-slate-900">Full history + CSV</td>
              </tr>
              <tr>
                <td className="py-3 px-6 text-slate-900 font-medium">Entry / Target / Stop Loss</td>
                <td className="py-3 px-4 text-slate-600">Free pick only</td>
                <td className="py-3 px-4 text-slate-900">All 3 daily picks</td>
                <td className="py-3 px-6 text-slate-900">All 3 daily picks</td>
              </tr>
              <tr>
                <td className="py-3 px-6 text-slate-900 font-medium">Billing Cadence</td>
                <td className="py-3 px-4 text-slate-600">No charge</td>
                <td className="py-3 px-4 text-slate-900 font-mono">₹999 / 30 days</td>
                <td className="py-3 px-6 text-slate-900 font-mono">₹8,999 / 365 days</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Member Subscription Status & Receipts */}
      {session && session.role === 'USER' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Your Subscription &amp; Receipts</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Current plan:{' '}
                <span className="font-medium text-slate-900">
                  {isPro ? (session.plan === 'PRO_ANNUAL' ? 'Pro Annual' : 'Pro Monthly') : 'Free Access'}
                </span>
                {session.validUntil ? ` · Valid until ${formatDateShort(session.validUntil)}` : ''}
              </p>
            </div>
            <span className="text-xs text-slate-500">
              Gateway mode: {paymentConfig?.mode === 'razorpay' ? 'Razorpay Live' : 'Sandbox Test Mode'}
            </span>
          </div>
          {myPayments.length === 0 ? (
            <div className="p-8 text-sm text-slate-500 text-center">
              No payment receipts recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">Date</th>
                    <th className="py-3 px-4">Plan</th>
                    <th className="py-3 px-4">Order ID</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-6 text-right">Valid Until</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {myPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 px-6 text-xs font-mono tabular-nums text-slate-600">
                        {formatDateShort(p.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {p.plan === 'PRO_ANNUAL' ? 'Pro Annual' : 'Pro Monthly'}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-600">{p.orderId}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{p.method}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {formatInr(p.amountInr)}
                      </td>
                      <td className="py-3 px-6 text-right text-xs font-mono tabular-nums text-slate-600">
                        {formatDateShort(p.validUntil)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
