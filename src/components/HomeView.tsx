import {
  ArrowRight,
  Bell,
  BellRing,
  Check,
  ClipboardList,
  Clock,
  MessageCircle,
  Pencil,
  Plus,
  QrCode,
  UserPlus,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useGym } from '../contexts/GymContext';
import { useSubscription } from '../contexts/SubscriptionContext';
import { getPrimaryPlanPrice } from '../lib/subscriptionStore';
import { GYM_HERO_BANNER_PATH, type Member, type MemberFilter, type NavTab } from '../types';
import {
  formatINR,
  formatShortDate,
  getCurrentMonthISO,
  getMemberHealth,
  getTodayISO,
} from '../lib/utils';

function useAnimatedValue(target: number, durationMs = 260): number {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const initial = 0;
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(initial + (target - initial) * eased));
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [durationMs, target]);

  return display;
}

interface HomeViewProps {
  onNavigate: (tab: NavTab) => void;
  onOpenAddMember: () => void;
  onOpenAddLead: () => void;
  onOpenMembersFilter: (filter: MemberFilter) => void;
  onOpenCollectionHistory: () => void;
  onOpenFeeReminder: (member: Member) => void;
  onOpenPaymentSettings: () => void;
}

export function HomeView({
  onNavigate,
  onOpenAddMember,
  onOpenAddLead,
  onOpenMembersFilter,
  onOpenCollectionHistory,
  onOpenFeeReminder,
  onOpenPaymentSettings,
}: HomeViewProps) {
  const { members, payments, leads, gymProfile } = useGym();
  const {
    appConfig,
    subscriptionHealth,
    notices,
    unreadNoticesCount,
    openNoticesDrawer,
    openPaywallPreview,
    markNoticeAsRead,
  } = useSubscription();
  const today = getTodayISO();
  const currentMonth = getCurrentMonthISO();
  const latestUnreadNotice = useMemo(
    () => notices.find((n) => !n.read) || null,
    [notices],
  );

  const stats = useMemo(() => {
    let activeCount = 0;
    let pendingTotal = 0;
    let totalBilled = 0;
    let dueMemberCount = 0;
    let expiringToday = 0;
    let expiredCount = 0;

    for (const m of members) {
      totalBilled += m.totalFee;
      const h = getMemberHealth(m);
      if (h.daysLeft >= 0) activeCount += 1;
      else expiredCount += 1;
      if (h.pending > 0) {
        pendingTotal += h.pending;
        dueMemberCount += 1;
      }
      if (h.daysLeft >= 0 && h.daysLeft <= 3) expiringToday += 1;
    }

    const monthlyCollection = payments
      .filter((p) => p.date.startsWith(currentMonth))
      .reduce((sum, p) => sum + p.amountPaidNow, 0);

    const leadsToday = leads.filter(
      (l) =>
        l.status !== 'Converted' &&
        l.status !== 'Lost' &&
        l.nextFollowUpDate <= today,
    ).length;

    const totalCollected = Math.max(0, totalBilled - pendingTotal);
    const collectionPct = totalBilled > 0 ? Math.min(100, Math.round((totalCollected / totalBilled) * 100)) : 0;

    return {
      activeCount,
      monthlyCollection,
      pendingTotal,
      dueMemberCount,
      followUpsTotal: leadsToday + expiringToday + expiredCount,
      leadsToday,
      expiringToday,
      expiredCount,
      totalBilled,
      totalCollected,
      collectionPct,
    };
  }, [currentMonth, leads, members, payments, today]);

  const animActive = useAnimatedValue(stats.activeCount);
  const animCollection = useAnimatedValue(stats.monthlyCollection);
  const animPending = useAnimatedValue(stats.pendingTotal);
  const animFollowUps = useAnimatedValue(stats.followUpsTotal);

  const urgentMembers = useMemo(
    () =>
      members
        .map((m) => ({ member: m, health: getMemberHealth(m) }))
        .filter((x) => x.health.pending > 0 || x.health.daysLeft <= 3)
        .sort((a, b) => a.health.daysLeft - b.health.daysLeft)
        .slice(0, 5),
    [members],
  );

  const recentPayments = useMemo(() => payments.slice(0, 5), [payments]);

  return (
    <div className="space-y-5">
      {/* Subtle Trial Countdown Banner (< 5 days left) */}
      {!subscriptionHealth.isExpired && subscriptionHealth.isExpiringSoon && (
        <div className="rounded-2xl bg-[#F59E0B]/12 border border-[#F59E0B]/35 px-4 py-3 flex items-center justify-between gap-3 animate-card-rise">
          <div className="flex items-center gap-2.5 min-w-0">
            <Clock className="w-4 h-4 text-[#F59E0B] shrink-0" />
            <p className="text-xs font-semibold text-[#F59E0B] truncate">
              {subscriptionHealth.status === 'trial'
                ? (() => {
                    const startPrice = getPrimaryPlanPrice(appConfig);
                    const daysText =
                      subscriptionHealth.daysLeft <= 0
                        ? 'less than 1 day'
                        : `${subscriptionHealth.daysLeft} ${subscriptionHealth.daysLeft === 1 ? 'day' : 'days'}`;
                    return startPrice > 0
                      ? `Free trial ends in ${daysText} — Plans from ${formatINR(startPrice)}`
                      : `Free trial ends in ${daysText} — Upgrade now`;
                  })()
                : `Plan expires in ${subscriptionHealth.daysLeft} ${subscriptionHealth.daysLeft === 1 ? 'day' : 'days'} — Renew now`}
            </p>
          </div>
          <button
            type="button"
            onClick={openPaywallPreview}
            className="min-h-[34px] px-3 rounded-lg bg-[#F59E0B] hover:bg-[#d97706] text-[#0B0D11] text-xs font-extrabold shrink-0 whitespace-nowrap"
          >
            Upgrade
          </button>
        </div>
      )}

      {/* Unread Admin Notice Banner */}
      {latestUnreadNotice && (
        <div
          className={`rounded-2xl border px-4 py-3.5 space-y-2 animate-card-rise ${
            latestUnreadNotice.tone === 'warning'
              ? 'bg-[#F59E0B]/10 border-[#F59E0B]/35'
              : latestUnreadNotice.tone === 'success'
                ? 'bg-[#22C55E]/10 border-[#22C55E]/35'
                : 'bg-[#181B22] border-[#A3E635]/30'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-[#A3E635] shrink-0" />
              <p className="text-xs font-bold text-[#F4F5F7] truncate">
                {latestUnreadNotice.title}
              </p>
            </div>
            <span className="text-[10px] text-zinc-400 shrink-0 tabular-nums">
              {formatShortDate(latestUnreadNotice.createdAt.slice(0, 10))}
            </span>
          </div>
          <p className="text-xs text-zinc-300 leading-relaxed line-clamp-2">
            {latestUnreadNotice.message}
          </p>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={openNoticesDrawer}
              className="text-[11px] font-semibold text-[#A3E635] hover:underline"
            >
              {unreadNoticesCount > 1
                ? `View all (${unreadNoticesCount} unread)`
                : 'Open notices'}
            </button>
            <button
              type="button"
              onClick={() => markNoticeAsRead(latestUnreadNotice.id)}
              className="min-h-[30px] px-2.5 rounded-lg bg-[#252A35] hover:bg-[#2F3543] text-[#22C55E] text-[11px] font-semibold flex items-center gap-1"
            >
              <Check className="w-3 h-3" />
              Mark as Read
            </button>
          </div>
        </div>
      )}

      {/* Hero Gym Command Banner */}
      <section className="relative rounded-3xl overflow-hidden border border-white/10 min-h-[156px] sm:min-h-[172px] animate-card-rise">
        <img
          src={GYM_HERO_BANNER_PATH}
          alt={gymProfile.gymName}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-60 scale-[1.02]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B0D11]/95 via-[#0B0D11]/80 to-[#0B0D11]/45" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0D11]/90 via-transparent to-transparent" />

        <div className="relative z-10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4 min-h-[156px] sm:min-h-[172px]">
          <div className="space-y-2 max-w-lg">
            <p className="text-xs font-semibold text-[#A3E635] tracking-wide">
              {formatShortDate(today)} · Command Center
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              {gymProfile.gymName || 'My Fitness Club'}
            </h2>
            {gymProfile.tagline && (
              <p className="text-xs sm:text-sm text-zinc-300">{gymProfile.tagline}</p>
            )}

            {members.length > 0 && (
              <div className="pt-2 space-y-1.5 max-w-sm">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-300 font-medium">Fee Recovery Rate</span>
                  <span className="font-mono font-bold text-[#A3E635] tabular-nums">
                    {stats.collectionPct}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#22C55E] to-[#A3E635] animate-bar-grow"
                    style={{ width: `${stats.collectionPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAddMember}
              className="min-h-[44px] px-4 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] active:scale-[0.97] text-[#0B0D11] font-extrabold text-sm flex items-center gap-1.5 transition-all whitespace-nowrap shadow-lg shadow-[#A3E635]/15"
            >
              <Plus className="w-4 h-4" />
              Add Member
            </button>
          </div>
        </div>
      </section>

      {/* 2x2 Summary KPI Grid (4 cols on lg desktop) */}
      <section aria-label="Key metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => onOpenMembersFilter('active')}
          className="text-left gym-card rounded-2xl p-4 min-h-[112px] flex flex-col justify-between active:scale-[0.98] animate-card-rise stagger-1"
        >
          <span className="text-xs font-medium text-zinc-400">Active Members</span>
          <div>
            <p className="text-2xl lg:text-3xl font-extrabold font-mono tabular-nums text-[#F4F5F7]">
              {animActive}
            </p>
            <p className="text-xs text-[#22C55E] mt-1 font-medium">
              {members.length} total registered
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenCollectionHistory}
          className="text-left gym-card rounded-2xl p-4 min-h-[112px] flex flex-col justify-between active:scale-[0.98] animate-card-rise stagger-2"
        >
          <span className="text-xs font-medium text-zinc-400">This Month Collection</span>
          <div>
            <p className="text-2xl lg:text-3xl font-extrabold font-mono tabular-nums text-[#A3E635]">
              {formatINR(animCollection)}
            </p>
            <p className="text-xs text-zinc-400 mt-1">
              {payments.filter((p) => p.date.startsWith(currentMonth)).length} receipts issued
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onOpenMembersFilter('overdue')}
          className="text-left gym-card rounded-2xl p-4 min-h-[112px] flex flex-col justify-between active:scale-[0.98] animate-card-rise stagger-3"
        >
          <span className="text-xs font-medium text-zinc-400">Pending Fees / Udhaar</span>
          <div>
            <p
              className={`text-2xl lg:text-3xl font-extrabold font-mono tabular-nums ${
                stats.pendingTotal > 0 ? 'text-[#F59E0B]' : 'text-[#F4F5F7]'
              }`}
            >
              {formatINR(animPending)}
            </p>
            <p className="text-xs text-zinc-400 mt-1">
              {stats.dueMemberCount} {stats.dueMemberCount === 1 ? 'member due' : 'members due'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('leads')}
          className="text-left gym-card rounded-2xl p-4 min-h-[112px] flex flex-col justify-between active:scale-[0.98] animate-card-rise stagger-4"
        >
          <span className="text-xs font-medium text-zinc-400">Today&apos;s Follow-ups</span>
          <div>
            <p className="text-2xl lg:text-3xl font-extrabold font-mono tabular-nums text-[#F4F5F7]">
              {animFollowUps}
            </p>
            <p className="text-xs text-zinc-400 mt-1">
              {stats.leadsToday} leads · {stats.expiredCount > 0 ? `${stats.expiredCount} expired · ` : ''}
              {stats.expiringToday} expiring
            </p>
          </div>
        </button>
      </section>

      {/* Quick Action Strip */}
      <section aria-label="Quick actions" className="grid grid-cols-3 gap-2.5 animate-card-rise stagger-4">
        <button
          type="button"
          onClick={() => onOpenMembersFilter('overdue')}
          className="gym-card min-h-[80px] rounded-2xl p-3 flex flex-col items-center justify-center gap-2 text-center active:scale-[0.97]"
        >
          <BellRing className="w-5 h-5 text-[#F59E0B]" />
          <span className="text-xs font-semibold text-[#F4F5F7] leading-tight">
            Fee Reminders
          </span>
        </button>
        <button
          type="button"
          onClick={onOpenAddLead}
          className="gym-card min-h-[80px] rounded-2xl p-3 flex flex-col items-center justify-center gap-2 text-center active:scale-[0.97]"
        >
          <UserPlus className="w-5 h-5 text-[#A3E635]" />
          <span className="text-xs font-semibold text-[#F4F5F7] leading-tight">
            New Inquiry
          </span>
        </button>
        <button
          type="button"
          onClick={() => onNavigate('tools')}
          className="gym-card min-h-[80px] rounded-2xl p-3 flex flex-col items-center justify-center gap-2 text-center active:scale-[0.97]"
        >
          <ClipboardList className="w-5 h-5 text-[#22C55E]" />
          <span className="text-xs font-semibold text-[#F4F5F7] leading-tight">
            Workout Plan
          </span>
        </button>
      </section>

      {/* Quick Payment Details / QR Code Shortcut */}
      <section className="gym-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3 animate-card-rise stagger-4">
        <div className="flex items-center gap-3 min-w-0">
          {gymProfile.qrCodeUrl ? (
            <div className="w-10 h-10 rounded-lg bg-white p-0.5 shrink-0 overflow-hidden">
              <img
                src={gymProfile.qrCodeUrl}
                alt="Payment QR"
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div className="w-10 h-10 rounded-xl bg-[#252A35] text-[#A3E635] flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#F4F5F7] truncate">
              {gymProfile.upiId ? gymProfile.upiId : 'Add UPI ID & Payment QR'}
            </p>
            <p className="text-[11px] text-zinc-400 truncate tabular-nums">
              {gymProfile.paymentPhone
                ? `GPay/PhonePe: +91 ${gymProfile.paymentPhone}${gymProfile.qrCodeUrl ? ' · QR ready' : ''}`
                : gymProfile.qrCodeUrl
                  ? 'QR code ready for fee reminders'
                  : 'Used in WhatsApp fee reminders & notices'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenPaymentSettings}
          className="min-h-[38px] px-3 rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-[#A3E635] text-xs font-semibold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-colors"
        >
          <Pencil className="w-3.5 h-3.5" />
          Edit
        </button>
      </section>

      {/* Clean Empty State */}
      {members.length === 0 ? (
        <section className="gym-card rounded-2xl p-6 text-center space-y-4 animate-card-rise stagger-5">
          <div className="w-12 h-12 rounded-2xl bg-[#A3E635]/12 text-[#A3E635] mx-auto flex items-center justify-center">
            <Users className="w-6 h-6" />
          </div>
          <div className="space-y-1 max-w-sm mx-auto">
            <h2 className="text-base font-bold text-[#F4F5F7]">Ready to set up {gymProfile.gymName}</h2>
            <p className="text-sm text-zinc-400">
              Start by adding your first gym member to track fees, renewals, and receipts.
            </p>
          </div>
          <div className="flex items-center justify-center pt-1">
            <button
              type="button"
              onClick={onOpenAddMember}
              className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl bg-[#A3E635] hover:bg-[#b5ee52] text-[#0B0D11] font-bold text-sm transition-colors whitespace-nowrap"
            >
              + Add Your First Member
            </button>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          {/* Due & Expiring Members */}
          <section className="gym-card rounded-2xl p-4 sm:p-5 flex flex-col animate-card-rise stagger-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-sm font-bold text-[#F4F5F7] truncate">Needs Fee Follow-up</h2>
                {stats.expiredCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onOpenMembersFilter('expired')}
                    className="px-2 py-0.5 rounded-full bg-[#EF4444]/15 border border-[#EF4444]/35 text-[#EF4444] text-[10px] font-bold whitespace-nowrap shrink-0"
                  >
                    {stats.expiredCount} Expired
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => onOpenMembersFilter(stats.expiredCount > 0 ? 'expired' : 'overdue')}
                className="text-xs font-semibold text-[#A3E635] flex items-center gap-1 hover:underline whitespace-nowrap shrink-0"
              >
                View all
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {urgentMembers.length === 0 ? (
              <p className="text-sm text-zinc-400 py-6 text-center">
                All members are paid and active. Zero dues right now.
              </p>
            ) : (
              <div className="divide-y divide-white/8">
                {urgentMembers.map(({ member, health }) => {
                  const statusColor =
                    health.status === 'expired'
                      ? 'text-[#EF4444]'
                      : 'text-[#F59E0B]';
                  return (
                    <div
                      key={member.id}
                      className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#F4F5F7] truncate">
                          {member.name}
                        </p>
                        <p className="text-xs text-zinc-400 mt-0.5 tabular-nums truncate">
                          <span className={`font-semibold ${statusColor}`}>{health.label}</span>
                          {health.pending > 0 && (
                            <>
                              {' · '}Due {formatINR(health.pending)}
                            </>
                          )}
                          {' · '}Exp {formatShortDate(member.expiryDate)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenFeeReminder(member)}
                        aria-label={`Send WhatsApp reminder to ${member.name}`}
                        className="min-h-[40px] px-3 rounded-xl bg-white/8 hover:bg-[#A3E635] hover:text-[#0B0D11] text-[#A3E635] text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0 whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Remind
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent Collections */}
          <section className="gym-card rounded-2xl p-4 sm:p-5 flex flex-col animate-card-rise stagger-6">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-bold text-[#F4F5F7]">Recent Receipts</h2>
              <button
                type="button"
                onClick={onOpenCollectionHistory}
                className="text-xs font-semibold text-[#A3E635] flex items-center gap-1 hover:underline whitespace-nowrap"
              >
                View all
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {recentPayments.length === 0 ? (
              <p className="text-sm text-zinc-400 py-6 text-center">
                Payments you collect will show up here with digital receipts.
              </p>
            ) : (
              <div className="divide-y divide-white/8">
                {recentPayments.map((p) => (
                  <div
                    key={p.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F4F5F7] truncate">
                        {p.memberName}
                      </p>
                      <p className="text-xs text-zinc-400 mt-0.5 tabular-nums truncate">
                        {p.receiptNo} · {p.paymentMode} · {formatShortDate(p.date)}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-bold text-[#22C55E] tabular-nums shrink-0">
                      {formatINR(p.amountPaidNow)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
