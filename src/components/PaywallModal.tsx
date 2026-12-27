import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Copy,
  Eye,
  Info,
  Lock,
  LogOut,
  MessageCircle,
  Smartphone,
  X,
} from 'lucide-react';
import { useGym } from '../contexts/GymContext';
import { useSubscription } from '../contexts/SubscriptionContext';
import {
  buildPaymentProofWhatsAppMessage,
  getActiveSaasPlans,
} from '../lib/subscriptionStore';
import { buildWhatsAppUrl, formatINR, formatShortDate, isValidIndianPhone } from '../lib/utils';
import { BACK_PRIORITY, useBackHandler } from '../lib/backButtonManager';
import { useScrollLock } from '../lib/scrollLock';

type UpiAppId = 'phonepe' | 'gpay' | 'paytm' | 'any';

interface UpiAppOption {
  id: UpiAppId;
  name: string;
  accent: string;
  badgeText: string;
  scheme: string;
}

const UPI_APPS: UpiAppOption[] = [
  {
    id: 'phonepe',
    name: 'PhonePe',
    accent: 'text-[#C084FC] border-[#A855F7]/35 bg-[#A855F7]/12',
    badgeText: 'Pe',
    scheme: 'phonepe://pay',
  },
  {
    id: 'gpay',
    name: 'Google Pay',
    accent: 'text-[#60A5FA] border-[#3B82F6]/35 bg-[#3B82F6]/12',
    badgeText: 'G',
    scheme: 'tez://upi/pay',
  },
  {
    id: 'paytm',
    name: 'Paytm',
    accent: 'text-[#38BDF8] border-[#0EA5E9]/35 bg-[#0EA5E9]/12',
    badgeText: 'P',
    scheme: 'paytmmp://pay',
  },
  {
    id: 'any',
    name: 'Other UPI',
    accent: 'text-[#A3E635] border-[#A3E635]/35 bg-[#A3E635]/12',
    badgeText: 'UPI',
    scheme: 'upi://pay',
  },
];

function buildUpiPaymentUrl(
  app: UpiAppOption,
  upiId: string,
  payeeName: string,
  amount: number,
  note: string,
): string {
  const params = new URLSearchParams({
    pa: upiId.trim(),
    pn: payeeName.trim() || 'IronDesk',
    am: String(Math.max(1, Math.round(amount))),
    cu: 'INR',
    tn: note.slice(0, 50),
  });
  return `${app.scheme}?${params.toString()}`;
}

