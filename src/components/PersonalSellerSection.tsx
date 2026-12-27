import { useEffect, useMemo, useState } from 'react';
import {
  BadgeIndianRupee,
  Calculator,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  ExternalLink,
  Pencil,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  UserPlus,
  Wallet,
  Wand2,
} from 'lucide-react';
import { useGym } from '../contexts/GymContext';
import { useSubscription } from '../contexts/SubscriptionContext';
import { buildSellerReferralUrl } from '../lib/subscriptionStore';
import {
  type SellerSaleRecord,
  type WithdrawalMethod,
  type WithdrawalRecord,
} from '../types';
import { formatINR, formatShortDate, getTodayISO, sanitizePhone } from '../lib/utils';
import {
  ConfirmDeleteDrawer,
  Drawer,
  inputClass,
  labelClass,
} from './ui/Primitives';

const METHOD_OPTIONS: { key: WithdrawalMethod; label: string }[] = [
  { key: 'phonepe', label: 'PhonePe' },
  { key: 'gpay', label: 'GPay' },
  { key: 'paytm', label: 'Paytm' },
  { key: 'bank', label: 'Bank' },
];

const METHOD_LABEL: Record<WithdrawalMethod, string> = {
  phonepe: 'PhonePe',
  gpay: 'GPay',
  paytm: 'Paytm',
  bank: 'Bank Transfer',
};

function toDateInput(iso?: string): string {
  if (!iso) return getTodayISO();
  const match = iso.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : getTodayISO();
}

function getWithdrawalDetailText(wd: WithdrawalRecord): string {
  const snap = wd.paymentDetailsSnapshot || {};
  if (wd.paymentMethod === 'bank' || (!wd.paymentMethod && snap.accountNo)) {
    return [snap.bankName, snap.accountNo ? `A/C ${snap.accountNo}` : '', snap.ifsc]
      .filter(Boolean)
      .join(' · ') || 'Bank Transfer';
  }
  return snap.upiId || (snap.phone ? `+91 ${snap.phone}` : '') || 'UPI';
}

