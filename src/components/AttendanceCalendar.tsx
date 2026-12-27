import { useMemo } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Receipt,
  X,
} from 'lucide-react';
import type {
  AttendanceRecord,
  AttendanceStatus,
  PTAssignment,
  SalaryPayment,
  Trainer,
} from '../types';
import { formatINR, formatMonthLabel, getTodayISO } from '../lib/utils';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function shiftMonth(monthISO: string, delta: number): string {
  const [y, m] = monthISO.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  return `${ny}-${nm}`;
}

function formatFullDate(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function buildMonthGrid(monthISO: string): { iso: string; day: number }[] {
  const [y, m] = monthISO.split('-').map(Number);
  const firstDay = new Date(y, m - 1, 1);
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(y, m, 0).getDate();
  const cells: { iso: string; day: number }[] = [];

  for (let i = 0; i < startOffset; i += 1) {
    cells.push({ iso: '', day: 0 });
  }
  for (let d = 1; d <= daysInMonth; d += 1) {
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ iso, day: d });
  }
  return cells;
}

const ATTENDANCE_OPTIONS: {
  value: AttendanceStatus;
  label: string;
  compactLabel: string;
  icon: typeof Check;
  activeClass: string;
  idleClass: string;
}[] = [
  {
    value: 'Present',
    label: 'Present',
    compactLabel: 'Present',
    icon: Check,
    activeClass: 'bg-[#22C55E] text-[#0B0D11] shadow-sm shadow-[#22C55E]/25',
    idleClass: 'text-zinc-400 hover:text-[#22C55E] hover:bg-[#22C55E]/10',
  },
  {
    value: 'Half-Day',
    label: 'Half',
    compactLabel: 'Half',
    icon: Clock,
    activeClass: 'bg-[#F59E0B] text-[#0B0D11] shadow-sm shadow-[#F59E0B]/25',
    idleClass: 'text-zinc-400 hover:text-[#F59E0B] hover:bg-[#F59E0B]/10',
  },
  {
    value: 'Absent',
    label: 'Absent',
    compactLabel: 'Absent',
    icon: X,
    activeClass: 'bg-[#EF4444] text-white shadow-sm shadow-[#EF4444]/25',
    idleClass: 'text-zinc-400 hover:text-[#EF4444] hover:bg-[#EF4444]/10',
  },
];

export function AttendanceSegmentedControl({
  value,
  onChange,
  staffName,
  size = 'compact',
}: {
  value: AttendanceStatus | null;
  onChange: (next: AttendanceStatus) => void;
  staffName: string;
  size?: 'compact' | 'full';
}) {
  const isFull = size === 'full';
  return (
    <div
      className={`grid grid-cols-3 gap-0.5 p-0.5 rounded-xl bg-[#0F1115] border border-[#252A35] shrink-0 ${
        isFull ? 'w-full' : 'w-[174px] sm:w-[228px]'
      }`}
      role="group"
      aria-label={`Attendance for ${staffName}`}
    >
      {ATTENDANCE_OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            aria-label={`Mark ${staffName} ${opt.value}`}
            onClick={() => onChange(opt.value)}
            className={`rounded-[9px] font-bold flex items-center justify-center gap-1 transition-all active:scale-[0.96] whitespace-nowrap ${
              isFull
                ? 'min-h-[42px] px-2 text-xs'
                : 'min-h-[38px] px-1 text-[10.5px] sm:text-xs'
            } ${active ? opt.activeClass : opt.idleClass}`}
          >
            {(isFull || active) && <Icon className={isFull ? 'w-3.5 h-3.5 shrink-0' : 'w-3 h-3 shrink-0 hidden sm:inline'} />}
            <span>{isFull ? opt.label : opt.compactLabel}</span>
          </button>
        );
      })}
    </div>
  );
}

interface AttendanceCalendarProps {
  mode: 'single' | 'all';
  month: string;
  onMonthChange: (nextMonth: string) => void;
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  records: AttendanceRecord[];
  trainers: Trainer[];
  salaryPayments: SalaryPayment[];
  ptAssignments: PTAssignment[];
  activeTrainer?: Trainer;
  onSetAttendance?: (trainerId: string, date: string, status: AttendanceStatus) => void;
}

