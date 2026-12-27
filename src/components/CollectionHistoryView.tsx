import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  IndianRupee,
  Receipt,
  Search,
  X,
} from 'lucide-react';
import { useGym } from '../contexts/GymContext';
import type { Payment, PaymentMode } from '../types';
import { formatINR, formatShortDate, getCurrentMonthISO } from '../lib/utils';
import { FullPageProfile, inputClass } from './ui/Primitives';

interface CollectionHistoryViewProps {
  open: boolean;
  onClose: () => void;
  onOpenReceipt: (payment: Payment) => void;
}

type ModeFilter = 'All' | PaymentMode;
type HistoryTab = 'month' | 'history';

const MODE_FILTERS: ModeFilter[] = ['All', 'UPI', 'Cash', 'Card'];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function extractMonthKey(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})/.exec((dateStr || '').trim());
  return match ? `${match[1]}-${match[2]}` : '';
}

function shiftMonthKey(ym: string, delta: number): string {
  const [yStr, mStr] = ym.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m)) return getCurrentMonthISO();
  const total = y * 12 + (m - 1) + delta;
  const nextY = Math.floor(total / 12);
  const nextM = (total % 12) + 1;
  return `${nextY}-${String(nextM).padStart(2, '0')}`;
}

function formatMonthTitle(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const mIdx = Number(mStr) - 1;
  if (!MONTH_NAMES[mIdx]) return ym;
  return `${MONTH_NAMES[mIdx]} ${yStr}`;
}

function formatMonthShort(ym: string): string {
  const [yStr, mStr] = ym.split('-');
  const mIdx = Number(mStr) - 1;
  if (!SHORT_MONTH_NAMES[mIdx]) return ym;
  return `${SHORT_MONTH_NAMES[mIdx]} ${yStr.slice(2)}`;
}

function getModeBadgeClass(mode: PaymentMode): string {
  if (mode === 'UPI') return 'bg-[#A3E635]/12 text-[#A3E635] border-[#A3E635]/25';
  if (mode === 'Card') return 'bg-sky-500/12 text-sky-300 border-sky-400/25';
  return 'bg-[#22C55E]/12 text-[#22C55E] border-[#22C55E]/25';
}

interface MonthBucket {
  monthKey: string;
  total: number;
  count: number;
  upi: number;
  cash: number;
  card: number;
  payments: Payment[];
}

