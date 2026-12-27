import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  IndianRupee,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useGym } from '../contexts/GymContext';
import {
  SCHEMA_LIMITS,
  type Member,
  type MemberFilter,
  type MemberGender,
  type MembershipPlan,
  type Payment,
  type PaymentMode,
} from '../types';
import {
  computeExpiryDate,
  formatDurationLabel,
  formatINR,
  formatShortDate,
  getMemberHealth,
  getMemberPending,
  getTodayISO,
  isValidIndianPhone,
  sanitizePhone,
} from '../lib/utils';
import { ConfirmDeleteDrawer, Drawer, FullPageProfile, inputClass, labelClass } from './ui/Primitives';

const PAY_MODES: PaymentMode[] = ['UPI', 'Cash', 'Card'];

const FEMALE_HINT_NAMES = new Set([
  'priya',
  'sneha',
  'meera',
  'tanvi',
  'pooja',
  'ritika',
  'ananya',
  'nisha',
  'neha',
  'aarti',
  'kavya',
  'divya',
  'shreya',
  'simran',
  'kiran',
  'anjali',
  'swati',
  'isha',
  'riya',
  'nikita',
  'aditi',
  'sakshi',
  'mansi',
  'komal',
  'payal',
  'radha',
  'sapna',
  'sonali',
  'deepika',
  'shruti',
]);

function resolveMemberGender(member: Pick<Member, 'name' | 'gender'>): MemberGender {
  if (member.gender === 'female' || member.gender === 'male') {
    return member.gender;
  }
  const firstWord = member.name.trim().toLowerCase().split(/\s+/)[0] || '';
  return FEMALE_HINT_NAMES.has(firstWord) ? 'female' : 'male';
}

function MemberAvatar({
  gender,
  size = 44,
}: {
  gender: MemberGender;
  size?: number;
}) {
  const isFemale = gender === 'female';
  return (
    <div
      style={{ width: size, height: size }}
      className={`rounded-full shrink-0 flex items-center justify-center overflow-hidden border ${
        isFemale
          ? 'bg-[#2B1F2E] border-[#F472B6]/30 text-[#F9A8D4]'
          : 'bg-[#1D2736] border-[#38BDF8]/30 text-[#93C5FD]'
      }`}
      aria-hidden="true"
    >
      {isFemale ? (
        <svg viewBox="0 0 40 40" className="w-full h-full">
          <path
            d="M11.5 18.5c0-6.2 3.8-10.2 8.5-10.2s8.5 4 8.5 10.2v4.5c0 1.3-.9 2.4-2.1 2.6-.7-2.6-2.9-4.6-6.4-4.6s-5.7 2-6.4 4.6c-1.2-.2-2.1-1.3-2.1-2.6v-4.5z"
            fill="currentColor"
            opacity="0.4"
          />
          <circle cx="20" cy="17.2" r="5.5" fill="currentColor" />
          <path
            d="M10.5 34.5c.8-5.4 4.8-8.6 9.5-8.6s8.7 3.2 9.5 8.6"
            fill="currentColor"
          />
        </svg>
      ) : (
        <svg viewBox="0 0 40 40" className="w-full h-full">
          <circle cx="20" cy="16.5" r="6" fill="currentColor" />
          <path
            d="M9.5 34.5c1-5.8 5.2-9 10.5-9s9.5 3.2 10.5 9"
            fill="currentColor"
          />
        </svg>
      )}
    </div>
  );
}

export interface MemberPrefill {
  name: string;
  phone: string;
  notes: string;
  fromLeadId?: string;
}

interface MembersViewProps {
  initialFilter: MemberFilter;
  addMemberTrigger: number;
  onConsumeAddMemberTrigger: () => void;
  resetDrawersTrigger: number;
  prefill: MemberPrefill | null;
  onClearPrefill: () => void;
  onLeadConverted: (leadId: string) => Promise<void>;
  onOpenReceipt: (payment: Payment) => void;
  onOpenFeeReminder: (member: Member) => void;
  onOpenJoiningNotice: (member: Member, payment?: Payment | null, isNewJoin?: boolean) => void;
}

