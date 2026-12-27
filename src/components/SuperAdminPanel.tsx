import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Handshake,
  IndianRupee,
  LogOut,
  Mail,
  Megaphone,
  MessageSquarePlus,
  Pencil,
  Phone,
  Plus,
  Power,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { useGym } from '../contexts/GymContext';
import { useSubscription } from '../contexts/SubscriptionContext';
import {
  buildSellerReferralUrl,
  getActiveSaasPlans,
  getEffectivePlans,
  getPrimaryPlanPrice,
  getSellerAvailableBalance,
  getSellerPendingWithdrawals,
  getSubscriptionHealth,
  normalizeApkUrl,
} from '../lib/subscriptionStore';
import {
  CURRENT_APP_VERSION,
  formatVersionBadge,
  isNewerVersion,
  normalizeVersionString,
} from '../lib/appVersion';
import { SUPER_ADMIN_EMAIL } from '../lib/adminAuth';
import {
  SCHEMA_LIMITS,
  type CommissionTypeMode,
  type GymSubscriptionRecord,
  type NoticeTone,
  type SaasSubscriptionPlan,
  type SellerRecord,
  type WithdrawalMethod,
  type WithdrawalRecord,
} from '../types';
import {
  formatINR,
  formatMonthLabel,
  formatShortDate,
  getCurrentMonthISO,
  sanitizePhone,
} from '../lib/utils';
import { BACK_PRIORITY, useTabHistory } from '../lib/backButtonManager';
import { Drawer, FullPageProfile, inputClass, labelClass } from './ui/Primitives';
import { PersonalSellerSection } from './PersonalSellerSection';

type AdminTab = 'gyms' | 'earnings' | 'sellers' | 'personal' | 'notices' | 'settings';
type GymFilter = 'all' | 'trial' | 'active' | 'expired';

const METHOD_LABEL_MAP: Record<WithdrawalMethod, string> = {
  phonepe: 'PhonePe',
  gpay: 'GPay',
  paytm: 'Paytm',
  bank: 'Bank Transfer',
};