export function CollectionHistoryView({
  open,
  onClose,
  onOpenReceipt,
}: CollectionHistoryViewProps) {
  const { payments } = useGym();
  const currentMonth = getCurrentMonthISO();

  const [tab, setTab] = useState<HistoryTab>('month');
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [modeFilter, setModeFilter] = useState<ModeFilter>('All');
  const [search, setSearch] = useState('');

  // Reset cleanly to current month whenever opened
  useEffect(() => {
    if (open) {
      setTab('month');
      setSelectedMonth(getCurrentMonthISO());
      setModeFilter('All');
      setSearch('');
    }
  }, [open]);

  const { buckets, allMonthsSorted, lifetimeTotal, maxMonthTotal } = useMemo(() => {
    const map = new Map<string, MonthBucket>();
    const ensureBucket = (key: string): MonthBucket => {
      let b = map.get(key);
      if (!b) {
        b = { monthKey: key, total: 0, count: 0, upi: 0, cash: 0, card: 0, payments: [] };
        map.set(key, b);
      }
      return b;
    };

    // Always include current month even when 0 payments exist
    ensureBucket(currentMonth);

    let totalAll = 0;
    for (const p of payments) {
      const key = extractMonthKey(p.date);
      if (!key) continue;
      const b = ensureBucket(key);
      b.payments.push(p);
      b.total += p.amountPaidNow;
      b.count += 1;
      totalAll += p.amountPaidNow;
      if (p.paymentMode === 'UPI') b.upi += p.amountPaidNow;
      else if (p.paymentMode === 'Card') b.card += p.amountPaidNow;
      else b.cash += p.amountPaidNow;
    }

    const sorted = Array.from(map.values()).sort((a, b) =>
      b.monthKey.localeCompare(a.monthKey),
    );
    const maxTotal = sorted.reduce((m, b) => Math.max(m, b.total), 0);

    return {
      buckets: map,
      allMonthsSorted: sorted,
      lifetimeTotal: totalAll,
      maxMonthTotal: maxTotal,
    };
  }, [currentMonth, payments]);

  const activeBucket: MonthBucket = useMemo(() => {
    return (
      buckets.get(selectedMonth) || {
        monthKey: selectedMonth,
        total: 0,
        count: 0,
        upi: 0,
        cash: 0,
        card: 0,
        payments: [],
      }
    );
  }, [buckets, selectedMonth]);

  const filteredPayments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeBucket.payments
      .filter((p) => {
        if (modeFilter !== 'All' && p.paymentMode !== modeFilter) return false;
        if (!q) return true;
        return (
          p.memberName.toLowerCase().includes(q) ||
          p.memberPhone.includes(q) ||
          p.receiptNo.toLowerCase().includes(q) ||
          p.plan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.date + b.receiptNo).localeCompare(a.date + a.receiptNo));
  }, [activeBucket.payments, modeFilter, search]);

  const isCurrentMonth = selectedMonth >= currentMonth;
  const previousMonthKey = shiftMonthKey(selectedMonth, -1);
  const nextMonthKey = shiftMonthKey(selectedMonth, 1);

  return (
    <FullPageProfile
      open={open}
      onClose={onClose}
      title="Collection History"
      subtitle={
        tab === 'month'
          ? `${formatMonthTitle(selectedMonth)} · ${activeBucket.count} ${activeBucket.count === 1 ? 'receipt' : 'receipts'}`
          : `${allMonthsSorted.length} ${allMonthsSorted.length === 1 ? 'month' : 'months'} · ${payments.length} total receipts`
      }
    >
      <div className="space-y-4">
        {/* Clean 2-tab switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#181B22] border border-white/8">
          <button
            type="button"
            onClick={() => setTab('month')}
            className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
              tab === 'month'
                ? 'bg-[#A3E635] text-[#0B0D11]'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Selected Month
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
              tab === 'history'
                ? 'bg-[#A3E635] text-[#0B0D11]'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            All Months ({allMonthsSorted.length})
          </button>
        </div>

        {tab === 'month' ? (
          <>
            {/* Month Stepper */}
            <div className="gym-card rounded-2xl p-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedMonth(previousMonthKey)}
                aria-label="Previous month"
                className="min-h-[42px] min-w-[42px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] text-zinc-200 flex items-center justify-center transition-colors active:scale-95"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <div className="flex flex-col items-center min-w-0 px-2">
                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#A3E635] shrink-0" />
                  <p className="text-sm font-extrabold text-[#F4F5F7] truncate">
                    {formatMonthTitle(selectedMonth)}
                  </p>
                </div>
                {isCurrentMonth && (
                  <span className="text-[10px] font-semibold text-[#A3E635]">
                    Current Month
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!isCurrentMonth) setSelectedMonth(nextMonthKey);
                }}
                disabled={isCurrentMonth}
                aria-label="Next month"
                className="min-h-[42px] min-w-[42px] rounded-xl bg-[#252A35] hover:bg-[#2F3543] disabled:opacity-35 disabled:pointer-events-none text-zinc-200 flex items-center justify-center transition-colors active:scale-95"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Month Jump Chips (when multiple months have data) */}
            {allMonthsSorted.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1 no-scrollbar">
                {allMonthsSorted.map((b) => {
                  const active = b.monthKey === selectedMonth;
                  return (
                    <button
                      key={b.monthKey}
                      type="button"
                      onClick={() => setSelectedMonth(b.monthKey)}
                      className={`shrink-0 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#A3E635]/15 border-[#A3E635]/45 text-[#A3E635]'
                          : 'bg-[#181B22] border-white/8 text-zinc-300 hover:border-white/20'
                      }`}
                    >
                      {formatMonthShort(b.monthKey)}
                      {b.total > 0 && (
                        <span className="ml-1.5 font-mono text-[11px] opacity-85">
                          {formatINR(b.total)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Selected Month Collection Summary Card */}
            <section className="gym-card rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-zinc-400">
                    {formatMonthTitle(selectedMonth)} Collection
                  </p>
                  <p className="text-3xl font-extrabold font-mono tabular-nums text-[#A3E635] mt-1">
                    {formatINR(activeBucket.total)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs font-medium text-zinc-400">Receipts</p>
                  <p className="text-xl font-extrabold font-mono tabular-nums text-[#F4F5F7]">
                    {activeBucket.count}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/8">
                <div className="rounded-xl bg-[#0B0D11]/60 border border-white/6 px-2.5 py-2">
                  <p className="text-[10px] font-semibold text-zinc-400">UPI</p>
                  <p className="text-xs font-mono font-bold text-[#A3E635] tabular-nums mt-0.5">
                    {formatINR(activeBucket.upi)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0B0D11]/60 border border-white/6 px-2.5 py-2">
                  <p className="text-[10px] font-semibold text-zinc-400">Cash</p>
                  <p className="text-xs font-mono font-bold text-[#22C55E] tabular-nums mt-0.5">
                    {formatINR(activeBucket.cash)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#0B0D11]/60 border border-white/6 px-2.5 py-2">
                  <p className="text-[10px] font-semibold text-zinc-400">Card</p>
                  <p className="text-xs font-mono font-bold text-sky-300 tabular-nums mt-0.5">
                    {formatINR(activeBucket.card)}
                  </p>
                </div>
              </div>
            </section>

            {/* Search + Payment Mode Filters */}
            {activeBucket.count > 0 && (
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search member, receipt #, phone..."
                    className={`${inputClass} pl-10 pr-9`}
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
                  {MODE_FILTERS.map((m) => {
                    const active = modeFilter === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setModeFilter(m)}
                        className={`shrink-0 px-3.5 min-h-[34px] rounded-xl text-xs font-semibold border transition-colors ${
                          active
                            ? 'bg-[#A3E635] text-[#0B0D11] border-[#A3E635]'
                            : 'bg-[#181B22] text-zinc-300 border-white/10 hover:border-white/25'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Receipts List */}
            {activeBucket.count === 0 ? (
              <section className="gym-card rounded-2xl p-6 text-center space-y-2.5">
                <div className="w-11 h-11 rounded-2xl bg-[#252A35] text-zinc-400 mx-auto flex items-center justify-center">
                  <Receipt className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-[#F4F5F7]">
                  No collection in {formatMonthTitle(selectedMonth)}
                </p>
                <p className="text-xs text-zinc-400">
                  Use the arrows above to browse previous months or view All Months.
                </p>
              </section>
            ) : filteredPayments.length === 0 ? (
              <section className="gym-card rounded-2xl p-6 text-center space-y-2">
                <p className="text-sm font-bold text-[#F4F5F7]">No matching receipts</p>
                <p className="text-xs text-zinc-400">
                  Try clearing your search or switching the payment mode filter.
                </p>
              </section>
            ) : (
              <section className="space-y-2.5">
                <p className="text-xs font-semibold text-zinc-400 px-0.5">
                  {filteredPayments.length}{' '}
                  {filteredPayments.length === 1 ? 'Receipt' : 'Receipts'} · Tap to view or download
                </p>
                {filteredPayments.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onOpenReceipt(p)}
                    className="w-full text-left gym-card rounded-2xl p-3.5 flex items-center justify-between gap-3 hover:border-[#A3E635]/35 active:scale-[0.99] transition-all"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <p className="text-sm font-bold text-[#F4F5F7] truncate">
                          {p.memberName}
                        </p>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-md border text-[10px] font-bold ${getModeBadgeClass(p.paymentMode)}`}
                        >
                          {p.paymentMode}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 tabular-nums truncate">
                        {p.receiptNo} · {p.plan} · {formatShortDate(p.date)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-sm font-extrabold text-[#22C55E] tabular-nums">
                        {formatINR(p.amountPaidNow)}
                      </p>
                      {p.remainingBalance > 0 && (
                        <p className="text-[10px] font-semibold text-[#F59E0B] tabular-nums mt-0.5">
                          Due {formatINR(p.remainingBalance)}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </section>
            )}
          </>
        ) : (
          /* ALL MONTHS SUMMARY BREAKDOWN */
          <div className="space-y-3.5">
            <section className="gym-card rounded-2xl p-4 sm:p-5 flex items-end justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-zinc-400">Total Recorded Collection</p>
                <p className="text-3xl font-extrabold font-mono tabular-nums text-[#A3E635] mt-1">
                  {formatINR(lifetimeTotal)}
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#A3E635]/12 text-[#A3E635] flex items-center justify-center shrink-0">
                <IndianRupee className="w-5 h-5" />
              </div>
            </section>

            <div className="space-y-2.5">
              {allMonthsSorted.map((b) => {
                const pct = maxMonthTotal > 0 ? Math.round((b.total / maxMonthTotal) * 100) : 0;
                const isCur = b.monthKey === currentMonth;
                return (
                  <button
                    key={b.monthKey}
                    type="button"
                    onClick={() => {
                      setSelectedMonth(b.monthKey);
                      setTab('month');
                    }}
                    className="w-full text-left gym-card rounded-2xl p-4 space-y-2.5 hover:border-[#A3E635]/35 active:scale-[0.99] transition-all"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-extrabold text-[#F4F5F7] truncate">
                            {formatMonthTitle(b.monthKey)}
                          </p>
                          {isCur && (
                            <span className="px-2 py-0.5 rounded-md bg-[#A3E635]/12 border border-[#A3E635]/30 text-[#A3E635] text-[10px] font-bold">
                              Current
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-400 tabular-nums mt-0.5">
                          {b.count} {b.count === 1 ? 'receipt' : 'receipts'} · UPI {formatINR(b.upi)} · Cash {formatINR(b.cash)}
                          {b.card > 0 ? ` · Card ${formatINR(b.card)}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <p className="font-mono text-base font-extrabold text-[#22C55E] tabular-nums">
                          {formatINR(b.total)}
                        </p>
                        <ChevronRight className="w-4 h-4 text-zinc-500" />
                      </div>
                    </div>

                    <div className="h-1.5 rounded-full bg-white/8 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#22C55E] to-[#A3E635]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </FullPageProfile>
  );
}