export function PaywallModal() {
  const { showToast } = useGym();
  const {
    appConfig,
    currentGym,
    ownerEmail,
    isOwnerAuthenticated,
    subscriptionHealth,
    paywallPreviewOpen,
    readOnlyMode,
    adminViewOpen,
    sellerLoginOpen,
    sellerViewOpen,
    closePaywallPreview,
    setReadOnlyMode,
    requestActivation,
    logoutOwner,
  } = useSubscription();

  const activePlans = useMemo(() => getActiveSaasPlans(appConfig), [appConfig]);
  const [step, setStep] = useState<'plans' | 'pay'>('plans');
  const [selectedPlanId, setSelectedPlanId] = useState<string>(activePlans[0]?.id || '');
  const [selectedUpiApp, setSelectedUpiApp] = useState<UpiAppId>('phonepe');
  const [paymentLaunched, setPaymentLaunched] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [upiTxnId, setUpiTxnId] = useState('');
  const [txnError, setTxnError] = useState('');
  const txnInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (activePlans.length === 0) {
      setSelectedPlanId('');
      return;
    }
    if (!activePlans.some((p) => p.id === selectedPlanId)) {
      setSelectedPlanId(activePlans[0].id);
    }
  }, [activePlans, selectedPlanId]);

  const selectedPlan =
    activePlans.find((p) => p.id === selectedPlanId) || activePlans[0] || null;
  const activeUpiAppObj = UPI_APPS.find((a) => a.id === selectedUpiApp) || UPI_APPS[0];

  const blockedByOverlay = adminViewOpen || sellerViewOpen || sellerLoginOpen;
  const isHardLocked =
    isOwnerAuthenticated && subscriptionHealth.isExpired && !readOnlyMode && !blockedByOverlay;
  const shouldShow =
    isOwnerAuthenticated && (isHardLocked || (paywallPreviewOpen && !blockedByOverlay));
  const isDismissiblePreview = shouldShow && paywallPreviewOpen && !subscriptionHealth.isExpired;

  useScrollLock(shouldShow);

  // Reset to step 1 when modal re-opens fresh
  useEffect(() => {
    if (shouldShow && !currentGym.activationRequested) {
      setStep('plans');
      setPaymentLaunched(false);
      setTxnError('');
    }
  }, [shouldShow, currentGym.activationRequested]);

  // Auto-focus transaction input when user switches back from PhonePe / GPay / Paytm
  useEffect(() => {
    if (!shouldShow || step !== 'pay' || !paymentLaunched) return;
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        window.setTimeout(() => {
          txnInputRef.current?.focus();
        }, 250);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [shouldShow, step, paymentLaunched]);

  // Android hardware back: step 2 -> step 1 -> close preview
  useBackHandler(
    shouldShow && (step === 'pay' || isDismissiblePreview),
    BACK_PRIORITY.PAYWALL,
    () => {
      if (step === 'pay' && !currentGym.activationRequested) {
        setStep('plans');
        return true;
      }
      if (isDismissiblePreview) {
        closePaywallPreview();
        return true;
      }
      return false;
    },
  );

  if (!shouldShow || typeof document === 'undefined') return null;

  const hasUpiId = Boolean(appConfig.adminUpiId?.trim());
  const lockedEmail = currentGym.boundEmail || ownerEmail || currentGym.email || '';
  const hasValidAdminPhone = isValidIndianPhone(appConfig.adminPhone);
  const upiRedirectUrl =
    selectedPlan && hasUpiId
      ? buildUpiPaymentUrl(
          activeUpiAppObj,
          appConfig.adminUpiId,
          'IronDesk',
          selectedPlan.price,
          `${currentGym.gymName} - ${selectedPlan.name}`,
        )
      : '';

  const proofMessage = selectedPlan
    ? buildPaymentProofWhatsAppMessage(
        currentGym,
        selectedPlan.name,
        selectedPlan.price,
        selectedPlan.durationDays,
        upiTxnId.trim().toUpperCase(),
      )
    : `Hi Admin, I would like to activate my subscription for *${currentGym.gymName}*.`;

  const handleCopyUpi = async () => {
    if (!appConfig.adminUpiId) return;
    try {
      await navigator.clipboard.writeText(appConfig.adminUpiId);
      setCopiedUpi(true);
      showToast('UPI ID copied.');
      window.setTimeout(() => setCopiedUpi(false), 1800);
    } catch {
      showToast('Could not copy UPI ID.', 'warning');
    }
  };

  const handlePasteTxn = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const cleaned = text.trim().toUpperCase().replace(/\s+/g, '');
      if (cleaned) {
        setUpiTxnId(cleaned.slice(0, 40));
        setTxnError('');
        showToast('Transaction ID pasted.');
      } else {
        showToast('Clipboard is empty.', 'warning');
      }
    } catch {
      showToast('Paste manually in the box.', 'warning');
      txnInputRef.current?.focus();
    }
  };

  const handleRequestSubmit = () => {
    if (!selectedPlan) return;
    const cleaned = upiTxnId.trim().toUpperCase().replace(/\s+/g, '');
    if (!cleaned || cleaned.length < 6 || !/^[A-Z0-9-]+$/.test(cleaned)) {
      setTxnError('Valid UPI Transaction ID / UTR daalein (min 6 digits/letters).');
      txnInputRef.current?.focus();
      return;
    }
    setTxnError('');
    requestActivation(selectedPlan, cleaned);
  };

  return createPortal(
    <div className="fixed inset-0 z-[110] bg-[#0B0D11]/95 flex items-start sm:items-center justify-center p-4 overflow-y-auto overscroll-contain no-print">
      <div className="w-full max-w-md max-h-[calc(100dvh-2rem)] my-auto bg-[#141820] border border-[#262C38] rounded-3xl shadow-2xl shadow-black/75 flex flex-col overflow-hidden animate-sheet-up">
        {/* Compact Header */}
        <div className="relative px-5 pt-5 pb-4 bg-[#191E28] border-b border-white/8 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              {step === 'pay' && !currentGym.activationRequested && (
                <button
                  type="button"
                  onClick={() => setStep('plans')}
                  aria-label="Back to plans"
                  className="w-8 h-8 rounded-xl bg-white/8 hover:bg-white/15 text-zinc-200 flex items-center justify-center shrink-0 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold text-white tracking-tight truncate">
                    {currentGym.activationRequested
                      ? 'Verification Pending'
                      : step === 'plans'
                        ? 'Choose Plan'
                        : 'Complete Payment'}
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                      subscriptionHealth.isExpired
                        ? 'bg-[#EF4444]/15 text-[#EF4444]'
                        : 'bg-[#A3E635]/15 text-[#A3E635]'
                    }`}
                  >
                    {subscriptionHealth.isExpired ? 'Expired' : subscriptionHealth.label}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 truncate mt-0.5">
                  {currentGym.gymName}
                  {subscriptionHealth.isExpired
                    ? ` · Expired ${formatShortDate(currentGym.expiryDate)}`
                    : ''}
                </p>
              </div>
            </div>

            {isDismissiblePreview && (
              <button
                type="button"
                onClick={closePaywallPreview}
                aria-label="Close upgrade modal"
                className="w-8 h-8 rounded-xl bg-white/8 hover:bg-white/15 text-zinc-300 flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y smooth-scroll">
          {currentGym.activationRequested ? (
            /* SUBMITTED / PENDING VERIFICATION STATE */
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#F59E0B]/10 border border-[#F59E0B]/35 p-4 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[#F59E0B]/18 text-[#F59E0B] mx-auto flex items-center justify-center">
                  <Clock className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <p className="text-base font-extrabold text-white">
                    {currentGym.activationRequestedPlanName || 'Subscription Plan'}
                    {typeof currentGym.activationRequestedPlanPrice === 'number'
                      ? ` · ${formatINR(currentGym.activationRequestedPlanPrice)}`
                      : ''}
                  </p>
                  <p className="text-xs text-zinc-300">
                    Request sent to Admin. Approval milte hi plan active ho jayega.
                  </p>
                </div>

                {currentGym.activationRequestedTxnId && (
                  <div className="rounded-xl bg-[#0D1016] border border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-400">UTR / Txn ID</span>
                    <span className="font-mono font-bold text-[#A3E635] truncate">
                      {currentGym.activationRequestedTxnId}
                    </span>
                  </div>
                )}
              </div>

              {hasValidAdminPhone && (
                <a
                  href={buildWhatsAppUrl(appConfig.adminPhone, proofMessage)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] rounded-xl bg-[#22C55E]/15 hover:bg-[#22C55E]/25 border border-[#22C55E]/35 text-[#22C55E] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Share Proof on WhatsApp
                </a>
              )}
            </div>
          ) : step === 'plans' ? (
            /* STEP 1: CLEAN PLAN SELECTION */
            <div className="space-y-3.5">
              {activePlans.length === 0 ? (
                <div className="rounded-2xl bg-[#0D1016] border border-dashed border-white/15 p-5 text-center space-y-2">
                  <p className="text-sm font-bold text-white">No active plans yet</p>
                  {hasValidAdminPhone && (
                    <a
                      href={buildWhatsAppUrl(appConfig.adminPhone, proofMessage)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[40px] px-4 rounded-xl bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#22C55E] text-xs font-bold items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Contact Admin
                    </a>
                  )}
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    {activePlans.map((plan) => {
                      const isSelected = selectedPlan?.id === plan.id;
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setSelectedPlanId(plan.id)}
                          className={`w-full text-left px-4 py-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-all ${
                            isSelected
                              ? 'bg-[#A3E635]/10 border-[#A3E635] ring-1 ring-[#A3E635]/30'
                              : 'bg-[#0D1016] border-[#252A35] hover:border-zinc-600'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-white truncate">
                                {plan.name}
                              </span>
                              {plan.badge && (
                                <span className="px-1.5 py-0.5 rounded bg-[#22C55E]/15 text-[#22C55E] text-[10px] font-bold shrink-0">
                                  {plan.badge}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-zinc-400 mt-0.5">
                              {plan.durationDays} {plan.durationDays === 1 ? 'day' : 'days'} validity
                            </p>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-mono text-xl font-extrabold text-white tabular-nums">
                              {formatINR(plan.price)}
                            </span>
                            {isSelected ? (
                              <CheckCircle2 className="w-5 h-5 text-[#A3E635]" />
                            ) : (
                              <span className="w-5 h-5 rounded-full border border-zinc-600" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Clean Note Box on Plan Page */}
                  <div className="rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#FCD34D]">
                    <Info className="w-4 h-4 shrink-0 text-[#F59E0B]" />
                    <p className="font-medium leading-snug">
                      Note: Payment ke baad Transaction ID (UTR) copy kar lena.
                    </p>
                  </div>

                  {/* Primary Action -> Move to UPI App Payment Step */}
                  {selectedPlan && (
                    <button
                      type="button"
                      onClick={() => {
                        setStep('pay');
                        setTxnError('');
                      }}
                      className="w-full min-h-[48px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] active:scale-[0.98] text-[#0B0D11] font-extrabold text-sm flex items-center justify-center gap-2 transition-all"
                    >
                      Continue to Pay {formatINR(selectedPlan.price)}
                      <ArrowUpRight className="w-4 h-4" />
                    </button>
                  )}
                </>
              )}
            </div>
          ) : selectedPlan ? (
            /* STEP 2: SELECT UPI APP -> DIRECT PAY -> PASTE UTR & SUBMIT */
            <div className="space-y-4">
              {/* Selected Plan Compact Strip */}
              <div className="rounded-2xl bg-[#0D1016] border border-[#252A35] px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-zinc-200 truncate">{selectedPlan.name}</p>
                  <p className="text-[11px] text-zinc-400">
                    {selectedPlan.durationDays} {selectedPlan.durationDays === 1 ? 'day' : 'days'}
                  </p>
                </div>
                <p className="font-mono text-2xl font-extrabold text-[#A3E635] tabular-nums shrink-0">
                  {formatINR(selectedPlan.price)}
                </p>
              </div>

              {/* 1. Choose UPI App */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <Smartphone className="w-3.5 h-3.5 text-[#A3E635]" />
                  Select UPI App
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {UPI_APPS.map((app) => {
                    const active = selectedUpiApp === app.id;
                    return (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => setSelectedUpiApp(app.id)}
                        className={`min-h-[48px] px-3 rounded-xl border flex items-center gap-2.5 text-left transition-all ${
                          active
                            ? 'bg-white/8 border-[#A3E635] ring-1 ring-[#A3E635]/30'
                            : 'bg-[#0D1016] border-[#252A35] hover:border-zinc-600'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-lg border text-[10px] font-extrabold flex items-center justify-center shrink-0 ${app.accent}`}
                        >
                          {app.badgeText}
                        </span>
                        <span className="text-xs font-bold text-white truncate">{app.name}</span>
                      </button>
                    );
                  })}
                </div>

                {hasUpiId ? (
                  <a
                    href={upiRedirectUrl}
                    onClick={() => setPaymentLaunched(true)}
                    className="w-full min-h-[48px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] active:scale-[0.98] text-[#0B0D11] font-extrabold text-sm flex items-center justify-center gap-2 transition-all mt-1"
                  >
                    Pay {formatINR(selectedPlan.price)} via {activeUpiAppObj.name}
                    <ArrowUpRight className="w-4 h-4" />
                  </a>
                ) : (
                  <div className="rounded-xl bg-[#EF4444]/12 border border-[#EF4444]/35 px-3 py-2.5 text-xs text-[#FCA5A5] font-medium">
                    Admin UPI ID abhi set nahi hai.
                  </div>
                )}

                {hasUpiId && (
                  <div className="flex items-center justify-between gap-2 px-1 pt-0.5 text-[11px]">
                    <span className="font-mono text-zinc-400 truncate">
                      UPI: {appConfig.adminUpiId}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyUpi()}
                      className="text-zinc-200 hover:text-[#A3E635] font-semibold flex items-center gap-1 shrink-0"
                    >
                      {copiedUpi ? (
                        <>
                          <Check className="w-3 h-3 text-[#22C55E]" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* 2. Transaction ID Proof Input */}
              <div
                className={`rounded-2xl p-3.5 border space-y-2.5 transition-colors ${
                  paymentLaunched
                    ? 'bg-[#171D15] border-[#A3E635]/45'
                    : 'bg-[#0D1016] border-[#252A35]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="paywall-upi-txn-id"
                    className="text-xs font-bold text-white"
                  >
                    Transaction ID (UTR) <span className="text-[#EF4444]">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => void handlePasteTxn()}
                    className="px-2 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-[#A3E635] text-[10px] font-bold flex items-center gap-1 shrink-0"
                  >
                    <ClipboardPaste className="w-3 h-3" />
                    Paste
                  </button>
                </div>

                <input
                  ref={txnInputRef}
                  id="paywall-upi-txn-id"
                  type="text"
                  inputMode="text"
                  autoCapitalize="characters"
                  value={upiTxnId}
                  onChange={(e) => {
                    setUpiTxnId(e.target.value.toUpperCase());
                    if (txnError) setTxnError('');
                  }}
                  placeholder="Enter 12-digit UTR / Ref ID"
                  maxLength={40}
                  className={`w-full min-h-[44px] rounded-xl bg-[#181B22] border px-3.5 text-sm font-mono text-white placeholder:text-zinc-500 focus:outline-none ${
                    txnError
                      ? 'border-[#EF4444] focus:border-[#EF4444]'
                      : 'border-[#2A2F3A] focus:border-[#A3E635]'
                  }`}
                />

                {txnError ? (
                  <p className="text-[11px] font-semibold text-[#EF4444]">{txnError}</p>
                ) : (
                  <p className="text-[11px] text-[#FCD34D]">
                    Payment ke baad Transaction ID copy karke yahan daalein.
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleRequestSubmit}
                  className="w-full min-h-[46px] rounded-xl bg-[#22C55E] hover:bg-[#1ea853] active:scale-[0.98] text-[#0B0D11] font-extrabold text-sm transition-all"
                >
                  Submit &amp; Activate Request
                </button>
              </div>
            </div>
          ) : null}

          {/* Clean Minimal Footer */}
          <div className="pt-3 border-t border-white/8 flex items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setReadOnlyMode(true);
                closePaywallPreview();
              }}
              className="min-h-[32px] text-zinc-400 hover:text-white font-semibold flex items-center gap-1"
            >
              <Eye className="w-3.5 h-3.5" />
              Read-Only
            </button>

            <div className="flex items-center gap-3 min-w-0">
              {lockedEmail && (
                <span className="hidden sm:flex items-center gap-1 text-zinc-500 font-mono truncate max-w-[140px]">
                  <Lock className="w-3 h-3 text-[#22C55E] shrink-0" />
                  <span className="truncate">{lockedEmail}</span>
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  closePaywallPreview();
                  void logoutOwner();
                }}
                className="min-h-[32px] text-[#EF4444] hover:opacity-80 font-semibold flex items-center gap-1 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Logout
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