export function MembersView({
  initialFilter,
  addMemberTrigger,
  onConsumeAddMemberTrigger,
  resetDrawersTrigger,
  prefill,
  onClearPrefill,
  onLeadConverted,
  onOpenReceipt,
  onOpenFeeReminder,
  onOpenJoiningNotice,
}: MembersViewProps) {
  const {
    members,
    payments,
    membershipPlans,
    saveMember,
    deleteMember,
    recordPayment,
    showToast,
  } = useGym();

  const [filter, setFilter] = useState<MemberFilter>(initialFilter);
  const [planFilter, setPlanFilter] = useState<string>('All');
  const [search, setSearch] = useState('');

  const defaultPlan = membershipPlans[0] ?? {
    name: 'Monthly',
    durationDays: 30,
    price: 1500,
  };

  // Full Member Profile Page
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);

  // Add / Edit Member Drawer state
  const [memberDrawerOpen, setMemberDrawerOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<MemberGender>('male');
  const [plan, setPlan] = useState<MembershipPlan>(defaultPlan.name);
  const [totalFee, setTotalFee] = useState(String(defaultPlan.price));
  const [amountPaid, setAmountPaid] = useState(String(defaultPlan.price));
  const [startDate, setStartDate] = useState(getTodayISO());
  const [expiryDate, setExpiryDate] = useState(
    computeExpiryDate(getTodayISO(), defaultPlan.name, defaultPlan.durationDays),
  );
  const [payMode, setPayMode] = useState<PaymentMode>('UPI');
  const [notes, setNotes] = useState('');
  const [sendJoiningAfterSave, setSendJoiningAfterSave] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pendingLeadId, setPendingLeadId] = useState<string | undefined>(undefined);

  // Record Payment Drawer state
  const [payTarget, setPayTarget] = useState<Member | null>(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMode, setCollectMode] = useState<PaymentMode>('UPI');
  const [collecting, setCollecting] = useState(false);

  const findPlanByName = (planName: string) =>
    membershipPlans.find((p) => p.name.trim().toLowerCase() === planName.trim().toLowerCase());

  const lastResetRef = useRef(resetDrawersTrigger);

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  useEffect(() => {
    if (resetDrawersTrigger !== lastResetRef.current) {
      lastResetRef.current = resetDrawersTrigger;
      setMemberDrawerOpen(false);
      setEditingMember(null);
      setPendingLeadId(undefined);
      setPayTarget(null);
      setSelectedMember(null);
      setDeleteTarget(null);
    }
  }, [resetDrawersTrigger]);

  useEffect(() => {
    if (addMemberTrigger > 0) {
      openAddDrawer();
      onConsumeAddMemberTrigger();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addMemberTrigger]);

  useEffect(() => {
    if (prefill) {
      const initial = membershipPlans[0] ?? {
        name: 'Monthly',
        durationDays: 30,
        price: 1500,
      };
      setEditingMember(null);
      setName(prefill.name);
      setPhone(sanitizePhone(prefill.phone));
      setGender(resolveMemberGender({ name: prefill.name }));
      setPlan(initial.name);
      setTotalFee(String(initial.price));
      setAmountPaid(String(initial.price));
      const today = getTodayISO();
      setStartDate(today);
      setExpiryDate(computeExpiryDate(today, initial.name, initial.durationDays));
      setPayMode('UPI');
      setNotes(prefill.notes);
      setSendJoiningAfterSave(true);
      setPendingLeadId(prefill.fromLeadId);
      setMemberDrawerOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefill]);

  const liveSelectedMember = useMemo(
    () => (selectedMember ? members.find((m) => m.id === selectedMember.id) || null : null),
    [members, selectedMember],
  );

  const openAddDrawer = () => {
    const initial = membershipPlans[0] ?? {
      name: 'Monthly',
      durationDays: 30,
      price: 1500,
    };
    setEditingMember(null);
    setName('');
    setPhone('');
    setGender('male');
    setPlan(initial.name);
    setTotalFee(String(initial.price));
    setAmountPaid(String(initial.price));
    const today = getTodayISO();
    setStartDate(today);
    setExpiryDate(computeExpiryDate(today, initial.name, initial.durationDays));
    setPayMode('UPI');
    setNotes('');
    setSendJoiningAfterSave(true);
    setPendingLeadId(undefined);
    setMemberDrawerOpen(true);
  };

  const openEditDrawer = (m: Member) => {
    setEditingMember(m);
    setName(m.name);
    setPhone(m.phone);
    setGender(resolveMemberGender(m));
    setPlan(m.plan);
    setTotalFee(String(m.totalFee));
    setAmountPaid(String(m.amountPaid));
    setStartDate(m.startDate);
    setExpiryDate(m.expiryDate);
    setNotes(m.notes);
    setPendingLeadId(undefined);
    setMemberDrawerOpen(true);
  };

  const handleSelectPlan = (nextPlanName: string, durationDays?: number, price?: number) => {
    setPlan(nextPlanName);
    if (typeof price === 'number') {
      setTotalFee(String(price));
      if (!editingMember) {
        setAmountPaid(String(price));
      }
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      setExpiryDate(computeExpiryDate(startDate, nextPlanName, durationDays));
    }
  };

  const handleStartDateChange = (nextStart: string) => {
    setStartDate(nextStart);
    if (/^\d{4}-\d{2}-\d{2}$/.test(nextStart)) {
      const matched = findPlanByName(plan);
      setExpiryDate(computeExpiryDate(nextStart, plan, matched?.durationDays));
    }
  };

  const handleSubmitMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = sanitizePhone(phone);
    if (!name.trim()) {
      showToast('Please enter member name.', 'warning');
      return;
    }
    if (!isValidIndianPhone(cleanPhone)) {
      showToast('Enter a valid 10-digit Indian phone number.', 'warning');
      return;
    }
    const feeNum = Math.max(0, Number(totalFee) || 0);
    const paidNum = Math.max(0, Number(amountPaid) || 0);
    if (paidNum > 1000000 || feeNum > 1000000) {
      showToast('Fee amount is too high.', 'warning');
      return;
    }

    setSaving(true);
    try {
      const result = await saveMember(
        {
          name: name.trim().slice(0, SCHEMA_LIMITS.NAME_MAX),
          phone: cleanPhone,
          gender,
          plan: plan.trim().slice(0, SCHEMA_LIMITS.PLAN_NAME_MAX) || 'Monthly',
          totalFee: feeNum,
          amountPaid: paidNum,
          startDate,
          expiryDate,
          notes: notes.trim().slice(0, SCHEMA_LIMITS.NOTES_MAX),
        },
        editingMember?.id,
        payMode,
      );
      if (pendingLeadId) {
        await onLeadConverted(pendingLeadId);
        setPendingLeadId(undefined);
        onClearPrefill();
      }
      setMemberDrawerOpen(false);
      if (!editingMember && sendJoiningAfterSave) {
        onOpenJoiningNotice(result.member, result.payment || null, true);
      } else if (result.payment) {
        onOpenReceipt(result.payment);
      }
    } catch {
      // Exact Firestore error is already shown visibly by GymContext toast; keep drawer open
    } finally {
      setSaving(false);
    }
  };

  const openCollectDrawer = (m: Member) => {
    setPayTarget(m);
    const pending = getMemberPending(m);
    setCollectAmount(pending > 0 ? String(pending) : String(m.totalFee));
    setCollectMode('UPI');
  };

  const handleCollectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    const amt = Math.round(Number(collectAmount) || 0);
    if (amt <= 0) {
      showToast('Enter an amount greater than ₹0.', 'warning');
      return;
    }
    setCollecting(true);
    try {
      const receipt = await recordPayment(payTarget, amt, collectMode);
      setPayTarget(null);
      onOpenReceipt(receipt);
    } catch {
      // Exact Firestore error is already shown visibly by GymContext toast; keep drawer open
    } finally {
      setCollecting(false);
    }
  };

  const planBreakdown = useMemo(() => {
    const countsByPlan = new Map<string, number>();
    membershipPlans.forEach((p) => {
      countsByPlan.set(p.name, 0);
    });
    members.forEach((m) => {
      const existingKey = Array.from(countsByPlan.keys()).find(
        (k) => k.trim().toLowerCase() === m.plan.trim().toLowerCase(),
      );
      if (existingKey) {
        countsByPlan.set(existingKey, (countsByPlan.get(existingKey) || 0) + 1);
      } else {
        countsByPlan.set(m.plan, (countsByPlan.get(m.plan) || 0) + 1);
      }
    });
    return Array.from(countsByPlan.entries()).map(([planName, count]) => ({
      name: planName,
      count,
    }));
  }, [membershipPlans, members]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members
      .filter((m) => {
        if (q && !m.name.toLowerCase().includes(q) && !m.phone.includes(q) && !m.plan.toLowerCase().includes(q)) {
          return false;
        }
        if (planFilter !== 'All' && m.plan.trim().toLowerCase() !== planFilter.trim().toLowerCase()) {
          return false;
        }
        const h = getMemberHealth(m);
        if (filter === 'active') return h.daysLeft >= 0;
        if (filter === 'expiring') return h.daysLeft >= 0 && h.daysLeft <= 3;
        if (filter === 'expired') return h.daysLeft < 0;
        if (filter === 'overdue') return h.pending > 0;
        return true;
      })
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  }, [filter, members, planFilter, search]);

  const counts = useMemo(() => {
    let active = 0;
    let expiring = 0;
    let expired = 0;
    let overdue = 0;
    members.forEach((m) => {
      const h = getMemberHealth(m);
      if (h.daysLeft >= 0) active += 1;
      if (h.daysLeft >= 0 && h.daysLeft <= 3) expiring += 1;
      if (h.daysLeft < 0) expired += 1;
      if (h.pending > 0) overdue += 1;
    });
    return { all: members.length, active, expiring, expired, overdue };
  }, [members]);

  const hasActiveFilters = filter !== 'all' || planFilter !== 'All' || search.trim().length > 0;

  const getMemberPayments = (memberId: string): Payment[] =>
    payments
      .filter((p) => p.memberId === memberId)
      .sort((a, b) => (b.date + b.receiptNo).localeCompare(a.date + a.receiptNo));

  const getLatestPayment = (memberId: string): Payment | undefined =>
    getMemberPayments(memberId)[0];

  const filterChips: { key: MemberFilter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'active', label: 'Active', count: counts.active },
    { key: 'expiring', label: 'Expiring', count: counts.expiring },
    { key: 'expired', label: 'Expired', count: counts.expired },
    { key: 'overdue', label: 'Due', count: counts.overdue },
  ];

  const feeNumeric = Math.max(0, Number(totalFee) || 0);
  const paidNumeric = Math.max(0, Number(amountPaid) || 0);
  const pendingPreview = Math.max(0, feeNumeric - paidNumeric);
  const activeMatchedPlan = findPlanByName(plan);

  return (
    <div className="space-y-3.5">
      {/* Search + Add Row */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search member name or phone"
            className="w-full min-h-[46px] rounded-xl gym-card pl-10 pr-9 text-sm text-[#F4F5F7] placeholder:text-zinc-500 focus:outline-none focus:border-[#A3E635]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="w-7 h-7 rounded-lg text-zinc-400 hover:text-zinc-100 absolute right-2 top-1/2 -translate-y-1/2 flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={openAddDrawer}
          className="min-h-[46px] px-4 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] active:scale-[0.98] text-[#0F1115] font-bold text-sm flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all"
        >
          <Plus className="w-4 h-4" />
          Add
        </button>
      </div>

      {/* Single Clean Filter Row: Status Tabs + Compact Plan Dropdown */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="flex-1 grid grid-cols-5 gap-1 bg-[#181B22] border border-[#252A35] p-1 rounded-xl">
          {filterChips.map((chip) => {
            const active = filter === chip.key;
            const isExpiredAlert = chip.key === 'expired' && chip.count > 0 && !active;
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setFilter(chip.key)}
                className={`min-h-[38px] px-1 rounded-lg text-[10px] sm:text-xs font-semibold flex flex-col sm:flex-row items-center justify-center sm:gap-1 leading-tight whitespace-nowrap tabular-nums transition-colors ${
                  active
                    ? chip.key === 'expired'
                      ? 'bg-[#EF4444] text-white font-bold'
                      : 'bg-[#A3E635] text-[#0F1115] font-bold'
                    : isExpiredAlert
                      ? 'text-[#EF4444] hover:bg-[#EF4444]/10'
                      : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <span>{chip.label}</span>
                <span className={active ? 'opacity-85' : isExpiredAlert ? 'text-[#EF4444] font-bold' : 'text-zinc-500'}>
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>

        {planBreakdown.length > 0 && (
          <div className="relative sm:w-48 shrink-0">
            <select
              aria-label="Filter by membership plan"
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
              className="w-full min-h-[44px] appearance-none rounded-xl bg-[#181B22] border border-[#252A35] pl-3.5 pr-9 text-xs font-semibold text-zinc-200 focus:outline-none focus:border-[#A3E635]"
            >
              <option value="All">All Plans ({members.length})</option>
              {planBreakdown.map((pb) => (
                <option key={pb.name} value={pb.name}>
                  {pb.name} ({pb.count})
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-zinc-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
          </div>
        )}
      </div>

      {/* Subtle Reset Row (only when filtered) */}
      {hasActiveFilters && members.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-0.5 text-xs text-zinc-400 tabular-nums">
          <p>
            Showing <span className="font-semibold text-zinc-200">{filteredMembers.length}</span> of{' '}
            {members.length}
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setPlanFilter('All');
              setSearch('');
            }}
            className="text-[#A3E635] font-semibold hover:underline"
          >
            Reset
          </button>
        </div>
      )}

      {/* Ultra-Simple Avatar + Name Member List */}
      {filteredMembers.length === 0 ? (
        <div className="gym-card rounded-2xl p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-[#252A35] text-zinc-400 mx-auto flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-[#F4F5F7]">
            {members.length === 0 ? 'No members yet' : 'No matching members'}
          </p>
          <p className="text-xs text-zinc-400 max-w-xs mx-auto">
            {members.length === 0
              ? 'Add your first member to get started.'
              : 'Try clearing your search or switching the filter above.'}
          </p>
          {members.length === 0 && (
            <button
              type="button"
              onClick={openAddDrawer}
              className="min-h-[44px] px-5 rounded-xl bg-[#A3E635] text-[#0F1115] text-sm font-bold hover:bg-[#b5ee52] transition-colors"
            >
              + Add Your First Member
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {filteredMembers.map((m) => {
            const h = getMemberHealth(m);
            const memberGender = resolveMemberGender(m);
            // Show Remind button when expired OR expiring within 3 days
            const showReminder = h.daysLeft <= 3;
            const expiryText =
              h.daysLeft < 0
                ? `Expired (${Math.abs(h.daysLeft)}d ago)`
                : h.daysLeft === 0
                  ? 'Expires today'
                  : h.daysLeft === 1
                    ? 'Expires in 1 day'
                    : `Expires in ${h.daysLeft} days`;

            return (
              <div
                key={m.id}
                className="gym-card rounded-2xl px-3.5 py-3 flex items-center gap-3 transition-colors hover:border-[#3A4252]"
              >
                {/* Clicking avatar or name opens full profile */}
                <button
                  type="button"
                  onClick={() => setSelectedMember(m)}
                  className="flex-1 min-w-0 flex items-center gap-3.5 text-left active:opacity-80"
                >
                  <MemberAvatar gender={memberGender} size={46} />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[15px] font-bold text-[#F4F5F7] truncate">{m.name}</h3>
                    {(showReminder || h.pending > 0) && (
                      <p className="text-xs font-semibold mt-0.5 tabular-nums truncate">
                        {showReminder && (
                          <span className={h.daysLeft < 0 ? 'text-[#EF4444]' : 'text-[#F59E0B]'}>
                            {expiryText}
                          </span>
                        )}
                        {showReminder && h.pending > 0 && (
                          <span className="text-zinc-500 mx-1.5">·</span>
                        )}
                        {h.pending > 0 && (
                          <span className="font-mono text-[#F59E0B]">
                            Due {formatINR(h.pending)}
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                </button>

                {/* Remind button ONLY appears when expired or <= 2 days left */}
                {showReminder ? (
                  <button
                    type="button"
                    onClick={() => onOpenFeeReminder(m)}
                    aria-label={`Send fee reminder to ${m.name}`}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors ${
                      h.daysLeft < 0
                        ? 'bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444] border border-[#EF4444]/30'
                        : 'bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 text-[#F59E0B] border border-[#F59E0B]/30'
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Remind
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedMember(m)}
                    aria-label={`Open ${m.name} profile`}
                    className="min-h-[38px] min-w-[36px] rounded-xl text-zinc-500 hover:text-zinc-200 flex items-center justify-center shrink-0 transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Full Member Profile Page (opens on tapping any member) */}
      <FullPageProfile
        open={Boolean(liveSelectedMember)}
        onClose={() => setSelectedMember(null)}
        title={liveSelectedMember?.name || 'Member Profile'}
        subtitle={liveSelectedMember ? `+91 ${liveSelectedMember.phone}` : ''}
        headerRight={
          liveSelectedMember && (
            <>
              <a
                href={`tel:+91${liveSelectedMember.phone}`}
                aria-label="Call member"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-white/6 border border-white/10 text-[#A3E635] flex items-center justify-center"
              >
                <Phone className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => openEditDrawer(liveSelectedMember)}
                aria-label="Edit member"
                className="min-w-[40px] min-h-[40px] rounded-xl bg-white/6 border border-white/10 text-zinc-100 flex items-center justify-center"
              >
                <Pencil className="w-4 h-4" />
              </button>
            </>
          )
        }
        footer={
          liveSelectedMember && (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => openCollectDrawer(liveSelectedMember)}
                className="min-h-[48px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0F1115] text-sm font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <IndianRupee className="w-4 h-4" />
                Collect Fee
              </button>
              <button
                type="button"
                onClick={() => onOpenFeeReminder(liveSelectedMember)}
                className="min-h-[48px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-[#22C55E] text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                Remind
              </button>
            </div>
          )
        }
      >
        {liveSelectedMember && (() => {
          const h = getMemberHealth(liveSelectedMember);
          const memberPayments = getMemberPayments(liveSelectedMember.id);
          const latestPayment = memberPayments[0];
          const memberGender = resolveMemberGender(liveSelectedMember);
          const statusColor =
            h.status === 'expired'
              ? 'text-[#EF4444]'
              : h.status === 'overdue' || h.status === 'expiring'
                ? 'text-[#F59E0B]'
                : 'text-[#22C55E]';

          return (
            <div className="space-y-4">
              {/* Hero Summary Card */}
              <section className="gym-card rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-4">
                  <MemberAvatar gender={memberGender} size={64} />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-xl font-extrabold text-[#F4F5F7] truncate">
                      {liveSelectedMember.name}
                    </h2>
                    <p className="text-xs text-zinc-400 mt-1 tabular-nums">
                      <span className="font-semibold text-[#A3E635]">{liveSelectedMember.plan}</span>
                      <span className="mx-1.5 text-zinc-600">·</span>
                      <span className={`font-bold ${statusColor}`}>{h.label}</span>
                    </p>
                  </div>
                </div>

                {h.pending > 0 ? (
                  <div className="flex items-center justify-between gap-2 px-3.5 py-3 rounded-xl bg-[#F59E0B]/12 border border-[#F59E0B]/30">
                    <span className="text-xs font-semibold text-[#F59E0B]">Pending Due</span>
                    <span className="font-mono text-base font-extrabold text-[#F59E0B] tabular-nums">
                      {formatINR(h.pending)}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#22C55E]/10 border border-[#22C55E]/25">
                    <span className="text-xs font-semibold text-[#22C55E]">All Fees Paid</span>
                    <span className="font-mono text-xs font-bold text-[#22C55E] tabular-nums">
                      Due ₹0
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3 pt-1 tabular-nums">
                  <div className="rounded-xl bg-[#0F1115] p-3">
                    <p className="text-[11px] text-zinc-400">Total Fee</p>
                    <p className="font-mono text-sm font-bold text-[#F4F5F7] mt-1">
                      {formatINR(liveSelectedMember.totalFee)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0F1115] p-3">
                    <p className="text-[11px] text-zinc-400">Paid</p>
                    <p className="font-mono text-sm font-bold text-[#22C55E] mt-1">
                      {formatINR(liveSelectedMember.amountPaid)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#0F1115] p-3">
                    <p className="text-[11px] text-zinc-400">Pending</p>
                    <p
                      className={`font-mono text-sm font-bold mt-1 ${
                        h.pending > 0 ? 'text-[#F59E0B]' : 'text-[#22C55E]'
                      }`}
                    >
                      {formatINR(h.pending)}
                    </p>
                  </div>
                </div>
              </section>

              {/* Membership Info Card */}
              <section className="gym-card rounded-2xl p-4 space-y-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-zinc-400">Joining Date</span>
                  <span className="font-semibold text-[#F4F5F7] tabular-nums">
                    {formatShortDate(liveSelectedMember.startDate)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#252A35]">
                  <span className="text-xs text-zinc-400">Expiry Date</span>
                  <span className={`font-semibold tabular-nums ${statusColor}`}>
                    {formatShortDate(liveSelectedMember.expiryDate)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#252A35]">
                  <span className="text-xs text-zinc-400">Mobile</span>
                  <span className="font-mono font-semibold text-[#F4F5F7] tabular-nums">
                    +91 {liveSelectedMember.phone}
                  </span>
                </div>
                {liveSelectedMember.notes && (
                  <div className="pt-2.5 border-t border-[#252A35] space-y-1">
                    <span className="text-xs text-zinc-400 block">Notes</span>
                    <p className="text-xs text-zinc-200 leading-relaxed">
                      {liveSelectedMember.notes}
                    </p>
                  </div>
                )}
              </section>

              {/* Quick Actions */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenJoiningNotice(liveSelectedMember, latestPayment || null, false)}
                  className="min-h-[48px] px-3 rounded-2xl gym-card hover:border-[#A3E635]/40 text-zinc-100 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-[#22C55E]" />
                  Joining Notice
                </button>
                {latestPayment ? (
                  <button
                    type="button"
                    onClick={() => onOpenReceipt(latestPayment)}
                    className="min-h-[48px] px-3 rounded-2xl gym-card hover:border-[#A3E635]/40 text-zinc-100 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Receipt className="w-4 h-4 text-[#A3E635]" />
                    Latest Receipt
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => openCollectDrawer(liveSelectedMember)}
                    className="min-h-[48px] px-3 rounded-2xl gym-card text-zinc-400 text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <Receipt className="w-4 h-4" />
                    No Receipt Yet
                  </button>
                )}
              </div>

              {/* Full Payment History */}
              <section className="gym-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Receipt className="w-4 h-4 text-[#A3E635] shrink-0" />
                    <h3 className="text-xs font-bold text-[#F4F5F7] tracking-wide truncate">
                      Payment History ({memberPayments.length})
                    </h3>
                  </div>
                  {memberPayments.length > 0 && (
                    <span className="font-mono text-xs font-bold text-[#22C55E] tabular-nums shrink-0">
                      {formatINR(memberPayments.reduce((sum, p) => sum + p.amountPaidNow, 0))}
                    </span>
                  )}
                </div>

                {memberPayments.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-2">No payments recorded yet.</p>
                ) : (
                  <div className="divide-y divide-[#252A35]">
                    {memberPayments.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onOpenReceipt(p)}
                        className="w-full py-3 first:pt-1 last:pb-0.5 flex items-center justify-between gap-3 text-left hover:opacity-90 active:opacity-75 transition-opacity"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-bold text-[#22C55E] tabular-nums">
                              {formatINR(p.amountPaidNow)}
                            </span>
                            <span className="text-[11px] font-semibold text-zinc-400">
                              {p.paymentMode}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400 mt-0.5 truncate tabular-nums">
                            {formatShortDate(p.date)} · {p.receiptNo} · {p.plan}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`text-[11px] font-semibold tabular-nums ${
                              p.remainingBalance > 0
                                ? 'font-mono text-[#F59E0B]'
                                : 'text-[#22C55E]'
                            }`}
                          >
                            {p.remainingBalance > 0 ? `Bal ${formatINR(p.remainingBalance)}` : 'Paid'}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-zinc-500" />
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <button
                type="button"
                onClick={() => setDeleteTarget(liveSelectedMember)}
                className="w-full min-h-[44px] rounded-xl text-[#EF4444] hover:bg-[#EF4444]/10 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Member
              </button>
            </div>
          );
        })()}
      </FullPageProfile>

      {/* Streamlined Add / Edit Member Drawer */}
      <Drawer
        open={memberDrawerOpen}
        onClose={() => {
          setMemberDrawerOpen(false);
          onClearPrefill();
        }}
        title={editingMember ? 'Edit Member' : pendingLeadId ? 'Convert Lead to Member' : 'Add Member'}
        subtitle="Select avatar and plan to auto-fill fee & expiry"
        footer={
          <div className="flex items-center gap-2.5">
            {editingMember && (
              <button
                type="button"
                onClick={() => setDeleteTarget(editingMember)}
                aria-label="Delete member"
                className="min-h-[46px] min-w-[46px] rounded-xl bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#EF4444] flex items-center justify-center transition-colors shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              form="member-form"
              disabled={saving}
              className="flex-1 min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] disabled:opacity-60 text-[#0F1115] font-bold text-sm transition-colors"
            >
              {saving ? 'Saving...' : editingMember ? 'Save Changes' : 'Save Member'}
            </button>
          </div>
        }
      >
        <form id="member-form" onSubmit={handleSubmitMember} className="space-y-5">
          {/* 1. Basic Info + Male/Female Avatar */}
          <div className="space-y-3">
            <div>
              <span className={labelClass}>Profile Avatar</span>
              <div className="grid grid-cols-2 gap-2">
                {(['male', 'female'] as MemberGender[]).map((g) => {
                  const selected = gender === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGender(g)}
                      className={`min-h-[54px] px-3 py-2 rounded-xl flex items-center gap-2.5 transition-colors border ${
                        selected
                          ? 'bg-[#252A35] border-[#A3E635] text-[#F4F5F7]'
                          : 'bg-[#0F1115] border-[#2A2F3A] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <MemberAvatar gender={g} size={36} />
                      <span className="text-xs font-bold capitalize">{g}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className={labelClass} htmlFor="mem-name">
                Full Name
              </label>
              <input
                id="mem-name"
                type="text"
                required
                maxLength={SCHEMA_LIMITS.NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Rahul Verma"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="mem-phone">
                Mobile Number (10 digits)
              </label>
              <input
                id="mem-phone"
                type="tel"
                inputMode="numeric"
                required
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(sanitizePhone(e.target.value))}
                placeholder="9876543210"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          {/* 2. Plan & Fee */}
          <div className="space-y-3 pt-4 border-t border-[#252A35]">
            <div>
              <span className={labelClass}>Choose Plan</span>
              <div className="grid grid-cols-2 gap-2">
                {membershipPlans.map((p) => {
                  const selected = plan.trim().toLowerCase() === p.name.trim().toLowerCase();
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPlan(p.name, p.durationDays, p.price)}
                      className={`min-h-[54px] px-3 py-2 rounded-xl text-left transition-colors ${
                        selected
                          ? 'bg-[#A3E635] text-[#0F1115]'
                          : 'bg-[#0F1115] border border-[#2A2F3A] text-zinc-200 hover:border-[#3A4252]'
                      }`}
                    >
                      <p className="text-xs font-bold truncate">{p.name}</p>
                      <p
                        className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                          selected ? 'text-[#0F1115]/80 font-semibold' : 'text-zinc-400'
                        }`}
                      >
                        {formatINR(p.price)} · {p.durationDays}d
                      </p>
                    </button>
                  );
                })}
                {plan && !activeMatchedPlan && (
                  <button
                    type="button"
                    onClick={() => handleSelectPlan(plan)}
                    className="min-h-[54px] px-3 py-2 rounded-xl text-left bg-[#A3E635] text-[#0F1115]"
                  >
                    <p className="text-xs font-bold truncate">{plan}</p>
                    <p className="text-[11px] text-[#0F1115]/80 font-semibold mt-0.5">
                      Current plan
                    </p>
                  </button>
                )}
              </div>
              {activeMatchedPlan && (
                <p className="text-[11px] text-zinc-400 mt-1.5 tabular-nums">
                  {formatDurationLabel(activeMatchedPlan.durationDays)} · Fee editable for discounts
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass} htmlFor="mem-total">
                  Total Fee (₹)
                </label>
                <input
                  id="mem-total"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  required
                  value={totalFee}
                  onChange={(e) => setTotalFee(e.target.value)}
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="mem-paid">
                  Paid Now (₹)
                </label>
                <input
                  id="mem-paid"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  required
                  value={amountPaid}
                  onChange={(e) => setAmountPaid(e.target.value)}
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
            </div>

            {/* 1-Tap Paid Quick Fill */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAmountPaid(String(feeNumeric))}
                  className={`min-h-[32px] px-3 rounded-lg text-[11px] font-bold transition-colors ${
                    paidNumeric === feeNumeric && feeNumeric > 0
                      ? 'bg-[#22C55E] text-[#0F1115]'
                      : 'bg-[#0F1115] border border-[#2A2F3A] text-zinc-300'
                  }`}
                >
                  Full
                </button>
                <button
                  type="button"
                  onClick={() => setAmountPaid(String(Math.round(feeNumeric / 2)))}
                  className={`min-h-[32px] px-3 rounded-lg text-[11px] font-bold transition-colors ${
                    feeNumeric > 0 && paidNumeric === Math.round(feeNumeric / 2)
                      ? 'bg-[#F59E0B] text-[#0F1115]'
                      : 'bg-[#0F1115] border border-[#2A2F3A] text-zinc-300'
                  }`}
                >
                  Half
                </button>
                <button
                  type="button"
                  onClick={() => setAmountPaid('0')}
                  className={`min-h-[32px] px-3 rounded-lg text-[11px] font-bold transition-colors ${
                    paidNumeric === 0
                      ? 'bg-[#EF4444]/20 text-[#EF4444] border border-[#EF4444]/40'
                      : 'bg-[#0F1115] border border-[#2A2F3A] text-zinc-300'
                  }`}
                >
                  ₹0
                </button>
              </div>
              <p className="text-xs text-zinc-400 tabular-nums">
                Due:{' '}
                <span
                  className={`font-mono font-bold ${
                    pendingPreview > 0 ? 'text-[#F59E0B]' : 'text-[#22C55E]'
                  }`}
                >
                  {formatINR(pendingPreview)}
                </span>
              </p>
            </div>

            {!editingMember && paidNumeric > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {PAY_MODES.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPayMode(mode)}
                    className={`min-h-[40px] rounded-xl text-xs font-semibold transition-colors ${
                      payMode === mode
                        ? 'bg-[#22C55E] text-[#0F1115]'
                        : 'bg-[#0F1115] border border-[#2A2F3A] text-zinc-300'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 3. Dates, Notes & Joining Notice */}
          <div className="space-y-3 pt-4 border-t border-[#252A35]">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelClass} htmlFor="mem-start">
                  Start Date
                </label>
                <input
                  id="mem-start"
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="mem-expiry">
                  Expiry Date
                </label>
                <input
                  id="mem-expiry"
                  type="date"
                  required
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className={labelClass} htmlFor="mem-notes">
                Notes (optional)
              </label>
              <input
                id="mem-notes"
                type="text"
                maxLength={SCHEMA_LIMITS.NOTES_MAX}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Morning batch, promise date, etc."
                className={inputClass}
              />
            </div>

            {!editingMember ? (
              <label className="flex items-center gap-3 p-3 rounded-xl bg-[#0F1115] border border-[#252A35] cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendJoiningAfterSave}
                  onChange={(e) => setSendJoiningAfterSave(e.target.checked)}
                  className="w-4 h-4 accent-[#A3E635] rounded shrink-0"
                />
                <span className="text-xs font-semibold text-[#F4F5F7]">
                  Send Joining Notice on WhatsApp after saving
                </span>
              </label>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMemberDrawerOpen(false);
                  onOpenJoiningNotice(editingMember, getLatestPayment(editingMember.id) || null, false);
                }}
                className="w-full min-h-[42px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-[#A3E635] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Send Joining Notice on WhatsApp
              </button>
            )}
          </div>
        </form>
      </Drawer>

      {/* Fast Collect Payment Drawer */}
      <Drawer
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title="Collect Payment"
        subtitle={payTarget ? `${payTarget.name} · ${payTarget.plan}` : ''}
        footer={
          <button
            type="submit"
            form="collect-payment-form"
            disabled={collecting}
            className="w-full min-h-[46px] rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] disabled:opacity-60 text-[#0F1115] font-bold text-sm transition-colors"
          >
            {collecting ? 'Recording...' : 'Save & Generate Receipt'}
          </button>
        }
      >
        {payTarget && (() => {
          const currentPending = getMemberPending(payTarget);
          const enteredAmt = Math.max(0, Number(collectAmount) || 0);
          return (
            <form id="collect-payment-form" onSubmit={handleCollectSubmit} className="space-y-4">
              <div className="bg-[#0F1115] border border-[#252A35] rounded-xl p-4 grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-zinc-400">Current Pending</p>
                  <p
                    className={`font-mono text-lg font-bold tabular-nums mt-0.5 ${
                      currentPending > 0 ? 'text-[#F59E0B]' : 'text-[#22C55E]'
                    }`}
                  >
                    {formatINR(currentPending)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-zinc-400">Plan</p>
                  <p className="text-sm font-bold text-[#A3E635] mt-1 truncate">{payTarget.plan}</p>
                </div>
              </div>

              <div className="space-y-2">
                <label className={labelClass} htmlFor="collect-amt">
                  Amount Collected Now (₹)
                </label>
                <input
                  id="collect-amt"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  required
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  className={`${inputClass} font-mono text-base font-bold tabular-nums`}
                />
                {currentPending > 0 && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCollectAmount(String(currentPending))}
                      className="min-h-[34px] px-3 rounded-lg bg-[#0F1115] border border-[#2A2F3A] hover:border-[#A3E635] text-xs font-semibold text-zinc-200 tabular-nums"
                    >
                      Full ({formatINR(currentPending)})
                    </button>
                    {currentPending >= 2 && (
                      <button
                        type="button"
                        onClick={() => setCollectAmount(String(Math.round(currentPending / 2)))}
                        className="min-h-[34px] px-3 rounded-lg bg-[#0F1115] border border-[#2A2F3A] hover:border-[#F59E0B] text-xs font-semibold text-zinc-200 tabular-nums"
                      >
                        Half ({formatINR(Math.round(currentPending / 2))})
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div>
                <span className={labelClass}>Payment Mode</span>
                <div className="grid grid-cols-3 gap-2">
                  {PAY_MODES.map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setCollectMode(mode)}
                      className={`min-h-[44px] rounded-xl text-xs font-semibold transition-colors ${
                        collectMode === mode
                          ? 'bg-[#A3E635] text-[#0F1115]'
                          : 'bg-[#0F1115] border border-[#2A2F3A] text-zinc-300'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <p className="text-xs text-zinc-400 tabular-nums">
                Remaining Balance After Payment:{' '}
                <span className="font-mono font-bold text-[#F4F5F7]">
                  {formatINR(Math.max(0, payTarget.totalFee - (payTarget.amountPaid + enteredAmt)))}
                </span>
              </p>
            </form>
          );
        })()}
      </Drawer>

      <ConfirmDeleteDrawer
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          await deleteMember(id);
          setDeleteTarget(null);
          setMemberDrawerOpen(false);
          if (selectedMember?.id === id) setSelectedMember(null);
        }}
        title="Delete Member?"
        targetName={deleteTarget ? `${deleteTarget.name} · ${deleteTarget.plan}` : ''}
        description="This will permanently delete this member's profile and record. This action cannot be undone."
        confirmLabel="Delete Member"
      />
    </div>
  );
}