export function PersonalSellerSection() {
  const { showToast } = useGym();
  const {
    appConfig,
    sellers,
    sellerSales,
    withdrawals,
    savePersonalShowcaseSeller,
    saveShowcaseSale,
    deleteShowcaseSale,
    saveShowcaseWithdrawal,
    deleteShowcaseWithdrawal,
    generateShowcaseBreakdown,
    previewSellerDashboard,
  } = useSubscription();

  const personalSeller = useMemo(
    () => sellers.find((s) => s.isPersonalShowcase) || null,
    [sellers],
  );

  const showcaseSales = useMemo(
    () =>
      personalSeller
        ? sellerSales
            .filter((s) => s.sellerId === personalSeller.sellerId)
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        : [],
    [personalSeller, sellerSales],
  );

  const showcaseWithdrawals = useMemo(
    () =>
      personalSeller
        ? withdrawals
            .filter((w) => w.sellerId === personalSeller.sellerId)
            .sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || ''))
        : [],
    [personalSeller, withdrawals],
  );

  // Create form toggle when no personal seller exists yet
  const [createFormOpen, setCreateFormOpen] = useState(false);

  // Profile & Payment Form State
  const [pName, setPName] = useState('');
  const [pSellerId, setPSellerId] = useState('');
  const [pPassword, setPPassword] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pEmail, setPEmail] = useState('');
  const [pUpiId, setPUpiId] = useState('');
  const [pHolder, setPHolder] = useState('');
  const [pBank, setPBank] = useState('');
  const [pAccount, setPAccount] = useState('');
  const [pIfsc, setPIfsc] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');

  // Showcase Stats Form State
  const [stInstalls, setStInstalls] = useState('0');
  const [stSales, setStSales] = useState('0');
  const [stRevenue, setStRevenue] = useState('0');
  const [stCommission, setStCommission] = useState('0');
  const [stWithdrawn, setStWithdrawn] = useState('0');
  const [stAvailable, setStAvailable] = useState('0');
  const [statsSaving, setStatsSaving] = useState(false);

  // Sale Drawer State
  const [saleDrawerOpen, setSaleDrawerOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<SellerSaleRecord | null>(null);
  const [saleGymName, setSaleGymName] = useState('');
  const [saleOwnerName, setSaleOwnerName] = useState('');
  const [saleOwnerPhone, setSaleOwnerPhone] = useState('');
  const [saleMembersCount, setSaleMembersCount] = useState('');
  const [salePlanType, setSalePlanType] = useState('Monthly Pro');
  const [saleAmount, setSaleAmount] = useState('499');
  const [saleCommission, setSaleCommission] = useState('100');
  const [saleStatus, setSaleStatus] = useState<'paid' | 'trial'>('paid');
  const [saleDate, setSaleDate] = useState(getTodayISO());
  const [saleError, setSaleError] = useState('');
  const [saleSaving, setSaleSaving] = useState(false);
  const [deleteSaleTarget, setDeleteSaleTarget] = useState<SellerSaleRecord | null>(null);

  // Quick Auto-Calculator State
  const [calcPaidGyms, setCalcPaidGyms] = useState('12');
  const [calcRevenue, setCalcRevenue] = useState('14988');
  const [calcCommission, setCalcCommission] = useState('3000');
  const [calcDownloads, setCalcDownloads] = useState('');
  const [calcGenerating, setCalcGenerating] = useState(false);
  const [calcError, setCalcError] = useState('');

  // Withdrawal Drawer State
  const [wdDrawerOpen, setWdDrawerOpen] = useState(false);
  const [editingWd, setEditingWd] = useState<WithdrawalRecord | null>(null);
  const [wdDate, setWdDate] = useState(getTodayISO());
  const [wdAmount, setWdAmount] = useState('');
  const [wdMethod, setWdMethod] = useState<WithdrawalMethod>('phonepe');
  const [wdDetail, setWdDetail] = useState('');
  const [wdStatus, setWdStatus] = useState<'paid' | 'pending'>('paid');
  const [wdTxnRef, setWdTxnRef] = useState('');
  const [wdError, setWdError] = useState('');
  const [wdSaving, setWdSaving] = useState(false);
  const [deleteWdTarget, setDeleteWdTarget] = useState<WithdrawalRecord | null>(null);

  // Hydrate forms when personalSeller loads or changes
  useEffect(() => {
    if (!personalSeller) return;
    setPName(personalSeller.name || '');
    setPSellerId(personalSeller.sellerId || '');
    setPPassword('');
    setPPhone(personalSeller.phone || '');
    setPEmail(personalSeller.email || '');
    setPUpiId(personalSeller.paymentDetails?.upiId || '');
    setPHolder(personalSeller.paymentDetails?.holderName || '');
    setPBank(personalSeller.paymentDetails?.bankName || '');
    setPAccount(personalSeller.paymentDetails?.accountNo || '');
    setPIfsc(personalSeller.paymentDetails?.ifsc || '');

    setStInstalls(String(personalSeller.totalInstalls ?? 0));
    setStSales(String(personalSeller.totalSales ?? 0));
    const computedRev = showcaseSales.reduce((s, r) => s + (Number(r.saleAmount) || 0), 0);
    setStRevenue(
      String(
        typeof personalSeller.showcaseRevenue === 'number'
          ? personalSeller.showcaseRevenue
          : computedRev,
      ),
    );
    setStCommission(String(personalSeller.totalCommission ?? 0));
    setStWithdrawn(String(personalSeller.totalWithdrawn ?? 0));
    const fallbackAvail = Math.max(
      0,
      (personalSeller.totalCommission ?? 0) - (personalSeller.totalWithdrawn ?? 0),
    );
    setStAvailable(
      String(
        typeof personalSeller.showcaseAvailableBalance === 'number'
          ? personalSeller.showcaseAvailableBalance
          : fallbackAvail,
      ),
    );
  }, [personalSeller, showcaseSales.length]);

  const referralUrl = personalSeller
    ? buildSellerReferralUrl(personalSeller.referralCode || personalSeller.sellerId, appConfig.apkDownloadUrl)
    : '';

  const handleCopyReferral = () => {
    if (!referralUrl) return;
    navigator.clipboard
      ?.writeText(referralUrl)
      .then(() => showToast('Referral link copied!', 'success'))
      .catch(() => showToast('Copy failed. Long press to copy.', 'error'));
  };

  const handleCreateOrSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    if (!pName.trim()) {
      setProfileError('Enter a Personal Selling Account Name.');
      return;
    }
    if (!pSellerId.trim()) {
      setProfileError('Enter a Seller ID / Username.');
      return;
    }
    if (!personalSeller && pPassword.trim().length < 4) {
      setProfileError('Enter a password (minimum 4 characters).');
      return;
    }

    setProfileSaving(true);
    try {
      const res = await savePersonalShowcaseSeller({
        existingSellerId: personalSeller?.sellerId,
        sellerId: pSellerId.trim(),
        name: pName.trim(),
        phone: sanitizePhone(pPhone),
        email: pEmail.trim(),
        password: pPassword.trim() || undefined,
        paymentDetails: {
          upiId: pUpiId.trim(),
          holderName: pHolder.trim(),
          bankName: pBank.trim(),
          accountNo: pAccount.trim(),
          ifsc: pIfsc.trim().toUpperCase(),
        },
        ...(personalSeller
          ? {
              totalInstalls: Number(stInstalls) || 0,
              totalSales: Number(stSales) || 0,
              showcaseRevenue: Number(stRevenue) || 0,
              totalCommission: Number(stCommission) || 0,
              totalWithdrawn: Number(stWithdrawn) || 0,
              showcaseAvailableBalance: Number(stAvailable) || 0,
            }
          : {}),
      });
      if (!res.ok) {
        setProfileError(res.error || 'Could not save personal seller account.');
        return;
      }
      setPPassword('');
      setCreateFormOpen(false);
    } finally {
      setProfileSaving(false);
    }
  };

  const handleSaveStats = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personalSeller) return;
    setStatsSaving(true);
    try {
      await savePersonalShowcaseSeller({
        existingSellerId: personalSeller.sellerId,
        sellerId: personalSeller.sellerId,
        name: personalSeller.name,
        phone: personalSeller.phone,
        email: personalSeller.email,
        totalInstalls: Math.max(0, Number(stInstalls) || 0),
        totalSales: Math.max(0, Number(stSales) || 0),
        showcaseRevenue: Math.max(0, Number(stRevenue) || 0),
        totalCommission: Math.max(0, Number(stCommission) || 0),
        totalWithdrawn: Math.max(0, Number(stWithdrawn) || 0),
        showcaseAvailableBalance: Math.max(0, Number(stAvailable) || 0),
      });
    } finally {
      setStatsSaving(false);
    }
  };

  const openAddSale = () => {
    setEditingSale(null);
    setSaleGymName('');
    setSaleOwnerName('');
    setSaleOwnerPhone('');
    setSaleMembersCount('');
    setSalePlanType('Monthly Pro');
    setSaleAmount('499');
    setSaleCommission('100');
    setSaleStatus('paid');
    setSaleDate(getTodayISO());
    setSaleError('');
    setSaleDrawerOpen(true);
  };

  const openEditSale = (sale: SellerSaleRecord) => {
    setEditingSale(sale);
    setSaleGymName(sale.gymName || '');
    setSaleOwnerName(sale.ownerName || '');
    setSaleOwnerPhone(sale.ownerPhone || '');
    setSaleMembersCount(typeof sale.membersCount === 'number' ? String(sale.membersCount) : '');
    setSalePlanType(sale.planType || 'Monthly Pro');
    setSaleAmount(String(sale.saleAmount ?? 0));
    setSaleCommission(String(sale.commissionAmount ?? 0));
    setSaleStatus(sale.status === 'trial' ? 'trial' : 'paid');
    setSaleDate(toDateInput(sale.createdAt));
    setSaleError('');
    setSaleDrawerOpen(true);
  };

  const handleSaveSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personalSeller) return;
    setSaleError('');
    if (!saleGymName.trim()) {
      setSaleError('Enter a Gym Name.');
      return;
    }
    setSaleSaving(true);
    try {
      const res = await saveShowcaseSale({
        id: editingSale?.id,
        sellerId: personalSeller.sellerId,
        gymName: saleGymName.trim(),
        ownerName: saleOwnerName.trim() || undefined,
        ownerPhone: sanitizePhone(saleOwnerPhone) || undefined,
        membersCount: saleMembersCount.trim() ? Math.max(0, Number(saleMembersCount) || 0) : undefined,
        planType: salePlanType.trim() || 'Monthly Pro',
        saleAmount: Math.max(0, Number(saleAmount) || 0),
        commissionAmount: Math.max(0, Number(saleCommission) || 0),
        status: saleStatus,
        date: saleDate || getTodayISO(),
      });
      if (!res.ok) {
        setSaleError(res.error || 'Could not save sales entry.');
        return;
      }
      setSaleDrawerOpen(false);
    } finally {
      setSaleSaving(false);
    }
  };

  const handleGenerateBreakdown = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personalSeller) return;
    setCalcError('');
    const paidGyms = Math.round(Number(calcPaidGyms) || 0);
    const totalRevenue = Math.round(Number(calcRevenue) || 0);
    const totalCommission = Math.round(Number(calcCommission) || 0);
    const rawDownloads = calcDownloads.trim() ? Math.round(Number(calcDownloads) || 0) : undefined;

    if (paidGyms < 1 || paidGyms > 100) {
      setCalcError('Enter between 1 and 100 paid gyms.');
      return;
    }
    if (totalRevenue < 0 || totalCommission < 0) {
      setCalcError('Revenue and commission must be ₹0 or more.');
      return;
    }

    setCalcGenerating(true);
    try {
      const res = await generateShowcaseBreakdown({
        sellerId: personalSeller.sellerId,
        paidGyms,
        totalRevenue,
        totalCommission,
        totalDownloads: rawDownloads,
      });
      if (!res.ok) {
        setCalcError(res.error || 'Could not generate breakdown.');
      }
    } finally {
      setCalcGenerating(false);
    }
  };

  const openAddWd = () => {
    setEditingWd(null);
    setWdDate(getTodayISO());
    setWdAmount('');
    setWdMethod('phonepe');
    setWdDetail(personalSeller?.paymentDetails?.upiId || personalSeller?.phone || '');
    setWdStatus('paid');
    setWdTxnRef('');
    setWdError('');
    setWdDrawerOpen(true);
  };

  const openEditWd = (wd: WithdrawalRecord) => {
    setEditingWd(wd);
    setWdDate(toDateInput(wd.requestedAt || wd.paidAt));
    setWdAmount(String(wd.amount ?? ''));
    setWdMethod(wd.paymentMethod || 'phonepe');
    setWdDetail(getWithdrawalDetailText(wd));
    setWdStatus(wd.status === 'pending' ? 'pending' : 'paid');
    setWdTxnRef(wd.txnRef || '');
    setWdError('');
    setWdDrawerOpen(true);
  };

  const handleSaveWd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personalSeller) return;
    setWdError('');
    const amt = Number(wdAmount) || 0;
    if (amt <= 0) {
      setWdError('Enter a valid withdrawal amount.');
      return;
    }
    setWdSaving(true);
    try {
      const res = await saveShowcaseWithdrawal({
        id: editingWd?.id,
        sellerId: personalSeller.sellerId,
        sellerName: personalSeller.name,
        date: wdDate || getTodayISO(),
        amount: amt,
        paymentMethod: wdMethod,
        upiOrBankDetail: wdDetail.trim(),
        status: wdStatus,
        txnRef: wdTxnRef.trim(),
      });
      if (!res.ok) {
        setWdError(res.error || 'Could not save withdrawal entry.');
        return;
      }
      setWdDrawerOpen(false);
    } finally {
      setWdSaving(false);
    }
  };

  // EMPTY STATE (No Personal Seller Account created yet)
  if (!personalSeller && !createFormOpen) {
    return (
      <div className="max-w-2xl space-y-4">
        <div className="gym-card rounded-2xl p-6 sm:p-8 text-center space-y-4 border border-[#A3E635]/20">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#A3E635]/15 border border-[#A3E635]/30 flex items-center justify-center">
            <Sparkles className="w-7 h-7 text-[#A3E635]" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-extrabold text-white">Personal Seller Account</h2>
            <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
              Create a dedicated showcase seller ID with full control over profile details,
              dashboard numbers, sales history, and withdrawal reports. Always kept separate from
              real business revenue and payouts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateFormOpen(true)}
            className="min-h-[46px] px-5 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            Add Personal Seller Account
          </button>
        </div>
      </div>
    );
  }

  // CREATE FORM STATE
  if (!personalSeller && createFormOpen) {
    return (
      <div className="max-w-2xl space-y-4">
        <form onSubmit={handleCreateOrSaveProfile} className="gym-card rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#A3E635]" />
                Add Personal Seller Account
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Flagged as <span className="font-mono text-zinc-300">isPersonalShowcase</span> so
                real business totals stay untouched.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreateFormOpen(false)}
              className="text-xs font-semibold text-zinc-400 hover:text-white px-2 py-1"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="ps-create-name">
                Personal Selling Account Name *
              </label>
              <input
                id="ps-create-name"
                type="text"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="e.g., IronDesk Official Partner"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="ps-create-id">
                Seller ID / Username *
              </label>
              <input
                id="ps-create-id"
                type="text"
                required
                value={pSellerId}
                onChange={(e) => setPSellerId(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
                placeholder="e.g., FOUNDER01"
                className={`${inputClass} font-mono uppercase`}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="ps-create-pass">
                Password *
              </label>
              <input
                id="ps-create-pass"
                type="password"
                required
                minLength={4}
                value={pPassword}
                onChange={(e) => setPPassword(e.target.value)}
                placeholder="Min 4 characters"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="ps-create-phone">
                Phone Number
              </label>
              <input
                id="ps-create-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={pPhone}
                onChange={(e) => setPPhone(sanitizePhone(e.target.value))}
                placeholder="10-digit mobile"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="ps-create-email">
                Email
              </label>
              <input
                id="ps-create-email"
                type="email"
                value={pEmail}
                onChange={(e) => setPEmail(e.target.value)}
                placeholder="you@example.com"
                className={inputClass}
              />
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-white/8">
              <label className={labelClass} htmlFor="ps-create-upi">
                Payment / UPI Details (Optional)
              </label>
              <input
                id="ps-create-upi"
                type="text"
                value={pUpiId}
                onChange={(e) => setPUpiId(e.target.value)}
                placeholder="e.g., 9876543210@ybl"
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          {profileError && (
            <p className="text-xs text-[#EF4444] font-semibold bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-lg px-3 py-2">
              {profileError}
            </p>
          )}

          <button
            type="submit"
            disabled={profileSaving}
            className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-sm font-extrabold transition-colors disabled:opacity-50"
          >
            {profileSaving ? 'Creating...' : 'Create Personal Seller Account'}
          </button>
        </form>
      </div>
    );
  }

  // MANAGEMENT VIEW (Personal Seller Account exists)
  return (
    <div className="space-y-5 max-w-4xl">
      {/* Top Hero Card + Quick Preview Button */}
      <section className="gym-card rounded-2xl p-5 border border-[#A3E635]/30 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold text-white truncate">
                {personalSeller!.name}
              </h2>
              <span className="px-2 py-0.5 rounded bg-[#A3E635]/15 border border-[#A3E635]/30 text-[#A3E635] text-[10px] font-extrabold uppercase tracking-wider">
                Showcase
              </span>
            </div>
            <p className="text-xs text-zinc-400 font-mono">
              Seller ID: <span className="text-zinc-200 font-bold">{personalSeller!.sellerId}</span>
              {personalSeller!.phone ? ` · +91 ${personalSeller!.phone}` : ''}
              {personalSeller!.email ? ` · ${personalSeller!.email}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => previewSellerDashboard(personalSeller!.sellerId)}
              className="min-h-[44px] px-4 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-xs font-extrabold flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
            >
              <Eye className="w-4 h-4" />
              Preview Seller Dashboard
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 bg-[#0F1115] border border-white/8 rounded-xl p-2.5">
          <div className="flex items-center gap-2 min-w-0 flex-1 px-1">
            <ExternalLink className="w-3.5 h-3.5 text-[#A3E635] shrink-0" />
            <span className="font-mono text-[11px] text-zinc-300 truncate">{referralUrl}</span>
          </div>
          <button
            type="button"
            onClick={handleCopyReferral}
            className="min-h-[34px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Link
          </button>
        </div>

        <p className="text-[11px] text-zinc-400 bg-[#0F1115]/70 border border-white/6 rounded-lg px-3 py-2">
          Showcase stats, sales, and withdrawals edited here are strictly{' '}
          <span className="text-white font-semibold">excluded</span> from real business revenue,
          commission payables, and pending payout totals.
        </p>
      </section>

      {/* Quick Auto-Calculator & Breakdown Generator */}
      <form
        onSubmit={handleGenerateBreakdown}
        className="gym-card rounded-2xl p-5 border border-[#22C55E]/30 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Calculator className="w-4 h-4 text-[#A3E635]" />
              Quick Auto-Calculator
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Enter your target totals — automatically generates realistic Indian gyms mixing
              Monthly (₹499) &amp; Yearly (₹3,999) plans whose sum matches exactly.
            </p>
          </div>
          {showcaseSales.length > 0 && (
            <div className="px-2.5 py-1 rounded-lg bg-[#0F1115] border border-white/8 text-[10px] font-mono text-zinc-300 tabular-nums shrink-0">
              Current Sum: {showcaseSales.filter((s) => s.status !== 'trial').length} gyms ·{' '}
              {formatINR(
                showcaseSales
                  .filter((s) => s.status !== 'trial')
                  .reduce((s, r) => s + (Number(r.saleAmount) || 0), 0),
              )}{' '}
              ·{' '}
              <span className="text-[#22C55E]">
                {formatINR(
                  showcaseSales
                    .filter((s) => s.status !== 'trial')
                    .reduce((s, r) => s + (Number(r.commissionAmount) || 0), 0),
                )}
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className={labelClass} htmlFor="ps-calc-gyms">
              Total Paid Gyms *
            </label>
            <input
              id="ps-calc-gyms"
              type="number"
              min={1}
              max={100}
              required
              value={calcPaidGyms}
              onChange={(e) => setCalcPaidGyms(e.target.value)}
              placeholder="12"
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-calc-rev">
              Total Revenue (₹) *
            </label>
            <input
              id="ps-calc-rev"
              type="number"
              min={0}
              required
              value={calcRevenue}
              onChange={(e) => setCalcRevenue(e.target.value)}
              placeholder="14988"
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-calc-comm">
              Total Commission (₹) *
            </label>
            <input
              id="ps-calc-comm"
              type="number"
              min={0}
              required
              value={calcCommission}
              onChange={(e) => setCalcCommission(e.target.value)}
              placeholder="3000"
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-calc-dl">
              Downloads (Optional)
            </label>
            <input
              id="ps-calc-dl"
              type="number"
              min={0}
              value={calcDownloads}
              onChange={(e) => setCalcDownloads(e.target.value)}
              placeholder="Auto (4×–6×)"
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
        </div>

        {calcError && (
          <p className="text-xs text-[#EF4444] font-semibold bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-lg px-3 py-2">
            {calcError}
          </p>
        )}

        <button
          type="submit"
          disabled={calcGenerating}
          className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          <Wand2 className="w-4 h-4" />
          {calcGenerating ? 'Generating...' : 'Generate Realistic Breakdown'}
        </button>
      </form>

      {/* Editable Showcase Stats */}
      <form onSubmit={handleSaveStats} className="gym-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <BadgeIndianRupee className="w-4 h-4 text-[#22C55E]" />
              Editable Showcase Numbers
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              These exact values appear inside the Seller Portal KPI cards and balance summary.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelClass} htmlFor="ps-st-installs">
              Downloads / Installs
            </label>
            <input
              id="ps-st-installs"
              type="number"
              min={0}
              value={stInstalls}
              onChange={(e) => setStInstalls(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-st-sales">
              Total Paid Sales
            </label>
            <input
              id="ps-st-sales"
              type="number"
              min={0}
              value={stSales}
              onChange={(e) => setStSales(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-st-rev">
              Revenue Generated (₹)
            </label>
            <input
              id="ps-st-rev"
              type="number"
              min={0}
              value={stRevenue}
              onChange={(e) => setStRevenue(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-st-comm">
              Total Commission (₹)
            </label>
            <input
              id="ps-st-comm"
              type="number"
              min={0}
              value={stCommission}
              onChange={(e) => setStCommission(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-st-wd">
              Total Withdrawn (₹)
            </label>
            <input
              id="ps-st-wd"
              type="number"
              min={0}
              value={stWithdrawn}
              onChange={(e) => setStWithdrawn(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-st-avail">
              Available Balance (₹)
            </label>
            <input
              id="ps-st-avail"
              type="number"
              min={0}
              value={stAvailable}
              onChange={(e) => setStAvailable(e.target.value)}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={statsSaving}
          className="min-h-[44px] px-5 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-xs font-extrabold transition-colors disabled:opacity-50"
        >
          {statsSaving ? 'Saving...' : 'Save Showcase Numbers'}
        </button>
      </form>

      {/* Sales History Entries Manager */}
      <section className="gym-card rounded-2xl p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#A3E635]" />
              Sales History ({showcaseSales.length})
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Sample sales rows shown inside this seller&apos;s Sales History tab.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddSale}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-xs font-extrabold flex items-center gap-1.5 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Sale
          </button>
        </div>

        {showcaseSales.length === 0 ? (
          <p className="text-xs text-zinc-500 py-3">
            No sales entries yet. Add sample entries to showcase inside the Seller Portal.
          </p>
        ) : (
          <div className="divide-y divide-white/8">
            {showcaseSales.map((sale) => {
              const isTrial = sale.status === 'trial';
              return (
                <div
                  key={sale.id}
                  className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-white truncate">{sale.gymName}</p>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border ${
                          isTrial
                            ? 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                            : 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                        }`}
                      >
                        {isTrial ? 'Trial' : 'Paid'}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400">
                      {sale.ownerName ? `${sale.ownerName} · ` : ''}
                      {sale.ownerPhone ? `+91 ${sale.ownerPhone} · ` : ''}
                      {typeof sale.membersCount === 'number' ? `${sale.membersCount} members · ` : ''}
                      {sale.planType} · <span className="font-mono">{formatShortDate(sale.createdAt)}</span>
                    </p>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-4">
                    <div className="flex items-center gap-3 font-mono tabular-nums text-xs">
                      <span className="text-zinc-200 font-bold">{formatINR(sale.saleAmount)}</span>
                      <span className="text-[#22C55E] font-extrabold">
                        +{formatINR(sale.commissionAmount)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditSale(sale)}
                        aria-label="Edit sale"
                        className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/15 text-zinc-200 flex items-center justify-center"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteSaleTarget(sale)}
                        aria-label="Delete sale"
                        className="w-8 h-8 rounded-lg bg-[#EF4444]/10 hover:bg-[#EF4444]/20 text-[#EF4444] flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Withdrawal History Entries Manager */}
      <section className="gym-card rounded-2xl p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#F59E0B]" />
              Withdrawal History ({showcaseWithdrawals.length})
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Withdrawal report entries displayed inside this seller&apos;s Payouts tab.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddWd}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-xs font-extrabold flex items-center gap-1.5 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Withdrawal
          </button>
        </div>

        {showcaseWithdrawals.length === 0 ? (
          <p className="text-xs text-zinc-500 py-3">
            No withdrawal entries yet. Add Paid or Pending rows for your showcase report.
          </p>
        ) : (
          <div className="divide-y divide-white/8">
            {showcaseWithdrawals.map((wd) => {
              const isPaid = wd.status === 'paid';
              return (
                <div
                  key={wd.id}
                  className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-extrabold text-white tabular-nums">
                        {formatINR(wd.amount)}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-white/8 text-zinc-300 text-[10px] font-semibold">
                        {wd.paymentMethod ? METHOD_LABEL[wd.paymentMethod] : 'UPI'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border ${
                          isPaid
                            ? 'bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/30'
                            : 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30'
                        }`}
                      >
                        {isPaid ? <CheckCircle2 className="w-2.5 h-2.5" /> : <Clock className="w-2.5 h-2.5" />}
                        {wd.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {getWithdrawalDetailText(wd)} ·{' '}
                      <span className="font-mono">{formatShortDate(wd.requestedAt)}</span>
                      {wd.txnRef ? (
                        <span className="font-mono text-[#22C55E]"> · UTR: {wd.txnRef}</span>
                      ) : null}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => openEditWd(wd)}
                      aria-label="Edit withdrawal"
                      className="w-8 h-8 rounded-lg bg-white/8 hover:bg-white/15 text-zinc-200 flex items-center justify-center"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteWdTarget(wd)}
                      aria-label="Delete withdrawal"
                      className="w-8 h-8 rounded-lg bg-[#EF4444]/10 hover:bg-[#EF4444]/20 text-[#EF4444] flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Profile & Payment Info Editor */}
      <form onSubmit={handleCreateOrSaveProfile} className="gym-card rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-extrabold text-white">Profile &amp; Payment Details</h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Update login credentials, referral Seller ID, phone, email, and UPI/Bank details.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor="ps-edit-name">
              Personal Selling Account Name *
            </label>
            <input
              id="ps-edit-name"
              type="text"
              required
              value={pName}
              onChange={(e) => setPName(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-edit-id">
              Seller ID / Username *
            </label>
            <input
              id="ps-edit-id"
              type="text"
              required
              value={pSellerId}
              onChange={(e) => setPSellerId(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))}
              className={`${inputClass} font-mono uppercase`}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-edit-pass">
              New Password (blank keeps current)
            </label>
            <input
              id="ps-edit-pass"
              type="password"
              value={pPassword}
              onChange={(e) => setPPassword(e.target.value)}
              placeholder="Leave blank to keep unchanged"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-edit-phone">
              Phone
            </label>
            <input
              id="ps-edit-phone"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={pPhone}
              onChange={(e) => setPPhone(sanitizePhone(e.target.value))}
              className={`${inputClass} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-edit-email">
              Email
            </label>
            <input
              id="ps-edit-email"
              type="email"
              value={pEmail}
              onChange={(e) => setPEmail(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-edit-upi">
              UPI ID
            </label>
            <input
              id="ps-edit-upi"
              type="text"
              value={pUpiId}
              onChange={(e) => setPUpiId(e.target.value)}
              placeholder="name@ybl"
              className={`${inputClass} font-mono`}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-edit-holder">
              Account Holder Name
            </label>
            <input
              id="ps-edit-holder"
              type="text"
              value={pHolder}
              onChange={(e) => setPHolder(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-edit-bank">
              Bank Name
            </label>
            <input
              id="ps-edit-bank"
              type="text"
              value={pBank}
              onChange={(e) => setPBank(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-edit-ac">
              Account Number
            </label>
            <input
              id="ps-edit-ac"
              type="text"
              value={pAccount}
              onChange={(e) => setPAccount(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor="ps-edit-ifsc">
              IFSC Code
            </label>
            <input
              id="ps-edit-ifsc"
              type="text"
              value={pIfsc}
              onChange={(e) => setPIfsc(e.target.value.toUpperCase())}
              className={`${inputClass} font-mono uppercase`}
            />
          </div>
        </div>

        {profileError && (
          <p className="text-xs text-[#EF4444] font-semibold bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-lg px-3 py-2">
            {profileError}
          </p>
        )}

        <button
          type="submit"
          disabled={profileSaving}
          className="min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-extrabold transition-colors disabled:opacity-50"
        >
          {profileSaving ? 'Saving...' : 'Save Profile & Payment Info'}
        </button>
      </form>

      {/* ADD / EDIT SALE DRAWER */}
      <Drawer
        open={saleDrawerOpen}
        onClose={() => setSaleDrawerOpen(false)}
        title={editingSale ? 'Edit Sales Entry' : 'Add Sales Entry'}
      >
        <form onSubmit={handleSaveSale} className="space-y-3.5">
          <div>
            <label className={labelClass} htmlFor="ps-sale-gym">
              Gym Name *
            </label>
            <input
              id="ps-sale-gym"
              type="text"
              required
              value={saleGymName}
              onChange={(e) => setSaleGymName(e.target.value)}
              placeholder="e.g., PowerFit Gym"
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelClass} htmlFor="ps-sale-owner">
                Owner Name
              </label>
              <input
                id="ps-sale-owner"
                type="text"
                value={saleOwnerName}
                onChange={(e) => setSaleOwnerName(e.target.value)}
                placeholder="Vikram Singh"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="ps-sale-phone">
                Owner Phone
              </label>
              <input
                id="ps-sale-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={saleOwnerPhone}
                onChange={(e) => setSaleOwnerPhone(sanitizePhone(e.target.value))}
                placeholder="9876543210"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="ps-sale-members">
                Gym Members
              </label>
              <input
                id="ps-sale-members"
                type="number"
                min={0}
                value={saleMembersCount}
                onChange={(e) => setSaleMembersCount(e.target.value)}
                placeholder="120"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="ps-sale-plan">
                Plan Type
              </label>
              <input
                id="ps-sale-plan"
                type="text"
                value={salePlanType}
                onChange={(e) => setSalePlanType(e.target.value)}
                placeholder="Monthly Pro"
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="ps-sale-status">
                Status
              </label>
              <select
                id="ps-sale-status"
                value={saleStatus}
                onChange={(e) => setSaleStatus(e.target.value === 'trial' ? 'trial' : 'paid')}
                className={inputClass}
              >
                <option value="paid">Paid</option>
                <option value="trial">Trial</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="ps-sale-amt">
                Sale Amount (₹)
              </label>
              <input
                id="ps-sale-amt"
                type="number"
                min={0}
                value={saleAmount}
                onChange={(e) => setSaleAmount(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="ps-sale-comm">
                Commission Earned (₹)
              </label>
              <input
                id="ps-sale-comm"
                type="number"
                min={0}
                value={saleCommission}
                onChange={(e) => setSaleCommission(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>
          <div>
            <label className={labelClass} htmlFor="ps-sale-date">
              Date
            </label>
            <input
              id="ps-sale-date"
              type="date"
              value={saleDate}
              onChange={(e) => setSaleDate(e.target.value)}
              className={`${inputClass} font-mono`}
            />
          </div>
          {saleError && (
            <p className="text-xs text-[#EF4444] font-semibold bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-lg px-3 py-2">
              {saleError}
            </p>
          )}
          <button
            type="submit"
            disabled={saleSaving}
            className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-sm font-extrabold disabled:opacity-50"
          >
            {saleSaving ? 'Saving...' : editingSale ? 'Update Sale' : 'Add Sale'}
          </button>
        </form>
      </Drawer>

      {/* ADD / EDIT WITHDRAWAL DRAWER */}
      <Drawer
        open={wdDrawerOpen}
        onClose={() => setWdDrawerOpen(false)}
        title={editingWd ? 'Edit Withdrawal Entry' : 'Add Withdrawal Entry'}
      >
        <form onSubmit={handleSaveWd} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="ps-wd-date">
                Date
              </label>
              <input
                id="ps-wd-date"
                type="date"
                value={wdDate}
                onChange={(e) => setWdDate(e.target.value)}
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="ps-wd-amt">
                Amount (₹) *
              </label>
              <input
                id="ps-wd-amt"
                type="number"
                min={1}
                required
                value={wdAmount}
                onChange={(e) => setWdAmount(e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className={labelClass}>Method</span>
            <div className="grid grid-cols-4 gap-1.5">
              {METHOD_OPTIONS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setWdMethod(m.key)}
                  className={`min-h-[38px] rounded-lg text-xs font-bold border transition-colors ${
                    wdMethod === m.key
                      ? 'bg-[#A3E635] border-[#A3E635] text-[#0B0D11]'
                      : 'bg-[#0F1115] border-[#252A35] text-zinc-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="ps-wd-detail">
              UPI ID / Bank Account Detail
            </label>
            <input
              id="ps-wd-detail"
              type="text"
              value={wdDetail}
              onChange={(e) => setWdDetail(e.target.value)}
              placeholder={wdMethod === 'bank' ? 'HDFC A/C 1234... (HDFC0001234)' : '9876543210@ybl'}
              className={`${inputClass} font-mono`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass} htmlFor="ps-wd-status">
                Status
              </label>
              <select
                id="ps-wd-status"
                value={wdStatus}
                onChange={(e) => setWdStatus(e.target.value === 'pending' ? 'pending' : 'paid')}
                className={inputClass}
              >
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor="ps-wd-utr">
                UTR Ref #
              </label>
              <input
                id="ps-wd-utr"
                type="text"
                value={wdTxnRef}
                onChange={(e) => setWdTxnRef(e.target.value)}
                placeholder="412345678901"
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          {wdError && (
            <p className="text-xs text-[#EF4444] font-semibold bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-lg px-3 py-2">
              {wdError}
            </p>
          )}

          <button
            type="submit"
            disabled={wdSaving}
            className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] text-sm font-extrabold disabled:opacity-50"
          >
            {wdSaving ? 'Saving...' : editingWd ? 'Update Withdrawal' : 'Add Withdrawal'}
          </button>
        </form>
      </Drawer>

      {/* Delete Confirmations */}
      <ConfirmDeleteDrawer
        open={Boolean(deleteSaleTarget)}
        title="Delete Sales Entry?"
        targetName={deleteSaleTarget?.gymName || 'Sales entry'}
        description={
          deleteSaleTarget
            ? `Remove "${deleteSaleTarget.gymName}" (${formatINR(deleteSaleTarget.saleAmount)}) from this showcase seller's history?`
            : ''
        }
        onClose={() => setDeleteSaleTarget(null)}
        onConfirm={async () => {
          if (!deleteSaleTarget) return;
          await deleteShowcaseSale(deleteSaleTarget.id);
          setDeleteSaleTarget(null);
        }}
      />

      <ConfirmDeleteDrawer
        open={Boolean(deleteWdTarget)}
        title="Delete Withdrawal Entry?"
        targetName={deleteWdTarget ? `${formatINR(deleteWdTarget.amount)} (${deleteWdTarget.status})` : 'Withdrawal entry'}
        description={
          deleteWdTarget
            ? `Remove the ${formatINR(deleteWdTarget.amount)} ${deleteWdTarget.status} entry from this showcase seller's report?`
            : ''
        }
        onClose={() => setDeleteWdTarget(null)}
        onConfirm={async () => {
          if (!deleteWdTarget) return;
          await deleteShowcaseWithdrawal(deleteWdTarget.id);
          setDeleteWdTarget(null);
        }}
      />
    </div>
  );
}