export function AttendanceCalendar({
  mode,
  month,
  onMonthChange,
  selectedDate,
  onSelectDate,
  records,
  trainers,
  salaryPayments,
  ptAssignments,
  activeTrainer,
  onSetAttendance,
}: AttendanceCalendarProps) {
  const todayISO = getTodayISO();
  const cells = useMemo(() => buildMonthGrid(month), [month]);

  const monthRecords = useMemo(() => {
    return records.filter((r) => {
      if (r.month !== month) return false;
      if (mode === 'single' && activeTrainer) {
        return r.trainerId === activeTrainer.id && r.date >= activeTrainer.joiningDate;
      }
      return true;
    });
  }, [activeTrainer, mode, month, records]);

  const recordsByDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord[]>();
    for (const r of monthRecords) {
      const existing = map.get(r.date);
      if (existing) existing.push(r);
      else map.set(r.date, [r]);
    }
    return map;
  }, [monthRecords]);

  const paymentsByDate = useMemo(() => {
    const map = new Map<string, SalaryPayment[]>();
    for (const p of salaryPayments) {
      if (!p.date.startsWith(month)) continue;
      if (mode === 'single' && activeTrainer && p.trainerId !== activeTrainer.id) continue;
      const existing = map.get(p.date);
      if (existing) existing.push(p);
      else map.set(p.date, [p]);
    }
    return map;
  }, [activeTrainer, mode, month, salaryPayments]);

  const counts = useMemo(() => {
    let present = 0;
    let half = 0;
    let absent = 0;
    for (const r of monthRecords) {
      if (r.status === 'Present') present += 1;
      else if (r.status === 'Half-Day') half += 1;
      else absent += 1;
    }
    return { present, half, absent };
  }, [monthRecords]);

  const monthPTs = useMemo(() => {
    if (mode !== 'single' || !activeTrainer) return [];
    return ptAssignments.filter((p) => p.trainerId === activeTrainer.id && p.month === month);
  }, [activeTrainer, mode, month, ptAssignments]);

  const handleMonthStep = (delta: number) => {
    const nextMonth = shiftMonth(month, delta);
    onMonthChange(nextMonth);
    if (!selectedDate.startsWith(nextMonth)) {
      const target = todayISO.startsWith(nextMonth) ? todayISO : `${nextMonth}-01`;
      onSelectDate(target);
    }
  };

  const selectedDayRecords = recordsByDate.get(selectedDate) || [];
  const selectedDayPayments = paymentsByDate.get(selectedDate) || [];
  const activeTrainerDayRecord =
    mode === 'single' && activeTrainer
      ? selectedDayRecords.find((r) => r.trainerId === activeTrainer.id) || null
      : null;

  const isDateBeforeJoining =
    mode === 'single' && activeTrainer ? selectedDate < activeTrainer.joiningDate : false;

  const trainerNameById = (id: string) =>
    trainers.find((t) => t.id === id)?.name || 'Staff';

  return (
    <div className="space-y-3">
      {/* Month Navigation Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => handleMonthStep(-1)}
          aria-label="Previous month"
          className="min-w-[38px] min-h-[38px] rounded-xl bg-[#181B22] border border-[#2A2F3A] text-zinc-200 hover:border-[#A3E635]/60 flex items-center justify-center transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="text-center min-w-0">
          <p className="text-sm font-bold text-[#F4F5F7] truncate">{formatMonthLabel(month)}</p>
          <p className="text-[11px] text-zinc-400 tabular-nums mt-0.5 flex items-center justify-center gap-2">
            <span className="text-[#22C55E] font-semibold">Present {counts.present}</span>
            <span className="text-zinc-600">·</span>
            <span className="text-[#F59E0B] font-semibold">Half {counts.half}</span>
            <span className="text-zinc-600">·</span>
            <span className="text-[#EF4444] font-semibold">Absent {counts.absent}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleMonthStep(1)}
          aria-label="Next month"
          className="min-w-[38px] min-h-[38px] rounded-xl bg-[#181B22] border border-[#2A2F3A] text-zinc-200 hover:border-[#A3E635]/60 flex items-center justify-center transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Calendar Grid */}
      <div className="rounded-2xl bg-[#14171D] border border-[#252A35] p-2.5 sm:p-3">
        <div className="grid grid-cols-7 gap-1 mb-1.5">
          {WEEKDAYS.map((wd) => (
            <div
              key={wd}
              className="text-center text-[10px] font-semibold text-zinc-500 py-1 select-none"
            >
              {wd.slice(0, 2)}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {cells.map((cell, idx) => {
            if (!cell.iso) {
              return <div key={`empty-${idx}`} className="min-h-[42px]" aria-hidden="true" />;
            }

            const dayRecs = recordsByDate.get(cell.iso) || [];
            const dayPays = paymentsByDate.get(cell.iso) || [];
            const isSelected = cell.iso === selectedDate;
            const isToday = cell.iso === todayISO;
            const singleStatus = mode === 'single' ? dayRecs[0]?.status || null : null;

            const hasPresent = dayRecs.some((r) => r.status === 'Present');
            const hasHalf = dayRecs.some((r) => r.status === 'Half-Day');
            const hasAbsent = dayRecs.some((r) => r.status === 'Absent');

            let bgClass = 'bg-[#181B22]/75 text-zinc-300 hover:bg-[#222733]';
            if (mode === 'single') {
              if (singleStatus === 'Present') {
                bgClass = 'bg-[#22C55E]/20 text-[#86EFAC]';
              } else if (singleStatus === 'Half-Day') {
                bgClass = 'bg-[#F59E0B]/20 text-[#FCD34D]';
              } else if (singleStatus === 'Absent') {
                bgClass = 'bg-[#EF4444]/20 text-[#FCA5A5]';
              }
            }

            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => onSelectDate(cell.iso)}
                aria-label={`${formatFullDate(cell.iso)}${singleStatus ? `, ${singleStatus}` : ''}`}
                aria-pressed={isSelected}
                className={`relative min-h-[42px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-xs font-mono font-bold tabular-nums transition-all active:scale-[0.94] ${bgClass} ${
                  isSelected
                    ? 'ring-2 ring-[#A3E635] text-[#F4F5F7]'
                    : isToday
                      ? 'ring-1 ring-white/35'
                      : 'border border-transparent'
                }`}
              >
                <span>{cell.day}</span>
                <span className="flex items-center justify-center gap-[3px] h-[5px]">
                  {mode === 'single' ? (
                    <>
                      {singleStatus === 'Present' && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                      )}
                      {singleStatus === 'Half-Day' && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" />
                      )}
                      {singleStatus === 'Absent' && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444]" />
                      )}
                    </>
                  ) : (
                    <>
                      {hasPresent && <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />}
                      {hasHalf && <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B]" />}
                      {hasAbsent && <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444]" />}
                    </>
                  )}
                  {dayPays.length > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#A3E635]" title="Salary paid" />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* Quiet color legend */}
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 pt-2.5 mt-2 border-t border-[#252A35] text-[10px] text-zinc-400">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
            Present
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
            Half-Day
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
            Absent
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#A3E635]" />
            Paid
          </span>
        </div>
      </div>

      {/* Selected Date Details Panel */}
      <div className="rounded-2xl bg-[#14171D] border border-[#252A35] p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-bold text-[#F4F5F7] tabular-nums">
            {formatFullDate(selectedDate)}
          </p>
          {mode === 'single' && (
            <span
              className={`text-[11px] font-bold ${
                activeTrainerDayRecord?.status === 'Present'
                  ? 'text-[#22C55E]'
                  : activeTrainerDayRecord?.status === 'Half-Day'
                    ? 'text-[#F59E0B]'
                    : activeTrainerDayRecord?.status === 'Absent'
                      ? 'text-[#EF4444]'
                      : 'text-zinc-500'
              }`}
            >
              {isDateBeforeJoining
                ? 'Before joining'
                : activeTrainerDayRecord?.status || 'Not marked'}
            </span>
          )}
          {mode === 'all' && (
            <span className="text-[11px] text-zinc-400 tabular-nums">
              {selectedDayRecords.length} marked
            </span>
          )}
        </div>

        {/* SINGLE STAFF MODE */}
        {mode === 'single' && activeTrainer && (
          <>
            {!isDateBeforeJoining && onSetAttendance && (
              <AttendanceSegmentedControl
                value={activeTrainerDayRecord?.status || null}
                onChange={(next) => onSetAttendance(activeTrainer.id, selectedDate, next)}
                staffName={activeTrainer.name}
                size="full"
              />
            )}

            {isDateBeforeJoining && (
              <p className="text-xs text-zinc-400">
                Staff joined on {formatFullDate(activeTrainer.joiningDate)}.
              </p>
            )}
          </>
        )}

        {/* GLOBAL ALL-STAFF MODE */}
        {mode === 'all' && (
          <>
            {selectedDayRecords.length === 0 ? (
              <p className="text-xs text-zinc-400">
                No attendance marked on this date. Tap a staff member below to mark it.
              </p>
            ) : (
              <div className="divide-y divide-[#252A35]">
                {selectedDayRecords.map((rec) => {
                  const sTrainer = trainers.find((t) => t.id === rec.trainerId);
                  const badgeColor =
                    rec.status === 'Present'
                      ? 'text-[#22C55E]'
                      : rec.status === 'Half-Day'
                        ? 'text-[#F59E0B]'
                        : 'text-[#EF4444]';
                  return (
                    <div
                      key={rec.id}
                      className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#F4F5F7] truncate">
                          {sTrainer?.name || 'Staff'}
                        </p>
                        {sTrainer?.role && (
                          <p className="text-[11px] text-zinc-400 truncate">{sTrainer.role}</p>
                        )}
                      </div>
                      <span className={`text-xs font-bold shrink-0 ${badgeColor}`}>
                        {rec.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quick mark buttons for staff not yet marked on this date */}
            {onSetAttendance && trainers.some((t) => t.joiningDate <= selectedDate && !selectedDayRecords.some((r) => r.trainerId === t.id)) && (
              <div className="pt-2.5 border-t border-[#252A35] space-y-2">
                <p className="text-[11px] font-semibold text-zinc-400">Quick mark unmarked staff</p>
                {trainers
                  .filter(
                    (t) =>
                      t.joiningDate <= selectedDate &&
                      !selectedDayRecords.some((r) => r.trainerId === t.id),
                  )
                  .map((t) => (
                    <div key={t.id} className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-200 truncate">{t.name}</span>
                      <AttendanceSegmentedControl
                        value={null}
                        onChange={(next) => onSetAttendance(t.id, selectedDate, next)}
                        staffName={t.name}
                        size="compact"
                      />
                    </div>
                  ))}
              </div>
            )}
          </>
        )}

        {/* Salary Payouts Logged on Selected Date */}
        {selectedDayPayments.length > 0 && (
          <div className="pt-2.5 border-t border-[#252A35] space-y-1.5">
            <p className="text-[11px] font-semibold text-[#A3E635] flex items-center gap-1.5">
              <Receipt className="w-3.5 h-3.5" />
              Salary Paid on this Date
            </p>
            {selectedDayPayments.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 text-xs tabular-nums"
              >
                <span className="text-zinc-300 truncate">
                  {mode === 'all' ? `${trainerNameById(p.trainerId)} · ` : ''}
                  {p.kind} ({p.paymentMode})
                  {p.notes ? ` · ${p.notes}` : ''}
                </span>
                <span className="font-mono font-bold text-[#22C55E] shrink-0">
                  {formatINR(p.amount)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* PT work context in single-staff mode */}
        {mode === 'single' && monthPTs.length > 0 && (
          <div className="pt-2.5 border-t border-[#252A35] text-[11px] text-zinc-400">
            <span className="font-semibold text-zinc-300">PT this month: </span>
            {monthPTs.map((p) => `${p.clientName} (${p.sessionsCount} sessions)`).join(', ')}
          </div>
        )}
      </div>
    </div>
  );
}
