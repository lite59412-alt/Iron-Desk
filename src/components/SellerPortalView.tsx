import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgeIndianRupee,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Handshake,
  LayoutGrid,
  Link2,
  Lock,
  LogOut,
  MessageCircle,
  Phone,
  Search,
  ShoppingBag,
  User,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { useGym } from '../contexts/GymContext';
import { useSubscription } from '../contexts/SubscriptionContext';
import {
  buildSellerReferralUrl,
  buildSellerShareWhatsAppMessage,
  getPrimaryPlanPrice,
  getSellerAvailableBalance,
  getSellerPendingWithdrawals,
  getSubscriptionHealth,
} from '../lib/subscriptionStore';
import {
  buildWhatsAppUrl,
  formatINR,
  formatShortDate,
  sanitizePhone,
} from '../lib/utils';
import type { WithdrawalMethod } from '../types';
import { FullPageProfile, inputClass, labelClass } from './ui/Primitives';
import {
  BACK_PRIORITY,
  useBackHandler,
  useTabHistory,
} from '../lib/backButtonManager';
import gymBgImg from '../assets/images/gym_app_background_1797948194329.jpg';

type SellerTab = 'overview' | 'sales' | 'payouts';
type SellerDetailView = 'installs' | 'paid_sales' | 'commission' | null;
type InstallFilter = 'all' | 'trial' | 'paid' | 'expired';

const PAYOUT_METHODS: { key: WithdrawalMethod; label: string }[] = [
  { key: 'phonepe', label: 'PhonePe' },
  { key: 'gpay', label: 'GPay' },
  { key: 'paytm', label: 'Paytm' },
  { key: 'bank', label: 'Bank Transfer' },
];

const METHOD_LABEL_MAP: Record<WithdrawalMethod, string> = {
  phonepe: 'PhonePe',
  gpay: 'GPay',
  paytm: 'Paytm',
  bank: 'Bank Transfer',
};

function getMonthKey(isoOrDate: string): string {
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return 'unknown';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatMonthLabel(monthKey: string, short = false): string {
  if (monthKey === 'unknown') return 'Other';
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, 1);
  if (Number.isNaN(d.getTime())) return monthKey;
  return d.toLocaleDateString('en-IN', {
    month: short ? 'short' : 'long',
    year: 'numeric',
  });
}

