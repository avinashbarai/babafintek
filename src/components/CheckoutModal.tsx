import { useEffect, useState } from 'react';
import { Check, Lock, X } from 'lucide-react';
import { api, formatInr } from '../lib/api';
import type { AuthSession, PaidPlan, PaymentConfig, PaymentRecord, PlanDefinition } from '../types';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

interface CheckoutModalProps {
  open: boolean;
  planId: PaidPlan | null;
  session: AuthSession | null;
  paymentConfig: PaymentConfig | null;
  onClose: () => void;
  onRequireSignIn: () => void;
  onPaymentSuccess: (record: PaymentRecord, plan: PaidPlan, validUntil: string) => void;
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector('script[data-rzp="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.rzp = 'true';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CheckoutModal({
  open,
  planId,
  session,
  paymentConfig,
  onClose,
  onRequireSignIn,
  onPaymentSuccess,
}: CheckoutModalProps) {
  const [method, setMethod] = useState<'UPI' | 'Card' | 'Netbanking'>('UPI');
  const [upiId, setUpiId] = useState('');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<{
    orderId: string;
    amountInr: number;
    keyId?: string;
    mode: 'razorpay' | 'sandbox';
    plan: PlanDefinition;
  } | null>(null);

  useEffect(() => {
    if (!open) {
      setActiveOrder(null);
      setError(null);
      setProcessing(false);
    }
  }, [open]);

  if (!open || !planId) return null;

  const selectedPlan = paymentConfig?.plans.find((p) => p.id === planId) || null;
  if (!selectedPlan) return null;

  async function handleStartOrder() {
    if (!session) {
      onClose();
      onRequireSignIn();
      return;
    }
    setError(null);
    setProcessing(true);
    try {
      const order = await api.createPaymentOrder(selectedPlan!.id, session.token);
      if (order.mode === 'razorpay' && order.keyId) {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          throw new Error('Could not load Razorpay Checkout. Please retry.');
        }
        const rzp = new window.Razorpay({
          key: order.keyId,
          amount: order.amountInr * 100,
          currency: 'INR',
          name: 'babafintek.com',
          description: `${order.plan.name} Subscription`,
          order_id: order.orderId,
          prefill: {
            name: session.displayName,
            email: session.email || undefined,
          },
          theme: { color: '#0F172A' },
          handler: async (resp: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const verified = await api.verifyPayment(
                {
                  orderId: resp.razorpay_order_id,
                  paymentId: resp.razorpay_payment_id,
                  signature: resp.razorpay_signature,
                  method: 'Razorpay',
                },
                session.token
              );
              onPaymentSuccess(verified.payment, verified.plan, verified.validUntil);
              onClose();
            } catch (verifyErr) {
              setError(verifyErr instanceof Error ? verifyErr.message : 'Payment verification failed.');
            }
          },
        });
        rzp.open();
        setProcessing(false);
        return;
      }
      setActiveOrder(order);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate checkout.');
    } finally {
      setProcessing(false);
    }
  }

  async function handleConfirmSandbox(e: React.FormEvent) {
    e.preventDefault();
    if (!session || !activeOrder) return;
    setError(null);
    setProcessing(true);
    try {
      const paymentId = `pay_test_${Date.now().toString(36)}`;
      const verified = await api.verifyPayment(
        {
          orderId: activeOrder.orderId,
          paymentId,
          method: method === 'UPI' && upiId.trim() ? `UPI (${upiId.trim()})` : method,
        },
        session.token
      );
      onPaymentSuccess(verified.payment, verified.plan, verified.validUntil);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete test payment.');
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 px-4 py-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-modal-title"
        className="w-full max-w-md bg-white border border-slate-200 rounded-xl overflow-hidden"
      >
        <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-slate-100">
          <div>
            <h2 id="checkout-modal-title" className="text-lg font-semibold text-slate-900">
              {selectedPlan.name} Checkout
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {paymentConfig?.mode === 'razorpay'
                ? 'Secured via Razorpay Payments (INR)'
                : 'Test Gateway Mode · No real money charged'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout dialog"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {error ? (
            <div className="px-3.5 py-2.5 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg">
              {error}
            </div>
          ) : null}

          <div className="flex items-baseline justify-between pb-4 border-b border-slate-200">
            <div>
              <p className="text-sm font-medium text-slate-900">{selectedPlan.audience}</p>
              <p className="text-xs text-slate-500 mt-0.5">{selectedPlan.durationDays} days full access</p>
            </div>
            <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {formatInr(selectedPlan.priceInr)}
            </p>
          </div>

          {!activeOrder ? (
            <div className="space-y-4">
              <ul className="space-y-2">
                {selectedPlan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5 text-sm text-slate-600">
                    <Check className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => void handleStartOrder()}
                disabled={processing}
                className="w-full py-2.5 px-4 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 disabled:opacity-60 transition-colors"
              >
                {processing
                  ? 'Creating order...'
                  : session
                    ? `Proceed to Pay ${formatInr(selectedPlan.priceInr)}`
                    : 'Sign In to Subscribe'}
              </button>
              <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
                <Lock className="w-3.5 h-3.5" />
                <span>Order created and verified server-side</span>
              </p>
            </div>
          ) : (
            <form onSubmit={(e) => void handleConfirmSandbox(e)} className="space-y-4">
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
                Sandbox payment simulation for order{' '}
                <span className="font-mono">{activeOrder.orderId}</span>. Configure Razorpay keys in
                Settings to accept live INR payments.
              </div>

              <div>
                <p className="text-xs font-medium text-slate-700 mb-2">Payment Method</p>
                <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['UPI', 'Card', 'Netbanking'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMethod(m)}
                      className={`py-2 text-xs font-medium rounded-md transition-colors ${
                        method === m
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {method === 'UPI' ? (
                <div>
                  <label htmlFor="upi-input" className="block text-xs font-medium text-slate-700 mb-1.5">
                    UPI ID (test placeholder)
                  </label>
                  <input
                    id="upi-input"
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="success@upi"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
                  />
                </div>
              ) : null}

              <button
                type="submit"
                disabled={processing}
                className="w-full py-2.5 px-4 text-sm font-medium bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 disabled:opacity-60 transition-colors"
              >
                {processing
                  ? 'Verifying payment...'
                  : `Authorize Test Payment (${formatInr(activeOrder.amountInr)})`}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