function getWithdrawalDisplay(wd: WithdrawalRecord) {
  const snap = wd.paymentDetailsSnapshot || {};
  const methodLabel = wd.paymentMethod
    ? METHOD_LABEL_MAP[wd.paymentMethod]
    : snap.accountNo
      ? 'Bank Transfer'
      : 'UPI';
  const targetDetail =
    wd.paymentMethod === 'bank' || (!wd.paymentMethod && !snap.upiId && !snap.phone && snap.accountNo)
      ? [
          snap.holderName,
          snap.bankName,
          snap.accountNo ? `A/C ${snap.accountNo}` : '',
          snap.ifsc ? `(${snap.ifsc})` : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : snap.upiId || (snap.phone ? `+91 ${snap.phone}` : '') || (snap.accountNo ? `A/C ${snap.accountNo}` : '');

  return { methodLabel, targetDetail };
}

export function SuperAdminPanel() {
  const { showToast } = useGym();
  const {
    appConfig,
    gyms,
    allNotices,
    sellers,
    sellerSales,
    withdrawals,
    closeAdminPanel,
    logoutAdmin,
    setGymTrial,
    activateGymPlan,
    suspendGym,
    deleteGym,
    sendNoticeToGym,
    broadcastNotice,
    updateAppConfig,
    saveSubscriptionPlan,
    deleteSubscriptionPlan,
    saveSeller,
    toggleSellerActive,
    markWithdrawalPaid,
    rejectWithdrawal,
  } = useSubscription();

  const { tab, setTab } = useTabHistory<AdminTab>('gyms', {
    active: true,
    priority: BACK_PRIORITY.PANEL_SUBTAB,
    rootTab: 'gyms',
    onExitRoot: closeAdminPanel,
  });
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<GymFilter>('all');
  const gymsListRef = useRef<HTMLDivElement | null>(null);

  const handleJumpToGymsFilter = (nextFilter: GymFilter) => {
    setSearch('');
    setTab('gyms');
    setFilter(nextFilter);
    window.setTimeout(() => {
      gymsListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  // Full-Page Profile selections (store ID so live edits update immediately)
  const [selectedGymId, setSelectedGymId] = useState<string | null>(null);
  const [selectedSellerId, setSelectedSellerId] = useState<string | null>(null);
  const [sellerSearch, setSellerSearch] = useState('');
  const [deleteGymTarget, setDeleteGymTarget] = useState<GymSubscriptionRecord | null>(null);
  const [deleteGymConfirmText, setDeleteGymConfirmText] = useState('');
  const [deletingGym, setDeletingGym] = useState(false);

  // Earnings tab filters & full-page detail view
  const currentMonthKey = useMemo(() => getCurrentMonthISO(), []);
  const [earningsMonth, setEarningsMonth] = useState<string>(() => getCurrentMonthISO());
  const [gymBreakdownMode, setGymBreakdownMode] = useState<'by_gym' | 'transactions'>('by_gym');
  const [earningsDetailView, setEarningsDetailView] = useState<
    'total_earning' | 'commission' | 'withdrawals' | null
  >(null);

  // Admin Notifications & Requests full-page view
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<
    'all' | 'withdrawals' | 'subscriptions' | 'sales'
  >('all');

  // Direct message drawer
  const [messageTarget, setMessageTarget] = useState<GymSubscriptionRecord | null>(null);
  const [msgTitle, setMsgTitle] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [msgTone, setMsgTone] = useState<NoticeTone>('info');

  // Custom trial drawer
  const [trialTarget, setTrialTarget] = useState<GymSubscriptionRecord | null>(null);
  const [customTrialDays, setCustomTrialDays] = useState('15');

  // Broadcast form
  const [bcTitle, setBcTitle] = useState('');
  const [bcBody, setBcBody] = useState('');
  const [bcTone, setBcTone] = useState<NoticeTone>('info');

  // Global plan settings form
  const [cfgTrialDays, setCfgTrialDays] = useState(String(appConfig.trialDays));
  const [cfgUpi, setCfgUpi] = useState(appConfig.adminUpiId);
  const [cfgPhone, setCfgPhone] = useState(appConfig.adminPhone);
  const [cfgApkUrl, setCfgApkUrl] = useState(appConfig.apkDownloadUrl || '');
  const [cfgAppVersion, setCfgAppVersion] = useState(
    normalizeVersionString(appConfig.latestVersion || appConfig.appVersion) || CURRENT_APP_VERSION,
  );
  const [cfgMinVersion, setCfgMinVersion] = useState(
    normalizeVersionString(appConfig.minSupportedVersion) || '',
  );
  const [cfgUpdateMessage, setCfgUpdateMessage] = useState(appConfig.updateMessage || '');
  const [cfgReleaseNotes, setCfgReleaseNotes] = useState(appConfig.updateReleaseNotes || '');
  const [cfgForceUpdate, setCfgForceUpdate] = useState(Boolean(appConfig.isForceUpdate));

  // Collapsible dropdown states for Sellers & Settings sections
  const [commissionOpen, setCommissionOpen] = useState(false);
  const [paymentSettingsOpen, setPaymentSettingsOpen] = useState(false);
  const [appUpdateOpen, setAppUpdateOpen] = useState(false);

  // Dynamic Subscription Plan Add/Edit Drawer state
  const [planDrawerOpen, setPlanDrawerOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SaasSubscriptionPlan | null>(null);
  const [pName, setPName] = useState('');
  const [pPrice, setPPrice] = useState('');
  const [pDays, setPDays] = useState('30');
  const [pBadge, setPBadge] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pActive, setPActive] = useState(true);
  const [pError, setPError] = useState('');

  // Commission settings form
  const [commType, setCommType] = useState<CommissionTypeMode>(appConfig.commissionType || 'percent');
  const [commMonthly, setCommMonthly] = useState(String(appConfig.monthlyCommission ?? 20));
  const [commYearly, setCommYearly] = useState(String(appConfig.yearlyCommission ?? 20));

  // Add/Edit Seller Drawer state
  const [sellerDrawerOpen, setSellerDrawerOpen] = useState(false);
  const [editingSeller, setEditingSeller] = useState<SellerRecord | null>(null);
  const [sName, setSName] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sId, setSId] = useState('');
  const [sUsername, setSUsername] = useState('');
  const [sPassword, setSPassword] = useState('');
  const [sCustomType, setSCustomType] = useState<CommissionTypeMode | ''>('');
  const [sCustomMonthly, setSCustomMonthly] = useState('');
  const [sCustomYearly, setSCustomYearly] = useState('');
  const [sError, setSError] = useState('');

  // Mark Withdrawal Paid drawer
  const [payingWithdrawal, setPayingWithdrawal] = useState<WithdrawalRecord | null>(null);
  const [txnRefInput, setTxnRefInput] = useState('');

  const allPlans = useMemo(() => getEffectivePlans(appConfig), [appConfig]);
  const activePlans = useMemo(() => getActiveSaasPlans(appConfig), [appConfig]);

  // Strict accounting separation: exclude Personal Showcase Seller accounts & manual entries
  const showcaseSellerIds = useMemo(
    () => new Set(sellers.filter((s) => s.isPersonalShowcase).map((s) => s.sellerId)),
    [sellers],
  );
  const realSellers = useMemo(
    () => sellers.filter((s) => !s.isPersonalShowcase),
    [sellers],
  );
  const realSellerSales = useMemo(
    () =>
      sellerSales.filter(
        (s) => !s.isShowcaseEntry && !showcaseSellerIds.has(s.sellerId),
      ),
    [sellerSales, showcaseSellerIds],
  );
  const realWithdrawals = useMemo(
    () =>
      withdrawals.filter(
        (w) => !w.isShowcaseEntry && !showcaseSellerIds.has(w.sellerId),
      ),
    [withdrawals, showcaseSellerIds],
  );

  const pendingWithdrawalsCount = useMemo(
    () => realWithdrawals.filter((w) => w.status === 'pending').length,
    [realWithdrawals],
  );

  const earningsData = useMemo(() => {
    const sellerMap = new Map<string, SellerRecord>();
    realSellers.forEach((s) => sellerMap.set(s.sellerId, s));

    const getSaleMonth = (iso: string) =>
      iso && iso.length >= 7 && /^\d{4}-\d{2}/.test(iso) ? iso.slice(0, 7) : currentMonthKey;

    let totalGross = 0;
    let totalCommission = 0;
    let totalDirectRevenue = 0;
    let totalReferredRevenue = 0;
    let thisMonthGross = 0;
    let thisMonthCommission = 0;

    const monthMap = new Map<
      string,
      {
        key: string;
        label: string;
        gross: number;
        commission: number;
        net: number;
        salesCount: number;
        directRevenue: number;
        referredRevenue: number;
      }
    >();

    // Always include current month even if ₹0 so Admin sees "This Month" immediately
    monthMap.set(currentMonthKey, {
      key: currentMonthKey,
      label: formatMonthLabel(currentMonthKey),
      gross: 0,
      commission: 0,
      net: 0,
      salesCount: 0,
      directRevenue: 0,
      referredRevenue: 0,
    });

    realSellerSales.forEach((sale) => {
      const mKey = getSaleMonth(sale.createdAt);
      const amount = Number(sale.saleAmount) || 0;
      const comm = sale.sellerId === 'DIRECT' ? 0 : Number(sale.commissionAmount) || 0;
      const isDirect = sale.sellerId === 'DIRECT' || !sale.sellerId;

      totalGross += amount;
      totalCommission += comm;
      if (isDirect) totalDirectRevenue += amount;
      else totalReferredRevenue += amount;

      if (mKey === currentMonthKey) {
        thisMonthGross += amount;
        thisMonthCommission += comm;
      }

      const existing = monthMap.get(mKey) || {
        key: mKey,
        label: formatMonthLabel(mKey),
        gross: 0,
        commission: 0,
        net: 0,
        salesCount: 0,
        directRevenue: 0,
        referredRevenue: 0,
      };
      existing.gross += amount;
      existing.commission += comm;
      existing.net = existing.gross - existing.commission;
      existing.salesCount += 1;
      if (isDirect) existing.directRevenue += amount;
      else existing.referredRevenue += amount;
      monthMap.set(mKey, existing);
    });

    const monthlySummaries = Array.from(monthMap.values()).sort((a, b) =>
      b.key.localeCompare(a.key),
    );

    const filteredSales =
      earningsMonth === 'all'
        ? [...realSellerSales].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        : realSellerSales
            .filter((s) => getSaleMonth(s.createdAt) === earningsMonth)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    let periodGross = 0;
    let periodCommission = 0;
    filteredSales.forEach((s) => {
      periodGross += Number(s.saleAmount) || 0;
      periodCommission += s.sellerId === 'DIRECT' ? 0 : Number(s.commissionAmount) || 0;
    });

    // Gym-wise breakdown for selected period
    const gymBreakdownMap = new Map<
      string,
      {
        gymId: string;
        gymName: string;
        totalPaid: number;
        totalCommission: number;
        netProfit: number;
        paymentsCount: number;
        plans: string[];
        sellerId: string;
        sellerName: string;
        latestDate: string;
        existsInGyms: boolean;
      }
    >();

    const gymIdSet = new Set(gyms.map((g) => g.gymId));
    filteredSales.forEach((sale) => {
      const amount = Number(sale.saleAmount) || 0;
      const isDirect = sale.sellerId === 'DIRECT' || !sale.sellerId;
      const comm = isDirect ? 0 : Number(sale.commissionAmount) || 0;
      const seller = !isDirect ? sellerMap.get(sale.sellerId) : undefined;
      const key = sale.gymId || sale.gymName;
      const existing = gymBreakdownMap.get(key);
      const dateStr = (sale.createdAt || '').slice(0, 10);
      if (existing) {
        existing.totalPaid += amount;
        existing.totalCommission += comm;
        existing.netProfit = existing.totalPaid - existing.totalCommission;
        existing.paymentsCount += 1;
        if (sale.planType && !existing.plans.includes(sale.planType)) {
          existing.plans.push(sale.planType);
        }
        if (dateStr > existing.latestDate) existing.latestDate = dateStr;
      } else {
        gymBreakdownMap.set(key, {
          gymId: sale.gymId,
          gymName: sale.gymName || 'Gym',
          totalPaid: amount,
          totalCommission: comm,
          netProfit: amount - comm,
          paymentsCount: 1,
          plans: sale.planType ? [sale.planType] : [],
          sellerId: isDirect ? 'DIRECT' : sale.sellerId,
          sellerName: isDirect ? 'Direct (No Referral)' : seller?.name || sale.sellerId,
          latestDate: dateStr,
          existsInGyms: gymIdSet.has(sale.gymId),
        });
      }
    });
    const gymBreakdown = Array.from(gymBreakdownMap.values()).sort(
      (a, b) => b.totalPaid - a.totalPaid,
    );

    // Commission Payable breakdown (who to pay in selected period + unpaid balance)
    const sellerPeriodEarned = new Map<string, { amount: number; count: number }>();
    filteredSales.forEach((s) => {
      if (!s.sellerId || s.sellerId === 'DIRECT') return;
      const cur = sellerPeriodEarned.get(s.sellerId) || { amount: 0, count: 0 };
      cur.amount += Number(s.commissionAmount) || 0;
      cur.count += 1;
      sellerPeriodEarned.set(s.sellerId, cur);
    });

    const totalPaidWithdrawals = realWithdrawals
      .filter((w) => w.status === 'paid')
      .reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
    const totalPendingWithdrawals = realWithdrawals
      .filter((w) => w.status === 'pending')
      .reduce((sum, w) => sum + (Number(w.amount) || 0), 0);

    const sellerPayables = realSellers
      .map((s) => {
        const periodEntry = sellerPeriodEarned.get(s.sellerId) || { amount: 0, count: 0 };
        const pendingWds = realWithdrawals.filter(
          (w) => w.sellerId === s.sellerId && w.status === 'pending',
        );
        const pendingReqAmount = getSellerPendingWithdrawals(s.sellerId, realWithdrawals);
        const availableUnpaid = getSellerAvailableBalance(s, realWithdrawals);
        const totalOwedNow = Math.max(0, (s.totalCommission || 0) - (s.totalWithdrawn || 0));
        const periodPaidOut = realWithdrawals
          .filter((w) => {
            if (w.sellerId !== s.sellerId || w.status !== 'paid') return false;
            if (earningsMonth === 'all') return true;
            return getSaleMonth(w.paidAt || w.requestedAt) === earningsMonth;
          })
          .reduce((sum, w) => sum + (Number(w.amount) || 0), 0);

        return {
          seller: s,
          periodEarned: periodEntry.amount,
          periodSalesCount: periodEntry.count,
          pendingWds,
          pendingReqAmount,
          availableUnpaid,
          totalOwedNow,
          periodPaidOut,
        };
      })
      .filter(
        (row) =>
          row.periodEarned > 0 ||
          row.pendingReqAmount > 0 ||
          row.totalOwedNow > 0 ||
          row.periodPaidOut > 0,
      )
      .sort(
        (a, b) =>
          b.pendingReqAmount - a.pendingReqAmount ||
          b.periodEarned - a.periodEarned ||
          b.totalOwedNow - a.totalOwedNow,
      );

    const totalUnpaidCommissionNow = realSellers.reduce(
      (sum, s) => sum + Math.max(0, (s.totalCommission || 0) - (s.totalWithdrawn || 0)),
      0,
    );

    return {
      totalGross,
      totalCommission,
      totalNet: totalGross - totalCommission,
      totalDirectRevenue,
      totalReferredRevenue,
      thisMonthGross,
      thisMonthCommission,
      thisMonthNet: thisMonthGross - thisMonthCommission,
      monthlySummaries,
      filteredSales,
      periodGross,
      periodCommission,
      periodNet: periodGross - periodCommission,
      gymBreakdown,
      sellerPayables,
      totalPaidWithdrawals,
      totalPendingWithdrawals,
      totalUnpaidCommissionNow,
      sellerMap,
    };
  }, [currentMonthKey, earningsMonth, gyms, realSellerSales, realSellers, realWithdrawals]);

  const gymStats = useMemo(() => {
    let activePaid = 0;
    let onTrial = 0;
    let expired = 0;
    let activationRequests = 0;
    let totalMembers = 0;

    gyms.forEach((g) => {
      const h = getSubscriptionHealth(g);
      totalMembers += g.totalMembers || 0;
      if (g.activationRequested) activationRequests += 1;
      if (h.status === 'expired') expired += 1;
      else if (h.status === 'trial') onTrial += 1;
      else activePaid += 1;
    });

    return {
      totalGyms: gyms.length,
      activePaid,
      onTrial,
      expired,
      activationRequests,
      totalMembers,
    };
  }, [gyms]);

  const pendingWithdrawalsList = useMemo(
    () =>
      realWithdrawals
        .filter((w) => w.status === 'pending')
        .sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || '')),
    [realWithdrawals],
  );

  const pendingGymRequests = useMemo(
    () =>
      gyms
        .filter((g) => g.activationRequested)
        .sort((a, b) =>
          (b.activationRequestedAt || b.updatedAt || '').localeCompare(
            a.activationRequestedAt || a.updatedAt || '',
          ),
        ),
    [gyms],
  );

  const recentPaidSales = useMemo(
    () =>
      [...realSellerSales]
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        .slice(0, 20),
    [realSellerSales],
  );

  const totalAlertsCount = pendingWithdrawalsCount + pendingGymRequests.length;

  const filteredGyms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return gyms.filter((g) => {
      const h = getSubscriptionHealth(g);
      if (filter === 'trial' && h.status !== 'trial') return false;
      if (filter === 'active' && h.status !== 'active') return false;
      if (filter === 'expired' && h.status !== 'expired' && !g.activationRequested) return false;
      if (!q) return true;
      return (
        g.gymName.toLowerCase().includes(q) ||
        g.ownerName.toLowerCase().includes(q) ||
        g.phone.includes(q) ||
        g.email.toLowerCase().includes(q)
      );
    });
  }, [filter, gyms, search]);

  const handleOpenMessage = (gym: GymSubscriptionRecord) => {
    setMessageTarget(gym);
    const h = getSubscriptionHealth(gym);
    if (h.isExpired) {
      const startingPrice = getPrimaryPlanPrice(appConfig);
      setMsgTitle('Subscription Renewal Reminder');
      setMsgBody(
        `Hi ${gym.ownerName || 'Owner'}, your IronDesk subscription for ${gym.gymName} expired on ${formatShortDate(gym.expiryDate)}. Kindly renew${startingPrice > 0 ? ` (plans from ${formatINR(startingPrice)})` : ''} to keep full access active.`,
      );
      setMsgTone('warning');
    } else {
      setMsgTitle('');
      setMsgBody('');
      setMsgTone('info');
    }
  };

  const handleSendDirectMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageTarget || !msgBody.trim()) return;
    sendNoticeToGym(
      messageTarget.gymId,
      msgTitle.trim() || 'Message from Admin',
      msgBody.trim(),
      msgTone,
    );
    setMessageTarget(null);
    setMsgTitle('');
    setMsgBody('');
  };

  const handleBroadcastSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bcBody.trim()) return;
    broadcastNotice(bcTitle.trim() || 'Important Announcement', bcBody.trim(), bcTone);
    setBcTitle('');
    setBcBody('');
  };

  const openAddPlan = () => {
    setEditingPlan(null);
    setPName('');
    setPPrice('');
    setPDays('30');
    setPBadge('');
    setPDesc('');
    setPActive(true);
    setPError('');
    setPlanDrawerOpen(true);
  };

  const openEditPlan = (plan: SaasSubscriptionPlan) => {
    setEditingPlan(plan);
    setPName(plan.name);
    setPPrice(String(plan.price));
    setPDays(String(plan.durationDays));
    setPBadge(plan.badge || '');
    setPDesc(plan.description || '');
    setPActive(plan.active !== false);
    setPError('');
    setPlanDrawerOpen(true);
  };

  const handleSavePlanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const name = pName.trim();
    const price = Number(pPrice);
    const days = Math.round(Number(pDays));
    if (!name) {
      setPError('Plan name is required.');
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      setPError('Enter a valid price in ₹.');
      return;
    }
    if (!Number.isFinite(days) || days < 1 || days > 3650) {
      setPError('Duration must be between 1 and 3650 days.');
      return;
    }
    saveSubscriptionPlan({
      id: editingPlan?.id,
      name,
      price,
      durationDays: days,
      badge: pBadge.trim() || undefined,
      description: pDesc.trim() || undefined,
      active: pActive,
    });
    setPlanDrawerOpen(false);
    setEditingPlan(null);
    setPError('');
  };

  const handleSavePaymentSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateAppConfig({
      trialDays: Math.max(1, Math.min(365, Math.round(Number(cfgTrialDays) || 15))),
      adminUpiId: cfgUpi.trim(),
      adminPhone: sanitizePhone(cfgPhone),
      adminEmail: SUPER_ADMIN_EMAIL,
    });
  };

  const handleSaveAppUpdateSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const formattedApk = normalizeApkUrl(cfgApkUrl);
    const formattedVersion = normalizeVersionString(cfgAppVersion) || CURRENT_APP_VERSION;
    const formattedMinVersion = normalizeVersionString(cfgMinVersion);
    setCfgApkUrl(formattedApk);
    setCfgAppVersion(formattedVersion);
    setCfgMinVersion(formattedMinVersion);
    updateAppConfig({
      apkDownloadUrl: formattedApk,
      appVersion: formattedVersion,
      latestVersion: formattedVersion,
      minSupportedVersion: formattedMinVersion,
      updateMessage: cfgUpdateMessage.trim(),
      updateReleaseNotes: cfgReleaseNotes.trim(),
      isForceUpdate: cfgForceUpdate,
    });
  };

  const handleSaveCommissionConfig = (e: React.FormEvent) => {
    e.preventDefault();
    updateAppConfig({
      commissionType: commType,
      monthlyCommission: Math.max(0, Number(commMonthly) || 0),
      yearlyCommission: Math.max(0, Number(commYearly) || 0),
    });
  };

  const openAddSeller = () => {
    setEditingSeller(null);
    setSName('');
    setSPhone('');
    setSId(`SLR${101 + sellers.length}`);
    setSUsername('');
    setSPassword('');
    setSCustomType('');
    setSCustomMonthly('');
    setSCustomYearly('');
    setSError('');
    setSellerDrawerOpen(true);
  };

  const openEditSeller = (seller: SellerRecord) => {
    setEditingSeller(seller);
    setSName(seller.name);
    setSPhone(seller.phone);
    setSId(seller.sellerId);
    setSUsername(seller.username);
    setSPassword('');
    setSCustomType(seller.customCommissionType || '');
    setSCustomMonthly(
      typeof seller.customMonthlyCommission === 'number'
        ? String(seller.customMonthlyCommission)
        : '',
    );
    setSCustomYearly(
      typeof seller.customYearlyCommission === 'number'
        ? String(seller.customYearlyCommission)
        : '',
    );
    setSError('');
    setSellerDrawerOpen(true);
  };

  const handleSaveSellerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSError('');
    const res = await saveSeller({
      existingSellerId: editingSeller?.sellerId,
      sellerId: sId,
      name: sName,
      phone: sPhone,
      username: sUsername || sId,
      password: sPassword,
      customCommissionType: sCustomType,
      customMonthlyCommission: sCustomMonthly !== '' ? Number(sCustomMonthly) : undefined,
      customYearlyCommission: sCustomYearly !== '' ? Number(sCustomYearly) : undefined,
    });
    if (!res.ok) {
      setSError(res.error || 'Could not save seller.');
      return;
    }
    setSellerDrawerOpen(false);
  };

  const handleCopySellerLink = async (referralCode: string) => {
    try {
      await navigator.clipboard.writeText(
        buildSellerReferralUrl(referralCode, appConfig.apkDownloadUrl, appConfig.appVersion),
      );
      showToast('Seller referral link copied!');
    } catch {
      showToast('Copy failed — please copy manually.', 'warning');
    }
  };

  const filterChips: { key: GymFilter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: gymStats.totalGyms },
    { key: 'trial', label: 'Trial', count: gymStats.onTrial },
    { key: 'active', label: 'Active', count: gymStats.activePaid },
    {
      key: 'expired',
      label: 'Expired / Notice',
      count: gyms.filter(
        (g) => getSubscriptionHealth(g).status === 'expired' || g.activationRequested,
      ).length,
    },
  ];

  const getGymName = (gymId: string) =>
    gyms.find((g) => g.gymId === gymId)?.gymName || gymId;

  return (
    <div className="min-h-dvh bg-[#0B0D11] text-[#F4F5F7] relative">
      {/* Subtle dark ambient background */}
      <div className="fixed inset-0 z-0 pointer-events-none" aria-hidden="true">
        <div className="absolute inset-0 bg-gym-grid opacity-60" />
        <div className="absolute inset-0 bg-gym-ambient opacity-80" />
      </div>

      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-15 px-4 lg:px-8 bg-[#0B0D11]/95 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={closeAdminPanel}
            className="min-h-[38px] px-2.5 rounded-xl bg-white/6 hover:bg-white/12 text-zinc-200 text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Back to App</span>
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#A3E635]/15 text-[#A3E635] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-white truncate">
                Super Admin Panel
              </h1>
              <p className="text-[10px] text-zinc-400 truncate hidden sm:block">
                SaaS Subscriptions · Notices · Global Config
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setNotifFilter('all');
              setNotificationsOpen(true);
            }}
            aria-label="Open notifications and requests"
            className={`relative min-h-[38px] px-2.5 sm:px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors ${
              totalAlertsCount > 0
                ? 'bg-[#F59E0B]/15 border-[#F59E0B]/45 text-[#F59E0B] hover:bg-[#F59E0B]/25'
                : 'bg-white/6 border-white/10 text-zinc-200 hover:bg-white/12'
            }`}
          >
            <Bell className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Alerts</span>
            {totalAlertsCount > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                {totalAlertsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={logoutAdmin}
            className="min-h-[38px] px-3 rounded-xl bg-[#EF4444]/12 hover:bg-[#EF4444]/20 text-[#EF4444] text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Lock
          </button>
        </div>
      </header>

      <main className="relative z-10 max-w-6xl mx-auto px-4 lg:px-8 py-5 pb-16 space-y-5">
        {/* Overview KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => handleJumpToGymsFilter('all')}
            className={`text-left gym-card rounded-2xl p-4 space-y-1 transition-all active:scale-[0.98] cursor-pointer ${
              tab === 'gyms' && filter === 'all'
                ? 'border-[#A3E635]/60 ring-1 ring-[#A3E635]/30'
                : 'hover:border-white/25'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Total Gyms</span>
              <Building2 className="w-4 h-4 text-zinc-400" />
            </div>
            <p className="font-mono text-2xl font-extrabold text-white tabular-nums">
              {gymStats.totalGyms}
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleJumpToGymsFilter('active')}
            className={`text-left gym-card rounded-2xl p-4 space-y-1 transition-all active:scale-[0.98] cursor-pointer ${
              tab === 'gyms' && filter === 'active'
                ? 'border-[#22C55E]/70 ring-1 ring-[#22C55E]/35'
                : 'hover:border-[#22C55E]/40'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Active Paid</span>
              <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
            </div>
            <p className="font-mono text-2xl font-extrabold text-[#22C55E] tabular-nums">
              {gymStats.activePaid}
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleJumpToGymsFilter('trial')}
            className={`text-left gym-card rounded-2xl p-4 space-y-1 transition-all active:scale-[0.98] cursor-pointer ${
              tab === 'gyms' && filter === 'trial'
                ? 'border-[#A3E635]/70 ring-1 ring-[#A3E635]/35'
                : 'hover:border-[#A3E635]/40'
            }`}
          >
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>On Free Trial</span>
              <Clock className="w-4 h-4 text-[#A3E635]" />
            </div>
            <p className="font-mono text-2xl font-extrabold text-[#A3E635] tabular-nums">
              {gymStats.onTrial}
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleJumpToGymsFilter('expired')}
            className={`text-left rounded-2xl p-4 space-y-1 border transition-all active:scale-[0.98] cursor-pointer ${
              gymStats.expired > 0 || gymStats.activationRequests > 0
                ? 'bg-[#EF4444]/12 border-[#EF4444]/40 hover:bg-[#EF4444]/18'
                : 'gym-card hover:border-[#EF4444]/40'
            } ${tab === 'gyms' && filter === 'expired' ? 'ring-1 ring-[#EF4444]/50' : ''}`}
          >
            <div className="flex items-center justify-between text-xs text-[#EF4444] font-semibold">
              <span>Expired / Alert</span>
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="flex items-baseline gap-2">
              <p className="font-mono text-2xl font-extrabold text-[#EF4444] tabular-nums">
                {gymStats.expired}
              </p>
              {gymStats.activationRequests > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#F59E0B] text-[#0B0D11] text-[10px] font-extrabold tabular-nums">
                  {gymStats.activationRequests} REQ
                </span>
              )}
            </div>
          </button>

          <div className="col-span-2 lg:col-span-1 gym-card rounded-2xl p-4 space-y-1">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Total Members</span>
              <Users className="w-4 h-4 text-[#A3E635]" />
            </div>
            <p className="font-mono text-2xl font-extrabold text-white tabular-nums">
              {gymStats.totalMembers}
            </p>
          </div>
        </section>

        {/* Sub-Tabs */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 gym-card p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setTab('gyms')}
            className={`relative min-h-[44px] px-1 rounded-lg text-[10px] sm:text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-colors ${
              tab === 'gyms'
                ? 'bg-[#A3E635] text-[#0B0D11]'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Gyms</span>
            {gymStats.activationRequests > 0 && (
              <span className="absolute top-1 right-1 sm:static min-w-[15px] h-[15px] px-1 rounded-full bg-[#EF4444] text-white text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                {gymStats.activationRequests}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('earnings')}
            className={`relative min-h-[44px] px-1 rounded-lg text-[10px] sm:text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-colors ${
              tab === 'earnings'
                ? 'bg-[#A3E635] text-[#0B0D11]'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <IndianRupee className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Earnings</span>
            {pendingWithdrawalsCount > 0 && (
              <span className="absolute top-1 right-1 sm:static min-w-[15px] h-[15px] px-1 rounded-full bg-[#F59E0B] text-[#0B0D11] text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                {pendingWithdrawalsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setCommType(appConfig.commissionType || 'percent');
              setCommMonthly(String(appConfig.monthlyCommission ?? 20));
              setCommYearly(String(appConfig.yearlyCommission ?? 20));
              setTab('sellers');
            }}
            className={`relative min-h-[44px] px-1 rounded-lg text-[10px] sm:text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-colors ${
              tab === 'sellers'
                ? 'bg-[#A3E635] text-[#0B0D11]'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Handshake className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Sellers</span>
            {pendingWithdrawalsCount > 0 && (
              <span className="absolute top-1 right-1 sm:static min-w-[15px] h-[15px] px-1 rounded-full bg-[#F59E0B] text-[#0B0D11] text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                {pendingWithdrawalsCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('personal')}
            className={`min-h-[44px] px-1 rounded-lg text-[10px] sm:text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-colors ${
              tab === 'personal'
                ? 'bg-[#A3E635] text-[#0B0D11]'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Personal</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('notices')}
            className={`min-h-[44px] px-1 rounded-lg text-[10px] sm:text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-colors ${
              tab === 'notices'
                ? 'bg-[#A3E635] text-[#0B0D11]'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Broadcast</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCfgTrialDays(String(appConfig.trialDays));
              setCfgUpi(appConfig.adminUpiId);
              setCfgPhone(appConfig.adminPhone);
              setCfgApkUrl(appConfig.apkDownloadUrl || '');
              setCfgAppVersion(
                normalizeVersionString(appConfig.latestVersion || appConfig.appVersion) ||
                  CURRENT_APP_VERSION,
              );
              setCfgMinVersion(normalizeVersionString(appConfig.minSupportedVersion) || '');
              setCfgUpdateMessage(appConfig.updateMessage || '');
              setCfgReleaseNotes(appConfig.updateReleaseNotes || '');
              setCfgForceUpdate(Boolean(appConfig.isForceUpdate));
              setTab('settings');
            }}
            className={`min-h-[44px] px-1 rounded-lg text-[10px] sm:text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-colors ${
              tab === 'settings'
                ? 'bg-[#A3E635] text-[#0B0D11]'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Settings</span>
          </button>
        </div>

        {/* TAB 1: GYMS MANAGEMENT */}
        {tab === 'gyms' && (
          <div ref={gymsListRef} className="space-y-4 scroll-mt-20">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search gym name, owner, phone, or email..."
                  className="w-full min-h-[44px] rounded-xl gym-card pl-10 pr-9 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#A3E635]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="w-7 h-7 text-zinc-400 hover:text-white absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setTab('notices')}
                className="min-h-[44px] px-4 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                <Megaphone className="w-4 h-4" />
                Broadcast to All
              </button>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {filterChips.map((chip) => {
                const active = filter === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => setFilter(chip.key)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap tabular-nums transition-colors ${
                      active
                        ? 'bg-[#A3E635] text-[#0B0D11] font-bold'
                        : 'bg-[#181B22] border border-[#252A35] text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {chip.label} ({chip.count})
                  </button>
                );
              })}
            </div>

            {filteredGyms.length === 0 ? (
              <div className="gym-card rounded-2xl p-8 text-center text-sm text-zinc-400">
                No gyms match your search or filter.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredGyms.map((gym) => {
                  const h = getSubscriptionHealth(gym);
                  const statusBadge =
                    h.status === 'expired'
                      ? 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                      : h.status === 'trial'
                        ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                        : 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30';

                  return (
                    <button
                      key={gym.gymId}
                      type="button"
                      onClick={() => {
                        setSelectedSellerId(null);
                        setSelectedGymId(gym.gymId);
                      }}
                      className={`w-full text-left rounded-2xl px-4 py-3.5 border flex items-center justify-between gap-3 transition-colors active:scale-[0.99] ${
                        h.isExpired
                          ? 'bg-[#1A1316]/95 border-[#EF4444]/35 hover:border-[#EF4444]/60'
                          : gym.activationRequested
                            ? 'bg-[#1A1812]/95 border-[#F59E0B]/40 hover:border-[#F59E0B]/65'
                            : 'gym-card hover:border-[#A3E635]/35'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-[#0F1115] border border-white/8 flex items-center justify-center shrink-0">
                          <Building2
                            className={`w-4 h-4 ${
                              h.status === 'expired'
                                ? 'text-[#EF4444]'
                                : h.status === 'trial'
                                  ? 'text-[#F59E0B]'
                                  : 'text-[#22C55E]'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <h3 className="text-sm font-bold text-white truncate">
                              {gym.gymName}
                            </h3>
                            {gym.activationRequested && (
                              <span className="px-1.5 py-0.5 rounded bg-[#F59E0B] text-[#0B0D11] text-[9px] font-extrabold shrink-0">
                                REQ
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-zinc-400 truncate tabular-nums mt-0.5">
                            {gym.ownerName || 'Owner'} · {gym.totalMembers} members
                            {gym.referredBySellerId ? ` · ${gym.referredBySellerId}` : ''}
                          </p>
                          {gym.activationRequested && gym.activationRequestedTxnId && (
                            <p className="text-[10px] font-mono text-[#F59E0B] truncate mt-0.5">
                              UTR: {gym.activationRequestedTxnId}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap ${statusBadge}`}
                        >
                          {h.status === 'expired'
                            ? 'Expired'
                            : h.status === 'trial'
                              ? 'Trial'
                              : 'Active'}
                        </span>
                        <ChevronRight className="w-4 h-4 text-zinc-500" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: SELLERS & PAYOUTS */}
        {tab === 'sellers' && (
          <div className="space-y-5">
            {/* Commission Rate Settings — Collapsible Dropdown */}
            <div className="gym-card rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setCommissionOpen((v) => !v)}
                aria-expanded={commissionOpen}
                className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
              >
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold text-white">Global Commission Rates</h2>
                  <p className="text-xs text-zinc-400 mt-0.5 truncate font-mono tabular-nums">
                    Short {commType === 'percent' ? `${commMonthly || 0}%` : `₹${commMonthly || 0}`}
                    {' · '}
                    Long {commType === 'percent' ? `${commYearly || 0}%` : `₹${commYearly || 0}`}
                    {' '}
                    <span className="font-sans text-zinc-500">({commType === 'percent' ? 'Percentage' : 'Fixed'})</span>
                  </p>
                </div>
                <span className="w-9 h-9 rounded-xl bg-[#0F1115] border border-white/10 flex items-center justify-center text-zinc-300 shrink-0">
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      commissionOpen ? 'rotate-180 text-[#A3E635]' : ''
                    }`}
                  />
                </span>
              </button>

              {commissionOpen && (
                <form
                  onSubmit={handleSaveCommissionConfig}
                  className="px-4 sm:px-5 pb-5 pt-3 border-t border-white/8 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-zinc-400">
                      Default commission credited automatically when you activate a referred gym&apos;s plan.
                    </p>
                    <div className="grid grid-cols-2 gap-1 bg-[#0F1115] border border-white/10 p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setCommType('percent')}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-bold transition-colors ${
                          commType === 'percent'
                            ? 'bg-[#A3E635] text-[#0B0D11]'
                            : 'text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        Percentage (%)
                      </button>
                      <button
                        type="button"
                        onClick={() => setCommType('fixed')}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-bold transition-colors ${
                          commType === 'fixed'
                            ? 'bg-[#A3E635] text-[#0B0D11]'
                            : 'text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        Fixed (₹)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div>
                      <label className={labelClass} htmlFor="comm-monthly">
                        Short Plans &lt; 180d ({commType === 'percent' ? '%' : '₹'})
                      </label>
                      <input
                        id="comm-monthly"
                        type="number"
                        min={0}
                        max={commType === 'percent' ? 100 : undefined}
                        value={commMonthly}
                        onChange={(e) => setCommMonthly(e.target.value)}
                        className={`${inputClass} font-mono tabular-nums`}
                      />
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="comm-yearly">
                        Long Plans 180d+ ({commType === 'percent' ? '%' : '₹'})
                      </label>
                      <input
                        id="comm-yearly"
                        type="number"
                        min={0}
                        max={commType === 'percent' ? 100 : undefined}
                        value={commYearly}
                        onChange={(e) => setCommYearly(e.target.value)}
                        className={`${inputClass} font-mono tabular-nums`}
                      />
                    </div>
                    <button
                      type="submit"
                      className="min-h-[46px] px-4 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-xs font-extrabold transition-colors"
                    >
                      Save Commission Rates
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Sellers List Header + Search */}
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={sellerSearch}
                  onChange={(e) => setSellerSearch(e.target.value)}
                  placeholder="Search seller name, ID, or phone..."
                  className="w-full min-h-[42px] rounded-xl gym-card pl-10 pr-9 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#A3E635]"
                />
                {sellerSearch && (
                  <button
                    type="button"
                    onClick={() => setSellerSearch('')}
                    aria-label="Clear seller search"
                    className="w-7 h-7 text-zinc-400 hover:text-white absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={openAddSeller}
                className="min-h-[42px] px-4 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add Seller
              </button>
            </div>

            {/* Clean Simple Sellers List (real sellers only; showcase is in Personal tab) */}
            {realSellers.filter((s) => {
              const q = sellerSearch.trim().toLowerCase();
              if (!q) return true;
              return (
                s.name.toLowerCase().includes(q) ||
                s.sellerId.toLowerCase().includes(q) ||
                s.phone.includes(q)
              );
            }).length === 0 ? (
              <div className="gym-card rounded-2xl p-8 text-center text-sm text-zinc-400">
                No sellers match your search.
              </div>
            ) : (
              <div className="space-y-2">
                {realSellers
                  .filter((s) => {
                    const q = sellerSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      s.name.toLowerCase().includes(q) ||
                      s.sellerId.toLowerCase().includes(q) ||
                      s.phone.includes(q)
                    );
                  })
                  .map((seller) => {
                    const availBalance = getSellerAvailableBalance(seller, realWithdrawals);
                    const pendingCount = realWithdrawals.filter(
                      (w) => w.sellerId === seller.sellerId && w.status === 'pending',
                    ).length;
                    const joinedCount = gyms.filter(
                      (g) =>
                        (g.referredBySellerId || '').toUpperCase() === seller.referralCode.toUpperCase() ||
                        (g.referredBySellerId || '').toUpperCase() === seller.sellerId.toUpperCase(),
                    ).length;
                    return (
                      <button
                        key={seller.sellerId}
                        type="button"
                        onClick={() => {
                          setSelectedGymId(null);
                          setSelectedSellerId(seller.sellerId);
                        }}
                        className={`w-full text-left gym-card rounded-2xl px-4 py-3.5 border flex items-center justify-between gap-3 transition-colors active:scale-[0.99] hover:border-[#A3E635]/35 ${
                          seller.isActive ? 'border-white/10' : 'border-[#EF4444]/30 opacity-80'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-[#0F1115] border border-white/8 flex items-center justify-center shrink-0">
                            <Handshake
                              className={`w-4 h-4 ${
                                seller.isActive ? 'text-[#A3E635]' : 'text-[#EF4444]'
                              }`}
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <h3 className="text-sm font-bold text-white truncate">
                                {seller.name}
                              </h3>
                              <span className="font-mono text-[10px] font-bold text-[#A3E635] shrink-0">
                                {seller.sellerId}
                              </span>
                              {pendingCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-[#F59E0B] text-[#0B0D11] text-[9px] font-extrabold shrink-0">
                                  {pendingCount} REQ
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-zinc-400 tabular-nums truncate mt-0.5">
                              {joinedCount} joined · {seller.totalSales} paid ·{' '}
                              <span className="text-[#F59E0B] font-semibold">
                                {formatINR(availBalance)}
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${
                              seller.isActive
                                ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                                : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/30'
                            }`}
                          >
                            {seller.isActive ? 'Active' : 'Off'}
                          </span>
                          <ChevronRight className="w-4 h-4 text-zinc-500" />
                        </div>
                      </button>
                    );
                  })}
              </div>
            )}

            {/* Compact Withdrawal Requests Queue */}
            <section className="space-y-2.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#F59E0B]" />
                  Withdrawal Requests ({withdrawals.length})
                </h2>
                {pendingWithdrawalsCount > 0 && (
                  <span className="px-2 py-0.5 rounded-lg bg-[#F59E0B]/20 text-[#F59E0B] text-[10px] font-bold">
                    {pendingWithdrawalsCount} pending
                  </span>
                )}
              </div>

              {withdrawals.length === 0 ? (
                <div className="gym-card rounded-2xl p-6 text-center text-xs text-zinc-400">
                  No withdrawal requests yet.
                </div>
              ) : (
                <div className="space-y-2">
                  {withdrawals.map((wd) => {
                    const { methodLabel, targetDetail } = getWithdrawalDisplay(wd);
                    return (
                    <div
                      key={wd.id}
                      className={`rounded-2xl px-4 py-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                        wd.status === 'pending'
                          ? 'bg-[#1A1812]/95 border-[#F59E0B]/40'
                          : 'gym-card'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedGymId(null);
                          setSelectedSellerId(wd.sellerId);
                        }}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="flex items-center flex-wrap gap-1.5">
                          <span className="text-sm font-bold text-white truncate">
                            {wd.sellerName}
                          </span>
                          <span className="font-mono text-[10px] text-zinc-400 shrink-0">
                            {wd.sellerId}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#A3E635]/15 border border-[#A3E635]/30 text-[#A3E635] text-[10px] font-bold shrink-0">
                            {methodLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-400 tabular-nums mt-0.5 truncate">
                          {formatShortDate(wd.requestedAt)}
                          {targetDetail ? ` · ${targetDetail}` : ''}
                          {wd.txnRef ? ` · Ref: ${wd.txnRef}` : ''}
                        </p>
                      </button>

                      <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                        <span className="font-mono text-sm font-extrabold text-white tabular-nums">
                          {formatINR(wd.amount)}
                        </span>
                        {wd.status === 'pending' ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setPayingWithdrawal(wd);
                                setTxnRefInput('');
                              }}
                              className="min-h-[32px] px-2.5 rounded-lg bg-[#22C55E] hover:bg-[#1ea853] text-[#0B0D11] text-[11px] font-extrabold"
                            >
                              Pay
                            </button>
                            <button
                              type="button"
                              onClick={() => rejectWithdrawal(wd.id)}
                              className="min-h-[32px] px-2.5 rounded-lg bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444] text-[11px] font-bold"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              wd.status === 'paid'
                                ? 'bg-[#22C55E]/15 text-[#22C55E]'
                                : 'bg-[#EF4444]/15 text-[#EF4444]'
                            }`}
                          >
                            {wd.status}
                          </span>
                        )}
                      </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB: EARNINGS (Clean KPI Cards — Tap to Open Full Details) */}
        {tab === 'earnings' && (
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {/* 1. Total Earning (Clickable -> Details) */}
            <button
              type="button"
              onClick={() => setEarningsDetailView('total_earning')}
              className="text-left gym-card hover:border-[#A3E635]/60 rounded-2xl p-4 space-y-1.5 transition-colors active:scale-[0.98]"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                <span className="truncate">Total Earning</span>
                <TrendingUp className="w-4 h-4 text-[#A3E635] shrink-0" />
              </div>
              <p className="font-mono text-2xl font-extrabold text-white tabular-nums">
                {formatINR(earningsData.totalGross)}
              </p>
              <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums text-zinc-400">
                <span className="truncate">
                  {formatMonthLabel(currentMonthKey).split(' ')[0]}: {formatINR(earningsData.thisMonthGross)}
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-[#A3E635] shrink-0" />
              </div>
            </button>

            {/* 2. Net Profit */}
            <div className="gym-card rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs text-[#22C55E]">
                <span className="truncate">Net Profit</span>
                <IndianRupee className="w-4 h-4 shrink-0" />
              </div>
              <p className="font-mono text-2xl font-extrabold text-[#22C55E] tabular-nums">
                {formatINR(earningsData.totalNet)}
              </p>
              <p className="text-[11px] text-zinc-400 font-mono tabular-nums truncate">
                Direct: {formatINR(earningsData.totalDirectRevenue)}
              </p>
            </div>

            {/* 3. Total Commission (Clickable -> Who Earned How Much) */}
            <button
              type="button"
              onClick={() => setEarningsDetailView('commission')}
              className="text-left gym-card hover:border-[#F59E0B]/60 rounded-2xl p-4 space-y-1.5 transition-colors active:scale-[0.98]"
            >
              <div className="flex items-center justify-between gap-2 text-xs text-[#F59E0B]">
                <span className="truncate">Total Commission</span>
                <Handshake className="w-4 h-4 shrink-0" />
              </div>
              <p className="font-mono text-2xl font-extrabold text-[#F59E0B] tabular-nums">
                {formatINR(earningsData.totalCommission)}
              </p>
              <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums text-zinc-400">
                <span className="truncate">
                  This mo: {formatINR(earningsData.thisMonthCommission)}
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-[#F59E0B] shrink-0" />
              </div>
            </button>

            {/* 4. Withdrawal Requests (Clickable -> Approve/Reject Payouts) */}
            <button
              type="button"
              onClick={() => setEarningsDetailView('withdrawals')}
              className={`text-left rounded-2xl p-4 space-y-1.5 border transition-colors active:scale-[0.98] ${
                pendingWithdrawalsCount > 0
                  ? 'bg-[#F59E0B]/12 border-[#F59E0B]/45 hover:bg-[#F59E0B]/18'
                  : 'gym-card hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs text-zinc-200">
                <span className="truncate font-semibold">Withdrawal Requests</span>
                <Wallet
                  className={`w-4 h-4 shrink-0 ${
                    pendingWithdrawalsCount > 0 ? 'text-[#F59E0B]' : 'text-zinc-400'
                  }`}
                />
              </div>
              <div className="flex items-baseline gap-2">
                <p className="font-mono text-2xl font-extrabold text-white tabular-nums">
                  {pendingWithdrawalsCount}
                </p>
                {pendingWithdrawalsCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[#F59E0B] text-[#0B0D11] text-[10px] font-extrabold uppercase">
                    Pending
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-1 text-[11px] font-mono tabular-nums text-zinc-400">
                <span className="truncate">
                  {pendingWithdrawalsCount > 0
                    ? `Req: ${formatINR(earningsData.totalPendingWithdrawals)}`
                    : `Paid: ${formatINR(earningsData.totalPaidWithdrawals)}`}
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              </div>
            </button>
          </section>
        )}

        {/* TAB 3: BROADCAST & SENT NOTICES */}
        {tab === 'notices' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <form
              onSubmit={handleBroadcastSubmit}
              className="gym-card rounded-2xl p-5 space-y-4"
            >
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-[#A3E635]" />
                  Broadcast to All Gyms ({gyms.length})
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Instantly delivers an in-app notice to every registered gym owner&apos;s dashboard.
                </p>
              </div>

              <div>
                <label className={labelClass} htmlFor="bc-title">
                  Title
                </label>
                <input
                  id="bc-title"
                  type="text"
                  maxLength={SCHEMA_LIMITS.NOTICE_TITLE_MAX}
                  value={bcTitle}
                  onChange={(e) => setBcTitle(e.target.value)}
                  placeholder="e.g., New Feature Update / Festive Offer"
                  className={inputClass}
                />
              </div>

              <div>
                <span className={labelClass}>Notice Type</span>
                <div className="grid grid-cols-3 gap-2">
                  {(['info', 'success', 'warning'] as NoticeTone[]).map((tone) => (
                    <button
                      key={tone}
                      type="button"
                      onClick={() => setBcTone(tone)}
                      className={`min-h-[38px] rounded-xl text-xs font-bold capitalize border transition-colors ${
                        bcTone === tone
                          ? tone === 'warning'
                            ? 'bg-[#F59E0B]/15 border-[#F59E0B] text-[#F59E0B]'
                            : tone === 'success'
                              ? 'bg-[#22C55E]/15 border-[#22C55E] text-[#22C55E]'
                              : 'bg-[#A3E635]/15 border-[#A3E635] text-[#A3E635]'
                          : 'bg-[#0F1115] border-[#252A35] text-zinc-400'
                      }`}
                    >
                      {tone}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className={labelClass} htmlFor="bc-body">
                  Message
                </label>
                <textarea
                  id="bc-body"
                  rows={4}
                  required
                  maxLength={SCHEMA_LIMITS.NOTICE_MESSAGE_MAX}
                  value={bcBody}
                  onChange={(e) => setBcBody(e.target.value)}
                  placeholder="Write your announcement for all gym owners..."
                  className={`${inputClass} py-3 resize-none`}
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Send className="w-4 h-4" />
                Broadcast Notice to All Gyms
              </button>
            </form>

            <section className="gym-card rounded-2xl p-5 space-y-3">
              <h2 className="text-base font-bold text-white">Recent Sent Notices</h2>
              {allNotices.length === 0 ? (
                <p className="text-xs text-zinc-400 py-4">No notices sent yet.</p>
              ) : (
                <div className="divide-y divide-white/8 max-h-[440px] overflow-y-auto overscroll-contain touch-pan-y smooth-scroll pr-1">
                  {allNotices.slice(0, 15).map((n) => (
                    <div key={n.id} className="py-3 first:pt-1 last:pb-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-white truncate">{n.title}</p>
                        <span className="text-[10px] font-semibold text-zinc-400 shrink-0">
                          {n.read ? 'Read' : 'Unread'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#A3E635] truncate">
                        {n.isBroadcast ? 'Broadcast · ' : ''}
                        {getGymName(n.gymId)}
                      </p>
                      <p className="text-xs text-zinc-300 line-clamp-2">{n.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* PERSONAL SELLER ACCOUNT (ADMIN SHOWCASE) */}
        {tab === 'personal' && <PersonalSellerSection />}

        {/* TAB 3: SUBSCRIPTION PLANS & GLOBAL SETTINGS */}
        {tab === 'settings' && (
          <div className="max-w-2xl space-y-5">
            {/* Dynamic Subscription Plans Builder */}
            <section className="gym-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#A3E635]" />
                    Subscription Plans
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Add your own plans shown on the Gym Owner paywall and inside Gym Profile activation.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openAddPlan}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-xs font-extrabold flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Add Plan
                </button>
              </div>

              {allPlans.length === 0 ? (
                <div className="rounded-xl bg-[#0F1115] border border-dashed border-white/15 p-5 text-center space-y-2">
                  <p className="text-sm font-semibold text-zinc-200">No subscription plans added yet</p>
                  <p className="text-xs text-zinc-400">
                    Click &ldquo;Add Plan&rdquo; to create custom pricing (e.g., 30 Days ₹499, 90 Days ₹1299).
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {allPlans.map((plan) => (
                    <div
                      key={plan.id}
                      className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        plan.active !== false
                          ? 'bg-[#0F1115] border-white/10'
                          : 'bg-[#0F1115]/60 border-white/5 opacity-75'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center flex-wrap gap-2">
                          <p className="text-sm font-bold text-white truncate">{plan.name}</p>
                          {plan.badge && (
                            <span className="px-1.5 py-0.5 rounded bg-[#A3E635]/15 text-[#A3E635] text-[10px] font-bold">
                              {plan.badge}
                            </span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              plan.active !== false
                                ? 'bg-[#22C55E]/15 text-[#22C55E]'
                                : 'bg-zinc-700/50 text-zinc-400'
                            }`}
                          >
                            {plan.active !== false ? 'Active' : 'Hidden'}
                          </span>
                        </div>
                        <p className="text-xs font-mono text-zinc-300 tabular-nums">
                          {formatINR(plan.price)} · {plan.durationDays} {plan.durationDays === 1 ? 'day' : 'days'}
                        </p>
                        {plan.description && (
                          <p className="text-[11px] text-zinc-400">{plan.description}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            saveSubscriptionPlan({
                              ...plan,
                              active: plan.active === false,
                            })
                          }
                          aria-label={plan.active !== false ? 'Hide plan' : 'Activate plan'}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#252A35] hover:bg-[#2F3543] text-[11px] font-semibold text-zinc-200 transition-colors"
                        >
                          {plan.active !== false ? 'Hide' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditPlan(plan)}
                          aria-label={`Edit ${plan.name}`}
                          className="min-h-[34px] min-w-[34px] rounded-lg bg-[#252A35] hover:bg-[#2F3543] text-zinc-200 flex items-center justify-center transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSubscriptionPlan(plan.id)}
                          aria-label={`Delete ${plan.name}`}
                          className="min-h-[34px] min-w-[34px] rounded-lg bg-[#EF4444]/12 hover:bg-[#EF4444]/22 text-[#EF4444] flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Dropdown 1: Payment Details */}
            <div className="gym-card rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setPaymentSettingsOpen((v) => !v)}
                aria-expanded={paymentSettingsOpen}
                className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-10 h-10 rounded-xl bg-[#22C55E]/12 border border-[#22C55E]/25 flex items-center justify-center text-[#22C55E] shrink-0">
                    <Wallet className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-white">Payment Details</h2>
                    <p className="text-xs text-zinc-400 mt-0.5 truncate font-mono">
                      {cfgUpi.trim() || 'UPI not set'} · {cfgTrialDays || 15}d free trial
                    </p>
                  </div>
                </div>
                <span className="w-9 h-9 rounded-xl bg-[#0F1115] border border-white/10 flex items-center justify-center text-zinc-300 shrink-0">
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      paymentSettingsOpen ? 'rotate-180 text-[#A3E635]' : ''
                    }`}
                  />
                </span>
              </button>

              {paymentSettingsOpen && (
                <form
                  onSubmit={handleSavePaymentSettings}
                  className="px-4 sm:px-5 pb-5 pt-4 border-t border-white/8 space-y-4"
                >
                  <p className="text-xs text-zinc-400">
                    Configure default free trial duration, paywall UPI ID, and Admin WhatsApp contact.
                  </p>

                  <div className="max-w-xs">
                    <label className={labelClass} htmlFor="cfg-trial">
                      Default Free Trial Days
                    </label>
                    <input
                      id="cfg-trial"
                      type="number"
                      min={1}
                      max={365}
                      value={cfgTrialDays}
                      onChange={(e) => setCfgTrialDays(e.target.value)}
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/8">
                    <div>
                      <label className={labelClass} htmlFor="cfg-upi">
                        Admin UPI ID (Paywall)
                      </label>
                      <input
                        id="cfg-upi"
                        type="text"
                        value={cfgUpi}
                        onChange={(e) => setCfgUpi(e.target.value)}
                        placeholder="youradmin@upi"
                        className={`${inputClass} font-mono`}
                      />
                    </div>
                    <div>
                      <label className={labelClass} htmlFor="cfg-phone">
                        Admin Contact / WhatsApp
                      </label>
                      <input
                        id="cfg-phone"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={cfgPhone}
                        onChange={(e) => setCfgPhone(sanitizePhone(e.target.value))}
                        placeholder="9876543210"
                        className={`${inputClass} font-mono tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/8">
                    <div className="rounded-xl bg-[#0B0D11]/90 border border-[#22C55E]/30 px-3.5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#22C55E]">
                          Locked Super Admin Email
                        </p>
                        <p className="text-xs font-mono text-zinc-200 truncate mt-0.5">
                          {SUPER_ADMIN_EMAIL}
                        </p>
                      </div>
                      <ShieldCheck className="w-5 h-5 text-[#22C55E] shrink-0" />
                    </div>
                    <p className="text-[11px] text-zinc-500 mt-1.5">
                      Access is strictly enforced via Firebase Authentication (no PIN or fallback password).
                    </p>
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] font-bold text-sm transition-colors"
                  >
                    Save Payment Details
                  </button>
                </form>
              )}
            </div>

            {/* Dropdown 2: App Update Management */}
            {(() => {
              const latestClean = normalizeVersionString(cfgAppVersion) || CURRENT_APP_VERSION;
              const minClean = normalizeVersionString(cfgMinVersion);
              const isUpdateActive = isNewerVersion(latestClean, CURRENT_APP_VERSION);
              const isAutoForcedByMin =
                Boolean(minClean) && isNewerVersion(minClean, CURRENT_APP_VERSION);
              const effectiveForce = cfgForceUpdate || isAutoForcedByMin;
              const currentBadge = formatVersionBadge(CURRENT_APP_VERSION);
              const latestBadge = formatVersionBadge(latestClean);
              const rawPreviewMsg = cfgUpdateMessage.trim();
              const resolvedPreviewMsg = rawPreviewMsg
                ? rawPreviewMsg
                    .replace(/\{current\}|\{CURRENT\}|\{old\}|\{OLD\}/g, currentBadge)
                    .replace(/\{latest\}|\{LATEST\}|\{new\}|\{NEW\}/g, latestBadge)
                : effectiveForce
                  ? `You are using ${currentBadge}. New version ${latestBadge} is required — please update now to continue.`
                  : `You are using ${currentBadge}. New version ${latestBadge} is available — update now.`;
              const previewUrl = normalizeApkUrl(cfgApkUrl);

              return (
                <div className="gym-card rounded-2xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setAppUpdateOpen((v) => !v)}
                    aria-expanded={appUpdateOpen}
                    className="w-full p-4 sm:p-5 flex items-center justify-between gap-3 text-left hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                          isUpdateActive && effectiveForce
                            ? 'bg-[#EF4444]/12 border-[#EF4444]/30 text-[#EF4444]'
                            : 'bg-[#A3E635]/12 border-[#A3E635]/25 text-[#A3E635]'
                        }`}
                      >
                        <Download className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-base font-bold text-white">App Update</h2>
                          {isUpdateActive && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                effectiveForce
                                  ? 'bg-[#EF4444]/15 text-[#EF4444]'
                                  : 'bg-[#A3E635]/15 text-[#A3E635]'
                              }`}
                            >
                              {effectiveForce ? 'Force' : 'Normal'}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-400 mt-0.5 truncate font-mono tabular-nums">
                          {isUpdateActive
                            ? `${currentBadge} → ${latestBadge}`
                            : `Live: ${latestBadge} (Up to date)`}
                        </p>
                      </div>
                    </div>
                    <span className="w-9 h-9 rounded-xl bg-[#0F1115] border border-white/10 flex items-center justify-center text-zinc-300 shrink-0">
                      <ChevronDown
                        className={`w-4 h-4 transition-transform duration-200 ${
                          appUpdateOpen ? 'rotate-180 text-[#A3E635]' : ''
                        }`}
                      />
                    </span>
                  </button>

                  {appUpdateOpen && (
                    <form
                      onSubmit={handleSaveAppUpdateSettings}
                      className="px-4 sm:px-5 pb-5 pt-4 border-t border-white/8 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <p className="text-xs text-zinc-400">
                          Synced with referral page (<code className="font-mono text-zinc-300">?ref=SELLER_ID</code>) and in-app update popup.
                        </p>
                        <span className="px-2.5 py-1 rounded-lg bg-[#0B0D11] border border-white/10 text-[11px] font-mono text-zinc-300 tabular-nums shrink-0">
                          This build: {currentBadge}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className={labelClass} htmlFor="cfg-app-version">
                            Latest App Version
                          </label>
                          <input
                            id="cfg-app-version"
                            type="text"
                            maxLength={20}
                            value={cfgAppVersion}
                            onChange={(e) => setCfgAppVersion(e.target.value)}
                            placeholder="1.0.2"
                            className={`${inputClass} font-mono tabular-nums`}
                          />
                          <p className="text-[11px] text-zinc-500 mt-1">
                            Bump to e.g. <span className="font-mono text-zinc-400">1.0.1</span> or <span className="font-mono text-zinc-400">1.0.2</span> to notify users.
                          </p>
                        </div>
                        <div>
                          <label className={labelClass} htmlFor="cfg-min-version">
                            Min Required Version (Optional)
                          </label>
                          <input
                            id="cfg-min-version"
                            type="text"
                            maxLength={20}
                            value={cfgMinVersion}
                            onChange={(e) => setCfgMinVersion(e.target.value)}
                            placeholder="e.g. 1.0.2"
                            className={`${inputClass} font-mono tabular-nums`}
                          />
                          <p className="text-[11px] text-zinc-500 mt-1">
                            Users strictly below this version must update.
                          </p>
                        </div>
                      </div>

                      <div>
                        <label className={labelClass} htmlFor="cfg-apk-url">
                          Update Download URL (MediaFire / Direct APK)
                        </label>
                        <input
                          id="cfg-apk-url"
                          type="text"
                          inputMode="url"
                          value={cfgApkUrl}
                          onChange={(e) => setCfgApkUrl(e.target.value)}
                          placeholder="https://www.mediafire.com/file/..."
                          className={`${inputClass} font-mono text-xs`}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className={labelClass} htmlFor="cfg-update-msg">
                            Custom Update Message (Optional)
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setCfgUpdateMessage(
                                'Aap {current} version use kar rahe ho, new version {latest} aa gaya hai — update kar lo.',
                              )
                            }
                            className="text-[11px] font-bold text-[#A3E635] hover:text-[#b5ee52] transition-colors shrink-0"
                          >
                            Use version template
                          </button>
                        </div>
                        <textarea
                          id="cfg-update-msg"
                          rows={2}
                          maxLength={260}
                          value={cfgUpdateMessage}
                          onChange={(e) => setCfgUpdateMessage(e.target.value)}
                          placeholder="Aap {current} version use kar rahe ho, new version {latest} aa gaya hai — update kar lo."
                          className={`${inputClass} py-2.5 resize-none text-xs leading-relaxed`}
                        />
                        <p className="text-[11px] text-zinc-500">
                          Use <code className="font-mono text-zinc-300">{'{current}'}</code> and{' '}
                          <code className="font-mono text-zinc-300">{'{latest}'}</code> to auto-fill exact version numbers.
                        </p>
                      </div>

                      <div>
                        <label className={labelClass} htmlFor="cfg-release-notes">
                          Update Release Notes
                        </label>
                        <textarea
                          id="cfg-release-notes"
                          rows={3}
                          maxLength={500}
                          value={cfgReleaseNotes}
                          onChange={(e) => setCfgReleaseNotes(e.target.value)}
                          placeholder="e.g., Added new PT commission report & faster receipts"
                          className={`${inputClass} py-2.5 resize-none text-xs leading-relaxed`}
                        />
                      </div>

                      {/* Force Update Toggle */}
                      <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#0B0D11]/90 border border-white/10">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#F4F5F7]">
                            Force Update
                          </p>
                          <p className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                            {effectiveForce
                              ? isAutoForcedByMin && !cfgForceUpdate
                                ? `Forced automatically because ${currentBadge} < Min Required ${formatVersionBadge(minClean)}.`
                                : 'ON — Hides "Later". Users on older versions must update.'
                              : 'OFF — Normal update. Users see both "Update Now" and "Later".'}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={cfgForceUpdate}
                          aria-label="Toggle Force Update"
                          onClick={() => setCfgForceUpdate((v) => !v)}
                          className={`relative w-12 h-7 rounded-full transition-colors shrink-0 ${
                            cfgForceUpdate ? 'bg-[#EF4444]' : 'bg-zinc-700'
                          }`}
                        >
                          <span
                            className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white transition-transform ${
                              cfgForceUpdate ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Live Popup Preview */}
                      <div className="rounded-xl bg-[#0B0D11] border border-white/10 p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                            User Popup Preview
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono tabular-nums ${
                              isUpdateActive
                                ? effectiveForce
                                  ? 'bg-[#EF4444]/15 text-[#EF4444]'
                                  : 'bg-[#A3E635]/15 text-[#A3E635]'
                                : 'bg-zinc-800 text-zinc-400'
                            }`}
                          >
                            {isUpdateActive
                              ? `${effectiveForce ? 'Mandatory' : 'Normal'}: ${currentBadge} → ${latestBadge}`
                              : `Inactive (${currentBadge} = ${latestBadge})`}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-white">
                          {effectiveForce ? 'Update Required' : 'New Update Available'}
                        </p>
                        <p className="text-xs text-zinc-300 leading-relaxed">
                          {resolvedPreviewMsg}
                        </p>
                      </div>

                      {previewUrl ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <a
                            href={previewUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[38px] px-3.5 rounded-xl bg-[#22C55E]/15 hover:bg-[#22C55E]/25 border border-[#22C55E]/35 text-[#22C55E] text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Test Download Link
                          </a>
                          <span className="text-[11px] font-mono text-zinc-400 truncate max-w-full">
                            Live URL saved with https://
                          </span>
                        </div>
                      ) : cfgApkUrl.trim() ? (
                        <p className="text-[11px] text-[#F59E0B] font-semibold">
                          Enter a valid link (e.g., www.mediafire.com/file/...).
                        </p>
                      ) : null}

                      <button
                        type="submit"
                        className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] font-bold text-sm transition-colors"
                      >
                        Save App Update Settings
                      </button>
                    </form>
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </main>

      {/* Send Direct Notice Drawer */}
      <Drawer
        open={Boolean(messageTarget)}
        onClose={() => setMessageTarget(null)}
        title="Send Notice to Gym"
        subtitle={messageTarget ? `${messageTarget.gymName} · ${messageTarget.ownerName}` : ''}
        footer={
          <button
            type="submit"
            form="admin-direct-msg"
            className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] font-bold text-sm flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            Send Notice
          </button>
        }
      >
        <form id="admin-direct-msg" onSubmit={handleSendDirectMessage} className="space-y-4">
          <div>
            <label className={labelClass} htmlFor="dm-title">
              Title
            </label>
            <input
              id="dm-title"
              type="text"
              maxLength={SCHEMA_LIMITS.NOTICE_TITLE_MAX}
              value={msgTitle}
              onChange={(e) => setMsgTitle(e.target.value)}
              placeholder="e.g., Payment Received / Renewal Alert"
              className={inputClass}
            />
          </div>
          <div>
            <span className={labelClass}>Tone</span>
            <div className="grid grid-cols-3 gap-2">
              {(['info', 'success', 'warning'] as NoticeTone[]).map((tone) => (
                <button
                  key={tone}
                  type="button"
                  onClick={() => setMsgTone(tone)}
                  className={`min-h-[38px] rounded-xl text-xs font-bold capitalize border transition-colors ${
                    msgTone === tone
                      ? 'bg-[#252A35] border-[#A3E635] text-[#A3E635]'
                      : 'bg-[#0F1115] border-[#252A35] text-zinc-400'
                  }`}
                >
                  {tone}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={labelClass} htmlFor="dm-body">
              Message
            </label>
            <textarea
              id="dm-body"
              rows={4}
              required
              maxLength={SCHEMA_LIMITS.NOTICE_MESSAGE_MAX}
              value={msgBody}
              onChange={(e) => setMsgBody(e.target.value)}
              placeholder="Write your message for this gym owner..."
              className={`${inputClass} py-3 resize-none`}
            />
          </div>
        </form>
      </Drawer>

      {/* Set Custom Free Trial Drawer */}
      <Drawer
        open={Boolean(trialTarget)}
        onClose={() => setTrialTarget(null)}
        title="Set Custom Free Trial"
        subtitle={trialTarget ? trialTarget.gymName : ''}
        footer={
          trialTarget && (
            <button
              type="button"
              onClick={() => {
                setGymTrial(trialTarget.gymId, Number(customTrialDays) || 15);
                setTrialTarget(null);
              }}
              className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] font-bold text-sm"
            >
              Grant {Math.max(1, Number(customTrialDays) || 15)}-Day Free Trial
            </button>
          )
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {[7, 15, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setCustomTrialDays(String(d))}
                className={`min-h-[42px] rounded-xl font-mono text-sm font-bold border transition-colors ${
                  Number(customTrialDays) === d
                    ? 'bg-[#252A35] border-[#A3E635] text-[#A3E635]'
                    : 'bg-[#0F1115] border-[#252A35] text-zinc-300'
                }`}
              >
                {d} days
              </button>
            ))}
          </div>
          <div>
            <label className={labelClass} htmlFor="custom-trial-days">
              Custom Duration (days)
            </label>
            <input
              id="custom-trial-days"
              type="number"
              min={1}
              max={365}
              value={customTrialDays}
              onChange={(e) => setCustomTrialDays(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
        </div>
      </Drawer>

      {/* Add / Edit Seller Drawer */}
      <Drawer
        open={sellerDrawerOpen}
        onClose={() => setSellerDrawerOpen(false)}
        title={editingSeller ? 'Edit Seller' : 'Add New Seller'}
        subtitle={editingSeller ? editingSeller.sellerId : 'Create partner login & referral code'}
        footer={
          <button
            type="submit"
            form="admin-seller-form"
            className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] font-extrabold text-sm"
          >
            {editingSeller ? 'Save Changes' : 'Create Seller Partner'}
          </button>
        }
      >
        <form id="admin-seller-form" onSubmit={handleSaveSellerSubmit} className="space-y-3.5">
          <div>
            <label className={labelClass} htmlFor="slr-name">
              Full Name *
            </label>
            <input
              id="slr-name"
              type="text"
              required
              value={sName}
              onChange={(e) => setSName(e.target.value)}
              placeholder="e.g., Aman Verma"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="slr-id">
                Seller ID / Code *
              </label>
              <input
                id="slr-id"
                type="text"
                required
                disabled={Boolean(editingSeller)}
                value={sId}
                onChange={(e) => setSId(e.target.value.toUpperCase())}
                placeholder="SLR103"
                className={`${inputClass} font-mono uppercase disabled:opacity-60`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="slr-phone">
                Phone Number
              </label>
              <input
                id="slr-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={sPhone}
                onChange={(e) => setSPhone(sanitizePhone(e.target.value))}
                placeholder="9876543210"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="slr-user">
                Login Username
              </label>
              <input
                id="slr-user"
                type="text"
                value={sUsername}
                onChange={(e) => setSUsername(e.target.value.toUpperCase())}
                placeholder="Same as Seller ID"
                className={`${inputClass} font-mono uppercase`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="slr-pw">
                {editingSeller ? 'New Password (optional)' : 'Password *'}
              </label>
              <input
                id="slr-pw"
                type="password"
                required={!editingSeller}
                value={sPassword}
                onChange={(e) => setSPassword(e.target.value)}
                placeholder={editingSeller ? 'Keep unchanged' : 'Min 4 characters'}
                className={inputClass}
              />
            </div>
          </div>

          <div className="pt-2 border-t border-white/8 space-y-3">
            <label className={labelClass} htmlFor="slr-comm-type">
              Custom Commission Override (Optional)
            </label>
            <select
              id="slr-comm-type"
              value={sCustomType}
              onChange={(e) => setSCustomType(e.target.value as CommissionTypeMode | '')}
              className={inputClass}
            >
              <option value="">Use Global Rate ({appConfig.commissionType === 'fixed' ? '₹ Fixed' : '% Percent'})</option>
              <option value="percent">Custom Percentage (%)</option>
              <option value="fixed">Custom Fixed Amount (₹)</option>
            </select>

            {sCustomType && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass} htmlFor="slr-cm">
                    Short Plans &lt; 180d ({sCustomType === 'percent' ? '%' : '₹'})
                  </label>
                  <input
                    id="slr-cm"
                    type="number"
                    min={0}
                    value={sCustomMonthly}
                    onChange={(e) => setSCustomMonthly(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="slr-cy">
                    Long Plans 180d+ ({sCustomType === 'percent' ? '%' : '₹'})
                  </label>
                  <input
                    id="slr-cy"
                    type="number"
                    min={0}
                    value={sCustomYearly}
                    onChange={(e) => setSCustomYearly(e.target.value)}
                    className={`${inputClass} font-mono`}
                  />
                </div>
              </div>
            )}
          </div>

          {sError && (
            <p className="text-xs text-[#EF4444] font-semibold bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-lg px-3 py-2">
              {sError}
            </p>
          )}
        </form>
      </Drawer>

      {/* Mark Withdrawal Paid Drawer */}
      <Drawer
        open={Boolean(payingWithdrawal)}
        onClose={() => setPayingWithdrawal(null)}
        title="Confirm Payout Paid"
        subtitle={
          payingWithdrawal
            ? `${payingWithdrawal.sellerName} · ${formatINR(payingWithdrawal.amount)}`
            : ''
        }
        footer={
          payingWithdrawal && (
            <button
              type="button"
              onClick={() => {
                markWithdrawalPaid(payingWithdrawal.id, txnRefInput);
                setPayingWithdrawal(null);
                setTxnRefInput('');
              }}
              className="w-full min-h-[46px] rounded-xl bg-[#22C55E] hover:bg-[#1ea853] text-[#0B0D11] font-extrabold text-sm"
            >
              Confirm Mark as Paid
            </button>
          )
        }
      >
        <div className="space-y-3">
          {payingWithdrawal && (() => {
            const { methodLabel, targetDetail } = getWithdrawalDisplay(payingWithdrawal);
            return (
              <div className="rounded-xl bg-[#0F1115] border border-white/10 p-3 space-y-1">
                <span className="inline-block px-2 py-0.5 rounded bg-[#A3E635]/15 border border-[#A3E635]/30 text-[#A3E635] text-[10px] font-bold">
                  {methodLabel}
                </span>
                <p className="text-xs font-mono text-white break-all">
                  {targetDetail || 'No payout detail provided'}
                </p>
              </div>
            );
          })()}
          <p className="text-xs text-zinc-400">
            This will deduct <strong className="text-white">{payingWithdrawal ? formatINR(payingWithdrawal.amount) : ''}</strong> from the seller&apos;s available balance and update both Admin and Seller reports.
          </p>
          <div>
            <label className={labelClass} htmlFor="wd-txn-ref">
              UTR / Transaction Ref # (Optional)
            </label>
            <input
              id="wd-txn-ref"
              type="text"
              value={txnRefInput}
              onChange={(e) => setTxnRefInput(e.target.value)}
              placeholder="e.g., UTR4321987654"
              className={`${inputClass} font-mono`}
            />
          </div>
        </div>
      </Drawer>

      {/* FULL-PAGE GYM PROFILE */}
      {(() => {
        const gym = selectedGymId ? gyms.find((g) => g.gymId === selectedGymId) || null : null;
        if (!gym) return null;
        const h = getSubscriptionHealth(gym);
        const gymNotices = allNotices.filter((n) => n.gymId === gym.gymId);
        const statusBadge =
          h.status === 'expired'
            ? 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/35'
            : h.status === 'trial'
              ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/35'
              : 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35';

        return (
          <FullPageProfile
            open={true}
            onClose={() => setSelectedGymId(null)}
            title={gym.gymName}
            subtitle={gym.ownerName || 'Gym Owner'}
            headerRight={
              gym.phone ? (
                <a
                  href={`tel:+91${sanitizePhone(gym.phone)}`}
                  aria-label="Call gym owner"
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-white/8 hover:bg-white/15 text-[#A3E635] flex items-center justify-center transition-colors"
                >
                  <Phone className="w-4 h-4" />
                </a>
              ) : null
            }
            footer={
              <button
                type="button"
                onClick={() => handleOpenMessage(gym)}
                className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-sm font-extrabold flex items-center justify-center gap-2 transition-colors"
              >
                <MessageSquarePlus className="w-4 h-4" />
                Send Message / Notice
              </button>
            }
          >
            {/* Status Summary Card */}
            <section className="gym-card rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span
                    className={`inline-block px-2.5 py-1 rounded-lg border text-xs font-bold ${statusBadge}`}
                  >
                    {h.status === 'expired'
                      ? 'Expired'
                      : h.status === 'trial'
                        ? 'Free Trial'
                        : 'Active Paid'}
                  </span>
                  <p className="text-xs text-zinc-400 pt-1">{h.label}</p>
                </div>
                <div className="text-right tabular-nums">
                  <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Total Members
                  </p>
                  <p className="font-mono text-2xl font-extrabold text-white">
                    {gym.totalMembers}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
                <div className="rounded-xl bg-[#0F1115] border border-white/6 p-3">
                  <p className="text-[10px] uppercase text-zinc-500 font-semibold">Plan Type</p>
                  <p className="font-bold text-white capitalize mt-0.5 truncate">
                    {gym.activePlanName || gym.planType}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0F1115] border border-white/6 p-3">
                  <p className="text-[10px] uppercase text-zinc-500 font-semibold">Expiry Date</p>
                  <p
                    className={`font-mono font-bold mt-0.5 ${
                      h.isExpired ? 'text-[#EF4444]' : 'text-white'
                    }`}
                  >
                    {formatShortDate(gym.expiryDate)}
                  </p>
                </div>
              </div>

              {gym.activationRequested && (() => {
                const requestedPlan =
                  allPlans.find((p) => p.id === gym.activationRequestedPlan) ||
                  (gym.activationRequestedPlanName
                    ? {
                        id: gym.activationRequestedPlan || 'requested-plan',
                        name: gym.activationRequestedPlanName,
                        price: gym.activationRequestedPlanPrice ?? getPrimaryPlanPrice(appConfig),
                        durationDays: gym.activationRequestedPlanDays ?? 30,
                        active: true,
                      }
                    : activePlans[0] || null);
                const labelText =
                  gym.activationRequestedPlanName ||
                  (requestedPlan ? requestedPlan.name : 'Custom Plan');
                return (
                  <div className="p-3.5 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/40 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#F59E0B] flex items-center gap-1.5 min-w-0">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span className="truncate">
                          Payment Request ({labelText}
                          {typeof gym.activationRequestedPlanPrice === 'number'
                            ? ` · ${formatINR(gym.activationRequestedPlanPrice)}`
                            : ''}
                          )
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (requestedPlan) {
                            activateGymPlan(gym.gymId, requestedPlan);
                          } else {
                            setSelectedGymId(null);
                            setTab('settings');
                            openAddPlan();
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#22C55E] text-[#0B0D11] text-[11px] font-extrabold whitespace-nowrap shrink-0"
                      >
                        {requestedPlan ? 'Approve Now' : 'Add Plan'}
                      </button>
                    </div>
                    {gym.activationRequestedTxnId && (
                      <div className="flex items-center justify-between gap-2 rounded-lg bg-[#0F1115] border border-[#F59E0B]/30 px-2.5 py-1.5">
                        <span className="font-mono text-[11px] text-zinc-200 truncate">
                          UTR / Txn ID:{' '}
                          <strong className="text-[#A3E635]">{gym.activationRequestedTxnId}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard
                              ?.writeText(gym.activationRequestedTxnId || '')
                              .then(() => showToast('Transaction ID copied.'));
                          }}
                          className="p-1 rounded bg-white/8 hover:bg-white/15 text-zinc-200 shrink-0"
                          aria-label="Copy UPI transaction ID"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}
            </section>

            {/* Account & Contact Details */}
            <section className="gym-card rounded-2xl p-4 sm:p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Account Details
              </h3>
              <div className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-zinc-400 flex items-center gap-2 text-xs">
                    <Users className="w-3.5 h-3.5" /> Owner Name
                  </span>
                  <span className="font-semibold text-white truncate">{gym.ownerName || '—'}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-zinc-400 flex items-center gap-2 text-xs">
                    <Phone className="w-3.5 h-3.5" /> Phone
                  </span>
                  <span className="font-mono text-white">
                    {gym.phone ? `+91 ${gym.phone}` : '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-zinc-400 flex items-center gap-2 text-xs">
                    <Mail className="w-3.5 h-3.5" /> Locked Gmail
                  </span>
                  <span className="font-mono text-xs text-[#A3E635] truncate">
                    {gym.boundEmail || gym.email || '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-zinc-400 text-xs">Gym ID</span>
                  <span className="font-mono text-xs text-zinc-300 truncate">{gym.gymId}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-zinc-400 text-xs">Trial Started</span>
                  <span className="font-mono text-xs text-zinc-300">
                    {formatShortDate(gym.trialStartDate)}
                  </span>
                </div>
                {gym.referredBySellerId && (
                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/8">
                    <span className="text-zinc-400 text-xs">Referred By</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedGymId(null);
                        setSelectedSellerId(gym.referredBySellerId || null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#A3E635]/15 text-[#A3E635] font-mono text-xs font-bold hover:bg-[#A3E635]/25"
                    >
                      {gym.referredBySellerId} →
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Subscription Controls */}
            <section className="gym-card rounded-2xl p-4 sm:p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Manage Subscription
              </h3>
              {activePlans.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {activePlans.map((plan) => (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => activateGymPlan(gym.gymId, plan)}
                      className="min-h-[46px] px-3 rounded-xl bg-[#22C55E]/15 hover:bg-[#22C55E]/25 border border-[#22C55E]/35 text-[#22C55E] text-xs font-bold flex items-center justify-between gap-2 transition-colors"
                    >
                      <span className="truncate">{plan.name}</span>
                      <span className="font-mono shrink-0">
                        {formatINR(plan.price)} · {plan.durationDays}d
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl bg-[#0F1115] border border-dashed border-white/15 p-3.5 flex items-center justify-between gap-3">
                  <span className="text-xs text-zinc-400">No active plans configured yet.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedGymId(null);
                      setTab('settings');
                      openAddPlan();
                    }}
                    className="min-h-[34px] px-3 rounded-lg bg-[#A3E635] text-[#0B0D11] text-xs font-extrabold whitespace-nowrap"
                  >
                    + Add Plan
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setTrialTarget(gym);
                    setCustomTrialDays(String(appConfig.trialDays));
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-zinc-100 text-xs font-semibold transition-colors"
                >
                  Set Free Trial
                </button>
                <button
                  type="button"
                  onClick={() => suspendGym(gym.gymId)}
                  className="min-h-[44px] px-3 rounded-xl bg-[#EF4444]/12 hover:bg-[#EF4444]/22 text-[#EF4444] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <XCircle className="w-4 h-4" />
                  Suspend Access
                </button>
              </div>
            </section>

            {/* Recent Notices for This Gym */}
            <section className="gym-card rounded-2xl p-4 sm:p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Notices Sent ({gymNotices.length})
              </h3>
              {gymNotices.length === 0 ? (
                <p className="text-xs text-zinc-500">No notices sent to this gym yet.</p>
              ) : (
                <div className="divide-y divide-white/8">
                  {gymNotices.map((n) => (
                    <div key={n.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-white truncate">{n.title}</p>
                        <span className="text-[10px] text-zinc-400 shrink-0">
                          {n.read ? 'Read' : 'Unread'}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-300 leading-relaxed">{n.message}</p>
                      <p className="text-[10px] font-mono text-zinc-500">
                        {formatShortDate(n.createdAt)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Danger Zone — Safe Permanent Delete */}
            <section className="rounded-2xl border border-[#EF4444]/30 bg-[#EF4444]/6 p-4 sm:p-5 space-y-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-1">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#EF4444]">
                    Danger Zone
                  </h3>
                  <p className="text-xs text-zinc-300 leading-relaxed">
                    Permanently delete <strong className="text-white">{gym.gymName}</strong> and all of its cloud records (members, payments, leads, trainers, attendance, plans, and notices). This cannot be undone.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDeleteGymTarget(gym);
                  setDeleteGymConfirmText('');
                }}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#EF4444]/15 hover:bg-[#EF4444]/25 border border-[#EF4444]/35 text-[#EF4444] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                Delete Gym Permanently
              </button>
            </section>
          </FullPageProfile>
        );
      })()}

      {/* FULL-PAGE SELLER PROFILE */}
      {(() => {
        const seller = selectedSellerId
          ? sellers.find((s) => s.sellerId === selectedSellerId) || null
          : null;
        if (!seller) return null;

        const refUrl = buildSellerReferralUrl(
          seller.referralCode,
          appConfig.apkDownloadUrl,
          appConfig.appVersion,
        );
        const sSales = sellerSales.filter((s) => s.sellerId === seller.sellerId);
        const sWithdrawals = withdrawals.filter((w) => w.sellerId === seller.sellerId);
        const sReferredGyms = gyms.filter(
          (g) =>
            (g.referredBySellerId || '').toUpperCase() === seller.referralCode.toUpperCase() ||
            (g.referredBySellerId || '').toUpperCase() === seller.sellerId.toUpperCase(),
        );
        const revenueGenerated = sSales.reduce((sum, s) => sum + s.saleAmount, 0);
        const availBalance = getSellerAvailableBalance(seller, withdrawals);
        const pendingWd = getSellerPendingWithdrawals(seller.sellerId, withdrawals);
        const pd = seller.paymentDetails;

        const commLabel = seller.customCommissionType
          ? `${seller.customMonthlyCommission ?? 0}${seller.customCommissionType === 'fixed' ? '₹' : '%'} (<180d) / ${seller.customYearlyCommission ?? 0}${seller.customCommissionType === 'fixed' ? '₹' : '%'} (180d+) · Custom`
          : `${appConfig.monthlyCommission}${appConfig.commissionType === 'fixed' ? '₹' : '%'} (<180d) / ${appConfig.yearlyCommission}${appConfig.commissionType === 'fixed' ? '₹' : '%'} (180d+) · Global`;

        return (
          <FullPageProfile
            open={true}
            onClose={() => setSelectedSellerId(null)}
            title={seller.name}
            subtitle={`Partner ID: ${seller.sellerId}`}
            headerRight={
              <div className="flex items-center gap-1.5">
                {seller.phone && (
                  <a
                    href={`tel:+91${sanitizePhone(seller.phone)}`}
                    aria-label="Call seller"
                    className="min-h-[38px] min-w-[38px] rounded-xl bg-white/8 hover:bg-white/15 text-[#A3E635] flex items-center justify-center transition-colors"
                  >
                    <Phone className="w-4 h-4" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => openEditSeller(seller)}
                  aria-label="Edit seller"
                  className="min-h-[38px] min-w-[38px] rounded-xl bg-white/8 hover:bg-white/15 text-zinc-100 flex items-center justify-center transition-colors"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              </div>
            }
            footer={
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => openEditSeller(seller)}
                  className="min-h-[46px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Pencil className="w-4 h-4" />
                  Edit Seller
                </button>
                <button
                  type="button"
                  onClick={() => toggleSellerActive(seller.sellerId)}
                  className={`min-h-[46px] rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 ${
                    seller.isActive
                      ? 'bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444]'
                      : 'bg-[#22C55E] hover:bg-[#1ea853] text-[#0B0D11]'
                  }`}
                >
                  <Power className="w-4 h-4" />
                  {seller.isActive ? 'Disable Account' : 'Activate Account'}
                </button>
              </div>
            }
          >
            {/* Status + Referral Link */}
            <section className="gym-card rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Referral Link
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${
                    seller.isActive
                      ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35'
                      : 'bg-[#EF4444]/15 text-[#EF4444] border-[#EF4444]/35'
                  }`}
                >
                  {seller.isActive ? 'Active' : 'Disabled'}
                </span>
              </div>
              <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#0F1115] border border-white/8">
                <code className="text-xs font-mono text-[#A3E635] truncate flex-1">{refUrl}</code>
                <button
                  type="button"
                  onClick={() => handleCopySellerLink(seller.referralCode)}
                  className="min-h-[34px] px-3 rounded-lg bg-[#A3E635] text-[#0B0D11] text-[11px] font-extrabold flex items-center gap-1 shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Copy
                </button>
              </div>
            </section>

            {/* 6 Performance KPI Cards */}
            <section className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 tabular-nums">
              <div className="gym-card rounded-2xl p-3.5">
                <p className="text-[10px] uppercase text-zinc-500 font-semibold">Gyms Joined</p>
                <p className="font-mono text-xl font-extrabold text-white mt-0.5">
                  {sReferredGyms.length}
                </p>
              </div>
              <div className="gym-card rounded-2xl p-3.5">
                <p className="text-[10px] uppercase text-zinc-500 font-semibold">Paid Sales</p>
                <p className="font-mono text-xl font-extrabold text-[#A3E635] mt-0.5">
                  {seller.totalSales}
                </p>
              </div>
              <div className="gym-card rounded-2xl p-3.5">
                <p className="text-[10px] uppercase text-zinc-500 font-semibold">Revenue</p>
                <p className="font-mono text-xl font-extrabold text-white mt-0.5">
                  {formatINR(revenueGenerated)}
                </p>
              </div>
              <div className="gym-card rounded-2xl p-3.5">
                <p className="text-[10px] uppercase text-zinc-500 font-semibold">Earned</p>
                <p className="font-mono text-xl font-extrabold text-[#22C55E] mt-0.5">
                  {formatINR(seller.totalCommission)}
                </p>
              </div>
              <div className="gym-card rounded-2xl p-3.5">
                <p className="text-[10px] uppercase text-zinc-500 font-semibold">Withdrawn</p>
                <p className="font-mono text-xl font-bold text-zinc-200 mt-0.5">
                  {formatINR(seller.totalWithdrawn)}
                </p>
              </div>
              <div className="gym-card rounded-2xl p-3.5 border border-[#F59E0B]/35">
                <p className="text-[10px] uppercase text-[#F59E0B] font-semibold">Available</p>
                <p className="font-mono text-xl font-extrabold text-[#F59E0B] mt-0.5">
                  {formatINR(availBalance)}
                </p>
                {pendingWd > 0 && (
                  <p className="text-[10px] font-mono text-zinc-400">
                    {formatINR(pendingWd)} pending
                  </p>
                )}
              </div>
            </section>

            {/* Account & Payout Details */}
            <section className="gym-card rounded-2xl p-4 sm:p-5 space-y-2.5 text-xs">
              <h3 className="font-bold uppercase tracking-wider text-zinc-400 mb-1">
                Account &amp; Payout Details
              </h3>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-400">Phone</span>
                <span className="font-mono text-white">
                  {seller.phone ? `+91 ${seller.phone}` : '—'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-400">Login Username</span>
                <span className="font-mono text-white">{seller.username}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-400">Commission (Mo / Yr)</span>
                <span className="font-mono text-[#A3E635]">{commLabel}</span>
              </div>
              <div className="flex justify-between gap-2 pt-2 border-t border-white/8">
                <span className="text-zinc-400">UPI ID</span>
                <span className="font-mono text-white">{pd.upiId || 'Not set'}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-zinc-400">PhonePe / GPay</span>
                <span className="font-mono text-white">
                  {pd.phone ? `+91 ${pd.phone}` : 'Not set'}
                </span>
              </div>
              {pd.accountNo && (
                <div className="flex justify-between gap-2">
                  <span className="text-zinc-400">Bank Account</span>
                  <span className="font-mono text-white text-right">
                    {pd.bankName ? `${pd.bankName} · ` : ''}
                    {pd.accountNo} ({pd.ifsc})
                  </span>
                </div>
              )}
            </section>

            {/* Referred Gyms */}
            <section className="gym-card rounded-2xl p-4 sm:p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Referred Gyms ({sReferredGyms.length})
              </h3>
              {sReferredGyms.length === 0 ? (
                <p className="text-xs text-zinc-500">No gyms referred yet.</p>
              ) : (
                <div className="space-y-2">
                  {sReferredGyms.map((g) => {
                    const gh = getSubscriptionHealth(g);
                    const gComm = sSales
                      .filter((s) => s.gymId === g.gymId)
                      .reduce((sum, s) => sum + s.commissionAmount, 0);
                    return (
                      <button
                        key={g.gymId}
                        type="button"
                        onClick={() => {
                          setSelectedSellerId(null);
                          setSelectedGymId(g.gymId);
                        }}
                        className="w-full text-left rounded-xl bg-[#0F1115] border border-white/8 hover:border-[#A3E635]/40 px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{g.gymName}</p>
                          <p className="text-[11px] text-zinc-400 capitalize">
                            {gh.status} · {g.planType}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span className="font-mono text-xs font-extrabold text-[#22C55E]">
                            +{formatINR(gComm)}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Seller Withdrawal History */}
            <section className="gym-card rounded-2xl p-4 sm:p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Withdrawal History ({sWithdrawals.length})
              </h3>
              {sWithdrawals.length === 0 ? (
                <p className="text-xs text-zinc-500">No withdrawal requests yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {sWithdrawals.map((wd) => {
                    const { methodLabel, targetDetail } = getWithdrawalDisplay(wd);
                    return (
                    <div
                      key={wd.id}
                      className={`rounded-xl p-3 border space-y-2 ${
                        wd.status === 'pending'
                          ? 'bg-[#1A1812] border-[#F59E0B]/40'
                          : 'bg-[#0F1115] border-white/8'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center flex-wrap gap-1.5">
                            <p className="font-mono text-sm font-extrabold text-white tabular-nums">
                              {formatINR(wd.amount)}
                            </p>
                            <span className="px-1.5 py-0.5 rounded bg-[#A3E635]/15 border border-[#A3E635]/30 text-[#A3E635] text-[10px] font-bold shrink-0">
                              {methodLabel}
                            </span>
                          </div>
                          {targetDetail && (
                            <p className="text-[11px] font-mono text-zinc-200 break-all">
                              {targetDetail}
                            </p>
                          )}
                          <p className="text-[11px] text-zinc-400 font-mono">
                            {formatShortDate(wd.requestedAt)}
                            {wd.txnRef ? ` · Ref: ${wd.txnRef}` : ''}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                            wd.status === 'paid'
                              ? 'bg-[#22C55E]/15 text-[#22C55E]'
                              : wd.status === 'rejected'
                                ? 'bg-[#EF4444]/15 text-[#EF4444]'
                                : 'bg-[#F59E0B]/20 text-[#F59E0B]'
                          }`}
                        >
                          {wd.status}
                        </span>
                      </div>

                      {wd.status === 'pending' && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setPayingWithdrawal(wd);
                              setTxnRefInput('');
                            }}
                            className="min-h-[36px] rounded-lg bg-[#22C55E] text-[#0B0D11] text-xs font-extrabold"
                          >
                            Mark as Paid
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectWithdrawal(wd.id)}
                            className="min-h-[36px] rounded-lg bg-[#EF4444]/15 text-[#EF4444] text-xs font-bold"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                    );
                  })}
                </div>
              )}
            </section>
          </FullPageProfile>
        );
      })()}

      {/* Add / Edit Dynamic Subscription Plan Drawer */}
      <Drawer
        open={planDrawerOpen}
        onClose={() => {
          setPlanDrawerOpen(false);
          setEditingPlan(null);
          setPError('');
        }}
        title={editingPlan ? 'Edit Subscription Plan' : 'Add Subscription Plan'}
        subtitle="Visible to gym owners on the paywall and inside Gym Profile"
        footer={
          <button
            type="submit"
            form="admin-plan-form"
            className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] font-extrabold text-sm"
          >
            {editingPlan ? 'Save Plan Changes' : 'Create Plan'}
          </button>
        }
      >
        <form id="admin-plan-form" onSubmit={handleSavePlanSubmit} className="space-y-4">
          <div>
            <label className={labelClass} htmlFor="plan-name">
              Plan Name
            </label>
            <input
              id="plan-name"
              type="text"
              maxLength={40}
              value={pName}
              onChange={(e) => {
                setPName(e.target.value);
                if (pError) setPError('');
              }}
              placeholder="e.g., Standard 30 Days, Quarterly Pro"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="plan-price">
                Price (₹)
              </label>
              <input
                id="plan-price"
                type="number"
                min={0}
                value={pPrice}
                onChange={(e) => {
                  setPPrice(e.target.value);
                  if (pError) setPError('');
                }}
                placeholder="499"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="plan-days">
                Duration (Days)
              </label>
              <input
                id="plan-days"
                type="number"
                min={1}
                max={3650}
                value={pDays}
                onChange={(e) => {
                  setPDays(e.target.value);
                  if (pError) setPError('');
                }}
                placeholder="30"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {[30, 90, 180, 365].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setPDays(String(d))}
                className={`min-h-[32px] px-3 rounded-lg text-xs font-mono font-bold border transition-colors ${
                  Number(pDays) === d
                    ? 'bg-[#A3E635]/15 border-[#A3E635] text-[#A3E635]'
                    : 'bg-[#0F1115] border-white/10 text-zinc-300 hover:border-zinc-500'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>

          <div>
            <label className={labelClass} htmlFor="plan-badge">
              Tag / Badge <span className="text-zinc-500 font-normal">(Optional)</span>
            </label>
            <input
              id="plan-badge"
              type="text"
              maxLength={20}
              value={pBadge}
              onChange={(e) => setPBadge(e.target.value)}
              placeholder="e.g., Popular, Best Value"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="plan-desc">
              Short Description <span className="text-zinc-500 font-normal">(Optional)</span>
            </label>
            <input
              id="plan-desc"
              type="text"
              maxLength={100}
              value={pDesc}
              onChange={(e) => setPDesc(e.target.value)}
              placeholder="e.g., Full access, WhatsApp reminders & receipts"
              className={inputClass}
            />
          </div>

          <label className="flex items-center justify-between gap-3 rounded-xl bg-[#0F1115] border border-white/10 px-3.5 py-3 cursor-pointer">
            <span className="text-xs font-semibold text-zinc-200">Show plan to Gym Owners</span>
            <input
              type="checkbox"
              checked={pActive}
              onChange={(e) => setPActive(e.target.checked)}
              className="w-4 h-4 accent-[#A3E635]"
            />
          </label>

          {pError && (
            <p className="text-xs text-[#EF4444] font-semibold bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-lg px-3 py-2">
              {pError}
            </p>
          )}
        </form>
      </Drawer>

      {/* FULL-PAGE VIEW: TOTAL EARNING DETAILS */}
      <FullPageProfile
        open={earningsDetailView === 'total_earning'}
        onClose={() => setEarningsDetailView(null)}
        title="Total Earning Details"
        subtitle={`Gross ${formatINR(earningsData.totalGross)} · Net ${formatINR(earningsData.totalNet)}`}
      >
        <section className="gym-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#A3E635]" />
                Month-wise Earnings
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Tap a month to filter gym payments below.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEarningsMonth('all')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-bold border transition-colors ${
                earningsMonth === 'all'
                  ? 'bg-[#A3E635] border-[#A3E635] text-[#0B0D11]'
                  : 'bg-[#0F1115] border-white/10 text-zinc-300 hover:border-zinc-500'
              }`}
            >
              All Time
            </button>
          </div>

          <div className="space-y-2">
            {earningsData.monthlySummaries.map((m) => {
              const active = earningsMonth === m.key;
              const isCurrent = m.key === currentMonthKey;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setEarningsMonth(m.key)}
                  className={`w-full text-left rounded-xl p-3.5 border transition-colors ${
                    active
                      ? 'bg-[#A3E635]/10 border-[#A3E635]'
                      : 'bg-[#0F1115] border-white/8 hover:border-white/20'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-bold text-white">{m.label}</span>
                      {isCurrent && (
                        <span className="px-1.5 py-0.5 rounded bg-[#A3E635]/20 text-[#A3E635] text-[10px] font-bold">
                          This Month
                        </span>
                      )}
                      <span className="text-[11px] text-zinc-500 font-mono">
                        {m.salesCount} {m.salesCount === 1 ? 'sale' : 'sales'}
                      </span>
                    </div>
                    <span className="font-mono text-base font-extrabold text-white tabular-nums">
                      {formatINR(m.gross)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-[11px] font-mono tabular-nums">
                    <span className="text-[#22C55E]">Net: {formatINR(m.net)}</span>
                    <span className="text-[#F59E0B]">Comm: {formatINR(m.commission)}</span>
                    {m.directRevenue > 0 && (
                      <span className="text-zinc-400">Direct: {formatINR(m.directRevenue)}</span>
                    )}
                    {m.referredRevenue > 0 && (
                      <span className="text-zinc-400">Referred: {formatINR(m.referredRevenue)}</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="gym-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#A3E635]" />
                Gym-wise Earnings —{' '}
                {earningsMonth === 'all' ? 'All Time' : formatMonthLabel(earningsMonth)}
              </h3>
              <p className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                Gross {formatINR(earningsData.periodGross)} · Comm{' '}
                {formatINR(earningsData.periodCommission)} · Net{' '}
                {formatINR(earningsData.periodNet)}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1 bg-[#0F1115] border border-white/10 p-1 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setGymBreakdownMode('by_gym')}
                className={`min-h-[32px] px-3 rounded-lg text-[11px] font-bold transition-colors ${
                  gymBreakdownMode === 'by_gym'
                    ? 'bg-[#A3E635] text-[#0B0D11]'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                By Gym
              </button>
              <button
                type="button"
                onClick={() => setGymBreakdownMode('transactions')}
                className={`min-h-[32px] px-3 rounded-lg text-[11px] font-bold transition-colors ${
                  gymBreakdownMode === 'transactions'
                    ? 'bg-[#A3E635] text-[#0B0D11]'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                Payments ({earningsData.filteredSales.length})
              </button>
            </div>
          </div>

          {earningsData.filteredSales.length === 0 ? (
            <div className="rounded-xl bg-[#0F1115] border border-white/8 p-5 text-center space-y-1">
              <p className="text-sm font-semibold text-zinc-200">No paid subscriptions in this period</p>
              <p className="text-xs text-zinc-400">
                Activated gym subscriptions appear here automatically.
              </p>
            </div>
          ) : gymBreakdownMode === 'by_gym' ? (
            <div className="divide-y divide-white/8">
              {earningsData.gymBreakdown.map((g) => (
                <button
                  key={g.gymId || g.gymName}
                  type="button"
                  onClick={() => {
                    if (g.existsInGyms) {
                      setEarningsDetailView(null);
                      setSelectedGymId(g.gymId);
                    }
                  }}
                  className={`w-full text-left py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 ${
                    g.existsInGyms ? 'hover:bg-white/[0.02] cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center flex-wrap gap-1.5">
                      <p className="text-sm font-bold text-white truncate">{g.gymName}</p>
                      {g.paymentsCount > 1 && (
                        <span className="text-[10px] font-mono bg-white/8 text-zinc-300 px-1.5 py-0.5 rounded">
                          {g.paymentsCount}x
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {g.plans.join(', ') || 'Subscription'} ·{' '}
                      <span className={g.sellerId === 'DIRECT' ? 'text-zinc-400' : 'text-[#A3E635]'}>
                        {g.sellerName}
                      </span>
                    </p>
                    {g.latestDate && (
                      <p className="text-[10px] font-mono text-zinc-500">
                        {formatShortDate(g.latestDate)}
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums space-y-0.5">
                    <p className="text-sm font-extrabold text-white">{formatINR(g.totalPaid)}</p>
                    <p className="text-[10px] text-[#22C55E]">Net {formatINR(g.netProfit)}</p>
                    {g.totalCommission > 0 && (
                      <p className="text-[10px] text-[#F59E0B]">
                        Comm {formatINR(g.totalCommission)}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {earningsData.filteredSales.map((sale) => {
                const isDirect = sale.sellerId === 'DIRECT' || !sale.sellerId;
                const comm = isDirect ? 0 : Number(sale.commissionAmount) || 0;
                const net = (Number(sale.saleAmount) || 0) - comm;
                const seller = !isDirect ? earningsData.sellerMap.get(sale.sellerId) : undefined;
                const datePart = (sale.createdAt || '').slice(0, 10);
                return (
                  <div
                    key={sale.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-bold text-white truncate">{sale.gymName}</p>
                      <p className="text-[11px] text-zinc-400 truncate">
                        {sale.planType} ·{' '}
                        <span className={isDirect ? 'text-zinc-400' : 'text-[#A3E635]'}>
                          {isDirect ? 'Direct' : seller?.name || sale.sellerId}
                        </span>
                      </p>
                      <p className="text-[10px] font-mono text-zinc-500">
                        {formatShortDate(datePart)}
                      </p>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums space-y-0.5">
                      <p className="text-sm font-extrabold text-white">
                        {formatINR(sale.saleAmount)}
                      </p>
                      <p className="text-[10px] text-[#22C55E]">Net {formatINR(net)}</p>
                      {comm > 0 && (
                        <p className="text-[10px] text-[#F59E0B]">Comm {formatINR(comm)}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </FullPageProfile>

      {/* FULL-PAGE VIEW: TOTAL COMMISSION (WHO EARNED HOW MUCH) */}
      <FullPageProfile
        open={earningsDetailView === 'commission'}
        onClose={() => setEarningsDetailView(null)}
        title="Commission Breakdown"
        subtitle={`Total Commission: ${formatINR(earningsData.totalCommission)}`}
      >
        <section className="gym-card rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEarningsMonth('all')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-bold border transition-colors ${
                earningsMonth === 'all'
                  ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0B0D11]'
                  : 'bg-[#0F1115] border-white/10 text-zinc-300 hover:border-zinc-500'
              }`}
            >
              All Time
            </button>
            {earningsData.monthlySummaries.map((m) => (
              <button
                key={m.key}
                type="button"
                onClick={() => setEarningsMonth(m.key)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-bold border transition-colors ${
                  earningsMonth === m.key
                    ? 'bg-[#F59E0B] border-[#F59E0B] text-[#0B0D11]'
                    : 'bg-[#0F1115] border-white/10 text-zinc-300 hover:border-zinc-500'
                }`}
              >
                {m.label.split(' ')[0]} {m.key.slice(0, 4)}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-white/8 text-xs">
            <span className="text-zinc-400">
              {earningsMonth === 'all' ? 'All Time Earned' : `${formatMonthLabel(earningsMonth)} Earned`}
            </span>
            <span className="font-mono font-extrabold text-[#F59E0B] tabular-nums">
              {formatINR(earningsData.periodCommission)}
            </span>
          </div>
        </section>

        <section className="gym-card rounded-2xl p-4 sm:p-5 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
            Seller Earnings ({earningsData.sellerPayables.length})
          </h3>
          {earningsData.sellerPayables.length === 0 ? (
            <div className="rounded-xl bg-[#0F1115] border border-white/8 p-5 text-center text-xs text-zinc-400">
              No seller commission earned in this period.
            </div>
          ) : (
            <div className="space-y-2.5">
              {earningsData.sellerPayables.map((row) => (
                <button
                  key={row.seller.sellerId}
                  type="button"
                  onClick={() => {
                    setEarningsDetailView(null);
                    setSelectedSellerId(row.seller.sellerId);
                  }}
                  className="w-full text-left rounded-xl p-3.5 bg-[#0F1115] border border-white/8 hover:border-[#F59E0B]/45 space-y-2.5 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-bold text-white truncate">{row.seller.name}</p>
                        <span className="text-[10px] font-mono font-bold text-zinc-400 bg-white/6 px-1.5 py-0.5 rounded shrink-0">
                          {row.seller.sellerId}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 font-mono mt-0.5">
                        {row.periodSalesCount} {row.periodSalesCount === 1 ? 'sale' : 'sales'}
                        {row.seller.phone ? ` · +91 ${row.seller.phone}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-lg font-extrabold text-[#F59E0B] tabular-nums">
                        {formatINR(row.periodEarned)}
                      </p>
                      <p className="text-[10px] text-zinc-500">earned</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/8 text-[11px] font-mono tabular-nums">
                    <div>
                      <span className="text-zinc-500 font-sans">Paid Out: </span>
                      <span className="text-[#22C55E] font-bold">{formatINR(row.periodPaidOut)}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-zinc-500 font-sans">Unpaid Balance: </span>
                      <span className="text-white font-bold">{formatINR(row.totalOwedNow)}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </FullPageProfile>

      {/* FULL-PAGE VIEW: WITHDRAWAL REQUESTS */}
      <FullPageProfile
        open={earningsDetailView === 'withdrawals'}
        onClose={() => setEarningsDetailView(null)}
        title="Withdrawal Requests"
        subtitle={`${pendingWithdrawalsCount} pending · ${formatINR(earningsData.totalPendingWithdrawals)} requested`}
      >
        {withdrawals.length === 0 ? (
          <section className="gym-card rounded-2xl p-6 text-center space-y-1.5">
            <p className="text-sm font-bold text-white">No withdrawal requests yet</p>
            <p className="text-xs text-zinc-400">
              When any seller requests a payout, it will show up here for approval.
            </p>
          </section>
        ) : (
          <section className="space-y-3">
            {[...withdrawals]
              .sort((a, b) => {
                if (a.status === 'pending' && b.status !== 'pending') return -1;
                if (a.status !== 'pending' && b.status === 'pending') return 1;
                return b.requestedAt.localeCompare(a.requestedAt);
              })
              .map((wd) => {
                const { methodLabel, targetDetail } = getWithdrawalDisplay(wd);
                return (
                  <div
                    key={wd.id}
                    className={`rounded-2xl p-4 border space-y-3 ${
                      wd.status === 'pending'
                        ? 'bg-[#1A1812] border-[#F59E0B]/45'
                        : 'gym-card'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center flex-wrap gap-1.5">
                          <p className="text-sm font-bold text-white truncate">
                            {wd.sellerName || wd.sellerId}
                          </p>
                          <span className="text-[10px] font-mono text-zinc-400 bg-white/6 px-1.5 py-0.5 rounded">
                            {wd.sellerId}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#A3E635]/15 border border-[#A3E635]/30 text-[#A3E635] text-[10px] font-bold">
                            {methodLabel}
                          </span>
                        </div>
                        {targetDetail && (
                          <p className="text-xs font-mono text-zinc-200 break-all">
                            {targetDetail}
                          </p>
                        )}
                        <p className="text-[11px] font-mono text-zinc-400">
                          {formatShortDate((wd.requestedAt || '').slice(0, 10))}
                          {wd.txnRef ? ` · Ref: ${wd.txnRef}` : ''}
                        </p>
                      </div>

                      <div className="text-right shrink-0 space-y-1">
                        <p className="font-mono text-lg font-extrabold text-white tabular-nums">
                          {formatINR(wd.amount)}
                        </p>
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            wd.status === 'paid'
                              ? 'bg-[#22C55E]/15 text-[#22C55E]'
                              : wd.status === 'rejected'
                                ? 'bg-[#EF4444]/15 text-[#EF4444]'
                                : 'bg-[#F59E0B]/20 text-[#F59E0B]'
                          }`}
                        >
                          {wd.status}
                        </span>
                      </div>
                    </div>

                    {wd.status === 'pending' && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setPayingWithdrawal(wd);
                            setTxnRefInput('');
                          }}
                          className="min-h-[40px] rounded-xl bg-[#22C55E] hover:bg-[#1ea853] text-[#0B0D11] text-xs font-extrabold"
                        >
                          Mark as Paid
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectWithdrawal(wd.id)}
                          className="min-h-[40px] rounded-xl bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444] text-xs font-bold"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
          </section>
        )}
      </FullPageProfile>

      {/* FULL-PAGE VIEW: ADMIN NOTIFICATIONS & REQUESTS */}
      <FullPageProfile
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        title="Notifications & Requests"
        subtitle={
          totalAlertsCount > 0
            ? `${totalAlertsCount} pending action${totalAlertsCount === 1 ? '' : 's'} · ${pendingWithdrawalsCount} payout${pendingWithdrawalsCount === 1 ? '' : 's'} · ${pendingGymRequests.length} gym plan${pendingGymRequests.length === 1 ? '' : 's'}`
            : 'All requests cleared · Recent paid subscriptions below'
        }
      >
        <section className="grid grid-cols-4 gap-1 gym-card p-1 rounded-xl">
          {(
            [
              { id: 'all', label: 'All', count: totalAlertsCount },
              { id: 'withdrawals', label: 'Payouts', count: pendingWithdrawalsCount },
              { id: 'subscriptions', label: 'Plans', count: pendingGymRequests.length },
              { id: 'sales', label: 'Paid', count: recentPaidSales.length },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setNotifFilter(item.id)}
              className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
                notifFilter === item.id
                  ? 'bg-[#A3E635] text-[#0B0D11]'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <span className="truncate">{item.label}</span>
              {item.count > 0 && (
                <span
                  className={`min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center tabular-nums ${
                    notifFilter === item.id
                      ? 'bg-[#0B0D11]/15 text-[#0B0D11]'
                      : item.id === 'sales'
                        ? 'bg-white/10 text-zinc-200'
                        : 'bg-[#F59E0B] text-[#0B0D11]'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          ))}
        </section>

        {(notifFilter === 'all' || notifFilter === 'withdrawals') && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#F59E0B] flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5" />
                Seller Withdrawal Requests ({pendingWithdrawalsList.length})
              </h3>
            </div>
            {pendingWithdrawalsList.length === 0 ? (
              notifFilter === 'withdrawals' ? (
                <div className="gym-card rounded-2xl p-6 text-center space-y-1">
                  <p className="text-sm font-bold text-white">No pending withdrawal requests</p>
                  <p className="text-xs text-zinc-400">
                    New seller payout requests will show up here immediately.
                  </p>
                </div>
              ) : null
            ) : (
              <div className="space-y-2.5">
                {pendingWithdrawalsList.map((wd) => {
                  const { methodLabel, targetDetail } = getWithdrawalDisplay(wd);
                  return (
                    <div
                      key={wd.id}
                      className="rounded-2xl p-4 bg-[#1A1812] border border-[#F59E0B]/45 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center flex-wrap gap-1.5">
                            <span className="text-sm font-bold text-white truncate">
                              {wd.sellerName || wd.sellerId}
                            </span>
                            <span className="text-[10px] font-mono text-zinc-400 bg-white/6 px-1.5 py-0.5 rounded">
                              {wd.sellerId}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-[#A3E635]/15 border border-[#A3E635]/30 text-[#A3E635] text-[10px] font-bold">
                              {methodLabel}
                            </span>
                          </div>
                          {targetDetail && (
                            <p className="text-xs font-mono text-zinc-200 break-all">
                              {targetDetail}
                            </p>
                          )}
                          <p className="text-[11px] font-mono text-zinc-400">
                            Requested {formatShortDate((wd.requestedAt || '').slice(0, 10))}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-lg font-extrabold text-[#F59E0B] tabular-nums">
                            {formatINR(wd.amount)}
                          </p>
                          <p className="text-[10px] uppercase font-bold text-zinc-400">Pending</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPayingWithdrawal(wd);
                            setTxnRefInput('');
                          }}
                          className="min-h-[40px] rounded-xl bg-[#22C55E] hover:bg-[#1ea853] text-[#0B0D11] text-xs font-extrabold"
                        >
                          Mark as Paid
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectWithdrawal(wd.id)}
                          className="min-h-[40px] rounded-xl bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444] text-xs font-bold"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {(notifFilter === 'all' || notifFilter === 'subscriptions') && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#A3E635] flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" />
                Gym Subscription Requests ({pendingGymRequests.length})
              </h3>
            </div>
            {pendingGymRequests.length === 0 ? (
              notifFilter === 'subscriptions' ? (
                <div className="gym-card rounded-2xl p-6 text-center space-y-1">
                  <p className="text-sm font-bold text-white">No pending gym plan requests</p>
                  <p className="text-xs text-zinc-400">
                    When a gym owner submits a subscription request, it appears here.
                  </p>
                </div>
              ) : null
            ) : (
              <div className="space-y-2.5">
                {pendingGymRequests.map((gym) => {
                  const requestedPlan =
                    allPlans.find((p) => p.id === gym.activationRequestedPlan) ||
                    (gym.activationRequestedPlanName
                      ? {
                          id: gym.activationRequestedPlan || 'requested-plan',
                          name: gym.activationRequestedPlanName,
                          price:
                            gym.activationRequestedPlanPrice ?? getPrimaryPlanPrice(appConfig),
                          durationDays: gym.activationRequestedPlanDays ?? 30,
                          active: true,
                        }
                      : activePlans[0] || null);
                  const planName =
                    gym.activationRequestedPlanName || requestedPlan?.name || 'Subscription Plan';
                  const planPrice =
                    typeof gym.activationRequestedPlanPrice === 'number'
                      ? gym.activationRequestedPlanPrice
                      : requestedPlan?.price ?? getPrimaryPlanPrice(appConfig);
                  return (
                    <div
                      key={gym.gymId}
                      className="rounded-2xl p-4 bg-[#141A13] border border-[#A3E635]/40 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center flex-wrap gap-1.5">
                            <span className="text-sm font-bold text-white truncate">
                              {gym.gymName || gym.gymId}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-[#A3E635]/15 text-[#A3E635] text-[10px] font-bold">
                              {planName}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-300 truncate">
                            {gym.ownerName || 'Gym Owner'}
                            {gym.phone ? ` · +91 ${gym.phone}` : ''}
                          </p>
                          {(gym.email || gym.referredBySellerId) && (
                            <p className="text-[11px] font-mono text-zinc-400 truncate">
                              {gym.email || ''}
                              {gym.email && gym.referredBySellerId ? ' · ' : ''}
                              {gym.referredBySellerId ? `Ref: ${gym.referredBySellerId}` : ''}
                            </p>
                          )}
                          {gym.activationRequestedAt && (
                            <p className="text-[10px] font-mono text-zinc-500">
                              Requested {formatShortDate(gym.activationRequestedAt.slice(0, 10))}
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-lg font-extrabold text-[#A3E635] tabular-nums">
                            {formatINR(planPrice)}
                          </p>
                          <p className="text-[10px] uppercase font-bold text-zinc-400">Request</p>
                        </div>
                      </div>
                      {gym.activationRequestedTxnId ? (
                        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#0F1115] border border-[#A3E635]/30 px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-[10px] uppercase tracking-wider text-zinc-400 font-bold">
                              UPI Transaction ID (Proof)
                            </p>
                            <p className="font-mono text-xs font-extrabold text-[#A3E635] break-all">
                              {gym.activationRequestedTxnId}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard
                                ?.writeText(gym.activationRequestedTxnId || '')
                                .then(() => showToast('Transaction ID copied.'));
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg bg-white/8 hover:bg-white/15 text-zinc-100 text-[11px] font-semibold flex items-center gap-1 shrink-0"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            Copy
                          </button>
                        </div>
                      ) : (
                        <p className="text-[11px] text-[#F59E0B] bg-[#F59E0B]/10 border border-[#F59E0B]/25 rounded-lg px-2.5 py-1.5">
                          No UPI Transaction ID attached (older request).
                        </p>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (requestedPlan) {
                              activateGymPlan(gym.gymId, requestedPlan);
                            } else {
                              setNotificationsOpen(false);
                              setTab('settings');
                              openAddPlan();
                            }
                          }}
                          className="min-h-[40px] rounded-xl bg-[#22C55E] hover:bg-[#1ea853] text-[#0B0D11] text-xs font-extrabold"
                        >
                          {requestedPlan ? 'Approve Plan' : 'Add Plan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNotificationsOpen(false);
                            setSelectedGymId(gym.gymId);
                          }}
                          className="min-h-[40px] rounded-xl bg-white/8 hover:bg-white/14 text-zinc-100 text-xs font-bold"
                        >
                          Open Gym
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {(notifFilter === 'all' || notifFilter === 'sales') && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#22C55E]" />
                Recent Paid Subscriptions ({recentPaidSales.length})
              </h3>
            </div>
            {recentPaidSales.length === 0 ? (
              <div className="gym-card rounded-2xl p-6 text-center space-y-1">
                <p className="text-sm font-bold text-white">No paid subscriptions yet</p>
                <p className="text-xs text-zinc-400">
                  Approved gym plans will be logged here automatically.
                </p>
              </div>
            ) : (
              <div className="gym-card rounded-2xl divide-y divide-white/8 px-4 py-1">
                {recentPaidSales.map((sale) => {
                  const isDirect = !sale.sellerId || sale.sellerId === 'DIRECT';
                  const seller = !isDirect ? earningsData.sellerMap.get(sale.sellerId) : undefined;
                  return (
                    <div
                      key={sale.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-bold text-white truncate">
                          {sale.gymName || sale.gymId}
                        </p>
                        <p className="text-[11px] text-zinc-400 truncate">
                          {sale.planType || 'Subscription'} ·{' '}
                          <span className={isDirect ? 'text-zinc-400' : 'text-[#A3E635]'}>
                            {isDirect ? 'Direct' : seller?.name || sale.sellerId}
                          </span>
                        </p>
                        <p className="text-[10px] font-mono text-zinc-500">
                          {formatShortDate((sale.createdAt || '').slice(0, 10))}
                          {sale.paymentTxnId ? ` · UTR: ${sale.paymentTxnId}` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0 font-mono tabular-nums space-y-0.5">
                        <p className="text-sm font-extrabold text-[#22C55E]">
                          {formatINR(sale.saleAmount)}
                        </p>
                        {!isDirect && (Number(sale.commissionAmount) || 0) > 0 && (
                          <p className="text-[10px] text-[#F59E0B]">
                            Comm {formatINR(sale.commissionAmount)}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {notifFilter === 'all' &&
          pendingWithdrawalsList.length === 0 &&
          pendingGymRequests.length === 0 && (
            <section className="gym-card rounded-2xl p-4 text-center">
              <p className="text-xs font-semibold text-[#22C55E]">
                No pending payout or subscription requests right now.
              </p>
            </section>
          )}
      </FullPageProfile>

      {/* Safe Two-Step Confirm Delete Gym Modal */}
      <Drawer
        open={Boolean(deleteGymTarget)}
        onClose={() => {
          if (deletingGym) return;
          setDeleteGymTarget(null);
          setDeleteGymConfirmText('');
        }}
        title="Delete Gym Permanently?"
        subtitle="Two-step safety confirmation required"
        footer={
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={deletingGym}
              onClick={() => {
                setDeleteGymTarget(null);
                setDeleteGymConfirmText('');
              }}
              className="min-h-[46px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] disabled:opacity-50 text-zinc-200 text-xs font-bold transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                deletingGym || deleteGymConfirmText.trim().toUpperCase() !== 'DELETE'
              }
              onClick={async () => {
                if (!deleteGymTarget) return;
                setDeletingGym(true);
                try {
                  const res = await deleteGym(deleteGymTarget.gymId);
                  if (res.ok) {
                    setSelectedGymId(null);
                    setDeleteGymTarget(null);
                    setDeleteGymConfirmText('');
                  }
                } finally {
                  setDeletingGym(false);
                }
              }}
              className="min-h-[46px] rounded-xl bg-[#EF4444] hover:bg-[#dc2626] disabled:opacity-40 disabled:pointer-events-none text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              {deletingGym ? 'Deleting...' : 'Delete Permanently'}
            </button>
          </div>
        }
      >
        {deleteGymTarget && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#EF4444]/35 bg-[#EF4444]/10 p-3.5 space-y-1.5">
              <div className="flex items-center gap-2 text-[#EF4444]">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <p className="text-xs font-extrabold uppercase tracking-wide">
                  Irreversible Action
                </p>
              </div>
              <p className="text-xs text-zinc-200 leading-relaxed">
                This will permanently erase the gym profile and all Firestore records inside it (members, payments, leads, trainers, attendance, PT, salary payouts, plans, templates, and notices).
              </p>
            </div>

            <div className="rounded-xl bg-[#181B22] border border-white/10 p-3.5 space-y-1">
              <p className="text-sm font-extrabold text-white truncate">
                {deleteGymTarget.gymName}
              </p>
              <p className="text-xs text-zinc-400 truncate">
                {deleteGymTarget.boundEmail || deleteGymTarget.email || 'No email'}
              </p>
              {deleteGymTarget.phone && (
                <p className="text-xs font-mono text-zinc-400 tabular-nums">
                  +91 {deleteGymTarget.phone}
                </p>
              )}
            </div>

            <div>
              <label className={labelClass} htmlFor="confirm-delete-gym-input">
                Type <span className="font-mono font-extrabold text-[#EF4444]">DELETE</span> to confirm
              </label>
              <input
                id="confirm-delete-gym-input"
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                disabled={deletingGym}
                value={deleteGymConfirmText}
                onChange={(e) => setDeleteGymConfirmText(e.target.value)}
                placeholder="Type DELETE here"
                className={`${inputClass} font-mono uppercase`}
              />
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