export function SellerPortalView() {
  const { showToast } = useGym();
  const {
    appConfig,
    gyms,
    activeSeller,
    sellerSales,
    withdrawals,
    closeSellerLogin,
    loginAsSeller,
    logoutSeller,
    requestSellerWithdrawal,
  } = useSubscription();

  // Login Form State
  const [sellerIdInput, setSellerIdInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState('');

  // Dashboard Tab State with Android Back navigation stack
  const { tab, setTab } = useTabHistory<SellerTab>('overview', {
    active: Boolean(activeSeller),
    priority: BACK_PRIORITY.PANEL_SUBTAB,
    rootTab: 'overview',
  });
  useBackHandler(!activeSeller, BACK_PRIORITY.PANEL_ROOT, () => {
    closeSellerLogin();
    return true;
  });
  const [detailView, setDetailView] = useState<SellerDetailView>(null);
  const [installFilter, setInstallFilter] = useState<InstallFilter>('all');
  const [salesFilter, setSalesFilter] = useState<InstallFilter>('all');
  const [selectedSalesMonth, setSelectedSalesMonth] = useState<string>('all');
  const [expandedMonth, setExpandedMonth] = useState<string | null>(null);
  const [installSearch, setInstallSearch] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState<WithdrawalMethod>('phonepe');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawError, setWithdrawError] = useState('');

  // Payment Details Form State
  const [upiId, setUpiId] = useState('');
  const [phone, setPhone] = useState('');
  const [holderName, setHolderName] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNo, setAccountNo] = useState('');
  const [ifsc, setIfsc] = useState('');

  useEffect(() => {
    if (!activeSeller) return;
    setUpiId(activeSeller.paymentDetails.upiId || '');
    setPhone(activeSeller.paymentDetails.phone || '');
    setHolderName(activeSeller.paymentDetails.holderName || activeSeller.name || '');
    setBankName(activeSeller.paymentDetails.bankName || '');
    setAccountNo(activeSeller.paymentDetails.accountNo || '');
    setIfsc(activeSeller.paymentDetails.ifsc || '');
  }, [activeSeller]);

  const mySales = useMemo(() => {
    if (!activeSeller) return [];
    return sellerSales.filter((s) => s.sellerId === activeSeller.sellerId);
  }, [activeSeller, sellerSales]);

  const myReferredGyms = useMemo(() => {
    if (!activeSeller) return [];
    const code = activeSeller.referralCode.toUpperCase();
    const id = activeSeller.sellerId.toUpperCase();
    return gyms.filter((g) => {
      const ref = (g.referredBySellerId || '').toUpperCase();
      return ref === code || ref === id;
    });
  }, [activeSeller, gyms]);

  const myWithdrawals = useMemo(() => {
    if (!activeSeller) return [];
    return withdrawals.filter((w) => w.sellerId === activeSeller.sellerId);
  }, [activeSeller, withdrawals]);

  const pendingAmount = useMemo(() => {
    if (!activeSeller) return 0;
    return getSellerPendingWithdrawals(activeSeller.sellerId, withdrawals);
  }, [activeSeller, withdrawals]);

  const availableBalance = useMemo(() => {
    if (!activeSeller) return 0;
    return getSellerAvailableBalance(activeSeller, withdrawals);
  }, [activeSeller, withdrawals]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const res = await loginAsSeller(sellerIdInput, passwordInput);
    if (!res.ok) {
      setLoginError(res.error || 'Invalid credentials.');
    } else {
      setPasswordInput('');
    }
  };

  // ---- ISOLATED SELLER LOGIN VIEW ----
  if (!activeSeller) {
    return (
      <div className="relative min-h-dvh bg-[#0B0D11] text-[#F4F5F7] flex flex-col justify-center px-4 py-10 overflow-x-clip">
        <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
          <img
            src={gymBgImg}
            alt=""
            className="absolute inset-0 w-full h-full object-cover object-center opacity-[0.22]"
          />
          <div className="absolute inset-0 bg-gym-grid opacity-45" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0B0D11]/82 via-[#0B0D11]/72 to-[#0B0D11]/95" />
        </div>

        <div className="relative z-10 w-full max-w-sm mx-auto space-y-5">
          <button
            type="button"
            onClick={closeSellerLogin}
            className="min-h-[38px] px-3 rounded-xl bg-white/6 hover:bg-white/12 text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Owner Login
          </button>

          <div className="gym-card rounded-2xl p-5 sm:p-6 space-y-5 shadow-2xl shadow-black/50">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#A3E635]/15 text-[#A3E635] flex items-center justify-center shrink-0">
                <Handshake className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-white">Seller Partner Login</h1>
                <p className="text-xs text-zinc-400">Referral links, sales &amp; payouts</p>
              </div>
            </div>

            <form onSubmit={handleLoginSubmit} className="space-y-3.5">
              <div>
                <label className={labelClass} htmlFor="seller-login-id">
                  Seller ID / Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="seller-login-id"
                    type="text"
                    required
                    autoComplete="username"
                    value={sellerIdInput}
                    onChange={(e) => {
                      setSellerIdInput(e.target.value);
                      if (loginError) setLoginError('');
                    }}
                    placeholder="e.g., SLR101"
                    className={`${inputClass} pl-10 font-mono uppercase`}
                  />
                </div>
              </div>

              <div>
                <label className={labelClass} htmlFor="seller-login-pw">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="seller-login-pw"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={passwordInput}
                    onChange={(e) => {
                      setPasswordInput(e.target.value);
                      if (loginError) setLoginError('');
                    }}
                    placeholder="Enter seller password"
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </div>

              {loginError && (
                <p className="text-xs text-[#EF4444] font-semibold bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-lg px-3 py-2">
                  {loginError}
                </p>
              )}

              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-sm font-extrabold transition-colors"
              >
                Open Partner Dashboard
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // ---- STRICTLY ISOLATED SELLER DASHBOARD ----
  const referralUrl = buildSellerReferralUrl(
    activeSeller.referralCode,
    appConfig.apkDownloadUrl,
    appConfig.appVersion,
  );
  const shareWhatsAppUrl = buildWhatsAppUrl(
    '',
    buildSellerShareWhatsAppMessage(
      activeSeller.name,
      referralUrl,
      getPrimaryPlanPrice(appConfig),
      appConfig.trialDays,
    ),
  );

  const handleCopyReferral = async () => {
    try {
      await navigator.clipboard.writeText(referralUrl);
      showToast('Referral link copied!');
    } catch {
      showToast('Copy failed — please select and copy the link manually.', 'warning');
    }
  };

  const handleWithdrawalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawError('');
    const res = await requestSellerWithdrawal(Number(withdrawAmount), withdrawMethod, {
      phone,
      upiId,
      holderName,
      bankName,
      accountNo,
      ifsc,
    });
    if (!res.ok) {
      setWithdrawError(res.error || 'Could not submit request.');
      return;
    }
    setWithdrawAmount('');
  };

  // Helper to classify each referred gym unambiguously (paid / trial / expired)
  const getGymStage = (gymId: string, status: 'active' | 'trial' | 'expired'): 'paid' | 'trial' | 'expired' => {
    if (status === 'active' || mySales.some((s) => s.gymId === gymId)) return 'paid';
    if (status === 'trial') return 'trial';
    return 'expired';
  };

  // Combine referred gyms + conversion entries into a clean referral lifecycle list
  const salesRows = myReferredGyms.map((gym) => {
    const h = getSubscriptionHealth(gym);
    const gymSales = mySales.filter((s) => s.gymId === gym.gymId);
    const latestSale = gymSales[0] || null;
    const stage = getGymStage(gym.gymId, h.status);
    const statusLabel: 'Paid' | 'Free Trial' | 'Expired' =
      stage === 'paid' ? 'Paid' : stage === 'trial' ? 'Free Trial' : 'Expired';

    return {
      key: gym.gymId,
      gymName: gym.gymName,
      ownerName: gym.ownerName || 'Gym Owner',
      phone: sanitizePhone(gym.phone || ''),
      stage,
      statusLabel,
      planType: latestSale ? latestSale.planType : gym.planType,
      saleAmount: gymSales.reduce((sum, s) => sum + s.saleAmount, 0),
      commissionEarned: gymSales.reduce((sum, s) => sum + s.commissionAmount, 0),
      date: latestSale ? latestSale.createdAt : gym.trialStartDate,
      salesCount: gymSales.length,
      membersCount: gym.totalMembers || 0,
    };
  });

  // Also include any historical sale or showcase entry whose gym record isn't in gyms list
  mySales.forEach((sale) => {
    if (!myReferredGyms.some((g) => g.gymId === sale.gymId)) {
      const isTrial = sale.status === 'trial';
      salesRows.push({
        key: sale.id,
        gymName: sale.gymName,
        ownerName: sale.ownerName || 'Gym Owner',
        phone: sanitizePhone(sale.ownerPhone || ''),
        stage: isTrial ? 'trial' : 'paid',
        statusLabel: isTrial ? 'Free Trial' : 'Paid',
        planType: sale.planType,
        saleAmount: sale.saleAmount,
        commissionEarned: sale.commissionAmount,
        date: sale.createdAt,
        salesCount: 1,
        membersCount: typeof sale.membersCount === 'number' ? sale.membersCount : 0,
      });
    }
  });

  salesRows.sort((a, b) => b.date.localeCompare(a.date));

  const isShowcase = Boolean(activeSeller.isPersonalShowcase);
  const rawPaidSales = mySales.filter((s) => s.status !== 'trial');
  const rawTotalRevenue = rawPaidSales.reduce((sum, s) => sum + s.saleAmount, 0);
  const totalRevenue =
    isShowcase && typeof activeSeller.showcaseRevenue === 'number'
      ? activeSeller.showcaseRevenue
      : rawTotalRevenue;
  const sortedSales = [...rawPaidSales].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const sortedReferredGyms = [...myReferredGyms].sort((a, b) =>
    b.trialStartDate.localeCompare(a.trialStartDate),
  );

  type InstallListItem = {
    key: string;
    gymName: string;
    ownerName: string;
    phone: string;
    stage: 'paid' | 'trial' | 'expired';
    statusLabel: string;
    joinedDate: string;
    totalMembers: number;
  };

  const combinedInstallItems: InstallListItem[] = [
    ...sortedReferredGyms.map((gym) => {
      const h = getSubscriptionHealth(gym);
      const stage = getGymStage(gym.gymId, h.status);
      return {
        key: gym.gymId,
        gymName: gym.gymName,
        ownerName: gym.ownerName || 'Gym Owner',
        phone: sanitizePhone(gym.phone || ''),
        stage,
        statusLabel: h.label,
        joinedDate: gym.trialStartDate,
        totalMembers: gym.totalMembers || 0,
      };
    }),
    ...mySales
      .filter((sale) => !myReferredGyms.some((g) => g.gymId === sale.gymId))
      .map((sale) => {
        const isTrial = sale.status === 'trial';
        return {
          key: sale.id,
          gymName: sale.gymName,
          ownerName: sale.ownerName || 'Gym Owner',
          phone: sanitizePhone(sale.ownerPhone || ''),
          stage: (isTrial ? 'trial' : 'paid') as 'paid' | 'trial',
          statusLabel: isTrial ? 'Free Trial Active' : `${sale.planType} (Active)`,
          joinedDate: sale.createdAt,
          totalMembers:
            typeof sale.membersCount === 'number'
              ? sale.membersCount
              : isTrial
                ? 45
                : 110,
        };
      }),
  ].sort((a, b) => (b.joinedDate || '').localeCompare(a.joinedDate || ''));

  const installCounts = {
    all: sortedReferredGyms.length,
    paid: sortedReferredGyms.filter((g) => getGymStage(g.gymId, getSubscriptionHealth(g).status) === 'paid').length,
    trial: sortedReferredGyms.filter((g) => getGymStage(g.gymId, getSubscriptionHealth(g).status) === 'trial').length,
    expired: sortedReferredGyms.filter((g) => getGymStage(g.gymId, getSubscriptionHealth(g).status) === 'expired').length,
  };

  const installViewCounts = isShowcase
    ? {
        all: combinedInstallItems.length,
        paid: combinedInstallItems.filter((i) => i.stage === 'paid').length,
        trial: combinedInstallItems.filter((i) => i.stage === 'trial').length,
        expired: combinedInstallItems.filter((i) => i.stage === 'expired').length,
      }
    : installCounts;

  const displayInstallsCount = isShowcase ? activeSeller.totalInstalls : installCounts.all;
  const displayTrialCount = isShowcase
    ? salesRows.filter((r) => r.stage === 'trial').length
    : installCounts.trial;
  const displayPaidCount = isShowcase ? activeSeller.totalSales : installCounts.paid;

  const filteredInstalls = combinedInstallItems.filter((item) => {
    if (installFilter !== 'all' && item.stage !== installFilter) return false;
    const q = installSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.gymName.toLowerCase().includes(q) ||
      item.ownerName.toLowerCase().includes(q) ||
      item.phone.includes(q)
    );
  });

  // Group paid sales & commissions by month (newest month first)
  const monthlyEarnings = (() => {
    const map = new Map<
      string,
      {
        key: string;
        label: string;
        shortLabel: string;
        sales: typeof sortedSales;
        salesCount: number;
        revenue: number;
        commission: number;
      }
    >();
    sortedSales.forEach((sale) => {
      const key = getMonthKey(sale.createdAt);
      const existing = map.get(key);
      if (existing) {
        existing.sales.push(sale);
        existing.salesCount += 1;
        existing.revenue += sale.saleAmount;
        existing.commission += sale.commissionAmount;
      } else {
        map.set(key, {
          key,
          label: formatMonthLabel(key, false),
          shortLabel: formatMonthLabel(key, true),
          sales: [sale],
          salesCount: 1,
          revenue: sale.saleAmount,
          commission: sale.commissionAmount,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.key.localeCompare(a.key));
  })();

  // Collect all unique months present in salesRows for the Sales History filter
  const salesMonthOptions = (() => {
    const keys = new Set<string>();
    salesRows.forEach((r) => keys.add(getMonthKey(r.date)));
    monthlyEarnings.forEach((m) => keys.add(m.key));
    return Array.from(keys)
      .filter((k) => k !== 'unknown')
      .sort((a, b) => b.localeCompare(a))
      .map((key) => ({ key, label: formatMonthLabel(key, false) }));
  })();

  const selectedMonthSummary =
    selectedSalesMonth === 'all'
      ? {
          label: 'All Months',
          paidSales: isShowcase ? activeSeller.totalSales : sortedSales.length,
          revenue: totalRevenue,
          commission: isShowcase
            ? activeSeller.totalCommission
            : sortedSales.reduce((sum, s) => sum + s.commissionAmount, 0),
        }
      : (() => {
          const found = monthlyEarnings.find((m) => m.key === selectedSalesMonth);
          return {
            label: formatMonthLabel(selectedSalesMonth, false),
            paidSales: found?.salesCount || 0,
            revenue: found?.revenue || 0,
            commission: found?.commission || 0,
          };
        })();

  const filteredSalesRows = salesRows.filter((row) => {
    if (salesFilter !== 'all' && row.stage !== salesFilter) return false;
    if (selectedSalesMonth !== 'all' && getMonthKey(row.date) !== selectedSalesMonth) {
      return false;
    }
    return true;
  });

  const buildApproachMessage = (
    ownerName: string,
    gymName: string,
    isSubscribed: boolean,
  ) => {
    if (isSubscribed) {
      return `Hi ${ownerName || 'Sir'}, thank you for choosing *IronDesk* for *${gymName}*! Let me know anytime if you need any help with the app or want to upgrade/renew your plan.\n\n— ${activeSeller.name}, IronDesk Partner`;
    }
    const startPrice = getPrimaryPlanPrice(appConfig);
    return `Hi ${ownerName || 'Sir'}, I noticed *${gymName}* installed *IronDesk* via my partner link! Hope you're liking the app.\n\nTo continue using member management, fee reminders & staff tracking without interruption, you can activate a subscription plan${startPrice > 0 ? ` starting at just *₹${startPrice}*` : ''}.\n\nReply here if you want quick help activating!\n\n— ${activeSeller.name}, IronDesk Partner`;
  };

  const commissionMode = activeSeller.customCommissionType || appConfig.commissionType;
  const shortRate =
    activeSeller.customCommissionType && typeof activeSeller.customMonthlyCommission === 'number'
      ? activeSeller.customMonthlyCommission
      : appConfig.monthlyCommission;
  const longRate =
    activeSeller.customCommissionType && typeof activeSeller.customYearlyCommission === 'number'
      ? activeSeller.customYearlyCommission
      : appConfig.yearlyCommission;
  const rateLabel =
    commissionMode === 'fixed'
      ? `₹${shortRate} (<180d) · ₹${longRate} (180d+)`
      : `${shortRate}% (<180d) · ${longRate}% (180d+)`;

  return (
    <div className="min-h-dvh bg-[#0B0D11] text-[#F4F5F7] relative overflow-x-clip">
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <div className="absolute inset-0 bg-gym-grid opacity-55" />
        <div className="absolute inset-0 bg-gym-ambient opacity-75" />
      </div>

      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-15 px-4 lg:px-8 bg-[#0B0D11]/95 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#A3E635]/15 text-[#A3E635] flex items-center justify-center shrink-0">
            <Handshake className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
              {activeSeller.name}
            </h1>
            <p className="text-[11px] font-mono text-[#A3E635] truncate">
              Partner ID: {activeSeller.referralCode}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={logoutSeller}
          className="min-h-[38px] px-3 rounded-xl bg-[#EF4444]/12 hover:bg-[#EF4444]/20 text-[#EF4444] text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Logout
        </button>
      </header>

      {/* Sticky 3-Tab Navigation Bar */}
      <nav className="sticky top-15 z-20 bg-[#0B0D11]/95 border-b border-white/8 px-4 lg:px-8 py-2">
        <div className="max-w-5xl mx-auto grid grid-cols-3 gap-1 bg-[#14171D] border border-white/8 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setTab('overview')}
            className={`min-h-[40px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
              tab === 'overview'
                ? 'bg-[#A3E635] text-[#0B0D11]'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Overview</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('sales')}
            className={`min-h-[40px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
              tab === 'sales'
                ? 'bg-[#A3E635] text-[#0B0D11]'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Sales History</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('payouts')}
            className={`min-h-[40px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
              tab === 'payouts'
                ? 'bg-[#A3E635] text-[#0B0D11]'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Wallet className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Withdrawals</span>
          </button>
        </div>
      </nav>

      <main className="relative z-10 max-w-5xl mx-auto px-4 lg:px-8 py-5 pb-16 space-y-5">
        {/* TAB 1: OVERVIEW (REFERRAL LINK + ACCURATE JOINED / TRIAL / PAID STATS) */}
        {tab === 'overview' && (
          <div className="space-y-4">
            {/* Personal Referral Link Card */}
            <section className="gym-card rounded-2xl p-4 sm:p-5 space-y-3 border border-[#A3E635]/25">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-[#A3E635]" />
                  <h2 className="text-sm font-extrabold text-white">My Referral Link</h2>
                </div>
                <span className="text-[11px] text-zinc-400 font-mono">
                  {rateLabel}
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0F1115] border border-white/10 flex items-center overflow-x-auto no-scrollbar">
                  <code className="text-xs font-mono text-[#A3E635] whitespace-nowrap">
                    {referralUrl}
                  </code>
                </div>
                <div className="grid grid-cols-2 sm:flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopyReferral}
                    className="min-h-[44px] px-4 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy Link
                  </button>
                  <a
                    href={shareWhatsAppUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 rounded-xl bg-[#22C55E] hover:bg-[#1ea853] text-[#0B0D11] text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Share
                  </a>
                </div>
              </div>
            </section>

            {/* 4 Clear Accurate KPI Cards */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => {
                  setInstallFilter('all');
                  setInstallSearch('');
                  setDetailView('installs');
                }}
                className="text-left gym-card hover:border-[#A3E635]/45 rounded-2xl p-4 space-y-1 transition-all active:scale-[0.98]"
              >
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Total Downloads</span>
                  <Download className="w-4 h-4 text-zinc-400" />
                </div>
                <div className="flex items-end justify-between gap-2">
                  <p className="font-mono text-2xl font-extrabold text-white tabular-nums">
                    {displayInstallsCount}
                  </p>
                  <ChevronRight className="w-4 h-4 text-zinc-500 mb-1 shrink-0" />
                </div>
                <p className="text-[10px] text-zinc-500 truncate">
                  {displayTrialCount > 0
                    ? `${displayTrialCount} active free trial`
                    : 'View gyms & contacts'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setDetailView('paid_sales')}
                className="text-left gym-card hover:border-[#A3E635]/45 rounded-2xl p-4 space-y-1 transition-all active:scale-[0.98]"
              >
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Total Paid Gyms</span>
                  <ShoppingBag className="w-4 h-4 text-[#A3E635]" />
                </div>
                <div className="flex items-end justify-between gap-2">
                  <p className="font-mono text-2xl font-extrabold text-[#A3E635] tabular-nums">
                    {displayPaidCount}
                  </p>
                  <ChevronRight className="w-4 h-4 text-zinc-500 mb-1 shrink-0" />
                </div>
                <p className="text-[10px] text-zinc-500 truncate">
                  {formatINR(totalRevenue)} revenue
                </p>
              </button>

              <button
                type="button"
                onClick={() => setDetailView('commission')}
                className="text-left gym-card hover:border-[#22C55E]/45 rounded-2xl p-4 space-y-1 transition-all active:scale-[0.98]"
              >
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Commission Earned</span>
                  <BadgeIndianRupee className="w-4 h-4 text-[#22C55E]" />
                </div>
                <div className="flex items-end justify-between gap-2">
                  <p className="font-mono text-2xl font-extrabold text-[#22C55E] tabular-nums">
                    {formatINR(activeSeller.totalCommission)}
                  </p>
                  <ChevronRight className="w-4 h-4 text-zinc-500 mb-1 shrink-0" />
                </div>
                <p className="text-[10px] text-zinc-500 truncate">
                  Earnings breakdown
                </p>
              </button>

              <button
                type="button"
                onClick={() => setTab('payouts')}
                className="text-left gym-card hover:border-[#F59E0B]/45 rounded-2xl p-4 space-y-1 transition-all active:scale-[0.98]"
              >
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Available Balance</span>
                  <Wallet className="w-4 h-4 text-[#F59E0B]" />
                </div>
                <div className="flex items-end justify-between gap-2">
                  <p className="font-mono text-2xl font-extrabold text-[#F59E0B] tabular-nums">
                    {formatINR(availableBalance)}
                  </p>
                  <ChevronRight className="w-4 h-4 text-zinc-500 mb-1 shrink-0" />
                </div>
                <p className="text-[10px] text-zinc-500 truncate">
                  {pendingAmount > 0
                    ? `${formatINR(pendingAmount)} pending`
                    : 'Ready to withdraw'}
                </p>
              </button>
            </section>

            {/* Expired Alert Banner (only shown if any joined gym expired) */}
            {installCounts.expired > 0 && (
              <button
                type="button"
                onClick={() => {
                  setInstallFilter('expired');
                  setInstallSearch('');
                  setDetailView('installs');
                }}
                className="w-full text-left rounded-2xl px-4 py-3 bg-[#1A1316]/95 border border-[#EF4444]/35 hover:border-[#EF4444]/60 flex items-center justify-between gap-3 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#EF4444]">
                    {installCounts.expired} Expired {installCounts.expired === 1 ? 'Gym' : 'Gyms'} Need Follow-up
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    Tap to call or send a renewal message on WhatsApp.
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-[#EF4444] shrink-0" />
              </button>
            )}

            {/* Available Balance & Quick Withdraw Card */}
            <section className="gym-card rounded-2xl p-4 sm:p-5 border border-[#F59E0B]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5 tabular-nums">
                <p className="text-xs font-semibold text-zinc-400">Available to Withdraw</p>
                <p className="font-mono text-2xl sm:text-3xl font-extrabold text-[#F59E0B]">
                  {formatINR(availableBalance)}
                </p>
                {pendingAmount > 0 && (
                  <p className="text-[11px] text-zinc-400 font-mono">
                    {formatINR(pendingAmount)} pending approval
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setTab('payouts')}
                className="min-h-[44px] px-5 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 transition-colors"
              >
                <Wallet className="w-4 h-4" />
                Withdraw Money
              </button>
            </section>
          </div>
        )}

        {/* TAB 2: DEDICATED SALES HISTORY */}
        {tab === 'sales' && (
          <section className="space-y-3.5 max-w-3xl mx-auto">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div>
                <h2 className="text-base font-extrabold text-white">My Sales History</h2>
                <p className="text-xs text-zinc-400">
                  {isShowcase
                    ? `${salesRows.filter((r) => r.stage === 'paid').length} paid · ${salesRows.filter((r) => r.stage === 'trial').length} free trial`
                    : `${installCounts.paid} paid · ${installCounts.trial} free trial${installCounts.expired > 0 ? ` · ${installCounts.expired} expired` : ''}`}
                </p>
              </div>
              {salesMonthOptions.length > 0 && (
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-[#A3E635] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    aria-label="Filter by month"
                    value={selectedSalesMonth}
                    onChange={(e) => setSelectedSalesMonth(e.target.value)}
                    className="min-h-[38px] rounded-xl bg-[#181B22] border border-[#252A35] pl-8 pr-3 text-xs font-bold text-white focus:outline-none focus:border-[#A3E635]"
                  >
                    <option value="all">All Months</option>
                    {salesMonthOptions.map((m) => (
                      <option key={m.key} value={m.key}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Selected Month Earning Summary Strip */}
            <div className="gym-card rounded-2xl p-3.5 grid grid-cols-3 gap-2 tabular-nums border border-white/8">
              <div>
                <p className="text-[10px] uppercase text-zinc-500 font-semibold truncate">
                  {selectedSalesMonth === 'all' ? 'Total Paid' : 'Month Paid'}
                </p>
                <p className="font-mono text-base font-extrabold text-white mt-0.5">
                  {selectedMonthSummary.paidSales}
                </p>
              </div>
              <div>
                <p className="text-[10px] uppercase text-zinc-500 font-semibold truncate">
                  Revenue
                </p>
                <p className="font-mono text-base font-extrabold text-[#A3E635] mt-0.5">
                  {formatINR(selectedMonthSummary.revenue)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] uppercase text-zinc-500 font-semibold truncate">
                  Earned
                </p>
                <p className="font-mono text-base font-extrabold text-[#22C55E] mt-0.5">
                  +{formatINR(selectedMonthSummary.commission)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  {
                    key: 'all',
                    label: 'All',
                    count: isShowcase ? salesRows.length : installCounts.all,
                  },
                  {
                    key: 'paid',
                    label: 'Paid',
                    count: isShowcase
                      ? salesRows.filter((r) => r.stage === 'paid').length
                      : installCounts.paid,
                  },
                  {
                    key: 'trial',
                    label: 'Free Trial',
                    count: isShowcase
                      ? salesRows.filter((r) => r.stage === 'trial').length
                      : installCounts.trial,
                  },
                  {
                    key: 'expired',
                    label: 'Expired',
                    count: isShowcase
                      ? salesRows.filter((r) => r.stage === 'expired').length
                      : installCounts.expired,
                  },
                ] as { key: InstallFilter; label: string; count: number }[]
              ).map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => setSalesFilter(chip.key)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap tabular-nums transition-colors ${
                    salesFilter === chip.key
                      ? 'bg-[#A3E635] text-[#0B0D11] font-bold'
                      : 'bg-[#181B22] border border-[#252A35] text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {chip.label} ({chip.count})
                </button>
              ))}
            </div>

            {filteredSalesRows.length === 0 ? (
              <div className="gym-card rounded-2xl p-8 text-center space-y-2">
                <p className="text-sm font-bold text-white">No gyms in this filter</p>
                <p className="text-xs text-zinc-400">
                  Share your referral link from the Overview tab to add gyms and start earning.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredSalesRows.map((row) => {
                  const isPaid = row.stage === 'paid';
                  const waUrl = row.phone
                    ? buildWhatsAppUrl(
                        row.phone,
                        buildApproachMessage(row.ownerName, row.gymName, isPaid),
                      )
                    : '';

                  return (
                    <article
                      key={row.key}
                      className="gym-card rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-extrabold text-white truncate">
                              {row.gymName}
                            </h3>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                row.stage === 'paid'
                                  ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                                  : row.stage === 'trial'
                                    ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                                    : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                              }`}
                            >
                              {row.stage === 'paid' ? 'Paid · Active' : row.statusLabel}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400">
                            {row.membersCount > 0 && (
                              <span className="text-zinc-200 font-semibold tabular-nums">
                                {row.membersCount} Members
                              </span>
                            )}
                            {row.membersCount > 0 && <span className="text-zinc-600">·</span>}
                            <span className="text-[#A3E635] font-semibold">
                              {row.planType}
                            </span>
                            <span className="text-zinc-600">·</span>
                            <span className="font-mono text-zinc-400">{formatShortDate(row.date)}</span>
                          </div>
                          <p className="text-[11px] text-zinc-500 capitalize">
                            {row.ownerName}
                            {row.phone ? ` · +91 ${row.phone}` : ''}
                          </p>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/8 tabular-nums shrink-0">
                          <div className="text-left sm:text-right">
                            <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                              Sale Amount
                            </p>
                            <p className="font-mono text-sm font-bold text-white">
                              {formatINR(row.saleAmount)}
                            </p>
                          </div>
                          <div className="px-2.5 py-1.5 rounded-xl bg-[#22C55E]/12 border border-[#22C55E]/30 text-right">
                            <p className="text-[9px] uppercase tracking-wider text-[#22C55E]/80 font-bold">
                              Commission
                            </p>
                            <p className="font-mono text-sm font-extrabold text-[#22C55E]">
                              +{formatINR(row.commissionEarned)}
                            </p>
                          </div>
                        </div>
                      </div>

                      {row.phone && (
                        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-white/6">
                          <a
                            href={`tel:+91${row.phone}`}
                            className="min-h-[38px] rounded-xl bg-white/8 hover:bg-white/14 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#A3E635]" />
                            Call
                          </a>
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`min-h-[38px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
                              isPaid
                                ? 'bg-[#22C55E]/15 hover:bg-[#22C55E]/25 border border-[#22C55E]/35 text-[#22C55E]'
                                : 'bg-[#22C55E] hover:bg-[#1ea853] text-[#0B0D11]'
                            }`}
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            {isPaid ? 'Follow Up' : 'Pitch Plan'}
                          </a>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: SIMPLE WITHDRAWAL FLOW + HISTORY */}
        {tab === 'payouts' && (
          <div className="max-w-2xl mx-auto space-y-4">
            <form
              onSubmit={handleWithdrawalSubmit}
              className="gym-card rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-white">Request Withdrawal</h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Select payment method, enter details &amp; send request.
                  </p>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  <p className="text-[10px] uppercase text-zinc-500 font-semibold">Available</p>
                  <p className="font-mono text-base font-extrabold text-[#F59E0B]">
                    {formatINR(availableBalance)}
                  </p>
                </div>
              </div>

              {/* Step 1: Select Payment Method */}
              <div className="space-y-2">
                <span className={labelClass}>1. Select Payment Method</span>
                <div className="grid grid-cols-2 gap-2">
                  {PAYOUT_METHODS.map((m) => {
                    const active = withdrawMethod === m.key;
                    return (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => {
                          setWithdrawMethod(m.key);
                          if (withdrawError) setWithdrawError('');
                        }}
                        className={`min-h-[44px] px-3 rounded-xl text-xs font-bold border transition-all active:scale-[0.98] ${
                          active
                            ? 'bg-[#A3E635] border-[#A3E635] text-[#0B0D11]'
                            : 'bg-[#0F1115] border-[#252A35] text-zinc-200 hover:border-zinc-500'
                        }`}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 2: Fill Selected Method Details */}
              <div className="space-y-3 pt-1 border-t border-white/8">
                <span className="block text-xs font-semibold text-zinc-300 pt-2">
                  2. {METHOD_LABEL_MAP[withdrawMethod]} Details
                </span>

                {withdrawMethod === 'bank' ? (
                  <div className="space-y-3">
                    <div>
                      <label className={labelClass} htmlFor="wd-holder">
                        Account Holder Name *
                      </label>
                      <input
                        id="wd-holder"
                        type="text"
                        required
                        value={holderName}
                        onChange={(e) => setHolderName(e.target.value)}
                        placeholder="Full name as in bank"
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="wd-bank">
                        Bank Name
                      </label>
                      <input
                        id="wd-bank"
                        type="text"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder="e.g., SBI / HDFC / ICICI"
                        className={inputClass}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={labelClass} htmlFor="wd-ac">
                          Account Number *
                        </label>
                        <input
                          id="wd-ac"
                          type="text"
                          inputMode="numeric"
                          required
                          value={accountNo}
                          onChange={(e) => setAccountNo(e.target.value)}
                          placeholder="Account number"
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                      <div>
                        <label className={labelClass} htmlFor="wd-ifsc">
                          IFSC Code *
                        </label>
                        <input
                          id="wd-ifsc"
                          type="text"
                          required
                          maxLength={15}
                          value={ifsc}
                          onChange={(e) => setIfsc(e.target.value.toUpperCase())}
                          placeholder="HDFC0001234"
                          className={`${inputClass} font-mono uppercase`}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className={labelClass} htmlFor="wd-phone">
                        {METHOD_LABEL_MAP[withdrawMethod]} Mobile Number
                      </label>
                      <input
                        id="wd-phone"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={phone}
                        onChange={(e) => setPhone(sanitizePhone(e.target.value))}
                        placeholder="10-digit mobile number"
                        className={`${inputClass} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="wd-upi">
                        {METHOD_LABEL_MAP[withdrawMethod]} UPI ID (Optional)
                      </label>
                      <input
                        id="wd-upi"
                        type="text"
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder={
                          withdrawMethod === 'gpay'
                            ? 'yourname@okaxis'
                            : withdrawMethod === 'paytm'
                              ? '9876543210@paytm'
                              : '9876543210@ybl'
                        }
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Step 3: Amount */}
              <div className="pt-1 border-t border-white/8">
                <div className="flex items-center justify-between pt-2 mb-1.5">
                  <label className="text-xs font-semibold text-zinc-300" htmlFor="seller-wd-amount">
                    3. Amount (₹)
                  </label>
                  {availableBalance > 0 && (
                    <button
                      type="button"
                      onClick={() => setWithdrawAmount(String(availableBalance))}
                      className="text-[11px] font-bold text-[#A3E635] hover:underline"
                    >
                      Use Max ({formatINR(availableBalance)})
                    </button>
                  )}
                </div>
                <input
                  id="seller-wd-amount"
                  type="number"
                  min={1}
                  max={availableBalance || undefined}
                  required
                  value={withdrawAmount}
                  onChange={(e) => {
                    setWithdrawAmount(e.target.value);
                    if (withdrawError) setWithdrawError('');
                  }}
                  placeholder={
                    availableBalance > 0 ? `Enter up to ₹${availableBalance}` : 'No balance available'
                  }
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>

              {withdrawError && (
                <p className="text-xs text-[#EF4444] font-semibold bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-lg px-3 py-2">
                  {withdrawError}
                </p>
              )}

              <button
                type="submit"
                disabled={availableBalance <= 0}
                className="w-full min-h-[48px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-sm font-extrabold transition-colors disabled:opacity-40"
              >
                Send Withdrawal Request
              </button>
            </form>

            {/* Withdrawal History Report */}
            <section className="gym-card rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-white">Withdrawal History</h3>
              {myWithdrawals.length === 0 ? (
                <p className="text-xs text-zinc-400 py-3">No withdrawals requested yet.</p>
              ) : (
                <div className="divide-y divide-white/8">
                  {myWithdrawals.map((wd) => {
                    const methodLabel = wd.paymentMethod
                      ? METHOD_LABEL_MAP[wd.paymentMethod]
                      : wd.paymentDetailsSnapshot.accountNo
                        ? 'Bank Transfer'
                        : 'UPI';
                    const detailText =
                      wd.paymentMethod === 'bank' || (!wd.paymentMethod && wd.paymentDetailsSnapshot.accountNo)
                        ? `A/C ${wd.paymentDetailsSnapshot.accountNo}`
                        : wd.paymentDetailsSnapshot.upiId ||
                          (wd.paymentDetailsSnapshot.phone
                            ? `+91 ${wd.paymentDetailsSnapshot.phone}`
                            : 'Saved Mode');

                    return (
                      <div key={wd.id} className="py-3 first:pt-1 last:pb-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-sm font-extrabold text-white tabular-nums">
                              {formatINR(wd.amount)}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-white/8 text-zinc-200 text-[10px] font-semibold">
                              {methodLabel}
                            </span>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border shrink-0 ${
                              wd.status === 'paid'
                                ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                                : wd.status === 'rejected'
                                  ? 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                                  : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                            }`}
                          >
                            {wd.status === 'paid' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : wd.status === 'rejected' ? (
                              <XCircle className="w-3 h-3" />
                            ) : (
                              <Clock className="w-3 h-3" />
                            )}
                            {wd.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-400">
                          {detailText} · <span className="font-mono">{formatShortDate(wd.requestedAt)}</span>
                        </p>
                        {wd.txnRef && (
                          <p className="text-[10px] font-mono text-[#22C55E]">Ref: {wd.txnRef}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* FULL-PAGE DETAIL: JOINED GYMS (ACCURATE COUNT ONLY) */}
      <FullPageProfile
        open={detailView === 'installs'}
        onClose={() => setDetailView(null)}
        title="Joined Gyms"
        subtitle={`${displayInstallsCount} joined · ${displayTrialCount} free trial · ${displayPaidCount} paid`}
      >
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={installSearch}
              onChange={(e) => setInstallSearch(e.target.value)}
              placeholder="Search gym name, owner, or phone..."
              className="w-full min-h-[44px] rounded-xl gym-card pl-10 pr-9 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#A3E635]"
            />
            {installSearch && (
              <button
                type="button"
                onClick={() => setInstallSearch('')}
                aria-label="Clear search"
                className="w-7 h-7 text-zinc-400 hover:text-white absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { key: 'all', label: 'All', count: installViewCounts.all },
                { key: 'trial', label: 'Free Trial', count: installViewCounts.trial },
                { key: 'paid', label: 'Paid', count: installViewCounts.paid },
                { key: 'expired', label: 'Expired', count: installViewCounts.expired },
              ] as { key: InstallFilter; label: string; count: number }[]
            ).map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => setInstallFilter(chip.key)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap tabular-nums transition-colors ${
                  installFilter === chip.key
                    ? 'bg-[#A3E635] text-[#0B0D11] font-bold'
                    : 'bg-[#181B22] border border-[#252A35] text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {chip.label} ({chip.count})
              </button>
            ))}
          </div>

          {filteredInstalls.length === 0 ? (
            <div className="gym-card rounded-2xl p-8 text-center space-y-1.5">
              <p className="text-sm font-bold text-white">No installed gyms found</p>
              <p className="text-xs text-zinc-400">
                Share your referral link to bring new gyms here and approach them directly.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredInstalls.map((item) => {
                const isSubscribed = item.stage === 'paid';
                const statusBadge = isSubscribed
                  ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                  : item.stage === 'trial'
                    ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                    : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30';
                const cleanPhone = item.phone;
                const waUrl = cleanPhone
                  ? buildWhatsAppUrl(
                      cleanPhone,
                      buildApproachMessage(item.ownerName, item.gymName, isSubscribed),
                    )
                  : '';

                return (
                  <article key={item.key} className="gym-card rounded-2xl p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 space-y-0.5">
                        <h3 className="text-sm font-extrabold text-white truncate">
                          {item.gymName}
                        </h3>
                        <p className="text-xs text-zinc-400 truncate">
                          Owner: <span className="text-zinc-200 font-semibold">{item.ownerName}</span>
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${statusBadge}`}
                      >
                        {isSubscribed
                          ? 'Subscribed'
                          : item.stage === 'trial'
                            ? 'Trial'
                            : 'Expired'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                      <div className="rounded-xl bg-[#0F1115] border border-white/6 px-3 py-2">
                        <p className="text-[10px] uppercase text-zinc-500 font-semibold">Phone</p>
                        <p className="font-mono text-white font-semibold mt-0.5 truncate">
                          {cleanPhone ? `+91 ${cleanPhone}` : 'Not added'}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#0F1115] border border-white/6 px-3 py-2">
                        <p className="text-[10px] uppercase text-zinc-500 font-semibold">Status</p>
                        <p className="text-zinc-200 font-semibold mt-0.5 truncate">{item.statusLabel}</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-zinc-400 tabular-nums">
                      <span>Joined: <span className="font-mono text-zinc-300">{formatShortDate(item.joinedDate)}</span></span>
                      <span>{item.totalMembers} members</span>
                    </div>

                    {cleanPhone ? (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <a
                          href={`tel:+91${cleanPhone}`}
                          className="min-h-[40px] rounded-xl bg-white/8 hover:bg-white/14 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#A3E635]" />
                          Call
                        </a>
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] rounded-xl bg-[#22C55E] hover:bg-[#1ea853] text-[#0B0D11] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          {isSubscribed ? 'Message' : 'Pitch Subscription'}
                        </a>
                      </div>
                    ) : (
                      <p className="text-[11px] text-zinc-500 italic">
                        Phone number not available for this gym yet.
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </FullPageProfile>

      {/* FULL-PAGE DETAIL: PAID SALES */}
      <FullPageProfile
        open={detailView === 'paid_sales'}
        onClose={() => setDetailView(null)}
        title="Paid Sales"
        subtitle={`${displayPaidCount} paid conversions`}
      >
        <div className="grid grid-cols-2 gap-2.5 tabular-nums">
          <div className="gym-card rounded-2xl p-4">
            <p className="text-[10px] uppercase text-zinc-500 font-semibold">Total Paid Sales</p>
            <p className="font-mono text-2xl font-extrabold text-[#A3E635] mt-0.5">
              {activeSeller.totalSales}
            </p>
          </div>
          <div className="gym-card rounded-2xl p-4">
            <p className="text-[10px] uppercase text-zinc-500 font-semibold">Total Revenue</p>
            <p className="font-mono text-2xl font-extrabold text-white mt-0.5">
              {formatINR(totalRevenue)}
            </p>
          </div>
        </div>

        {sortedSales.length === 0 ? (
          <div className="gym-card rounded-2xl p-8 text-center space-y-1.5">
            <p className="text-sm font-bold text-white">No paid sales yet</p>
            <p className="text-xs text-zinc-400">
              Approach your installed gyms from the Installs list to close your first subscription.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {sortedSales.map((sale) => {
              const linkedGym = gyms.find((g) => g.gymId === sale.gymId);
              const ownerDisplay = linkedGym?.ownerName || sale.ownerName || 'Gym Owner';
              const cleanPhone = sanitizePhone(linkedGym?.phone || sale.ownerPhone || '');
              const waUrl = cleanPhone
                ? buildWhatsAppUrl(
                    cleanPhone,
                    buildApproachMessage(ownerDisplay, sale.gymName, true),
                  )
                : '';

              return (
                <article key={sale.id} className="gym-card rounded-2xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 space-y-0.5">
                      <h3 className="text-sm font-extrabold text-white truncate">{sale.gymName}</h3>
                      <p className="text-xs text-zinc-400 truncate">
                        {ownerDisplay}
                        {cleanPhone ? ` · +91 ${cleanPhone}` : ''}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-[#A3E635]/15 border border-[#A3E635]/30 text-[#A3E635] text-[10px] font-bold uppercase shrink-0">
                      {sale.planType}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                    <div className="rounded-xl bg-[#0F1115] border border-white/6 p-2.5">
                      <p className="text-[10px] uppercase text-zinc-500 font-semibold">Sale</p>
                      <p className="font-mono font-bold text-white mt-0.5">
                        {formatINR(sale.saleAmount)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#0F1115] border border-white/6 p-2.5">
                      <p className="text-[10px] uppercase text-zinc-500 font-semibold">Earned</p>
                      <p className="font-mono font-extrabold text-[#22C55E] mt-0.5">
                        +{formatINR(sale.commissionAmount)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#0F1115] border border-white/6 p-2.5">
                      <p className="text-[10px] uppercase text-zinc-500 font-semibold">Date</p>
                      <p className="font-mono font-semibold text-zinc-200 mt-0.5 truncate">
                        {formatShortDate(sale.createdAt)}
                      </p>
                    </div>
                  </div>

                  {cleanPhone && (
                    <div className="grid grid-cols-2 gap-2">
                      <a
                        href={`tel:+91${cleanPhone}`}
                        className="min-h-[38px] rounded-xl bg-white/8 hover:bg-white/14 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#A3E635]" />
                        Call
                      </a>
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] rounded-xl bg-[#22C55E]/15 hover:bg-[#22C55E]/25 border border-[#22C55E]/35 text-[#22C55E] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Follow Up
                      </a>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </FullPageProfile>

      {/* FULL-PAGE DETAIL: COMMISSION BREAKDOWN */}
      <FullPageProfile
        open={detailView === 'commission'}
        onClose={() => setDetailView(null)}
        title="Commission Details"
        subtitle={rateLabel}
        footer={
          <button
            type="button"
            onClick={() => {
              setDetailView(null);
              setTab('payouts');
            }}
            className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-sm font-extrabold flex items-center justify-center gap-2 transition-colors"
          >
            <Wallet className="w-4 h-4" />
            Withdraw Available ({formatINR(availableBalance)})
          </button>
        }
      >
        <div className="grid grid-cols-2 gap-2.5 tabular-nums">
          <div className="gym-card rounded-2xl p-4">
            <p className="text-[10px] uppercase text-zinc-500 font-semibold">Total Earned</p>
            <p className="font-mono text-xl font-extrabold text-[#22C55E] mt-0.5">
              {formatINR(activeSeller.totalCommission)}
            </p>
          </div>
          <div className="gym-card rounded-2xl p-4">
            <p className="text-[10px] uppercase text-zinc-500 font-semibold">Withdrawn</p>
            <p className="font-mono text-xl font-extrabold text-zinc-200 mt-0.5">
              {formatINR(activeSeller.totalWithdrawn)}
            </p>
          </div>
          <div className="gym-card rounded-2xl p-4">
            <p className="text-[10px] uppercase text-zinc-500 font-semibold">Pending Payout</p>
            <p className="font-mono text-xl font-extrabold text-[#F59E0B] mt-0.5">
              {formatINR(pendingAmount)}
            </p>
          </div>
          <div className="gym-card rounded-2xl p-4 border border-[#A3E635]/35">
            <p className="text-[10px] uppercase text-[#A3E635] font-semibold">Available Now</p>
            <p className="font-mono text-xl font-extrabold text-[#A3E635] mt-0.5">
              {formatINR(availableBalance)}
            </p>
          </div>
        </div>

        <section className="gym-card rounded-2xl p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
              Your Commission Rate
            </p>
            <p className="text-xs font-mono font-bold text-[#A3E635] mt-0.5">{rateLabel}</p>
          </div>
          <span className="px-2 py-0.5 rounded-md bg-white/8 text-zinc-300 text-[10px] font-bold uppercase">
            {activeSeller.customCommissionType ? 'Custom' : 'Standard'}
          </span>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#A3E635]" />
              Monthly Earning History ({monthlyEarnings.length})
            </h3>
            {monthlyEarnings.length > 0 && (
              <span className="text-[10px] text-zinc-500">Tap month to expand</span>
            )}
          </div>

          {monthlyEarnings.length === 0 ? (
            <div className="gym-card rounded-2xl p-6 text-center">
              <p className="text-xs text-zinc-400">
                No commission entries yet. Once an Admin activates a referred gym&apos;s paid plan, your monthly earnings will appear here separately for each month.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {monthlyEarnings.map((month, idx) => {
                const isOpen =
                  expandedMonth === null ? idx === 0 : expandedMonth === month.key;
                return (
                  <div
                    key={month.key}
                    className={`gym-card rounded-2xl overflow-hidden border transition-colors ${
                      isOpen ? 'border-[#A3E635]/35' : 'border-white/8'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedMonth(isOpen ? '' : month.key)
                      }
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-extrabold text-white truncate">
                          {month.label}
                        </p>
                        <p className="text-[11px] text-zinc-400 tabular-nums">
                          {month.salesCount} {month.salesCount === 1 ? 'sale' : 'sales'} ·{' '}
                          {formatINR(month.revenue)} revenue
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        <span className="font-mono text-sm font-extrabold text-[#22C55E]">
                          +{formatINR(month.commission)}
                        </span>
                        <ChevronDown
                          className={`w-4 h-4 text-zinc-400 transition-transform ${
                            isOpen ? 'rotate-180 text-[#A3E635]' : ''
                          }`}
                        />
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-3 pt-1 border-t border-white/8 bg-[#0F1115]/60 divide-y divide-white/8">
                        {month.sales.map((sale) => (
                          <div
                            key={sale.id}
                            className="py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-xs font-bold text-white truncate">
                                {sale.gymName}
                              </p>
                              <p className="text-[11px] text-zinc-400 capitalize tabular-nums">
                                {sale.planType} ({formatINR(sale.saleAmount)}) ·{' '}
                                <span className="font-mono">
                                  {formatShortDate(sale.createdAt)}
                                </span>
                              </p>
                            </div>
                            <p className="font-mono text-xs font-extrabold text-[#22C55E] tabular-nums shrink-0">
                              +{formatINR(sale.commissionAmount)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </FullPageProfile>
    </div>
  );
}
